"""Builds doc/guide/07-database-tables.md from the backend entity files.

Run from the repository root after adding or changing an entity:

    python3 doc/guide/source/generate-tables.py

It reads every `@Entity('table')` class under backend/src/modules and lists
its columns, types and links. It is a reader for people, not a schema tool:
the migrations in backend/src/migrations are the real schema.
"""
import os, re, glob, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
ROOT = os.path.join(REPO, 'backend', 'src')
MOD = os.path.join(ROOT, 'modules')

def snake(s): return re.sub(r'(?<!^)(?=[A-Z])', '_', s).lower()

def split_classes(src):
    # Each @Entity('x') belongs to the next class declared after it.
    for m in re.finditer(r"@Entity\(\s*'([^']+)'", src):
        c = re.compile(r'export (?:abstract )?class (\w+)(?: extends (\w+))?[^{]*\{').search(src, m.end())
        start = c.end(); depth = 1; i = start
        while depth and i < len(src):
            if src[i] == '{': depth += 1
            elif src[i] == '}': depth -= 1
            i += 1
        pre = src[:m.start()]
        dm = re.search(r'/\*\*((?:(?!\*/).)*?)\*/\s*$', pre, re.S)
        doc = re.sub(r'\s*\n\s*\*\s?', ' ', dm.group(1)).strip() if dm else ''
        yield m.group(1), c.group(1), c.group(2), src[start:i-1], doc

def balanced(s, i):
    # s[i] == '(' -> return index after matching ')'
    depth = 0
    for j in range(i, len(s)):
        if s[j] == '(': depth += 1
        elif s[j] == ')':
            depth -= 1
            if depth == 0: return j + 1
    return len(s)

def fields(body):
    out = []; i = 0; decos = []
    lines_iter = re.finditer(r'@(\w+)\(|(?:readonly\s+)?(\w+)(\??)!?:\s*([^;=\n]+)[;=]', body)
    pos = 0
    while True:
        m = re.search(r'@(\w+)\(|^\s*(?:readonly\s+)?(\w+)(\??)!?:\s*([^;=\n]+)[;=]', body[pos:], re.M)
        if not m: break
        if m.group(1):
            start = pos + m.start(); open_i = pos + m.end() - 1
            end = balanced(body, open_i)
            decos.append((m.group(1), body[open_i+1:end-1]))
            pos = end
        else:
            name, opt, typ = m.group(2), m.group(3), m.group(4).strip()
            pos = pos + m.end()
            if decos: out.append((name, opt, typ, decos))
            decos = []
    return out

def col_info(name, typ, decos):
    kinds = [d for d, _ in decos]
    args = ' '.join(a for _, a in decos)
    if any(k in ('OneToMany', 'ManyToMany') for k in kinds): return None
    rel = None
    for d, a in decos:
        if d == 'ManyToOne' or d == 'OneToOne':
            t = re.search(r'\(\)\s*=>\s*(\w+)', a); rel = t.group(1) if t else '?'
    if rel:
        jc = [a for d, a in decos if d == 'JoinColumn']
        return ('rel', rel, jc[0] if jc else '')
    if not any('Column' in k for k in kinds): return None
    cname = re.search(r"name:\s*'([^']+)'", args)
    cname = cname.group(1) if cname else snake(name)
    ctype = re.search(r"type:\s*'([^']+)'", args)
    if 'PrimaryGeneratedColumn' in kinds: ctype_s = 'uuid (primary key)'
    elif 'CreateDateColumn' in kinds: ctype_s = 'timestamp (set on insert)'
    elif 'UpdateDateColumn' in kinds: ctype_s = 'timestamp (set on update)'
    elif 'DeleteDateColumn' in kinds: ctype_s = 'timestamp (soft delete)'
    else:
        ctype_s = ctype.group(1) if ctype else {'string': 'varchar', 'number': 'integer', 'boolean': 'boolean', 'Date': 'timestamp'}.get(typ.split('|')[0].strip(), typ)
        if 'MoneyColumn' in args: ctype_s += ' (money, paise)'
        if 'EncryptedColumn' in args: ctype_s += ' (encrypted)'
        if 'array: true' in args: ctype_s += '[]'
    nullable = 'nullable: true' in args or 'null' in typ
    return ('col', cname, ctype_s, nullable)

entities = {}
for f in sorted(glob.glob(MOD + '/**/*.ts', recursive=True)):
    if f.endswith('.spec.ts'): continue
    src = open(f).read()
    if '@Entity(' not in src: continue
    module = os.path.relpath(f, MOD).split(os.sep)[0]
    for table, cls, ext, body, doc in split_classes(src):
        cols = []
        if ext == 'OrgScopedEntity': cols.append(('org_id', 'uuid → organizations (school)', False))
        rels = []
        for name, opt, typ, dd in fields(body):
            ci = col_info(name, typ, dd)
            if not ci: continue
            if ci[0] == 'col': cols.append(ci[1:])
            else:
                jn = re.search(r"name:\s*'([^']+)'", ci[2])
                rels.append((jn.group(1) if jn else snake(name) + '_id', ci[1]))
        entities[table] = dict(module=module, cls=cls, file=os.path.relpath(f, os.path.dirname(os.path.dirname(ROOT))), tenant=ext == 'OrgScopedEntity', doc=doc, cols=cols, rels=rels)

# class name -> table
cls2table = {v['cls']: k for k, v in entities.items()}
by_mod = {}
for t, e in entities.items(): by_mod.setdefault(e['module'], []).append(t)

lines = []
lines.append('<!-- Generated from the entity files by doc/guide/generate-tables.py. Do not edit by hand: run the script again after changing an entity. -->')
lines.append('')
lines.append(f'**{len(entities)} tables** in {len(by_mod)} modules. "School data" tables carry `org_id` and are protected by row-level security (each school only sees its own rows); "platform" tables are shared by the whole service.')
lines.append('')
lines.append('Jump to a module: ' + ' · '.join(f'[{m}](#{m})' for m in sorted(by_mod)))
lines.append('')
for m in sorted(by_mod):
    lines.append(f'## {m}')
    lines.append('')
    for t in sorted(by_mod[m]):
        e = entities[t]
        lines.append(f'### `{t}`')
        lines.append('')
        kind = 'School data (has `org_id`, row-level security)' if e['tenant'] else 'Platform table (shared by all schools)'
        lines.append(f'{kind}. Entity `{e["cls"]}` in [`{e["file"]}`](../../../{e["file"]}).')
        lines.append('')
        if e['doc']: lines.append('> ' + e['doc']); lines.append('')
        fk = {c: cls2table.get(target, target) for c, target in e['rels']}
        lines.append('| Column | Type | Null? | Links to |')
        lines.append('| --- | --- | --- | --- |')
        for c, ty, nl in e['cols']:
            link = fk.get(c, '')
            if c == 'org_id': link = 'organizations'
            lines.append(f'| `{c}` | {ty} | {"yes" if nl else ""} | {("`" + link + "`") if link else ""} |')
        lines.append('')
intro = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database-tables-intro.md')).read()
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '07-database-tables.md'), 'w') as out:
    out.write(intro.rstrip() + '\n\n' + '\n'.join(lines) + '\n')
print(f'Wrote 07-database-tables.md: {len(entities)} tables')

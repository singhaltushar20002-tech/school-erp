// Markdown guide → Word. Usage: node build-docx.js <out.docx> <title> <subtitle> <md files...>
const fs = require("fs")
const path = require("path")
const { marked } = require("marked")
const {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel,
  ImageRun, LevelFormat, Packer, PageBreak, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableOfContents, TableRow, TextRun, WidthType, Header,
} = require("docx")

const [, , OUT, TITLE, SUBTITLE, ...FILES] = process.argv
const IMG = path.join(__dirname, "img")
const FONT = "Arial"
const MONO = "Consolas"
const ACCENT = "1F4E79"
const PAGE_W = 9026 // A4 width minus 1" margins, in DXA
const MAX_IMG_W = 600 // px at 96 dpi ≈ 6.25"
const MAX_IMG_H = 820 // ≈ 8.5"

function pngSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

function decode(s) {
  return s.replace(/\s*\n\s*/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
}

// Inline tokens → runs
function runs(tokens, style = {}) {
  const out = []
  for (const t of tokens || []) {
    switch (t.type) {
      case "strong": out.push(...runs(t.tokens, { ...style, bold: true })); break
      case "em": out.push(...runs(t.tokens, { ...style, italics: true })); break
      case "del": out.push(...runs(t.tokens, { ...style, strike: true })); break
      case "codespan":
        out.push(new TextRun({ text: decode(t.text), font: MONO, size: style.size ? style.size - 1 : 19, color: style.color || "8A3B12", bold: style.bold }))
        break
      case "link": {
        const inner = runs(t.tokens, style)
        if (/^https?:/.test(t.href)) {
          out.push(new ExternalHyperlink({ link: t.href, children: runs(t.tokens, { ...style, link: true }) }))
        } else out.push(...inner) // repo-relative links: keep the text (file names are already in code style)
        break
      }
      case "br": out.push(new TextRun({ break: 1 })); break
      case "html":
        if (/<br\s*\/?>/i.test(t.text)) out.push(new TextRun({ break: 1 }))
        break
      case "escape": case "text":
        if (t.tokens) out.push(...runs(t.tokens, style))
        else out.push(new TextRun({ text: decode(t.text), font: FONT, ...style, ...(style.link ? { color: "0563C1", underline: {} } : {}) }))
        break
      default:
        if (t.text) out.push(new TextRun({ text: decode(t.text), font: FONT, ...style }))
    }
  }
  return out
}

function cellText(cell) { return (cell.text || "").replace(/`/g, "") }

function table(tok) {
  const cols = tok.header.length
  const small = cols > 6
  const size = small ? 15 : 18
  // widths ∝ content length (capped), at least a minimum
  const lens = tok.header.map((h, i) => {
    const all = [cellText(h), ...tok.rows.map((r) => cellText(r[i] || {}))]
    return Math.min(60, Math.max(...all.map((s) => s.length), 4))
  })
  if (small) lens.forEach((_, i) => { if (i > 0) lens[i] = 6 })
  const total = lens.reduce((a, b) => a + b, 0)
  let widths = lens.map((l) => Math.floor((l / total) * PAGE_W))
  widths[widths.length - 1] += PAGE_W - widths.reduce((a, b) => a + b, 0)
  const border = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" }
  const borders = { top: border, bottom: border, left: border, right: border }
  const align = (i) => (tok.align[i] === "center" ? AlignmentType.CENTER : AlignmentType.LEFT)
  const keep = tok.rows.length <= 15 // short tables stay on one page
  const mk = (cell, i, header, zebra, last) =>
    new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      borders,
      shading: header
        ? { type: ShadingType.CLEAR, color: "auto", fill: ACCENT }
        : zebra ? { type: ShadingType.CLEAR, color: "auto", fill: "F2F6FA" } : undefined,
      margins: { top: 50, bottom: 50, left: 80, right: 80 },
      children: [new Paragraph({ alignment: align(i), keepNext: keep && !last, children: runs(cell.tokens, { size, ...(header ? { bold: true, color: "FFFFFF" } : {}) }) })],
    })
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: tok.header.map((h, i) => mk(h, i, true)) }),
      ...tok.rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => mk(c, i, false, ri % 2 === 1, ri === tok.rows.length - 1)) })),
    ],
  })
}

function image(file) {
  const { w, h } = pngSize(file)
  let width = Math.min(MAX_IMG_W, w / 2)
  let height = (h / w) * width
  if (height > MAX_IMG_H) { height = MAX_IMG_H; width = (w / h) * height }
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 200 },
    children: [new ImageRun({ type: "png", data: fs.readFileSync(file), transformation: { width: Math.round(width), height: Math.round(height) } })],
  })
}

function code(text) {
  return text.split("\n").map((line, i, all) =>
    new Paragraph({
      shading: { type: ShadingType.CLEAR, color: "auto", fill: "F4F4F4" },
      spacing: { before: i === 0 ? 80 : 0, after: i === all.length - 1 ? 160 : 0, line: 260 },
      indent: { left: 200, right: 200 },
      children: [new TextRun({ text: line || " ", font: MONO, size: 17 })],
    }))
}

function blocks(tokens, ctx, level = 0) {
  const out = []
  for (const t of tokens) {
    switch (t.type) {
      case "heading": {
        if (t.depth === 1) {
          if (ctx.first) ctx.first = false
          else out.push(new Paragraph({ children: [new PageBreak()] }))
          out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: runs(t.tokens) }))
        } else {
          const lvl = { 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 }[t.depth] || HeadingLevel.HEADING_4
          out.push(new Paragraph({ heading: lvl, children: runs(t.tokens) }))
        }
        break
      }
      case "paragraph":
        out.push(new Paragraph({ spacing: { after: 140, line: 300 }, children: runs(t.tokens) }))
        break
      case "list":
        for (const item of t.items) {
          const inline = item.tokens.filter((x) => x.type === "text" || x.type === "paragraph")
          const rest = item.tokens.filter((x) => x.type !== "text" && x.type !== "paragraph")
          inline.forEach((p) =>
            out.push(new Paragraph({
              numbering: { reference: t.ordered ? `num-${ctx.lists++}` : "bullets", level },
              spacing: { after: 80, line: 290 },
              children: runs(p.tokens || [{ type: "text", text: p.text }]),
            })))
          if (rest.length) out.push(...blocks(rest, ctx, level + 1))
        }
        break
      case "table": out.push(table(t), new Paragraph({ spacing: { after: 120 }, children: [] })); break
      case "code":
        if (t.lang === "mermaid") {
          ctx.diagram++
          const f = path.join(IMG, `${ctx.prefix}-${ctx.diagram}.png`)
          if (fs.existsSync(f)) out.push(image(f))
        } else out.push(...code(t.text))
        break
      case "blockquote":
        for (const b of t.tokens) {
          if (b.type === "paragraph") out.push(new Paragraph({
            indent: { left: 360 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT, space: 10 } },
            spacing: { after: 140, line: 300 },
            children: runs(b.tokens, { italics: true, color: "404040" }),
          }))
        }
        break
      case "hr": break
      case "html": break // comments
      case "space": break
      default:
        if (t.tokens) out.push(new Paragraph({ children: runs(t.tokens) }))
    }
  }
  return out
}

const ctx = { first: true, lists: 0, diagram: 0, prefix: "" }
const body = []
for (const file of FILES) {
  ctx.prefix = path.basename(file).slice(0, 2)
  ctx.diagram = 0
  body.push(...blocks(marked.lexer(fs.readFileSync(file, "utf8")), ctx))
}

const numbering = {
  config: [
    { reference: "bullets", levels: [0, 1, 2].map((l) => ({ level: l, format: LevelFormat.BULLET, text: ["•", "◦", "▪"][l], alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540 + l * 360, hanging: 280 } } } })) },
    ...Array.from({ length: ctx.lists }, (_, i) => ({ reference: `num-${i}`, levels: [0, 1].map((l) => ({ level: l, format: LevelFormat.DECIMAL, text: `%${l + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540 + l * 360, hanging: 300 } } } })) })),
  ],
}

const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
const cover = [
  new Paragraph({ spacing: { before: 3000 }, children: [] }),
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: TITLE })] }),
  new Paragraph({ spacing: { after: 400 }, children: [new TextRun({ text: SUBTITLE, font: FONT, size: 28, color: "595959" })] }),
  new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 4 } }, children: [] }),
  new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: `Fast IO · ${today}`, font: FONT, size: 22, color: "595959" })] }),
  new Paragraph({ children: [new PageBreak()] }),
  new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: "Contents", font: FONT, size: 36, bold: true, color: ACCENT })] }),
  new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }),
  new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: "If the page numbers are missing, right-click the contents and choose Update Field.", font: FONT, size: 18, italics: true, color: "7F7F7F" })] }),
  new Paragraph({ children: [new PageBreak()] }),
]

const h = (size, color, before, after) => ({ run: { font: FONT, size, bold: true, color }, paragraph: { spacing: { before, after }, keepNext: true, keepLines: true } })
const doc = new Document({
  creator: "Fast IO",
  title: TITLE,
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 21 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", run: { font: FONT, size: 60, bold: true, color: ACCENT }, paragraph: { spacing: { before: 0, after: 200 } } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, ...h(36, ACCENT, 0, 240), paragraph: { spacing: { before: 0, after: 240 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, ...h(28, ACCENT, 360, 140), paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, ...h(24, "262626", 280, 100), paragraph: { spacing: { before: 280, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 2 } },
      { id: "Heading4", name: "Heading 4", basedOn: "Normal", next: "Normal", quickFormat: true, ...h(22, "404040", 200, 80), paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, keepLines: true, outlineLevel: 3 } },
    ],
  },
  numbering,
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: TITLE, font: FONT, size: 16, color: "8C8C8C" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: "8C8C8C" })] })] }) },
    children: [...cover, ...body],
  }],
})

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("wrote", OUT, buf.length) })

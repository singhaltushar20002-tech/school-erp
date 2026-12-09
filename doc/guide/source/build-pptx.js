// School ERP codebase overview deck. Usage: node build-pptx.js <out.pptx>
const fs = require("fs")
const path = require("path")
const pptxgen = require("pptxgenjs")
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js")

const OUT = process.argv[2]
const SIMG = path.join(__dirname, "simg")

const THEME = {
  name: "School ERP",
  headFontFace: "Georgia",
  bodyFontFace: "Arial",
  colors: {
    dk1: "1B1F1D", lt1: "FFFFFF", dk2: "1F4D3A", lt2: "EEF4F0",
    accent1: "1F4D3A", accent2: "F2A541", accent3: "5E8C6A", accent4: "9CC5A1",
    accent5: "C2603B", accent6: "6B7A72", hlink: "1F4D3A", folHlink: "5E8C6A",
  },
}
const HEX = THEME.colors

const pres = new pptxgen()
pres.layout = "LAYOUT_WIDE" // 13.33 x 7.5
pres.author = "Fast IO"
pres.company = "Fast IO"
pres.title = "School ERP — How it's built"
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
const C = pres.SchemeColor

const W = 13.333, M = 0.6

pres.defineSlideMaster({
  title: "Title", background: { color: C.accent1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.3, w: W - 2 * M, h: 1.6, fontSize: 46, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.05, w: W - 2 * M, h: 1.2, fontSize: 20, color: C.accent4, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
})
pres.defineSlideMaster({
  title: "Section", background: { color: C.accent1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.9, w: W - 2 * M, h: 1.2, fontSize: 40, bold: true, color: C.background1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.1, w: W - 2 * M, h: 0.8, fontSize: 18, color: C.accent4, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
})
pres.defineSlideMaster({
  title: "Content", background: { color: C.background1 },
  margin: [0.5, 0.6, 0.6, 0.6],
  slideNumber: { x: W - 1.0, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: C.accent6, align: "right" },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.4, w: W - 2 * M, h: 0.8, fontSize: 30, bold: true, color: C.accent1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "School ERP · Codebase guide", options: { x: M, y: 7.0, w: 5, h: 0.3, fontSize: 10, color: C.accent6, margin: 0 } } },
  ],
})

let section = ""
const slide = (masterName, title, sub) => {
  const s = pres.addSlide({ masterName, sectionTitle: section })
  s.addText(title, { placeholder: "title" })
  if (sub) s.addText(sub, { placeholder: "body" })
  return s
}
const sectionSlide = (title, sub) => { section = title; pres.addSection({ title }); return slide("Section", title, sub) }

function pngSize(f) { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } }
function picture(s, name, box) {
  const file = path.join(SIMG, name)
  const { w, h } = pngSize(file)
  let pw = box.w, ph = (h / w) * pw
  if (ph > box.h) { ph = box.h; pw = (w / h) * ph }
  s.addImage({ path: file, x: box.x + (box.w - pw) / 2, y: box.y + (box.h - ph) / 2, w: pw, h: ph, objectName: name, altText: box.alt })
}

// A card: tinted rounded box with a bold heading and body text.
function card(s, x, y, w, h, head, body, opts = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: opts.fill || C.background2 }, line: { type: "none" }, objectName: `card ${head}` })
  if (opts.badge) {
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.25, w: 0.55, h: 0.55, fill: { color: C.accent2 }, line: { type: "none" } })
    s.addText(opts.badge, { x: x + 0.25, y: y + 0.25, w: 0.55, h: 0.55, fontSize: 16, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0, isTextBox: true })
  }
  const tx = opts.badge ? x + 0.95 : x + 0.3
  s.addText(head, { x: tx, y: y + 0.22, w: x + w - tx - 0.25, h: 0.6, fontSize: opts.headSize || 18, bold: true, color: C.accent1, valign: "middle", margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
  s.addText(body, { x: x + 0.3, y: y + 0.9, w: w - 0.55, h: h - 1.05, fontSize: opts.size || 14, color: C.text1, valign: "top", margin: 0, isTextBox: true, paraSpaceAfter: 4 })
}

function bullets(items, size = 16) {
  return items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1, fontSize: size, color: C.text1, paraSpaceAfter: 8 } }))
}

// ---------- Slides ----------
section = "Introduction"
pres.addSection({ title: section })
slide("Title", "School ERP — How it's built", "A guide to the codebase for the Fast IO team: architecture, users, journeys, data and where every piece of code lives")

{
  const s = slide("Content", "One product, many schools")
  s.addText("One deployment serves every school. Each school has its own address, people and data; a platform team runs them all from an admin console.",
    { x: M, y: 1.35, w: W - 2 * M, h: 0.8, fontSize: 18, color: C.text1, margin: 0, isTextBox: true })
  const stats = [["61", "backend modules"], ["122", "database tables"], ["184", "permission keys"], ["10", "built-in school roles"]]
  const cw = (W - 2 * M - 3 * 0.4) / 4
  stats.forEach(([n, label], i) => {
    const x = M + i * (cw + 0.4)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 2.6, w: cw, h: 2.6, rectRadius: 0.15, fill: { color: C.background2 }, line: { type: "none" }, objectName: `stat ${label}` })
    s.addText(n, { x, y: 2.85, w: cw, h: 1.3, fontSize: 66, bold: true, color: C.accent1, align: "center", margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    s.addText(label, { x, y: 4.2, w: cw, h: 0.6, fontSize: 18, color: C.accent3, align: "center", margin: 0, isTextBox: true })
  })
  s.addText("Backend: NestJS 11 + TypeORM + PostgreSQL   ·   Web: Next.js 16 + React 19   ·   Services: Redis, MinIO, Mailpit in Docker",
    { x: M, y: 5.7, w: W - 2 * M, h: 0.5, fontSize: 15, color: C.accent6, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "The pieces and how they connect")
  const cols = [
    ["Browser", ["Parents and students", "School staff", "Platform team", "Visitors"]],
    ["Web app · web-2", ["proxy.ts: which address?", "Pages and screens", "/api relay: adds token and school"]],
    ["Backend · NestJS", ["Which school? (tenant)", "Signed in? Allowed?", "Controller → service → repository", "Background jobs"]],
    ["Data · Docker", ["PostgreSQL: all data", "Redis: job queues", "MinIO: files", "Mailpit: test emails"]],
  ]
  const gap = 0.55, cw = (W - 2 * M - 3 * gap) / 4, top = 1.45, ch = 3.75
  cols.forEach(([head, items], i) => {
    const x = M + i * (cw + gap)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: top, w: cw, h: ch, rectRadius: 0.12, fill: { color: i === 2 ? C.accent1 : C.background2 }, line: { type: "none" }, objectName: `column ${head}` })
    s.addText(head, { x: x + 0.25, y: top + 0.2, w: cw - 0.5, h: 0.55, fontSize: 17, bold: true, color: i === 2 ? C.background1 : C.accent1, margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    s.addText(items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1, paraSpaceAfter: 6 } })),
      { x: x + 0.25, y: top + 0.9, w: cw - 0.45, h: ch - 1.1, fontSize: 14, color: i === 2 ? C.background1 : C.text1, valign: "top", margin: 0, isTextBox: true })
    if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + cw + 0.1, y: top + ch / 2 - 0.2, w: gap - 0.2, h: 0.4, fill: { color: C.accent2 }, line: { type: "none" }, objectName: `arrow ${i + 1}` })
  })
  s.addText([
    { text: "Online payments: ", options: { bold: true } },
    { text: "the parent's browser opens Razorpay's checkout; Razorpay also calls the backend (webhook) when a payment completes." },
  ], { x: M, y: 5.5, w: W - 2 * M, h: 0.5, fontSize: 15, color: C.text1, margin: 0, isTextBox: true })
  s.addText("The browser never talks to the backend directly, and never sees a sign-in token.", { x: M, y: 6.05, w: W - 2 * M, h: 0.45, fontSize: 15, color: C.accent3, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "One web app, three kinds of address")
  const cw = (W - 2 * M - 2 * 0.4) / 3
  const cards = [
    ["Marketing site", "localhost:3000\nyourdomain.in\n\nPricing, sign-up for new schools", "1"],
    ["A school", "greenfield.localhost:3000\ngreenfield.yourdomain.in or the school's own domain\n\nStaff dashboard and the parent / student portal", "2"],
    ["Admin console", "admin.localhost:3000\nadmin.yourdomain.in\n\nThe platform team: schools, plans, staff, audit", "3"],
  ]
  cards.forEach(([h, b, n], i) => card(s, M + i * (cw + 0.4), 1.6, cw, 3.6, h, b, { badge: n, size: 15 }))
  s.addText("proxy.ts in the web app reads the address and shows the right part of the app. Each address keeps its own sign-in cookie.",
    { x: M, y: 5.6, w: W - 2 * M, h: 0.6, fontSize: 16, color: C.text1, margin: 0, isTextBox: true })
}

// Backend
sectionSlide("The backend", "NestJS modules, multi-school isolation, permissions, jobs and events")

{
  const s = slide("Content", "Backend folders at a glance")
  const rows = [
    ["modules/", "61 features: students, fees, exams, canteen …"],
    ["tenancy/", "Keeps schools apart: org_id, row-level security"],
    ["common/", "Guards, decorators, errors, response envelope"],
    ["shared/", "Queue, mail, PDF, file storage, formatting"],
    ["migrations/", "Every database change, in order"],
    ["config/", "Environment variables, validated at start"],
  ]
  const cw = (W - 2 * M - 0.4) / 2
  rows.forEach(([h, b], i) => {
    const col = i % 2, row = Math.floor(i / 2)
    card(s, M + col * (cw + 0.4), 1.45 + row * 1.75, cw, 1.5, h, b, { size: 15, headSize: 18 })
  })
}

{
  const s = slide("Content", "Inside a feature module")
  picture(s, "02-1.png", { x: M, y: 1.4, w: 7.3, h: 5.3, alt: "Controller, service, repository, database" })
  s.addText(bullets([
    "Controller: the URL, who may call it, input checks",
    "Service: the business rules, inside one transaction",
    "Repository: database access, always for one school",
    "Entity: the table",
    "Modules use each other's services, never their repositories",
  ], 15), { valign: "top", x: 8.3, y: 1.6, w: 4.4, h: 4.8, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "Every school's data stays its own")
  card(s, M, 1.5, 5.8, 3.6, "1 · In the code", "Every school table has org_id. The repository adds \"this school\" to every read and write automatically, and refuses unsafe raw queries.", { size: 16 })
  card(s, M + 6.2, 1.5, 5.8, 3.6, "2 · In the database", "Each request connects as a restricted user with the school set. PostgreSQL row-level security hides every other school's rows, even if the code forgot a filter.", { size: 16 })
  s.addText("Users are global: one person has one account and can belong to several schools, with different roles in each.",
    { x: M, y: 5.55, w: W - 2 * M, h: 0.6, fontSize: 16, color: C.text1, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "What happens to every request")
  const steps = ["Request id", "Which school?", "Rate limit", "Signed in?", "Has the permission?", "Plan allows it?", "Input valid?", "Controller → service", "Standard reply"]
  const n = steps.length, gap = 0.18
  const bw = (W - 2 * M - (n - 1) * gap) / n
  steps.forEach((t, i) => {
    const x = M + i * (bw + gap)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 2.1, w: bw, h: 1.5, rectRadius: 0.1, fill: { color: i === 7 ? C.accent1 : C.background2 }, line: { type: "none" }, objectName: `step ${i + 1}` })
    s.addText(t, { x: x + 0.05, y: 2.1, w: bw - 0.1, h: 1.5, fontSize: 13, bold: true, color: i === 7 ? C.background1 : C.accent1, align: "center", valign: "middle", margin: 0, isTextBox: true })
    s.addText(String(i + 1), { x, y: 1.6, w: bw, h: 0.4, fontSize: 12, color: C.accent6, align: "center", margin: 0, isTextBox: true })
  })
  s.addText([
    { text: "Every answer has the same shape: ", options: { bold: true } },
    { text: "{ success, statusCode, message, data, meta } — or on error { success: false, code } (codes listed in doc/error-codes.md)." },
  ], { x: M, y: 4.2, w: W - 2 * M, h: 0.8, fontSize: 16, color: C.text1, margin: 0, isTextBox: true })
  s.addText(bullets([
    "Writes that touch several tables run in one transaction: all or nothing",
    "A retried request with the same idempotency key is not done twice",
  ], 15), { valign: "top", x: M, y: 5.1, w: W - 2 * M, h: 1.3, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "Work that happens in the background")
  card(s, M, 1.45, 3.85, 2.9, "Job queues", "PDFs (receipts, report cards, ID cards, payslips), Excel imports, exports, billing, emails, promotions. The page polls the job and gets a download link.", { size: 15 })
  card(s, M + 4.15, 1.45, 3.85, 2.9, "Schedulers", "Monthly bills, late fines and due reminders (hourly); notifications (every minute); domain checks; cleanup.", { size: 15 })
  card(s, M + 8.3, 1.45, 3.85, 2.9, "Events → notifications", "A service records an event (payment received, results out, canteen spend) in the same transaction. A minute later it becomes an in-app and email notification.", { size: 15 })
}

// Users
sectionSlide("Users and roles", "Platform team, school staff, parents and students")

{
  const s = slide("Content", "Three kinds of users, never mixed")
  const cw = (W - 2 * M - 2 * 0.4) / 3
  card(s, M, 1.5, cw, 3.6, "Platform team", "Sign in at admin.<domain>.\n\nRoles: super admin, admin, support, developer.\n\nCreate and run schools, plans, limits, platform staff.", { badge: "P", size: 15 })
  card(s, M + cw + 0.4, 1.5, cw, 3.6, "School staff", "Sign in at their school's address.\n\nRoles: admin, principal, accountant, receptionist, teacher, class teacher, librarian, committee member, plus custom roles.", { badge: "S", size: 15 })
  card(s, M + 2 * (cw + 0.4), 1.5, cw, 3.6, "Families", "Parents and students sign in at the school's address, portal only.\n\nSee and pay for their own children: fees, events, canteen, results, attendance.", { badge: "F", size: 15 })
}

{
  const s = slide("Content", "Permissions decide, not role names")
  const rows = [
    ["Role", "Main job", "Scope"],
    ["Admin", "Everything in the school", "Whole school"],
    ["Principal", "Academics and students; reads finance", "Whole school"],
    ["Accountant", "Fees, finance, canteen", "Whole school"],
    ["Receptionist", "Admissions, records, fee collection", "Whole school"],
    ["Teacher / class teacher", "Their sections and subjects only", "Assigned"],
    ["Librarian", "Library", "Whole school"],
    ["Committee member", "Read-only oversight", "Whole school"],
    ["Guardian / student", "Portal only", "Own children / self"],
  ]
  s.addTable(rows.map((r, i) => r.map((t) => ({ text: t, options: { bold: i === 0, color: i === 0 ? C.background1 : C.text1, fill: { color: i === 0 ? C.accent1 : i % 2 ? C.background1 : C.background2 } } }))),
    { x: M, y: 1.4, w: 7.6, colW: [2.4, 3.6, 1.6], fontSize: 13, rowH: 0.48, border: { type: "solid", pt: 0.5, color: "D5DED8" }, margin: [0.05, 0.1, 0.05, 0.1] })
  s.addText(bullets([
    "Every action needs a key such as fees:collect",
    "Roles are bundles of keys; schools can edit them or make their own",
    "Teachers only reach the sections they teach today",
    "The school's plan must include the module too",
  ], 15), { valign: "top", x: 8.6, y: 1.5, w: 4.1, h: 4.6, margin: 0, isTextBox: true })
}

// Journeys
sectionSlide("User journeys", "How people move through the product")

{
  const s = slide("Content", "Fees: from bill to receipt")
  picture(s, "05-3.png", { x: M, y: 1.5, w: W - 2 * M, h: 2.6, alt: "Fees flow" })
  s.addText(bullets([
    "Bills are made automatically each month; late fines and reminders follow",
    "Families pay at the school office or online (Razorpay); the receipt and ledger entry are the same either way",
    "Events, trips and canteen top-ups reuse the same payment flow",
  ], 15), { valign: "top", x: M, y: 4.5, w: W - 2 * M, h: 2, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "A parent's journey")
  picture(s, "05-5.png", { x: M, y: 1.35, w: 6.6, h: 5.4, alt: "Parent journey" })
  s.addText(bullets([
    "Gets a sign-in slip or invitation, signs in with phone and password",
    "Picks a child; sees attendance, homework, results and notices",
    "Pays fees online, joins events, tops up the canteen",
    "Is notified when fees are due, payments land, results are out and the child spends at the canteen",
  ], 15), { valign: "top", x: 7.6, y: 1.6, w: 5.1, h: 5, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "Paying online with Razorpay")
  const steps = [
    ["Parent presses Pay", "Fees, an event, or a canteen top-up"],
    ["Backend makes an order", "payment_orders row + a Razorpay order"],
    ["Parent pays", "Razorpay's pop-up: UPI, card, net banking"],
    ["Backend verifies", "Signature, amount and currency must match"],
    ["Money is booked", "Receipt, ledger, notification (or wallet credit)"],
    ["Webhook confirms", "Razorpay calls back; doing it twice is safe"],
  ]
  const gap = 0.25, bw = (W - 2 * M - 5 * gap) / 6
  steps.forEach(([h, b], i) => {
    const x = M + i * (bw + gap)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.6, w: bw, h: 3.2, rectRadius: 0.12, fill: { color: i === 4 ? C.accent1 : C.background2 }, line: { type: "none" }, objectName: `step ${i + 1}` })
    s.addShape(pres.shapes.OVAL, { x: x + 0.2, y: 1.8, w: 0.5, h: 0.5, fill: { color: C.accent2 }, line: { type: "none" } })
    s.addText(String(i + 1), { x: x + 0.2, y: 1.8, w: 0.5, h: 0.5, fontSize: 15, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0, isTextBox: true })
    s.addText(h, { x: x + 0.2, y: 2.45, w: bw - 0.35, h: 0.85, fontSize: 16, bold: true, color: i === 4 ? C.background1 : C.accent1, valign: "top", margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    s.addText(b, { x: x + 0.2, y: 3.35, w: bw - 0.35, h: 1.35, fontSize: 13, color: i === 4 ? C.background1 : C.text1, valign: "top", margin: 0, isTextBox: true })
  })
  s.addText(bullets([
    "The same flow pays fees, events and trips, and canteen top-ups",
    "A payment that doesn't match the order is held for review, never booked",
    "Test mode (no real money) is used until live Razorpay keys are set",
  ], 15), { valign: "top", x: M, y: 5.2, w: W - 2 * M, h: 1.5, margin: 0, isTextBox: true })
}

{
  const s = slide("Content", "The canteen counter")
  picture(s, "05-6.png", { x: M, y: 1.5, w: W - 2 * M, h: 2.6, alt: "Canteen counter flow" })
  card(s, M, 4.45, 3.85, 2.1, "Never below zero", "A sale is refused if the balance or the parent's daily limit can't cover it.", { size: 14 })
  card(s, M + 4.15, 4.45, 3.85, 2.1, "Parents in control", "Add money online, set a daily limit, freeze the card.", { size: 14 })
  card(s, M + 8.3, 4.45, 3.85, 2.1, "Every rupee traced", "Each change is a wallet row with the balance after; top-ups go to the ledger.", { size: 14 })
}

// Data
sectionSlide("Data", "How data is saved, and where the code lives")

{
  const s = slide("Content", "How data is saved")
  picture(s, "08-1.png", { x: M, y: 1.4, w: W - 2 * M, h: 2.7, alt: "Write path to the database" })
  const items = [
    ["Migrations", "Every schema change is a file; run npm run db:migrate after each pull"],
    ["Money in paise", "Whole numbers (₹1 = 100), never decimals"],
    ["Nothing silently lost", "Students and staff are soft-deleted; payments are reversed, never edited"],
    ["Audit trail", "Who changed what, with before and after"],
  ]
  const cw = (W - 2 * M - 3 * 0.3) / 4
  items.forEach(([h, b], i) => card(s, M + i * (cw + 0.3), 4.4, cw, 2.2, h, b, { size: 13, headSize: 16 }))
}

{
  const s = slide("Content", "Where to change things")
  const rows = [
    ["I want to change…", "Open"],
    ["A screen", "web-2/src/features/<area>/components/"],
    ["Text on screen (English + Hindi)", "web-2/messages/en.json, hi.json"],
    ["The staff menu", "web-2/src/features/shell/nav/config.ts"],
    ["A business rule", "backend/src/modules/<module>/services/"],
    ["An endpoint", "backend/src/modules/<module>/controllers/"],
    ["A table or column", "entities/ + a new file in backend/src/migrations/"],
    ["Who may do what", "backend/src/modules/rbac/permissions.catalog.ts"],
    ["A notification's wording", "backend/src/modules/notifications/notification-templates.ts"],
  ]
  s.addTable(rows.map((r, i) => r.map((t, j) => ({ text: t, options: { bold: i === 0, fontFace: j === 1 && i > 0 ? "Courier New" : undefined, fontSize: j === 1 && i > 0 ? 12 : 14, color: i === 0 ? C.background1 : C.text1, fill: { color: i === 0 ? C.accent1 : i % 2 ? C.background1 : C.background2 } } }))),
    { x: M, y: 1.4, w: W - 2 * M, colW: [4.4, W - 2 * M - 4.4], rowH: 0.5, border: { type: "solid", pt: 0.5, color: "D5DED8" }, margin: [0.05, 0.12, 0.05, 0.12] })
}

{
  const s = slide("Content", "Running it every day")
  const steps = [
    ["1", "Docker", "docker compose up -d"],
    ["2", "Backend", "cd backend\nnpm run db:migrate\nnpm run start:dev"],
    ["3", "Web app", "cd web-2\nnpm run dev"],
  ]
  const cw = (W - 2 * M - 2 * 0.4) / 3
  steps.forEach(([n, h, cmd], i) => {
    const x = M + i * (cw + 0.4)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.5, w: cw, h: 2.9, rectRadius: 0.12, fill: { color: C.background2 }, line: { type: "none" }, objectName: `run ${h}` })
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: 1.75, w: 0.55, h: 0.55, fill: { color: C.accent2 }, line: { type: "none" } })
    s.addText(n, { x: x + 0.25, y: 1.75, w: 0.55, h: 0.55, fontSize: 16, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0, isTextBox: true })
    s.addText(h, { x: x + 0.95, y: 1.72, w: cw - 1.2, h: 0.6, fontSize: 18, bold: true, color: C.accent1, valign: "middle", margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    s.addText(cmd, { x: x + 0.3, y: 2.6, w: cw - 0.6, h: 1.6, fontSize: 14, fontFace: "Courier New", color: C.text1, valign: "top", margin: 0, isTextBox: true })
  })
  s.addText(bullets([
    "Use Node 22 (Node 20 can't load the PDF library)",
    "School: greenfield.localhost:3000 · Admin: admin.localhost:3000 · Test inbox: localhost:8025",
    "After any pull, merge or branch switch: npm run db:migrate before starting the backend",
  ], 15), { valign: "top", x: M, y: 4.8, w: W - 2 * M, h: 1.8, margin: 0, isTextBox: true })
}

section = "Read more"
pres.addSection({ title: section })
{
  const s = slide("Title", "Read more", "School ERP — Codebase Guide (Word / PDF): architecture, request flows, roles and the full permission matrix, journeys, every module\nSchool ERP — Database Reference (Word / PDF): every table and column")
}

pres.writeFile({ fileName: OUT }).then(async () => {
  await applyTheme(OUT, THEME)
  console.log("wrote", OUT)
})

// Isolated local MySQL only: creates and drops its own database, then drives the built app in Chrome.
// Needs a finished `next build`, PW_CORE_DIR (playwright-core) and CHROME_PATH.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import mysql from 'mysql2/promise'

const env = { DB_HOST: '127.0.0.1', DB_PORT: process.env.TEST_DB_PORT ?? '3307', DB_USERNAME: process.env.TEST_DB_USER ?? 'root', DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? 'local-test-only' }
const name = `rc_test_browser_${Date.now().toString(36)}`
const db = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USERNAME, password: env.DB_PASSWORD, multipleStatements: true })
await db.query(`CREATE DATABASE ${name} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE ${name}`)
await db.query(await readFile('database/schema.sql', 'utf8'))
const password = `Ci!${randomBytes(12).toString('hex')}`
const hash = await bcrypt.hash(password, 8)
await db.execute("INSERT INTO admins (name,email,username,password_hash,role) VALUES ('Test Owner','owner@example.invalid','test-owner',?,'super_admin')", [hash])
const [person] = await db.execute("INSERT INTO contractors(name,mobile,joining_date,account_status,verification_status) VALUES ('Test Contractor','9000000001',CURRENT_DATE(),'active','verified')")
await db.execute("INSERT INTO contractor_credentials(contractor_id,username,password_hash,must_change_password) VALUES (?,'test-contractor',?,0)", [person.insertId, hash])

const PORT = Number(process.env.TEST_PORT ?? 3101)
const base = `http://127.0.0.1:${PORT}`
const out = 'visualizer-test-output/retail'
await mkdir(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...process.env, ...env, DB_NAME: name }, stdio: ['ignore', 'ignore', 'inherit'] })
const { chromium, devices } = await import(pathToFileURL(path.join(process.env.PW_CORE_DIR, 'index.mjs')).href)
let browser
const problems = []
async function visit(page, url, label) {
  const errors = []
  const onError = (e) => errors.push(String(e.message ?? e))
  page.on('pageerror', onError)
  const response = await page.goto(base + url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  page.off('pageerror', onError)
  if (!response?.ok()) problems.push(`${url}: HTTP ${response?.status()}`)
  if (new URL(page.url()).pathname.endsWith('/login')) problems.push(`${url}: sent back to login`)
  if (errors.length) problems.push(`${url}: ${errors[0].slice(0, 200)}`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 1) problems.push(`${url}: ${wide}px wider than the phone`)
  await page.screenshot({ path: `${out}/${label}.png` })
}
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/contractor/login`)).ok) break } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

  const [cat] = await db.execute("INSERT INTO product_categories(slug,name) VALUES ('browser-test','Test tiles')")
  await db.execute("INSERT INTO products(category_id,name,unit,selling_price,pricing_unit,coverage_per_box,stock_qty,texture_url,tile_width_mm,tile_height_mm) VALUES (?,'Test Marble Tile','box',500,'box',16,40,'/studio/ci-tile.svg',600,600)", [cat.insertId])

  async function contractorPages() {
    const contractor = await (await browser.newContext(devices['Pixel 7'])).newPage()
    await contractor.goto(`${base}/contractor/login`)
    await contractor.getByLabel('Username or mobile number').fill('test-contractor')
    await contractor.getByLabel('Password', { exact: true }).fill(password)
    await contractor.getByRole('button', { name: 'Log in', exact: true }).click()
    await contractor.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 30000 })
    for (const p of ['', '/points', '/rewards', '/gallery', '/profile', '/catalogue', '/cart', '/ledger', '/notifications', '/offers', '/sales']) await visit(contractor, `/contractor${p}`, `contractor${p.replace('/', '-') || '-home'}`)
    // Visualizer: five-step room, then a photo with the before and after slider.
    await visit(contractor, '/contractor/visualizer', 'visualizer')
    await contractor.getByRole('button', { name: 'Reset camera' }).waitFor({ timeout: 60000 })
    await contractor.getByRole('navigation', { name: 'Studio tools' }).getByRole('button', { name: 'Rooms' }).click()
    await contractor.waitForTimeout(500)
    await contractor.screenshot({ path: `${out}/visualizer-rooms.png` })
    await contractor.getByRole('button', { name: 'Build a room in 5 steps' }).click()
    const wizard = contractor.getByRole('dialog', { name: 'Build a room' })
    await wizard.getByRole('button', { name: 'Kitchen' }).click()
    await wizard.getByRole('button', { name: '10 × 12' }).click()
    await contractor.screenshot({ path: `${out}/visualizer-wizard.png` })
    await wizard.getByRole('button', { name: 'Next' }).click()
    await wizard.getByRole('button', { name: 'L shape' }).click()
    await wizard.getByRole('button', { name: 'Next' }).click()
    await wizard.getByRole('button', { name: 'Test Marble Tile' }).click()
    await wizard.getByRole('button', { name: 'Next' }).click()
    await wizard.getByRole('button', { name: 'Show my room' }).click()
    await contractor.waitForTimeout(2500)
    await contractor.screenshot({ path: `${out}/visualizer-room.png` })
    const stored = await contractor.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('rc_room_design_v1_'))?.[1])
    const room = Object.entries(JSON.parse(stored).dimensions).find(([id]) => id.startsWith('room-'))
    assert.equal(room[1].shape, 'L')
    assert.equal(room[1].depth, 12)
    assert.ok(JSON.parse(stored).designs[room[0]].floor.productId, 'the chosen floor tile is saved')
    await contractor.getByRole('navigation', { name: 'Studio tools' }).getByRole('button', { name: 'Tiles' }).click()
    await contractor.waitForTimeout(500)
    await contractor.screenshot({ path: `${out}/visualizer-tiles.png` })
    await contractor.getByRole('button', { name: 'My photo' }).click()
    await contractor.locator('input[type=file]').setInputFiles(`${out}/admin-login.png`)
    const canvas = contractor.getByLabel('Your photo with tiles applied')
    await canvas.waitFor()
    const box = await canvas.boundingBox()
    for (const [x, y] of [[0.2, 0.2], [0.8, 0.2], [0.8, 0.6], [0.2, 0.6]]) await contractor.mouse.click(box.x + box.width * x, box.y + box.height * y)
    const slider = contractor.getByRole('slider', { name: 'Compare before and after' })
    await slider.waitFor()
    const grip = await slider.boundingBox()
    await contractor.mouse.move(grip.x + 24, grip.y + 24)
    await contractor.mouse.down()
    await contractor.mouse.move(box.x + box.width / 2, grip.y + 24, { steps: 4 })
    await contractor.mouse.up()
    assert.ok(Math.abs(Number(await slider.getAttribute('aria-valuenow')) - 50) < 4, 'the slider follows the finger')
    await contractor.screenshot({ path: `${out}/visualizer-photo.png` })
  }
  async function adminPages() {
    const admin = await (await browser.newContext(devices['Pixel 7'])).newPage()
    await admin.goto(`${base}/admin/login`)
    await admin.getByLabel('Email or username').fill('test-owner')
    await admin.getByLabel('Password', { exact: true }).fill(password)
    await admin.getByRole('button', { name: 'Log in to Admin' }).click()
    await admin.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 30000 })
    for (const p of ['/dashboard', '/billing', '/bills', '/products', '/inventory', '/customers', '/accounts', '/estimator', '/reports', '/settings', '/rewards-engine', '/contractors', '/admins', '/profile']) await visit(admin, `/admin${p}`, `admin${p.replace('/', '-')}`)
    // A real bill: choose the tile, confirm, and check money and stock in the database.
    await admin.goto(`${base}/admin/billing`)
    await admin.getByRole('button', { name: /Test Marble Tile/ }).first().click()
    await admin.getByRole('button', { name: 'पूरा जमा' }).click()
    await admin.screenshot({ path: `${out}/admin-billing-line.png`, fullPage: true })
    await admin.getByRole('button', { name: 'बिल पक्का करें' }).click()
    await admin.screenshot({ path: `${out}/admin-billing-confirm.png` })
    await admin.getByRole('dialog').getByRole('button', { name: 'हाँ, बिल बनाओ' }).click()
    await admin.waitForURL(/\/admin\/bills\/\d+/, { timeout: 30000 })
    await admin.waitForTimeout(500)
    await admin.screenshot({ path: `${out}/admin-bill.png`, fullPage: true })
    const [[stock]] = await db.query("SELECT stock_qty FROM products WHERE name='Test Marble Tile'")
    assert.equal(Number(stock.stock_qty), 39)
    const [[bill]] = await db.query('SELECT * FROM invoices ORDER BY id DESC LIMIT 1')
    assert.equal(Number(bill.total_amount), 500)
    await admin.goto(`${base}/admin/estimator`)
    await admin.getByPlaceholder(/मकान चालीस फीट/).fill('मकान चालीस फीट लंबा और पैंतालीस फीट चौड़ा है। इसमें बारह बाई बारह के दो कमरे हैं')
    await admin.getByRole('button', { name: 'लिखे हुए से हिसाब बनाओ' }).click()
    await admin.waitForTimeout(800)
    await admin.screenshot({ path: `${out}/admin-estimate.png`, fullPage: true })
  }
  const plain = await browser.newPage()
  await plain.goto(`${base}/admin/login`)
  await plain.screenshot({ path: `${out}/admin-login.png` })
  // Both are tried to the end, so one failure does not hide the other.
  const results = await Promise.allSettled([contractorPages(), adminPages()])
  for (const r of results) if (r.status === 'rejected') problems.push(String(r.reason?.stack ?? r.reason).slice(0, 900))
  assert.deepEqual(problems, [])
  console.log('All admin and contractor pages open on a phone screen')
} finally {
  await browser?.close()
  server.kill()
  await db.query(`DROP DATABASE ${name}`)
  await db.end()
}

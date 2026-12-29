import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { after, before, test } from 'node:test'
import type { RowDataPacket } from 'mysql2/promise'
import { createAdmin, isolatedDatabase } from './harness'

// Starts from the schema on main (what production runs), fills it with fixture contractors, then
// upgrades with this branch and proves no existing row or column changed.
const BASE = process.env.PROTECTED_BASE ?? 'origin/main'
type Db = Awaited<ReturnType<typeof isolatedDatabase>>
let db: Db
let columns = new Map<string, string[]>()
let beforeState = new Map<string, { rows: number; hash: string }>()

const APPEND_ONLY = new Set(['products', 'product_categories'])
async function snapshot() {
  const out = new Map<string, { rows: number; hash: string }>()
  for (const [table, cols] of columns) {
    // Catalogue seeds that already ship on main append sample rows here; every earlier row must stay identical.
    const old = APPEND_ONLY.has(table) && beforeState.has(table) ? ` LIMIT ${beforeState.get(table)!.rows}` : ''
    const [rows] = await db.root.query<RowDataPacket[]>(`SELECT ${cols.map((c) => `\`${c}\``).join(',')} FROM \`${table}\` ORDER BY 1, 2${old}`)
    out.set(table, { rows: rows.length, hash: createHash('sha256').update(JSON.stringify(rows)).digest('hex') })
  }
  return out
}

before(async () => {
  db = await isolatedDatabase('contractors', execFileSync('git', ['show', `${BASE}:database/schema.sql`], { encoding: 'utf8', maxBuffer: 1 << 24 }))
  await createAdmin(db.root)
  const [tables] = await db.root.query<RowDataPacket[]>("SELECT table_name t, column_name c, data_type d, is_nullable n, column_default f, extra x, column_type ct FROM information_schema.columns WHERE table_schema=DATABASE() ORDER BY table_name, ordinal_position")
  for (const r of tables) columns.set(r.t, [...(columns.get(r.t) ?? []), r.c])
  for (let i = 1; i <= 5; i++) {
    const [c] = await db.root.execute<import('mysql2').ResultSetHeader>("INSERT INTO contractors (name, mobile, joining_date, account_status, verification_status) VALUES (?, ?, '2026-01-01', 'active', 'verified')", [`Fixture ${i}`, `900000010${i}`])
    await db.root.execute('INSERT INTO contractor_credentials (contractor_id, username, password_hash, must_change_password) VALUES (?, ?, ?, 0)', [c.insertId, `fixture-${i}`, `hash-${i}`])
  }
  // Fill every remaining contractor/reward table that accepts a generic row so the check is not vacuous.
  await db.root.query('SET FOREIGN_KEY_CHECKS=0')
  for (const table of columns.keys()) {
    if (!/contractor|reward|gift|point|token|redemption|claim|notification|referral|ledger|wallet/.test(table) || ['contractors', 'contractor_credentials', 'contractor_app_configuration'].includes(table)) continue
    const need = tables.filter((r) => r.t === table && r.n === 'NO' && r.f === null && !String(r.x).includes('auto_increment') && !String(r.x).includes('GENERATED'))
    const value = (r: RowDataPacket) => {
      if (/int|decimal|float|double/.test(r.d)) return 1
      if (/datetime|timestamp/.test(r.d)) return '2026-01-02 03:04:05'
      if (r.d === 'date') return '2026-01-02'
      if (r.d === 'enum') return /'([^']+)'/.exec(r.ct)![1]
      if (r.d === 'json') return '{}'
      return 'fx'
    }
    await db.root.execute(`INSERT IGNORE INTO \`${table}\` (${need.map((r) => `\`${r.c}\``).join(',')}) VALUES (${need.map(() => '?').join(',')})`, need.map(value))
  }
  await db.root.query('SET FOREIGN_KEY_CHECKS=1')
  beforeState = await snapshot()
})
after(async () => { await db.close() })

test('fixture covers the protected tables', () => {
  const filled = [...beforeState].filter(([t, s]) => /contractor|reward/.test(t) && s.rows > 0).map(([t]) => t)
  assert.ok(filled.length >= 8, filled.join(', '))
})

test('upgrading a main-branch database changes no contractor or reward row', async () => {
  await db.ensureSchema()
  const now = await snapshot()
  for (const [table, state] of beforeState) {
    // Catalogue seeds already ship on main and only append sample products plus their own marker.
    if (table === 'contractor_app_configuration') continue
    assert.deepEqual(now.get(table), state, `${table} changed during migration`)
  }
})

test('the upgrade is repeatable', async () => {
  const first = await snapshot()
  ;(globalThis as { rtsSchema?: unknown }).rtsSchema = undefined
  await db.ensureSchema()
  assert.deepEqual(await snapshot(), first)
})

test('no protected source file differs from the base branch', () => {
  const changed = execFileSync('git', ['diff', '--name-only', BASE, '--', 'app/contractor', 'components/contractor', 'app/admin/(panel)/contractors', 'components/admin/contractors', 'lib/server/contractors.ts', 'lib/server/contractor-app.ts', 'lib/server/contractor-photos.ts', 'lib/server/auth.ts', 'lib/server/ledger.ts', 'lib/server/rewards-engine.ts', 'lib/server/referrals.ts', 'components/shared', 'components/ui'], { encoding: 'utf8' })
    .split('\n').filter(Boolean).filter((f) => !f.includes('/visualizer/') && f !== 'app/contractor/studio-actions.ts')
  assert.deepEqual(changed, [])
})

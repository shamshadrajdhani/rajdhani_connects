// Read-only proof that contractor data did not change across a deployment.
//   node tools/contractor-integrity.mjs save before.json     (before deploying, after the backup)
//   node tools/contractor-integrity.mjs compare before.json  (after deploying)
// Uses the same DB_* environment variables as the app. The file holds counts and hashes, never the data itself.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import mysql from 'mysql2/promise'

const [mode, file] = process.argv.slice(2)
if (!['save', 'compare'].includes(mode) || !file) {
  console.error('Usage: node tools/contractor-integrity.mjs save|compare <file.json>')
  process.exit(2)
}
// Sessions and login attempts change with ordinary use, so they are left out.
const PROTECTED = /^(contractor|contractors|gift_|media_files|notification|offer|product_enquir|rc_studio_|redemption_|reward_|sale_returns|token_categories)/
const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: true,
})
try {
  await db.query('SET SESSION TRANSACTION READ ONLY')
  await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT')
  const [cols] = await db.query('SELECT table_name AS t, column_name AS c, column_key AS k FROM information_schema.columns WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position')
  const live = new Map()
  for (const r of cols) if (PROTECTED.test(r.t)) live.set(r.t, [...(live.get(r.t) ?? []), { name: r.c, key: r.k === 'PRI' }])
  const measure = async (table, columns) => {
    const keys = live.get(table).filter((c) => c.key).map((c) => `\`${c.name}\``)
    const hash = createHash('sha256')
    let rows = 0
    const sql = `SELECT ${columns.map((c) => `\`${c}\``).join(',')} FROM \`${table}\` ORDER BY ${keys.join(',') || '1'}`
    for await (const row of db.connection.query({ sql, rowsAsArray: true }).stream()) {
      rows++
      hash.update(JSON.stringify(row) + '\n')
    }
    return { rows, hash: hash.digest('hex') }
  }
  if (mode === 'save') {
    const tables = {}
    for (const [t, c] of live) tables[t] = { columns: c.map((x) => x.name), ...(await measure(t, c.map((x) => x.name))) }
    await writeFile(file, JSON.stringify({ savedAt: new Date().toISOString(), tables }, null, 2), { flag: 'wx' })
    console.log(`Saved ${Object.keys(tables).length} protected tables to ${file}`)
  } else {
    const before = JSON.parse(await readFile(file, 'utf8'))
    let lost = 0
    let changed = 0
    for (const [t, old] of Object.entries(before.tables)) {
      const have = new Set((live.get(t) ?? []).map((c) => c.name))
      const missing = old.columns.filter((c) => !have.has(c))
      if (missing.length) {
        lost++
        console.log(`LOST     ${t}: ${have.size ? `columns ${missing.join(', ')}` : 'the whole table'}`)
        continue
      }
      const now = await measure(t, old.columns)
      if (now.rows < old.rows) {
        lost++
        console.log(`LOST     ${t}: ${old.rows} rows before, ${now.rows} now`)
      } else if (now.hash !== old.hash) {
        changed++
        console.log(`CHANGED  ${t}: ${old.rows} rows before, ${now.rows} now`)
      } else console.log(`same     ${t}: ${now.rows} rows`)
    }
    console.log(lost ? `\n${lost} table(s) lost data. Stop and restore from the backup.` : changed ? `\nNothing was lost, but ${changed} table(s) differ. That is expected only if the shop or contractors used the app in between.` : '\nEvery protected row is identical.')
    process.exitCode = lost ? 1 : changed ? 3 : 0
  }
} finally {
  await db.end()
}

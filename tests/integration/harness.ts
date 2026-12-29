// Isolated local MySQL only. Every run creates and drops its own database; it refuses remote hosts.
import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'

const HOST = process.env.TEST_DB_HOST ?? '127.0.0.1'
const PORT = Number(process.env.TEST_DB_PORT ?? 3307)
const USER = process.env.TEST_DB_USER ?? 'root'
const PASSWORD = process.env.TEST_DB_PASSWORD ?? 'local-test-only'

if (!['127.0.0.1', 'localhost'].includes(HOST)) throw new Error('Integration tests run only against a local MySQL server')

export async function isolatedDatabase(label: string, schemaSql?: string) {
  const name = `rc_test_${label}_${Date.now().toString(36)}`
  const root = await mysql.createConnection({ host: HOST, port: PORT, user: USER, password: PASSWORD, multipleStatements: true })
  await root.query(`CREATE DATABASE ${name} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE ${name}`)
  if (schemaSql) await root.query(schemaSql)
  Object.assign(process.env, { DB_HOST: HOST, DB_PORT: String(PORT), DB_USERNAME: USER, DB_PASSWORD: PASSWORD, DB_NAME: name })
  const { ensureSchema, getPool } = await import('@/lib/server/db')
  return {
    name,
    root,
    ensureSchema,
    async close() {
      await getPool().end()
      await root.query(`DROP DATABASE ${name}`)
      await root.end()
    },
  }
}

export const readSchema = () => readFile('database/schema.sql', 'utf8')

export async function createAdmin(db: mysql.Connection) {
  const [r] = await db.execute<mysql.ResultSetHeader>("INSERT INTO admins (name, email, username, password_hash, role) VALUES ('Test Owner', 'owner@example.invalid', 'test-owner', 'x', 'super_admin')")
  return { adminId: r.insertId, role: 'super_admin' }
}

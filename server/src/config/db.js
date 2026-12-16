import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { initSchema } from '../db/schema.js';

// Turso (libSQL) is the only application database. Production uses
// TURSO_DATABASE_URL + TURSO_AUTH_TOKEN from the environment (Render).
// Local development defaults to an embedded file database so the app runs
// with zero configuration: file:database/local.db next to this repo.
let client = null;

function fmtLocalDateTime(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// libSQL accepts string | number | bigint | null | Uint8Array; normalize
// mysql2-era params (Date, boolean, plain objects) to those.
function toArg(v) {
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return fmtLocalDateTime(v);
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (v instanceof Uint8Array) return v;
  return JSON.stringify(v);
}

function plainRows(result) {
  return result.rows.map((row) => {
    const out = {};
    for (const col of result.columns) {
      const v = row[col];
      out[col] = typeof v === 'bigint' ? (v >= BigInt(-Number.MAX_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : String(v)) : v;
    }
    return out;
  });
}

function isRead(sql) {
  return /^\s*(SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(sql);
}

// Adapter exposing the mysql2-shaped surface the model layer was built on:
// query/execute -> [rows] for reads, [{ insertId, affectedRows }] for writes.
function makeAdapter(c) {
  async function run(sql, params = []) {
    const result = await c.execute({ sql, args: params.map(toArg) });
    if (isRead(sql)) return [plainRows(result)];
    return [{ insertId: Number(result.lastInsertRowid ?? 0), affectedRows: Number(result.rowsAffected ?? 0) }];
  }
  return {
    query: run,
    execute: run,
    raw: c,
  };
}

export async function connectDB() {
  let url = process.env.TURSO_DATABASE_URL || 'file:database/local.db';
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  if (url.startsWith('file:')) {
    const filePath = url.slice('file:'.length);
    if (filePath && filePath !== ':memory:') {
      // Resolve relative file DBs against the repo root so root-level and
      // npm-workspace launches share one local database.
      const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
      const abs = path.isAbsolute(filePath) ? filePath : path.join(repoRoot, filePath);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      url = `file:${abs.replace(/\\/g, '/')}`;
    }
  }
  client = createClient({ url, authToken });
  const pool = makeAdapter(client);
  await pool.query('PRAGMA foreign_keys = ON');
  if (url.startsWith('file:')) await pool.query('PRAGMA journal_mode = WAL');
  await initSchema(pool);
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS tables_count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  const host = url.replace(/^libsql:\/\//, 'https://').split('/')[2] || url;
  console.log(`[db] connected to Turso/libSQL ${host} (${rows[0].tables_count} tables)`);
  return 'turso';
}

export function getPool() {
  if (!client) throw new Error('Database client not initialized — call connectDB() first');
  return makeAdapter(client);
}

// Parameterized query helper used by the model layer and ad-hoc stats queries.
export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

export async function disconnectDB() {
  if (client) {
    client.close();
    client = null;
  }
}

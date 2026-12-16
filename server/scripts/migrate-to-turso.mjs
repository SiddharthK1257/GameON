// One-way data copy: local MySQL (server/.env) -> Turso/libSQL.
// Target: TURSO_DATABASE_URL/TURSO_AUTH_TOKEN env, or --local for the embedded
// file database (database/local.db). Preserves IDs and relationships; inserts
// are upserts so re-runs are safe. --dry-run prints source/target counts only.
// NEVER prints credentials.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { createClient } from '@libsql/client';
import { initSchema } from '../src/db/schema.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const dryRun = process.argv.includes('--dry-run');
const forceLocal = process.argv.includes('--local');

function parseEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}
const unq = (v) => (v || '').replace(/^['"]|['"]$/g, '');
const srcEnv = parseEnv(path.join(root, 'server/.env'));

const targetUrl = forceLocal
  ? `file:${path.join(root, 'database/local.db').replace(/\\/g, '/')}`
  : process.env.TURSO_DATABASE_URL;
if (!targetUrl && !dryRun) {
  console.error('[migrate-turso] Set TURSO_DATABASE_URL (+ TURSO_AUTH_TOKEN) or pass --local.');
  process.exit(1);
}
if (forceLocal) fs.mkdirSync(path.join(root, 'database'), { recursive: true });

const src = await mysql.createConnection({
  host: unq(srcEnv.DB_HOST) || '127.0.0.1',
  port: Number(unq(srcEnv.DB_PORT)) || 3306,
  user: unq(srcEnv.DB_USER || srcEnv.DB_USERNAME) || 'root',
  password: unq(srcEnv.DB_PASSWORD),
  database: unq(srcEnv.DB_NAME || srcEnv.DB_DATABASE) || 'gameon',
  charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true,
});
console.log(`[migrate-turso] source ${unq(srcEnv.DB_HOST) || '127.0.0.1'}:${Number(unq(srcEnv.DB_PORT)) || 3306}/${unq(srcEnv.DB_NAME || srcEnv.DB_DATABASE) || 'gameon'}`);

// FK-safe copy order (parents first) — same order the schema FKs require.
const ORDER = ['users', 'categories', 'games', 'game_categories', 'coupons', 'announcements',
  'groups', 'carts', 'wishlists', 'favourites', 'libraries', 'discovery_states', 'orders',
  'refunds', 'reviews', 'notifications', 'tokens', 'announcement_reads', 'community_posts',
  'comments', 'discussions', 'discussion_replies', 'friend_requests', 'blocks',
  'conversations', 'messages', 'game_activities', 'install_records', 'reports'];

const tgt = targetUrl ? createClient({ url: targetUrl, authToken: process.env.TURSO_AUTH_TOKEN || undefined }) : null;
if (tgt) {
  const shown = targetUrl.startsWith('file:') ? targetUrl : targetUrl.replace(/^libsql:\/\//, 'https://').split('/')[2];
  console.log(`[migrate-turso] target ${shown}`);
}

async function targetCount(t) {
  if (!tgt) return null;
  try {
    const r = await tgt.execute(`SELECT COUNT(*) AS c FROM \`${t}\``);
    return Number(r.rows[0].c);
  } catch { return 0; } // table not created yet
}

if (dryRun) {
  let total = 0;
  for (const t of ORDER) {
    const [[{ c }]] = await src.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    total += Number(c);
    const tc = await targetCount(t);
    console.log(`  ${t}: source=${c}${tc === null ? '' : ` target=${tc}`}`);
  }
  console.log(`[migrate-turso] dry-run only, ${total} source rows, nothing written`);
  await src.end(); tgt?.close();
  process.exit(0);
}

const adapter = { query: (sql, args = []) => tgt.execute({ sql, args }) };
await initSchema(adapter);
await tgt.execute('PRAGMA foreign_keys = OFF');

const fmtDate = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

let grand = 0;
for (const t of ORDER) {
  const [cols] = await src.query(
    `SELECT COLUMN_NAME AS name, DATA_TYPE AS dtype FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? ORDER BY ORDINAL_POSITION`, [t]);
  const names = cols.map((r) => r.name);
  const types = Object.fromEntries(cols.map((r) => [r.name, r.dtype]));
  const [rows] = await src.query(`SELECT * FROM \`${t}\``);
  if (!rows.length) { console.log(`  ${t}: 0 rows, skipping`); continue; }
  const conflict = t === 'game_categories' ? 'ON CONFLICT(game_id, category_id) DO NOTHING'
    : `ON CONFLICT(id) DO UPDATE SET ${names.filter((n) => n !== 'id').map((n) => `\`${n}\`=excluded.\`${n}\``).join(', ')}`;
  const sql = `INSERT INTO \`${t}\` (${names.map((n) => `\`${n}\``).join(',')}) VALUES (${names.map(() => '?').join(',')}) ${conflict}`;
  const toArg = (name, v) => {
    if (v === null || v === undefined) return null;
    const dt = types[name];
    if (v instanceof Date) return fmtDate(v);
    if (v instanceof Uint8Array) return v;
    if (typeof v === 'object') return JSON.stringify(v);
    if (['int', 'bigint', 'tinyint', 'smallint', 'mediumint', 'year'].includes(dt)) return Number(v);
    if (['double', 'float', 'decimal'].includes(dt)) return Number(v);
    return String(v);
  };
  for (let i = 0; i < rows.length; i += 100) {
    const stmts = rows.slice(i, i + 100).map((row) => ({ sql, args: names.map((n) => toArg(n, row[n])) }));
    await tgt.batch(stmts, 'write');
  }
  grand += rows.length;
  console.log(`  ${t}: copied ${rows.length}`);
}
await tgt.execute('PRAGMA foreign_keys = ON');
console.log(`[migrate-turso] done, ${grand} rows copied`);

// Verification 1: per-table counts.
console.log('[migrate-turso] verification counts (source -> target):');
let mismatch = 0;
for (const t of ORDER) {
  const [[a]] = await src.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
  const tc = await targetCount(t);
  if (Number(a.c) !== tc) mismatch++;
  console.log(`  ${t}: ${a.c} -> ${tc}${Number(a.c) !== tc ? '  MISMATCH' : ''}`);
}

// Verification 2: field-level integrity on the most sensitive tables.
// (Prints only mismatching ids — never field values such as hashes.)
async function checkFields(table, fields) {
  const [srcRows] = await src.query(`SELECT ${fields.join(',')} FROM \`${table}\` ORDER BY id`);
  const r = await tgt.execute(`SELECT ${fields.map((f) => `\`${f}\``).join(',')} FROM \`${table}\` ORDER BY id`);
  const tgtRows = r.rows.map((row) => Object.fromEntries(r.columns.map((c) => [c, row[c] === null ? null : String(row[c])])));
  let bad = 0;
  const n = Math.max(srcRows.length, tgtRows.length);
  for (let i = 0; i < n; i++) {
    const a = srcRows[i]; const b = tgtRows[i];
    if (!a || !b) { bad++; continue; }
    for (const f of fields) {
      const av = a[f] instanceof Date ? fmtDate(a[f]) : a[f] === null ? null : String(a[f]);
      if (av !== b[f]) { bad++; console.log(`  [mismatch] ${table} id=${a.id ?? i} field=${f}`); break; }
    }
  }
  console.log(`  ${table} field check (${fields.join(', ')}): ${bad === 0 ? 'MATCH' : `${bad} MISMATCHES`}`);
  return bad;
}
mismatch += await checkFields('users', ['id', 'username', 'email', 'password_hash']);
mismatch += await checkFields('games', ['id', 'slug', 'title', 'price']);
mismatch += await checkFields('orders', ['id', 'order_number', 'user_id', 'total', 'status']);

await src.end(); tgt.close();
console.log(mismatch === 0 ? '[migrate-turso] COUNTS AND SAMPLED FIELDS MATCH' : `[migrate-turso] ${mismatch} verification problem(s) — investigate before pointing production at Turso`);
process.exit(mismatch === 0 ? 0 : 2);

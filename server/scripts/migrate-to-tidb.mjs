// One-way data copy: local MySQL (server/.env) -> TiDB Cloud (.tidb.env or
// TIDB_* process env). Preserves IDs and relationships; inserts use
// ON DUPLICATE KEY UPDATE so re-runs are safe. Read-only with --dry-run.
// NEVER prints credentials.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { initSchema } from '../src/db/schema.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const dryRun = process.argv.includes('--dry-run');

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
const tidbFile = path.join(root, '.tidb.env');
const tgtRaw = process.env.DB_HOST && process.env.DB_PORT === '4000'
  ? process.env
  : fs.existsSync(tidbFile) ? parseEnv(tidbFile) : null;
if (!tgtRaw && !dryRun) {
  console.error('[migrate] No TiDB target found. Create .tidb.env (see .env.example) or set DB_* env vars with DB_PORT=4000.');
  process.exit(1);
}

function cfg(env, { sslDefault = false } = {}) {
  const port = Number(unq(env.DB_PORT)) || 3306;
  const useSsl = unq(env.DB_SSL) === 'true' || sslDefault || port === 4000;
  const caPath = path.join(root, 'certs/ca.pem');
  return {
    host: unq(env.DB_HOST) || '127.0.0.1', port,
    user: unq(env.DB_USER || env.DB_USERNAME) || 'root',
    password: unq(env.DB_PASSWORD),
    database: unq(env.DB_NAME || env.DB_DATABASE) || 'gameon',
    charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true,
    ...(useSsl ? { ssl: unq(env.DB_SSL_CA) ? { ca: unq(env.DB_SSL_CA).replace(/\\n/g, '\n') } : fs.existsSync(caPath) ? { ca: fs.readFileSync(caPath, 'utf8') } : {} } : {}),
  };
}

// FK-safe copy order (parents first).
const ORDER = ['users', 'categories', 'games', 'game_categories', 'coupons', 'announcements',
  'groups', 'carts', 'wishlists', 'favourites', 'libraries', 'discovery_states', 'orders',
  'refunds', 'reviews', 'notifications', 'tokens', 'announcement_reads', 'community_posts',
  'comments', 'discussions', 'discussion_replies', 'friend_requests', 'blocks',
  'conversations', 'messages', 'game_activities', 'install_records', 'reports'];

const src = await mysql.createConnection(cfg(srcEnv));
console.log(`[migrate] source ${cfg(srcEnv).host}:${cfg(srcEnv).port}/${cfg(srcEnv).database}`);

if (dryRun) {
  for (const t of ORDER) {
    const [[{ c }]] = await src.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    console.log(`  ${t}: ${c}`);
  }
  await src.end();
  console.log('[migrate] dry-run only, nothing written');
  process.exit(0);
}

const tgtCfg = cfg(tgtRaw, { sslDefault: true });
console.log(`[migrate] target ${tgtCfg.host}:${tgtCfg.port}/${tgtCfg.database} (TiDB, TLS on)`);
{ // TiDB may not have the database yet: create it before connecting to it.
  const { database, ...noDb } = tgtCfg;
  const boot = await mysql.createConnection(noDb);
  await boot.execute(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await boot.end();
}
const tgt = await mysql.createConnection(tgtCfg);
await initSchema(tgt); // CREATE TABLE IF NOT EXISTS — TiDB-safe DDL from schema.js
await tgt.query('SET FOREIGN_KEY_CHECKS=0');

let grand = 0;
for (const t of ORDER) {
  const [cols] = await src.query(`SELECT COLUMN_NAME AS name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? ORDER BY ORDINAL_POSITION`, [t]);
  const names = cols.map((r) => r.name);
  const [[{ c }]] = await src.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
  if (c === 0) { console.log(`  ${t}: 0 rows, skipping`); continue; }
  const [rows] = await src.query(`SELECT * FROM \`${t}\``);
  const updates = names.filter((n) => n !== 'id').map((n) => `\`${n}\`=VALUES(\`${n}\`)`).join(', ');
  const sql = `INSERT INTO \`${t}\` (${names.map((n) => `\`${n}\``).join(',')}) VALUES (${names.map(() => '?').join(',')})` +
    (updates ? ` ON DUPLICATE KEY UPDATE ${updates}` : ' ON DUPLICATE KEY UPDATE id=id');
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200);
    for (const row of batch) {
      await tgt.execute(sql, names.map((n) => {
        const v = row[n];
        return v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v;
      }));
    }
  }
  grand += rows.length;
  console.log(`  ${t}: copied ${rows.length}`);
}
await tgt.query('SET FOREIGN_KEY_CHECKS=1');
console.log(`[migrate] done, ${grand} rows copied`);

// Verify: compare counts source vs target.
console.log('[migrate] verification (source -> target):');
let mismatch = 0;
for (const t of ORDER) {
  const [[a]] = await src.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
  const [[b]] = await tgt.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
  if (a.c !== b.c) mismatch++;
  console.log(`  ${t}: ${a.c} -> ${b.c}${a.c !== b.c ? '  MISMATCH' : ''}`);
}
await src.end(); await tgt.end();
console.log(mismatch === 0 ? '[migrate] COUNTS MATCH' : `[migrate] ${mismatch} table(s) differ — investigate before pointing Render at TiDB`);
process.exit(mismatch === 0 ? 0 : 2);

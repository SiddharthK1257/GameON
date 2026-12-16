// Read-only database check: prints server version, table list and row
// counts. Never prints credentials. Usage:
//   node scripts/check-db.mjs [path-to-env-file]
// Defaults to ../../.tidb.env (repo root) when present, else server/.env.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const envPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : process.env.DB_HOST
    ? null // explicit shell env (e.g. TiDB test) wins over local server/.env
    : [path.join(root, '.tidb.env'), path.join(root, 'server/.env')].find((p) => fs.existsSync(p));

function parseEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

const env = envPath ? parseEnv(envPath) : { ...process.env };
const unq = (v) => (v || '').replace(/^['"]|['"]$/g, '');
const host = unq(env.DB_HOST) || '127.0.0.1';
const port = Number(unq(env.DB_PORT)) || 3306;
const user = unq(env.DB_USER || env.DB_USERNAME) || 'root';
const password = unq(env.DB_PASSWORD);
const database = unq(env.DB_NAME || env.DB_DATABASE) || 'gameon';
const useSsl = unq(env.DB_SSL) === 'true' || port === 4000;
const caPath = path.join(root, 'certs/ca.pem');
const ssl = useSsl
  ? (unq(env.DB_SSL_CA) ? { ca: unq(env.DB_SSL_CA).replace(/\\n/g, '\n') }
    : fs.existsSync(caPath) ? { ca: fs.readFileSync(caPath, 'utf8') } : {})
  : undefined;

console.log(`[check-db] ${host}:${port}/${database} ssl=${useSsl ? 'on' : 'off'} (env: ${envPath ? path.basename(envPath) : 'process env'})`);
const conn = await mysql.createConnection({ host, port, user, password, database, ssl, connectTimeout: 20000 });
try {
  const [[ver]] = await conn.query('SELECT VERSION() AS v');
  console.log(`[check-db] connected, server version: ${ver.v}`);
  const [tables] = await conn.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name",
  );
  console.log(`[check-db] ${tables.length} tables`);
  for (const row of tables) {
    const table_name = row.t;
    const [[{ c }]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table_name.replace(/`/g, '')}\``);
    console.log(`  ${table_name}: ${c}`);
  }
} finally {
  await conn.end();
}
console.log('[check-db] OK (read-only, nothing written)');

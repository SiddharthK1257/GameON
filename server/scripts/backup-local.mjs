// Fresh local MySQL backup via mysqldump. Reads credentials from server/.env
// at runtime; never prints them. Output: database-backup/gameon_backup_<ts>.sql
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
function parseEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}
const env = parseEnv(path.join(root, 'server/.env'));
const unq = (v) => (v || '').replace(/^['"]|['"]$/g, '');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(root, 'database-backup');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `gameon_backup_${stamp}.sql`);

const args = [
  `-h${unq(env.DB_HOST) || '127.0.0.1'}`,
  `-P${Number(unq(env.DB_PORT)) || 3306}`,
  `-u${unq(env.DB_USER || env.DB_USERNAME) || 'root'}`,
  '--single-transaction',
  '--no-tablespaces',
  `--result-file=${outFile}`,
  unq(env.DB_NAME || env.DB_DATABASE) || 'gameon',
];
const child = spawn('mysqldump', args, {
  env: { ...process.env, MYSQL_PWD: unq(env.DB_PASSWORD) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let err = '';
child.stderr.on('data', (d) => { err += d; });
child.on('error', (e) => { console.error('[backup] failed to launch mysqldump:', e.message); process.exit(1); });
child.on('close', (code) => {
  if (code !== 0) {
    console.error(`[backup] mysqldump exited ${code}`);
    if (err.trim()) console.error(err.trim().split('\n').slice(-3).join('\n'));
    process.exit(code || 1);
  }
  const size = fs.statSync(outFile).size;
  const ddl = fs.readFileSync(outFile, 'utf8').match(/CREATE TABLE/g)?.length || 0;
  console.log(`[backup] wrote ${path.relative(root, outFile)} (${size} bytes, ${ddl} CREATE TABLE statements)`);
});

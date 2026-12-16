import mysql from 'mysql2/promise';
import { initSchema } from '../db/schema.js';

let pool = null;

function poolConfig(database) {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    database: database || process.env.DB_NAME || process.env.DB_DATABASE || 'gameon',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // BIGINT primary keys come back as strings so 64-bit ids never lose
    // precision; INT/DATE/JSON columns are converted by the model layer.
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: false,
    decimalNumbers: true,
    charset: 'utf8mb4',
    connectTimeout: 20000,
    // Hosted MySQL providers (Aiven, PlanetScale, TiDB Cloud, …) require
    // TLS with certificate verification. Set DB_SSL=true; if the provider
    // uses its own CA (Aiven does), also set DB_SSL_CA to its PEM certificate
    // (with literal \n escapes is fine). Without DB_SSL_CA, Node verifies
    // against public roots.
    ...(process.env.DB_SSL === 'true'
      ? { ssl: process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replace(/\\n/g, '\n') } : {} }
      : {}),
  };
}

// Creates the database (if needed), builds the connection pool and applies
// the versioned schema (CREATE TABLE IF NOT EXISTS — safe on every boot).
export async function connectDB() {
  const dbName = process.env.DB_NAME || process.env.DB_DATABASE || 'gameon';
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error(`Invalid DB_NAME: ${dbName}`);

  const bootstrap = await mysql.createConnection(poolConfig(undefined));
  try {
    await bootstrap.execute(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await bootstrap.end();
  }

  pool = mysql.createPool(poolConfig(dbName));
  await initSchema(pool);
  const [rows] = await pool.query('SELECT COUNT(*) AS tables_count FROM information_schema.tables WHERE table_schema = DATABASE()');
  console.log(`[db] connected to MySQL ${process.env.DB_HOST || '127.0.0.1'}:${process.env.DB_PORT || 3306}/${dbName} (${rows[0].tables_count} tables)`);
  return 'mysql';
}

export function getPool() {
  if (!pool) throw new Error('Database pool not initialized — call connectDB() first');
  return pool;
}

// Parameterized query helper used by the model layer and ad-hoc stats queries.
export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

export async function disconnectDB() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

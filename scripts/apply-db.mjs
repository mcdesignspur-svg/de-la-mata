import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  for (const file of ['db/schema.sql', 'db/seed.sql']) {
    const sql = readFileSync(resolve(file), 'utf8');
    await client.query(sql);
    console.log(`aplicado ${file}`);
  }
} finally {
  await client.end();
}

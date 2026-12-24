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
  await client.query(readFileSync(resolve('db/schema.sql'), 'utf8'));
  console.log('aplicado db/schema.sql');

  const existing = await client.query('select count(*)::int as n from public.products');
  if (existing.rows[0].n === 0) {
    await client.query(readFileSync(resolve('db/seed.sql'), 'utf8'));
    console.log('aplicado db/seed.sql');
  } else {
    console.log('catálogo ya sembrado: no se reinicia el inventario');
  }
} finally {
  await client.end();
}

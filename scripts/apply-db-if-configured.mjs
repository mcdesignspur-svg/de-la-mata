import { spawnSync } from 'node:child_process';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('Sin DATABASE_URL: se omite la migración.');
  process.exit(0);
}

const result = spawnSync(process.execPath, ['scripts/apply-db.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url },
});
process.exit(result.status ?? 1);

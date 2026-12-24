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
  const ready = await client.query(`
    select
      exists(select 1 from pg_namespace where nspname = 'neon_auth') as neon_auth,
      exists(select 1 from pg_namespace where nspname = 'auth') as auth_schema,
      to_regprocedure('auth.user_id()') is not null as auth_user_id,
      exists(select 1 from pg_roles where rolname = 'anonymous') as anonymous_role,
      exists(select 1 from pg_roles where rolname = 'authenticated') as authenticated_role,
      exists(select 1 from pg_roles where rolname = 'authenticator') as authenticator_role
  `);
  const status = ready.rows[0];
  console.log(
    `neon_auth=${status.neon_auth} auth_schema=${status.auth_schema} auth_user_id=${status.auth_user_id} anonymous=${status.anonymous_role} authenticated=${status.authenticated_role} authenticator=${status.authenticator_role}`,
  );

  // El Data API crea estos roles. Si ya existen sin el Data API, Neon rechaza
  // Enable Data API con "anonymous role already exists".
  // authenticator o el schema auth indican que el Data API ya está activo.
  const dataApiReady = status.authenticator_role || status.auth_schema;
  if (!dataApiReady) {
    if (status.anonymous_role || status.authenticated_role) {
      await client.query(`
        do $$
        declare
          pol record;
          r text;
        begin
          foreach r in array array['anonymous', 'authenticated']
          loop
            if exists (select 1 from pg_roles where rolname = r) then
              execute format('revoke all on schema public from %I', r);
              execute format('revoke all on all tables in schema public from %I', r);
              execute format('revoke all on all sequences in schema public from %I', r);
              execute format('revoke all on all functions in schema public from %I', r);
            end if;
          end loop;

          for pol in
            select policyname, tablename
            from pg_policies
            where schemaname = 'public'
          loop
            execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
          end loop;

          foreach r in array array['anonymous', 'authenticated']
          loop
            if exists (select 1 from pg_roles where rolname = r) then
              execute format('drop role %I', r);
            end if;
          end loop;
        end
        $$;
      `);
      console.log('roles anonymous y authenticated retirados: el Data API tiene que crearlos');
    }
    console.log('Data API todavía no está activo: se omite el schema hasta que existan sus roles');
    process.exitCode = 0;
  } else if (!status.anonymous_role || !status.authenticated_role) {
    throw new Error('El Data API está activo, pero faltan los roles anonymous o authenticated.');
  } else {
    await client.query('begin');
    try {
      await client.query(readFileSync(resolve('db/schema.sql'), 'utf8'));
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
    console.log('aplicado db/schema.sql');

    const existing = await client.query('select count(*)::int as n from public.products');
    if (existing.rows[0].n === 0) {
      await client.query(readFileSync(resolve('db/seed.sql'), 'utf8'));
      console.log('aplicado db/seed.sql');
    } else {
      console.log('catálogo ya sembrado: no se reinicia el inventario');
    }
  }
} finally {
  await client.end();
}

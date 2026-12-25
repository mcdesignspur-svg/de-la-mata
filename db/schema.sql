-- De La Mata MVP schema for Neon Postgres + Managed Better Auth + Data API.
-- Apply after Auth and the Data API are enabled on the branch.
-- public.current_user_id() uses auth.user_id() when the Data API installed it.
-- If that schema is missing, it reads the JWT sub claim the Data API sets.

create extension if not exists pgcrypto;

-- Los roles anonymous y authenticated los crea el Data API.
-- Si el schema los crea antes, activar el Data API falla con "anonymous role already exists".

create or replace function public.current_user_id()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_id text;
  v_claims text;
begin
  if to_regprocedure('auth.user_id()') is not null then
    begin
      v_id := auth.user_id();
      if v_id is not null and v_id <> '' then
        return v_id;
      end if;
    exception
      when others then
        null;
    end;
  end if;

  v_id := nullif(current_setting('request.jwt.claim.sub', true), '');
  if v_id is not null then
    return v_id;
  end if;

  v_claims := nullif(current_setting('request.jwt.claims', true), '');
  if v_claims is null then
    return null;
  end if;

  begin
    return nullif(v_claims::jsonb ->> 'sub', '');
  exception
    when others then
      return null;
  end;
end;
$$;

revoke all on function public.current_user_id() from public;
grant execute on function public.current_user_id() to anonymous, authenticated;

create table if not exists public.profiles (
  user_id text primary key default (public.current_user_id()),
  role text not null check (role in ('consumidor', 'bonafide', 'patio')),
  status text not null check (status in ('pending', 'active', 'rejected')),
  is_admin boolean not null default false,
  name text not null,
  email text not null,
  phone text,
  town text,
  farm_name text,
  cuerdas numeric(8, 2),
  bonafide_id text,
  produces text,
  monthly_estimate text,
  vouched_by_name text,
  vouched_by_bonafide text,
  household_size integer,
  pickup_id text,
  cajita_interested boolean not null default false,
  farm_slug text,
  created_at timestamptz not null default now(),
  constraint profiles_household_positive check (household_size is null or household_size > 0)
);

create table if not exists public.farms (
  slug text primary key,
  owner_user_id text references public.profiles (user_id) on delete set null,
  name text not null,
  farmer text not null,
  bio text not null default '',
  region text not null,
  barrio text not null default '',
  distance_mi numeric(6, 1) not null default 0,
  rating numeric(2, 1) not null default 0,
  reviews integer not null default 0,
  cuerdas numeric(8, 2) not null default 0,
  crops integer not null default 0,
  harvests integer not null default 0,
  organic boolean not null default false,
  tier text not null check (tier in ('bonafide', 'patio')),
  since integer not null default 0,
  generation integer not null default 0,
  in_harvest jsonb not null default '[]'::jsonb,
  story text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.farms alter column since set default 0;
alter table public.farms alter column generation set default 0;

-- Las fichas aprobadas en la app no traen año ni generación. No inventar 2026 ni 1ª generación.
update public.farms
set since = 0, generation = 0
where owner_user_id is not null
  and barrio = ''
  and since = 2026
  and generation = 1;

create table if not exists public.pickup_points (
  id text primary key,
  name text not null,
  type text not null check (type in ('iglesia', 'centro', 'mercado', 'finca')),
  street text not null,
  town text not null,
  distance_mi numeric(6, 1) not null default 0,
  schedule text not null,
  farm_count integer not null default 0,
  open boolean not null default true,
  map_x numeric(4, 3) not null,
  map_y numeric(4, 3) not null
);

create table if not exists public.products (
  id text primary key,
  farm_slug text not null references public.farms (slug) on delete cascade,
  kind text not null,
  name text not null,
  base_price numeric(10, 2) not null check (base_price >= 0),
  unit text not null check (unit in ('lb', 'u', 'racimo', 'manojo')),
  organic boolean not null default false,
  stock numeric(10, 2) not null default 0 check (stock >= 0),
  freshness_grade text not null check (freshness_grade in ('A', 'B', 'C')),
  freshness_note text not null default '',
  harvested_hours_ago integer not null default 0 check (harvested_hours_ago >= 0),
  price_multiplier numeric(4, 2) not null default 1 check (price_multiplier > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_user_id text not null references public.profiles (user_id),
  pickup_id text not null references public.pickup_points (id),
  status text not null default 'reservado' check (status in ('reservado', 'empacado', 'recogido', 'cancelado')),
  payment_status text not null default 'unpaid' check (payment_status = 'unpaid'),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  tip numeric(10, 2) not null default 0 check (tip >= 0),
  total numeric(10, 2) not null check (total >= 0),
  buyer_name text not null default '',
  buyer_phone text not null default '',
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists buyer_name text not null default '';
alter table public.orders add column if not exists buyer_phone text not null default '';

update public.orders as o
set buyer_name = p.name
from public.profiles as p
where p.user_id = o.buyer_user_id
  and o.buyer_name = '';

update public.orders as o
set buyer_phone = coalesce(p.phone, '')
from public.profiles as p
where p.user_id = o.buyer_user_id
  and o.buyer_phone = ''
  and coalesce(p.phone, '') <> '';

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id text not null references public.products (id),
  farm_slug text not null references public.farms (slug),
  name text not null,
  qty numeric(10, 2) not null check (qty > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0),
  fulfillment_status text not null default 'reservado' check (fulfillment_status in ('reservado', 'empacado', 'recogido'))
);

alter table public.order_items add column if not exists fulfillment_status text not null default 'reservado';

do $$
begin
  alter table public.order_items
    add constraint order_items_fulfillment_status_check
    check (fulfillment_status in ('reservado', 'empacado', 'recogido'));
exception
  when duplicate_object then null;
end $$;

update public.order_items as oi
set fulfillment_status = o.status
from public.orders as o
where o.id = oi.order_id
  and o.status in ('empacado', 'recogido')
  and oi.fulfillment_status = 'reservado';

create table if not exists public.cajita_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles (user_id),
  size text not null check (size in ('pareja', 'familia', 'comunidad')),
  pickup_id text not null references public.pickup_points (id),
  name text not null,
  email text not null,
  status text not null default 'reservada' check (status in ('reservada', 'pausada', 'cancelada')),
  created_at timestamptz not null default now()
);

create index if not exists farms_owner_user_id_idx on public.farms (owner_user_id);
create index if not exists products_farm_slug_idx on public.products (farm_slug);
create index if not exists orders_buyer_user_id_idx on public.orders (buyer_user_id);
create index if not exists orders_pickup_id_idx on public.orders (pickup_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_farm_slug_idx on public.order_items (farm_slug);
create index if not exists order_items_product_id_idx on public.order_items (product_id);
create index if not exists cajita_reservations_user_id_idx on public.cajita_reservations (user_id);
create index if not exists profiles_status_idx on public.profiles (status);

alter table public.profiles
  drop constraint if exists profiles_pickup_id_fkey;
alter table public.profiles
  add constraint profiles_pickup_id_fkey
  foreign key (pickup_id) references public.pickup_points (id);

alter table public.profiles
  drop constraint if exists profiles_farm_slug_fkey;
alter table public.profiles
  add constraint profiles_farm_slug_fkey
  foreign key (farm_slug) references public.farms (slug);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where user_id = public.current_user_id() and is_admin = true
  );
$$;

create or replace function public.can_read_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and (
        o.buyer_user_id = public.current_user_id()
        or public.is_admin()
        or exists (
          select 1
          from public.order_items oi
          join public.farms f on f.slug = oi.farm_slug
          where oi.order_id = o.id
            and f.owner_user_id = public.current_user_id()
        )
      )
  );
$$;

create or replace function public.owns_farm(p_farm_slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farms f
    join public.profiles p on p.user_id = f.owner_user_id
    where f.slug = p_farm_slug
      and f.owner_user_id = public.current_user_id()
      and p.status = 'active'
      and p.role in ('bonafide', 'patio')
  );
$$;

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The Data API runs requests as authenticated or anonymous. A direct owner
  -- session, such as the Neon SQL editor, can promote the first admin.
  if current_setting('role', true) is distinct from 'authenticated'
     and current_setting('role', true) is distinct from 'anonymous' then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.user_id := public.current_user_id();
    new.is_admin := false;
    if new.role = 'consumidor' then
      new.status := 'active';
    else
      new.status := 'pending';
    end if;
    new.farm_slug := null;
    return new;
  end if;
  new.user_id := old.user_id;
  new.role := old.role;
  new.status := old.status;
  new.is_admin := old.is_admin;
  new.farm_slug := old.farm_slug;
  new.email := old.email;
  return new;
end;
$$;

drop trigger if exists profiles_protect_privileges on public.profiles;
create trigger profiles_protect_privileges
before insert or update on public.profiles
for each row execute function public.protect_profile_privileges();

create or replace function public.place_order(
  p_pickup_id text,
  p_tip numeric,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user text := public.current_user_id();
  v_profile public.profiles%rowtype;
  v_order_id uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_farm public.farms%rowtype;
  v_qty numeric(10, 2);
  v_unit numeric(10, 2);
  v_line numeric(10, 2);
  v_subtotal numeric(10, 2) := 0;
  v_tip numeric(10, 2) := coalesce(p_tip, 0);
  v_month_sold numeric(10, 2);
begin
  if v_user is null then
    raise exception 'Necesitas entrar a tu cuenta para reservar.';
  end if;

  select * into v_profile from public.profiles where user_id = v_user;
  if not found or v_profile.role <> 'consumidor' or v_profile.status <> 'active' then
    raise exception 'Solo una cuenta de consumidor activa puede reservar.';
  end if;

  if v_tip < 0 then
    raise exception 'El aporte no puede ser negativo.';
  end if;

  if not exists (select 1 from public.pickup_points where id = p_pickup_id) then
    raise exception 'Ese punto de recogido no existe.';
  end if;

  if not (
    length(regexp_replace(coalesce(v_profile.phone, ''), '\D', '', 'g')) = 10
    or (
      length(regexp_replace(coalesce(v_profile.phone, ''), '\D', '', 'g')) = 11
      and left(regexp_replace(coalesce(v_profile.phone, ''), '\D', '', 'g'), 1) = '1'
    )
  ) then
    raise exception 'Añade un teléfono de 10 dígitos en tu cuenta para reservar.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío.';
  end if;

  insert into public.orders (buyer_user_id, buyer_name, buyer_phone, pickup_id, subtotal, tip, total)
  values (v_user, v_profile.name, coalesce(v_profile.phone, ''), p_pickup_id, 0, v_tip, v_tip)
  returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item ->> 'qty')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida.';
    end if;

    select * into v_product
    from public.products
    where id = v_item ->> 'productId'
    for update;

    if not found or not v_product.active then
      raise exception 'Un producto del carrito ya no está disponible.';
    end if;
    if v_product.stock < v_qty then
      raise exception 'No hay suficiente % .', v_product.name;
    end if;

    select * into v_farm from public.farms where slug = v_product.farm_slug;
    if not found or not v_farm.published then
      raise exception 'La finca de % no está activa.', v_product.name;
    end if;

    v_unit := round(v_product.base_price * v_product.price_multiplier, 2);
    v_line := round(v_unit * v_qty, 2);

    if v_farm.tier = 'patio' then
      select coalesce(sum(oi.line_total), 0) into v_month_sold
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.farm_slug = v_farm.slug
        and o.status <> 'cancelado'
        and o.created_at >= (
          date_trunc('month', timezone('America/Puerto_Rico', now()))
          at time zone 'America/Puerto_Rico'
        );
      if v_month_sold + v_line > 500 then
        raise exception 'El patio de % llegó al tope de $500 este mes.', v_farm.name;
      end if;
    end if;

    update public.products
    set stock = stock - v_qty, updated_at = now()
    where id = v_product.id;

    insert into public.order_items (order_id, product_id, farm_slug, name, qty, unit_price, line_total)
    values (v_order_id, v_product.id, v_product.farm_slug, v_product.name, v_qty, v_unit, v_line);

    v_subtotal := v_subtotal + v_line;
  end loop;

  update public.orders
  set subtotal = v_subtotal, total = v_subtotal + v_tip
  where id = v_order_id;

  return v_order_id;
end;
$$;

create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user text := public.current_user_id();
  v_order public.orders%rowtype;
  v_is_seller boolean;
begin
  if v_user is null then
    raise exception 'Necesitas entrar a tu cuenta.';
  end if;
  if p_status not in ('empacado', 'recogido', 'cancelado') then
    raise exception 'Estado no permitido.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado.';
  end if;

  select exists (
    select 1
    from public.order_items oi
    join public.farms f on f.slug = oi.farm_slug
    where oi.order_id = p_order_id and f.owner_user_id = v_user
  ) into v_is_seller;

  if p_status = 'cancelado' then
    if v_order.buyer_user_id <> v_user and not public.is_admin() then
      raise exception 'Solo quien reservó puede cancelar.';
    end if;
    if v_order.status <> 'reservado' then
      raise exception 'Solo se cancela un pedido reservado.';
    end if;
    if exists (
      select 1 from public.order_items
      where order_id = p_order_id and fulfillment_status <> 'reservado'
    ) then
      raise exception 'Solo se cancela un pedido reservado.';
    end if;
    update public.products p
    set stock = p.stock + oi.qty, updated_at = now()
    from public.order_items oi
    where oi.order_id = p_order_id and oi.product_id = p.id;
    update public.orders set status = 'cancelado' where id = p_order_id;
    return;
  end if;

  if not v_is_seller and not public.is_admin() then
    raise exception 'Solo la finca puede actualizar este pedido.';
  end if;
  if v_order.status = 'cancelado' then
    raise exception 'El pedido está cancelado.';
  end if;

  if public.is_admin() then
    if p_status = 'empacado' then
      update public.order_items
      set fulfillment_status = 'empacado'
      where order_id = p_order_id and fulfillment_status = 'reservado';
    else
      update public.order_items
      set fulfillment_status = 'recogido'
      where order_id = p_order_id and fulfillment_status in ('reservado', 'empacado');
    end if;
  elsif p_status = 'empacado' then
    update public.order_items oi
    set fulfillment_status = 'empacado'
    from public.farms f
    where oi.order_id = p_order_id
      and oi.farm_slug = f.slug
      and f.owner_user_id = v_user
      and oi.fulfillment_status = 'reservado';
    if not found then
      raise exception 'El pedido no está reservado.';
    end if;
  else
    update public.order_items oi
    set fulfillment_status = 'recogido'
    from public.farms f
    where oi.order_id = p_order_id
      and oi.farm_slug = f.slug
      and f.owner_user_id = v_user
      and oi.fulfillment_status in ('reservado', 'empacado');
    if not found then
      raise exception 'El pedido no se puede marcar recogido.';
    end if;
  end if;

  update public.orders
  set status = case
    when not exists (
      select 1 from public.order_items
      where order_id = p_order_id and fulfillment_status <> 'recogido'
    ) then 'recogido'
    when not exists (
      select 1 from public.order_items
      where order_id = p_order_id and fulfillment_status = 'reservado'
    ) then 'empacado'
    else 'reservado'
  end
  where id = p_order_id;
end;
$$;

create or replace function public.review_profile(p_user_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_slug text;
begin
  if not public.is_admin() then
    raise exception 'Solo un admin puede revisar cuentas.';
  end if;
  if p_status not in ('active', 'rejected') then
    raise exception 'Estado no permitido.';
  end if;

  select * into v_profile from public.profiles where user_id = p_user_id for update;
  if not found or v_profile.role not in ('bonafide', 'patio') then
    raise exception 'Esa cuenta no está pendiente de revisión.';
  end if;

  if p_status = 'rejected' then
    update public.profiles set status = 'rejected' where user_id = p_user_id;
    update public.farms set published = false where owner_user_id = p_user_id;
    return;
  end if;

  v_slug := coalesce(
    v_profile.farm_slug,
    lower(regexp_replace(coalesce(v_profile.farm_name, v_profile.name), '[^a-zA-Z0-9]+', '-', 'g'))
      || '-' || substr(replace(p_user_id, '-', ''), 1, 6)
  );

  insert into public.farms (
    slug, owner_user_id, name, farmer, bio, region, barrio, cuerdas, tier, since, generation, published, story
  ) values (
    v_slug,
    p_user_id,
    coalesce(nullif(v_profile.farm_name, ''), 'Patio de ' || v_profile.name),
    v_profile.name,
    coalesce(v_profile.produces, ''),
    coalesce(v_profile.town, 'Puerto Rico'),
    '',
    coalesce(v_profile.cuerdas, 0),
    case when v_profile.role = 'bonafide' then 'bonafide' else 'patio' end,
    0,
    0,
    true,
    coalesce(v_profile.produces, '')
  )
  on conflict (slug) do update
    set owner_user_id = excluded.owner_user_id,
        published = true,
        name = excluded.name,
        farmer = excluded.farmer;

  update public.profiles
  set status = 'active', farm_slug = v_slug
  where user_id = p_user_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.farms enable row level security;
alter table public.pickup_points enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.cajita_reservations enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (user_id = public.current_user_id() or public.is_admin());

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
for insert to authenticated
with check (user_id = public.current_user_id());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
for update to authenticated
using (user_id = public.current_user_id() or public.is_admin())
with check (user_id = public.current_user_id() or public.is_admin());

drop policy if exists farms_public_read on public.farms;
create policy farms_public_read on public.farms
for select to anonymous, authenticated
using (published = true or owner_user_id = public.current_user_id() or public.is_admin());

drop policy if exists farms_owner_update on public.farms;
create policy farms_owner_update on public.farms
for update to authenticated
using (owner_user_id = public.current_user_id())
with check (owner_user_id = public.current_user_id());

drop policy if exists pickup_public_read on public.pickup_points;
create policy pickup_public_read on public.pickup_points
for select to anonymous, authenticated
using (true);

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
for select to anonymous, authenticated
using (
  active = true
  or public.owns_farm(farm_slug)
  or public.is_admin()
);

drop policy if exists products_owner_write on public.products;
create policy products_owner_write on public.products
for insert to authenticated
with check (public.owns_farm(farm_slug));

drop policy if exists products_owner_update on public.products;
create policy products_owner_update on public.products
for update to authenticated
using (public.owns_farm(farm_slug))
with check (public.owns_farm(farm_slug));

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders
for select to authenticated
using (public.can_read_order(id));

drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items
for select to authenticated
using (public.can_read_order(order_id));

drop policy if exists cajita_own on public.cajita_reservations;
create policy cajita_own on public.cajita_reservations
for all to authenticated
using (user_id = public.current_user_id() or public.is_admin())
with check (user_id = public.current_user_id());

grant usage on schema public to anonymous, authenticated;
grant select on public.farms, public.products, public.pickup_points to anonymous, authenticated;
grant update (name, farmer, bio, region, cuerdas, story) on public.farms to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.products to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant select, insert, update on public.cajita_reservations to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke all on function public.place_order(text, numeric, jsonb) from public;
revoke all on function public.set_order_status(uuid, text) from public;
revoke all on function public.review_profile(text, text) from public;
revoke all on function public.can_read_order(uuid) from public;
grant execute on function public.place_order(text, numeric, jsonb) to authenticated;
grant execute on function public.set_order_status(uuid, text) to authenticated;
grant execute on function public.review_profile(text, text) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_read_order(uuid) to authenticated;
grant execute on function public.owns_farm(text) to authenticated, anonymous;

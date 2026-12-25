-- Initial catalog. Safe to re-run: upserts by primary key.

insert into public.pickup_points (id, name, type, street, town, distance_mi, schedule, farm_count, open, map_x, map_y) values
  ('san-felipe', 'Iglesia San Felipe', 'iglesia', 'Calle Betances', 'Arecibo', 1.8, 'Sábado · 8am–11am', 18, true, 0.44, 0.36),
  ('plaza-utuado', 'Plaza de Utuado', 'mercado', 'Calle Justo Ortiz', 'Utuado', 12.4, 'Domingo · 7am–1pm', 24, false, 0.62, 0.58),
  ('centro-jayuya', 'Centro Comunal Jayuya', 'centro', 'Carr. 144', 'Jayuya', 18.2, 'Sábado · 9am–12pm', 11, true, 0.21, 0.45),
  ('plaza-arecibo', 'Plaza del Mercado Arecibo', 'mercado', 'Avenida Hostos', 'Arecibo', 0.8, 'Sábado · 6am–2pm', 32, true, 0.38, 0.48)
on conflict (id) do update set
  name = excluded.name,
  schedule = excluded.schedule,
  open = excluded.open;

insert into public.farms (
  slug, name, farmer, bio, region, barrio, distance_mi, rating, reviews, cuerdas, crops, harvests,
  organic, tier, since, generation, in_harvest, story, published
) values
  ('hacienda-los-robles', 'Hacienda Los Robles', 'Don Tito Feliciano', 'Cuarta generación cultivando en las montañas de Utuado.', 'Utuado', 'Barrio Caguana', 28, 4.9, 142, 32, 18, 214, true, 'bonafide', 1987, 4,
    '[{"kind":"aguacate","name":"Aguacate","status":"listo"},{"kind":"cafe","name":"Café","status":"tostado"},{"kind":"platano","name":"Plátano","status":"listo"},{"kind":"yautia","name":"Yautía","status":"en 2 sem"},{"kind":"mango","name":"Mango","status":"en 3 sem"}]'::jsonb,
    'Don Tito heredó la finca de su abuelo. Cultiva sin químicos desde 2002, y abastece a tres restaurantes de Cabo Rojo además de la cajita semanal.', true),
  ('conuco-don-tito', 'Conuco de Don Tito', 'Don Tito Rivera', 'Plátano y recao todo el año en las laderas de Jayuya.', 'Jayuya', 'Barrio Coabey', 2.1, 4.7, 88, 12, 9, 96, false, 'bonafide', 2003, 2,
    '[{"kind":"platano","name":"Plátano","status":"listo"},{"kind":"lechuga","name":"Lechuga","status":"listo"},{"kind":"tomate","name":"Tomate","status":"en 1 sem"}]'::jsonb,
    'Conuco familiar de seis cuerdas que se expandió a doce tras Huracán María. Don Tito siembra rotando con leguminosas para mantener el suelo.', true),
  ('batey-la-ceiba', 'Batey La Ceiba', 'Yari Maldonado', 'Cooperativa de tres familias en el norte de Arecibo.', 'Arecibo', 'Barrio Esperanza', 6.8, 4.8, 56, 22, 14, 134, true, 'bonafide', 1995, 3,
    '[{"kind":"yautia","name":"Yautía","status":"listo"},{"kind":"calabaza","name":"Calabaza","status":"listo"},{"kind":"quenepa","name":"Quenepa","status":"en 4 sem"}]'::jsonb,
    'Tres familias trabajando 22 cuerdas en cooperativa. Comparten equipos, semillas, y el riesgo de cada cosecha.', true),
  ('hacienda-utuado', 'Hacienda Utuado', 'Carmen Reyes', 'Café de altura, tostado en finca, desde 1962.', 'Utuado', 'Barrio Mameyes', 28, 5.0, 203, 48, 4, 62, true, 'bonafide', 1962, 3,
    '[{"kind":"cafe","name":"Café arábica","status":"tostado"},{"kind":"cafe","name":"Café typica","status":"en cosecha"}]'::jsonb,
    'Café de sombra en altura, beneficio húmedo en finca. Carmen sigue tostando en máquina de su abuelo, ajustada con sensores nuevos.', true),
  ('patio-doña-luisa', 'Patio de Doña Luisa', 'Doña Luisa Padilla', 'Tres árboles de quenepa y un palo de aguacate en el patio.', 'Camuy', 'Barrio Yeguada', 4.4, 4.9, 12, 0.3, 4, 9, true, 'patio', 2024, 1,
    '[{"kind":"quenepa","name":"Quenepa","status":"listo"},{"kind":"aguacate","name":"Aguacate","status":"en 2 sem"}]'::jsonb,
    'Doña Luisa lleva treinta años en su casa de Camuy. Los árboles del patio dan más de lo que ella sola consume — la app le da un canal legal y simple para vender el excedente sin formalizar una finca.', true)
on conflict (slug) do update set
  name = excluded.name,
  published = true;

insert into public.products (
  id, farm_slug, kind, name, base_price, unit, organic, stock,
  freshness_grade, freshness_note, harvested_hours_ago, price_multiplier, active
) values
  ('aguacate-robles', 'hacienda-los-robles', 'aguacate', 'Aguacate criollo', 3.50, 'lb', true, 40, 'A', 'cortado hoy 6am', 6, 1.0, true),
  ('platano-tito', 'conuco-don-tito', 'platano', 'Plátano maduro', 0.75, 'u', false, 80, 'B', 'cortado ayer', 28, 1.0, true),
  ('cafe-utuado', 'hacienda-utuado', 'cafe', 'Café de altura', 18.00, 'lb', true, 24, 'A', 'tostado el 18', 60, 1.0, true),
  ('yautia-ceiba', 'batey-la-ceiba', 'yautia', 'Yautía blanca', 2.80, 'lb', true, 36, 'B', 'cosechada ayer', 30, 1.0, true),
  ('mango-robles', 'hacienda-los-robles', 'mango', 'Mango mayagüezano', 1.20, 'u', true, 30, 'C', 'maduro · consumir hoy', 72, 0.7, true),
  ('calabaza-ceiba', 'batey-la-ceiba', 'calabaza', 'Calabaza criolla', 4.50, 'u', true, 18, 'A', 'cosechada hoy', 4, 1.0, true),
  ('lechuga-tito', 'conuco-don-tito', 'lechuga', 'Lechuga del campo', 2.50, 'u', false, 22, 'A', 'cortada hoy 7am', 5, 1.0, true),
  ('tomate-tito', 'conuco-don-tito', 'tomate', 'Tomate cherry', 5.50, 'lb', false, 16, 'B', 'cortado ayer', 24, 1.0, true),
  ('quenepa-vecina', 'patio-doña-luisa', 'quenepa', 'Quenepa criolla', 3.00, 'lb', true, 12, 'A', 'recogida hoy del árbol', 3, 1.0, true)
on conflict (id) do update set
  base_price = excluded.base_price,
  stock = excluded.stock,
  active = true;

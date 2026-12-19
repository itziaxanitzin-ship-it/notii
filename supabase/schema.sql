-- Esquema inicial para Supabase (PostgreSQL - Free Tier)
-- Ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase.

-- 1. Fuentes de noticias (RSS / API)
create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'rss' check (type in ('rss', 'api')),
  url text not null unique,
  category text not null default 'general' check (category in ('marvel_dc', 'indie', 'general', 'geek', 'series', 'anime', 'games')),
  weight int not null default 2,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Noticias recopiladas y puntuadas
create table if not exists public.news_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  source_name text not null,
  title text not null,
  title_es text,
  url text not null unique,
  summary text,
  summary_es text,
  og_image_url text,
  imdb_id text,
  tmdb_image_url text,
  category text not null default 'general',
  relevance_score int not null default 0,
  source_count int not null default 1,
  used_for_post boolean not null default false,
  last_shown_at timestamptz,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  snippet text,
  ai_category text check (ai_category is null or ai_category in ('cine', 'series', 'anime', 'videojuegos', 'marvel_dc', 'geek')),
  ai_editorial_score smallint check (ai_editorial_score is null or (ai_editorial_score >= 1 and ai_editorial_score <= 10)),
  ai_is_filler boolean not null default false,
  ai_story_key text,
  ai_classified_at timestamptz,
  ai_attempts smallint not null default 0
);

create index if not exists idx_news_items_fetched_at on public.news_items(fetched_at desc);
create index if not exists idx_news_items_relevance on public.news_items(relevance_score desc);
create index if not exists idx_news_items_ai_pending on public.news_items(fetched_at desc) where ai_classified_at is null;
create index if not exists idx_news_items_ai_story_key on public.news_items(ai_story_key) where ai_story_key is not null;

-- 3. Resumen diario
create table if not exists public.daily_summaries (
  id uuid primary key default gen_random_uuid(),
  summary_date date not null unique,
  content_markdown text not null,
  highlights_json jsonb not null default '[]'::jsonb,
  news_item_ids jsonb not null default '[]'::jsonb,
  generated_at timestamptz not null default now()
);

-- 4. Ciclos horarios (08:00 a 19:00, ventana de 10 minutos)
create table if not exists public.hourly_cycles (
  id uuid primary key default gen_random_uuid(),
  cycle_date date not null,
  cycle_hour int not null check (cycle_hour >= 0 and cycle_hour <= 23),
  cycle_minute int not null default 0 check (cycle_minute in (0, 30)),
  status text not null default 'waiting_selection' check (status in ('waiting_selection', 'completed_manual', 'completed_auto', 'skipped')),
  window_opens_at timestamptz not null,
  window_closes_at timestamptz not null,
  selected_news_id uuid references public.news_items(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(cycle_date, cycle_hour, cycle_minute)
);

-- 5. Candidatas propuestas en cada ciclo (top 3-5)
create table if not exists public.cycle_candidates (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.hourly_cycles(id) on delete cascade,
  news_item_id uuid not null references public.news_items(id) on delete cascade,
  rank_order int not null check (rank_order >= 1 and rank_order <= 10),
  unique(cycle_id, news_item_id)
);

-- 6. Posts generados (texto + plantilla 1080x1080)
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid references public.hourly_cycles(id) on delete set null,
  news_item_id uuid references public.news_items(id) on delete set null,
  badge text not null default 'NOTICIA',
  titulo_blanco text not null,
  titulo_amarillo text not null,
  post_copy text not null,
  hashtags text not null default '',
  selected_image_url text,
  image_source text check (image_source in ('news_og', 'tmdb_imdb', 'wikipedia', 'ai_generated', 'user_upload')),
  image_options_json jsonb not null default '[]'::jsonb,
  is_copied boolean not null default false,
  created_at timestamptz not null default now(),
  unique(cycle_id, news_item_id)
);

-- 7. Suscripciones Web Push (iOS PWA)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Seguridad: Habilitar RLS (solo usuarios autenticados acceden desde el cliente;
-- los endpoints /api/cron/* usan SUPABASE_SERVICE_ROLE_KEY en el servidor)
alter table public.sources enable row level security;
alter table public.news_items enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.hourly_cycles enable row level security;
alter table public.cycle_candidates enable row level security;
alter table public.posts enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "Auth read sources" on public.sources for select to authenticated using (true);
create policy "Auth write sources" on public.sources for all to authenticated using (true) with check (true);
create policy "Auth read news" on public.news_items for select to authenticated using (true);
create policy "Auth read summaries" on public.daily_summaries for select to authenticated using (true);
create policy "Auth read cycles" on public.hourly_cycles for select to authenticated using (true);
create policy "Auth update cycles" on public.hourly_cycles for update to authenticated using (true);
create policy "Auth read candidates" on public.cycle_candidates for select to authenticated using (true);
create policy "Auth read posts" on public.posts for select to authenticated using (true);
create policy "Auth update posts" on public.posts for update to authenticated using (true);
create policy "Auth manage own push" on public.push_subscriptions for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Fuentes RSS iniciales (cine comercial, indie, geek, Marvel/DC)
insert into public.sources (name, type, url, category, weight) values
  ('Variety Film', 'rss', 'https://variety.com/v/film/feed/', 'general', 3),
  ('The Hollywood Reporter', 'rss', 'https://www.hollywoodreporter.com/c/movies/feed/', 'general', 3),
  ('Deadline', 'rss', 'https://deadline.com/category/film/feed/', 'general', 3),
  ('The New York Times (Movies)', 'rss', 'https://rss.nytimes.com/services/xml/rss/nyt/Movies.xml', 'general', 3),
  ('IndieWire', 'rss', 'https://www.indiewire.com/feed/', 'indie', 3),
  ('The Film Stage', 'rss', 'https://thefilmstage.com/feed/', 'indie', 3),
  ('MUBI Notebook', 'rss', 'https://mubi.com/notebook/posts.rss', 'indie', 2),
  ('The Playlist', 'rss', 'https://theplaylist.net/feed/', 'indie', 2),
  ('Screen Daily', 'rss', 'https://www.screendaily.com/45187.rss', 'indie', 2),
  ('TheWrap', 'rss', 'https://www.thewrap.com/feed/', 'general', 2),
  ('Cine Premiere', 'rss', 'https://www.cinepremiere.com.mx/feed/', 'general', 2),
  ('Espinof', 'rss', 'https://www.espinof.com/feedburner.xml', 'geek', 2),
  ('Tomatazos', 'rss', 'https://www.tomatazos.com/rss', 'geek', 2),
  ('Collider', 'rss', 'https://collider.com/feed/', 'geek', 1),
  ('ComicBook', 'rss', 'https://comicbook.com/feed/', 'marvel_dc', 1),
  ('ScreenRant', 'rss', 'https://screenrant.com/feed/', 'geek', 1),
  ('IGN Movies', 'rss', 'https://feeds.feedburner.com/ign/movies-articles', 'geek', 1),
  ('Variety TV', 'rss', 'https://variety.com/v/tv/feed/', 'series', 3),
  ('TVLine', 'rss', 'https://tvline.com/feed/', 'series', 2),
  ('Vulture', 'rss', 'https://feeds.feedburner.com/nymag/vulture', 'series', 2),
  ('Anime News Network', 'rss', 'https://www.animenewsnetwork.com/all/rss.xml', 'anime', 3),
  ('Crunchyroll News', 'rss', 'https://cr-news-api-service.prd.crunchyrollsvc.com/v1/en-US/rss', 'anime', 2),
  ('IGN Games', 'rss', 'https://feeds.feedburner.com/ign/games-all', 'games', 2),
  ('Polygon', 'rss', 'https://www.polygon.com/rss/index.xml', 'games', 2),
  ('Eurogamer', 'rss', 'https://www.eurogamer.net/feed', 'games', 2),
  ('Hobby Consolas', 'rss', 'https://www.hobbyconsolas.com/rss', 'games', 2),
  ('Letterboxd Journal', 'rss', 'https://letterboxd.com/journal/rss/', 'indie', 3),
  ('SensaCine', 'rss', 'https://www.sensacine.com/rss/noticias.xml', 'general', 2),
  ('Fotogramas', 'rss', 'https://www.fotogramas.es/rss/all.xml/', 'general', 2)
on conflict (url) do nothing;

-- Si ya tienes las tablas creadas en Supabase, ejecuta este bloque
-- en el SQL Editor para agregar columnas faltantes, actualizar el CHECK de categorías,
-- desactivar feeds muertos y agregar las nuevas fuentes:
-- alter table public.news_items add column if not exists last_shown_at timestamptz;
-- alter table public.news_items add column if not exists title_es text;
-- alter table public.news_items add column if not exists summary_es text;
-- alter table public.news_items add column if not exists source_count int not null default 1;
-- alter table public.daily_summaries add column if not exists news_item_ids jsonb not null default '[]'::jsonb;
-- alter table public.sources drop constraint if exists sources_category_check;
-- alter table public.sources add constraint sources_category_check
--   check (category in ('marvel_dc', 'indie', 'general', 'geek', 'series', 'anime', 'games'));
-- update public.sources set is_active = false
--   where url in ('https://www.screendaily.com/45187.rss', 'https://www.tomatazos.com/rss');
-- alter table public.hourly_cycles add column if not exists cycle_minute int not null default 0 check (cycle_minute in (0, 30));
-- alter table public.hourly_cycles drop constraint if exists hourly_cycles_cycle_date_cycle_hour_key;
-- alter table public.hourly_cycles add constraint hourly_cycles_cycle_date_hour_minute_key unique (cycle_date, cycle_hour, cycle_minute);

-- Migración: Clasificación editorial con Gemini (CAMBIO FILTROS)
-- alter table public.news_items
--   add column if not exists snippet text,
--   add column if not exists ai_category text,
--   add column if not exists ai_editorial_score smallint,
--   add column if not exists ai_is_filler boolean not null default false,
--   add column if not exists ai_story_key text,
--   add column if not exists ai_classified_at timestamptz,
--   add column if not exists ai_attempts smallint not null default 0;
-- alter table public.news_items drop constraint if exists news_items_ai_category_check;
-- alter table public.news_items add constraint news_items_ai_category_check
--   check (ai_category is null or ai_category in ('cine', 'series', 'anime', 'videojuegos', 'marvel_dc', 'geek'));
-- alter table public.news_items drop constraint if exists news_items_ai_editorial_score_check;
-- alter table public.news_items add constraint news_items_ai_editorial_score_check
--   check (ai_editorial_score is null or (ai_editorial_score >= 1 and ai_editorial_score <= 10));
-- create index if not exists idx_news_items_ai_pending on public.news_items(fetched_at desc) where ai_classified_at is null;
-- create index if not exists idx_news_items_ai_story_key on public.news_items(ai_story_key) where ai_story_key is not null;

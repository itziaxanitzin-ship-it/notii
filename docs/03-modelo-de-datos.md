# 3. Modelo de Datos (Supabase / PostgreSQL)

## 3.1 Diagrama Entidad-Relación

```mermaid
erDiagram
    sources ||--o{ news_items : "provee"
    daily_summaries ||--o{ news_items : "agrupa"
    hourly_cycles ||--o{ cycle_candidates : "propone"
    news_items ||--o{ cycle_candidates : "es_candidata"
    hourly_cycles ||--o| posts : "genera"
    news_items ||--o| posts : "origina"

    sources {
        uuid id PK
        text name
        text type "rss | api"
        text url
        text category "marvel_dc | indie | general | geek"
        boolean is_active
    }

    news_items {
        uuid id PK
        uuid source_id FK
        text title
        text url UK
        text summary_es
        text og_image_url
        text imdb_id
        text tmdb_image_url
        text category
        int relevance_score
        boolean used_for_post
        timestamptz published_at
        timestamptz fetched_at
    }

    daily_summaries {
        uuid id PK
        date summary_date UK
        text content_markdown
        jsonb highlights_json
        timestamptz generated_at
    }

    hourly_cycles {
        uuid id PK
        date cycle_date
        int cycle_hour "8..19"
        text status "waiting_selection | completed_manual | completed_auto | skipped"
        timestamptz window_opens_at
        timestamptz window_closes_at
        uuid selected_news_id FK
    }

    cycle_candidates {
        uuid id PK
        uuid cycle_id FK
        uuid news_item_id FK
        int rank_order "1..5"
    }

    posts {
        uuid id PK
        uuid cycle_id FK
        uuid news_item_id FK
        text post_copy
        text hashtags
        text selected_image_url
        text image_source "news_og | tmdb_imdb | ai_generated | user_upload"
        jsonb image_options_json
        boolean is_copied
        timestamptz created_at
    }

    push_subscriptions {
        uuid id PK
        uuid user_id FK
        text endpoint UK
        text p256dh
        text auth
        timestamptz created_at
    }
```

---

## 3.2 Descripción de Tablas Principales

### `sources`
Catálogo de fuentes de noticias configurables por el usuario.
- `type`: `'rss'` o `'api'`.
- `category`: `'marvel_dc'`, `'indie'`, `'general'`, `'geek'`.
- Ejemplos iniciales sugeridos: *Variety*, *The Hollywood Reporter*, *Deadline*, *IndieWire*, *Collider*, *Espinof*, *Tomatazos*, *IGN*.

### `news_items`
Noticias ingeridas y deduplicadas por `url` único.
- `relevance_score` (0–100): Calculado por Gemini según frescura, impacto y afinidad con cine/indie/geek.
- `og_image_url`: Imagen extraída directamente de la noticia original.
- `imdb_id` / `tmdb_image_url`: Si la noticia menciona una película o serie, se guarda la referencia y su póster/still desde TMDB.
- `used_for_post`: Evita repetir la misma noticia en ciclos horarios posteriores.

### `daily_summaries`
Almacena un registro por día (`summary_date` único) con el resumen estructurado en Markdown y un JSON de destacados por categoría para renderizado rápido en la UI.

### `hourly_cycles`
Controla la ventana de decisión de 10 minutos para cada hora entre las **08:00 y 19:00**.
- `status`:
  - `waiting_selection`: Ventana abierta (00 a 10 min). El usuario aún puede elegir.
  - `completed_manual`: El usuario eligió noticia dentro de los 10 minutos.
  - `completed_auto`: Venció la ventana y el sistema eligió automáticamente la candidata `#1`.
  - `skipped`: No hubo noticias nuevas relevantes en esa hora.

### `posts`
Contiene el resultado final listo para copiar y descargar:
- `post_copy` y `hashtags`: Texto generado por IA en español, editable por el usuario.
- `image_options_json`: Array con todas las URLs candidatas disponibles para elegir:
  ```json
  [
    { "source": "news_og", "url": "https://..." },
    { "source": "tmdb_imdb", "url": "https://image.tmdb.org/..." },
    { "source": "ai_generated", "url": "https://.../storage/..." }
  ]
  ```
- `selected_image_url` e `image_source`: La imagen final elegida por el usuario (o subida manualmente desde iOS).

### `push_subscriptions`
Guarda las suscripciones Web Push (`endpoint`, `p256dh`, `auth`) de los dispositivos iOS de los 1–2 usuarios para enviar alertas cuando se abre la ventana de 10 minutos o cuando está listo el resumen del día.

---

## 3.3 Supabase Storage & Seguridad
- **Buckets en Supabase Storage:**
  - `post-images`: Almacena imágenes subidas manualmente desde iOS (`uploads/`) e imágenes generadas por IA (`ai/`). Se recomienda una política de limpieza automática de archivos mayores a 30 días para mantenerse muy por debajo del límite gratuito de 1 GB.
- **Autenticación y RLS:**
  - Acceso mediante **Supabase Auth** (Email/Password o Magic Link) restringido a una lista blanca de correos permitidos (los 1–2 usuarios).
  - Políticas **Row Level Security (RLS)** habilitadas en todas las tablas para que solo usuarios autenticados puedan leer/escribir datos, mientras que los endpoints `/api/cron/*` usan la `SUPABASE_SERVICE_ROLE_KEY` en el servidor protegida por `CRON_SECRET`.

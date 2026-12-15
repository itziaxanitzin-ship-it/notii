# 4. Flujos del Sistema y Especificación de API

## 4.1 Flujo del Ciclo Horario (08:00 – 19:00) y Ventana de 10 Minutos

```mermaid
sequenceDiagram
    participant Cron as cron-job.org
    participant API as Next.js API
    participant News as RSS / NewsAPI
    participant AI as Gemini API
    participant DB as Supabase
    participant iOS as PWA iOS (Usuario)

    Note over Cron,iOS: Minuto :00 de cada hora (08:00 a 19:00)
    Cron->>API: POST /api/cron/hourly-open (CRON_SECRET)
    API->>News: Consultar feeds RSS y APIs
    API->>AI: Filtrar, traducir y puntuar relevancia (cine/indie/geek)
    API->>DB: Guardar news_items + crear hourly_cycle (status: waiting_selection)
    API->>iOS: Enviar Web Push ("Elige noticia para el post de las 10:00 - 10 min")

    alt Usuario elige dentro de los 10 minutos
        iOS->>API: POST /api/cycles/[id]/select (news_item_id)
        API->>AI: Generar copy del post + extraer opciones de imagen (OG + TMDB/IMDb + IA)
        API->>DB: Actualizar cycle (completed_manual) y crear post
        API-->>iOS: Mostrar selector de imagen y post editable
    else Vencen los 10 minutos (:10) sin selección
        Cron->>API: POST /api/cron/hourly-fallback (CRON_SECRET)
        API->>DB: Buscar ciclos en estado waiting_selection vencidos
        API->>AI: Generar post automático con candidata #1
        API->>DB: Actualizar cycle (completed_auto) y crear post
        API->>iOS: Enviar Web Push ("Post de las 10:00 listo automáticamente")
    end
```

---

## 4.2 Pipeline de Imágenes (4 Fuentes)

Cuando se selecciona una noticia (manual o automáticamente) para generar un post:
1. **Imagen de la noticia (`news_og`):** Se lee `og_image_url` extraída de la etiqueta `<meta property="og:image">` o del `<enclosure>`/`<media:content>` del feed RSS.
2. **Imagen de IMDb / TMDB (`tmdb_imdb`):** Gemini extrae el título de la película/serie principal mencionada (ej. *Obsesión*, *Avengers: Doomsday*). El backend consulta **TMDB Search API** (`/search/multi`) y obtiene pósters y fotogramas en alta resolución (junto con su `imdb_id` vía `/external_ids`).
3. **Imagen generada con IA (`ai_generated`):** Se genera un prompt visual basado en la noticia y se obtiene una imagen alternativa (almacenada en Supabase Storage), útil si la noticia original no tiene foto de calidad.
4. **Imagen subida por el usuario (`user_upload`):** Desde la pantalla del post en iOS, el usuario puede tocar *"Subir mi imagen"*, seleccionar una foto de su galería y subirla vía `POST /api/images/upload` a Supabase Storage.

---

## 4.3 Endpoints API (Next.js App Router)

### A. Tareas Programadas (Protegidas por header `Authorization: Bearer <CRON_SECRET>`)

| Método | Ruta | Frecuencia | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/cron/hourly-open` | Cada hora `08:00–19:00` (`:00`) | Ingiere noticias, puntúa relevancia, crea `hourly_cycle` con ventana de 10 min y envía Web Push. |
| `POST` | `/api/cron/hourly-fallback` | Cada hora `08:10–19:10` (`:10`) | Revisa si el ciclo actual sigue en `waiting_selection`; si venció, genera el post con la noticia `#1`. |
| `POST` | `/api/cron/daily-summary` | Diario (`07:45` o `20:00`) | Consolida las noticias más importantes del día, genera el resumen con Gemini y envía Push. |

### B. Aplicación PWA (Protegidas por sesión de Supabase Auth)

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/summary/today` | Devuelve el resumen del día actual (y permite consultar fechas anteriores). |
| `GET` | `/api/cycles/current` | Devuelve el ciclo horario activo, sus 3–5 candidatos y el tiempo restante de la ventana. |
| `POST` | `/api/cycles/[id]/select` | Registra la noticia elegida por el usuario y dispara la generación del post y búsqueda de imágenes. |
| `GET` | `/api/posts` | Lista los posts generados del día (manuales y automáticos). |
| `PATCH` | `/api/posts/[id]` | Actualiza el texto editado, la imagen seleccionada (`selected_image_url`) o el estado `is_copied`. |
| `POST` | `/api/images/upload` | Sube una imagen proporcionada por el usuario desde iOS a Supabase Storage y la asocia al post. |
| `GET` | `/api/images/download` | Proxy seguro para descargar la imagen seleccionada en iOS sin bloqueos CORS. |
| `POST` | `/api/push/subscribe` | Guarda la suscripción Web Push del dispositivo iOS del usuario. |

---

## 4.4 Planificación de Cron Jobs (cron-job.org - Gratis)

Para respetar el horario de **8:00 AM a 7:00 PM** (ej. zona horaria `America/Mexico_City`):
- **Job 1 (`hourly-open`):** Expresión cron `0 8-19 * * *` → Llama a `/api/cron/hourly-open`.
- **Job 2 (`hourly-fallback`):** Expresión cron `10 8-19 * * *` → Llama a `/api/cron/hourly-fallback`.
- **Job 3 (`daily-summary`):** Expresión cron `45 7 * * *` (resumen matutino) y/o `0 20 * * *` (cierre del día) → Llama a `/api/cron/daily-summary`.

---

## 4.5 Variables de Entorno Requeridas (`.env.local`)

```env
# Supabase (Free Tier)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# IA y Metadatos (Free Tier)
GEMINI_API_KEY=
TMDB_API_KEY=
GNEWS_API_KEY= # Opcional, complemento a RSS

# Web Push (Generadas con npx web-push generate-vapid-keys)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:tu-correo@ejemplo.com

# Seguridad de Cron y Acceso
CRON_SECRET=
ALLOWED_USER_EMAILS=correo1@ejemplo.com,correo2@ejemplo.com
```

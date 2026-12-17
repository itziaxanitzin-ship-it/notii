# 6. Estructura del Proyecto: Qué hace cada carpeta y archivo

Guía completa de todos los archivos y carpetas que existen actualmente en `notii`.

---

## 1. Archivos en la raíz (`/`)

| Archivo | Función |
| :--- | :--- |
| `package.json` | Lista las dependencias del proyecto (`next`, `react`, `@supabase/supabase-js`, `rss-parser`, `cheerio`, `web-push`) y los scripts (`dev`, `build`, `start`, `lint`). |
| `package-lock.json` | Bloquea las versiones exactas instaladas por `npm` para que el build en Vercel sea idéntico al local. |
| `next.config.ts` | Configuración de Next.js (Turbopack, `cacheComponents`, `partialPrefetching` y estrategia de worker threads en Windows). |
| `tsconfig.json` | Configuración de TypeScript y alias `@/*` apuntando a `src/*`. |
| `eslint.config.mjs` | Reglas de calidad de código (ESLint) para Next.js y TypeScript. |
| `next-env.d.ts` | Declaraciones de tipos generadas automáticamente por Next.js. |
| `.env.example` | Plantilla de todas las variables de entorno necesarias (Supabase, Gemini, TMDB, VAPID, `CRON_SECRET`, etc.). |
| `.gitignore` | Evita que se suban a GitHub archivos sensibles o pesados (`.env*`, `node_modules`, `.next`). |
| `AGENTS.md` | Reglas de agente generadas por Next.js para recordar convenciones de esta versión. |
| `README.md` | Documentación básica inicial generada por `create-next-app`. |

---

## 2. Carpeta `docs/` (Documentación técnica)

| Archivo | Función |
| :--- | :--- |
| `docs/01-requisitos-y-alcance.md` | Define los dos módulos principales (Resumen del día y Generador horario con ventana de 10 min), requisitos funcionales y restricciones de iOS/free-tier. |
| `docs/02-arquitectura-y-stack.md` | Diagrama de arquitectura, justificación de servicios 100% gratuitos (Vercel, Supabase, Gemini, TMDB, `cron-job.org`, Web Push) y requisitos PWA en iOS. |
| `docs/03-modelo-de-datos.md` | Diagrama Entidad-Relación y descripción de las 7 tablas de PostgreSQL, buckets de Storage y seguridad RLS. |
| `docs/04-flujos-y-api.md` | Diagrama de secuencia del ciclo de 10 minutos + fallback automático, pipeline de imágenes, endpoints API y horarios de cron. |
| `docs/05-filtros-y-plantilla-visual.md` | Especificación de la plantilla visual 1080×1080 heredada de `cine-bot` y reglas de filtrado/puntuación de noticias. |
| `docs/06-estructura-del-proyecto.md` | Este documento: inventario detallado de cada carpeta y archivo de la app. |

---

## 3. Carpeta `supabase/` (Base de datos)

| Archivo | Función |
| :--- | :--- |
| `supabase/schema.sql` | Script SQL que crea las 7 tablas (`sources`, `news_items`, `daily_summaries`, `hourly_cycles`, `cycle_candidates`, `posts`, `push_subscriptions`), índices, políticas de seguridad RLS y las 17 fuentes RSS iniciales. |

---

## 4. Carpeta `public/` (Archivos estáticos y PWA)

| Archivo | Función |
| :--- | :--- |
| `public/manifest.json` | Manifiesto PWA que permite instalar la app en la pantalla de inicio de iOS como aplicación independiente (`standalone`). |
| `public/sw.js` | Service Worker encargado de recibir notificaciones Web Push en segundo plano (`push`) y abrir la app al tocarlas (`notificationclick`). |
| `public/fonts/Anton-Regular.ttf` | Tipografía estilo Impact usada por el renderizador de imágenes 1080×1080. |
| `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` | Iconos SVG por defecto incluidos al crear el proyecto Next.js. *(Nota: faltan los iconos PNG `icon-192.png` y `icon-512.png` referenciados por `manifest.json` y `sw.js`).* |

---

## 5. Carpeta `src/app/` (Páginas y API Backend)

### 5.1 Interfaz base
| Archivo | Función |
| :--- | :--- |
| `src/app/layout.tsx` | Layout raíz HTML: configura idioma `es`, metadatos `appleWebApp`, `manifest.json`, viewport y color de fondo oscuro. |
| `src/app/globals.css` | Estilos globales de Tailwind CSS, fondo `#0B0E14`, regla anti-zoom en inputs de iOS (`16px`) y ocultado de barras de scroll. |
| `src/app/page.tsx` | Página principal (`/`) que monta el componente cliente `NotiiApp`. |
| `src/app/favicon.ico` | Ícono de pestaña del navegador. |

### 5.2 Endpoints de Cron (`src/app/api/cron/`)
Protegidos por el header `Authorization: Bearer <CRON_SECRET>`.
| Archivo | Función |
| :--- | :--- |
| `src/app/api/cron/hourly-open/route.ts` | Se ejecuta cada hora (08:00–19:00): ingiere RSS, pide a Gemini las 5 mejores opciones en español, crea el ciclo de 10 minutos y envía Web Push. |
| `src/app/api/cron/hourly-fallback/route.ts` | Se ejecuta a los `:10` de cada hora: si el usuario no eligió noticia y ya venció la ventana, genera automáticamente el post con la candidata `#1` y avisa por Push. |
| `src/app/api/cron/daily-summary/route.ts` | Se ejecuta en la mañana: recopila noticias de las últimas 24 h, genera el resumen diario con Gemini y envía Push. |

### 5.3 Endpoints de Ciclos, Posts, Imágenes y Push (`src/app/api/`)
Protegidos por sesión de usuario autenticado en Supabase.
| Archivo | Función |
| :--- | :--- |
| `src/app/api/cycles/current/route.ts` | `GET`: devuelve el ciclo horario más reciente del día, sus candidatas y el post asociado (si ya se creó). |
| `src/app/api/cycles/[id]/select/route.ts` | `POST`: registra la noticia elegida por el usuario y genera el post completo con opciones de imagen. |
| `src/app/api/cycles/[id]/reroll/route.ts` | `POST`: descarta las candidatas actuales y busca nuevas noticias en los feeds RSS (avisa si ya no hay más). |
| `src/app/api/summary/today/route.ts` | `GET`: devuelve el resumen diario de hoy (o el último disponible). |
| `src/app/api/posts/route.ts` | `GET`: lista los últimos 24 posts generados. |
| `src/app/api/posts/[id]/route.ts` | `PATCH`: guarda ediciones de texto (`badge`, `titulo_blanco`, `titulo_amarillo`, `post_copy`, `hashtags`), imagen elegida o marca como copiado. |
| `src/app/api/posts/[id]/render/route.tsx` | `GET`: genera dinámicamente la imagen PNG **1080×1080** con la plantilla visual de `cine-bot` usando `ImageResponse` y `Anton-Regular.ttf`. |
| `src/app/api/images/upload/route.ts` | `POST`: sube una imagen elegida desde el iPhone al bucket `post-images` de Supabase Storage y la asigna al post. |
| `src/app/api/push/subscribe/route.ts` | `POST`: guarda en `push_subscriptions` la suscripción Web Push del dispositivo iOS. |
| `src/app/api/manual/trigger/route.ts` | `POST`: permite lanzar manualmente un ciclo de prueba (sin restricción de horario) o regenerar el resumen desde la app. |
| `src/app/api/manual/clear/route.ts` | `POST`: borra un post individual o limpia todas las noticias, ciclos, resúmenes y posts de prueba. |

---

## 6. Carpeta `src/components/` (Componentes de UI)

| Archivo | Función |
| :--- | :--- |
| `src/components/NotiiApp.tsx` | Componente principal de la app: pantalla de login, barra superior iOS, barra inferior de 3 pestañas (*Ciclo 10m*, *Resumen*, *Posts*), cuenta regresiva, re-búsqueda y botones de prueba/borrado. |
| `src/components/PostEditor.tsx` | Editor visual del post: vista previa 1080×1080 en vivo, selector horizontal de imágenes multi-fuente, subida de foto desde iOS, edición de textos y botones *Guardar*, *Copiar texto* y *Guardar foto*. |
| `src/components/PushManager.tsx` | Registra `sw.js`, muestra aviso si falta instalar en pantalla de inicio en Safari y permite activar las notificaciones Web Push. |

---

## 7. Carpeta `src/lib/` (Lógica de negocio y utilidades)

| Archivo | Función |
| :--- | :--- |
| `src/lib/supabase.ts` | Crea el cliente administrativo (`getSupabaseAdmin` para servidor) y el cliente público (`createSupabaseBrowser` para navegador). |
| `src/lib/auth.ts` | Valida el `CRON_SECRET` en endpoints `/api/cron/*` y verifica el token JWT + lista de correos permitidos (`ALLOWED_USER_EMAILS`). |
| `src/lib/time.ts` | Calcula fecha y hora local según `APP_TIMEZONE` (`America/Mexico_City`). |
| `src/lib/filters.ts` | Define los grupos de palabras clave positivas, `EXCLUDE_KEYWORDS` (anti-ruido), fórmula de puntaje con bono de frescura, limpieza de URLs de rastreo y detección de títulos similares. |
| `src/lib/rss-fetcher.ts` | Descarga los feeds RSS activos en paralelo, aplica filtros y deduplicación, y guarda las mejores noticias en `news_items`. |
| `src/lib/gemini.ts` | Llama a la API de Google Gemini para elegir/traducir opciones (`proposeOptions`), redactar el post (`writePostDraft`) y generar el resumen diario (`generateDailySummary`). |
| `src/lib/image-finder.ts` | Recopila todas las imágenes candidatas disponibles en paralelo: `og:image` de la nota, imagen del RSS, TMDB/IMDb, Wikipedia y opción generada con IA. |
| `src/lib/post-service.ts` | Orquesta la creación de un post completo en la base de datos uniendo `writePostDraft` + `collectImageOptions`. |
| `src/lib/push.ts` | Envía notificaciones Web Push con `web-push` y llaves VAPID a todos los dispositivos registrados en `push_subscriptions`. |

# 2. Arquitectura y Stack Tecnológico (100% Gratuito)

## 2.1 Diagrama de Arquitectura

```mermaid
flowchart TB
    subgraph iOS["Dispositivo iOS (PWA instalada desde Safari)"]
        UI["Next.js App Router UI (Mobile-First)"]
        SW["Service Worker (sw.js / Web Push)"]
        UI <--> SW
    end

    subgraph Scheduler["Planificador Gratuito"]
        CRON["cron-job.org / GitHub Actions\n(08:00-19:00 cada hora + :10 min)"]
    end

    subgraph Backend["Next.js API Routes (Vercel Hobby - Free)"]
        API_CRON["/api/cron/* (Ingesta, Ciclo, Fallback)"]
        API_APP["/api/summary, /api/cycles, /api/posts"]
        API_IMG["/api/images (OG, TMDB, IA, Upload)"]
        PUSH["web-push (VAPID)"]
    end

    subgraph External["Fuentes e IA (Free-Tier)"]
        RSS["Feeds RSS (Variety, Collider, Espinof, IndieWire, etc.)"]
        NEWS_API["GNews / NewsAPI (Free Tier)"]
        TMDB["TMDB API + OMDb (Pósters/Stills ligados a IMDb)"]
        GEMINI["Google Gemini API (Free Tier - Texto/Resumen)"]
        IMG_AI["Generador de Imagen Free (Gemini / Pollinations)"]
    end

    subgraph Data["Supabase (Free Tier)"]
        DB[("PostgreSQL (500 MB)")]
        AUTH["Supabase Auth (1-2 usuarios)"]
        STORAGE["Supabase Storage (1 GB - Imágenes)"]
    end

    CRON -->|"HTTPS + CRON_SECRET"| API_CRON
    UI <-->|"HTTPS / JSON"| API_APP
    UI <-->|"Subida / Selección"| API_IMG
    PUSH -->|"Web Push Protocol"| SW

    API_CRON --> RSS
    API_CRON --> NEWS_API
    API_CRON --> GEMINI
    API_CRON --> PUSH
    API_IMG --> TMDB
    API_IMG --> IMG_AI

    API_CRON <--> DB
    API_APP <--> DB
    API_APP <--> AUTH
    API_IMG <--> STORAGE
```

---

## 2.2 Stack Tecnológico y Justificación Free-Tier

| Capa | Tecnología | Plan / Límite Gratuito | Rol en el Proyecto |
| :--- | :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js (App Router, TypeScript)** | Open Source | Interfaz PWA para iOS + Route Handlers (`/api/*`) en un solo repositorio. |
| **Estilos UI** | **Tailwind CSS** | Open Source | Diseño *mobile-first* rápido, soporte de modo oscuro y *safe areas* de iOS. |
| **Hosting** | **Vercel (Hobby)** | Gratis (100 GB ancho de banda, serverless functions) | Despliegue automático desde GitHub con HTTPS (obligatorio para PWA y Push). |
| **Base de Datos y Auth** | **Supabase** | Gratis (500 MB DB, 1 GB Storage, 50k MAU) | PostgreSQL para noticias/ciclos/posts, Auth para 1–2 usuarios y Storage para imágenes subidas/generadas. |
| **IA de Texto** | **Google Gemini API (AI Studio)** | Gratis (cuota gratuita por minuto/día) | Resumen diario, ranking de relevancia, traducción/adaptación al español y copy del post. |
| **Fuentes de Noticias** | **Feeds RSS (`rss-parser`) + GNews/NewsAPI** | RSS: Ilimitado y gratis; APIs: ~100 req/día | Obtención de noticias de cine comercial, indie y mundo geek. |
| **Renderizado de Post 1080×1080** | **`@vercel/og` (Satori) / `sharp` + `Anton-Regular.ttf`** | Open Source (corre en Next.js) | Replica en Next.js la plantilla visual de `pillow_renderer.py` (badge rojo, titular blanco/amarillo, degradado inferior). |
| **Imágenes de Cine (IMDb)** | **TMDB API + Wikipedia API** | Gratis para uso no comercial | **Nota:** IMDb no tiene API pública gratuita; TMDB permite buscar por título o IMDb ID y obtener pósters/stills en alta resolución, y Wikipedia sirve como respaldo adicional sin clave. |
| **Extracción Web** | **Cheerio / `metascraper`** | Open Source (corre en Next.js) | Extraer `og:image` y texto base de la noticia original. |
| **Cron Jobs** | **cron-job.org** (o GitHub Actions) | Gratis | **Importante:** Vercel Hobby limita crons nativos a 1 vez al día. Un cron externo gratuito dispara `/api/cron/hourly` cada hora (08:00–19:00) y `/api/cron/fallback` a los `:10`. |
| **Notificaciones iOS** | **Web Push (`web-push` + VAPID)** | Gratis (sin servidores externos) | Notificaciones nativas en iOS 16.4+ cuando la PWA está en la pantalla de inicio. |

---

## 2.3 Consideraciones Específicas para PWA en iOS

1. **Instalación obligatoria en Pantalla de Inicio:**
   En iOS, las notificaciones Web Push **solo funcionan** si el usuario abre la web en Safari, toca *Compartir → Añadir a pantalla de inicio* y abre la app desde el ícono instalado. La UI incluirá un banner guía si detecta que se abre desde el navegador normal.
2. **Archivo `manifest.json`:**
   Debe definir `display: "standalone"`, `start_url: "/"`, iconos PNG (192x192 y 512x512) y `apple-touch-icon` (180x180) en `<head>`.
3. **Service Worker (`public/sw.js`):**
   Escucha eventos `push` para mostrar la notificación en iOS y eventos `notificationclick` para abrir directamente la URL del ciclo horario activo (ej. `/ciclo-actual`).
4. **Descarga de imágenes en iOS:**
   En iOS Safari/PWA, descargar una imagen externa puede estar bloqueado por CORS o abrirse en una pestaña nueva. El backend servirá un endpoint proxy (`/api/images/download`) con cabecera `Content-Disposition: attachment` o usará la Web Share API (`navigator.share({ files })`) para guardar directamente en *Fotos* de iOS.

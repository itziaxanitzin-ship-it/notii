# 1. Requisitos y Alcance del Proyecto

## 1.1 Visión General
Aplicación web progresiva (**PWA**) desarrollada con **Next.js**, optimizada para instalarse en **iOS** (iPhone/iPad desde Safari → *Añadir a pantalla de inicio*). Su objetivo es asistir a 1–2 usuarios en la curación y creación de contenido sobre **cine, series, entretenimiento, cultura geek (Marvel, DC) y cine independiente** (ej. *Obsesión*), operando con una infraestructura **100% gratuita (free-tier)** y sin fines comerciales.

---

## 1.2 Módulos Principales

### Módulo A: Resumen de Noticias del Día
- Recopila noticias recientes de fuentes configuradas (RSS y APIs gratuitas) sobre cine comercial, cine independiente y mundo geek.
- Filtra duplicados, evalúa relevancia y genera un **resumen diario estructurado en español** mediante IA.
- Agrupa las noticias por categorías sugeridas (ej. *Estrenos y Trailers*, *Marvel / DC*, *Cine Independiente*, *Series y Streaming*, *Cultura Geek*).
- Incluye enlaces a las fuentes originales y un resumen ejecutivo de lectura rápida.

### Módulo B: Generador de Posts por Hora (con Ventana de Decisión)
- **Horario de operación:** De **08:00 a 19:00** (12 ciclos diarios, uno al inicio de cada hora).
- **Ventana de decisión (10 minutos):**
  1. Al iniciar la hora (ej. `10:00`), el sistema selecciona las **3 a 5 noticias más relevantes** de la última hora que aún no hayan sido usadas.
  2. Envía una **notificación Push a iOS** avisando que la ventana de 10 minutos está abierta.
  3. El usuario abre la app, ve los candidatos y elige **qué noticia** convertir en post.
  4. **Fallback automático:** Si transcurren **10 minutos** (ej. `10:10`) sin que el usuario elija una noticia, el sistema selecciona automáticamente la **noticia #1 más relevante** y genera el borrador del post.
- **Selección de imagen:**
  El sistema presenta al usuario un selector visual con múltiples opciones para acompañar el post:
  1. **Imagen de la noticia original** (extraída vía OpenGraph `og:image` o del feed RSS).
  2. **Imagen de película/serie relacionada** (póster o fotograma obtenido vía TMDB/OMDb usando coincidencia de título/IMDb ID).
  3. **Imagen generada con IA** (opción de respaldo si no hay buenas imágenes o si el usuario prefiere un estilo distinto).
  4. **Imagen subida por el usuario** (carga manual desde la galería/archivos de iOS).
- **Salida del post:**
  - **Imagen renderizada 1080×1080** preservando la plantilla visual de `cine-bot` (badge rojo superior `#D71919`, titular bicolor blanco/amarillo `#FFD200` con fuente Impact/Anton, degradado inferior y barra roja). Ver [05-filtros-y-plantilla-visual.md](05-filtros-y-plantilla-visual.md).
  - Texto/caption optimizado para redes sociales (gancho, resumen, pregunta y hashtags), editable junto con `badge`, `titulo_blanco` y `titulo_amarillo` antes de copiar/descargar.
  - Botón de **Copiar texto** y **Descargar/Guardar imagen 1080×1080** en el carrete de iOS para publicación manual.

---

## 1.3 Requisitos Funcionales (RF)

| ID | Requisito | Prioridad |
| :--- | :--- | :--- |
| **RF-01** | Ingesta automática de noticias desde feeds RSS y APIs gratuitas de cine/geek. | Alta |
| **RF-02** | Deduplicación y clasificación temática (Marvel/DC, Cine Indie, General, Geek). | Alta |
| **RF-03** | Generación de resumen diario consolidado en español. | Alta |
| **RF-04** | Ejecución de ciclo horario entre 08:00 y 19:00 (hora local del usuario). | Alta |
| **RF-05** | Ventana de 10 minutos con cuenta regresiva visible para elegir noticia. | Alta |
| **RF-06** | Selección automática de la noticia #1 si vence la ventana de 10 minutos. | Alta |
| **RF-07** | Notificaciones Web Push en iOS al abrirse la ventana horaria y al generarse el resumen diario. | Alta |
| **RF-08** | Selector de imagen con 4 orígenes: noticia original, TMDB/IMDb, IA y subida manual. | Alta |
| **RF-09** | Vista de post final con edición rápida de copy, botón de copiar y descarga de imagen. | Alta |
| **RF-10** | Gestión básica de fuentes RSS y acceso restringido para 1–2 usuarios. | Media |

---

## 1.4 Requisitos No Funcionales y Restricciones

- **Presupuesto cero (Free-Tier):** Todos los servicios (hosting, base de datos, almacenamiento de imágenes, IA, cron jobs y notificaciones) deben operar dentro de capas gratuitas sin tarjeta de crédito obligatoria o con límites holgados para 1–2 usuarios.
- **Compatibilidad iOS PWA:**
  - Requiere iOS 16.4+ para soporte de **Web Push API** (el usuario debe instalar la web app en la pantalla de inicio desde Safari).
  - Interfaz *mobile-first* con soporte de *Safe Areas* (`env(safe-area-inset-*)`), gestos táctiles cómodos y tema oscuro/claro adaptable.
- **Zona horaria:** Todas las ventanas (08:00–19:00) deben respetar la zona horaria configurada por el usuario (ej. `America/Mexico_City`).
- **Idioma:** Interfaz, resúmenes y posts generados en **español**; capacidad de ingerir noticias fuente tanto en **inglés** como en **español** y traducir/adaptar el contenido automáticamente.

# 5. Plantilla Visual (1080×1080) y Mejora de Filtros

Este documento integra el diseño visual y la lógica de `cine-bot` (proyecto base del usuario) dentro de la nueva PWA en Next.js, mejorando los filtros de noticias y el sistema de palabras clave.

---

## 5.1 Plantilla Visual del Post (Preservando el estilo de `cine-bot`)

El generador de imágenes en Next.js replicará **exactamente** la estética de `pillow_renderer.py` sobre un lienzo cuadrado de **1080×1080 px**:

- **Fondo (`cover`):** Imagen seleccionada por el usuario ajustada al cuadro 1080×1080 con recorte centrado en el tercio superior (`centering: 50% horizontal, 35% vertical`) para no cortar rostros. Color base de respaldo: `#12161E`.
- **Degradado inferior:** Sombra negra suave en la mitad inferior (hasta 50% de opacidad en la base) para garantizar legibilidad de los titulares sobre cualquier fotografía.
- **Tipografía:** `Impact` / `Anton-Regular.ttf` (incluida en `public/fonts/Anton-Regular.ttf`), todo en **MAYÚSCULAS**.
- **Etiqueta superior (Badge):**
  - Caja roja `#D71919` en `x=65, y=65..125`, ancho dinámico según el texto + `20px` de relleno lateral.
  - Texto blanco `#FFFFFF` a `32px` (se reduce automáticamente hasta `16px` si el texto es largo). Máx. 18 caracteres (ej. `RUMOR DC`, `TRÁILER`, `CINE INDIE`).
- **Titular bicolor apilado (de abajo hacia arriba, `x=65`, ancho máx. `950px`, base última línea `y=985`):**
  - `titulo_blanco`: Color `#FFFFFF` (2 a 4 palabras, máx. 2 renglones).
  - `titulo_amarillo`: Color `#FFD200` (3 a 6 palabras, máx. 2 renglones).
  - Tamaño dinámico de `76px` a `30px` (interlineado `1.08×`) para que cada bloque quepa en máximo 2 líneas sin encimarse.
- **Barra decorativa inferior:** Rectángulo rojo `#D71919` en `[65, 1015, 220, 1027]`.

### Implementación en Next.js (Free-Tier en Vercel)
En lugar de Python + Pillow, se usará **`@vercel/og` (Satori)** o **`sharp` + SVG** en el Route Handler `/api/posts/[id]/render`, cargando `Anton-Regular.ttf` desde el proyecto. Esto permite:
1. Previsualizar el post en tiempo real en iOS al cambiar de imagen o editar `badge`, `titulo_blanco` y `titulo_amarillo`.
2. Descargar el `.jpg` / `.png` final en 1080×1080 listo para publicar.

---

## 5.2 Mejoras a los Filtros y Palabras Clave

### Problemas detectados en el flujo actual (`feeds.yaml` + `rss_fetcher.py`)
1. **Falta cobertura de cine independiente y festivales:** Las prioridades actuales se centran en superhéroes, fantasía y sci-fi, dejando fuera estudios y circuitos indie (como *Obsesión*, A24, MUBI, festivales).
2. **Sin filtros de exclusión (ruido):** Feeds como *ScreenRant*, *Collider*, *ComicBook* o *IGN* publican artículos de relleno (listas "Top 10", ofertas/descuentos, Funko/LEGO, guías de videojuegos, explicaciones de finales) que consumen espacio en los 20 candidatos enviados a Gemini.
3. **Puntaje sin decaimiento temporal:** Una noticia de hace 22 horas con 4 palabras clave supera a una noticia de última hora de hace 20 minutos con 2 palabras clave.
4. **Búsqueda de imagen en cascada cerrada:** `image_finder.py` se detiene en la primera fuente que responde. En la nueva app se recopilan **todas** las opciones válidas (Noticia/RSS + TMDB/IMDb + Wikipedia + IA + Subida manual) para que el usuario elija.

### Nueva Estructura de Palabras Clave y Pesos

#### A. Palabras Positivas (por categoría y peso)
- **Cine Independiente y Autor (`+3` pts):**
  `A24`, `NEON`, `MUBI`, `Blumhouse`, `Criterion`, `Sundance`, `Cannes`, `Venice`, `Venecia`, `Berlinale`, `TIFF`, `SXSW`, `Sitges`, `FICM`, `Morelia`, `indie`, `cine independiente`, `ópera prima`, `director`, `auteur`, `palma de oro`, `oscar`, `golden globes`, `bafta`, `goya`, `ariel`, `obsesión`, `thriller psicológico`.
- **DC / Marvel (`+2` pts):**
  `DC Studios`, `DCU`, `Superman`, `Batman`, `Wonder Woman`, `James Gunn`, `Gotham`, `Supergirl`, `Lanterns`, `Marvel`, `MCU`, `UCM`, `Avengers`, `Vengadores`, `Doomsday`, `Secret Wars`, `Spider-Man`, `X-Men`, `Fantastic Four`, `Deadpool`, `Wolverine`, `Daredevil`.
- **Fantasía, Sci-Fi y Culto (`+2` pts):**
  `Dune`, `Star Wars`, `Mandalorian`, `Andor`, `Lord of the Rings`, `El Señor de los Anillos`, `Hunt for Gollum`, `House of the Dragon`, `The Last of Us`, `Fallout`, `Alien`, `Predator`, `Godzilla`, `Monsterverse`, `28 Years Later`, `Avatar`, `Christopher Nolan`, `Denis Villeneuve`, `Guillermo del Toro`, `Robert Eggers`, `Yorgos Lanthimos`, `Celine Song`.
- **Eventos de Alto Impacto (`+2` pts):**
  `trailer`, `tráiler`, `teaser`, `primer vistazo`, `first look`, `póster`, `poster`, `casting`, `reparto`, `fichaje`, `confirmado`, `oficial`, `fecha de estreno`, `release date`, `secuela`, `precuela`, `reboot`, `renovado`, `cancelado`, `taquilla`, `box office`, `rumor`, `leak`, `filtración`.

#### B. Filtros Negativos / Anti-Ruido (`exclude_keywords` — descarte automático o `-10` pts)
- **Listas y relleno editorial:** `ranked`, `best movies`, `worst movies`, `top 10`, `every movie`, `ending explained`, `final explicado`, `where to watch`, `dónde ver`, `streaming guide`, `quiz`, `trivia`.
- **Merchandising y ofertas:** `funko`, `lego`, `merch`, `merchandise`, `action figure`, `deal`, `deals`, `discount`, `amazon`, `prime day`, `black friday`, `oferta`, `descuento`.
- **Videojuegos puros (no adaptaciones):** `patch notes`, `update 1.`, `dlc`, `xbox game pass`, `ps plus`, `nintendo switch`, `steam sale`, `walkthrough`, `tier list`.
- **Deportes / Política / Off-topic:** `nfl`, `nba`, `mlb`, `wordle`, `connections`.

#### C. Nueva Fórmula de Puntaje (`relevance_score`)
```text
score = (feed_weight * 2)
      + suma(pesos_palabras_positivas)
      + bonus_frescura   (+5 si < 1h, +3 si < 3h, +1 si < 6h)
      - penalización_exclusión
```
Los artículos con coincidencia en `exclude_keywords` (salvo que también mencionen `trailer` o `casting` de una franquicia prioritaria) se descartan **antes** de llamar a Gemini, ahorrando tokens y mejorando la calidad de las 5 opciones mostradas en la ventana de 10 minutos.

#### D. Fuentes RSS Sugeridas a Agregar
Además de las actuales en `feeds.yaml` (*Variety*, *THR*, *Deadline*, *IndieWire*, *The Playlist*, *Cine Premiere*, *SensaCine*, *Collider*, etc.), se recomienda añadir:
- **The Film Stage** (`https://thefilmstage.com/feed/`) — excelente para cine indie y de autor.
- **MUBI Notebook** (`https://mubi.com/notebook/posts.rss`) — cine independiente y festivales.
- **Espinof** (`https://www.espinof.com/feedburner.xml`) — cine, series y mundo geek en español.
- **Tomatazos** (`https://www.tomatazos.com/rss`) — cobertura LATAM de estrenos, Marvel/DC y cine indie.

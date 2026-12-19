app-name = Socle Tools

## Shell

nav-home = Inicio
nav-queue = Cola
nav-tools = Herramientas
nav-settings = Ajustes
nav-main = Principal
nav-queue-running = { $count ->
    [one] { $count } tarea en curso
   *[other] { $count } tareas en curso
  }
sidebar-label = Barra lateral
sidebar-collapse = Contraer la barra lateral
sidebar-expand = Expandir la barra lateral
back-to = Volver a { $destination }
skip-to-content = Ir al contenido
main-label = Contenido principal
settings-nav-label = Secciones de ajustes
palette-key-escape = Esc
palette-key-up = ↑
palette-key-down = ↓
palette-key-enter = ↵
shortcut-key-queue = J
shortcut-key-settings = ,
shortcut-key-search = K
shortcut-key-sidebar = B

## Categories

category-pdf-name = PDF
category-images-name = Imágenes
category-video-name = Video y audio

## Tools of 0.1

tool-merge-pdf-name = Unir PDF
tool-merge-pdf-description = Combina PDF en orden
tool-split-pdf-name = Dividir PDF
tool-split-pdf-description = Extrae páginas
tool-compress-pdf-name = Comprimir PDF
tool-compress-pdf-description = Más pequeño para el correo
tool-pdf-images-name = PDF a imágenes
tool-pdf-images-description = PNG, JPG o WEBP
tool-images-pdf-name = Imágenes a PDF
tool-images-pdf-description = Una página por imagen
tool-convert-images-name = Convertir imágenes
tool-convert-images-description = HEIC, WEBP, AVIF, PNG, JPG…
tool-compress-images-name = Comprimir imágenes
tool-compress-images-description = Más ligeras, mismo aspecto
tool-resize-images-name = Cambiar el tamaño de imágenes
tool-resize-images-description = Por ancho, alto o porcentaje
tool-convert-video-name = Convertir video
tool-convert-video-description = MP4, MOV, MKV, AVI, WEBM
tool-compress-video-name = Comprimir video
tool-compress-video-description = Para un mensaje, un correo o un tamaño concreto
tool-extract-audio-name = Extraer audio
tool-extract-audio-description = MP3, M4A o WAV
tool-convert-audio-name = Convertir audio
tool-convert-audio-description = MP3, WAV, FLAC, AAC, OGG o M4A
tool-download-video-name = Descargar multimedia
tool-download-video-description = Desde un enlace de video o de audio

## Screens

home-title = Inicio

queue-title = Cola

settings-title = Ajustes
settings-nav-general = General
settings-general-title = General
settings-general-description = Idioma, tema y dónde se guardan tus resultados.

storage-title = Almacenamiento
storage-description = Lo que la aplicación guarda en este equipo y lo que se puede liberar.

about-title = Acerca de
about-description = Versión, licencias y cómo informar de un problema.

welcome-title = Bienvenido
welcome-description = Lo que hace la aplicación, en pocas palabras.

not-found-title = Página no encontrada
not-found-description = Esta página no existe. Vuelve al inicio.

## MEDIA-01

files-empty-video = Todavía no hay ningún video. Añade uno para empezar.
files-empty-media = Todavía no hay ningún video ni audio. Añade uno para empezar.
files-empty-audio = Todavía no hay ningún audio. Añade uno para empezar.
add-videos = Añadir videos
add-media = Añadir archivos
add-audio = Añadir archivos de audio

format-mp4 = MP4
format-mov = MOV
format-mkv = MKV
format-webm = WEBM
format-avi = AVI
format-mp3 = MP3
format-m4a = M4A
format-wav = WAV
format-flac = FLAC
format-aac = AAC
format-ogg = OGG

convert-video-action = Convertir video

compress-video-preset = Preajuste
compress-video-message = Para un mensaje
compress-video-message-detail = Hasta 720p · WhatsApp, Telegram, Signal, Messenger
compress-video-email = Para un correo
compress-video-email-detail = 18 MB o menos · Gmail, Outlook
compress-video-size = Tamaño concreto
compress-video-size-detail = Hasta 720p · Discord, el límite de subida de un formulario
compress-video-size-label = Tamaño en MB
compress-video-lighter = Más ligero, misma resolución
compress-video-lighter-detail = Mantiene el tamaño de la imagen
compress-video-action = Comprimir video

extract-audio-format = Formato
extract-audio-action = Extraer audio

convert-audio-format = Formato
convert-audio-action = Convertir audio
convert-audio-lossless-note = Un formato sin pérdida mantiene el sonido tal cual y no puede recuperar lo que se perdió.
file-same-format = Ya está en este formato

download-video-subtitle = De YouTube, TikTok, Instagram, Facebook, X, Vimeo…
download-link-label = Enlace
download-link-placeholder = Pega el enlace de un video o de un sonido
download-link-clear = Borrar el enlace
download-paste = Pegar
download-checking = Comprobando el enlace…
download-audio-only = Audio MP3
download-kind-label = Video o audio
download-kind-video = Video
download-kind-audio = Audio
download-quality-audio-detail = MP3 · 192 kbps
download-quality-resolution = { $height }p · { $format }
download-recommended = Recomendado
download-smallest = Video más pequeño
download-sizes-note = Los tamaños son aproximados. Solo se muestran las calidades que ofrece este video.
download-quicktime-note = QuickTime Player podría no abrir esta calidad. La mayoría de los demás reproductores de video sí pueden.
download-reminder-title = Respeta la plataforma y al creador
download-reminder = Descarga solo lo que tienes derecho a conservar. Se muestra una vez.
download-component-title = Algunos sitios necesitan una pequeña descarga extra la primera vez
download-component-body = Pesa unos { $size }. Se guarda una vez y se reutiliza en las siguientes descargas.
download-component-download = Descargar
download-component-not-now = Ahora no
download-component-cancel = Cancelar
download-component-retry = Reintentar
download-component-installing = Descargando la parte extra… { $progress }%
download-component-progress-label = Descargando la parte extra
download-component-offer = Descargar la parte extra
download-saved = Guardado en Descargas
download-duration-unknown = Duración desconocida
download-finishing = Terminando…
download-speed = { $speed }/s
download-time-left = quedan { $time }
download-meta = { $site } · { $duration } · hasta { $quality }
download-meta-audio = { $site } · { $duration } · solo audio
download-action = Descargar { $quality } · { $size }
download-action-no-size = Descargar { $quality }
download-action-audio = Descargar audio · { $size }
download-action-audio-no-size = Descargar audio
download-action-idle = Descargar
error-link-unsupported = No se puede descargar este enlace. Copia la dirección de la página del video y vuelve a intentarlo.
error-link-private = Este video es privado o ya no está disponible. Comprueba que se abre en tu navegador.
error-js-runtime-needed = Este sitio necesita una pequeña parte extra para descargar sus videos.
error-download-refused = El sitio ha rechazado enviar este video por ahora. Espera un poco y vuelve a intentarlo, o elige otra calidad.
error-component-download-failed = No se pudo descargar la parte extra. Comprueba tu conexión y vuelve a intentarlo.
error-component-damaged = La parte extra llegó dañada y se ha borrado. Vuelve a intentarlo, e informa del problema si sigue pasando.
quality-4k = 4K
quality-2k = 2K
quality-full-hd = Full HD
quality-hd = HD
quality-sd = SD
duration-seconds = { $seconds } s
duration-minutes = { $minutes } min
duration-minutes-seconds = { $minutes } min { $seconds } s

## MEDIA-02

error-video-too-long-for-preset = { $name } es demasiado largo para llegar a este tamaño con buena calidad. Recórtalo primero o elige “Más ligero, misma resolución”.

## IMG-01

files-title = Archivos
file-title = Archivo
add-images = Añadir imágenes
add-pdfs = Añadir PDF
add-pdf = Añadir un PDF
files-empty-image = Todavía no hay imágenes. Añade algunas para empezar.
files-empty-pdf = Todavía no hay ningún PDF. Añade uno para empezar.
file-pages = { $count ->
    [one] { $count } página
   *[other] { $count } páginas
  }
file-dimensions = { $width } × { $height } px
remove-file = Quitar { $name }
move-file = Mover { $name }
move-file-hint = Usa las flechas arriba y abajo para mover este archivo.
file-moved = { $name } está ahora en la posición { $position } de { $total }.
output-folder = Se guarda junto a los originales, nunca se sobrescribe
output-folder-in = Se guarda en { $folder }, nunca se sobrescribe
job-queued = En espera de empezar
job-progress = { $progress }%
job-cancel = Cancelar
job-done = { $count ->
    [one] Hecho. { $count } archivo guardado
   *[other] Hecho. { $count } archivos guardados
  }
job-status-dismiss = Cerrar
job-cancelled = Cancelado. No se ha escrito nada.
job-failed-title = Esta tarea se ha detenido
job-announce-progress = { $tool }: { $progress }%
job-announce-done = { $tool }: { $count ->
    [one] hecho, 1 archivo guardado
   *[other] hecho, { $count } archivos guardados
  }
job-announce-failed = { $tool }: detenido
error-not-smaller = { $name } ya está lo más pequeño posible, así que se ha conservado el original.
file-unsupported-yet = Todavía no es compatible. Este formato llegará en una versión posterior.
error-image-format-unsupported = { $name } está en un formato de imagen que esta herramienta todavía no puede tratar. Llegará en una versión posterior.
error-image-too-large = { $name } tiene demasiados píxeles para procesarse con seguridad. Elige una imagen más pequeña y vuelve a intentarlo.
error-image-unreadable = Socle Tools no pudo leer { $name }. Comprueba que la imagen todavía se abre y vuelve a intentarlo.
error-image-invalid-options = Algunos ajustes de esta imagen no son válidos. Cámbialos y vuelve a intentarlo.
error-image-encode-failed = No se pudo preparar la nueva imagen. Vuelve a intentarlo, e informa del problema si sigue pasando.
error-image-write-failed = No se pudo guardar la nueva imagen. Comprueba que se puede escribir en la carpeta y vuelve a intentarlo.
error-image-resize-failed = No se pudo cambiar el tamaño de { $name }. Vuelve a intentarlo, e informa del problema si sigue pasando.

format-pdf = PDF
format-jpg = JPG
format-png = PNG
format-webp = WEBP
format-heic = HEIC
format-gif = GIF
format-avif = AVIF
format-tiff = TIFF
format-bmp = BMP

convert-to = Convertir a
quality = Calidad
quality-webp-lossless = WEBP es sin pérdida en esta versión, así que la calidad no se aplica.
background = Fondo
background-hint = Las zonas transparentes usan este color.
keep-metadata = Conservar metadatos
keep-metadata-hint = Desactivado, se conserva la fecha de captura y se quita la posición GPS. Activado, se conservan todos los datos de la imagen, incluido el GPS.
convert-cta = { $count ->
    [one] Convertir { $count } imagen
   *[other] Convertir { $count } imágenes
  }
convert-cta-plain = Convertir imágenes

compress-level = Nivel
level-light = Ligero
level-recommended = Recomendado
level-strong = Fuerte
images-level-recommended-hint = Mucho más ligero, mismo aspecto
images-level-strong-hint = Tamaño mínimo, imágenes más suaves
allow-lossy-png = Permitir PNG con pérdida
allow-lossy-png-hint = Desactivado, el PNG se mantiene sin pérdida.
compress-images-cta = { $count ->
    [one] Comprimir { $count } imagen
   *[other] Comprimir { $count } imágenes
  }
compress-images-cta-plain = Comprimir imágenes

pdf-level-light-hint = Mejor calidad, ahorro menor
pdf-level-recommended-hint = Mucho más pequeño, páginas nítidas
pdf-level-strong-hint = Tamaño mínimo, imágenes más suaves
compress-pdf-cta = { $count ->
    [one] Comprimir { $count } PDF
   *[other] Comprimir { $count } PDF
  }
compress-pdf-cta-plain = Comprimir PDF

resize-by = Cambiar el tamaño por
resize-longest = Lado más largo
resize-width = Ancho
resize-height = Alto
resize-percent = Porcentaje
field-error-size = Escribe un número entero entre 1 y 30000.
field-error-percent = Escribe un porcentaje entero entre 1 y 1000.
do-not-enlarge = No ampliar
do-not-enlarge-hint = Las imágenes que ya son más pequeñas que el objetivo se quedan como están.
unit-px = px
unit-percent = %
resize-cta = { $count ->
    [one] Cambiar el tamaño de { $count } imagen
   *[other] Cambiar el tamaño de { $count } imágenes
  }
resize-cta-plain = Cambiar el tamaño de imágenes

merge-options = Opciones
merge-bookmarks = Añadir un marcador por archivo
merge-cta = { $count ->
    [one] Unir { $count } PDF
   *[other] Unir { $count } PDF
  }
merge-cta-plain = Unir PDF

split-mode = Cómo dividir
split-every = Cada página
split-pages = Elegir páginas
pages-to-extract = Páginas a extraer
pages-hint = Por ejemplo 1-3, 7, 10-12.
pages-error-missing = { $pages ->
    [one] Este PDF tiene { $pages } página. La página { $page } no existe.
   *[other] Este PDF tiene { $pages } páginas. La página { $page } no existe.
  }
pages-error-format = Usa números de página y rangos, como 1-3, 7, 10-12.
split-cta-every = Dividir en páginas
split-cta-pages = Extraer páginas

pdf-images-format = Formato
pdf-images-resolution = Resolución
dpi-72 = 72 ppp
dpi-150 = 150 ppp
dpi-300 = 300 ppp
pdf-images-cta = { $count ->
    [one] Crear { $count } imagen
   *[other] Crear { $count } imágenes
  }
pdf-images-cta-plain = Crear imágenes

page-size = Tamaño de página
page-size-a4 = A4
page-size-letter = Carta
page-size-fit = Ajustar a la imagen
margins = Márgenes
unit-mm = mm
field-error-margin = Escribe un margen entre 0 y 50 mm.
images-pdf-cta = { $count ->
    [one] Crear un PDF con { $count } imagen
   *[other] Crear un PDF con { $count } imágenes
  }
images-pdf-cta-plain = Crear PDF

## IMG-02

queue-item-kept-original = Original conservado: ya estaba lo más pequeño posible.
queue-item-larger-than-original = Un poco más pesado que el original: se han quitado los datos de la foto.

## START-03

home-drop-title = Suelta tus archivos aquí
home-drop-description = PDF, imágenes o video. Nada sale de este equipo.
home-choose-files = Elegir archivos
home-or = o
home-search-label = ¿Qué quieres hacer?
home-search-placeholder = ¿Qué quieres hacer? Prueba “comprimir”, “HEIC”…
home-search-no-results = Todavía no hay ninguna herramienta para eso. Prueba “comprimir”, “convertir” o “unir”.
home-results-label = Herramientas que coinciden
home-common-tasks = Tareas habituales
home-shortcut-compress-pdf = Hacer un PDF más pequeño
home-shortcut-convert-images = Fotos del iPhone a JPG
home-shortcut-compress-video = Video para un mensaje
home-shortcut-download-video = Guardar un video o un sonido desde un enlace
home-looking-for = ¿Buscas otra cosa?
home-browse-all = Ver todas las herramientas

browse-title = Todas las herramientas

palette-title = Paleta de comandos
palette-search-label = Buscar herramientas y acciones
palette-tools = Herramientas
palette-go-to = Ir a
palette-empty = Todavía no hay ninguna herramienta ni acción para eso. Prueba “comprimir”, “convertir” o “unir”.
palette-hint-move = para moverte
palette-hint-open = para abrir
palette-hint-close = para cerrar

action-queue = Cola
action-queue-keywords = tareas progreso espera
action-settings = Ajustes
action-settings-keywords = preferencias idioma tema carpeta
action-report = Informar de un problema
action-report-keywords = problema error fallo comentario informe

tool-merge-pdf-keywords = unir combinar orden
tool-split-pdf-keywords = extraer páginas rango cortar dividir
tool-compress-pdf-keywords = más pequeño reducir correo tamaño comprimir
tool-pdf-images-keywords = png jpg exportar páginas imágenes
tool-images-pdf-keywords = escanear fotos documento páginas crear
tool-convert-images-keywords = heic iphone jpg png webp avif foto convertir
tool-compress-images-keywords = más pequeño reducir foto ligero comprimir
tool-resize-images-keywords = ancho alto pequeño píxeles porcentaje
tool-convert-video-keywords = mp4 mov mkv avi webm reproducir dispositivo convertir
tool-compress-video-keywords = más pequeño whatsapp telegram signal messenger discord gmail outlook correo email tamaño comprimir
tool-extract-audio-keywords = mp3 sonido música audio extraer
tool-convert-audio-keywords = mp3 wav flac aac ogg m4a música canción sonido convertir audio
tool-download-video-keywords = enlace youtube tiktok instagram soundcloud guardar video audio sonido música mp3 podcast descargar multimedia

dropped-title = ¿Qué quieres hacer?
dropped-cancel = Cancelar
dropped-empty = Suelta archivos en cualquier parte de la ventana para ver las herramientas que les corresponden.
dropped-supported = Socle Tools abre PDF, imágenes, video y audio.
dropped-files-ready = { $count ->
    [one] 1 archivo listo
   *[other] { $count } archivos listos
  }
dropped-kind-pdf = { $count ->
    [one] 1 PDF
   *[other] { $count } PDF
  }
dropped-kind-image = { $count ->
    [one] 1 imagen
   *[other] { $count } imágenes
  }
dropped-kind-video = { $count ->
    [one] 1 video
   *[other] { $count } videos
  }
dropped-kind-audio = { $count ->
    [one] 1 archivo de audio
   *[other] { $count } archivos de audio
  }
dropped-summary-formats = { $summary } ({ $formats })
dropped-for-kind = Para { $kind }
dropped-unsupported = Estos archivos todavía no son compatibles: { $names }. Socle Tools abre PDF, imágenes, video y audio.
dropped-unreadable = Socle Tools no pudo abrir { $names }. Suelta archivos en lugar de carpetas y comprueba que cada archivo todavía se abre.
dropped-notice-added = { $count ->
    [one] 1 archivo añadido a { $tool }
   *[other] { $count } archivos añadidos a { $tool }
  }
dropped-notice-none = Ningún archivo añadido a { $tool }
dropped-notice-skipped = { $count ->
    [one] 1 omitido: { $names }
   *[other] { $count } omitidos: { $names }
  }
dropped-notice-dismiss = Cerrar

## START-02

welcome-headline = Archivos del día a día, tratados en tu equipo.
welcome-intro = Comprime, convierte y une PDF, imágenes y videos. Gratis, de código abierto y tuyo.
welcome-promise-private = Tus archivos nunca salen de este equipo
welcome-promise-originals = Los originales nunca se modifican
welcome-promise-offline = Funciona sin conexión, sin cuenta
welcome-get-started = Empezar
welcome-drop-hint = o suelta archivos en cualquier parte
welcome-animation-alt = La marca Socle: el bloque cae y la piedra angular rosa sube para sostenerlo
language-trigger = Idioma: { $language }
language-menu = Idioma
settings-language-title = Idioma
settings-language-description = Detectado desde tu sistema.
settings-theme-title = Tema
settings-theme-description = Sigue a tu sistema, salvo que elijas otra cosa.
theme-system = Sistema
theme-light = Claro
theme-dark = Oscuro
theme-menu = Tema
theme-trigger = Tema: { $theme }
about-version = Versión { $version }
about-download-support = Soporte de descargas: versión { $version }
about-licence = Software libre y de código abierto bajo la licencia GPL-3.0. Hecho por Socle.
about-third-party-licences = Licencias de terceros
about-source-code = Código fuente
about-problem-title = ¿Algo no funciona?
about-problem-description = Tu informe se convierte en un ticket en GitHub, para corregirlo en una versión posterior. Se abre en tu navegador con la versión de la aplicación y tu sistema ya rellenados. Nunca se incluyen los nombres ni el contenido de los archivos, y no se envía nada hasta que lo confirmes.
about-report = Informar de un problema
report-email-prompt = ¿No tienes cuenta de GitHub?
report-email-link = Enviar por correo
report-email-subject = Socle Tools { $version }: un problema
report-email-body =
    Versión: { $version }
    Sistema: { $system }

    Qué ha pasado:
report-email-body-error =
    Versión: { $version }
    Sistema: { $system }
    Código de error: { $error }

    Qué ha pasado:

about-open-logs = Abrir la carpeta de registros
about-copy-diagnostic-info = Copiar la información de diagnóstico
about-copied = Copiado
about-copy-failed = No se pudo copiar. Abre en su lugar la carpeta de registros.
about-diagnostic-info = Socle Tools { $version }
    Sistema: { $system }

    { $logs }

## JOB-09

storage-total = Socle Tools usa { $size }
storage-reclaimable = Se pueden liberar { $size }. Tus archivos y resultados no se cuentan y nunca se tocan.
storage-free-up = Liberar { $size }
storage-free-up-none = Nada que liberar
storage-freeing = Liberando…
storage-can-be-freed = Se puede liberar
storage-essential = Esencial
storage-kept = Conservado
storage-loading = Midiendo lo que la aplicación guarda en este equipo…
storage-load-error = No se pudo medir el espacio usado. Tus archivos no se han tocado.
storage-retry = Reintentar
storage-clear = Borrar
storage-clear-category = Borrar { $name }
storage-clearing = Borrando…
storage-cleared = Se han liberado { $size }. Tus archivos y resultados no se han tocado.
storage-nothing-to-free = No queda nada que liberar. Tus archivos y resultados no se han tocado.
storage-components-name = Componentes descargados
storage-components-description = Piezas extra que algunas herramientas añadieron después. Se vuelven a descargar solo si las necesitas.
storage-temporary-name = Archivos temporales
storage-temporary-description = Dejados por tareas canceladas. También se limpian en cada inicio.
storage-logs-name = Registros técnicos
storage-logs-description = Útiles si informas de un problema.
storage-job-history-name = Historial de tareas
storage-job-history-description = Las tareas de los últimos 30 días.
storage-essential-name = Socle Tools, sus herramientas y tus ajustes
storage-essential-description = Todo lo que la aplicación necesita para funcionar. Solo se elimina al desinstalarla.
storage-legend-essential = Esencial
storage-legend-components = Componentes
storage-legend-temporary = Archivos temporales
storage-legend-logs = Registros
storage-legend-job-history = Historial
storage-confirm-title = ¿Liberar { $size }?
storage-confirm-body = Se eliminarán los archivos temporales, los registros, el historial de tareas y los componentes descargados. Tus archivos y resultados nunca se tocan. Los componentes se vuelven a descargar solo si una herramienta los necesita.
storage-confirm-cancel = Cancelar
storage-confirm-action = Liberar
error-storage-not-removable = La propia aplicación no se puede eliminar.
error-storage-failed = No se pudieron eliminar algunos archivos. Vuelve a intentarlo o reinicia la aplicación.
dialog-close = Cerrar

output-folder-title = Dónde se guardan los resultados
output-folder-description = Los originales nunca se modifican ni se sobrescriben.
output-folder-originals = Junto a los originales
output-folder-one = Una sola carpeta
output-folder-change = Cambiar
output-folder-choosing = Eligiendo…
output-folder-error = No se pudo abrir el selector de carpetas. Vuelve a intentarlo.

## JOB-01

unit-byte = B

queue-clear-finished = Borrar las terminadas
queue-remove = Quitar { $title } de la lista
queue-remove-hint = Quitar de la lista
queue-section-progress = En curso
queue-section-finished = Terminadas
queue-empty-title = No hay nada en curso
queue-empty-description = Las tareas que inicies aparecen aquí.
queue-tool-format = { $tool } a { $format }
queue-and-more = { $count ->
    [one] y 1 más
   *[other] y { $count } más
  }
queue-files-skipped = { $skipped } de { $total } omitidos
queue-kind-pdf = PDF
queue-kind-photo = Foto
queue-kind-video = Video
queue-kind-audio = Audio
queue-kind-file = Archivo
queue-rest-files = { $count ->
    [one] 1 archivo más
   *[other] { $count } archivos más
  }
queue-cancel = Cancelar
queue-retry = Reintentar
queue-retry-skipped = { $count ->
    [one] Reintentar 1 archivo omitido
   *[other] Reintentar { $count } archivos omitidos
  }
queue-show-in-folder = Mostrar en la carpeta
queue-show-folders = Mostrar carpetas
queue-folder-files = { $count ->
    [one] 1 archivo
   *[other] { $count } archivos
  }
queue-report = Informar de este problema
queue-details = Detalles
queue-error-code = Código: { $code }
queue-waiting = En espera de empezar
queue-working = En curso
queue-state-queued = En espera
queue-state-done = Hecho
queue-state-failed = Error
queue-state-skipped = Omitido
queue-state-cancelled = Cancelado
queue-time-left = { $count ->
    [one] queda aproximadamente 1 minuto
   *[other] quedan aproximadamente { $count } minutos
  }
queue-progress = { $percent }%
queue-progress-label = Progreso de { $tool }
queue-size-gain = −{ $percent }%
error-file-unreadable = Socle Tools no pudo leer { $name }. Comprueba que el archivo todavía se abre y vuelve a intentarlo.
error-path-not-local = { $name } apunta a un dispositivo, no a un archivo dentro de una carpeta. Elige un archivo de una carpeta y vuelve a intentarlo.
error-file-not-regular = { $name } no es un archivo con el que Socle Tools pueda trabajar. Elige un archivo, no una carpeta ni un dispositivo.
error-operation-duplicate = La aplicación encontró dos veces la misma herramienta y no puede iniciarse. Reinstala Socle Tools y vuelve a intentarlo.
error-output-create-failed = No se pudo crear el archivo de resultado. Comprueba que la carpeta de destino permite escribir y vuelve a intentarlo.
error-output-name-invalid = El nombre de { $name } no se puede usar para el resultado. Cambia el nombre del archivo y vuelve a intentarlo.
error-folder-unavailable = No se puede acceder a la carpeta de destino. Comprueba que existe y que está disponible, y vuelve a intentarlo.
error-page-not-opened = No se pudo abrir la página en tu navegador.
error-pdf-encrypted = { $name } está protegido con contraseña. Quita primero la contraseña y vuelve a intentarlo.
error-file-damaged = { $name } parece dañado. Prueba con otra copia del archivo.
error-no-audio-track = { $name } no tiene sonido que extraer. Elige un video que tenga una pista de audio.
error-same-format = { $name } ya está en este formato.
error-file-missing = No se encuentra { $name }. Comprueba que no se haya movido ni borrado.
error-permission-denied = Socle Tools no tiene permiso para leer { $name }. Revisa los permisos del archivo.
error-disk-full = No hay suficiente espacio libre en el disco. Libera espacio y vuelve a intentarlo.
error-unsupported-format = { $name } está en un formato que esta herramienta no puede leer. Conviértelo primero o elige otro archivo.
error-network-error = La descarga se detuvo porque se perdió la conexión. Comprueba tu conexión y vuelve a intentarlo.
error-download-failed = No se pudo descargar el video. Comprueba el enlace y vuelve a intentarlo.
error-tool-missing = Falta una parte de la aplicación. Reinstala Socle Tools y vuelve a intentarlo.
error-job-failed = La tarea se detuvo antes de terminar. Vuelve a intentarlo.
error-nothing-to-retry = Estos archivos ya no necesitan volver a intentarse. Inicia una nueva tarea si hace falta.
error-operation-panicked = La herramienta se detuvo de forma inesperada mientras trabajaba con el archivo. El archivo no se ha modificado. Vuelve a intentarlo, e informa del problema si sigue pasando.
error-cancelled = El trabajo se canceló antes de terminar.
error-unknown = Algo salió mal. Vuelve a intentarlo, e informa del problema si sigue pasando.

## START-05

error-settings-language-unknown = Este idioma no está disponible en esta versión. Elige otro.
error-settings-output-folder-invalid = Esta carpeta no se puede usar. Elige una carpeta de este equipo.
error-settings-newer-version = Este archivo de ajustes lo escribió una versión más reciente de Socle Tools. Actualiza la aplicación para cambiar tus ajustes.
error-settings-save-failed = No se pudieron guardar tus ajustes. Comprueba que hay espacio libre en el disco y vuelve a intentarlo.

## FND-07

startup-failed-title = Socle Tools no pudo iniciarse
startup-failed-message = Socle Tools no pudo abrir sus ajustes ni sus datos en este equipo. Reinicia el equipo y vuelve a intentarlo. Si sigue pasando, informa del problema con estos detalles: { $details }

## FND-03

error-options-invalid = Algunos ajustes de esta herramienta no son válidos. Cámbialos y vuelve a intentarlo.
error-file-kind-not-accepted = { $name } no es un tipo de archivo con el que esta herramienta pueda trabajar. Elige otro archivo.
error-unknown-tool = Esta herramienta no está disponible en esta versión de la aplicación. Actualiza Socle Tools y vuelve a intentarlo.
error-too-many-paths = Se han elegido demasiados archivos a la vez. Elige menos archivos y vuelve a intentarlo.
error-classify-failed = Socle Tools no pudo comprobar los archivos elegidos. Vuelve a intentarlo.
error-clipboard-unreadable = Nada que pegar: el portapapeles no contiene texto. Copia el enlace de la página del video y vuelve a intentarlo.
error-test-wait-failed = Este archivo de prueba falló a propósito, para comprobar cómo muestra la cola un error.
error-job-no-files = No se ha elegido ningún archivo. Añade al menos uno y vuelve a intentarlo.
error-job-unknown = Esta tarea ya no está en la cola.
error-job-not-finished = Esta tarea sigue en curso. Cancélala primero o espera a que termine.
error-path-not-allowed = Socle Tools solo puede abrir los archivos que añadiste y los resultados que ha creado. Vuelve a añadir el archivo y vuelve a intentarlo.
error-output-missing = Este resultado ya no se encuentra. Comprueba que no se haya movido ni borrado.

## UPD-01 / UPD-07

update-available = Actualización disponible
update-title = Socle Tools { $version } está disponible
update-size = { $size }
update-action = Actualizar
update-later = Más tarde
update-downloading = Descargando la actualización… { $progress }%
update-downloading-label = Descargando la actualización
update-ready = La actualización está lista.
update-restart = Reinicia para actualizar
update-retry = Reintentar
update-manual = Abrir la página de descarga
update-check = Buscar actualizaciones
update-checking = Comprobando…
update-see = Ver
update-latest = Tienes la última versión.
update-found = La versión { $version } está disponible.
error-update-check-failed = No se pudo comprobar la actualización. Comprueba tu conexión y vuelve a intentarlo.
error-update-download-failed = No se pudo descargar la actualización. Comprueba tu conexión y vuelve a intentarlo.
error-update-signature-invalid = Esta actualización no ha superado su comprobación de seguridad y se ha rechazado. No se ha instalado nada.

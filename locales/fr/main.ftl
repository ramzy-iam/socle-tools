app-name = Socle Tools

## Shell

nav-home = Accueil
nav-queue = File d'attente
nav-tools = Outils
nav-assistants = Assistants IA
nav-settings = Paramètres
nav-main = Navigation principale
nav-more = Assistants et paramètres
nav-queue-running = { $count ->
    [one] { $count } tâche en cours
   *[other] { $count } tâches en cours
  }
sidebar-label = Barre latérale
sidebar-collapse = Réduire la barre latérale
sidebar-expand = Développer la barre latérale
sidebar-collapse-hint = Réduire la barre latérale (Ctrl/Cmd+B)
sidebar-expand-hint = Développer la barre latérale (Ctrl/Cmd+B)
back-to = Retour à { $destination }
skip-to-content = Aller au contenu
main-label = Contenu principal
settings-nav-label = Sections des paramètres
palette-key-escape = Esc
palette-key-up = ↑
palette-key-down = ↓
palette-key-enter = ↵
shortcut-key-queue = J
shortcut-key-settings = ,
shortcut-key-search = K

## Categories

category-pdf-name = PDF
category-images-name = Images
category-video-name = Vidéo et audio

## Tools of 0.1

tool-merge-pdf-name = Fusionner des PDF
tool-merge-pdf-description = Combiner des PDF dans l'ordre
tool-split-pdf-name = Découper un PDF
tool-split-pdf-description = Extraire des pages
tool-compress-pdf-name = Compresser un PDF
tool-compress-pdf-description = Plus léger pour les e-mails
tool-pdf-images-name = PDF en images
tool-pdf-images-description = PNG, JPG ou WEBP
tool-images-pdf-name = Images en PDF
tool-images-pdf-description = Une page par image
tool-convert-images-name = Convertir des images
tool-convert-images-description = HEIC, WEBP, AVIF, PNG, JPG…
tool-compress-images-name = Compresser des images
tool-compress-images-description = Plus léger, même rendu
tool-resize-images-name = Redimensionner des images
tool-resize-images-description = Par largeur, hauteur ou pourcentage
tool-convert-video-name = Convertir une vidéo
tool-convert-video-description = MP4, MOV, MKV, AVI, WEBM
tool-compress-video-name = Compresser une vidéo
tool-compress-video-description = WhatsApp, Discord, e-mail
tool-extract-audio-name = Extraire l'audio
tool-extract-audio-description = MP3, M4A ou WAV
tool-download-video-name = Télécharger une vidéo
tool-download-video-description = Enregistrer une vidéo depuis un lien

## Screens

home-title = Accueil

queue-title = File d'attente

assistants-title = Assistants IA
assistants-description = Laissez Claude, VS Code ou Cursor utiliser Socle Tools pour vous.

settings-title = Paramètres
settings-nav-general = Général
settings-general-title = Général
settings-general-description = Langue, thème et destination de vos résultats.

storage-title = Stockage
storage-description = Ce que l'application garde sur cet ordinateur, et ce qui peut être libéré.

about-title = À propos
about-description = Version, licences et comment signaler un problème.

welcome-title = Bienvenue
welcome-description = Ce que fait l'application, en quelques mots.

not-found-title = Page introuvable
not-found-description = Cette page n'existe pas. Revenez à l'accueil.

## MEDIA-01

files-empty-video = Aucune vidéo pour l'instant. Ajoutez-en une pour commencer.
files-empty-media = Aucune vidéo ni audio pour l'instant. Ajoutez-en un pour commencer.
add-videos = Ajouter des vidéos
add-media = Ajouter des fichiers

format-mp4 = MP4
format-mov = MOV
format-mkv = MKV
format-webm = WEBM
format-avi = AVI
format-mp3 = MP3
format-m4a = M4A
format-wav = WAV

convert-video-action = Convertir la vidéo

compress-video-preset = Préréglage
compress-video-whatsapp = WhatsApp
compress-video-whatsapp-detail = 720p, bonne qualité
compress-video-discord = Discord
compress-video-discord-detail = 10 Mo maximum
compress-video-email = E-mail
compress-video-email-detail = 20 Mo maximum
compress-video-smaller = Plus léger
compress-video-smaller-detail = Même définition, plus léger
compress-video-action = Compresser la vidéo

extract-audio-format = Format
extract-audio-action = Extraire l'audio

download-video-subtitle = Depuis YouTube, TikTok, Instagram, Facebook, X, Vimeo…
download-link-label = Lien de la vidéo
download-link-placeholder = Collez le lien d'une page vidéo
download-link-clear = Effacer le lien
download-paste = Coller
download-checking = Vérification du lien…
download-audio-only = Audio seul
download-quality-audio-detail = MP3 · 192 kb/s
download-quality-resolution = { $height }p · { $format }
download-recommended = Recommandé
download-smallest = Plus petite vidéo
download-sizes-note = Les tailles sont estimées. Seules les qualités proposées par cette vidéo sont listées.
download-reminder-title = Respectez la plateforme et le créateur
download-reminder = Ne téléchargez que ce que vous avez le droit de conserver. Affiché une fois.
download-component-title = Certains sites demandent un petit téléchargement supplémentaire la première fois
download-component-body = Il fait environ { $size }. Il est enregistré une fois, puis réutilisé pour les téléchargements suivants.
download-component-download = Télécharger
download-component-not-now = Pas maintenant
download-component-cancel = Annuler
download-component-retry = Réessayer
download-component-installing = Téléchargement du composant supplémentaire… { $progress }%
download-component-progress-label = Téléchargement du composant supplémentaire
download-saved = Enregistré dans Téléchargements
download-duration-unknown = Durée inconnue
download-meta = { $site } · { $duration } · jusqu'à { $quality }
download-meta-audio = { $site } · { $duration } · audio seul
download-action = Télécharger { $quality } · { $size }
download-action-no-size = Télécharger { $quality }
download-action-audio = Télécharger l'audio · { $size }
download-action-audio-no-size = Télécharger l'audio
download-action-idle = Télécharger
error-link-unsupported = Ce lien ne peut pas être téléchargé. Copiez l'adresse de la page de la vidéo et réessayez.
error-link-private = Cette vidéo est privée ou n'est plus disponible. Vérifiez qu'elle s'ouvre dans votre navigateur.
error-component-download-failed = Le composant supplémentaire n'a pas pu être téléchargé. Vérifiez votre connexion, puis réessayez.
error-component-damaged = Le composant supplémentaire est arrivé endommagé et a été supprimé. Réessayez, et signalez le problème s'il se reproduit.
quality-4k = 4K
quality-2k = 2K
quality-full-hd = Full HD
quality-hd = HD
quality-sd = SD
duration-seconds = { $seconds } s
duration-minutes = { $minutes } min
duration-minutes-seconds = { $minutes } min { $seconds } s

## MEDIA-02

error-video-too-long-for-preset = { $name } est trop longue pour atteindre cette taille avec une qualité suffisante. Raccourcissez-la d'abord, ou choisissez « Plus léger ».

## MCP-01

assistants-allow-title = Autoriser les assistants IA
assistants-allow-description = Ils peuvent compresser, convertir, fusionner ou télécharger des fichiers avec les outils de l'application, et seulement dans les dossiers ci-dessous. Les assistants en ligne reçoivent les résultats qu'ils demandent (noms de fichiers, texte extrait). Vos fichiers ne sont pas envoyés.
assistants-off-description = Rien ne peut utiliser Socle Tools tant que vous n'activez pas cette option. Les assistants travaillent alors sur vos fichiers avec les outils de l'application, et seulement dans les dossiers que vous autorisez. Les assistants en ligne reçoivent les résultats qu'ils demandent (noms de fichiers, texte extrait). Vos fichiers ne sont pas envoyés.
assistants-list-title = Assistants
assistants-status-connected = Connecté
assistants-status-available = Non connecté
assistants-status-not-installed = Non installé sur cet ordinateur
assistants-connect = Connecter
assistants-connect-for = Connecter { $name }
assistants-cancel = Annuler
assistants-name-claude-desktop = Claude Desktop
assistants-name-claude-code = Claude Code
assistants-name-codex = Codex
assistants-name-antigravity = Antigravity
assistants-name-opencode = OpenCode
assistants-name-vs-code = VS Code
assistants-name-cursor = Cursor
assistants-short-name-claude-desktop = Claude
assistants-short-name-vs-code = VS Code
assistants-short-name-cursor = Cursor
assistants-access-full = Accès complet
assistants-access-ask-download = Demande avant de télécharger
assistants-access-ask-every = Demande avant chaque action
assistants-access-custom = Personnalisé
assistants-menu-label = Options de { $name }
assistants-menu-permissions = Autorisations…
assistants-menu-disconnect = Déconnecter
assistants-connect-title = Connecter { $name }
assistants-connect-description = Socle Tools ajoutera cette entrée à la configuration de l'assistant. Rien d'autre dans le fichier ne change.
assistants-connect-file = Fichier de configuration
assistants-connect-entry = Entrée à ajouter
assistants-connect-confirm = Ajouter à { $name }
assistants-connect-error = Le fichier de configuration n'a pas pu être écrit. Vérifiez que l'assistant est installé, puis réessayez.
assistants-permissions-title = Autorisations de { $name }
assistants-permissions-description = Ce qu'il peut faire sans vous demander.
assistants-permissions-access = Accès
assistants-permissions-ask-title = Demander d'abord
assistants-permissions-ask-description = Travaille sur vos fichiers, demande avant de télécharger.
assistants-permissions-full-title = Accès complet
assistants-permissions-full-description = Ne demande jamais. Pour les tâches que vous laissez tourner.
assistants-permissions-each = Chaque action
assistants-permissions-note = Activé signifie aucune demande. L'assistant reste toujours dans vos dossiers autorisés, et chaque action figure dans l'activité.
assistants-permissions-done = Terminé
assistants-permission-process-files-title = Travailler sur les fichiers des dossiers autorisés
assistants-permission-process-files-description = Compresser, convertir, fusionner… Les originaux ne sont jamais modifiés.
assistants-permission-download-title = Télécharger depuis internet
assistants-permission-download-description = Des vidéos et de l'audio depuis un lien.
assistants-permission-other-title = Un autre type d'action
assistants-permission-other-description = Ajouté par une version ultérieure. Demande d'abord tant que vous ne changez rien.
assistants-folders-title = Dossiers autorisés
assistants-folders-count = { $count ->
    [one] 1 dossier
   *[other] { $count } dossiers
  }
assistants-folders-empty = Aucun dossier pour l'instant. Ajoutez-en un pour que les assistants puissent travailler sur vos fichiers.
assistants-folder-add = Ajouter un dossier
assistants-folder-remove = Retirer { $path }
assistants-activity-title = Activité
assistants-activity-summary = 30 derniers jours · { $count ->
    [one] 1 action
   *[other] { $count } actions
  }
assistants-activity-local-short = Gardé sur cet ordinateur uniquement
assistants-activity-local = Gardé sur cet ordinateur uniquement, jamais envoyé ailleurs.
assistants-activity-clear = Effacer
assistants-activity-empty = Rien pour l'instant. Chaque action d'un assistant apparaît ici.
assistants-activity-time = Heure
assistants-activity-assistant = Assistant
assistants-activity-action = Action
assistants-activity-result = Résultat
assistants-activity-done = Terminé
assistants-activity-allowed = Autorisé par vous
assistants-activity-refused-folder = Refusé · dossier non autorisé
assistants-activity-refused-declined = Refusé · vous avez refusé
assistants-activity-files = { $count ->
    [one] 1 fichier
   *[other] { $count } fichiers
  }
assistants-request-download-title = { $name } veut télécharger une vidéo
assistants-request-download-description = Elle sera enregistrée dans { $folder }. { $name } attend votre réponse ; il abandonne après 2 minutes.
assistants-request-generic-title = { $name } demande votre autorisation
assistants-request-generic-description = { $name } attend votre réponse ; il abandonne après 2 minutes.
assistants-request-always = Toujours autoriser ceci de { $name }
assistants-request-hint = Vous pouvez changer cela dans Paramètres — Assistants IA.
assistants-request-not-now = Pas maintenant
assistants-request-allow = Autoriser

## IMG-01

files-title = Fichiers
file-title = Fichier
add-images = Ajouter des images
add-pdfs = Ajouter des PDF
add-pdf = Ajouter un PDF
files-empty-image = Aucune image pour l'instant. Ajoutez-en quelques-unes pour commencer.
files-empty-pdf = Aucun PDF pour l'instant. Ajoutez-en un pour commencer.
file-pages = { $count ->
    [one] { $count } page
   *[other] { $count } pages
  }
file-dimensions = { $width } × { $height } px
remove-file = Retirer { $name }
move-file = Déplacer { $name }
move-file-hint = Utilisez les flèches haut et bas pour déplacer ce fichier.
file-moved = { $name } est maintenant en position { $position } sur { $total }.
output-folder = Enregistré à côté des originaux, jamais écrasés
output-folder-in = Enregistré dans { $folder }, jamais écrasé
job-queued = En attente de démarrage
job-progress = { $progress }%
job-cancel = Annuler
job-done = { $count ->
    [one] Terminé. { $count } fichier enregistré
   *[other] Terminé. { $count } fichiers enregistrés
  }
job-cancelled = Annulé. Rien n'a été écrit.
job-failed-title = Cette tâche s'est arrêtée
job-announce-progress = { $tool } : { $progress }%
job-announce-done = { $tool } : { $count ->
    [one] terminé, 1 fichier enregistré
   *[other] terminé, { $count } fichiers enregistrés
  }
job-announce-failed = { $tool } : échec
error-not-smaller = { $name } est déjà aussi léger que possible, l'original a donc été conservé.
file-unsupported-yet = Pas encore pris en charge. Ce format arrivera dans une version ultérieure.
error-image-format-unsupported = { $name } est dans un format d'image que cet outil ne sait pas encore traiter. Il arrivera dans une version ultérieure.
error-image-too-large = { $name } a trop de pixels pour être traité sans risque. Choisissez une image plus petite, puis réessayez.
error-image-unreadable = Socle Tools n'a pas pu lire { $name }. Vérifiez que l'image s'ouvre toujours, puis réessayez.
error-image-invalid-options = Certains réglages pour cette image ne sont pas valides. Modifiez-les, puis réessayez.
error-image-encode-failed = La nouvelle image n'a pas pu être préparée. Réessayez, et signalez le problème s'il persiste.
error-image-write-failed = La nouvelle image n'a pas pu être enregistrée. Vérifiez que le dossier est accessible en écriture, puis réessayez.
error-image-resize-failed = { $name } n'a pas pu être redimensionné. Réessayez, et signalez le problème s'il persiste.

format-pdf = PDF
format-jpg = JPG
format-png = PNG
format-webp = WEBP
format-heic = HEIC
format-gif = GIF
format-avif = AVIF
format-tiff = TIFF
format-bmp = BMP

convert-to = Convertir en
quality = Qualité
quality-webp-lossless = Le WEBP est sans perte dans cette version : la qualité ne s'applique pas.
background = Fond
background-hint = Les zones transparentes prennent cette couleur.
keep-metadata = Conserver les métadonnées
keep-metadata-hint = Désactivé, la date de prise de vue est conservée et la position GPS est retirée. Activé, toutes les informations de l'image sont conservées, GPS compris.
convert-cta = { $count ->
    [one] Convertir { $count } image
   *[other] Convertir { $count } images
  }
convert-cta-plain = Convertir des images

compress-level = Niveau
level-light = Léger
level-recommended = Recommandé
level-strong = Fort
images-level-recommended-hint = Bien plus léger, même rendu
images-level-strong-hint = Taille minimale, images plus douces
allow-lossy-png = Autoriser un PNG avec perte
allow-lossy-png-hint = Désactivé, le PNG reste sans perte.
compress-images-cta = { $count ->
    [one] Compresser { $count } image
   *[other] Compresser { $count } images
  }
compress-images-cta-plain = Compresser des images

pdf-level-light-hint = Meilleure qualité, gain plus faible
pdf-level-recommended-hint = Bien plus petit, pages nettes
pdf-level-strong-hint = Taille minimale, images plus douces
compress-pdf-cta = { $count ->
    [one] Compresser { $count } PDF
   *[other] Compresser { $count } PDF
  }
compress-pdf-cta-plain = Compresser des PDF

resize-by = Redimensionner par
resize-longest = Côté le plus long
resize-width = Largeur
resize-height = Hauteur
resize-percent = Pourcentage
field-error-size = Saisissez un nombre entier entre 1 et 30000.
field-error-percent = Saisissez un pourcentage entier entre 1 et 1000.
do-not-enlarge = Ne pas agrandir
do-not-enlarge-hint = Les images déjà plus petites que la cible restent telles quelles.
unit-px = px
unit-percent = %
resize-cta = { $count ->
    [one] Redimensionner { $count } image
   *[other] Redimensionner { $count } images
  }
resize-cta-plain = Redimensionner des images

merge-options = Options
merge-bookmarks = Ajouter un signet par fichier
merge-cta = { $count ->
    [one] Fusionner { $count } PDF
   *[other] Fusionner { $count } PDF
  }
merge-cta-plain = Fusionner des PDF

split-mode = Comment découper
split-every = Chaque page
split-pages = Choisir des pages
pages-to-extract = Pages à extraire
pages-hint = Par exemple 1-3, 7, 10-12.
pages-error-missing = { $pages ->
    [one] Ce PDF a { $pages } page. La page { $page } n'existe pas.
   *[other] Ce PDF a { $pages } pages. La page { $page } n'existe pas.
  }
pages-error-format = Utilisez des numéros et des plages, comme 1-3, 7, 10-12.
split-cta-every = Découper en pages
split-cta-pages = Extraire les pages

pdf-images-format = Format
pdf-images-resolution = Résolution
dpi-72 = 72 ppp
dpi-150 = 150 ppp
dpi-300 = 300 ppp
pdf-images-cta = { $count ->
    [one] Créer { $count } image
   *[other] Créer { $count } images
  }
pdf-images-cta-plain = Créer des images

page-size = Taille de page
page-size-a4 = A4
page-size-letter = Letter
page-size-fit = Ajuster à l'image
margins = Marges
unit-mm = mm
field-error-margin = Saisissez une marge entre 0 et 50 mm.
images-pdf-cta = { $count ->
    [one] Créer un PDF à partir de { $count } image
   *[other] Créer un PDF à partir de { $count } images
  }
images-pdf-cta-plain = Créer le PDF

## IMG-02

queue-item-kept-original = L'original est conservé — il était déjà aussi léger que possible.
queue-item-larger-than-original = Légèrement plus lourd que l'original — les informations de la photo ont été retirées.

## START-03

home-drop-title = Déposez vos fichiers ici
home-drop-description = PDF, images ou vidéo. Rien ne quitte cet ordinateur.
home-choose-files = Choisir des fichiers
home-or = ou
home-search-label = Que voulez-vous faire ?
home-search-placeholder = Que voulez-vous faire ? Essayez « compresser », « HEIC », « WhatsApp »…
home-search-no-results = Aucun outil pour cela pour l'instant. Essayez « compresser », « convertir » ou « fusionner ».
home-results-label = Outils correspondants
home-common-tasks = Tâches courantes
home-shortcut-compress-pdf = Rendre un PDF plus léger
home-shortcut-convert-images = Photos d'iPhone en JPG
home-shortcut-compress-video = Une vidéo pour WhatsApp
home-shortcut-download-video = Enregistrer une vidéo depuis un lien
home-looking-for = Vous cherchez autre chose ?
home-browse-all = Parcourir tous les outils

browse-title = Tous les outils

palette-title = Palette de commandes
palette-search-label = Rechercher un outil ou une action
palette-tools = Outils
palette-go-to = Aller à
palette-empty = Aucun outil ni action pour cela pour l'instant. Essayez « compresser », « convertir » ou « fusionner ».
palette-hint-move = pour naviguer
palette-hint-open = pour ouvrir
palette-hint-close = pour fermer

action-queue = File d'attente
action-queue-keywords = tâches progression attente
action-settings = Paramètres
action-settings-keywords = préférences langue thème dossier
action-report = Signaler un problème
action-report-keywords = problème bug anomalie retour signaler

tool-merge-pdf-keywords = fusionner joindre ordre
tool-split-pdf-keywords = extraire pages plage découper
tool-compress-pdf-keywords = plus léger réduire e-mail taille compresser
tool-pdf-images-keywords = png jpg exporter pages images
tool-images-pdf-keywords = scanner photos document pages créer
tool-convert-images-keywords = heic iphone jpg png webp avif photo convertir
tool-compress-images-keywords = plus léger réduire photo compresser
tool-resize-images-keywords = largeur hauteur pixels pourcentage redimensionner
tool-convert-video-keywords = mp4 mov mkv avi webm lire appareil convertir
tool-compress-video-keywords = plus léger whatsapp discord e-mail taille compresser
tool-extract-audio-keywords = mp3 son musique audio extraire
tool-download-video-keywords = lien youtube tiktok instagram enregistrer vidéo télécharger

dropped-title = Que voulez-vous faire ?
dropped-cancel = Annuler
dropped-empty = Déposez des fichiers n'importe où dans la fenêtre pour voir les outils adaptés.
dropped-supported = Socle Tools ouvre les PDF, les images, les vidéos et l'audio.
dropped-files-ready = { $count ->
    [one] 1 fichier prêt
   *[other] { $count } fichiers prêts
  }
dropped-kind-pdf = { $count ->
    [one] 1 PDF
   *[other] { $count } PDF
  }
dropped-kind-image = { $count ->
    [one] 1 image
   *[other] { $count } images
  }
dropped-kind-video = { $count ->
    [one] 1 vidéo
   *[other] { $count } vidéos
  }
dropped-kind-audio = { $count ->
    [one] 1 fichier audio
   *[other] { $count } fichiers audio
  }
dropped-summary-formats = { $summary } ({ $formats })
dropped-for-kind = { $count ->
    [one] Pour { $kind }
   *[other] Pour les { $kind }
  }
dropped-unsupported = Ces fichiers ne sont pas encore pris en charge : { $names }. Socle Tools ouvre les PDF, les images, les vidéos et l'audio.
dropped-unreadable = Socle Tools n'a pas pu ouvrir { $names }. Déposez des fichiers plutôt que des dossiers, et vérifiez que chaque fichier s'ouvre toujours.
dropped-notice-added = { $count ->
    [one] 1 fichier ajouté à { $tool }
   *[other] { $count } fichiers ajoutés à { $tool }
  }
dropped-notice-none = Aucun fichier ajouté à { $tool }
dropped-notice-skipped = { $count ->
    [one] 1 ignoré : { $names }
   *[other] { $count } ignorés : { $names }
  }
dropped-notice-dismiss = Fermer

## START-02

welcome-headline = Vos fichiers du quotidien, traités sur votre ordinateur.
welcome-intro = Compressez, convertissez et fusionnez des PDF, des images et des vidéos. Gratuit, open source, et qui vous appartient.
welcome-promise-private = Vos fichiers ne quittent jamais cet ordinateur
welcome-promise-originals = Les originaux ne sont jamais modifiés
welcome-promise-offline = Fonctionne hors ligne, sans compte
welcome-get-started = Commencer
welcome-drop-hint = ou déposez des fichiers n'importe où
welcome-replay = Rejouer
welcome-animation-alt = La marque Socle : le bloc tombe et la pierre angulaire rose monte pour le soutenir
language-trigger = Langue : { $language }
language-menu = Langue
settings-language-title = Langue
settings-language-description = Détectée depuis votre système.
settings-theme-title = Thème
settings-theme-description = Suit votre système, sauf si vous choisissez.
theme-system = Système
theme-light = Clair
theme-dark = Sombre
theme-menu = Thème
theme-trigger = Thème : { $theme }
about-version = Version { $version }
about-licence = Logiciel libre et open source sous licence GPL-3.0. Réalisé par Socle.
about-third-party-licences = Licences tierces
about-source-code = Code source
about-problem-title = Quelque chose ne fonctionne pas ?
about-problem-description = Votre signalement devient un ticket sur GitHub, pour être corrigé dans une prochaine version. Il s'ouvre dans votre navigateur avec la version de l'application et votre système déjà remplis. Les noms et le contenu des fichiers ne sont jamais inclus, et rien n'est envoyé avant que vous ne validiez.
about-report = Signaler un problème
about-report-body =
    Ce qui s'est passé :

    Étapes pour reproduire :
    1.

    Socle Tools { $version }
    Système : { $system }

about-open-logs = Ouvrir le dossier des journaux

## JOB-09

storage-total = Socle Tools utilise { $size }
storage-reclaimable = { $size } peuvent être libérés. Vos fichiers et résultats ne sont pas comptés et ne sont jamais touchés.
storage-free-up = Libérer { $size }
storage-free-up-none = Rien à libérer
storage-freeing = Libération…
storage-can-be-freed = Peut être libéré
storage-essential = Essentiel
storage-kept = Conservé
storage-loading = Mesure de ce que l'application garde sur cet ordinateur…
storage-load-error = Impossible de mesurer l'espace utilisé. Vos fichiers n'ont pas été touchés.
storage-retry = Réessayer
storage-clear = Vider
storage-clear-category = Vider { $name }
storage-clearing = Suppression…
storage-cleared = { $size } libérés. Vos fichiers et résultats n'ont pas été touchés.
storage-nothing-to-free = Plus rien à libérer. Vos fichiers et résultats n'ont pas été touchés.
storage-components-name = Composants téléchargés
storage-components-description = Des éléments ajoutés plus tard par certains outils. Téléchargés à nouveau seulement si vous en avez besoin.
storage-temporary-name = Fichiers temporaires
storage-temporary-description = Laissés par des tâches annulées. Nettoyés aussi à chaque démarrage.
storage-logs-name = Journaux techniques
storage-logs-description = Utiles si vous signalez un problème.
storage-job-history-name = Historique des tâches
storage-job-history-description = Les 30 derniers jours de tâches.
storage-assistant-activity-name = Activité des assistants
storage-assistant-activity-description = Ce que vos assistants IA ont fait, conservé sur cet ordinateur pendant 30 jours.
storage-essential-name = Socle Tools, ses outils et vos réglages
storage-essential-description = Tout ce dont l'application a besoin pour fonctionner. Supprimé seulement à la désinstallation.
storage-legend-essential = Essentiel
storage-legend-components = Composants
storage-legend-temporary = Fichiers temporaires
storage-legend-logs = Journaux
storage-legend-job-history = Historique
storage-legend-assistant-activity = Activité
storage-confirm-title = Libérer { $size } ?
storage-confirm-body = Les fichiers temporaires, les journaux, l'historique des tâches, l'activité des assistants et les composants téléchargés seront supprimés. Vos fichiers et résultats ne sont jamais touchés. Les composants seront téléchargés à nouveau seulement si un outil en a besoin.
storage-confirm-cancel = Annuler
storage-confirm-action = Libérer
error-storage-not-removable = L'application elle-même ne peut pas être supprimée.
error-storage-failed = Certains fichiers n'ont pas pu être supprimés. Réessayez, ou redémarrez l'application.
dialog-close = Fermer

output-folder-title = Destination des résultats
output-folder-description = Les originaux ne sont jamais modifiés ni écrasés.
output-folder-originals = À côté des originaux
output-folder-one = Un seul dossier
output-folder-change = Changer
output-folder-choosing = Choix…
output-folder-error = Impossible d'ouvrir le sélecteur de dossier. Réessayez.

## JOB-01

unit-byte = o

queue-clear-finished = Effacer les tâches terminées
queue-remove = Retirer { $title } de la liste
queue-remove-hint = Retirer de la liste
queue-section-progress = En cours
queue-section-finished = Terminées
queue-empty-title = Rien en cours
queue-empty-description = Les tâches que vous lancez, et celles que lance votre assistant IA, apparaissent ici.
queue-assistant = Assistant
queue-tool-format = { $tool } en { $format }
queue-and-more = { $count ->
    [one] et 1 autre
   *[other] et { $count } autres
  }
queue-files-skipped = { $skipped } sur { $total } ignorés
queue-kind-pdf = PDF
queue-kind-photo = Photo
queue-kind-video = Vidéo
queue-kind-audio = Audio
queue-kind-file = Fichier
queue-rest-files = { $count ->
    [one] 1 autre fichier
   *[other] { $count } autres fichiers
  }
queue-cancel = Annuler
queue-retry = Réessayer
queue-retry-skipped = { $count ->
    [one] Réessayer 1 fichier ignoré
   *[other] Réessayer { $count } fichiers ignorés
  }
queue-show-in-folder = Afficher dans le dossier
queue-show-folders = Afficher les dossiers
queue-folder-files = { $count ->
    [one] 1 fichier
   *[other] { $count } fichiers
  }
queue-report = Signaler ce problème
queue-details = Détails
queue-error-code = Code : { $code }
queue-waiting = En attente de démarrage
queue-working = En cours
queue-state-queued = En attente
queue-state-done = Terminé
queue-state-failed = Échec
queue-state-skipped = Ignoré
queue-state-cancelled = Annulé
queue-time-left = { $count ->
    [one] environ 1 minute restante
   *[other] environ { $count } minutes restantes
  }
queue-progress = { $percent }%
queue-progress-label = Progression de { $tool }
queue-outputs = { $count ->
    [one] 1 résultat
   *[other] { $count } résultats
  }
error-file-unreadable = Socle Tools n'a pas pu lire { $name }. Vérifiez que le fichier s'ouvre toujours, puis réessayez.
error-path-not-local = { $name } désigne un périphérique, pas un fichier dans un dossier. Choisissez un fichier dans un dossier, puis réessayez.
error-file-not-regular = { $name } n'est pas un fichier que Socle Tools peut traiter. Choisissez un fichier plutôt qu'un dossier ou un périphérique.
error-operation-duplicate = L'application a trouvé deux fois le même outil et ne peut pas démarrer. Réinstallez Socle Tools, puis réessayez.
error-output-create-failed = Le fichier de résultat n'a pas pu être créé. Vérifiez que le dossier de destination est accessible en écriture, puis réessayez.
error-output-name-invalid = Le nom de { $name } ne permet pas de créer le résultat. Renommez le fichier, puis réessayez.
error-folder-unavailable = Le dossier de destination est inaccessible. Vérifiez qu'il existe et qu'il est disponible, puis réessayez.
error-pdf-encrypted = { $name } est protégé par un mot de passe. Retirez d'abord le mot de passe, puis réessayez.
error-file-damaged = { $name } semble endommagé. Essayez une autre copie du fichier.
error-no-audio-track = { $name } n'a pas de son à extraire. Choisissez une vidéo qui contient une piste audio.
error-file-missing = { $name } est introuvable. Vérifiez qu'il n'a pas été déplacé ou supprimé.
error-permission-denied = Socle Tools n'a pas l'autorisation de lire { $name }. Vérifiez les permissions du fichier.
error-disk-full = Il n'y a pas assez d'espace libre sur le disque. Libérez de l'espace, puis réessayez.
error-unsupported-format = { $name } est dans un format que cet outil ne peut pas lire. Convertissez-le d'abord, ou choisissez un autre fichier.
error-network-error = Le téléchargement s'est arrêté car la connexion a été perdue. Vérifiez votre connexion, puis réessayez.
error-download-failed = La vidéo n'a pas pu être téléchargée. Vérifiez le lien, puis réessayez.
error-tool-missing = Une partie de l'application manque. Réinstallez Socle Tools, puis réessayez.
error-job-failed = La tâche s'est arrêtée avant la fin. Réessayez.
error-nothing-to-retry = Ces fichiers n’ont plus besoin d’être relancés. Lancez une nouvelle tâche si besoin.
error-operation-panicked = L'outil s'est arrêté de façon inattendue pendant le traitement du fichier. Le fichier n'a pas été modifié. Réessayez, et signalez le problème s'il persiste.
error-cancelled = Le travail a été annulé avant la fin.
error-unknown = Un problème est survenu. Réessayez, et signalez-le s'il persiste.

## START-05

error-settings-language-unknown = Cette langue n'est pas disponible dans cette version. Choisissez-en une autre.
error-settings-output-folder-invalid = Ce dossier ne peut pas être utilisé. Choisissez un dossier sur cet ordinateur.
error-settings-newer-version = Ce fichier de paramètres a été écrit par une version plus récente de Socle Tools. Mettez l'application à jour pour modifier vos paramètres.
error-settings-save-failed = Vos paramètres n'ont pas pu être enregistrés. Vérifiez qu'il reste de la place sur le disque, puis réessayez.

## FND-07

startup-failed-title = Socle Tools n'a pas pu démarrer
startup-failed-message = Socle Tools n'a pas pu ouvrir ses paramètres ou ses données sur cet ordinateur. Redémarrez votre ordinateur, puis réessayez. Si le problème persiste, signalez-le avec ces détails : { $details }

## FND-03

error-options-invalid = Certains réglages de cet outil ne sont pas valides. Modifiez-les, puis réessayez.
error-file-kind-not-accepted = { $name } n'est pas un type de fichier que cet outil peut traiter. Choisissez un autre fichier.
error-unknown-tool = Cet outil n'est pas disponible dans cette version de l'application. Mettez Socle Tools à jour, puis réessayez.
error-too-many-paths = Trop de fichiers ont été choisis en même temps. Choisissez moins de fichiers, puis réessayez.
error-classify-failed = Socle Tools n'a pas pu vérifier les fichiers choisis. Réessayez.
error-test-wait-failed = Ce fichier de test a échoué exprès, pour vérifier comment la file d'attente affiche un échec.
error-job-no-files = Aucun fichier n'a été choisi. Ajoutez au moins un fichier, puis réessayez.
error-job-unknown = Cette tâche n'est plus dans la file d'attente.
error-job-not-finished = Cette tâche est encore en cours. Annulez-la ou attendez qu'elle se termine.
error-path-not-allowed = Socle Tools ne peut ouvrir que les fichiers que vous avez ajoutés et les résultats qu'il a créés. Ajoutez de nouveau le fichier, puis réessayez.
error-output-missing = Ce résultat est introuvable. Vérifiez qu'il n'a pas été déplacé ou supprimé.

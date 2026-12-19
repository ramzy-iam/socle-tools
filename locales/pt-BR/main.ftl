app-name = Socle Tools

## Shell

nav-home = Início
nav-queue = Fila
nav-tools = Ferramentas
nav-settings = Configurações
nav-main = Principal
nav-queue-running = { $count ->
    [one] { $count } tarefa em andamento
   *[other] { $count } tarefas em andamento
  }
sidebar-label = Barra lateral
sidebar-collapse = Recolher barra lateral
sidebar-expand = Expandir barra lateral
back-to = Voltar para { $destination }
skip-to-content = Pular para o conteúdo
main-label = Conteúdo principal
settings-nav-label = Seções das configurações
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
category-images-name = Imagens
category-video-name = Vídeo e áudio

## Tools of 0.1

tool-merge-pdf-name = Juntar PDFs
tool-merge-pdf-description = Combinar PDFs na ordem
tool-split-pdf-name = Dividir PDF
tool-split-pdf-description = Extrair páginas
tool-compress-pdf-name = Comprimir PDF
tool-compress-pdf-description = Menor para e-mail
tool-pdf-images-name = PDF em imagens
tool-pdf-images-description = PNG, JPG ou WEBP
tool-images-pdf-name = Imagens em PDF
tool-images-pdf-description = Uma página por imagem
tool-convert-images-name = Converter imagens
tool-convert-images-description = HEIC, WEBP, AVIF, PNG, JPG…
tool-compress-images-name = Comprimir imagens
tool-compress-images-description = Mais leves, mesmo visual
tool-resize-images-name = Redimensionar imagens
tool-resize-images-description = Por largura, altura ou porcentagem
tool-convert-video-name = Converter vídeo
tool-convert-video-description = MP4, MOV, MKV, AVI, WEBM
tool-compress-video-name = Comprimir vídeo
tool-compress-video-description = Para uma mensagem, um e-mail ou um tamanho definido
tool-extract-audio-name = Extrair áudio
tool-extract-audio-description = MP3, M4A ou WAV
tool-convert-audio-name = Converter áudio
tool-convert-audio-description = MP3, WAV, FLAC, AAC, OGG ou M4A
tool-download-video-name = Baixar mídia
tool-download-video-description = De um link de vídeo ou áudio

## Screens

home-title = Início

queue-title = Fila

settings-title = Configurações
settings-nav-general = Geral
settings-general-title = Geral
settings-general-description = Idioma, tema e onde seus resultados são salvos.

storage-title = Armazenamento
storage-description = O que o app guarda neste computador e o que pode ser liberado.

about-title = Sobre
about-description = Versão, licenças e como relatar um problema.

welcome-title = Boas-vindas
welcome-description = O que o app faz, em poucas palavras.

not-found-title = Página não encontrada
not-found-description = Esta página não existe. Volte para o início.

## MEDIA-01

files-empty-video = Nenhum vídeo ainda. Adicione um para começar.
files-empty-media = Nenhum vídeo ou áudio ainda. Adicione um para começar.
files-empty-audio = Nenhum áudio ainda. Adicione um para começar.
add-videos = Adicionar vídeos
add-media = Adicionar arquivos
add-audio = Adicionar arquivos de áudio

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

convert-video-action = Converter vídeo

compress-video-preset = Predefinição
compress-video-message = Para uma mensagem
compress-video-message-detail = Até 720p · WhatsApp, Telegram, Signal, Messenger
compress-video-email = Para um e-mail
compress-video-email-detail = 18 MB ou menos · Gmail, Outlook
compress-video-size = Tamanho definido
compress-video-size-detail = Até 720p · Discord, limite de envio de um formulário
compress-video-size-label = Tamanho em MB
compress-video-lighter = Mais leve, mesma resolução
compress-video-lighter-detail = Mantém a definição
compress-video-action = Comprimir vídeo

extract-audio-format = Formato
extract-audio-action = Extrair áudio

convert-audio-format = Formato
convert-audio-action = Converter áudio
convert-audio-lossless-note = Um formato sem perda mantém o som como ele é e não consegue recuperar o que foi perdido.
file-same-format = Já está neste formato

download-video-subtitle = Do YouTube, TikTok, Instagram, Facebook, X, Vimeo…
download-link-label = Link
download-link-placeholder = Cole o link de um vídeo ou de um áudio
download-link-clear = Limpar o link
download-paste = Colar
download-checking = Verificando o link…
download-audio-only = Áudio MP3
download-kind-label = Vídeo ou áudio
download-kind-video = Vídeo
download-kind-audio = Áudio
download-quality-audio-detail = MP3 · 192 kbps
download-quality-resolution = { $height }p · { $format }
download-recommended = Recomendado
download-smallest = Menor vídeo
download-sizes-note = Os tamanhos são estimados. Só aparecem as qualidades que este vídeo oferece.
download-quicktime-note = O QuickTime Player pode não abrir esta qualidade. A maioria dos outros players de vídeo consegue.
download-reminder-title = Respeite a plataforma e o criador
download-reminder = Baixe apenas o que você tem o direito de guardar. Exibido uma vez.
download-component-title = Alguns sites precisam de um pequeno download extra na primeira vez
download-component-body = Tem cerca de { $size }. Ele é salvo uma vez e reutilizado nos próximos downloads.
download-component-download = Baixar
download-component-not-now = Agora não
download-component-cancel = Cancelar
download-component-retry = Tentar de novo
download-component-installing = Baixando a parte extra… { $progress }%
download-component-progress-label = Baixando a parte extra
download-component-offer = Baixar a parte extra
download-saved = Salvo em Downloads
download-duration-unknown = Duração desconhecida
download-finishing = Finalizando…
download-speed = { $speed }/s
download-time-left = faltam { $time }
download-meta = { $site } · { $duration } · até { $quality }
download-meta-audio = { $site } · { $duration } · só áudio
download-action = Baixar { $quality } · { $size }
download-action-no-size = Baixar { $quality }
download-action-audio = Baixar áudio · { $size }
download-action-audio-no-size = Baixar áudio
download-action-idle = Baixar
error-link-unsupported = Este link não pode ser baixado. Copie o endereço da página do vídeo e tente de novo.
error-link-private = Este vídeo é privado ou não está mais disponível. Verifique se ele abre no seu navegador.
error-js-runtime-needed = Este site precisa de uma pequena parte extra para baixar os vídeos.
error-download-refused = O site recusou enviar este vídeo por enquanto. Espere um pouco e tente de novo, ou escolha outra qualidade.
error-component-download-failed = Não foi possível baixar a parte extra. Verifique sua conexão e tente de novo.
error-component-damaged = A parte extra chegou com defeito e foi apagada. Tente de novo e informe o problema se ele continuar.
quality-4k = 4K
quality-2k = 2K
quality-full-hd = Full HD
quality-hd = HD
quality-sd = SD
duration-seconds = { $seconds } s
duration-minutes = { $minutes } min
duration-minutes-seconds = { $minutes } min { $seconds } s

## MEDIA-02

error-video-too-long-for-preset = { $name } é longo demais para chegar a este tamanho com boa qualidade. Corte-o antes, ou escolha “Mais leve, mesma resolução”.

## IMG-01

files-title = Arquivos
file-title = Arquivo
add-images = Adicionar imagens
add-pdfs = Adicionar PDFs
add-pdf = Adicionar um PDF
files-empty-image = Nenhuma imagem ainda. Adicione algumas para começar.
files-empty-pdf = Nenhum PDF ainda. Adicione um para começar.
file-pages = { $count ->
    [one] { $count } página
   *[other] { $count } páginas
  }
file-dimensions = { $width } × { $height } px
remove-file = Remover { $name }
move-file = Mover { $name }
move-file-hint = Use as setas para cima e para baixo para mover este arquivo.
file-moved = { $name } agora está na posição { $position } de { $total }.
output-folder = Salvo ao lado dos originais, nunca substituídos
output-folder-in = Salvo em { $folder }, nunca substituído
job-queued = Aguardando para começar
job-progress = { $progress }%
job-cancel = Cancelar
job-done = { $count ->
    [one] Concluído. { $count } arquivo salvo
   *[other] Concluído. { $count } arquivos salvos
  }
job-status-dismiss = Fechar
job-cancelled = Cancelado. Nada foi gravado.
job-failed-title = Esta tarefa parou
job-announce-progress = { $tool }: { $progress }%
job-announce-done = { $tool }: { $count ->
    [one] concluído, 1 arquivo salvo
   *[other] concluído, { $count } arquivos salvos
  }
job-announce-failed = { $tool }: parou
error-not-smaller = { $name } já está o menor possível, então o original foi mantido.
file-unsupported-yet = Ainda não é compatível. Este formato chega em uma versão futura.
error-image-format-unsupported = { $name } está em um formato de imagem que esta ferramenta ainda não consegue processar. Ele chega em uma versão futura.
error-image-too-large = { $name } tem pixels demais para ser processado com segurança. Escolha uma imagem menor e tente de novo.
error-image-unreadable = O Socle Tools não conseguiu ler { $name }. Verifique se a imagem ainda abre e tente de novo.
error-image-invalid-options = Algumas configurações desta imagem não são válidas. Altere-as e tente de novo.
error-image-encode-failed = A nova imagem não pôde ser preparada. Tente de novo e informe o problema se ele continuar.
error-image-write-failed = A nova imagem não pôde ser salva. Verifique se é possível gravar na pasta e tente de novo.
error-image-resize-failed = Não foi possível redimensionar { $name }. Tente de novo e informe o problema se ele continuar.

format-pdf = PDF
format-jpg = JPG
format-png = PNG
format-webp = WEBP
format-heic = HEIC
format-gif = GIF
format-avif = AVIF
format-tiff = TIFF
format-bmp = BMP

convert-to = Converter para
quality = Qualidade
quality-webp-lossless = O WEBP é sem perda nesta versão, então a qualidade não se aplica.
background = Fundo
background-hint = As áreas transparentes usam esta cor.
keep-metadata = Manter metadados
keep-metadata-hint = Desligado mantém a data da foto e remove a posição GPS. Ligado mantém todos os detalhes que a imagem guarda, incluindo o GPS.
convert-cta = { $count ->
    [one] Converter { $count } imagem
   *[other] Converter { $count } imagens
  }
convert-cta-plain = Converter imagens

compress-level = Nível
level-light = Leve
level-recommended = Recomendado
level-strong = Forte
images-level-recommended-hint = Bem mais leve, mesmo visual
images-level-strong-hint = Menor tamanho possível, imagens mais suaves
allow-lossy-png = Permitir PNG com perda
allow-lossy-png-hint = Desligado mantém o PNG sem perda.
compress-images-cta = { $count ->
    [one] Comprimir { $count } imagem
   *[other] Comprimir { $count } imagens
  }
compress-images-cta-plain = Comprimir imagens

pdf-level-light-hint = Melhor qualidade, economia menor
pdf-level-recommended-hint = Bem menor, páginas nítidas
pdf-level-strong-hint = Menor tamanho possível, imagens mais suaves
compress-pdf-cta = { $count ->
    [one] Comprimir { $count } PDF
   *[other] Comprimir { $count } PDFs
  }
compress-pdf-cta-plain = Comprimir PDFs

resize-by = Redimensionar por
resize-longest = Maior lado
resize-width = Largura
resize-height = Altura
resize-percent = Porcentagem
field-error-size = Digite um número inteiro entre 1 e 30000.
field-error-percent = Digite uma porcentagem inteira entre 1 e 1000.
do-not-enlarge = Não ampliar
do-not-enlarge-hint = Imagens já menores que o alvo ficam como estão.
unit-px = px
unit-percent = %
resize-cta = { $count ->
    [one] Redimensionar { $count } imagem
   *[other] Redimensionar { $count } imagens
  }
resize-cta-plain = Redimensionar imagens

merge-options = Opções
merge-bookmarks = Adicionar um marcador por arquivo
merge-cta = { $count ->
    [one] Juntar { $count } PDF
   *[other] Juntar { $count } PDFs
  }
merge-cta-plain = Juntar PDFs

split-mode = Como dividir
split-every = Cada página
split-pages = Escolher páginas
pages-to-extract = Páginas a extrair
pages-hint = Por exemplo 1-3, 7, 10-12.
pages-error-missing = { $pages ->
    [one] Este PDF tem { $pages } página. A página { $page } não existe.
   *[other] Este PDF tem { $pages } páginas. A página { $page } não existe.
  }
pages-error-format = Use números de página e intervalos, como 1-3, 7, 10-12.
split-cta-every = Dividir em páginas
split-cta-pages = Extrair páginas

pdf-images-format = Formato
pdf-images-resolution = Resolução
dpi-72 = 72 dpi
dpi-150 = 150 dpi
dpi-300 = 300 dpi
pdf-images-cta = { $count ->
    [one] Criar { $count } imagem
   *[other] Criar { $count } imagens
  }
pdf-images-cta-plain = Criar imagens

page-size = Tamanho da página
page-size-a4 = A4
page-size-letter = Letter
page-size-fit = Ajustar à imagem
margins = Margens
unit-mm = mm
field-error-margin = Digite uma margem entre 0 e 50 mm.
images-pdf-cta = { $count ->
    [one] Criar um PDF com { $count } imagem
   *[other] Criar um PDF com { $count } imagens
  }
images-pdf-cta-plain = Criar PDF

## IMG-02

queue-item-kept-original = O original foi mantido — ele já estava o menor possível.
queue-item-larger-than-original = Um pouco maior que o original — os detalhes da foto foram removidos.

## START-03

home-drop-title = Solte seus arquivos aqui
home-drop-description = PDF, imagens ou vídeo. Nada sai deste computador.
home-choose-files = Escolher arquivos
home-or = ou
home-search-label = O que você quer fazer?
home-search-placeholder = O que você quer fazer? Tente “comprimir”, “HEIC”…
home-search-no-results = Nenhuma ferramenta para isso ainda. Tente “comprimir”, “converter” ou “juntar”.
home-results-label = Ferramentas correspondentes
home-common-tasks = Tarefas comuns
home-shortcut-compress-pdf = Deixar um PDF menor
home-shortcut-convert-images = Fotos do iPhone para JPG
home-shortcut-compress-video = Vídeo para uma mensagem
home-shortcut-download-video = Salvar um vídeo ou um áudio a partir de um link
home-looking-for = Procurando outra coisa?
home-browse-all = Ver todas as ferramentas

browse-title = Todas as ferramentas

palette-title = Paleta de comandos
palette-search-label = Buscar ferramentas e ações
palette-tools = Ferramentas
palette-go-to = Ir para
palette-empty = Nenhuma ferramenta ou ação para isso ainda. Tente “comprimir”, “converter” ou “juntar”.
palette-hint-move = para mover
palette-hint-open = para abrir
palette-hint-close = para fechar

action-queue = Fila
action-queue-keywords = tarefas progresso espera
action-settings = Configurações
action-settings-keywords = preferências idioma tema pasta
action-report = Relatar um problema
action-report-keywords = problema bug erro falha feedback relatar

tool-merge-pdf-keywords = juntar combinar unir ordem
tool-split-pdf-keywords = extrair páginas intervalo cortar dividir
tool-compress-pdf-keywords = menor reduzir e-mail tamanho comprimir
tool-pdf-images-keywords = png jpg exportar páginas imagens
tool-images-pdf-keywords = escanear fotos documento páginas criar
tool-convert-images-keywords = heic iphone jpg png webp avif foto converter
tool-compress-images-keywords = menor reduzir foto mais leve comprimir
tool-resize-images-keywords = largura altura pixels porcentagem
tool-convert-video-keywords = mp4 mov mkv avi webm reproduzir aparelho converter
tool-compress-video-keywords = menor whatsapp telegram signal messenger discord gmail outlook e-mail email mail tamanho comprimir
tool-extract-audio-keywords = mp3 som música áudio extrair
tool-convert-audio-keywords = mp3 wav flac aac ogg m4a música canção som converter áudio
tool-download-video-keywords = link youtube tiktok instagram soundcloud salvar vídeo áudio som música mp3 podcast baixar mídia

dropped-title = O que você quer fazer?
dropped-cancel = Cancelar
dropped-empty = Solte arquivos em qualquer lugar da janela para ver as ferramentas que combinam com eles.
dropped-supported = O Socle Tools abre PDFs, imagens, vídeos e áudios.
dropped-files-ready = { $count ->
    [one] 1 arquivo pronto
   *[other] { $count } arquivos prontos
  }
dropped-kind-pdf = { $count ->
    [one] 1 PDF
   *[other] { $count } PDFs
  }
dropped-kind-image = { $count ->
    [one] 1 imagem
   *[other] { $count } imagens
  }
dropped-kind-video = { $count ->
    [one] 1 vídeo
   *[other] { $count } vídeos
  }
dropped-kind-audio = { $count ->
    [one] 1 arquivo de áudio
   *[other] { $count } arquivos de áudio
  }
dropped-summary-formats = { $summary } ({ $formats })
dropped-for-kind = Para { $kind }
dropped-unsupported = Estes arquivos ainda não são compatíveis: { $names }. O Socle Tools abre PDFs, imagens, vídeos e áudios.
dropped-unreadable = O Socle Tools não conseguiu abrir { $names }. Solte arquivos em vez de pastas, e verifique se cada arquivo ainda abre.
dropped-notice-added = { $count ->
    [one] 1 arquivo adicionado a { $tool }
   *[other] { $count } arquivos adicionados a { $tool }
  }
dropped-notice-none = Nenhum arquivo adicionado a { $tool }
dropped-notice-skipped = { $count ->
    [one] 1 ignorado: { $names }
   *[other] { $count } ignorados: { $names }
  }
dropped-notice-dismiss = Fechar

## START-02

welcome-headline = Arquivos do dia a dia, feitos no seu computador.
welcome-intro = Comprima, converta e junte PDFs, imagens e vídeos. Gratuito, código aberto e que fica com você.
welcome-promise-private = Seus arquivos nunca saem deste computador
welcome-promise-originals = Os originais nunca são alterados
welcome-promise-offline = Funciona offline, sem conta
welcome-get-started = Começar
welcome-drop-hint = ou solte arquivos em qualquer lugar
welcome-animation-alt = A marca Socle: o bloco cai e a pedra angular rosa sobe para segurá-lo
language-trigger = Idioma: { $language }
language-menu = Idioma
settings-language-title = Idioma
settings-language-description = Detectado pelo seu sistema.
settings-theme-title = Tema
settings-theme-description = Segue o seu sistema, a menos que você escolha.
theme-system = Sistema
theme-light = Claro
theme-dark = Escuro
theme-menu = Tema
theme-trigger = Tema: { $theme }
about-version = Versão { $version }
about-download-support = Suporte a downloads: versão { $version }
about-licence = Software livre e de código aberto sob a licença GPL-3.0. Feito pela Socle.
about-third-party-licences = Licenças de terceiros
about-source-code = Código-fonte
about-problem-title = Algo não está funcionando?
about-problem-description = Seu relato vira um chamado no GitHub, para ser corrigido em uma versão futura. Ele abre no seu navegador com a versão do app e o seu sistema já preenchidos. Nomes e conteúdos dos arquivos nunca são incluídos, e nada é enviado até você confirmar.
about-report = Relatar um problema
report-email-prompt = Não tem conta no GitHub?
report-email-link = Enviar por e-mail
report-email-subject = Socle Tools { $version }: um problema
report-email-body =
    Versão: { $version }
    Sistema: { $system }

    O que aconteceu:
report-email-body-error =
    Versão: { $version }
    Sistema: { $system }
    Código do erro: { $error }

    O que aconteceu:

about-open-logs = Abrir a pasta de registros
about-copy-diagnostic-info = Copiar informações de diagnóstico
about-copied = Copiado
about-copy-failed = Não foi possível copiar. Abra a pasta de registros.
about-diagnostic-info = Socle Tools { $version }
    Sistema: { $system }

    { $logs }

## JOB-09

storage-total = O Socle Tools usa { $size }
storage-reclaimable = É possível liberar { $size }. Seus arquivos e resultados não entram na conta e nunca são tocados.
storage-free-up = Liberar { $size }
storage-free-up-none = Nada para liberar
storage-freeing = Liberando…
storage-can-be-freed = Pode ser liberado
storage-essential = Essencial
storage-kept = Mantido
storage-loading = Medindo o que o app guarda neste computador…
storage-load-error = Não foi possível medir o espaço usado. Seus arquivos não foram tocados.
storage-retry = Tentar de novo
storage-clear = Limpar
storage-clear-category = Limpar { $name }
storage-clearing = Limpando…
storage-cleared = { $size } liberados. Seus arquivos e resultados não foram tocados.
storage-nothing-to-free = Nada mais para liberar. Seus arquivos e resultados não foram tocados.
storage-components-name = Componentes baixados
storage-components-description = Partes extras que algumas ferramentas adicionaram depois. Baixadas de novo só se você precisar.
storage-temporary-name = Arquivos temporários
storage-temporary-description = Deixados por tarefas canceladas. Também são limpos a cada início.
storage-logs-name = Registros técnicos
storage-logs-description = Úteis se você relatar um problema.
storage-job-history-name = Histórico de tarefas
storage-job-history-description = As tarefas dos últimos 30 dias.
storage-essential-name = Socle Tools, suas ferramentas e suas configurações
storage-essential-description = Tudo o que o app precisa para funcionar. Removido só quando você o desinstala.
storage-legend-essential = Essencial
storage-legend-components = Componentes
storage-legend-temporary = Arquivos temporários
storage-legend-logs = Registros
storage-legend-job-history = Histórico de tarefas
storage-confirm-title = Liberar { $size }?
storage-confirm-body = Os arquivos temporários, os registros, o histórico de tarefas e os componentes baixados serão apagados. Seus arquivos e resultados nunca são tocados. Os componentes só são baixados de novo se uma ferramenta precisar deles.
storage-confirm-cancel = Cancelar
storage-confirm-action = Liberar
error-storage-not-removable = O próprio app não pode ser removido.
error-storage-failed = Alguns arquivos não puderam ser removidos. Tente de novo ou reinicie o app.
dialog-close = Fechar

output-folder-title = Onde ficam os resultados
output-folder-description = Os originais nunca são alterados nem substituídos.
output-folder-originals = Ao lado dos originais
output-folder-one = Uma pasta só
output-folder-change = Alterar
output-folder-choosing = Escolhendo…
output-folder-error = Não foi possível abrir o seletor de pastas. Tente de novo.

## JOB-01

unit-byte = B

queue-clear-finished = Limpar concluídas
queue-remove = Remover { $title } da lista
queue-remove-hint = Remover da lista
queue-section-progress = Em andamento
queue-section-finished = Concluídas
queue-empty-title = Nada em andamento
queue-empty-description = As tarefas que você iniciar aparecem aqui.
queue-tool-format = { $tool } para { $format }
queue-and-more = { $count ->
    [one] e mais 1
   *[other] e mais { $count }
  }
queue-files-skipped = { $skipped } de { $total } ignorados
queue-kind-pdf = PDF
queue-kind-photo = Foto
queue-kind-video = Vídeo
queue-kind-audio = Áudio
queue-kind-file = Arquivo
queue-rest-files = { $count ->
    [one] 1 arquivo a mais
   *[other] { $count } arquivos a mais
  }
queue-cancel = Cancelar
queue-retry = Tentar de novo
queue-retry-skipped = { $count ->
    [one] Tentar de novo 1 arquivo ignorado
   *[other] Tentar de novo { $count } arquivos ignorados
  }
queue-show-in-folder = Mostrar na pasta
queue-show-folders = Mostrar pastas
queue-folder-files = { $count ->
    [one] 1 arquivo
   *[other] { $count } arquivos
  }
queue-report = Relatar este problema
queue-details = Detalhes
queue-error-code = Código: { $code }
queue-waiting = Aguardando para começar
queue-working = Trabalhando
queue-state-queued = Aguardando
queue-state-done = Concluído
queue-state-failed = Falhou
queue-state-skipped = Ignorado
queue-state-cancelled = Cancelado
queue-time-left = { $count ->
    [one] cerca de 1 minuto restante
   *[other] cerca de { $count } minutos restantes
  }
queue-progress = { $percent }%
queue-progress-label = Progresso de { $tool }
queue-size-gain = −{ $percent }%
error-file-unreadable = O Socle Tools não conseguiu ler { $name }. Verifique se o arquivo ainda abre e tente de novo.
error-path-not-local = { $name } aponta para um dispositivo, não para um arquivo em uma pasta. Escolha um arquivo de uma pasta e tente de novo.
error-file-not-regular = { $name } não é um arquivo com o qual o Socle Tools pode trabalhar. Escolha um arquivo, e não uma pasta ou um dispositivo.
error-operation-duplicate = O app encontrou a mesma ferramenta duas vezes e não pode iniciar. Reinstale o Socle Tools e tente de novo.
error-output-create-failed = Não foi possível criar o arquivo de resultado. Verifique se a pasta de destino permite gravação e tente de novo.
error-output-name-invalid = O nome de { $name } não pode ser usado para o resultado. Renomeie o arquivo e tente de novo.
error-folder-unavailable = Não é possível acessar a pasta de destino. Verifique se ela existe e está disponível e tente de novo.
error-page-not-opened = Não foi possível abrir a página no seu navegador.
error-pdf-encrypted = { $name } está protegido por senha. Remova a senha primeiro e tente de novo.
error-file-damaged = { $name } parece estar danificado. Tente outra cópia do arquivo.
error-no-audio-track = { $name } não tem som para extrair. Escolha um vídeo que tenha faixa de áudio.
error-same-format = { $name } já está neste formato.
error-file-missing = { $name } não foi mais encontrado. Verifique se ele não foi movido ou apagado.
error-permission-denied = O Socle Tools não tem permissão para ler { $name }. Verifique as permissões do arquivo.
error-disk-full = Não há espaço livre suficiente no disco. Libere espaço e tente de novo.
error-unsupported-format = { $name } está em um formato que esta ferramenta não consegue ler. Converta-o primeiro ou escolha outro arquivo.
error-network-error = O download parou porque a conexão caiu. Verifique sua conexão e tente de novo.
error-download-failed = Não foi possível baixar o vídeo. Verifique o link e tente de novo.
error-tool-missing = Uma parte do app está faltando. Reinstale o Socle Tools e tente de novo.
error-job-failed = A tarefa parou antes de terminar. Tente de novo.
error-nothing-to-retry = Estes arquivos não precisam mais ser tentados de novo. Inicie uma nova tarefa, se preciso.
error-operation-panicked = A ferramenta parou de repente enquanto trabalhava no arquivo. O arquivo não foi alterado. Tente de novo e informe o problema se ele continuar.
error-cancelled = O trabalho foi cancelado antes de terminar.
error-unknown = Algo deu errado. Tente de novo e informe o problema se ele continuar.

## START-05

error-settings-language-unknown = Este idioma não está disponível nesta versão. Escolha outro.
error-settings-output-folder-invalid = Esta pasta não pode ser usada. Escolha uma pasta deste computador.
error-settings-newer-version = Este arquivo de configurações foi criado por uma versão mais recente do Socle Tools. Atualize o app para alterar suas configurações.
error-settings-save-failed = Não foi possível salvar suas configurações. Verifique se há espaço livre no disco e tente de novo.

## FND-07

startup-failed-title = O Socle Tools não conseguiu iniciar
startup-failed-message = O Socle Tools não conseguiu abrir suas configurações ou seus dados neste computador. Reinicie o computador e tente de novo. Se continuar acontecendo, relate o problema com estes detalhes: { $details }

## FND-03

error-options-invalid = Algumas configurações desta ferramenta não são válidas. Altere-as e tente de novo.
error-file-kind-not-accepted = { $name } não é um tipo de arquivo com o qual esta ferramenta pode trabalhar. Escolha outro arquivo.
error-unknown-tool = Esta ferramenta não está disponível nesta versão do app. Atualize o Socle Tools e tente de novo.
error-too-many-paths = Foram escolhidos arquivos demais de uma vez. Escolha menos arquivos e tente de novo.
error-classify-failed = O Socle Tools não conseguiu verificar os arquivos escolhidos. Tente de novo.
error-clipboard-unreadable = Nada para colar: a área de transferência não tem texto. Copie o link da página do vídeo e tente de novo.
error-test-wait-failed = Este arquivo de teste falhou de propósito, para verificar como a fila mostra uma falha.
error-job-no-files = Nenhum arquivo foi escolhido. Adicione pelo menos um arquivo e tente de novo.
error-job-unknown = Esta tarefa não está mais na fila.
error-job-not-finished = Esta tarefa ainda está em andamento. Cancele-a primeiro ou espere terminar.
error-path-not-allowed = O Socle Tools só pode abrir os arquivos que você adicionou e os resultados que ele criou. Adicione o arquivo novamente e tente de novo.
error-output-missing = Este resultado não pode mais ser encontrado. Verifique se ele não foi movido ou apagado.

## UPD-01 / UPD-07

update-available = Atualização disponível
update-title = O Socle Tools { $version } está disponível
update-size = { $size }
update-action = Atualizar
update-later = Depois
update-downloading = Baixando a atualização… { $progress }%
update-downloading-label = Baixando a atualização
update-ready = A atualização está pronta.
update-restart = Reiniciar para atualizar
update-retry = Tentar de novo
update-manual = Abrir a página de download
update-check = Verificar atualizações
update-checking = Verificando…
update-see = Ver
update-latest = Você tem a versão mais recente.
update-found = A versão { $version } está disponível.
error-update-check-failed = Não foi possível verificar a atualização. Verifique sua conexão e tente de novo.
error-update-download-failed = Não foi possível baixar a atualização. Verifique sua conexão e tente de novo.
error-update-signature-invalid = Esta atualização não passou na verificação de segurança e foi recusada. Nada foi instalado.

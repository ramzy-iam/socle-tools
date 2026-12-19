app-name = Socle Tools

## Shell

nav-home = Beranda
nav-queue = Antrean
nav-tools = Alat
nav-settings = Pengaturan
nav-main = Utama
nav-queue-running = { $count ->
    [one] { $count } tugas berjalan
   *[other] { $count } tugas berjalan
  }
sidebar-label = Bilah samping
sidebar-collapse = Ciutkan bilah samping
sidebar-expand = Perluas bilah samping
back-to = Kembali ke { $destination }
skip-to-content = Lewati ke konten
main-label = Konten utama
settings-nav-label = Bagian pengaturan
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
category-images-name = Gambar
category-video-name = Video dan audio

## Tools of 0.1

tool-merge-pdf-name = Gabungkan PDF
tool-merge-pdf-description = Gabungkan PDF sesuai urutan
tool-split-pdf-name = Pisahkan PDF
tool-split-pdf-description = Ambil halaman
tool-compress-pdf-name = Kompres PDF
tool-compress-pdf-description = Lebih kecil untuk email
tool-pdf-images-name = PDF ke gambar
tool-pdf-images-description = PNG, JPG atau WEBP
tool-images-pdf-name = Gambar ke PDF
tool-images-pdf-description = Satu halaman per gambar
tool-convert-images-name = Konversi gambar
tool-convert-images-description = HEIC, WEBP, AVIF, PNG, JPG…
tool-compress-images-name = Kompres gambar
tool-compress-images-description = Lebih ringan, tampilan sama
tool-resize-images-name = Ubah ukuran gambar
tool-resize-images-description = Berdasarkan lebar, tinggi atau persen
tool-convert-video-name = Konversi video
tool-convert-video-description = MP4, MOV, MKV, AVI, WEBM
tool-compress-video-name = Kompres video
tool-compress-video-description = Untuk pesan, email atau ukuran target
tool-extract-audio-name = Ekstrak audio
tool-extract-audio-description = MP3, M4A atau WAV
tool-convert-audio-name = Konversi audio
tool-convert-audio-description = MP3, WAV, FLAC, AAC, OGG atau M4A
tool-download-video-name = Unduh media
tool-download-video-description = Dari tautan video atau audio

## Screens

home-title = Beranda

queue-title = Antrean

settings-title = Pengaturan
settings-nav-general = Umum
settings-general-title = Umum
settings-general-description = Bahasa, tema dan tempat hasil Anda disimpan.

storage-title = Penyimpanan
storage-description = Yang disimpan aplikasi di komputer ini, dan yang bisa dibebaskan.

about-title = Tentang
about-description = Versi, lisensi dan cara melaporkan masalah.

welcome-title = Selamat datang
welcome-description = Apa yang dilakukan aplikasi, dalam beberapa kata.

not-found-title = Halaman tidak ditemukan
not-found-description = Halaman ini tidak ada. Kembali ke beranda.

## MEDIA-01

files-empty-video = Belum ada video. Tambahkan satu untuk memulai.
files-empty-media = Belum ada video atau audio. Tambahkan satu untuk memulai.
files-empty-audio = Belum ada audio. Tambahkan satu untuk memulai.
add-videos = Tambahkan video
add-media = Tambahkan file
add-audio = Tambahkan file audio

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

convert-video-action = Konversi video

compress-video-preset = Preset
compress-video-message = Untuk pesan
compress-video-message-detail = Hingga 720p · WhatsApp, Telegram, Signal, Messenger
compress-video-email = Untuk email
compress-video-email-detail = 18 MB atau kurang · Gmail, Outlook
compress-video-size = Ukuran target
compress-video-size-detail = Hingga 720p · Discord, batas unggah formulir
compress-video-size-label = Ukuran dalam MB
compress-video-lighter = Lebih ringan, resolusi sama
compress-video-lighter-detail = Ukuran gambar tetap
compress-video-action = Kompres video

extract-audio-format = Format
extract-audio-action = Ekstrak audio

convert-audio-format = Format
convert-audio-action = Konversi audio
convert-audio-lossless-note = Format tanpa kehilangan kualitas menjaga suara apa adanya dan tidak bisa mengembalikan yang sudah hilang.
file-same-format = Sudah dalam format ini

download-video-subtitle = Dari YouTube, TikTok, Instagram, Facebook, X, Vimeo…
download-link-label = Tautan
download-link-placeholder = Tempel tautan video atau suara
download-link-clear = Hapus tautan
download-paste = Tempel
download-checking = Memeriksa tautan…
download-audio-only = Audio MP3
download-kind-label = Video atau audio
download-kind-video = Video
download-kind-audio = Audio
download-quality-audio-detail = MP3 · 192 kbps
download-quality-resolution = { $height }p · { $format }
download-recommended = Disarankan
download-smallest = Video terkecil
download-sizes-note = Ukuran hanya perkiraan. Hanya kualitas yang tersedia untuk video ini yang ditampilkan.
download-quicktime-note = QuickTime Player mungkin tidak bisa membuka kualitas ini. Sebagian besar pemutar video lain bisa.
download-reminder-title = Hormati platform dan kreatornya
download-reminder = Unduh hanya yang Anda punya hak untuk menyimpannya. Ditampilkan sekali.
download-component-title = Beberapa situs memerlukan unduhan tambahan kecil pada pertama kali
download-component-body = Ukurannya sekitar { $size }. Disimpan sekali dan dipakai ulang untuk unduhan berikutnya.
download-component-download = Unduh
download-component-not-now = Nanti saja
download-component-cancel = Batal
download-component-retry = Coba lagi
download-component-installing = Mengunduh bagian tambahan… { $progress }%
download-component-progress-label = Mengunduh bagian tambahan
download-component-offer = Unduh bagian tambahan
download-saved = Disimpan di Unduhan
download-duration-unknown = Durasi tidak diketahui
download-finishing = Menyelesaikan…
download-speed = { $speed }/dtk
download-time-left = { $time } lagi
download-meta = { $site } · { $duration } · hingga { $quality }
download-meta-audio = { $site } · { $duration } · hanya audio
download-action = Unduh { $quality } · { $size }
download-action-no-size = Unduh { $quality }
download-action-audio = Unduh audio · { $size }
download-action-audio-no-size = Unduh audio
download-action-idle = Unduh
error-link-unsupported = Tautan ini tidak bisa diunduh. Salin alamat halaman video, lalu coba lagi.
error-link-private = Video ini bersifat privat atau sudah tidak tersedia. Pastikan video itu bisa dibuka di peramban Anda.
error-js-runtime-needed = Situs ini memerlukan bagian tambahan kecil untuk mengunduh videonya.
error-download-refused = Situs menolak mengirim video ini untuk saat ini. Tunggu sebentar lalu coba lagi, atau pilih kualitas lain.
error-component-download-failed = Bagian tambahan tidak bisa diunduh. Periksa koneksi Anda, lalu coba lagi.
error-component-damaged = Bagian tambahan tiba dalam keadaan rusak dan telah dihapus. Coba lagi, dan laporkan masalahnya jika terus terjadi.
quality-4k = 4K
quality-2k = 2K
quality-full-hd = Full HD
quality-hd = HD
quality-sd = SD
duration-seconds = { $seconds } dtk
duration-minutes = { $minutes } mnt
duration-minutes-seconds = { $minutes } mnt { $seconds } dtk

## MEDIA-02

error-video-too-long-for-preset = { $name } terlalu panjang untuk mencapai ukuran ini dengan kualitas yang layak ditonton. Potong dulu, atau pilih Lebih ringan, resolusi sama.

## IMG-01

files-title = File
file-title = File
add-images = Tambahkan gambar
add-pdfs = Tambahkan PDF
add-pdf = Tambahkan PDF
files-empty-image = Belum ada gambar. Tambahkan beberapa untuk memulai.
files-empty-pdf = Belum ada PDF. Tambahkan satu untuk memulai.
file-pages = { $count ->
    [one] { $count } halaman
   *[other] { $count } halaman
  }
file-dimensions = { $width } × { $height } px
remove-file = Hapus { $name }
move-file = Pindahkan { $name }
move-file-hint = Gunakan tombol panah atas dan bawah untuk memindahkan file ini.
file-moved = { $name } sekarang berada di posisi { $position } dari { $total }.
output-folder = Disimpan di samping file asli, tidak pernah ditimpa
output-folder-in = Disimpan di { $folder }, tidak pernah ditimpa
job-queued = Menunggu untuk dimulai
job-progress = { $progress }%
job-cancel = Batal
job-done = { $count ->
    [one] Selesai. { $count } file disimpan
   *[other] Selesai. { $count } file disimpan
  }
job-status-dismiss = Tutup
job-cancelled = Dibatalkan. Tidak ada yang ditulis.
job-failed-title = Tugas ini berhenti
job-announce-progress = { $tool }: { $progress }%
job-announce-done = { $tool }: { $count ->
    [one] selesai, 1 file disimpan
   *[other] selesai, { $count } file disimpan
  }
job-announce-failed = { $tool }: berhenti
error-not-smaller = { $name } sudah sekecil mungkin, jadi file asli dipertahankan.
file-unsupported-yet = Belum didukung. Format ini hadir di versi berikutnya.
error-image-format-unsupported = { $name } ada dalam format gambar yang belum bisa diproses alat ini. Dukungannya hadir di versi berikutnya.
error-image-too-large = { $name } memiliki terlalu banyak piksel untuk diproses dengan aman. Pilih gambar yang lebih kecil, lalu coba lagi.
error-image-unreadable = Socle Tools tidak dapat membaca { $name }. Pastikan gambar itu masih bisa dibuka, lalu coba lagi.
error-image-invalid-options = Beberapa pengaturan untuk gambar ini tidak valid. Ubah pengaturannya, lalu coba lagi.
error-image-encode-failed = Gambar baru tidak bisa disiapkan. Coba lagi, dan laporkan masalahnya jika terus terjadi.
error-image-write-failed = Gambar baru tidak bisa disimpan. Pastikan folder bisa ditulisi, lalu coba lagi.
error-image-resize-failed = { $name } tidak bisa diubah ukurannya. Coba lagi, dan laporkan masalahnya jika terus terjadi.

format-pdf = PDF
format-jpg = JPG
format-png = PNG
format-webp = WEBP
format-heic = HEIC
format-gif = GIF
format-avif = AVIF
format-tiff = TIFF
format-bmp = BMP

convert-to = Konversi ke
quality = Kualitas
quality-webp-lossless = WEBP tanpa kehilangan kualitas pada versi ini, jadi kualitas tidak berlaku.
background = Latar belakang
background-hint = Area transparan memakai warna ini.
keep-metadata = Simpan metadata
keep-metadata-hint = Mati: tanggal pengambilan disimpan dan posisi GPS dihapus. Nyala: semua detail yang ada pada gambar disimpan, termasuk GPS.
convert-cta = { $count ->
    [one] Konversi { $count } gambar
   *[other] Konversi { $count } gambar
  }
convert-cta-plain = Konversi gambar

compress-level = Tingkat
level-light = Ringan
level-recommended = Disarankan
level-strong = Kuat
images-level-recommended-hint = Jauh lebih ringan, tampilan sama
images-level-strong-hint = Ukuran terkecil, gambar lebih lembut
allow-lossy-png = Izinkan PNG dengan kehilangan kualitas
allow-lossy-png-hint = Mati: PNG tetap tanpa kehilangan kualitas.
compress-images-cta = { $count ->
    [one] Kompres { $count } gambar
   *[other] Kompres { $count } gambar
  }
compress-images-cta-plain = Kompres gambar

pdf-level-light-hint = Kualitas terbaik, penghematan lebih kecil
pdf-level-recommended-hint = Jauh lebih kecil, halaman tetap tajam
pdf-level-strong-hint = Ukuran terkecil, gambar lebih lembut
compress-pdf-cta = { $count ->
    [one] Kompres { $count } PDF
   *[other] Kompres { $count } PDF
  }
compress-pdf-cta-plain = Kompres PDF

resize-by = Ubah ukuran berdasarkan
resize-longest = Sisi terpanjang
resize-width = Lebar
resize-height = Tinggi
resize-percent = Persen
field-error-size = Masukkan bilangan bulat antara 1 dan 30000.
field-error-percent = Masukkan persentase bilangan bulat antara 1 dan 1000.
do-not-enlarge = Jangan perbesar
do-not-enlarge-hint = Gambar yang sudah lebih kecil dari target dibiarkan apa adanya.
unit-px = px
unit-percent = %
resize-cta = { $count ->
    [one] Ubah ukuran { $count } gambar
   *[other] Ubah ukuran { $count } gambar
  }
resize-cta-plain = Ubah ukuran gambar

merge-options = Opsi
merge-bookmarks = Tambahkan penanda untuk setiap file
merge-cta = { $count ->
    [one] Gabungkan { $count } PDF
   *[other] Gabungkan { $count } PDF
  }
merge-cta-plain = Gabungkan PDF

split-mode = Cara memisahkan
split-every = Setiap halaman
split-pages = Pilih halaman
pages-to-extract = Halaman yang akan diambil
pages-hint = Misalnya 1-3, 7, 10-12.
pages-error-missing = { $pages ->
    [one] PDF ini memiliki { $pages } halaman. Halaman { $page } tidak ada.
   *[other] PDF ini memiliki { $pages } halaman. Halaman { $page } tidak ada.
  }
pages-error-format = Gunakan nomor halaman dan rentang, seperti 1-3, 7, 10-12.
split-cta-every = Pisahkan menjadi halaman
split-cta-pages = Ambil halaman

pdf-images-format = Format
pdf-images-resolution = Resolusi
dpi-72 = 72 dpi
dpi-150 = 150 dpi
dpi-300 = 300 dpi
pdf-images-cta = { $count ->
    [one] Buat { $count } gambar
   *[other] Buat { $count } gambar
  }
pdf-images-cta-plain = Buat gambar

page-size = Ukuran halaman
page-size-a4 = A4
page-size-letter = Letter
page-size-fit = Sesuaikan dengan gambar
margins = Margin
unit-mm = mm
field-error-margin = Masukkan margin antara 0 dan 50 mm.
images-pdf-cta = { $count ->
    [one] Buat PDF dari { $count } gambar
   *[other] Buat PDF dari { $count } gambar
  }
images-pdf-cta-plain = Buat PDF

## IMG-02

queue-item-kept-original = File asli dipertahankan, karena file itu memang sudah sekecil mungkin.
queue-item-larger-than-original = Sedikit lebih besar dari file asli, detail foto telah dihapus.

## START-03

home-drop-title = Letakkan file Anda di sini
home-drop-description = PDF, gambar atau video. Tidak ada yang meninggalkan komputer ini.
home-choose-files = Pilih file
home-or = atau
home-search-label = Apa yang ingin Anda lakukan?
home-search-placeholder = Apa yang ingin Anda lakukan? Coba “kompres”, “HEIC”…
home-search-no-results = Belum ada alat untuk itu. Coba “kompres”, “konversi” atau “gabungkan”.
home-results-label = Alat yang sesuai
home-common-tasks = Tugas umum
home-shortcut-compress-pdf = Perkecil PDF
home-shortcut-convert-images = Foto iPhone ke JPG
home-shortcut-compress-video = Video untuk pesan
home-shortcut-download-video = Simpan video atau suara dari tautan
home-looking-for = Mencari yang lain?
home-browse-all = Telusuri semua alat

browse-title = Semua alat

palette-title = Palet perintah
palette-search-label = Cari alat dan tindakan
palette-tools = Alat
palette-go-to = Buka
palette-empty = Belum ada alat atau tindakan untuk itu. Coba “kompres”, “konversi” atau “gabungkan”.
palette-hint-move = untuk berpindah
palette-hint-open = untuk membuka
palette-hint-close = untuk menutup

action-queue = Antrean
action-queue-keywords = tugas kemajuan menunggu
action-settings = Pengaturan
action-settings-keywords = preferensi bahasa tema folder
action-report = Laporkan masalah
action-report-keywords = masalah bug isu umpan balik laporan

tool-merge-pdf-keywords = gabung satukan urutan
tool-split-pdf-keywords = ambil halaman rentang potong
tool-compress-pdf-keywords = kecil kurangi email ukuran perkecil
tool-pdf-images-keywords = png jpg ekspor halaman gambar
tool-images-pdf-keywords = pindai foto dokumen halaman buat
tool-convert-images-keywords = heic iphone jpg png webp avif foto konversi
tool-compress-images-keywords = kecil kurangi foto lebih ringan perkecil
tool-resize-images-keywords = lebar tinggi kecil piksel persen
tool-convert-video-keywords = mp4 mov mkv avi webm putar perangkat konversi
tool-compress-video-keywords = kecil whatsapp telegram signal messenger discord gmail outlook email surel ukuran kompres
tool-extract-audio-keywords = mp3 suara musik audio ekstrak
tool-convert-audio-keywords = mp3 wav flac aac ogg m4a musik lagu suara konversi audio
tool-download-video-keywords = tautan youtube tiktok instagram soundcloud simpan video audio suara musik mp3 podcast unduh media

dropped-title = Apa yang ingin Anda lakukan?
dropped-cancel = Batal
dropped-empty = Letakkan file di mana saja di jendela untuk melihat alat yang sesuai.
dropped-supported = Socle Tools membuka PDF, gambar, video dan audio.
dropped-files-ready = { $count ->
    [one] 1 file siap
   *[other] { $count } file siap
  }
dropped-kind-pdf = { $count ->
    [one] 1 PDF
   *[other] { $count } PDF
  }
dropped-kind-image = { $count ->
    [one] 1 gambar
   *[other] { $count } gambar
  }
dropped-kind-video = { $count ->
    [one] 1 video
   *[other] { $count } video
  }
dropped-kind-audio = { $count ->
    [one] 1 file audio
   *[other] { $count } file audio
  }
dropped-summary-formats = { $summary } ({ $formats })
dropped-for-kind = Untuk { $kind }
dropped-unsupported = File ini belum didukung: { $names }. Socle Tools membuka PDF, gambar, video dan audio.
dropped-unreadable = Socle Tools tidak dapat membuka { $names }. Letakkan file, bukan folder, dan pastikan setiap file masih bisa dibuka.
dropped-notice-added = { $count ->
    [one] 1 file ditambahkan ke { $tool }
   *[other] { $count } file ditambahkan ke { $tool }
  }
dropped-notice-none = Tidak ada file yang ditambahkan ke { $tool }
dropped-notice-skipped = { $count ->
    [one] 1 dilewati: { $names }
   *[other] { $count } dilewati: { $names }
  }
dropped-notice-dismiss = Tutup

## START-02

welcome-headline = File sehari-hari, diproses di komputer Anda.
welcome-intro = Kompres, konversi dan gabungkan PDF, gambar dan video. Gratis, open source, dan milik Anda.
welcome-promise-private = File Anda tidak pernah meninggalkan komputer ini
welcome-promise-originals = File asli tidak pernah diubah
welcome-promise-offline = Berfungsi offline, tanpa akun
welcome-get-started = Mulai
welcome-drop-hint = atau letakkan file di mana saja
welcome-animation-alt = Logo Socle: balok jatuh dan batu penjuru merah muda naik untuk menopangnya
language-trigger = Bahasa: { $language }
language-menu = Bahasa
settings-language-title = Bahasa
settings-language-description = Terdeteksi dari sistem Anda.
settings-theme-title = Tema
settings-theme-description = Mengikuti sistem Anda kecuali jika Anda memilih.
theme-system = Sistem
theme-light = Terang
theme-dark = Gelap
theme-menu = Tema
theme-trigger = Tema: { $theme }
about-version = Versi { $version }
about-download-support = Dukungan unduhan: versi { $version }
about-licence = Perangkat lunak bebas dan open source di bawah GPL-3.0. Dibuat oleh Socle.
about-third-party-licences = Lisensi pihak ketiga
about-source-code = Kode sumber
about-problem-title = Ada yang tidak berfungsi?
about-problem-description = Laporan Anda menjadi tiket di GitHub, agar bisa diperbaiki di versi berikutnya. Laporan akan terbuka di peramban Anda dengan versi aplikasi dan sistem Anda sudah terisi. Nama dan isi file tidak pernah disertakan, dan tidak ada yang dikirim sebelum Anda mengirimkannya.
about-report = Laporkan masalah
report-email-prompt = Tidak punya akun GitHub?
report-email-link = Kirim lewat email
report-email-subject = Socle Tools { $version }: sebuah masalah
report-email-body =
    Versi: { $version }
    Sistem: { $system }

    Yang terjadi:
report-email-body-error =
    Versi: { $version }
    Sistem: { $system }
    Kode error: { $error }

    Yang terjadi:

about-open-logs = Buka folder log
about-copy-diagnostic-info = Salin info diagnostik
about-copied = Disalin
about-copy-failed = Tidak dapat menyalin. Buka folder log sebagai gantinya.
about-diagnostic-info = Socle Tools { $version }
    Sistem: { $system }

    { $logs }

## JOB-09

storage-total = Socle Tools memakai { $size }
storage-reclaimable = { $size } bisa dibebaskan. File dan hasil Anda tidak dihitung dan tidak pernah disentuh.
storage-free-up = Bebaskan { $size }
storage-free-up-none = Tidak ada yang bisa dibebaskan
storage-freeing = Membebaskan…
storage-can-be-freed = Bisa dibebaskan
storage-essential = Penting
storage-kept = Disimpan
storage-loading = Mengukur apa yang disimpan aplikasi di komputer ini…
storage-load-error = Ruang yang dipakai tidak dapat diukur. File Anda tidak tersentuh.
storage-retry = Coba lagi
storage-clear = Kosongkan
storage-clear-category = Kosongkan { $name }
storage-clearing = Mengosongkan…
storage-cleared = { $size } dibebaskan. File dan hasil Anda tidak tersentuh.
storage-nothing-to-free = Tidak ada lagi yang bisa dibebaskan. File dan hasil Anda tidak tersentuh.
storage-components-name = Komponen yang diunduh
storage-components-description = Bagian tambahan yang ditambahkan beberapa alat nanti. Diunduh lagi hanya jika Anda membutuhkannya.
storage-temporary-name = File sementara
storage-temporary-description = Ditinggalkan oleh tugas yang dibatalkan. Juga dibersihkan setiap kali aplikasi dimulai.
storage-logs-name = Log teknis
storage-logs-description = Berguna jika Anda melaporkan masalah.
storage-job-history-name = Riwayat tugas
storage-job-history-description = Tugas dalam 30 hari terakhir.
storage-essential-name = Socle Tools, alatnya dan pengaturan Anda
storage-essential-description = Semua yang dibutuhkan aplikasi untuk bekerja. Hanya dihapus saat Anda mencopotnya.
storage-legend-essential = Penting
storage-legend-components = Komponen
storage-legend-temporary = File sementara
storage-legend-logs = Log
storage-legend-job-history = Riwayat tugas
storage-confirm-title = Bebaskan { $size }?
storage-confirm-body = File sementara, log, riwayat tugas dan komponen yang diunduh akan dihapus. File dan hasil Anda tidak pernah disentuh. Komponen hanya diunduh lagi jika sebuah alat membutuhkannya.
storage-confirm-cancel = Batal
storage-confirm-action = Bebaskan
error-storage-not-removable = Aplikasinya sendiri tidak bisa dihapus.
error-storage-failed = Beberapa file tidak bisa dihapus. Coba lagi, atau mulai ulang aplikasi.
dialog-close = Tutup

output-folder-title = Tempat hasil disimpan
output-folder-description = File asli tidak pernah diubah atau ditimpa.
output-folder-originals = Di samping file asli
output-folder-one = Satu folder
output-folder-change = Ubah
output-folder-choosing = Memilih…
output-folder-error = Pemilih folder tidak dapat dibuka. Coba lagi.

## JOB-01

unit-byte = B

queue-clear-finished = Bersihkan yang selesai
queue-remove = Hapus { $title } dari daftar
queue-remove-hint = Hapus dari daftar
queue-section-progress = Sedang berjalan
queue-section-finished = Selesai
queue-empty-title = Tidak ada yang berjalan
queue-empty-description = Tugas yang Anda mulai muncul di sini.
queue-tool-format = { $tool } ke { $format }
queue-and-more = { $count ->
    [one] dan 1 lagi
   *[other] dan { $count } lagi
  }
queue-files-skipped = { $skipped } dari { $total } dilewati
queue-kind-pdf = PDF
queue-kind-photo = Foto
queue-kind-video = Video
queue-kind-audio = Audio
queue-kind-file = File
queue-rest-files = { $count ->
    [one] 1 file lagi
   *[other] { $count } file lagi
  }
queue-cancel = Batal
queue-retry = Coba lagi
queue-retry-skipped = { $count ->
    [one] Coba lagi 1 file yang dilewati
   *[other] Coba lagi { $count } file yang dilewati
  }
queue-show-in-folder = Tampilkan di folder
queue-show-folders = Tampilkan folder
queue-folder-files = { $count ->
    [one] 1 file
   *[other] { $count } file
  }
queue-report = Laporkan masalah ini
queue-details = Rincian
queue-error-code = Kode: { $code }
queue-waiting = Menunggu untuk dimulai
queue-working = Bekerja
queue-state-queued = Menunggu
queue-state-done = Selesai
queue-state-failed = Gagal
queue-state-skipped = Dilewati
queue-state-cancelled = Dibatalkan
queue-time-left = { $count ->
    [one] sekitar 1 menit lagi
   *[other] sekitar { $count } menit lagi
  }
queue-progress = { $percent }%
queue-progress-label = Kemajuan { $tool }
queue-size-gain = −{ $percent }%
error-file-unreadable = Socle Tools tidak dapat membaca { $name }. Pastikan file itu masih bisa dibuka, lalu coba lagi.
error-path-not-local = { $name } menunjuk ke perangkat, bukan file dalam sebuah folder. Pilih file dari sebuah folder, lalu coba lagi.
error-file-not-regular = { $name } bukan file yang bisa diproses Socle Tools. Pilih file, bukan folder atau perangkat.
error-operation-duplicate = Aplikasi menemukan alat yang sama dua kali dan tidak dapat dimulai. Pasang ulang Socle Tools, lalu coba lagi.
error-output-create-failed = File hasil tidak dapat dibuat. Pastikan folder tujuan bisa ditulisi, lalu coba lagi.
error-output-name-invalid = Nama { $name } tidak dapat dipakai untuk hasil. Ganti nama file, lalu coba lagi.
error-folder-unavailable = Folder tujuan tidak dapat dijangkau. Pastikan folder itu ada dan tersedia, lalu coba lagi.
error-page-not-opened = Halaman tidak dapat dibuka di peramban Anda.
error-pdf-encrypted = { $name } dilindungi kata sandi. Hapus kata sandinya dulu, lalu coba lagi.
error-file-damaged = { $name } tampaknya rusak. Coba salinan file yang lain.
error-no-audio-track = { $name } tidak punya suara untuk diambil. Pilih video yang memiliki trek audio.
error-same-format = { $name } sudah dalam format ini.
error-file-missing = { $name } tidak ditemukan lagi. Pastikan file itu belum dipindahkan atau dihapus.
error-permission-denied = Socle Tools tidak diizinkan membaca { $name }. Periksa izin file.
error-disk-full = Ruang kosong di disk tidak cukup. Kosongkan sedikit ruang, lalu coba lagi.
error-unsupported-format = { $name } ada dalam format yang tidak bisa dibaca alat ini. Konversi dulu, atau pilih file lain.
error-network-error = Unduhan berhenti karena koneksi terputus. Periksa koneksi Anda, lalu coba lagi.
error-download-failed = Video tidak dapat diunduh. Periksa tautannya, lalu coba lagi.
error-tool-missing = Sebagian aplikasi hilang. Pasang ulang Socle Tools, lalu coba lagi.
error-job-failed = Tugas berhenti sebelum selesai. Coba lagi.
error-nothing-to-retry = File ini tidak perlu dicoba lagi. Mulai tugas baru jika perlu.
error-operation-panicked = Alat berhenti tak terduga saat mengerjakan file. File tidak diubah. Coba lagi, dan laporkan masalahnya jika terus terjadi.
error-cancelled = Pekerjaan dibatalkan sebelum selesai.
error-unknown = Terjadi kesalahan. Coba lagi, dan laporkan masalahnya jika terus terjadi.

## START-05

error-settings-language-unknown = Bahasa ini tidak tersedia di versi ini. Pilih bahasa lain.
error-settings-output-folder-invalid = Folder ini tidak dapat dipakai. Pilih folder di komputer ini.
error-settings-newer-version = File pengaturan ini ditulis oleh versi Socle Tools yang lebih baru. Perbarui aplikasi untuk mengubah pengaturan Anda.
error-settings-save-failed = Pengaturan Anda tidak dapat disimpan. Pastikan ada ruang kosong di disk, lalu coba lagi.

## FND-07

startup-failed-title = Socle Tools tidak dapat dimulai
startup-failed-message = Socle Tools tidak dapat membuka pengaturan atau datanya di komputer ini. Mulai ulang komputer Anda, lalu coba lagi. Jika terus terjadi, laporkan masalahnya dengan rincian ini: { $details }

## FND-03

error-options-invalid = Beberapa pengaturan untuk alat ini tidak valid. Ubah pengaturannya, lalu coba lagi.
error-file-kind-not-accepted = { $name } bukan jenis file yang bisa diproses alat ini. Pilih file lain.
error-unknown-tool = Alat ini tidak tersedia di versi aplikasi ini. Perbarui Socle Tools, lalu coba lagi.
error-too-many-paths = Terlalu banyak file dipilih sekaligus. Pilih lebih sedikit file, lalu coba lagi.
error-classify-failed = Socle Tools tidak dapat memeriksa file yang dipilih. Coba lagi.
error-clipboard-unreadable = Tidak ada yang bisa ditempel: papan klip tidak berisi teks. Salin tautan halaman video, lalu coba lagi.
error-test-wait-failed = File uji ini sengaja dibuat gagal, untuk memeriksa bagaimana antrean menampilkan kegagalan.
error-job-no-files = Tidak ada file yang dipilih. Tambahkan setidaknya satu file, lalu coba lagi.
error-job-unknown = Tugas ini tidak ada lagi di antrean.
error-job-not-finished = Tugas ini masih berjalan. Batalkan dulu, atau tunggu sampai selesai.
error-path-not-allowed = Socle Tools hanya bisa membuka file yang Anda tambahkan dan hasil yang dibuatnya. Tambahkan file itu lagi, lalu coba lagi.
error-output-missing = Hasil ini tidak dapat ditemukan lagi. Pastikan hasil itu belum dipindahkan atau dihapus.

## UPD-01 / UPD-07

update-available = Pembaruan tersedia
update-title = Socle Tools { $version } tersedia
update-size = { $size }
update-action = Perbarui
update-later = Nanti
update-downloading = Mengunduh pembaruan… { $progress }%
update-downloading-label = Mengunduh pembaruan
update-ready = Pembaruan sudah siap.
update-restart = Mulai ulang untuk memperbarui
update-retry = Coba lagi
update-manual = Buka halaman unduhan
update-check = Periksa pembaruan
update-checking = Memeriksa…
update-see = Lihat
update-latest = Anda sudah memakai versi terbaru.
update-found = Versi { $version } tersedia.
error-update-check-failed = Pembaruan tidak dapat diperiksa. Periksa koneksi Anda, lalu coba lagi.
error-update-download-failed = Pembaruan tidak dapat diunduh. Periksa koneksi Anda, lalu coba lagi.
error-update-signature-invalid = Pembaruan ini tidak lolos pemeriksaan keamanannya dan ditolak. Tidak ada yang dipasang.

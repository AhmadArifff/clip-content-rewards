export interface GuideTourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  targetSelector?: string;
  actionLabel?: string;
  actionRoute?: string;
}

export interface RouteTutorial {
  routePattern: string;
  menuTitle: string;
  shortLabel: string;
  category: 'mulai' | 'produksi' | 'kualitas' | 'utilitas';
  summary: string;
  openRoute: string | null;
  requiresContextNote?: string;
  quickFlow: string[];
  steps: GuideTourStep[];
  relatedTroubleIds: string[];
}

export interface WorkcaseStep {
  stepNumber: number;
  title: string;
  routeLabel: string;
  route: string | null;
  detail: string;
  guardNote?: string;
}

export interface WorkcasePlaybook {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  idealFor: string;
  estimatedCost: string;
  durationNote: string;
  startRoute: string;
  steps: WorkcaseStep[];
}

export interface TroubleshootAction {
  label: string;
  to: string;
}

export interface TroubleshootEntry {
  id: string;
  category: 'api_ai' | 'brief_media' | 'render_audio' | 'music_studio' | 'export_disk';
  severity: 'high' | 'medium' | 'low';
  title: string;
  symptom: string;
  errorCodes: string[];
  routes: string[];
  plainCause: string;
  steps: string[];
  primaryAction?: TroubleshootAction;
  secondaryAction?: TroubleshootAction;
}

export const WELCOME_TOUR_STEPS: GuideTourStep[] = [
  {
    id: 'welcome-1',
    title: '1. Studio 100% Lokal & Bebas Biaya Render',
    description:
      'Semua proses potong video, efek suara transisi, subtitle Safe-Zone, dan pengukuran audio berjalan langsung di komputer Anda memakai FFmpeg lokal tanpa biaya server bulanan.',
    tip: 'Anda bisa mengakses preview hasil render dari HP lewat jaringan Wi-Fi yang sama untuk memudahkan upload ke TikTok atau Reels.',
    targetSelector: '[data-tour="shell-nav"]'
  },
  {
    id: 'welcome-2',
    title: '2. Mulai dari Brankas API & Cek Kesehatan Mesin',
    description:
      'Pasang minimal 1 kunci API Google Gemini gratis (untuk membaca brief & menyusun edit) dan opsional Groq Whisper gratis (untuk transkrip suara cepat) di menu Brankas API.',
    tip: 'Pastikan panel System Doctor menampilkan FFmpeg dan SQLite berwarna hijau sebelum mulai render batch.',
    targetSelector: '[data-tour="nav-api-keys"]',
    actionLabel: 'Buka Brankas API',
    actionRoute: '/settings/api-keys'
  },
  {
    id: 'welcome-3',
    title: '3. Pilih Jalur Produksi Sesuai Jenis Brief',
    description:
      'Jika brief menyediakan video mentah (podcast, talking-head, konser live), buka menu Campaign. Jika brief hanya memberi lagu/sound tanpa video mentah (sound-only), langsung pakai Music Studio.',
    tip: 'Upload file brief PDF/DOCX terlebih dahulu agar sistem otomatis mengunci aturan durasi, larangan AI, atau kunci audio live.',
    targetSelector: '[data-tour="nav-campaigns"]',
    actionLabel: 'Buka Campaign',
    actionRoute: '/campaigns'
  },
  {
    id: 'welcome-4',
    title: '4. Evaluasi, Poles Cepat & Unduh Siap Tayang',
    description:
      'Di halaman Inspektor Klip, cek Skor Viral, Upload Playbook, Audio Mix QA Meter (LUFS/True Peak), lalu revisi cukup lewat prompt atau Visual Timeline sebelum ekspor ZIP & Kalender Excel.',
    tip: 'Setiap revisi disimpan sebagai versi baru (v1, v2, v3) sehingga Anda selalu bisa rollback kapan saja.'
  },
  {
    id: 'welcome-5',
    title: '5. Tombol Panduan (?) Selalu Siaga di Atas',
    description:
      'Kapan pun bingung di halaman tertentu atau menemui pesan error, klik tombol Panduan (?) di kanan atas untuk menjalankan tur khusus halaman itu atau membuka Laci Solusi.',
    tip: 'Anda bisa menutup tur ini kapan saja dan mengulangnya nanti melalui menu Panduan & Playbook.',
    targetSelector: '[data-tour="header-help-btn"]',
    actionLabel: 'Buka Pusat Panduan',
    actionRoute: '/guide'
  }
];

export const WORKCASE_PLAYBOOKS: WorkcasePlaybook[] = [
  {
    id: 'talking_head_batch',
    badge: 'Paling Sering Dipakai',
    title: 'Alur 1: Talking-Head / Podcast -> Banyak Variasi Klip',
    subtitle: 'Ubah 1 atau beberapa video mentah panjang menjadi 3-10 klip vertikal 9:16 siap upload TikTok, Reels & Shorts.',
    idealFor: 'Brief edukasi, ulasan produk, wawancara, podcast, atau narasumber berbicara.',
    estimatedCost: '$0 (Gemini Free + Groq Whisper Free + FFmpeg Lokal)',
    durationNote: '5-12 menit per batch (tergantung panjang video mentah)',
    startRoute: '/campaigns',
    steps: [
      {
        stepNumber: 1,
        title: 'Pastikan Kunci AI & FFmpeg Siap',
        routeLabel: 'Brankas API & Mesin',
        route: '/settings/api-keys',
        detail: 'Pastikan minimal 1 kunci Gemini (Brain) aktif dan FFmpeg berwarna hijau. Tambah Groq (STT) agar transkrip kata super cepat.'
      },
      {
        stepNumber: 2,
        title: 'Buat Campaign & Ekstrak Aturan Brief',
        routeLabel: 'Campaign -> Studio Campaign',
        route: '/campaigns',
        detail: 'Buat campaign baru, buka Studionya, lalu unggah file .pdf/.docx brief (atau tempel teksnya). Klik Ekstrak Aturan Brief lalu Konfirmasi Rulebook.',
        guardNote: 'Jika PDF berupa hasil scan gambar tanpa teks, salin teks brief secara manual ke kotak tempel.'
      },
      {
        stepNumber: 3,
        title: 'Unggah Video Mentah, Transkrip & Pindai Salah Ucap',
        routeLabel: 'Studio Campaign (Kolom Kanan)',
        route: null,
        detail: 'Unggah video mentah (.mp4/.mov), jalankan Transkripsi Kata, lalu opsional klik Pindai Salah Ucap & Retake untuk memotong gagap atau ulang kalimat secara terkontrol.'
      },
      {
        stepNumber: 4,
        title: 'Atur Target Matrix & Generate Multi-Variasi',
        routeLabel: 'Studio Campaign (Target Matrix)',
        route: null,
        detail: 'Pilih target platform, negara, bahasa, mode framing 9:16 (Auto Face-Track disarankan untuk pembicara), paket SFX transisi gratis, lalu klik Generate Batch.'
      },
      {
        stepNumber: 5,
        title: 'Inspeksi Skor Viral, Poles & Ekspor',
        routeLabel: 'Batch -> Inspektor Klip -> Kalender',
        route: '/calendar',
        detail: 'Buka variasi skor tertinggi di Inspektor Klip, cek Overlay Safe-Zone & Audio Mix QA Meter, poles lewat Prompt Re-Editor bila perlu, tandai Final, lalu unduh ZIP atau jadwalkan di Kalender.'
      }
    ]
  },
  {
    id: 'live_music_performance',
    badge: 'Payout Guard Aktif',
    title: 'Alur 2: Live Music Performance / Konser (Audio Asli 100%)',
    subtitle: 'Menjaga kualitas suara panggung asli tanpa merusak syarat pencairan payout dari brief musik live.',
    idealFor: 'Brief konser, akustik, penampilan live artis, atau kompetisi vokal.',
    estimatedCost: '$0 (Detektor Klimaks PCM Lokal + FFmpeg)',
    durationNote: '4-8 menit per batch',
    startRoute: '/campaigns',
    steps: [
      {
        stepNumber: 1,
        title: 'Ekstrak Brief Musik Live Terlebih Dahulu',
        routeLabel: 'Campaign -> Studio Campaign',
        route: '/campaigns',
        detail: 'Unggah brief agar sistem otomatis menyalakan badge Kunci Audio Live Asli 100%, aturan teks lowercase, dan tabel syarat minimum views/ER payout.',
        guardNote: 'Sistem otomatis memblokir Voiceover, SFX, speed change, dan BGM agar video tidak didiskualifikasi payout.'
      },
      {
        stepNumber: 2,
        title: 'Unggah Rekaman Konser & Biarkan Pindai Puncak Klimaks',
        routeLabel: 'Studio Campaign (Kolom Kanan)',
        route: null,
        detail: 'FFprobe lokal otomatis memindai 5 detik puncak energi vokal/musik agar AI Director membuka klip tepat pada bagian paling kuat.'
      },
      {
        stepNumber: 3,
        title: 'Generate & Cek Mode Aman Musik Live',
        routeLabel: 'Inspektor Klip',
        route: null,
        detail: 'Periksa Audio Mix QA Meter dan Originality Shield (Mode Aman Musik Live), serta pastikan overlay teks menggunakan gaya bersih tanpa kotak gelap berlebihan.'
      },
      {
        stepNumber: 4,
        title: 'Verifikasi Kelayakan Payout Setelah Tayang',
        routeLabel: 'Inspektor Klip -> Tab 5 Autopsi',
        route: null,
        detail: 'Setelah diunggah ke TikTok/Reels, unggah tangkapan layar analitik di Tab Autopsi untuk langsung mengecek apakah Views & Engagement Rate lolos syarat pencairan.'
      }
    ]
  },
  {
    id: 'sound_only_music_studio',
    badge: 'Visual Bebas / Seeding Lagu',
    title: 'Alur 3: Brief Sound-Only (Hanya Lagu, Tanpa Video Mentah)',
    subtitle: 'Ubah file lagu MP3/WAV atau tautan Official Sound menjadi video vertikal 9:16 yang sinkron ketukan beat.',
    idealFor: 'Campaign promosi rilisan lagu baru, seeding sound TikTok/Reels, atau lyric visualizer.',
    estimatedCost: '$0 (Opsi A1 Canvas / A2 B-Roll / B 2.5D Lokal)',
    durationNote: '5-10 menit per video musik',
    startRoute: '/music-studio',
    steps: [
      {
        stepNumber: 1,
        title: 'Pindai Kesiapan Laptop Anda (Device Advisor)',
        routeLabel: 'Music Studio (Panel Atas)',
        route: '/music-studio',
        detail: 'Cek panel Kelayakan Perangkat. Pada laptop standar RAM 8 GB tanpa GPU NVIDIA, pilih Opsi A1 (Canvas Artistik), Opsi A2 (B-Roll Lokal), atau Opsi B (Still-to-Film 2.5D) yang 100% gratis dan aman.',
        guardNote: 'Jika brief mengaktifkan larangan AI (forbidden_no_ai), jangan gunakan generator gambar AI; pakai foto/B-roll asli atau Opsi A1.'
      },
      {
        stepNumber: 2,
        title: 'Buat Proyek & Unggah Lagu (atau Mode Official Sound)',
        routeLabel: 'Music Studio (Panel Kiri)',
        route: '/music-studio',
        detail: 'Tautkan ke Campaign (opsional), unggah file lagu (.mp3/.wav) untuk mendeteksi BPM & puncak chorus otomatis, atau pilih Mode Official Sound Manual bila audio dipasang langsung di aplikasi TikTok.'
      },
      {
        stepNumber: 3,
        title: 'Susun Storyboard 9:16 & Linter Caption',
        routeLabel: 'Music Studio (Panel Kanan)',
        route: '/music-studio',
        detail: 'Generate storyboard berbasis lirik & ketukan beat, pilih titik mulai lagu dari chorus, lalu rapikan caption (maksimal 5 hashtag & aman di lipatan 125 karakter).'
      },
      {
        stepNumber: 4,
        title: 'Pasang Aset Visual (Opsional) & Render ke Campaign',
        routeLabel: 'Music Studio (Panel Render)',
        route: '/music-studio',
        detail: 'Unggah foto/video B-roll lokal (untuk Opsi A2/B) atau pakai kanvas prosedural (Opsi A1), aktifkan SFX bila cocok, lalu klik Render. Hasil otomatis masuk Inspektor Klip lengkap dengan Skor Viral & Playbook!'
      }
    ]
  },
  {
    id: 'free_zero_cost_setup',
    badge: 'Hemat $0 / Bulan',
    title: 'Alur 4: Setup 100% Gratis ($0) untuk Laptop Standar',
    subtitle: 'Kombinasi paling ringan dan gratis total tanpa kartu kredit untuk laptop RAM 8 GB non-NVIDIA.',
    idealFor: 'Kreator pemula, pengujian campaign baru, atau produksi harian hemat biaya.',
    estimatedCost: '$0 Sepenuhnya',
    durationNote: '3 menit setup satu kali',
    startRoute: '/settings/api-keys',
    steps: [
      {
        stepNumber: 1,
        title: 'Pasang 1 Kunci Google Gemini Free Tier (Brain)',
        routeLabel: 'Brankas API & Mesin',
        route: '/settings/api-keys',
        detail: 'Gunakan model gemini-2.5-flash atau gemini-2.5-flash-lite. Sistem otomatis melakukan pacer RPM & waterfall model agar minim kena limit 429.'
      },
      {
        stepNumber: 2,
        title: 'Tambahkan Groq Whisper Free (Opsional tapi Sangat Disarankan)',
        routeLabel: 'Brankas API & Mesin',
        route: '/settings/api-keys',
        detail: 'Pilih penyedia Groq dengan peran STT (model whisper-large-v3-turbo). Jika tidak dipasang, sistem tetap bisa fallback memakai Gemini Native Audio STT.'
      },
      {
        stepNumber: 3,
        title: 'Gunakan Mesin Lokal Bawaan untuk Efek, Suara & Render',
        routeLabel: 'Music Studio & Target Matrix',
        route: '/music-studio',
        detail: 'Efek suara transisi (6 preset DSP), Windows Offline TTS (narasi suara gratis), Auto Face-Track 9:16, Retake Cutter, dan Audio Mix QA Meter semuanya berjalan 100% lokal gratis tanpa kunci tambahan.'
      },
      {
        stepNumber: 4,
        title: 'Rutin Bersihkan Disk di Maintenance',
        routeLabel: 'Maintenance Disk',
        route: '/maintenance',
        detail: 'Setelah video tayang di TikTok/Reels, pakai fitur Arsip Ringan agar file MP4 besar dihapus sementara Skor Viral, Playbook, dan laporan Excel tetap utuh.'
      }
    ]
  },
  {
    id: 'affiliate_sprint_and_audit',
    badge: 'Affiliate Commerce ($0 CPU)',
    title: 'Alur 5: Affiliate Produk -> Sprint 7 Hari -> Tim Audit Virtual',
    subtitle: 'Alur lengkap dari simpan produk TikTok Shop/Shopee/Tokopedia, render video 3-Tier aman keranjang, hingga evaluasi 4 peran & Sprint 70/30.',
    idealFor: 'Kreator afiliasi marketplace yang ingin produksi harian konsisten di laptop RAM 8 GB.',
    estimatedCost: '$0 Lokal (Tier 1 & 2)',
    durationNote: '5-10 menit untuk paket 7 hari',
    startRoute: '/affiliate',
    steps: [
      {
        stepNumber: 1,
        title: 'Simpan Produk & Bersihkan Overclaim di Brankas Produk',
        routeLabel: 'Brankas Produk Affiliate',
        route: '/affiliate',
        detail: 'Masukkan info produk, harga normal/promo, komisi, dan foto/video produk. Sistem langsung mengaudit klaim BPOM/kompetitor ($0) dan menyusun 7 sudut hook harian.'
      },
      {
        stepNumber: 2,
        title: 'Lengkapi Profil Talent UGC Berizin Lokal',
        routeLabel: 'Brankas Talent UGC',
        route: '/affiliate/ugc',
        detail: 'Centang izin kepemilikan, lalu unggah klip reaksi singkat (Tier 1 Real UGC) atau foto wajah/tubuh (Tier 2 2.5D) secara 100% lokal.'
      },
      {
        stepNumber: 3,
        title: 'Susun Sprint 7 Hari & Render Aman Keranjang Belanja',
        routeLabel: 'Studio Video Affiliate 3-Tier',
        route: '/affiliate/studio',
        detail: 'Klik Susun Sprint 7 Hari, cek overlay Safe-Zone Keranjang Kuning/Oranye/Hijau, lalu render satu per satu (concurrency = 1) dengan BS.1770 Audio QA.'
      },
      {
        stepNumber: 4,
        title: 'Geser Jadwal di Kalender & Jalankan Rapat 4 Peran Tim Audit',
        routeLabel: 'Pusat Audit Tim Virtual',
        route: '/audit?workspace=affiliate',
        detail: 'Atur jadwal via Drag & Drop di Kalender Affiliate. Saat pin H+1/H+3/H+7 muncul, klik menuju /audit untuk vonis SCALE/ITERATE/KILL & 1-klik Sprint 7 Hari 70/30 berikutnya.'
      }
    ]
  }
];

export const ROUTE_TUTORIALS: RouteTutorial[] = [
  {
    routePattern: '/campaigns',
    menuTitle: 'Manajemen Campaign & Brief',
    shortLabel: 'Campaign',
    category: 'produksi',
    summary: 'Daftar seluruh sesi produksi Content Rewards Anda, lengkap dengan status konfirmasi brief dan pengingat kesehatan disk.',
    openRoute: '/campaigns',
    quickFlow: [
      'Klik Buat Campaign Baru dan pilih target platform (TikTok, Reels, YouTube).',
      'Klik Buka Studio pada kartu campaign untuk unggah brief & video mentah.',
      'Pantau banner kuning/merah di atas jika ada klip menganggur >= 30 hari.'
    ],
    steps: [
      {
        id: 'camp-1',
        title: 'Buat Sesi Campaign Baru',
        description: 'Gunakan tombol Buat Campaign Baru untuk membuka formulir judul, nama brand, catatan reward, dan target platform.',
        tip: 'Satu campaign sebaiknya mewakili satu dokumen brief agar memori AI dan laporan Excel tidak tercampur.',
        targetSelector: '[data-tour="campaigns-create-btn"]'
      },
      {
        id: 'camp-2',
        title: 'Daftar Campaign & Akses Studio',
        description: 'Setiap kartu menampilkan status Brief (Draft Setup vs Terkonfirmasi) dan jumlah media. Klik Buka Studio untuk mulai mengolah brief dan video.',
        tip: 'Jika campaign baru saja dibuat, Anda otomatis diarahkan ke halaman Studio Campaign.',
        targetSelector: '[data-tour="campaigns-list"]'
      },
      {
        id: 'camp-3',
        title: 'Periksa Pengingat Disk & Lanjut ke Studio',
        description: 'Jika kapasitas penyimpanan lokal menumpuk, banner pengingat akan muncul di bagian atas dengan tombol cepat menuju menu Maintenance.',
        actionLabel: 'Buka Panduan Lengkap',
        actionRoute: '/guide'
      }
    ],
    relatedTroubleIds: ['TS-API-KEY', 'TS-BRIEF-SCAN', 'TS-LOCAL-OFFLINE']
  },
  {
    routePattern: '/campaigns/:id/studio',
    menuTitle: 'Studio Campaign (Brief, Media, Retake & Generator)',
    shortLabel: 'Studio Campaign',
    category: 'produksi',
    summary: 'Ruang kerja utama untuk mengekstrak aturan brief, mengunggah video mentah, memindai salah ucap, hingga menjalankan render batch multi-variasi.',
    openRoute: null,
    requiresContextNote: 'Buka dari menu Campaign -> pilih salah satu campaign -> klik Buka Studio.',
    quickFlow: [
      'Kolom Kiri: Unggah file Brief (.pdf/.docx) -> Ekstrak -> Konfirmasi Rulebook.',
      'Kolom Kanan: Unggah Video Mentah -> Transkrip -> (Opsional) Pindai Salah Ucap.',
      'Bawah: Atur Target Audience Matrix & SFX -> klik Generate Multi-Variasi.'
    ],
    steps: [
      {
        id: 'studio-1',
        title: 'Tahap 1: Ekstrak & Konfirmasi Aturan Brief',
        description: 'Unggah file .pdf/.docx/.doc atau tempel teks brief langsung. Periksa durasi minimum, larangan, hashtag wajib, dan klik Simpan & Konfirmasi Aturan Brief.',
        tip: 'Jika brief terdeteksi Sound-Only (tanpa footage), akan muncul tombol cepat langsung ke Music Studio.',
        targetSelector: '[data-tour="studio-brief-section"]'
      },
      {
        id: 'studio-2',
        title: 'Tahap 2: Video Mentah, Transkrip & Pindai Retake',
        description: 'Unggah video mentah (mendukung hingga 2 GB per potongan 4 MB), cek kartu Diagnostik Audio, jalankan Transkripsi Kata, lalu pindai salah ucap/retake bila video berjenis talking-head.',
        tip: 'Untuk video konser/musik live, lewati Pindai Retake karena audio live dijaga utuh 100%.',
        targetSelector: '[data-tour="studio-media-section"]'
      },
      {
        id: 'studio-3',
        title: 'Tahap 3: Target Matrix, Brand Kit & Generate Batch',
        description: 'Pilih audiens, negara/bahasa, mode framing 9:16, Brand Kit, paket SFX gratis, dan jumlah variasi (1-10), lalu klik mulai generate antrean render lokal.',
        tip: 'Simpan pengaturan favorit Anda sebagai Target Profile agar tidak perlu mengatur ulang di campaign berikutnya.',
        targetSelector: '[data-tour="studio-target-generator"]'
      },
      {
        id: 'studio-4',
        title: 'Tahap 4: Pantau Riwayat Batch & Memori 70/30',
        description: 'Di bagian bawah terdapat daftar batch yang pernah dirender dan panel Memori Campaign (yang belajar dari hasil autopsi upload sebelumnya).',
        targetSelector: '[data-tour="studio-batch-history"]'
      }
    ],
    relatedTroubleIds: ['TS-BRIEF-SCAN', 'TS-MEDIA-RAW', 'TS-STT-FAIL', 'TS-API-KEY', 'TS-RATE-LIMIT']
  },
  {
    routePattern: '/campaigns/:id/batches/:batchId',
    menuTitle: 'Antrean Batch, Ranking Variasi & Export ZIP',
    shortLabel: 'Detail Batch',
    category: 'produksi',
    summary: 'Memantau progres render lokal secara live, menyaring variasi berdasarkan Skor Viral tertinggi, dan mengunduh paket ZIP massal.',
    openRoute: null,
    requiresContextNote: 'Buka dari Studio Campaign -> bagian Riwayat Batch Generate.',
    quickFlow: [
      'Pantau progres live antrean render (maksimal 1 render bersamaan agar laptop tidak hang).',
      'Urutkan kartu berdasarkan Skor Viral tertinggi lalu klik Inspeksi & Edit pada klip terbaik.',
      'Gunakan Panel Export ZIP untuk mengunduh banyak klip sekaligus lengkap dengan panduan jadwal.'
    ],
    steps: [
      {
        id: 'batch-1',
        title: 'Pantau Antrean Render Lokal Real-Time',
        description: 'Setiap variasi dirender satu per satu secara aman agar CPU laptop tetap responsif. Jika 1 variasi gagal, Anda cukup klik Coba Ulang pada klip itu saja.',
        tip: 'Jangan menutup server lokal saat status batch masih berjalan.'
      },
      {
        id: 'batch-2',
        title: 'Bandingkan Skor Viral & Buka Inspektor Klip',
        description: 'Saring kartu berdasarkan Skor >= 80 atau status Final, lalu klik Inspeksi & Edit untuk memutar video, mengecek Playbook, dan memoles detailnya.'
      },
      {
        id: 'batch-3',
        title: 'Unduh Massal (Streaming ZIP) & Ekspor Excel',
        description: 'Gunakan tombol Export ZIP (semua, skor tinggi, final, atau pilihan centang) untuk mendapatkan folder rapi berisi MP4, cover, SRT, dan file ringkasan jadwal upload.'
      }
    ],
    relatedTroubleIds: ['TS-RENDER-LOCK', 'TS-EXPORT-EMPTY', 'TS-MEDIA-RAW']
  },
  {
    routePattern: '/clips/:clipId',
    menuTitle: 'Inspektor Klip, Prompt Re-Editor, Timeline & Autopsi',
    shortLabel: 'Inspektor Klip',
    category: 'kualitas',
    summary: 'Pusat kontrol kualitas per video: preview Safe-Zone 2026, Audio Mix QA Meter, Upload Playbook, Prompt Re-Editor, Visual Timeline 4-Track, Dewan Kritikus, dan Autopsi Performa.',
    openRoute: null,
    requiresContextNote: 'Buka dari Detail Batch atau Music Studio (setelah render selesai) -> klik Inspeksi Klip.',
    quickFlow: [
      'Kiri: Putar video dengan Overlay Safe-Zone TikTok/Shorts & cek Kartu Audio Mix QA (LUFS/Peak).',
      'Kanan Tab 1-2: Baca Skor Viral, Dewan Kritikus AI, & salin Upload Playbook siap tempel.',
      'Kanan Tab 3-4: Revisi lewat Prompt Cepat / Visual Timeline (membuat v2 non-destruktif).',
      'Kanan Tab 5: Setelah tayang, masukkan performa untuk cek kelayakan Payout.'
    ],
    steps: [
      {
        id: 'clip-1',
        title: 'Preview Video, Safe-Zone & Pin Catatan Frame',
        description: 'Nyalakan Overlay Safe-Zone TikTok atau YT Shorts untuk memastikan hook dan subtitle tidak tertutup tombol Like/Caption di layar HP. Gunakan tombol -1f/+1f untuk menandai revisi tepat di frame tertentu.',
        tip: 'Pastikan Kartu Audio Mix QA di bawah player berstatus Optimal atau Mute Terverifikasi.',
        targetSelector: '[data-tour="clip-player-stage"]'
      },
      {
        id: 'clip-2',
        title: 'Skor Viral, Dewan Kritikus & Upload Playbook',
        description: 'Periksa rincian 6 dimensi skor, kritik bertimestamp (klik 1 kali untuk langsung mengisi kotak revisi), dan salin Upload Playbook (judul A/B, caption, hashtag, dan aturan backsound).',
        targetSelector: '[data-tour="clip-inspector-tabs"]'
      },
      {
        id: 'clip-3',
        title: 'Revisi Non-Destruktif (Prompt Re-Editor & Timeline)',
        description: 'Gunakan Tab Edit Prompt (tersedia tombol cepat seperti Mute 0%, Potong 2 Detik Awal, Tambah SFX Whoosh) atau Tab Timeline Visual untuk memangkas/geser segmen secara manual.',
        tip: 'Klik Cek Rencana Patch (Dry-Run) sebelum render ulang agar perubahan dijamin tepat sasaran.'
      },
      {
        id: 'clip-4',
        title: 'Pilih Cover HD, Tandai Final & Autopsi Pasca-Tayang',
        description: 'Pilih frame sampul terbaik (bisa unduh HD 9:16 atau Thumbnail YouTube 16:9), klik Tandai Final, unduh paket satuan, lalu catat hasil upload di Tab Autopsi untuk cek Payout Gate.'
      }
    ],
    relatedTroubleIds: ['TS-PATCH-NOOP', 'TS-ARCHIVED-MP4', 'TS-LIVE-AUDIO', 'TS-RENDER-LOCK']
  },
  {
    routePattern: '/music-studio',
    menuTitle: 'Semantic Music Video Studio (Sound-Only)',
    shortLabel: 'Music Studio',
    category: 'produksi',
    summary: 'Studio khusus brief lagu/sound tanpa video mentah: cek kelayakan laptop, deteksi beat/chorus, buat storyboard 9:16, hingga render lokal gratis ($0) atau jembatan AI opsional.',
    openRoute: '/music-studio',
    quickFlow: [
      'Panel Atas: Cek rekomendasi mesin (Opsi A1/A2/B gratis direkomendasikan untuk laptop standar).',
      'Panel Kiri: Buat proyek -> unggah lagu (.mp3/.wav) atau pakai mode Official Sound Manual.',
      'Panel Kanan: Generate Storyboard 9:16 -> unggah foto/B-roll (opsional) -> Render ke Campaign.'
    ],
    steps: [
      {
        id: 'music-1',
        title: 'Panel 1: Cek Kelayakan Perangkat Anda',
        description: 'Panel ini membaca spesifikasi nyata CPU, RAM, GPU, dan Disk Anda agar tidak salah memilih mode berat. Pada laptop RAM 8 GB non-NVIDIA, pilih Opsi A1, A2, atau B (2.5D) yang 100% gratis.',
        tip: 'Klik tombol Rekomendasi AI jika ingin analisis kecocokan mendalam terhadap brief Anda.',
        targetSelector: '[data-tour="music-feasibility"]'
      },
      {
        id: 'music-2',
        title: 'Panel 2: Buat Proyek & Sumber Audio / Beat Grid',
        description: 'Buat proyek musik (bisa ditautkan ke Campaign agar Payout Guard aktif), lalu unggah file lagu untuk memindai BPM & puncak chorus otomatis, atau pakai Mode Official Sound Manual.',
        targetSelector: '[data-tour="music-project-card"]'
      },
      {
        id: 'music-3',
        title: 'Panel 3: Storyboard 9:16, Aset Visual & Render',
        description: 'Susun storyboard sinematik berbasis lirik & beat, unggah aset visual (atau gunakan kanvas artistik Opsi A1 / Voiceover Windows Gratis), lalu klik Render. Hasil langsung terhubung ke Inspektor Klip.',
        targetSelector: '[data-tour="music-audio-card"]'
      }
    ],
    relatedTroubleIds: ['TS-PAYOUT-NO-AI', 'TS-GPU-COMFY', 'TS-COST-GATE', 'TS-MUSIC-ASSETS', 'TS-TTS-FAIL', 'TS-LIVE-AUDIO']
  },
  {
    routePattern: '/pacing',
    menuTitle: 'Reference Video Pacing Cloner (Style-Only)',
    shortLabel: 'Kloning Ritme',
    category: 'produksi',
    summary: 'Ekstrak pola ritme potong (durasi shot, cut per menit, tempo BPM) dari 1 video viral referensi tanpa menyalin cuplikan videonya.',
    openRoute: '/pacing',
    quickFlow: [
      'Unggah 1 video referensi viral (.mp4) dan beri nama profil ritme.',
      'FFmpeg lokal membaca pola cut & BPM lalu otomatis menghapus video referensinya.',
      'Pilih profil ritme tersebut saat generate batch di Studio Campaign.'
    ],
    steps: [
      {
        id: 'pacing-1',
        title: 'Unggah Video Referensi Viral',
        description: 'Pilih video pendek yang gaya tempo potongnya ingin Anda tiru. Sistem hanya menyimpan angka durasi antar-cut dan tempo BPM, bukan gambar/suara aslinya.'
      },
      {
        id: 'pacing-2',
        title: 'Terapkan Profil Ritme di Studio Campaign',
        description: 'Setelah profil tersimpan, buka Studio Campaign -> bagian Target Matrix -> pilih Profil Pacing yang baru dibuat sebelum Generate Batch.',
        actionLabel: 'Buka Campaign',
        actionRoute: '/campaigns'
      }
    ],
    relatedTroubleIds: ['TS-MEDIA-RAW']
  },
  {
    routePattern: '/calendar',
    menuTitle: 'Kalender Publikasi & Laporan Excel 3-Sheet',
    shortLabel: 'Kalender & Excel',
    category: 'kualitas',
    summary: 'Atur jadwal tayang lintas campaign agar tidak bentrok, lacak status Sudah Tayang, dan unduh laporan spreadsheet Excel (.xlsx) 3-sheet siap presentasi.',
    openRoute: '/calendar',
    quickFlow: [
      'Klik Auto-Jadwalkan Cerdas untuk menyebar klip terbaik ke jam tayang optimal.',
      'Ubah status klip menjadi Sudah Tayang setelah diupload agar aman diarsipkan ringan.',
      'Klik Unduh Laporan Excel (.xlsx) untuk rekap 3-sheet otomatis.'
    ],
    steps: [
      {
        id: 'cal-1',
        title: 'Auto-Jadwalkan Cerdas Anti-Bentrok',
        description: 'Sistem menyusun jadwal berdasarkan rekomendasi jam optimal dari Upload Playbook dan negara target sehingga akun Anda tidak menumpuk upload di jam yang sama.'
      },
      {
        id: 'cal-2',
        title: 'Tandai Tayang & Ekspor Laporan Excel (.xlsx)',
        description: 'Perbarui status publikasi per klip, lalu klik Unduh Laporan Excel untuk memperoleh file 3-sheet (Ringkasan Campaign, Kalender Upload, dan Perbandingan Variasi).'
      }
    ],
    relatedTroubleIds: ['TS-EXPORT-EMPTY']
  },
  {
    routePattern: '/brand-kits',
    menuTitle: 'Pustaka Brand Asset Kit Reusable',
    shortLabel: 'Brand Kit',
    category: 'kualitas',
    summary: 'Simpan logo PNG watermark, warna Hook & Subtitle, pilihan font, serta teks CTA sekali saja agar semua video dalam satu brand tampil seragam.',
    openRoute: '/brand-kits',
    quickFlow: [
      'Buat Brand Kit baru, unggah logo PNG transparan, dan pilih warna kontras di pratinjau 9:16.',
      'Simpan kit dan pilih di menu Studio Campaign saat generate variasi.'
    ],
    steps: [
      {
        id: 'kit-1',
        title: 'Susun Identitas Visual & Pratinjau 9:16',
        description: 'Atur warna Hook Banner, warna teks subtitle, posisi watermark aman Safe-Zone, dan kalimat CTA penutup sambil melihat hasil pratinjau langsung.'
      },
      {
        id: 'kit-2',
        title: 'Pasang 1-Klik di Target Generator',
        description: 'Semua Brand Kit aktif langsung muncul sebagai pilihan dropdown di Studio Campaign agar Anda tidak perlu mengulang setting warna tiap kali produksi.'
      }
    ],
    relatedTroubleIds: ['TS-MEDIA-RAW']
  },
  {
    routePattern: '/capabilities',
    menuTitle: 'Radar Kapabilitas Fitur & Backlog Upgrade',
    shortLabel: 'Radar Fitur',
    category: 'utilitas',
    summary: 'Mendeteksi otomatis syarat brief yang belum didukung sistem, mencatat seberapa sering diminta lintas campaign, dan mengekspor blueprint upgrade.',
    openRoute: '/capabilities',
    quickFlow: [
      'Setiap kali Anda mengekstrak brief baru, celah fitur otomatis tercatat di sini.',
      'Gunakan filter dan kolom pencarian untuk memprioritaskan kebutuhan fitur berikutnya.'
    ],
    steps: [
      {
        id: 'cap-1',
        title: 'Pantau Kesiapan Sistem terhadap Brief Baru',
        description: 'Halaman ini membandingkan dokumen modul aktual sistem melawan persyaratan brief yang Anda unggah agar Anda tahu mana yang sudah didukung penuh.'
      },
      {
        id: 'cap-2',
        title: 'Kelola Backlog & Salin Blueprint Milestone',
        description: 'Ubah status temuan fitur (Baru, Direncanakan, Sudah Dirilis) atau salin ringkasan blueprint Markdown untuk pengembangan versi berikutnya.'
      }
    ],
    relatedTroubleIds: ['TS-BRIEF-SCAN']
  },
  {
    routePattern: '/maintenance',
    menuTitle: 'Maintenance Disk, Retensi 30 Hari & Arsip Ringan',
    shortLabel: 'Maintenance',
    category: 'utilitas',
    summary: 'Jaga SSD laptop tetap lega: pantau klip menganggur >= 30 hari, arsipkan MP4 sudah tayang tanpa menghapus data Playbook/Excel, dan bersihkan versi revisi lama.',
    openRoute: '/maintenance',
    quickFlow: [
      'Cek tab Klip Menganggur untuk melihat video yang belum dijadwalkan/diunduh.',
      'Gunakan Arsip Ringan pada video sudah tayang agar MP4 terhapus namun Skor & Excel tetap aman.',
      'Kunci video penting memakai Pin agar tidak terhapus saat bersih-bersih.'
    ],
    steps: [
      {
        id: 'maint-1',
        title: 'Kenali Perbedaan Arsip Ringan vs Hapus Permanen',
        description: 'Arsip Ringan hanya menghapus file video MP4 besar di hard disk sambil tetap menyimpan catatan Skor Viral, Upload Playbook, Kalender, dan Laporan Excel Anda.'
      },
      {
        id: 'maint-2',
        title: 'Lindungi Klip Penting dengan Pin / Snooze',
        description: 'Gunakan tombol Pin pada klip andalan agar bebas dari peringatan retensi, dan bersihkan file temp atau versi revisi lama saat tidak ada proses render aktif.'
      }
    ],
    relatedTroubleIds: ['TS-RENDER-LOCK', 'TS-ARCHIVED-MP4']
  },
  {
    routePattern: '/settings/api-keys',
    menuTitle: 'Brankas API Key BYOK & System Doctor',
    shortLabel: 'Brankas API',
    category: 'mulai',
    summary: 'Tempat menyimpan kunci API AI secara terenkripsi AES-256-GCM lokal, menguji koneksi penyedia AI, dan memeriksa kesiapan mesin FFmpeg lokal.',
    openRoute: '/settings/api-keys',
    quickFlow: [
      'Periksa Panel System Doctor di atas: pastikan FFmpeg, FFprobe, dan SQLite hijau.',
      'Tambahkan minimal 1 kunci Google Gemini (peran Brain) lalu klik Uji Koneksi.',
      'Opsional tambahkan Groq (peran STT) untuk transkrip suara super cepat dan gratis.'
    ],
    steps: [
      {
        id: 'keys-1',
        title: 'Periksa Kesehatan Mesin Lokal (System Doctor)',
        description: 'Pastikan FFmpeg 8.1.2, FFprobe, font subtitle lokal, mesin SFX, dan kapasitas disk berstatus siap sebelum memproduksi video.',
        targetSelector: '[data-tour="apikeys-doctor"]'
      },
      {
        id: 'keys-2',
        title: 'Tambahkan Kunci AI (BYOK Terenkripsi)',
        description: 'Pilih penyedia (disarankan Google Gemini untuk Otak Analisis dan Groq untuk Transkrip), tempel kunci API Anda, lalu simpan. Kunci dienkripsi AES-256-GCM dan tidak pernah ditampilkan utuh kembali.',
        tip: 'Untuk layanan lokal seperti ComfyUI atau Audio8 TTS, tempel URL lokalnya (misal http://127.0.0.1:8188).',
        targetSelector: '[data-tour="apikeys-form"]'
      },
      {
        id: 'keys-3',
        title: 'Uji Koneksi & Ubah Model Kapan Saja',
        description: 'Klik Uji Koneksi pada kartu kunci tersimpan untuk memverifikasi kuota aktif. Anda juga bisa klik Ubah Model secara inline bila ingin mengganti versi model Gemini/OpenAI.',
        targetSelector: '[data-tour="apikeys-list"]'
      }
    ],
    relatedTroubleIds: ['TS-API-KEY', 'TS-RATE-LIMIT', 'TS-TTS-FAIL', 'TS-GPU-COMFY']
  },
  {
    routePattern: '/settings/presets',
    menuTitle: 'Master Preset Dinamis & Quick-Action Re-Editor',
    shortLabel: 'Master Preset',
    category: 'utilitas',
    summary: 'Kelola daftar negara, rentang usia, gaya editing, hook 3 detik, dan tombol cepat Prompt Re-Editor secara dinamis tanpa ubah kode.',
    openRoute: '/settings/presets',
    quickFlow: [
      'Filter preset berdasarkan kategori (negara, gaya editing, prompt cepat, dll.).',
      'Tambah preset kustom milik Anda sendiri agar langsung muncul di Target Matrix & Re-Editor.'
    ],
    steps: [
      {
        id: 'preset-1',
        title: 'Saring & Kelola Preset Studio',
        description: 'Gunakan tab kategori untuk melihat daftar preset bawaan studio (termasuk tombol cepat Mute 0%, Ducking, dan SFX Transisi). Nonaktifkan preset yang jarang dipakai agar pilihan tetap rapi.'
      },
      {
        id: 'preset-2',
        title: 'Tambah Tombol Cepat Kustom Sendiri',
        description: 'Sering mengetik instruksi revisi yang sama di Prompt Re-Editor? Buat sebagai preset kategori prompt_preset agar cukup 1 klik di Inspektor Klip.'
      }
    ],
    relatedTroubleIds: ['TS-PATCH-NOOP']
  },
  {
    routePattern: '/guide',
    menuTitle: 'Panduan Studio, Alur Workcase & Pusat Solusi',
    shortLabel: 'Panduan',
    category: 'mulai',
    summary: 'Pusat pembelajaran interaktif: checklist kesiapan live akun Anda, 4 alur workcase end-to-end, direktori tur 12 menu, dan pencari solusi error cepat.',
    openRoute: '/guide',
    quickFlow: [
      'Tab 1: Cek progres kesiapan akun Anda secara otomatis.',
      'Tab 2: Ikuti alur workcase sesuai jenis brief Anda hari ini.',
      'Tab 3: Luncurkan tur interaktif langsung pada menu mana pun.',
      'Tab 4: Cari solusi instan berdasarkan gejala atau kode kendala.'
    ],
    steps: [
      {
        id: 'guide-1',
        title: 'Mulai dari Checklist Kesiapan Live',
        description: 'Tab Mulai Cepat membaca kondisi nyata studio Anda (FFmpeg, kunci AI, campaign) dan menampilkan tombol langsung ke langkah berikutnya.',
        targetSelector: '[data-tour="guide-tabs"]'
      },
      {
        id: 'guide-2',
        title: 'Ulangi Tur Kapan Saja',
        description: 'Gunakan tombol Ulangi Tur Pengenalan di kanan atas atau tombol Mulai Tur di Menu Ini pada Tab Direktori Menu kapan pun ingin dipandu ulang.',
        targetSelector: '[data-tour="guide-replay-btn"]'
      }
    ],
    relatedTroubleIds: ['TS-API-KEY', 'TS-LOCAL-OFFLINE']
  },
  {
    routePattern: '/affiliate',
    menuTitle: 'Affiliate Commerce Studio (Hub Workspace)',
    shortLabel: 'Affiliate Hub',
    category: 'mulai',
    summary: 'Ruang kerja terpisah khusus produksi video afiliasi TikTok Shop, Shopee Video, dan Tokopedia dengan jembatan 1-klik ke Clipper Rewards.',
    openRoute: '/affiliate',
    quickFlow: [
      'Gunakan Workspace Switcher di header untuk berpindah antara Clipper Rewards dan Affiliate Studio dalam 1 klik',
      'Pastikan Brankas API BYOK dan FFmpeg lokal sudah hijau agar siap saat modul M26B-M26E aktif',
      'Gunakan Kalender Publikasi bersama dan Panduan Studio dari sidebar Affiliate tanpa tercampur antrean clipper'
    ],
    steps: [
      {
        id: 'aff-1',
        title: 'Jembatan Pindah Workspace 1-Klik',
        description: 'Gunakan pemilih Clipper / Affiliate di bilah atas kapan pun Anda ingin berpindah konteks sistem tanpa logout ulang.',
        targetSelector: '[data-tour="workspace-switcher"]'
      },
      {
        id: 'aff-2',
        title: 'Perangkat Bersama Siap Pakai',
        description: 'Brankas API BYOK, Kalender Publikasi, Maintenance Disk, dan Panduan otomatis dipakai bersama oleh kedua workspace.',
        targetSelector: '[data-tour="nav-api-keys"]'
      }
    ],
    relatedTroubleIds: ['TS-API-KEY', 'TS-LOCAL-OFFLINE']
  },
  {
    routePattern: '/affiliate/ugc',
    menuTitle: 'Brankas Talent UGC (Wajah, Tubuh, Klip & Suara User)',
    shortLabel: 'Talent UGC',
    category: 'produksi',
    summary: 'Simpan profil wajah, tubuh, klip talking-head/reaksi, dan suara Anda secara 100% lokal dengan konfirmasi izin kepemilikan untuk generator video afiliasi 3-Tier.',
    openRoute: '/affiliate/ugc',
    quickFlow: [
      'Buat profil Talent UGC dengan mencentang konfirmasi kepemilikan atau izin resmi wajah/tubuh',
      'Unggah foto wajah, foto tubuh, dan minimal 1 klip video reaksi (.mp4/.mov) agar Tier 1 ($0 CPU Real UGC) langsung siap',
      'Pilih preset framing pose, pencahayaan, dan suara yang sesuai dengan gaya konten Anda'
    ],
    steps: [
      {
        id: 'ugc-1',
        title: 'Privasi 100% Lokal + Konfirmasi Izin',
        description: 'Seluruh foto wajah, tubuh, dan klip Anda tersimpan lokal di folder storage/affiliate/ugc/ dan tidak dikirim ke luar tanpa persetujuan.',
        targetSelector: '[data-tour="ugc-create-btn"]'
      },
      {
        id: 'ugc-2',
        title: 'Cek Indikator Kesiapan Tier 1 / Tier 2',
        description: 'Unggah minimal 1 klip video pendek Anda untuk mengaktifkan Tier 1 ($0 CPU Real UGC) atau foto wajah/tubuh untuk Tier 2 (2.5D).',
        targetSelector: '[data-tour="workspace-switcher"]'
      }
    ],
    relatedTroubleIds: ['TS-MEDIA-RAW', 'TS-LOCAL-OFFLINE']
  },
  {
    routePattern: '/affiliate/studio',
    menuTitle: 'Studio Generator Video Afiliasi 3-Tier & Sprint 7 Hari',
    shortLabel: 'Affiliate Studio',
    category: 'produksi',
    summary: 'Rakit dan render video vertikal 9:16 untuk TikTok Shop, Shopee Video, & Tokopedia pada Tier 1 ($0 Real UGC) atau Tier 2 ($0 2.5D) lengkap Safe-Zone Keranjang dan auto-isi Kalender Sprint 7 Hari.',
    openRoute: '/affiliate/studio',
    quickFlow: [
      'Pilih produk affiliate, profil Talent UGC (opsional), target marketplace, dan Tier 1 atau Tier 2 ($0 CPU)',
      'Klik Susun Sprint 7 Hari agar 7 variasi video langsung dibuat dan masuk ke Google Calendar Affiliate',
      'Tinjau Safe-Zone Keranjang (TikTok Shop / Shopee / Tokopedia) & hasil BS.1770 Audio QA setelah render selesai'
    ],
    steps: [
      {
        id: 'affst-1',
        title: 'Pilih Tier 1 atau Tier 2 ($0 Lokal)',
        description: 'Tier 1 memadukan klip video reaksi Anda dengan produk (Split-Screen/PiP); Tier 2 memakai foto 2.5D hemat RAM 8 GB; Tier 3 dilindungi Hardware & Cost Gate.',
        targetSelector: '[data-tour="workspace-switcher"]'
      },
      {
        id: 'affst-2',
        title: 'Sinkron Otomatis ke Kalender Sprint 7 Hari',
        description: 'Semua jadwal video affiliate langsung muncul di /calendar?workspace=affiliate dan bisa digeser Drag & Drop.',
        targetSelector: '[data-tour="shell-nav"]'
      }
    ],
    relatedTroubleIds: ['TS-RENDER-LOCK', 'TS-MEDIA-RAW', 'TS-LOCAL-OFFLINE']
  },
  {
    routePattern: '/audit',
    menuTitle: 'Pusat Audit & Evaluasi Tim Virtual (4 Peran)',
    shortLabel: 'Tim Audit',
    category: 'kualitas',
    summary: 'Evaluasi performa video Clipper & Affiliate pada Pre-Flight, H+1, H+3, H+7, H+14, dan H+30 bersama 4 peran independen untuk keputusan SCALE / ITERATE / KILL dan Auto-Feed Sprint 7 Hari.',
    openRoute: '/audit',
    quickFlow: [
      'Pilih workspace (Clipper Rewards atau Affiliate Commerce) lalu pilih konten yang ingin dievaluasi',
      'Isi metrik checkpoint aktual (Views, Retensi/ER atau Klik Keranjang/Order/GMV) lalu klik Jalankan Rapat 4 Peran ($0 Lokal)',
      'Tinjau skor 4 divisi & vonis SCALE/ITERATE/KILL; untuk Affiliate gunakan 1-klik Susun Sprint 7 Hari Berikutnya (70/30)'
    ],
    steps: [
      {
        id: 'audit-1',
        title: 'Rapat 4 Peran Independen ($0 Default + Opt-In AI)',
        description: 'Creative Strategist, Editor/Compliance QA, Algorithm Analyst, dan Revenue Manager menilai konten dari data fisik & metrik nyata tanpa memboroskan kuota token.',
        targetSelector: '[data-tour="workspace-switcher"]'
      },
      {
        id: 'audit-2',
        title: 'Terhubung Langsung ke Pin Kalender & Sprint 70/30',
        description: 'Setiap pin Audit H+1/H+3/H+7 pada Kalender langsung mengarah ke konten ini; konten Affiliate yang menang dapat langsung dijadikan 7 jadwal baru.',
        targetSelector: '[data-tour="shell-nav"]'
      }
    ],
    relatedTroubleIds: ['TS-AFFILIATE-COMPLIANCE', 'TS-AFFILIATE-TIER3', 'TS-LOCAL-OFFLINE']
  }
];

export const TROUBLESHOOT_CATALOG: TroubleshootEntry[] = [
  {
    id: 'TS-API-KEY',
    category: 'api_ai',
    severity: 'high',
    title: 'Kunci API AI atau STT Belum Terpasang / Tidak Aktif',
    symptom: 'Gagal ekstrak brief AI, gagal transkrip otomatis, atau muncul kode BYOK_KEY_REQUIRED / STT_KEY_MISSING.',
    errorCodes: ['BYOK_KEY_REQUIRED', 'STT_KEY_MISSING', 'API_KEY_NOT_FOUND'],
    routes: ['/settings/api-keys', '/campaigns/:id/studio', '/music-studio', '/clips/:clipId'],
    plainCause: 'Studio belum memiliki kunci API aktif untuk peran yang diminta (Otak Analisis LLM atau Transkrip Suara STT), atau kunci lama sedang dalam posisi nonaktif.',
    steps: [
      'Buka menu Brankas API & Mesin.',
      'Tambahkan kunci Google Gemini gratis (peran Brain) dan opsional Groq Whisper gratis (peran STT).',
      'Pastikan saklar status kunci berwarna Aktif lalu klik tombol Uji Koneksi sampai muncul pesan sukses.'
    ],
    primaryAction: { label: 'Buka Brankas API Keys', to: '/settings/api-keys' }
  },
  {
    id: 'TS-AFFILIATE-COMPLIANCE',
    category: 'brief_media',
    severity: 'high',
    title: 'Render atau Sprint Affiliate Ditahan Compliance Guard (Overclaim / Kompetitor)',
    symptom: 'Muncul kode AFFILIATE_COMPLIANCE_BLOCKED atau AUDIT_SPAWN_COMPLIANCE_BLOCKED saat merender atau menggandakan Sprint 7 Hari.',
    errorCodes: ['AFFILIATE_COMPLIANCE_BLOCKED', 'AUDIT_SPAWN_COMPLIANCE_BLOCKED'],
    routes: ['/affiliate', '/affiliate/studio', '/audit'],
    plainCause: 'Naskah Hook, poin USP, atau CTA mengandung klaim medis/BPOM berisiko tinggi (seperti "putih permanen" atau "sembuh total") atau menyebut nama marketplace kompetitor.',
    steps: [
      'Buka Studio Affiliate lalu periksa kotak peringatan merah di sebelah kanan pemutar video.',
      'Ganti frasa terlarang sesuai saran kalimat aman yang ditampilkan sistem, lalu klik Simpan Naskah.',
      'Ulangi Render Video atau Susun Sprint 7 Hari setelah badge kepatuhan berubah menjadi Aman.'
    ],
    primaryAction: { label: 'Buka Studio Affiliate', to: '/affiliate/studio' },
    secondaryAction: { label: 'Buka Brankas Produk', to: '/affiliate' }
  },
  {
    id: 'TS-AFFILIATE-TIER3',
    category: 'music_studio',
    severity: 'high',
    title: 'Tier 3 AI Talking-Avatar Diblokir Hardware & Cost Gate',
    symptom: 'Muncul kode AFFILIATE_TIER3_HARDWARE_OR_COST_GATE saat merender proyek Tier 3 di laptop lokal.',
    errorCodes: ['AFFILIATE_TIER3_HARDWARE_OR_COST_GATE'],
    routes: ['/affiliate/studio'],
    plainCause: 'Mode Tier 3 (AI Talking-Avatar) membutuhkan GPU NVIDIA CUDA minimal 8 GB VRAM. Pengaman ini mencegah laptop RAM 8 GB non-CUDA hang atau memicu biaya cloud tak terduga.',
    steps: [
      'Ubah pilihan mesin pada proyek menjadi Tier 1 (Real UGC $0 CPU) jika Anda sudah punya klip video pendek di Brankas UGC.',
      'Atau pilih Tier 2 (Photo 2.5D $0 CPU) yang hanya membutuhkan foto produk/wajah dan berjalan ringan di laptop standar.'
    ],
    primaryAction: { label: 'Buka Studio Affiliate', to: '/affiliate/studio' }
  },
  {
    id: 'TS-RATE-LIMIT',
    category: 'api_ai',
    severity: 'medium',
    title: 'Kuota API Gratis Penuh Sementara (HTTP 429 / Rate Limit)',
    symptom: 'Muncul pesan batas kuota / terlalu banyak permintaan (429) saat membaca brief, transkrip, atau generate EDL.',
    errorCodes: ['RATE_LIMIT_429'],
    routes: ['/settings/api-keys', '/campaigns/:id/studio', '/clips/:clipId', '/music-studio'],
    plainCause: 'Penyedia AI gratis membatasi jumlah permintaan per menit/hari. Biasanya terjadi saat menjalankan beberapa aksi AI secara beruntun dalam waktu singkat.',
    steps: [
      'Tunggu 30-60 detik lalu ulangi aksi Anda.',
      'Di Brankas API, klik Ubah Model pada kunci Gemini lalu ganti ke gemini-2.5-flash-lite yang punya batas gratis lebih longgar.',
      'Jika tetap penuh, gunakan mode fallback heuristik lokal atau pasang kunci penyedia cadangan (misal Groq untuk STT).'
    ],
    primaryAction: { label: 'Ganti Model di Brankas API', to: '/settings/api-keys' }
  },
  {
    id: 'TS-BRIEF-SCAN',
    category: 'brief_media',
    severity: 'medium',
    title: 'File Brief PDF Kosong (Hasil Scan Gambar) atau Format Ditolak',
    symptom: 'Muncul pesan isi brief kosong, terlalu pendek (< 30 karakter), atau format berkas tidak didukung.',
    errorCodes: ['EMPTY_BRIEF_CONTENT', 'UNSUPPORTED_BRIEF_FORMAT', 'BRIEF_NOT_FOUND'],
    routes: ['/campaigns/:id/studio', '/campaigns'],
    plainCause: 'Dokumen PDF berupa foto/hasil scan sehingga tidak memiliki lapisan teks yang bisa dibaca parser, atau file bukan berformat .pdf, .docx, .doc, maupun .txt.',
    steps: [
      'Buka file brief Anda secara manual lalu salin isi teks aturannya.',
      'Tempel teks tersebut langsung ke kolom "Atau Tempel Teks Brief Langsung" di Studio Campaign.',
      'Klik Ekstrak Aturan Brief Otomatis lalu periksa kembali kolom Durasi, Hashtag Wajib, dan Larangan.'
    ],
    primaryAction: { label: 'Kembali ke Daftar Campaign', to: '/campaigns' }
  },
  {
    id: 'TS-MEDIA-RAW',
    category: 'brief_media',
    severity: 'high',
    title: 'Video Mentah Belum Diunggah, Rusak, atau Tidak Terbaca FFprobe',
    symptom: 'Gagal mulai generate karena belum ada video mentah, file korup, atau format video/audio tidak valid.',
    errorCodes: [
      'RAW_VIDEO_REQUIRED',
      'RAW_VIDEO_MISSING',
      'RAW_VIDEO_FILE_MISSING',
      'MEDIA_PROBE_FAILED',
      'UNSUPPORTED_MEDIA_FORMAT',
      'INVALID_AUDIO_FILE',
      'INVALID_REFERENCE_VIDEO'
    ],
    routes: ['/campaigns/:id/studio', '/pacing', '/music-studio'],
    plainCause: 'Belum ada file video/audio yang selesai diunggah, file video terpotong/rusak saat unduh sumber, atau berkas fisik terhapus dari folder storage lokal.',
    steps: [
      'Pastikan format video adalah .mp4, .mov, .mkv, atau .webm (dan audio .mp3/.wav/.m4a/.ogg untuk Music Studio).',
      'Coba putar file mentah Anda di pemutar video komputer terlebih dahulu untuk memastikan file tidak rusak.',
      'Unggah ulang berkas di kolom Media, lalu pastikan status FFmpeg/FFprobe hijau di System Doctor.'
    ],
    primaryAction: { label: 'Cek System Doctor', to: '/settings/api-keys' },
    secondaryAction: { label: 'Buka Daftar Campaign', to: '/campaigns' }
  },
  {
    id: 'TS-STT-FAIL',
    category: 'brief_media',
    severity: 'medium',
    title: 'Transkrip Belum Dibuat atau Gagal Memindai Salah Ucap',
    symptom: 'Muncul pesan transkrip dibutuhkan sebelum memindai salah ucap / retake, atau proses transkripsi suara gagal.',
    errorCodes: ['STT_FAILED', 'TRANSCRIPT_REQUIRED', 'RETAKE_SCAN_REQUIRED'],
    routes: ['/campaigns/:id/studio'],
    plainCause: 'Fitur Pindai Salah Ucap & Retake membutuhkan peta waktu per kata dari hasil transkrip terlebih dahulu, atau koneksi ke Groq/Gemini STT sedang terganggu.',
    steps: [
      'Pada kartu video mentah di Studio Campaign, klik tombol Transkripsi Suara terlebih dahulu dan tunggu hingga statusnya hijau.',
      'Setelah transkrip tersedia, baru klik Pindai Salah Ucap & Retake.',
      'Jika transkrip terus gagal, periksa kunci Groq STT atau Gemini Brain di Brankas API lalu klik Uji Koneksi.'
    ],
    primaryAction: { label: 'Cek Kunci STT di Brankas API', to: '/settings/api-keys' }
  },
  {
    id: 'TS-PAYOUT-NO-AI',
    category: 'music_studio',
    severity: 'high',
    title: 'Diblokir Payout Guard (403): Brief Melarang Visual AI',
    symptom: 'Tombol generator visual AI mengembalikan error AI_VISUAL_FORBIDDEN_BY_BRIEF (HTTP 403).',
    errorCodes: ['AI_VISUAL_FORBIDDEN_BY_BRIEF'],
    routes: ['/music-studio', '/campaigns/:id/studio'],
    plainCause: 'Ini adalah pengaman otomatis agar konten Anda tidak gagal pencairan reward! Dokumen brief campaign yang tertaut secara eksplisit melarang penggunaan gambar atau video hasil AI.',
    steps: [
      'Jangan gunakan generator AI visual untuk proyek yang tertaut ke campaign ini.',
      'Pindah ke Opsi A1 (Kanvas Lirik Artistik Prosedural), Opsi A2 (B-Roll Lokal Asli), atau Opsi B menggunakan foto asli milik Anda sendiri.',
      'Jika aturan brief sebenarnya memperbolehkan AI dan parser salah deteksi, sunting ulang Rulebook di Studio Campaign.'
    ],
    primaryAction: { label: 'Buka Music Studio', to: '/music-studio' },
    secondaryAction: { label: 'Periksa Rulebook di Campaign', to: '/campaigns' }
  },
  {
    id: 'TS-GPU-COMFY',
    category: 'music_studio',
    severity: 'high',
    title: 'Perangkat Tidak Memenuhi Syarat GPU CUDA untuk ComfyUI Lokal',
    symptom: 'Muncul error LOCAL_GPU_INSUFFICIENT atau kombinasi mode/penyedia AI tidak cocok.',
    errorCodes: ['LOCAL_GPU_INSUFFICIENT', 'INVALID_MODE_PROVIDER_COMBO'],
    routes: ['/music-studio', '/settings/api-keys'],
    plainCause: 'Generator video AI lokal (ComfyUI) membutuhkan GPU NVIDIA CUDA dengan VRAM minimal 8 GB. Laptop dengan grafis terintegrasi (AMD/Intel iGPU) otomatis diblokir agar sistem tidak hang.',
    steps: [
      'Gunakan Opsi A1, Opsi A2, atau Opsi B (Still-to-Film 2.5D) yang berjalan mulus 100% gratis di CPU laptop standar.',
      'Atau pilih Pollinations Free Keyframes ($0) untuk membuat gambar diam lalu animasikan dengan kamera 2.5D lokal.',
      'Jika Anda memiliki PC GPU NVIDIA lain di Wi-Fi yang sama, arahkan URL ComfyUI ke alamat IP LAN PC tersebut.'
    ],
    primaryAction: { label: 'Kembali ke Music Studio', to: '/music-studio' }
  },
  {
    id: 'TS-COST-GATE',
    category: 'music_studio',
    severity: 'medium',
    title: 'Persetujuan Estimasi Biaya Belum Dikonfirmasi / Kedaluwarsa',
    symptom: 'Muncul error COST_APPROVAL_REQUIRED atau COST_APPROVAL_INVALID saat mencoba generate gambar/video cloud berbayar.',
    errorCodes: ['COST_APPROVAL_REQUIRED', 'COST_APPROVAL_INVALID'],
    routes: ['/music-studio'],
    plainCause: 'Demi melindungi saldo API Anda, setiap pemanggilan penyedia berbayar mewajibkan konfirmasi estimasi biaya dengan masa berlaku token 10 menit.',
    steps: [
      'Klik tombol Cek Estimasi Biaya terlebih dahulu di panel AI Visual Bridge.',
      'Periksa nominal estimasi biaya, centang kotak persetujuan, lalu klik Generate dalam waktu 10 menit.',
      'Jika Anda mengganti penyedia atau jumlah shot, ulangi klik Cek Estimasi Biaya sekali lagi.'
    ],
    primaryAction: { label: 'Buka Music Studio', to: '/music-studio' }
  },
  {
    id: 'TS-LIVE-AUDIO',
    category: 'render_audio',
    severity: 'high',
    title: 'Audio Live Terkunci 100% (Voiceover / SFX / Ducking Ditolak)',
    symptom: 'Muncul error LIVE_AUDIO_LOCKED_NO_VOICEOVER atau SFX/Voiceover otomatis dinonaktifkan.',
    errorCodes: ['LIVE_AUDIO_LOCKED_NO_VOICEOVER'],
    routes: ['/music-studio', '/clips/:clipId', '/campaigns/:id/studio'],
    plainCause: 'Brief campaign mengaktifkan kebijakan audio live asli 100% (strict_keep_original). Menambah voiceover, efek suara, atau mengecilkan suara konser dapat membatalkan kelayakan payout.',
    steps: [
      'Matikan opsi Voiceover / Narasi TTS dan biarkan mode audio pada Original 100%.',
      'Fokuskan peningkatan kualitas pada pemotongan klimaks, teks layar bersih lowercase, dan sampul cover.',
      'Jika campaign Anda bukan konser live, periksa kembali pengaturan Rulebook di Studio Campaign.'
    ],
    primaryAction: { label: 'Buka Daftar Campaign', to: '/campaigns' }
  },
  {
    id: 'TS-MUSIC-ASSETS',
    category: 'music_studio',
    severity: 'medium',
    title: 'Storyboard, Lagu, atau Aset Visual Proyek Musik Belum Lengkap',
    symptom: 'Muncul pesan STORYBOARD_REQUIRED, VISUAL_ASSET_REQUIRED, AUDIO_FILE_REQUIRED, atau batas 24 aset tercapai.',
    errorCodes: ['STORYBOARD_REQUIRED', 'VISUAL_ASSET_REQUIRED', 'AUDIO_FILE_REQUIRED', 'ASSET_LIMIT_REACHED', 'UNSUPPORTED_VISUAL_FORMAT', 'INVALID_VISUAL_ASSET'],
    routes: ['/music-studio'],
    plainCause: 'Urutan langkah di Music Studio belum lengkap (misalnya klik Render sebelum membuat Storyboard, atau memilih Opsi A2/B padahal belum ada foto/B-roll yang diunggah).',
    steps: [
      'Pastikan lagu sudah diunggah (kecuali memakai Mode Official Sound Manual).',
      'Klik Generate Storyboard Semantik di panel kanan sebelum menekan Render.',
      'Untuk Opsi A2 (B-Roll) atau Opsi B (2.5D), unggah minimal 1 foto/video visual (maksimal 24 aset per proyek), atau pilih Opsi A1 jika ingin tanpa aset visual.'
    ],
    primaryAction: { label: 'Lengkapi di Music Studio', to: '/music-studio' }
  },
  {
    id: 'TS-TTS-FAIL',
    category: 'render_audio',
    severity: 'medium',
    title: 'Sintesis Suara Narasi (TTS) Gagal / Server Audio8 Tidak Aktif',
    symptom: 'Muncul error TTS_SYNTHESIS_FAILED atau VOICEOVER_FILE_MISSING saat membuat narasi suara.',
    errorCodes: ['TTS_SYNTHESIS_FAILED', 'VOICEOVER_FILE_REQUIRED', 'VOICEOVER_FILE_MISSING', 'INVALID_VOICEOVER_FILE'],
    routes: ['/music-studio', '/settings/api-keys'],
    plainCause: 'Server lokal Audio8 TTS (port :8010/:8024) belum dinyalakan di komputer Anda, kunci OpenAI TTS belum valid, atau naskah narasi kosong.',
    steps: [
      'Untuk hasil instan gratis tanpa instalasi apa pun, ubah penyedia TTS ke Windows Offline SAPI ($0 Gratis).',
      'Jika ingin memakai Audio8 TTS, pastikan server lokalnya aktif lalu klik Uji Koneksi di Brankas API.',
      'Alternatif lain: rekam suara Anda sendiri (.mp3/.wav) lalu unggah lewat mode Upload File VO.'
    ],
    primaryAction: { label: 'Cek Koneksi TTS di Brankas API', to: '/settings/api-keys' },
    secondaryAction: { label: 'Kembali ke Music Studio', to: '/music-studio' }
  },
  {
    id: 'TS-PATCH-NOOP',
    category: 'render_audio',
    severity: 'low',
    title: 'Instruksi Prompt Re-Editor Tidak Mengubah Apa Pun (No-Op Guard 422)',
    symptom: 'Muncul pesan PATCH_NO_EFFECTIVE_CHANGE saat menekan Regenerate di Inspektor Klip.',
    errorCodes: ['PATCH_NO_EFFECTIVE_CHANGE', 'EMPTY_REGENERATE_INSTRUCTION'],
    routes: ['/clips/:clipId'],
    plainCause: 'Sistem sengaja menghentikan render ulang agar tidak membuang waktu CPU ketika instruksi terlalu abstrak atau meminta efek yang memang sudah aktif pada versi klip sekarang.',
    steps: [
      'Pilih minimal 1 chip Preset Cepat (seperti Mute 0%, Potong 2 Detik Awal, Color Grade Cinema, atau Tambah SFX Whoosh).',
      'Atau tulis instruksi konkret, misal: "Ganti warna ke cinema_warm, perbesar zoom ke 115%, dan ubah hook menjadi...".',
      'Gunakan tombol Cek Rencana Patch (Dry-Run) untuk melihat daftar perubahan pasti sebelum merender.'
    ]
  },
  {
    id: 'TS-RENDER-LOCK',
    category: 'render_audio',
    severity: 'medium',
    title: 'Proses Render Sedang Berjalan (Aksi Terkunci Sementara 409)',
    symptom: 'Muncul pesan RENDER_IN_PROGRESS saat mencoba menghapus file sementara, mengarsipkan klip, atau memulai render ganda.',
    errorCodes: ['RENDER_IN_PROGRESS'],
    routes: ['/maintenance', '/campaigns/:id/batches/:batchId', '/clips/:clipId', '/music-studio', '/settings/api-keys'],
    plainCause: 'Demi mencegah file rusak dan laptop hang, studio membatasi 1 pekerjaan render FFmpeg pada satu waktu dan mengunci aksi penghapusan disk sampai render tuntas.',
    steps: [
      'Tunggu proses render yang sedang berjalan selesai (pantau bar progres di halaman Batch atau Music Studio).',
      'Setelah status berubah menjadi Selesai, ulangi aksi pembersihan atau mulai render berikutnya.'
    ],
    primaryAction: { label: 'Lihat Daftar Campaign', to: '/campaigns' }
  },
  {
    id: 'TS-EXPORT-EMPTY',
    category: 'export_disk',
    severity: 'low',
    title: 'Ekspor ZIP atau Laporan Excel Kosong (Tidak Ada Klip Cocok)',
    symptom: 'Muncul pesan NO_CLIPS_FOR_EXCEL atau NO_MATCHING_CLIPS_FOR_EXPORT.',
    errorCodes: ['NO_CLIPS_FOR_EXCEL', 'NO_MATCHING_CLIPS_FOR_EXPORT', 'NO_CLIPS_FOUND'],
    routes: ['/calendar', '/campaigns/:id/batches/:batchId'],
    plainCause: 'Filter ekspor terlalu ketat (misalnya memilih ekspor "Hanya Klip Final" atau "Skor >= 80", tetapi belum ada klip yang memenuhi syarat tersebut).',
    steps: [
      'Ubah filter ekspor menjadi "Semua Klip Selesai" terlebih dahulu.',
      'Jika ingin mengekspor khusus klip Final, buka Inspektor Klip lalu klik tombol Tandai Final pada variasi pilihan Anda.'
    ],
    primaryAction: { label: 'Buka Kalender & Excel', to: '/calendar' }
  },
  {
    id: 'TS-ARCHIVED-MP4',
    category: 'export_disk',
    severity: 'low',
    title: 'Berkas Video MP4 Tidak Ada di Disk (Sudah Diarsipkan Ringan)',
    symptom: 'Video player menampilkan pesan Media MP4 Diarsipkan Ringan atau error FILE_MISSING_ON_DISK saat mengunduh MP4.',
    errorCodes: ['FILE_MISSING_ON_DISK', 'RENDERED_VIDEO_FILE_MISSING', 'RENDERED_VIDEO_NOT_FOUND'],
    routes: ['/clips/:clipId', '/maintenance'],
    plainCause: 'File video MP4 telah dibersihkan lewat fitur Arsip Ringan di menu Maintenance (atau dipindahkan manual dari folder storage) untuk menghemat ruang SSD.',
    steps: [
      'Catatan Skor Viral, Upload Playbook, Kalender, dan Laporan Excel tetap tersimpan utuh dan masih bisa disalin/diekspor.',
      'Jika Anda masih membutuhkan file MP4-nya kembali dan video mentahnya belum dihapus, jalankan Regenerate atau Render Ulang di Inspektor Klip.'
    ],
    primaryAction: { label: 'Cek Log di Maintenance', to: '/maintenance' }
  },
  {
    id: 'TS-LOCAL-OFFLINE',
    category: 'api_ai',
    severity: 'high',
    title: 'Server Studio Lokal Tidak Merespons / Terputus',
    symptom: 'Layar gagal memuat data, muncul NETWORK_ERROR, atau permintaan selalu gagal diproses.',
    errorCodes: ['NETWORK_ERROR', 'INTERNAL_SERVER_ERROR'],
    routes: ['/guide', '/campaigns', '/settings/api-keys', '/music-studio'],
    plainCause: 'Layanan backend lokal (port 4000) berhenti berjalan, terminal tempat npm run dev tertutup, atau komputer baru bangun dari mode sleep.',
    steps: [
      'Pastikan jendela terminal proyek masih menjalankan perintah npm run dev tanpa error.',
      'Muat ulang (refresh) browser Anda.',
      'Buka Brankas API -> System Doctor untuk memeriksa apakah seluruh komponen lokal kembali hijau.'
    ],
    primaryAction: { label: 'Cek System Doctor', to: '/settings/api-keys' }
  }
];

export function normalizeStudioRoute(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (/^\/campaigns\/[^/]+\/studio$/.test(clean)) {
    return '/campaigns/:id/studio';
  }
  if (/^\/campaigns\/[^/]+\/batches\/[^/]+$/.test(clean)) {
    return '/campaigns/:id/batches/:batchId';
  }
  if (/^\/clips\/[^/]+$/.test(clean)) {
    return '/clips/:clipId';
  }
  return clean;
}

export function getRouteTutorial(rawPath: string): RouteTutorial {
  const normalized = normalizeStudioRoute(rawPath);
  const exact = ROUTE_TUTORIALS.find((item) => item.routePattern === normalized);
  if (exact) return exact;
  const prefix = ROUTE_TUTORIALS.find(
    (item) => item.routePattern !== '/' && normalized.startsWith(item.routePattern)
  );
  return prefix ?? ROUTE_TUTORIALS[0];
}

export function getTroublesForRoute(rawPath: string): TroubleshootEntry[] {
  const normalized = normalizeStudioRoute(rawPath);
  const tutorial = getRouteTutorial(normalized);
  const matched = TROUBLESHOOT_CATALOG.filter(
    (entry) =>
      entry.routes.includes(normalized) ||
      tutorial.relatedTroubleIds.includes(entry.id)
  );
  return matched.length > 0 ? matched : TROUBLESHOOT_CATALOG.slice(0, 5);
}

export function findTroubleshootByError(
  errorCode?: string | null,
  message?: string | null,
  statusCode?: number | null
): TroubleshootEntry | null {
  const code = (errorCode || '').trim().toUpperCase();
  if (code) {
    const exact = TROUBLESHOOT_CATALOG.find((entry) => entry.errorCodes.includes(code));
    if (exact) return exact;
  }

  const msg = (message || '').toLowerCase();
  if (statusCode === 429 || /429|rate.?limit|quota|terlalu banyak permintaan/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-RATE-LIMIT') ?? null;
  }
  if (statusCode === 409 || /render.*berjalan|sedang berjalan/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-RENDER-LOCK') ?? null;
  }
  if (/api key|byok|kunci api|gemini|groq/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-API-KEY') ?? null;
  }
  if (/forbidden_no_ai|melarang.*ai|visual ai/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-PAYOUT-NO-AI') ?? null;
  }
  if (/cuda|vram|comfyui/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-GPU-COMFY') ?? null;
  }
  if (/failed to fetch|networkerror|econnrefused|server lokal/.test(msg)) {
    return TROUBLESHOOT_CATALOG.find((entry) => entry.id === 'TS-LOCAL-OFFLINE') ?? null;
  }
  return null;
}

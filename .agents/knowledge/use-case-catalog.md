---
id: "use-case-catalog"
title: "Katalog Master Use Case & Matriks Peran (18 Modul Clip Content Rewards)"
project: "clip-content-rewards"
category: "00-arsitektur-dan-knowledge"
route: "N/A"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["use-case", "actors", "rbac", "overview", "V3"]
---

# Katalog Master Use Case & Matriks Peran (`clip-content-rewards`)

> [!NOTE] **Penjelasan Bahasa Awam**
> Halaman ini adalah peta besar seluruh kemampuan **Clip Content Rewards Studio** dari sudut pandang pengguna. Bayangkan daftar layanan di sebuah rumah produksi video otomatis lokal: mulai dari memasang kunci AI sendiri (`BYOK`), membaca aturan brief, mengolah video mentah atau lagu menjadi banyak variasi klip 9:16, menilai skor viral & merevisi lewat prompt/timeline, hingga menjadwalkan upload Excel, membersihkan disk lokal, dan belajar lewat panduan interaktif `/guide`.

---

## 1. Master Use Case Diagram (`clip-content-rewards`)

```usecase
system: Clip Content Rewards Studio (100% Lokal + BYOK AI)
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Pengguna Utama Produksi Konten
  - id: admin | label: Admin Pemilik Studio | type: person | side: left | role: Pengelola Akun, BYOK & Preset
  - id: localengine | label: Local FFmpeg 8.1.2 & SQLite WAL | type: system | side: right | role: Render Video, Audio QA, SFX & Penyimpanan
  - id: byokai | label: BYOK AI & STT Gateway | type: system | side: right | role: Gemini, Groq, OpenAI, Claude, Fal, TTS
usecases:
  - id: UC-01 | label: Autentikasi Lokal (Remember Me 30 Hari) & Brankas BYOK | summary: Login aman cookie HttpOnly, simpan kunci API terenkripsi AES-256-GCM, dan cek System Doctor
  - id: UC-02 | label: Kelola Campaign, Parser Brief & Radar Kapabilitas | summary: Unggah brief .pdf/.docx/.doc untuk ekstrak Rulebook otomatis dan deteksi kesiapan fitur
  - id: UC-03 | label: Ingest Video Mentah, Transkrip & Retake Cutter | summary: Unggah video hingga 2 GB per chunk 4 MB, transkripsi kata, dan pindai salah ucap review-gated
  - id: UC-04 | label: Multi-Variant Auto-Editor, Pacing & Brand Kit | summary: Rancang 1-10 variasi klip 9:16 dengan kloning ritme, logo Brand Kit, auto face-track, dan SFX gratis
  - id: UC-05 | label: Semantic Music Studio (Sound-Only & Visual/TTS Bridge) | summary: Cek kelayakan laptop, ekstrak beat/chorus lagu, buat storyboard 9:16, dan render gratis atau AI opsional
  - id: UC-06 | label: Inspeksi Skor Viral, Re-Editor, Timeline, Audio QA & Autopsi | summary: Tinjau Safe-Zone, Audio Mix BS.1770, Dewan Kritikus, revisi prompt/timeline, dan cek Payout Gate
  - id: UC-07 | label: Export ZIP, Kalender Upload, Excel 3-Sheet & Maintenance Disk | summary: Unduh satuan/ZIP streaming, auto-jadwal anti-bentrok, laporan Excel, dan Arsip Ringan retensi 30 hari
  - id: UC-08 | label: Panduan Interaktif (/guide), Tur Per-Menu & Troubleshooter | summary: Ikuti Welcome Tour atau Lewati, cek Live Checklist, alur 4 Workcase, dan Laci Solusi error 1-klik
links:
  - admin -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - creator -> UC-06
  - creator -> UC-07
  - creator -> UC-08
  - UC-01 -> localengine : Cek FFmpeg/Disk & Enkripsi SQLite
  - UC-01 -> byokai : Uji Koneksi Kunci API
  - UC-02 -> byokai : Ekstrak Rulebook Brief JSON
  - UC-03 -> byokai : Auto-Chunked Whisper / Gemini STT
  - UC-03 -> localengine : FFprobe Audio Diagnostic & Energy Peaks
  - UC-04 -> localengine : Render Queue Concurrency=1 + SFX + ASS
  - UC-05 -> localengine : Device Profiler + Beat Grid + Renderer Opsi A/B
  - UC-05 -> byokai : Storyboard / Optional AI Visual & TTS Bridge
  - UC-06 -> localengine : Re-Render Versi v(N+1) & BS.1770 Audio QA
  - UC-07 -> localengine : Streaming ZIP, OpenXML Excel & Arsip Ringan
  - UC-08 -.extend.-> UC-01
  - UC-08 -.extend.-> UC-02
  - UC-08 -.extend.-> UC-05
```

---

## 2. Matriks Peran & Pemetaan 18 Modul Terdokumentasi

| Kelompok Use Case | Modul Terkait (Portal Route) | Rute Aplikasi | Aktor Utama | Biaya Operasional Default |
| :--- | :--- | :--- | :--- | :--- |
| **UC-01: Akses & Setup** | [byok-api-keys](/clip-content-rewards/byok-api-keys), [master-presets-doctor](/clip-content-rewards/master-presets-doctor) | `/login`, `/settings/api-keys`, `/settings/presets` | Admin / Pemilik Studio | `$0` lokal |
| **UC-02: Brief & Radar** | [campaign-dan-brief](/clip-content-rewards/campaign-dan-brief), [radar-kapabilitas-fitur](/clip-content-rewards/radar-kapabilitas-fitur) | `/campaigns`, `/capabilities` | Kreator / Clipper | `$0` (Gemini Free / Heuristik) |
| **UC-03: Raw Media & Retake** | [raw-media-ingestion](/clip-content-rewards/raw-media-ingestion) | `/campaigns/:id/studio` | Kreator / Clipper | `$0` (Groq/Gemini Free + FFprobe) |
| **UC-04: Generator & Identitas** | [ai-video-generator](/clip-content-rewards/ai-video-generator), [reference-pacing-cloner](/clip-content-rewards/reference-pacing-cloner), [anotasi-frame-dan-brand-kit](/clip-content-rewards/anotasi-frame-dan-brand-kit) | `/campaigns/:id/batches/:batchId`, `/pacing`, `/brand-kits` | Kreator / Clipper | `$0` (FFmpeg Lokal + Procedural SFX) |
| **UC-05: Music Studio** | [semantic-music-studio](/clip-content-rewards/semantic-music-studio) | `/music-studio` | Kreator / Clipper | `$0` (Opsi A1/A2/B + Windows TTS) atau BYOK Opsional |
| **UC-06: Kualitas, Edit & Autopsi** | [viral-score-dan-playbook](/clip-content-rewards/viral-score-dan-playbook), [prompt-reeditor-versioning](/clip-content-rewards/prompt-reeditor-versioning), [visual-timeline-editor](/clip-content-rewards/visual-timeline-editor), [smart-autocrop-dan-cover](/clip-content-rewards/smart-autocrop-dan-cover), [autopsi-performa-dan-originalitas](/clip-content-rewards/autopsi-performa-dan-originalitas) | `/clips/:clipId` | Kreator / Clipper | `$0` lokal (FFmpeg + BS.1770 + Gemini Free) |
| **UC-07: Ekspor, Jadwal & Disk** | [download-dan-bundle](/clip-content-rewards/download-dan-bundle), [kalender-dan-excel](/clip-content-rewards/kalender-dan-excel), [maintenance-dan-retensi](/clip-content-rewards/maintenance-dan-retensi) | `/calendar`, `/maintenance`, `/campaigns/:id/batches/:batchId` | Kreator / Admin | `$0` lokal |
| **UC-08: Bantuan & Onboarding** | [panduan-interaktif-dan-troubleshooter](/clip-content-rewards/panduan-interaktif-dan-troubleshooter) | `/guide` & Global Header | Semua Pengguna Terautentikasi | `$0` lokal (0 panggilan AI) |

---

## 3. Matriks Hak Akses & Guard Keamanan Lintas-Peran

| Kemampuan | Tamu (Belum Login) | User Terautentikasi (`admin` / `creator` Lokal) |
| :--- | :---: | :---: |
| Akses `/login` & `/api/auth/login` (Remember Me 30 Hari) | Diizinkan | Redirect otomatis ke studio |
| Akses seluruh 13 rute studio & `/api/*` | **Diblokir (`401` / Redirect `/login`)** | Diizinkan penuh (terisolasi `userId` pemilik) |
| Baca plaintext API Key BYOK dari API/UI | **Diblokir Mutlak** | **Diblokir Mutlak** (hanya masking `AIza...xxxx`, dekripsi hanya di memori server) |
| Jalankan AI Visual saat brief `forbidden_no_ai` | **Diblokir** | **Diblokir Otomatis (`HTTP 403` Payout Guard)** |
| Jalankan Voiceover/SFX saat brief `strict_keep_original` | **Diblokir** | **Diblokir Otomatis (`HTTP 403` / 0 SFX Live Audio Lock)** |
| Hapus/Cleanup file saat render berlangsung | **Diblokir** | **Diblokir Otomatis (`HTTP 409` Render Lock)** |

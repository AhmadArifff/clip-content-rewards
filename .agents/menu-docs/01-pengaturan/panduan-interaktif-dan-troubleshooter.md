---
id: "panduan-interaktif-dan-troubleshooter"
title: "Panduan Interaktif Dalam Aplikasi (/guide), Tur Per-Menu & Contextual Troubleshooter"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/guide"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["guide", "onboarding", "guided-tour", "troubleshooter", "workcase", "ux", "M25C"]
database_tables:
  - "api_keys"
  - "campaigns"
  - "music_studio_projects"
shared_dependencies:
  - "StudioShell.vue"
  - "useApi.ts"
  - "useOnboardingStore"
  - "system-capability-registry.ts"
cross_menu_links:
  - "byok-api-keys"
  - "radar-kapabilitas-fitur"
  - "semantic-music-studio"
---

# Panduan Interaktif Dalam Aplikasi (`/guide`), Tur Per-Menu & Contextual Troubleshooter (`M25C`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini membekali pengguna baru maupun kreator harian dengan pusat panduan interaktif (`/guide`), tur sorotan langkah-per-langkah pada seluruh 13 rute studio, serta laci pemecahan masalah kontekstual agar pengguna bisa langsung produktif tanpa membaca dokumentasi teknis panjang.
2. **Alur & Data Kunci**: Saat login pertama kali, pengguna disambut Welcome Modal dengan opsi setara **Mulai Tur** atau **Lewati (Skip)** yang tersimpan persisten per akun di `localStorage`, dilengkapi tombol persisten **Panduan (?)** di header ketiga tema dan penangkap error otomatis dari `useApi.ts` yang menerjemahkan kode error nyata backend ke solusi 1-klik.
3. **Dampak Nyata**: Memangkas waktu adaptasi pengguna baru secara drastis dengan biaya `\$0` (tanpa library tur eksternal, tanpa pemanggilan token AI, dan 0 migrasi tabel database) serta mengurangi kepanikan saat menghadapi guard bisnis seperti Payout Guard `403`, Live Audio Lock, atau kuota API `429`.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan masuk ke kokpit studio edit video yang punya banyak tombol canggih. Fitur ini bertindak seperti asisten pendamping di samping Anda: kalau baru pertama masuk, ia menawarkan tur 5 langkah (dan langsung minggir selamanya jika Anda pilih **Lewati**). Kapan pun lupa cara pakai suatu halaman, cukup klik **Panduan (?)** di pojok kanan atas untuk melihat arahannya. Kalau tiba-tiba muncul error (misal kunci API belum dipasang atau brief melarang gambar AI), muncul kartu kecil di pojok kanan bawah yang langsung menjelaskan penyebabnya dengan bahasa sehari-hari beserta tombol 1-klik menuju halaman perbaikannya.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Panduan Studio, Alur Workcase & Pusat Solusi | route: /guide | layout: tabs
header: breadcrumb: Pengaturan > Panduan & Playbook | title: Panduan Operasional, Alur Workcase & Pusat Solusi | subtitle: Cek kesiapan studio secara live, ikuti alur produksi end-to-end, jalankan tur per menu, atau cari solusi kendala | badge: 100% Lokal ($0)
buttons:
  - primary | Ulangi Tur Pengenalan | [data-tour="guide-replay-btn"] | Membuka kembali Welcome Modal untuk memulai ulang tur pengenalan 5 langkah
  - secondary | Buka Laci Solusi | #btn-open-trouble-drawer | Membuka slide-over TroubleHelperDrawer pada tab Semua Kendala
  - secondary | Panduan (?) di Header | [data-tour="header-help-btn"] | Menu cepat persisten di 3 tema untuk memulai tur halaman aktif atau membuka laci solusi
tabs: 1. Mulai Cepat (Live) (aktif) | 2. Alur Workcase (4) | 3. Panduan 13 Menu | 4. Pusat Solusi (16)
panels:
  - col: full | title: Checklist Kesiapan Studio (Live Read-Only) | kind: list | items: FFmpeg & SQLite, Kunci AI Brain, Groq STT Opsional, Campaign Pertama, Music Studio | desc: Membaca GET /api/system/doctor, /api/api-keys, /api/campaigns, /api/music-studio/projects secara read-only
  - col: left | title: Daftar 4 Workcase Playbook | kind: list | items: Talking-Head Batch, Live Music Performance, Sound-Only Music Studio, Setup $0 Gratis | desc: Pemilih alur kerja end-to-end sesuai jenis brief
  - col: right | title: Detail Langkah Workcase + Guardrail | kind: text | items: Estimasi Biaya, Perkiraan Waktu, Langkah 1..5, Peringatan Guard | desc: Panduan aksi urut beserta tautan langsung ke rute tujuan
  - col: full | title: Direktori 13 Menu Studio | kind: grid | items: Kartu Menu + Badge Tur Selesai + Tombol Mulai Tur di Menu Ini | desc: Menyaring 13 rute berdasarkan kategori dan meluncurkan tur otomatis di halaman target
filters: Cari Gejala atau Kode Error (text) | Kategori Solusi (chips: Semua/API & AI/Brief & Media/Render & Audio/Music Studio/Ekspor & Disk)
modals:
  - #welcome-tour-modal | Selamat Datang di Studio Lokal | Pilihan cepat 3 workcase + tombol setara Lewati vs Mulai Tur Pengenalan | Lewati, Buka Buku Panduan, Mulai Tur (5 Langkah)
  - #spotlight-tour-card | Kartu Sorotan Tur Per-Menu | Bingkai highlight elemen data-tour + deskripsi langkah + tips + indikator progress | Lewati Tur, Sebelumnya, Lanjut / Selesai
  - #trouble-helper-drawer | Laci Bantuan & Troubleshooting | Kartu error terakhir tertangkap otomatis + Tab Halaman Ini vs Semua Kendala + tombol 1-klik perbaikan | Mulai Tur Halaman Ini, Buka Panduan Lengkap, Tutup
toasts:
  - error | "Terjadi Kendala Operasional (kode error backend)" | Pill non-intrusif di pojok kanan bawah dari useApi.ts | TS-01
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Panduan Interaktif & Contextual Troubleshooter (/guide)
actors:
  - id: creator | label: Kreator / Pengguna Studio | type: person | side: left | role: Pengguna Baru & Harian
  - id: localstore | label: Browser LocalStorage | type: system | side: right | role: Simpan Status Skip/Selesai Per Akun
  - id: api | label: Express Local API | type: system | side: right | role: Status Read-Only & Error Code
usecases:
  - id: UC-01 | label: Pilih Mulai Tur atau Lewati (Welcome Modal) | summary: Pengguna baru memilih mengikuti tur 5 langkah atau langsung melewati tanpa gangguan ulang
  - id: UC-02 | label: Jalankan Tur Interaktif Per-Menu | summary: Pengguna memanggil tombol Panduan (?) atau direktori /guide untuk menyorot elemen penting halaman aktif
  - id: UC-03 | label: Cek Kesiapan Live & Workcase Playbook | summary: Pengguna memantau 5 indikator kesiapan nyata akun dan mengikuti alur kerja sesuai jenis brief
  - id: UC-04 | label: Tangani Error via Trouble Helper Drawer | summary: Pengguna mengklik pill bantuan saat error terjadi untuk membaca penyebab awam dan tombol perbaikan 1-klik
  - id: UC-05 | label: Normalisasi Rute & Simpan Progres | summary: Sistem memetakan rute dinamis ke pola tur dan menyimpan progres terisolasi per user.id
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -.include.-> UC-05
  - UC-02 -.include.-> UC-05
  - UC-05 -> localstore : Persist status per user.id
  - UC-03 -> api : GET status read-only (silent)
  - UC-04 -> api : Tangkap ApiClientError dari useApi.ts
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator Baru | Baru login pertama kali; `localStorage` akun belum memiliki status tur. | 1. Sistem menampilkan Welcome Modal.<br>2. Pengguna klik **Mulai Tur Pengenalan** atau **Lewati, Saya Sudah Paham**.<br>3. Sistem menyimpan status (`completed`/`skipped`) per `user.id`. | Pengguna klik 1 dari 3 kartu Workcase cepat -> modal ditutup, navigasi ke rute tujuan, dan tur rute itu otomatis menyala. | Welcome Modal tidak pernah muncul otomatis lagi saat reload/pindah halaman. |
| **UC-02** | Kreator | Berada di salah satu dari 13 rute studio (termasuk rute dinamis seperti `/campaigns/:id/studio`). | 1. Klik tombol **Panduan (?)** di header -> pilih **Mulai Tur Halaman Ini**.<br>2. Sistem menormalisasi rute, menggulir halus ke elemen `data-tour`, dan menampilkan kartu langkah `1/N`.<br>3. Pengguna menekan `Lanjut` / panah kanan hingga `Selesai`. | Jika elemen target tidak tampil (misal empty state atau mobile `390px`), kartu otomatis jatuh ke posisi floating bawah/tengah tanpa error. | Rute dicatat pada `completedRoutes` di `localStorage`. |
| **UC-03** | Kreator | Membuka menu sidebar `/guide`. | 1. Tab 1 memuat 4 endpoint read-only secara paralel (mode `silent: true`).<br>2. Sistem menampilkan skor kesiapan (`X / 5 SIAP`) dan tombol langsung ke langkah yang belum hijau.<br>3. Pengguna dapat berpindah ke Tab Workcase, Direktori 13 Menu, atau Pusat Solusi. | Salah satu endpoint lambat/gagal -> fallback aman tanpa memunculkan pop-up error. | Pengguna mengetahui langkah setup berikutnya dengan jelas. |
| **UC-04** | Kreator | Aksi di studio gagal dan backend mengembalikan kode error (misal `AI_VISUAL_FORBIDDEN_BY_BRIEF` `403`). | 1. `useApi.ts` melempar error ke komponen pemanggil sambil melaporkannya ke `useOnboardingStore`.<br>2. Pill bantuan muncul di pojok kanan bawah.<br>3. Pengguna klik **Lihat Cara Perbaiki** -> Laci Solusi terbuka menampilkan penyebab awam, langkah perbaikan, dan tombol 1-klik. | Error `401 / UNAUTHORIZED` atau request `{ silent: true }` -> diabaikan oleh helper agar tidak mengganggu redirect login. | Pengguna langsung diarahkan ke menu solusi yang tepat. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
flowchart TD
    A["User Login -> StudioShell Mount"] --> B{"Cek localStorage per user.id"}
    B -- "pending" --> C["Tampilkan Welcome Modal (Mulai Tur / Lewati)"]
    B -- "skipped / completed" --> D["Masuk Langsung Tanpa Gangguan"]
    C -- "Klik Lewati / Esc" --> E["Simpan skipped di localStorage"]
    C -- "Klik Mulai Tur" --> F["GuidedTourModal: Spotlight Step 1..5"]
    D --> G["Klik Header Panduan (?) atau Menu /guide"]
    G --> H["Normalisasi Rute -> Tur Halaman Ini / Laci Solusi / 4 Tab Guide"]
    D --> I["Aksi User Memanggil apiRequest()"]
    I -- "Error Operasional (!silent && !=401)" --> J["Floating Trouble Pill -> TroubleHelperDrawer"]
    J -- "Klik Tombol Solusi 1-Klik" --> K["Navigasi ke Halaman Perbaikan"]
```

### 2D. Peta Komponen Arsitektur (Code-Verified)

| Layer | Path Berkas Aktual | Tanggung Jawab |
| :--- | :--- | :--- |
| **Katalog Data Murni** | `apps/web/data/studio-guides.ts` | Menyimpan `WELCOME_TOUR_STEPS`, `WORKCASE_PLAYBOOKS`, `ROUTE_TUTORIALS` (13 rute), `TROUBLESHOOT_CATALOG` (16 skenario code-grounded), `normalizeStudioRoute()`, `getRouteTutorial()`, `getTroublesForRoute()`, `findTroubleshootByError()`. |
| **Pinia State Store** | `apps/web/stores/onboarding.ts` | Menyimpan state Welcome/Tour/Drawer, persistensi `localStorage` terisolasi `clip_studio_onboarding_v1:<userId>`, antrean `pendingTourRoute`, serta penerima `reportRuntimeError()`. |
| **API Client Hook** | `apps/web/composables/useApi.ts` | Mendukung opsi `{ silent?: boolean }`, menangkap error operasional & kegagalan jaringan untuk dilaporkan ke Trouble Helper tanpa memutus `throw ApiClientError`. |
| **Copywriting 3 Tema** | `apps/web/composables/useThemeCopy.ts` | Menyediakan label `navGuide`, `helpButtonLabel`, `guideTitle`, dan `guideSubtitle` selaras untuk `editing-room`, `daylight-editorial`, dan `creator-tactile`. |
| **Komponen Tur** | `apps/web/components/shared/GuidedTourModal.vue` | Merender Welcome Modal + Spotlight Highlight dinamis (auto-reposition pada scroll/resize/ganti tema + fallback mobile `390px` + navigasi keyboard `Esc`/`Arrow`). |
| **Komponen Solusi** | `apps/web/components/shared/TroubleHelperDrawer.vue` | Merender Floating Error Pill non-intrusif dan Slide-Over Drawer berisi diagnosis error terakhir, filter Halaman Ini vs Semua Kendala, serta pencarian instan. |
| **Shell Navigasi** | `apps/web/components/layout/StudioShell.vue` | Memasang menu `/guide`, tombol persisten `Panduan (?)` + dropdown responsif mobile di ketiga tema, hidrasi onboarding, dan mount overlay global. |
| **Halaman `/guide`** | `apps/web/pages/guide/index.vue` | Halaman 4 tab: Live Quick-Start Checklist, 4 Workcase Playbooks, Direktori 13 Menu + peluncur tur, dan Pusat Troubleshooting. |
| **Registry Backend** | `apps/api/src/services/system-capability-registry.ts` | Mencatat versi `v2.9.0-M25C` dan kapabilitas `in_app_interactive_guide: supported`. |

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Penyimpanan Lokal

| Penyimpanan / Tabel | Operasi | Kolom / Kunci Utama | Sifat & Tujuan |
| :--- | :---: | :--- | :--- |
| `localStorage` (Browser) | `READ / WRITE` | `clip_studio_onboarding_v1:<userId>` (`welcomeStatus`, `completedRoutes`, `updatedAt`) | **Core Flow**: Menyimpan status skip/selesai tur terisolasi per akun tanpa migrasi SQLite. |
| `api_keys` (SQLite via API) | `SELECT` (Read-Only) | `id`, `role`, `is_active` | **Core Flow (`/guide` Tab 1)**: Menghitung kesiapan kunci Brain & STT secara live. |
| `campaigns` (SQLite via API) | `SELECT` (Read-Only) | `id` | **Core Flow (`/guide` Tab 1)**: Mengecek apakah pengguna sudah memiliki campaign pertama. |
| `music_studio_projects` (SQLite via API) | `SELECT` (Read-Only) | `id` | **Core Flow (`/guide` Tab 1)**: Mengecek status penggunaan opsional Music Studio. |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel / Prasyarat | Tipe / Lokasi | Fungsi | Nilai Sensitif? |
| :--- | :--- | :--- | :---: |
| `DATABASE_URL` | `apps/api/.env` | Lokasi berkas SQLite WAL untuk endpoint read-only checklist `/guide`. | Tidak (path lokal) |
| `JWT_SECRET` | `apps/api/.env` | Validasi sesi login pengguna sebelum memuat `StudioShell` dan `/guide`. | Ya (Key-Only, dilarang tulis value) |
| `PORT` | `apps/api/.env` | Port API lokal Express (default `4000`) yang diproksi oleh Nuxt `/api/*`. | Tidak |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam)
1. **Tidak Boleh Memaksa (Zero Nagging)**: Begitu pengguna menekan **Lewati**, tombol `X`, klik luar modal, atau tombol `Esc` pada Welcome Modal, status langsung dikunci sebagai `skipped` untuk akun tersebut dan tidak akan muncul otomatis lagi kecuali pengguna sendiri menekan **Ulangi Tur Pengenalan**.
2. **Panduan Harus Jujur Terhadap Kode Aktual**: Setiap kode error di Pusat Solusi wajib benar-benar ada di kode backend (`apps/api/src/`), dan Live Checklist wajib membaca kondisi asli akun secara real-time, bukan centang palsu.
3. **Request Latar Belakang Tidak Boleh Memicu Pop-Up Error**: Panggilan badge/checklist diam-diam wajib menggunakan `{ silent: true }` agar tidak membuat pill error merah muncul saat transisi halaman.

### 4B. Kontrak Endpoint Read-Only yang Dikonsumsi `/guide`

| Endpoint | Method | Parameter / Opsi | Contoh Respon Ringkas (`200 OK`) |
| :--- | :---: | :--- | :--- |
| `/api/system/doctor` | `GET` | `{ silent: true }` | `{ "success": true, "data": { "ffmpeg": { "available": true, "version": "8.1.2" }, "ffprobe": { "available": true } } }` |
| `/api/api-keys` | `GET` | `{ silent: true }` | `{ "success": true, "data": [{ "id": "key_1", "role": "brain", "isActive": true }] }` |
| `/api/campaigns` | `GET` | `{ silent: true }` | `{ "success": true, "data": [{ "id": "camp_1", "title": "Promo Q4" }] }` |
| `/api/music-studio/projects` | `GET` | `{ silent: true }` | `{ "success": true, "data": [] }` |

### 4C. Keamanan & Privasi Per-Menu
- **Auth Guard Penuh**: Rute `/guide` terlindungi otomatis oleh middleware global `apps/web/middleware/auth.global.ts` sehingga pengunjung belum login langsung diarahkan ke `/login`.
- **Zero Secret Storage**: `localStorage` hanya menyimpan boolean/enum status tur (`pending`/`completed`/`skipped`) dan pola rute statis (misal `/campaigns`), tidak pernah menyimpan token JWT, API Key, maupun isi brief.
- **Anti-Loop Auth**: `useOnboardingStore.reportRuntimeError()` mengecualikan HTTP `401`, `UNAUTHORIZED`, `INVALID_SESSION`, dan `INVALID_CREDENTIALS` agar tidak berbenturan dengan mekanisme login.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Elemen target `data-tour` belum ada di layar (misal halaman masih kosong) | Kotak tur bisa salah tempat atau macet | Kartu tur tetap tampil rapi di bagian bawah/tengah layar | `GuidedTourModal.vue` mengecek `document.querySelector()` & `rect.width >= 8`; bila gagal `spotlightRect = null` -> fallback CSS fixed card. |
| Layar HP sempit (`390px`) saat membuka dropdown `Panduan (?)` | Menu dropdown bisa terpotong ke kiri layar | Dropdown muncul penuh simetris dengan margin kiri-kanan 16px | Class responsif `fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:w-72` di `StudioShell.vue`. |
| User memilih Workcase yang rutenya sama dengan halaman saat ini | Klik kartu Workcase tidak menyalakan tur karena URL tidak berubah | Tur rute langsung menyala seketika | `GuidedTourModal.vue` membandingkan `normalizeStudioRoute(route.path)` dengan `startRoute` sebelum `router.push()`. |
| User ganti tema (`editing-room` -> `creator-tactile`) saat tur aktif | Bingkai sorotan bergeser karena sidebar pindah ke atas | Bingkai sorotan otomatis mengukur ulang dan pindah ke posisi baru | Watcher `themeStore.current` pada `GuidedTourModal.vue` memicu `scheduleMeasure(true)`. |
| User logout lalu login dengan akun berbeda di browser yang sama | Status skip akun A mencemari akun B | Setiap akun memiliki progres tur sendiri | Kunci `localStorage` menyertakan `userId` (`clip_studio_onboarding_v1:<userId>`) dan `resetSessionOnly()` saat logout. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Panduan Interaktif & Contextual Troubleshooter | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Welcome Modal terus muncul ulang setiap refresh meski sudah klik Lewati | kode: LOCALSTORAGE_BLOCKED | dampak: rendah
  cek: log: Browser DevTools Console (Application > Local Storage) | file: apps/web/stores/onboarding.ts
  sql: SELECT id, email, role FROM users WHERE id = ?
  penyebab: Browser dalam mode Private/Incognito ketat atau ekstensi memblokir penyimpanan localStorage
  solusi: Izinkan localStorage untuk localhost:3000 pada pengaturan browser, lalu klik Lewati sekali lagi
  terkait: UC-01, FN-02
- id: TS-02 | gejala: Checklist Live di /guide menampilkan 0/5 Siap atau gagal memuat status | kode: NETWORK_ERROR | dampak: sedang
  cek: log: Terminal npm run dev (API port 4000) | file: apps/web/pages/guide/index.vue
  sql: SELECT COUNT(*) AS total_active_keys FROM api_keys WHERE is_active = 1
  penyebab: Server Express lokal belum berjalan atau sesi cookie telah habis
  solusi: Pastikan npm run dev berjalan normal di terminal, segarkan halaman, atau login ulang
  terkait: UC-03, FN-04
- id: TS-03 | gejala: Kode error baru dari backend tidak muncul solusinya di Laci Troubleshooting | kode: UNMAPPED_ERROR_CODE | dampak: rendah
  cek: log: Output test m25c.guide-catalog-and-registry.test.ts | file: apps/web/data/studio-guides.ts
  sql: SELECT id, code, category FROM master_presets WHERE is_active = 1 LIMIT 20
  penyebab: Kode error backend baru belum didaftarkan pada TROUBLESHOOT_CATALOG
  solusi: Tambahkan kode error tersebut ke TROUBLESHOOT_CATALOG di apps/web/data/studio-guides.ts lalu jalankan Vitest m25c
  terkait: UC-04, FN-01
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID | Skenario Uji | Input Data Uji | Hasil Tampilan Layar (UI) | Hasil Akhir Penyimpanan / Sistem |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | User baru klik **Lewati** pada Welcome Modal | `localStorage` kosong + klik `welcome-skip-btn` | Modal tertutup seketika; saat reload tidak muncul kembali. | `clip_studio_onboarding_v1:<userId>` berisi `welcomeStatus: "skipped"`. |
| **TC-02** | Menjalankan tur dari tombol `Panduan (?)` pada rute dinamis | Buka `/campaigns/:id/studio` -> klik `Panduan (?)` -> `Mulai Tur Halaman Ini` | Bingkai sorotan mengarah ke blok Brief -> Media -> Target Matrix -> Riwayat Batch. | `completedRoutes` menyimpan `"/campaigns/:id/studio"`. |
| **TC-03** | Live Checklist `/guide` pada akun produksi lokal | Login akun `arif@gmail.studio` -> buka `/guide` | Indikator FFmpeg, Kunci AI BYOK, dan Campaign otomatis berbadge `SIAP` sesuai data nyata. | 0 mutasi tabel SQLite (murni `GET` read-only). |
| **TC-04** | Tangkap error operasional ke Trouble Helper | Panggil aksi yang memicu `BYOK_KEY_REQUIRED` atau `AI_VISUAL_FORBIDDEN_BY_BRIEF` | Pill merah muncul di pojok bawah -> klik membuka Drawer dengan langkah perbaikan + tombol 1-klik. | `lastRuntimeError` tercatat di Pinia store; `401` tidak memicu pill. |
| **TC-05** | Verifikasi integritas katalog & zero em-dash via Vitest | `npx --workspace=@clip/api vitest run src/__tests__/m25c.guide-catalog-and-registry.test.ts` | 4/4 pengujian lulus hijau. | 13 rute tercakup, seluruh kode error valid di backend, 0 em-dash, versi `v2.9.0-M25C`. |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah tutorial ini mengganggu pengguna lama yang sudah hafal cara pakai studio?**
   Tidak. Pengguna cukup menekan tombol **Lewati, Saya Sudah Paham** satu kali, dan Welcome Modal tidak akan muncul otomatis lagi. Jika suatu saat butuh bantuan, tombol **Panduan (?)** tetap tersedia rapi di pojok kanan atas.
2. **Apakah fitur panduan dan troubleshooter ini memakan kuota AI atau biaya tambahan?**
   Sama sekali tidak (`\$0`). Seluruh tur, 4 alur workcase, dan 16 panduan troubleshooting berjalan 100% lokal di browser tanpa satu pun panggilan API AI.
3. **Apa bedanya `/guide` di dalam aplikasi dengan portal `documentasi-projects`?**
   Menu `/guide` ditujukan untuk **pengguna akhir (kreator/clipper)** agar cepat mengoperasikan studio dan menyelesaikan kendala saat bekerja. Sedangkan `documentasi-projects` adalah **portal dokumentasi teknis dan manajemen proyek** (arsitektur, tabel DB, changelog, diagram Archify/UML) yang dikelola terpisah mengikuti standar V3 di repositori tersebut.
4. **Bagaimana jika saya ingin mengulang tur dari awal?**
   Klik **Panduan (?) -> Ulangi Tur Pengenalan Awal** di header, atau buka menu `/guide` lalu klik **Ulangi Tur Pengenalan** / **Reset Progres Tur Saya**.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-12-06 | `HEAD` | AhmadArifff | `M25C` | Rilis awal In-App Interactive Guide (`/guide` 4 tab), Welcome Modal + tombol Skip persisten per `user.id`, tombol `Panduan (?)` lintas 3 tema, Spotlight Tur 13 rute, Contextual Trouble Helper Drawer terhubung ke `useApi.ts`, dan pembaruan Capability Registry `v2.9.0-M25C`. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (Anti-Halusinasi)

### 9A. Matriks Keterlacakan 1-per-1 UI -> Handler -> State/API

| Elemen UI / Selector | Handler / Komponen | Endpoint / Store | Dampak State / Penyimpanan |
| :--- | :--- | :--- | :--- |
| `[data-tour="header-help-btn"]` | `StudioShell.vue` (`helpMenuOpen`) | Lokal UI popover | Membuka 4 pintasan: Tur Halaman Ini, Laci Solusi, `/guide`, Ulangi Welcome. |
| `[data-testid="welcome-skip-btn"]` | `GuidedTourModal.vue` -> `onboarding.skipWelcome()` | `useOnboardingStore` | Menulis `welcomeStatus: 'skipped'` ke `localStorage` per `user.id`. |
| `[data-testid="welcome-start-tour-btn"]` | `GuidedTourModal.vue` -> `onboarding.startWelcomeTour()` | `useOnboardingStore` | Memuat 5 langkah `WELCOME_TOUR_STEPS` & mengaktifkan spotlight. |
| Tab 1 Live Checklist (`guide/index.vue`) | `loadLiveReadiness()` | `GET /api/system/doctor`, `/api/api-keys`, `/api/campaigns`, `/api/music-studio/projects` (`silent: true`) | Memperbarui 5 indikator kesiapan live tanpa mutasi DB. |
| Tombol **Mulai Tur di Menu Ini** (`guide/index.vue`) | `launchTourOnRoute(tut)` | `onboarding.queueRouteTour()` -> `router.push()` -> `consumePendingTour()` | Berpindah ke rute tujuan lalu otomatis membuka tur halaman tersebut. |
| Pill Error Pojok Bawah (`TroubleHelperDrawer.vue`) | `useApi.ts` -> `notifyTroubleHelper()` -> `onboarding.reportRuntimeError()` | `findTroubleshootByError()` | Mencocokkan `ApiClientError.code` terhadap 16 entri solusi nyata backend. |

### 9B. Simulasi Flow Testing dengan Ilustrasi Data Kasar

- **Kondisi Awal**: User `usr_demo_01` baru login ke `/campaigns`, belum memiliki kunci API Brain, dan `localStorage` masih kosong.
- **Input Kasar**:
  1. Klik `Lewati, Saya Sudah Paham` pada Welcome Modal -> layar bebas modal, `localStorage["clip_studio_onboarding_v1:usr_demo_01"]` tersimpan `welcomeStatus: "skipped"`.
  2. Buka `/campaigns/camp_01/studio`, lalu coba jalankan aksi yang mengembalikan HTTP `400` `{"success":false,"error":{"code":"BYOK_KEY_REQUIRED","message":"Kunci API AI belum aktif."}}`.
- **Layar Sesudah**:
  - Pojok kanan bawah menampilkan pill merah *"Kunci API AI atau STT Belum Terpasang / Tidak Aktif"* dengan kode `BYOK_KEY_REQUIRED`.
  - Klik **Lihat Cara Perbaiki** -> `TroubleHelperDrawer` terbuka otomatis menyorot `TS-API-KEY` beserta 3 langkah perbaikan dan tombol **Buka Brankas API Keys** (`/settings/api-keys`).
- **Database Sesudah**: 0 baris diubah pada SQLite; tidak ada side-effect terhadap data campaign.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Fitur Mirip | Menu `/guide` (`M25C`) | Menu `/capabilities` (`M23A`) | Panel `System Doctor` (`/settings/api-keys`) |
| :--- | :--- | :--- | :--- |
| **Fokus Utama** | Membimbing **pengguna** cara memakai fitur, alur workcase, dan memperbaiki error operasional. | Membandingkan syarat **dokumen brief** melawan kapabilitas aplikasi untuk backlog upgrade developer. | Memeriksa kesehatan teknis **binary lokal** (FFmpeg, FFprobe, SQLite WAL, font, kapasitas disk). |
| **Scope Guard** | **Menangani**: Tur UI interaktif, workcase playbook, checklist live read-only, dan laci troubleshooting error. **Tidak Menangani**: Perubahan konfigurasi kunci API, pembersihan disk, atau pengelolaan backlog fitur. | Mengelola tabel `system_feature_insights` dan ekspor blueprint milestone. | Menguji binary lokal dan membersihkan `storage/temp/`. |

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..04`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `normalizeStudioRoute` & `findTroubleshootByError` (`apps/web/data/studio-guides.ts`) | `OPEN` | Fungsi murni TypeScript tanpa dependensi Vue/Nuxt; menormalisasi rute dinamis dan memetakan kode error nyata backend. |
| **FN-02** | `useOnboardingStore` (`apps/web/stores/onboarding.ts`) | `OPEN` | Mengelola persistensi `localStorage` terisolasi per `user.id`, state tur, dan penangkapan error non-auth. |
| **FN-03** | `apiRequest` (`apps/web/composables/useApi.ts`) | `SHARED` | Wrapper fetch terpusat; mendukung `{ silent?: boolean }`, melapor ke Trouble Helper tanpa mengubah kontrak `throw ApiClientError`. |
| **FN-04** | `loadSystemCapabilitySnapshot` (`apps/api/src/services/system-capability-registry.ts`) | `SHARED` | Mengindeks `.agents/menu-docs/README.md` dan manifest engine `v2.9.0-M25C`. |

### 11B. Sequence Diagram (`sequenceDiagram`)

```mermaid
sequenceDiagram
    participant U as Kreator
    participant S as StudioShell.vue
    participant A as useApi.ts
    participant O as useOnboardingStore
    participant D as TroubleHelperDrawer.vue

    U->>S: Klik aksi di halaman Studio
    S->>A: apiRequest('/api/...', init)
    A-->>O: reportRuntimeError(code, msg, status) [jika !silent & !=401]
    A-->>S: throw ApiClientError (tetap kompatibel catch lokal)
    O->>D: errorPillVisible = true (cocokkan TS-xx)
    U->>D: Klik "Lihat Cara Perbaiki"
    D->>U: Tampilkan penyebab awam + langkah + tombol 1-klik
```

### 11C. State Machine Tur Onboarding (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> Pending: Login pertama kali (localStorage kosong)
    Pending --> WelcomeOpen: StudioShell.hydrate(userId)
    WelcomeOpen --> Skipped: Klik Lewati / Esc / Klik Backdrop
    WelcomeOpen --> TourRunning: Klik Mulai Tur Pengenalan
    TourRunning --> Completed: Klik Selesai pada langkah terakhir
    TourRunning --> Skipped: Klik Lewati Tur (jika mode welcome)
    Skipped --> TourRunning: Klik Panduan (?) -> Mulai Tur Halaman Ini
    Completed --> TourRunning: Klik Panduan (?) -> Mulai Tur / Ulangi
    Skipped --> WelcomeOpen: Klik Ulangi Tur Pengenalan di /guide
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-001** | 2026-12-06 | `useApi.ts` (`FN-03`, `SHARED`) | Menambahkan parameter opsional `{ silent?: boolean }` (default `false`, 100% backward-compatible) agar request latar belakang badge/checklist tidak memicu pop-up Trouble Helper. | Disetujui dalam Review Task `M25C` (2026-12-06) |

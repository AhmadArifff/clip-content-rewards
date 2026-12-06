---
id: "master-presets-doctor"
title: "Master Presets Dinamis (41 Presets) & System Doctor"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/settings/presets"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["master-data", "presets", "system-doctor", "ffmpeg", "sfx-engine", "sqlite-wal"]
database_tables:
  - "master_presets"
  - "target_profiles"
  - "render_jobs"
shared_dependencies:
  - "doctor.service.ts"
  - "DoctorPanel.vue"
  - "preset.service.ts"
  - "sfx-engine.service.ts"
cross_menu_links:
  - "byok-api-keys"
  - "ai-video-generator"
  - "prompt-reeditor-versioning"
  - "maintenance-dan-retensi"
---

# Master Presets Dinamis (41 Presets) & System Doctor

> **Informasi Modul**: Route: `/settings/presets` & `/api/system/doctor` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Menyediakan manajemen data master dinamis lintas kategori (negara, rentang usia, gaya editing, tipe hook, tingkat kontroversi, mode framing 9:16 termasuk `auto_face_track`, kebijakan retensi, serta chip prompt cepat lapangan termasuk preset SFX) bersama panel diagnostik kesehatan perangkat lokal (*System Doctor*).
2. **Alur & Mesin Utama**: Seluruh **41 preset bawaan** disimpan di tabel `master_presets` dan profil reusable di `target_profiles` (nol data hardcode), sementara `doctorService` memeriksa binary `ffmpeg`/`ffprobe` via `spawn(..., { shell: false })`, mode SQLite WAL, font subtitle, kesiapan `sfxEngine` (`$0` DSP / opsional `earshot`), dan rincian pemakaian folder `storage/`.
3. **Dampak Nyata**: Kreator dapat langsung menambah tombol cepat favoritnya (seperti *"Mute Audio Asli 0%"*, *"Tambah SFX Whoosh"*, atau *"Kecilkan Audio 15%"*) tanpa mengubah kode, sekaligus mendeteksi kendala perangkat lokal dan membersihkan cache sementara sebelum render batch.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan **lemari bahan baku + panel cek kesehatan mesin bengkel** Anda. Di halaman **Master Preset**, semua pilihan dropdown yang muncul di Studio (daftar negara, rentang umur, gaya potong, sampai tombol cepat revisi prompt) dikelola di satu tempat agar bisa ditambah, dimatikan, atau disesuaikan kapan saja. Sementara **System Doctor** bertugas mengecek apakah mesin video (`FFmpeg`), font subtitle, efek suara bawaan, dan ruang hard disk Anda dalam keadaan sehat sebelum kerja berat dimulai.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Master Preset & Profil Audiens + System Doctor | route: /settings/presets | layout: split-2col
header: breadcrumb: Pengaturan > Master Preset | title: Master Preset & Profil Audiens | subtitle: Kelola daftar negara, rentang usia, gaya potong, dan perintah cepat lapangan secara dinamis | badge: 41 Preset Dinamis
tabs: Preset Prompt Lapangan (aktif) | Negara | Usia | Gaya Editing | Tipe Hook | Kontroversi | Framing 9:16 | Kebijakan Retensi
buttons:
  - primary | Simpan Preset Baru | #btn-save-preset | Menyimpan baris preset baru ke tabel master_presets
  - secondary | Aktif / Nonaktif | .btn-toggle-preset | Mengubah visibilitas preset di Studio tanpa menghapus permanen
  - secondary | Periksa Ulang Doctor | #btn-refresh-doctor | Memindai ulang binary FFmpeg/FFprobe, SFX Engine, SQLite WAL, dan disk lokal
  - secondary | Bersihkan File Sementara | #btn-cleanup-temp | Menghapus isi storage/temp/ secara aman (terkunci 409 saat render aktif)
panels:
  - col: full | title: System Doctor (Komponen Reusable di /settings/api-keys) | kind: kv | items: FFmpeg 8.1.2, FFprobe, SQLite WAL, Font Windows/Bundled, SFX Engine 6 Preset, Rincian Storage (Uploads/Renders/Temp/DB) | desc: Panel diagnostik lokal adaptif 3 tema
  - col: left | title: Form Tambah Master Preset | kind: text | items: Kategori, Kode Slug, Label Bahasa Indonesia, Urutan, Instruksi Prompt / Config JSON | desc: Membuat tombol cepat atau opsi dropdown baru secara dinamis
  - col: right | title: Daftar Preset Aktif Per Kategori | kind: list | items: Label, Kode Monospace, Badge Status Aktif/Nonaktif, Aksi Toggle & Hapus | desc: Menampilkan seluruh preset pada tab kategori terpilih
form: Kategori (select, wajib) | Kode Unik (text, wajib) | Label Tampilan (text, wajib) | Instruksi Prompt / Konfigurasi (textarea)
toasts:
  - success | "Preset baru berhasil disimpan." | Muncul setelah HTTP 201 & daftar preset auto-refresh
  - error | "Kode preset pada kategori ini sudah digunakan." | HTTP 409 | TS-02
  - error | "Pembersihan ditunda karena ada proses render sedang berjalan." | HTTP 409 | TS-03
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Master Presets Dinamis & System Doctor
actors:
  - id: creator | label: Kreator / Admin Studio | type: person | side: left | role: Pengelola Preset & Kesehatan Mesin
  - id: sqlite | label: SQLite WAL (master_presets & render_jobs) | type: system | side: right | role: Data Master & Pemulihan Job
  - id: osbin | label: OS Lokal (FFmpeg, FFprobe, Disk & SFX) | type: system | side: right | role: Pemeriksaan Binary & Cleanup Temp
usecases:
  - id: UC-01 | label: Periksa Kesehatan Perangkat (System Doctor) | summary: Memindai FFmpeg, FFprobe, SQLite WAL, font subtitle, SFX Engine, dan kapasitas disk
  - id: UC-02 | label: Kelola Master Presets Dinamis (CRUD) | summary: Menambah, menyaring, menonaktifkan, atau menghapus preset lintas 8 kategori
  - id: UC-03 | label: Bersihkan File Sementara (storage/temp) | summary: Membebaskan ruang disk sementara dengan proteksi kunci render aktif
  - id: UC-04 | label: Pemulihan Otomatis Zombie Render Job | summary: Menandai antrean yang terhenti saat komputer restart paksa agar dapat diulang aman
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - UC-01 -> osbin : spawn('ffmpeg'/'ffprobe', ['-version']) & stat storage
  - UC-01 -> sqlite : Cek PRAGMA journal_mode & jumlah preset/key
  - UC-02 -> sqlite : CRUD master_presets & target_profiles
  - UC-03 -> osbin : Hapus isi storage/temp/ setelah cek lock render_jobs
  - UC-04 -> sqlite : Startup recovery status processing -> failed
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Membuka `/settings/api-keys` atau `/guide` (Live Checklist). | 1. Sistem memanggil `GET /api/system/doctor`.<br>2. Server memeriksa `ffmpeg`, `ffprobe`, SQLite WAL, font lokal, status `sfxEngine`, dan ukuran folder `storage/`.<br>3. Layar menampilkan badge **Siap Produksi** atau **Perlu Perhatian**. | Jika FFmpeg tidak ada di PATH, status berubah `Perlu Perhatian` beserta petunjuk perbaikan. | Kreator mengetahui kondisi riil perangkat lokal. |
| **UC-02** | Kreator | Membuka `/settings/presets`. | 1. Memilih tab kategori (misal *Preset Prompt Lapangan*).<br>2. Mengisi kode unik, label Bahasa Indonesia, dan isi instruksi lalu klik **Simpan Preset Baru**.<br>3. Preset baru langsung aktif di halaman Studio & Clip Re-Editor. | Jika pasangan `(category, code)` sudah ada, sistem menolak dengan pesan ramah (`409 PRESET_DUPLICATE`). | Tabel `master_presets` bertambah atau status `is_active` berubah. |
| **UC-03** | Kreator | Folder sementara `storage/temp/` mulai membesar. | 1. Klik **Bersihkan File Sementara** di `DoctorPanel.vue`.<br>2. Backend mengecek apakah ada `render_jobs` berstatus `processing`.<br>3. Bila aman, seluruh berkas sementara dihapus dan ruang terbebaskan dilaporkan. | Jika render sedang aktif, aksi ditolak `409 RENDER_IN_PROGRESS` agar video tidak korup. | Folder `storage/temp/` bersih dan kapasitas disk diperbarui. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Buka /settings/presets atau Refresh Doctor"] --> B["GET /api/presets & GET /api/system/doctor"]
  B --> C["Probe FFmpeg/FFprobe (spawn shell:false) + Cek SFX Engine + Query SQLite"]
  C --> D["Render Slicing Sesuai Tema Aktif (3 Variasi UI)"]
  D --> E["CRUD Preset -> Simpan ke master_presets"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Page & Component**: `apps/web/pages/settings/presets.vue`, `apps/web/components/studio/DoctorPanel.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`CreateMasterPresetInputSchema`, `UpdateMasterPresetInputSchema`, `CreateTargetProfileInputSchema`)
- **Backend Routes & Controllers**: `apps/api/src/routes/preset.routes.ts`, `apps/api/src/routes/system.routes.ts`, `apps/api/src/controllers/preset.controller.ts`
- **Backend Services & Seed**: `apps/api/src/services/preset.service.ts`, `apps/api/src/services/doctor.service.ts`, `apps/api/src/services/media/sfx-engine.service.ts`, `apps/api/prisma/seed.ts`
- **Repository**: `apps/api/src/repositories/preset.repository.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `master_presets` | `category`, `code`, `label_id`, `config_json`, `sort_order`, `is_active` | `SELECT` / `INSERT` / `UPDATE` / `DELETE` | **Core Flow** | Manajemen **41 preset dinamis** (negara, usia, gaya, hook, kontroversi, framing `auto_face_track`, retensi, 11 preset prompt lapangan termasuk SFX) |
| `target_profiles` | `user_id`, `profile_name`, `target_config_json`, `is_default` | `SELECT` / `INSERT` / `DELETE` | **Core Flow** | Profil target audiens reusable multi-akun |
| `render_jobs` | `status`, `stage_label`, `error_message` | `SELECT` / `UPDATE` | **Startup Recovery & Guard 409** | Pemulihan zombie job saat restart & pengecekan kunci sebelum cleanup temp |
| `storage/` | `uploads/`, `renders/`, `temp/`, `cache/sfx/` | `STAT` / `DELETE (temp only)` | **Core Flow** | Pelaporan rincian kapasitas disk di System Doctor & pembersihan aman `storage/temp/` |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `FFMPEG_PATH` | `.env` (root) | Lokasi binary FFmpeg `8.1.2` lokal yang dipindai System Doctor. | Tidak |
| `FFPROBE_PATH` | `.env` (root) | Lokasi binary FFprobe lokal untuk inspeksi media. | Tidak |
| `MAX_RENDER_CONCURRENCY` | `.env` (root) | Batas proses render paralel (`1..2`) yang ditampilkan di kartu Runtime Doctor. | Tidak |
| `DATABASE_URL` | `.env` (root) | Path file SQLite WAL yang diukur ukurannya oleh System Doctor. | Tidak |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Zero Hardcoded Master Data**: 41 preset awal di-seed melalui `prisma/seed.ts` memakai `upsert` idempoten (termasuk `auto_face_track` M13, `retention_policy` M18, serta `add_sfx_whoosh_hook` & `disable_sfx` M25A).
2. **Keamanan Eksekusi Binary**: Pemeriksaan `ffmpeg` dan `ffprobe` wajib memakai `spawn(bin, ['-version'], { shell: false })` dengan timeout 5 detik (nol shell injection).
3. **Unik Kategori + Kode**: Duplikasi pasangan `(category, code)` ditolak secara bersih dengan HTTP `409 PRESET_DUPLICATE`.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request / Query | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/system/doctor` | `GET` | *(tanpa parameter)* | `{ "success": true, "data": { "overallStatus": "healthy", "ffmpeg": { "available": true, "versionLine": "ffmpeg version 8.1.2..." }, "database": { "walMode": "wal", "masterPresetCount": 41 }, "sfxEngine": { "builtinReady": true, "builtinPresetCount": 6 } } }` |
| `/api/system/cleanup-temp` | `POST` | *(tanpa body)* | `200 OK` `{ "freedBytes": 12450000, "deletedFiles": 12 }` atau `409 RENDER_IN_PROGRESS` |
| `/api/presets` | `GET` | `?category=prompt_preset&active=true` | `{ "success": true, "data": [{ "id": "...", "code": "add_sfx_whoosh_hook", "labelId": "Tambah SFX Transisi Whoosh & Hook Pop ($0)", "isActive": true }] }` |
| `/api/presets` | `POST` | `{ "category": "prompt_preset", "code": "duck_audio_10", "labelId": "Kecilkan Audio 10%", "config": { "promptText": "..." } }` | `201 Created` atau `409 PRESET_DUPLICATE` |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/presets/*`, `/api/target-profiles/*`, dan `/api/system/*` dilindungi `requireAuth`.
- Pembersihan file sementara (`cleanup-temp`) menggunakan path absolut tervalidasi di dalam `storage/temp/` (*path traversal guard*) dan tidak pernah menyentuh `uploads/` maupun `renders/`.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| FFmpeg belum terpasang di PATH perangkat baru | Proses render gagal tanpa sebab jelas | System Doctor menandai `Perlu Perhatian` dan memberi pesan binary tidak ditemukan | `doctorService.runCheck()` menangkap `ENOENT` dari `spawn` dan mengatur `overallStatus = 'warning'`. |
| Duplikasi kode preset saat tambah manual | Error unik database mentah muncul ke layar | Sistem menolak dengan pesan ramah Bahasa Indonesia | `presetService.createPreset()` mengecek unique `(category, code)` dan mengembalikan `409 PRESET_DUPLICATE`. |
| Laptop restart paksa saat job render berjalan | Antrean terjebak selamanya di status `processing` | Job macet otomatis dipulihkan saat server menyala kembali | `initDatabaseAndRecoverJobs()` mengubah job `processing` tertinggal menjadi `failed` dengan alasan jelas agar bisa di-retry. |
| User menekan Bersihkan File Sementara saat render berlangsung | Potensi file temp yang sedang dipakai FFmpeg terhapus di tengah jalan | Tombol ditolak sementara hingga render selesai | Cek `render_jobs` berstatus `processing` -> kembalikan `409 RENDER_IN_PROGRESS`. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Master Presets Dinamis & System Doctor | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: System Doctor menampilkan status Perlu Perhatian pada FFmpeg / FFprobe | kode: FFMPEG_NOT_FOUND | dampak: tinggi
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/doctor.service.ts
  sql: SELECT COUNT(*) AS total_presets FROM master_presets WHERE is_active = 1
  penyebab: Binary ffmpeg atau ffprobe belum masuk PATH Windows atau FFMPEG_PATH di .env salah
  solusi: Pastikan perintah ffmpeg -version berjalan di terminal atau atur path absolut pada variabel FFMPEG_PATH di .env
  terkait: UC-01, FN-01
- id: TS-02 | gejala: Gagal menyimpan preset baru dengan pesan kode sudah digunakan | kode: PRESET_DUPLICATE | dampak: rendah
  cek: log: response HTTP 409 di Network tab | file: apps/api/src/services/preset.service.ts
  sql: SELECT id, category, code, label_id, is_active FROM master_presets WHERE category = ? ORDER BY sort_order ASC
  penyebab: Kombinasi category dan code sudah ada di tabel master_presets (mungkin dalam status nonaktif)
  solusi: Aktifkan kembali preset lama yang berstatus nonaktif atau gunakan kode slug baru yang unik
  terkait: UC-02, FN-02
- id: TS-03 | gejala: Gagal membersihkan file sementara dengan kode RENDER_IN_PROGRESS | kode: RENDER_IN_PROGRESS | dampak: sedang
  cek: log: panel antrean batch atau terminal API :4000 | file: apps/api/src/services/doctor.service.ts
  sql: SELECT id, job_type, status, stage_label, created_at FROM render_jobs WHERE status IN ('queued', 'processing') ORDER BY created_at DESC LIMIT 10
  penyebab: Masih terdapat pekerjaan render FFmpeg yang sedang berjalan di antrean lokal
  solusi: Tunggu hingga render selesai lalu jalankan ulang tombol Bersihkan File Sementara
  terkait: UC-03, FN-03
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Cek System Doctor | `GET /api/system/doctor` | Badge `Siap Produksi`, FFmpeg `8.1.2`, SQLite `WAL`, & `sfxEngine` terdeteksi | `ffmpeg.available: true`, `database.walMode: "wal"`, `sfxEngine.builtinPresetCount: 6` |
| `TC-02` | Tambah & Toggle Preset Prompt Lapangan | Kategori `prompt_preset`, kode `duck_10`, label `"Kecilkan Audio 10%"` | Preset langsung tampil di daftar & bisa di-toggle aktif/nonaktif | Baris baru tersimpan di `master_presets`, duplikat ditolak `409` |
| `TC-03` | Cleanup temp saat idle vs render aktif | `POST /api/system/cleanup-temp` | Toast jumlah MB terbebaskan (idle) atau pesan terkunci (render aktif) | `200 OK` saat idle, `409 RENDER_IN_PROGRESS` saat ada job aktif |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah aman menonaktifkan preset bawaan yang jarang dipakai?**
   Aman. Klik tombol `Aktif`/`Nonaktif` agar preset disembunyikan dari dropdown Studio tanpa menghapus datanya secara permanen.
2. **Apakah tombol Bersihkan File Sementara di System Doctor menghapus video hasil jadi saya?**
   Tidak. Tombol tersebut hanya menghapus file sementara di `storage/temp/` dan tidak pernah menyentuh folder `storage/renders/` (video jadi) maupun `storage/uploads/` (video mentah).
3. **Kenapa SFX Engine di System Doctor sudah hijau walau saya tidak memasang software tambahan?**
   Karena studio membawa mesin sintesis efek suara DSP stereo 48kHz (`$0` CPU lokal) berisi 6 preset bawaan yang langsung berfungsi tanpa instalasi tambahan.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-26 | `59d5d90` | AhmadArifff | **M4** | Implementasi awal CRUD `master_presets`, API `target_profiles`, seed 37 preset bawaan, dan System Doctor 3 tema. |
| 2026-11-27 | `HEAD` | AhmadArifff | **M9** | Penambahan rincian pemakaian storage (`uploads`/`renders`/`temp`/`db`) dan tombol aman `POST /api/system/cleanup-temp` dengan guard `409`. |
| 2026-11-28 | `HEAD` | AhmadArifff | **M13 & M18** | Penambahan preset ke-38 `auto_face_track` (framing) dan ke-39 `retention_policy` di seed `master_presets`. |
| 2026-12-06 | `be71bdc` | AhmadArifff | **M25A** | Penambahan 2 preset prompt SFX (`add_sfx_whoosh_hook`, `disable_sfx` -> total 41 presets) serta indikator `sfxEngine` pada `DoctorPanel.vue`. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (*Filter, Form & Toggle*)

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Panel System Doctor & Tombol Periksa Ulang**<br>`apps/web/components/studio/DoctorPanel.vue` | `apiRequest('/api/system/doctor')` | `GET /api/system/doctor` | `systemRouter` -> `doctorService.runCheck` -> `getSfxEngineStatus` | `master_presets`, `api_keys`, `storage/` (`SELECT`/`STAT`) |
| **2** | **Tombol Bersihkan File Sementara**<br>`apps/web/components/studio/DoctorPanel.vue` | `apiRequest('/api/system/cleanup-temp')` | `POST /api/system/cleanup-temp` | `systemRouter` -> `doctorService.cleanupTemp` | `render_jobs` (`SELECT`), `storage/temp/` (`DELETE`) |
| **3** | **Form Tambah Preset Dinamis**<br>`apps/web/pages/settings/presets.vue` | `apiRequest('/api/presets')` | `POST /api/presets` | `presetController.createPreset` -> `presetService.createPreset` -> `presetRepository.createMasterPreset` | `master_presets` (`INSERT`) |
| **4** | **Tombol Toggle Aktif & Hapus Preset**<br>`apps/web/pages/settings/presets.vue` | `apiRequest('/api/presets/:id')` | `PATCH /api/presets/:id`, `DELETE /api/presets/:id` | `presetController` -> `presetService` -> `presetRepository` | `master_presets` (`UPDATE` / `DELETE`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Tambah & Toggle Preset Prompt Lapangan
- **Kondisi Awal di Layar:** Tab `Preset Prompt Lapangan` menampilkan 11 preset bawaan (termasuk *Mute Audio Asli (0%)*, *Kecilkan Audio Asli ke 15%*, dan *Tambah SFX Transisi Whoosh & Hook Pop*).
- **Langkah Uji:**
  1. Buka `/settings/presets`.
  2. Isi Kode `duck_audio_10`, Label `"Kecilkan Audio Asli ke 10%"`, Instruksi Prompt `"Turunkan volume asli ke 10% untuk lagu TikTok"`, klik **`Simpan Preset Baru`**.
  3. Klik tombol **`Aktif`** pada preset baru untuk mengubahnya menjadi **`Nonaktif`**.
- **Hasil UI yang Diharapkan:** Jumlah daftar preset bertambah 1, muncul notifikasi hijau, dan badge tombol berubah status.
- **Hasil DB yang Diharapkan:** Tabel `master_presets` memiliki baris baru dengan `code = 'duck_audio_10'` dan `is_active` berubah `true -> false`.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/settings/presets`) | Yang Berada di Modul LAIN (Jangan Tertukar!) | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Master Presets & Prompt Lapangan** | Pengelolaan CRUD daftar preset (`master_presets`). | Konsumsi preset secara read-only di Campaign Studio (`M6`) dan Prompt Re-Editor (`M8`). | Modul ini mengubah daftar master, bukan menjalankan render video. |
| **Pembersihan Disk** | Pembersihan cepat khusus folder `storage/temp/` di `DoctorPanel.vue`. | Manajemen retensi klip 30 hari, Arsip Ringan MP4, & audit log di `/maintenance` (`M18`). | `DoctorPanel` tidak menghapus video jadi ataupun versi revisi klip. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Pengelolaan master preset dinamis, penyimpanan profil target audiens, serta pemeriksaan kesiapan perangkat lokal & pembersihan temp.
  - **TIDAK MENANGANI:** Eksekusi batch generate, pemotongan video FFmpeg, atau pengarsipan klip di `/maintenance`.

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..03`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `doctorService.runCheck` (`apps/api/src/services/doctor.service.ts`) | `SHARED` | Memeriksa binary `ffmpeg`/`ffprobe` (`shell: false`), WAL mode, font, `sfxEngine`, dan breakdown storage. |
| **FN-02** | `presetService.createPreset` (`apps/api/src/services/preset.service.ts`) | `OPEN` | Validasi Zod + guard duplikasi `(category, code)` (`409 PRESET_DUPLICATE`) sebelum `INSERT` ke `master_presets`. |
| **FN-03** | `doctorService.cleanupTemp` (`apps/api/src/services/doctor.service.ts`) | `SHARED` | Menghapus berkas aman di `storage/temp/` hanya bila `render_jobs` bebas status `processing` (`409` guard). |

### 11B. Sequence Diagram Pembersihan Temp Aman (`sequenceDiagram`)

```mermaid
sequenceDiagram
    participant U as Kreator
    participant D as DoctorPanel.vue
    participant S as doctorService.cleanupTemp
    participant DB as SQLite (render_jobs)
    participant FS as storage/temp/

    U->>D: Klik "Bersihkan File Sementara"
    D->>S: POST /api/system/cleanup-temp
    S->>DB: SELECT COUNT(*) WHERE status = 'processing'
    alt Ada Render Aktif
        S-->>D: HTTP 409 RENDER_IN_PROGRESS
    else Idle (Aman)
        S->>FS: Hapus file tervalidasi dalam storage/temp/
        S-->>D: HTTP 200 { freedBytes, deletedFiles }
    end
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-003** | 2026-12-06 | `doctorService.runCheck` (`FN-01`, `SHARED`) | Menambahkan properti opsional `sfxEngine` pada `DoctorReport` untuk melaporkan status 6 preset DSP `$0` lokal & deteksi opsional CLI `earshot` tanpa memecah kontrak klien lama. | Disetujui pada sprint `M25A` (2026-12-06) |

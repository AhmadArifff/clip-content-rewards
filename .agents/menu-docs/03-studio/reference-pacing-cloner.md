---
id: "reference-pacing-cloner"
title: "Reference Video Pacing Cloner (Style-Only Rhythm & Tempo Extractor)"
project: "clip-content-rewards"
category: "03-studio"
route: "/pacing"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/video-ai-pipeline.html"
tags: ["pacing-cloner", "reelmimic", "scene-detection", "ffmpeg", "bpm", "multi-cut-edl"]
database_tables:
  - "reference_pacing_profiles"
  - "generation_batches"
  - "clip_versions"
shared_dependencies:
  - "pacing-analyzer.service.ts"
  - "edl-director.service.ts"
  - "viral-evaluator.service.ts"
  - "TargetGeneratorPanel.vue"
cross_menu_links:
  - "ai-video-generator"
  - "semantic-music-studio"
  - "viral-score-dan-playbook"
---

# Reference Video Pacing Cloner (Style-Only Rhythm & Tempo Extractor)

> **Informasi Modul**: Route: `/pacing` (Pustaka Ritme Referensi) & `/campaigns/:id/studio` (Dropdown Kloning Ritme pada Target Matrix) | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Memungkinkan kreator mengunggah 1 video viral referensi untuk mengekstrak ritme potongan (*scene cuts*), panjang tiap shot, kurva energi, serta estimasi tempo BPM menjadi profil ritme reusable tanpa pernah menyalin footage atau karakter video referensi (*Style-Only*).
2. **Alur & Data Kunci**: `pacing-analyzer.service.ts` menjalankan FFprobe & FFmpeg `select='gt(scene,0.28)',showinfo` secara lokal (`$0`), mengonversinya menjadi `PacingBlueprintSchema` tervalidasi Zod, langsung menghapus file video referensi sementara, lalu menerapkannya pada `edl-director.service.ts` dan `viral-evaluator.service.ts`.
3. **Dampak Nyata**: Video mentah campaign Anda otomatis dipotong menjadi rangkaian *multi-cut* dinamis lengkap dengan aksen zoom dan sinkronisasi rentang BPM pada Upload Playbook, mengikuti ritme video viral yang telah terbukti menjaga retensi penonton.

> [!NOTE] **Penjelasan Bahasa Awam**
> Anggap menu **Ritme Referensi** seperti **alat pengukur ketukan lagu dan tempo potong editor pro**. Jika Anda melihat video TikTok atau Reels viral yang cara potongnya sangat enak ditonton, Anda cukup unggah video contoh itu sekali. Sistem hanya membaca *angka ritmenya* (detik ke berapa berganti gambar, berapa potongan per menit, berapa BPM), langsung menghapus video contohnya agar tidak memakan memori atau melanggar hak cipta, lalu menerapkan ritme potong tersebut ke video mentah milik Anda sendiri.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Telemetri & Kloning Ritme Referensi | route: /pacing | layout: split-2col
header: breadcrumb: Studio > Kloning Ritme | title: Telemetri & Kloning Ritme Referensi | subtitle: Ekstrak pola panjang shot, frekuensi cut per menit, dan tempo BPM dari video viral referensi tanpa menyalin cuplikan aslinya | badge: Style-Only ($0 Lokal)
buttons:
  - primary | Analisis & Ekstrak Ritme | #btn-analyze-pacing | Mengirim video referensi ke FFmpeg scene detector lalu otomatis menghapus file sementara
  - secondary | Hapus Profil | .btn-delete-pacing | Menghapus profil ritme tersimpan milik pengguna aktif
panels:
  - col: left | title: Form Unggah Video Referensi Viral | kind: text | items: Nama Profil Opsional, Pilih Berkas Video (.mp4/.mov/.mkv/.webm), Info Guardrail Auto-Delete | desc: Menerima 1 video contoh untuk pembacaan pola ritme lokal
  - col: right | title: Pustaka Profil Ritme Tersimpan | kind: list | items: Badge BPM, Jumlah Shot, Cut per Menit, Kurva Energi, Visualisasi Bar Proporsi Panjang Shot, Tombol Hapus | desc: Profil yang langsung tersedia di dropdown Target Matrix Studio Campaign
form: Nama Profil Ritme (text) | File Video Referensi (file .mp4/.mov/.mkv/.webm, wajib)
toasts:
  - success | "Pola ritme berhasil diekstrak & berkas referensi sementara langsung dibersihkan." | Muncul setelah POST 201
  - error | "Berkas bukan video valid atau durasi kurang dari 1 detik." | HTTP 400 | TS-01
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Reference Video Pacing Cloner (/pacing)
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Pengunggah Referensi & Pengguna Profil
  - id: ffmpeg | label: Local FFprobe & FFmpeg Scene Detector | type: system | side: right | role: Deteksi Cut, Durasi Shot & BPM ($0)
  - id: sqlite | label: SQLite (reference_pacing_profiles) | type: system | side: right | role: Simpan Metadata Matematis Ritme
usecases:
  - id: UC-01 | label: Unggah & Ekstrak Ritme Referensi (Style-Only) | summary: Memindai pergantian adegan dan BPM video referensi lalu langsung menghapus file referensinya
  - id: UC-02 | label: Fallback Micro-Zoom untuk Video One-Take | summary: Membentuk ritme zoom halus otomatis jika video contoh tidak memiliki pergantian adegan
  - id: UC-03 | label: Terapkan Profil Ritme di Target Matrix Studio | summary: Menyuntikkan pola potongan multi-cut & BPM Playbook saat generate batch campaign
  - id: UC-04 | label: Hapus Profil Ritme Secara Aman | summary: Menghapus profil dari pustaka tanpa merusak batch lama yang sudah terlanjur dirender
links:
  - creator -> UC-01
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -.extend.-> UC-02
  - UC-01 -> ffmpeg : ffprobe + select='gt(scene,0.28)' + rmSync temp
  - UC-01 -> sqlite : INSERT reference_pacing_profiles
  - UC-03 -> sqlite : SELECT pacing_blueprint_json -> AI Director & Playbook
  - UC-04 -> sqlite : DELETE by id & user_id
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Membuka menu `/pacing`. | 1. Isi nama profil (opsional), pilih file video contoh, klik **Analisis & Ekstrak Ritme**.<br>2. Backend memvalidasi via FFprobe, mengekstrak titik scene cut & estimasi BPM, menyimpan angka matematisnya, lalu menghapus file contoh di `storage/temp/`. | Jika file korup atau `< 1.0 detik`, file langsung dibuang dan mengembalikan `400 INVALID_REFERENCE_VIDEO`. | Kartu profil baru tampil lengkap dengan bar visualisasi shot & BPM; 0 file video referensi tersisa di disk. |
| **UC-03** | Kreator | Sudah memiliki minimal 1 profil ritme dan membuka Studio Campaign. | 1. Memilih profil ritme pada dropdown `#tg-pacing` di Target Matrix.<br>2. Klik Generate Batch -> AI Director memotong video mentah mengikuti proporsi shot profil dan menyinkronkan saran BPM di Upload Playbook. | Jika video referensi aslinya lebih panjang/pendek dari target klip, durasi tiap shot diskalakan proporsional (min `0.45s`, maks 8 cut). | Hasil klip berpola multi-cut sesuai ritme referensi dan Playbook mencantumkan rentang BPM tersinkron. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Upload Video Referensi di /pacing"] --> B["FFprobe + FFmpeg Scene Cut Detection"]
  B --> C["Simpan PacingBlueprint JSON & Auto-Delete File Referensi"]
  C --> D["Pilih Profil Ritme di Target Matrix Studio"]
  D --> E["AI Director -> Multi-Cut EDL Segments + Zoom Punch"]
  E --> F["FFmpeg Concat Render 9:16 + Playbook BPM Tersinkron"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend**: `apps/web/pages/pacing/index.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/components/studio/TargetGeneratorPanel.vue`
- **Backend Routes & Controller**: `apps/api/src/routes/pacing.routes.ts`, `apps/api/src/controllers/pacing.controller.ts`
- **Backend Services & Repo**: `apps/api/src/services/media/pacing-analyzer.service.ts`, `apps/api/src/services/pacing.service.ts`, `apps/api/src/repositories/pacing.repository.ts`, `apps/api/src/services/ai/edl-director.service.ts`, `apps/api/src/services/ai/viral-evaluator.service.ts`, `apps/api/src/workers/render-queue.worker.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `reference_pacing_profiles` | `name`, `source_filename`, `duration_sec`, `shot_count`, `avg_shot_duration_sec`, `cuts_per_minute`, `estimated_bpm`, `energy_curve`, `pacing_blueprint_json` | `INSERT` / `SELECT` / `DELETE` | **Core Flow** | Menyimpan pola ritme reusable per user (hanya metadata matematis, 0 footage) |
| `storage/temp/` | Berkas upload video referensi sementara | `WRITE` -> `DELETE` | **Style-Only Guardrail** | Langsung dihapus di blok `finally` sesaat setelah analisis selesai |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `.env` (root) | Menjalankan analisis `ffprobe` & deteksi scene cut `select='gt(scene,0.28)'` secara lokal (`$0`). | Tidak |
| `DATABASE_URL` | `.env` (root) | Lokasi file SQLite penyimpan `reference_pacing_profiles`. | Tidak |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Style-Only Cloning Guardrail**: Video referensi mentah dihapus otomatis lewat `fs.rmSync(..., { force: true })` pada blok `finally` di `pacing.service.ts` sehingga tidak ada footage/frame/audio pihak ketiga yang disimpan maupun disalin.
2. **One-Take Video Fallback**: Jika video referensi hanya memiliki `< 2` scene cut pada threshold `0.28`, analyzer mencoba threshold `0.14`, dan jika tetap one-take statis akan menyusun ritme *micro-zoom pulse* setiap ~2.2 detik agar tetap menghasilkan variasi gerak yang rapi.
3. **Proporsional Scaling & Clamping**: Saat diterapkan ke video mentah campaign, durasi shot dari referensi diskalakan proporsional ke durasi target klip (minimal `0.45s` per segmen, maksimal 8 cut per klip) agar hasil FFmpeg concat selalu mulus.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/pacing-profiles/analyze` | `POST` | `multipart/form-data` (`video`, `name`) | `201 Created` `{ "id": "...", "shotCount": 6, "cutsPerMinute": 28.5, "estimatedBpm": 124, "energyCurve": "fast_escalating" }` |
| `/api/pacing-profiles` | `GET` | *(cookie sesi)* | `200 OK` daftar seluruh profil milik user |
| `/api/pacing-profiles/:id` | `DELETE` | *(cookie sesi)* | `200 OK` menghapus profil milik user |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/pacing-profiles/*` dilindungi `requireAuth` dan isolasi kepemilikan `findByIdForUser(id, userId)`.
- Pemanggilan FFmpeg/FFprobe menggunakan `spawn(..., { shell: false })` pada path sementara terisolasi `storage/temp/`.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Berkas rusak atau file teks diganti ekstensi `.mp4` | FFmpeg crash atau menyimpan profil rusak | Upload ditolak bersih dengan pesan ramah dan temp langsung dihapus | `ffprobe` verifikasi stream video & durasi `>= 1.0s`; bila gagal kirim `400 INVALID_REFERENCE_VIDEO`. |
| Video referensi one-take (tanpa potongan adegan) | Hasil ekstraksi datar 1 shot saja | Tetap terbentuk pola gerak dinamis otomatis | Fallback threshold `0.14` -> pola *micro-zoom pulse* `1.0x <-> 1.08x/1.14x`. |
| Profil ritme dihapus setelah pernah dipakai batch lama | Batch lama gagal dibuka | Batch dan klip lama tetap berjalan normal | `edl_json` hasil render lama tersimpan mandiri pada `clip_versions`. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Reference Video Pacing Cloner | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Analisis video referensi gagal dengan kode INVALID_REFERENCE_VIDEO atau PACING_ANALYSIS_FAILED | kode: INVALID_REFERENCE_VIDEO | dampak: sedang
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/media/pacing-analyzer.service.ts
  sql: SELECT id, name, duration_sec, shot_count, estimated_bpm, created_at FROM reference_pacing_profiles WHERE user_id = ? ORDER BY created_at DESC LIMIT 10
  penyebab: Berkas yang diunggah bukan video valid, rusak, atau berdurasi kurang dari 1 detik
  solusi: Pastikan file video referensi dapat diputar normal berdurasi minimal 2 detik dalam format MP4/MOV/MKV/WEBM lalu unggah ulang
  terkait: UC-01, FN-01
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / Media yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Analisis video referensi 4-scene (6 detik) | `POST /api/pacing-profiles/analyze` | Kartu profil tampil dengan badge BPM, jumlah shot `>= 3`, & bar visualisasi warna shot | `reference_pacing_profiles` bertambah 1 baris; file sementara di `storage/temp/` terhapus (`0` sisa) |
| `TC-02` | Generate batch dengan `referencePacingId` aktif | Target Matrix memilih profil ritme | Clip Inspector menampilkan `Kloning ritme referensi aktif` & Playbook memuat `(Kloning Ritme Referensi)` | `clip_versions.edl_json` berisi `>= 3` segmen potong; `ffprobe` memverifikasi video `1080x1920` valid |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah video referensi yang saya unggah memakan ruang penyimpanan laptop?**
   Tidak. Begitu data ritme (angka detik potong & BPM) selesai dibaca dalam 2-4 detik, berkas video referensi langsung dihapus otomatis dari folder sementara.
2. **Apakah Kloning Ritme melanggar hak cipta video referensi?**
   Tidak. Fitur ini bersifat *Style-Only*: hanya menyimpan angka durasi antar-cut, kurva energi, dan BPM matematis tanpa menyimpan satu frame gambar maupun detik audio pun dari video referensi.
3. **Apakah butuh API Key AI untuk menganalisis video referensi di `/pacing`?**
   Tidak (`$0`). Seluruh deteksi pergantian adegan dan estimasi tempo berjalan 100% lokal memakai FFmpeg.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-28 | `HEAD` | AhmadArifff | **M11 (V2)** | Implementasi Reference Video Pacing Cloner (FFmpeg scene-cut & BPM analyzer, guardrail style-only auto-delete, halaman `/pacing` 3 tema, integrasi Target Matrix & Playbook BPM). |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Form Analisis Video Referensi**<br>`apps/web/pages/pacing/index.vue` | `fetch('/api/pacing-profiles/analyze')` (`FormData`) | `POST /api/pacing-profiles/analyze` | `pacingController.analyze` -> `pacingService.analyzeAndSave` -> `analyzeReferenceVideoPacing` | `reference_pacing_profiles` (`INSERT`), `storage/temp/` (`WRITE` -> `DELETE`) |
| **2** | **Daftar & Hapus Profil Ritme**<br>`apps/web/pages/pacing/index.vue` | `apiRequest('/api/pacing-profiles')` | `GET /api/pacing-profiles`, `DELETE /api/pacing-profiles/:id` | `pacingController.list` / `remove` -> `pacingService` | `reference_pacing_profiles` (`SELECT` / `DELETE`) |
| **3** | **Dropdown Kloning Ritme Referensi**<br>`apps/web/components/studio/TargetGeneratorPanel.vue` | `targetConfig.referencePacingId` | `POST /api/campaigns/:id/batches` | `renderQueueWorker.processBatch` -> `planMultiVariantEdls` & `evaluateClipVersion` | `generation_batches`, `clip_versions` (`INSERT`/`UPDATE`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Ekstraksi Ritme 4-Scene & Penerapan ke Batch Campaign
- **Kondisi Awal di Layar:** Halaman `/pacing` masih kosong.
- **Langkah Uji:** Isi `#pacing-name` = `"Hook Viral Cepat M11"` -> pilih video referensi 6 detik 4-adegan -> klik **`Analisis & Ekstrak Ritme`** -> buka Campaign Studio -> pilih `"Hook Viral Cepat M11"` pada `#tg-pacing` -> klik **`Generate 1 Variasi`** -> buka `/clips/:clipId` Tab **`Upload Playbook`**.
- **Hasil UI yang Diharapkan:** Kartu profil tampil dengan bar visualisasi shot & BPM; Clip Inspector menampilkan `Kloning ritme referensi aktif` dan rentang BPM `(Kloning Ritme Referensi)`.
- **Hasil DB / Media yang Diharapkan:** `edl.segments.length >= 3` dan file output `1080x1920` lolos `ffprobe`.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/pacing` - M11) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Gaya Editing & Pacing** | Mengekstrak pola durasi shot & tempo aktual dari **video viral referensi nyata** lalu memotong multi-segmen. | 4 preset gaya teks umum (`fast_cut_retention`, `cinematic_story`, dll.) di `master_presets` (`M4`/`M6`). | M11 berbasis telemetri FFmpeg nyata dari video contoh; preset M6 bersifat generik. |
| **Deteksi BPM** | Mengestimasi tempo ritme dari *video referensi* untuk durasi potongan. | Memindai **Beat Grid & struktur lagu (Intro/Chorus)** dari file audio lagu di `/music-studio` (`M24A`). | `/pacing` membaca pergantian gambar video; `/music-studio` membaca onset energi audio lagu. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Ekstraksi style-only ritme/tempo video referensi, penyimpanan pustaka profil ritme, dan injeksi pola potongan multi-segmen ke generator EDL.
  - **TIDAK MENANGANI:** Penyalinan footage/audio video referensi maupun pengeditan manual timeline frame-by-frame (`M12`).

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..02`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `analyzeReferenceVideoPacing` (`apps/api/src/services/media/pacing-analyzer.service.ts`) | `OPEN` | Memindai FFprobe + scene cut (`0.28` -> `0.14` -> one-take fallback) menjadi `PacingBlueprintSchema`. |
| **FN-02** | `pacingService.analyzeAndSave` (`apps/api/src/services/pacing.service.ts`) | `LOCKED` | Menjamin penghapusan berkas video referensi sementara di blok `finally` (*Style-Only Guardrail*). |

### 11B. Sequence Diagram Analisis Style-Only (`sequenceDiagram`)

```mermaid
sequenceDiagram
    participant U as Kreator
    participant W as pacing/index.vue
    participant S as pacingService + pacingAnalyzer
    participant F as storage/temp/
    participant DB as SQLite (reference_pacing_profiles)

    U->>W: Upload video referensi (.mp4)
    W->>S: POST /api/pacing-profiles/analyze
    S->>F: Simpan file temp sementara
    S->>S: FFprobe + FFmpeg scene detection -> PacingBlueprint
    S->>DB: INSERT angka matematis (shots, BPM, energyCurve)
    S->>F: finally: fs.rmSync(tempFile, force: true)
    S-->>W: 201 Created { profile } (0 file referensi tersisa)
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-008** | 2026-11-28 | `pacingService.analyzeAndSave` (`FN-02`, `LOCKED`) | Penguncian penghapusan permanen file referensi di `finally` ditetapkan sejak rilis M11 agar sistem selalu patuh prinsip *Style-Only* dan tidak memakan disk lokal. | Disetujui pada Review Task M11 |

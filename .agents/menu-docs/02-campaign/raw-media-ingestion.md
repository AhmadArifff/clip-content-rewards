---
id: "raw-media-ingestion"
title: "Raw Video Ingestion, Supporting Assets, Audio Diagnostic, Transcript & Retake Cutter"
project: "clip-content-rewards"
category: "02-campaign"
route: "/campaigns/:id/studio"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["chunked-upload", "ffprobe", "audio-diagnostic", "whisper-stt", "supporting-assets", "embedded-subtitle-detector", "retake-cutter"]
database_tables:
  - "media_assets"
shared_dependencies:
  - "useChunkedUploader.ts"
  - "media-probe.service.ts"
  - "stt.adapter.ts"
  - "embedded-caption-detector.service.ts"
  - "retake-detector.service.ts"
cross_menu_links:
  - "campaign-dan-brief"
  - "ai-video-generator"
  - "byok-api-keys"
---

# Raw Video Ingestion, Supporting Assets, Audio Diagnostic, Transcript & Retake Cutter

> **Informasi Modul**: Route: `/campaigns/:id/studio` (Kolom Kanan / Panel 2) | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Mengunggah video mentah berukuran besar (hingga 2 GB) beserta *Supporting Assets* (logo/watermark PNG, bumper outro, B-roll) dengan pemeriksaan metadata otomatis, diagnosa audio, peta jeda hening, detektor 3 lapis subtitle bawaan, transkripsi kata per detik, serta **Pembersih Salah Ucap & Retake (Review-Gated `$0`)**.
2. **Alur & Data Kunci**: Browser memotong file per `4 MB` via `useChunkedUploader()`, backend menggabungkannya ke `storage/uploads/<campaignId>/media/`, menjalankan `ffprobe` + `volumedetect`/`silencedetect` + `detectAudioEnergyPeaks()` (klimaks musik), memecah audio per `10 menit` (~4.8 MB/chunk) saat transkripsi BYOK STT (Groq/OpenAI/Gemini), lalu opsional memindai `stutter`/`false_start`/`retake` dengan konfirmasi centang pengguna.
3. **Dampak Nyata**: Kreator dapat mengolah rekaman podcast, talking-head, maupun konser >1 jam secara mulus tanpa gagal batas upload/API, bebas double subtitle, bebas salah ucap yang memalukan, dan langsung mendapat saran mode audio optimal sebelum generate variasi.

> [!NOTE] **Penjelasan Bahasa Awam**
> Kolom kanan Studio Campaign ini adalah **meja persiapan bahan video mentah**. Video berkapasitas besar (sampai 2 GB) dipecah jadi potongan kecil `4 MB` saat diunggah agar browser tidak macet. Begitu masuk, sistem otomatis memeriksa suara videonya (apakah bisu, terlalu bising musik, atau bagus untuk suara asli), menandai apakah video sudah punya teks subtitle permanen agar tidak bertumpuk ganda, menuliskan transkrip kata per detik, dan untuk video orang berbicara (talking-head) bisa memindai bagian gagap atau ulang kalimat agar Anda tinggal mencentang mana yang mau dipotong.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Panel 2 Studio Campaign (Video Mentah, Transkrip & Retake Cutter) | route: /campaigns/:id/studio | layout: single
header: breadcrumb: Campaign > Studio > Panel 2 Media | title: 2. Video Mentah & Supporting Assets | subtitle: Mendukung unggahan bertahap hingga 2 GB, diagnosa audio otomatis, deteksi subtitle bawaan & pembersih salah ucap | badge: Chunked 4 MB
buttons:
  - primary | Transkrip Kata (AI) | .btn-transcribe-media | Menjalankan auto-chunked Whisper/Deepgram/Gemini STT per kata
  - secondary | Cek Subtitle (AI) | .btn-detect-subtitle | Memindai storyboard 3x2 via Gemini Vision (cached 1x) untuk mendeteksi teks permanen
  - secondary | Pindai Salah Ucap & Retake ($0) | .btn-scan-retakes | Memindai stutter/false_start/retake dari transkrip kata (bypass otomatis pada Live Audio)
  - primary | Simpan Potongan Terpilih | .btn-save-retake-cuts | Menyimpan daftar rentang salah ucap yang dicentang pengguna untuk dilewati AI Director
  - secondary | Hapus Media | .btn-delete-media | Menghapus record media_assets beserta berkas fisik lokalnya
panels:
  - col: full | title: Form Unggah Bertahap + Progress Bar | kind: text | items: Pilih Jenis Berkas (raw_video/watermark/outro/broll), File Picker, Progress Bar 0-100% | desc: Mengirim potongan 4 MB paralel aman ke /media/chunk lalu /media/complete
  - col: full | title: Kartu Video Mentah (Audio Diagnostic + Subtitle + Retake) | kind: list | items: Resolusi & Durasi FFprobe, Kartu Diagnosa Audio & Rekomendasi Mode, Top 5 Puncak Energi Musik, Saklar Subtitle Bawaan, Panel Checklist Retake Review-Gated | desc: Pusat kontrol kecerdasan media per file video mentah
  - col: full | title: Daftar Supporting Assets | kind: list | items: Watermark PNG, Outro MP4, B-Roll MP4 + Tombol Hapus | desc: Aset pendukung yang siap dipasang pada Target Matrix
form: Jenis Berkas (select: raw_video/watermark/outro/broll, wajib) | Berkas Lokal (file, maks 2 GB) | Saklar Subtitle Bawaan (checkbox) | Checklist Kandidat Retake (checkbox per kandidat)
toasts:
  - success | "Video mentah selesai diproses & diagnosa audio tersedia." | Muncul setelah POST /media/complete 201
  - error | "Kunci API STT belum terpasang di Brankas API." | HTTP 400 | TS-01
  - error | "Transkrip kata dibutuhkan sebelum memindai salah ucap." | HTTP 400 | TS-02
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Raw Video Ingestion, Transcript & Retake Cutter
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Pengunggah Media & Reviewer Retake
  - id: ffprobe | label: Local FFprobe / FFmpeg | type: system | side: right | role: Probe Metadata, Volume, Silence & Energy Peaks
  - id: stt | label: BYOK STT & Vision AI | type: system | side: right | role: Groq/OpenAI Whisper, Deepgram, Gemini Audio/Vision
  - id: sqlite | label: SQLite & Local Storage | type: system | side: right | role: Tabel media_assets & storage/uploads/
usecases:
  - id: UC-01 | label: Chunked Upload Video Mentah & Supporting Assets | summary: Mengunggah berkas hingga 2 GB per potongan 4 MB lalu merakitnya aman di storage lokal
  - id: UC-02 | label: Audio Diagnostic, Silence Map & Energy Peaks | summary: Menganalisis volume, jeda hening, dan puncak klimaks musik 100% lokal gratis
  - id: UC-03 | label: Auto-Chunked Word-Level Transcript (STT) | summary: Memecah audio panjang per 10 menit (overlap 2s) agar transkripsi kebal batas 25 MB
  - id: UC-04 | label: Deteksi 3 Lapis Subtitle Bawaan | summary: Memeriksa soft stream FFprobe, Gemini Vision 1x cached, dan saklar manual anti double subtitle
  - id: UC-05 | label: Pindai & Konfirmasi Salah Ucap / Retake (Review-Gated) | summary: Menandai gagap/retake dwibahasa dengan daftar pengecualian penekanan & persetujuan user
links:
  - creator -> UC-01
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -.include.-> UC-02
  - UC-01 -> sqlite : Simpan file di storage/uploads & insert media_assets
  - UC-02 -> ffprobe : FFprobe + volumedetect + silencedetect + PCM RMS
  - UC-03 -> stt : Kirim chunk MP3 <= 4.8 MB & simpan word timestamps
  - UC-04 -> stt : Pindai contact-sheet 3x2 via Gemini Vision (1x cache)
  - UC-05 -> sqlite : Simpan retakePlan approved di audio_diagnostic_json
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Berada di `/campaigns/:id/studio` (Kolom Kanan). | 1. Memilih jenis berkas (`raw_video`, `watermark`, `outro`, `broll`) dan file lokal.<br>2. Browser mengirim potongan `4 MB` ke `/media/chunk` hingga 100%, lalu memanggil `/media/complete`.<br>3. Server merakit file, menjalankan FFprobe + Diagnosa Audio + Puncak Energi, dan membersihkan folder temp chunk. | Jika ada potongan hilang/putus jaringan, file batal dibuat (`400 MISSING_UPLOAD_CHUNK`) dan folder temp dibersihkan. | Baris `media_assets` tersimpan berstatus `ready` bersama kartu Diagnosa Audio. |
| **UC-03** | Kreator | Video mentah berdialog sudah berstatus `ready`. | 1. Klik **Transkrip Kata (AI)** (`POST /api/media/:mediaId/transcribe`).<br>2. Backend memecah audio menjadi potongan 10 menit 16kHz MP3 (`~4.8 MB`), memanggil Groq/OpenAI/Deepgram/Gemini STT, dan menggabungkan timestamp per kata. | Jika video bisu (`hasAudio = false`), otomatis ditandai `visual_only` tanpa membuang kuota API. | `media_assets.transcript_json` berisi array kata lengkap dengan detik mulai/akhir. |
| **UC-05** | Kreator | Video talking-head sudah memiliki `transcript_json`. | 1. Klik **Pindai Salah Ucap & Retake** (`POST /api/media/:mediaId/scan-retakes`).<br>2. Sistem menandai kandidat `stutter`/`false_start`/`retake` (mengamankan kata penekanan retoris pada `confidence: low`).<br>3. Kreator mencentang kandidat yang ingin dibuang lalu klik **Simpan Potongan Terpilih**. | Jika brief campaign mengaktifkan `strict_keep_original` (Konser/Musik Live), sistem melewati pemotongan retake agar audio panggung tidak rusak. | Daftar rentang potongan terkonfirmasi siap dipakai otomatis oleh AI Director saat generate batch. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Pilih Video Mentah / Watermark / Outro"] --> B["Chunked Upload 4 MB/bagian"]
  B --> C["Assemble File di storage/uploads/ + Hapus Temp Chunks"]
  C --> D["FFprobe + Volumedetect + Silencedetect + Energy Peaks"]
  D --> E["Tampilkan Kartu Audio Diagnostic & Deteksi Subtitle Bawaan"]
  E --> F["Klik Transkrip Kata -> Auto-Chunk 10 Menit -> Word Timestamps"]
  F --> G["Opsional: Pindai Salah Ucap & Retake ($0) -> Checklist Review-Gated"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Composable & View**: `apps/web/composables/useChunkedUploader.ts`, `apps/web/pages/campaigns/[id]/studio.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`CompleteChunkUploadInputSchema`, `AudioDiagnosticSchema`, `TranscriptPayloadSchema`, `RetakeCandidateSchema`, `MediaRetakePlanSchema`, `UpdateMediaRetakeCutsInputSchema`)
- **Backend Routes & Controller**: `apps/api/src/routes/media.routes.ts`, `apps/api/src/controllers/media.controller.ts`
- **Backend Services**: `apps/api/src/services/media.service.ts`, `apps/api/src/services/media/media-probe.service.ts`, `apps/api/src/services/media/retake-detector.service.ts`, `apps/api/src/services/ai/embedded-caption-detector.service.ts`, `apps/api/src/services/ai/stt.adapter.ts`
- **Repository**: `apps/api/src/repositories/media.repository.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `media_assets` | `asset_type`, `file_path`, `duration_sec`, `width`, `height`, `fps`, `has_audio`, `audio_diagnostic_json`, `silences_json` | `INSERT` | **Core Flow** | Registrasi media terverifikasi FFprobe (termasuk `energyPeaks`, `embeddedSubtitle`, & `retakePlan`) |
| `media_assets` | `transcript_json`, `audio_diagnostic_json`, `status`, `error_message` | `UPDATE` | **Core Flow** | Simpan hasil word-level transcript, override subtitle bawaan, & keputusan potongan retake |
| `storage/temp/chunks_*` | `part_00000..part_NNNNN` | `WRITE` / `DELETE` | **Temp** | Potongan sementara dibersihkan otomatis di blok `finally` |
| `storage/uploads/<campaignId>/media/` | `<uuid>.(mp4|mov|png|...)` | `WRITE` / `DELETE` | **Core Flow** | Penyimpanan permanen media lokal terisolasi per campaign |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `.env` (root) | Ekstraksi metadata, `volumedetect`, `silencedetect`, PCM energy peaks, dan pemecahan audio chunk STT. | Tidak |
| `MAX_UPLOAD_MB` | `.env` (root) | Batas ukuran maksimum berkas video mentah (default `2048` MB). | Tidak |
| `APP_ENCRYPTION_KEY` | `.env` (root) | Dekripsi kunci BYOK `stt` (Groq/OpenAI/Deepgram) atau fallback `brain` (Gemini Audio/Vision). | **Ya (Key-Only)** |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Anti Shell-Injection FFmpeg/FFprobe**: Seluruh panggilan `ffprobe` dan `ffmpeg` menggunakan `spawn(bin, argsArray, { shell: false })` dengan path hasil `resolveSafeStoragePath()`.
2. **Audio Diagnostic Otomatis**: `hasAudio = false` atau `meanVolumeDb < -52 dB` menyarankan `mute_for_platform_sound`; `meanVolumeDb > -12 dB` menyarankan `ducking_20`; selainnya `original_normalized` (`-14 LUFS`).
3. **Auto-Chunking STT > 1 Jam**: Audio diekstrak mono 16kHz 64kbps MP3 per `600 detik` (overlap `2 detik`, ~4.8 MB/chunk) agar kebal batas 25 MB API Whisper dengan deduplikasi kata di zona overlap.
4. **Review-Gated Retake Cutter (`M25B`)**: Tidak pernah memotong otomatis tanpa persetujuan user; kata penekanan retoris (`"sangat sangat"`, `"very very"`, `"no no"`, dll.) otomatis diturunkan ke `confidence: low` (tidak tercentang default), dan brief musik live (`strict_keep_original`) selalu di-bypass aman.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/campaigns/:id/media/complete` | `POST` | `{ "uploadId": "...", "totalChunks": 4, "originalFilename": "raw.mp4", "assetType": "raw_video" }` | `201 Created` objek `mediaAsset` lengkap dengan `audioDiagnostic` & `silences` |
| `/api/media/:mediaId/transcribe` | `POST` | *(tanpa body)* | `200 OK` `{ "transcript": { "mode": "words", "words": [...] } }` |
| `/api/media/:mediaId/scan-retakes` | `POST` | *(tanpa body)* | `200 OK` `{ "retakePlan": { "candidates": [...], "bypassedLiveAudio": false } }` |
| `/api/media/:mediaId/retake-cuts` | `PATCH` | `{ "approvedCandidateIds": ["rtk_1"], "enabled": true }` | `200 OK` menyimpan daftar potongan retake terkonfirmasi |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/campaigns/:id/media/*` dan `/api/media/*` dilindungi `requireAuth` serta validasi kepemilikan `campaign.userId`.
- `uploadId` dan `chunkIndex` divalidasi ketat (`INVALID_UPLOAD_ID`, `INVALID_CHUNK_INDEX`) guna mencegah *path traversal* di `storage/temp/`.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Video mentah bisu (Visual-Only / B-Roll) | Proses transkrip gagal atau crash | Langsung ditandai `visual_only` dan menyarankan *Mute 0%* | `probeMediaAsset()` mendeteksi `hasAudio = false` tanpa mengirim request STT. |
| Upload terputus (chunk hilang) | File video gabungan korup | File batal disimpan dan potongan sisa dibersihkan | `completeChunkedUpload()` memverifikasi keberadaan seluruh `part_0..N-1` lalu menghapus folder temp di `finally`. |
| User klik Transkrip sebelum pasang API Key STT/Gemini | Error mentah tidak jelas | Pesan ramah mengarahkan ke Brankas API | Mengembalikan `400 STT_KEY_MISSING` yang langsung ditangkap Trouble Helper Drawer. |
| Video mentah sudah memiliki subtitle bawaan | Double subtitle menumpuk | Deteksi otomatis + saklar manual untuk melewati subtitle pada segmen tersebut | Deteksi 3 lapis (`M20`): FFprobe soft stream + Gemini Vision 1x cache + `PATCH /embedded-subtitle`. |
| Video musik tanpa dialog memicu token titik `"."` dari Whisper | Subtitle muncul prematur sejak `0:00` | Token non-ucap dibersihkan otomatis | `isSpokenWordToken()` menyaring tanda baca murni dan mengalihkan ke `visual_only`. |
| Pembicara sengaja mengulang kata untuk penekanan ("sangat sangat penting") | Retake cutter salah memotong kalimat penekanan | Ditandai `confidence: low` dan tidak dicentang otomatis | Whitelist penekanan dwibahasa ID+EN di `retake-detector.service.ts` + konfirmasi manual user. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Raw Video Ingestion, Transcript & Retake Cutter | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Transkrip gagal dengan kode STT_KEY_MISSING atau STT_FAILED | kode: STT_KEY_MISSING | dampak: tinggi
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/ai/stt.adapter.ts
  sql: SELECT id, provider, role, is_active, last_test_ok FROM api_keys WHERE role IN ('stt', 'brain') AND is_active = 1
  penyebab: Belum ada kunci Groq/OpenAI/Deepgram STT maupun kunci Gemini Brain yang aktif untuk fallback Native Audio STT
  solusi: Buka /settings/api-keys, pasang kunci Groq Whisper gratis (peran STT) atau aktifkan kunci Google Gemini (peran Brain), lalu klik Uji Koneksi
  terkait: UC-03, FN-02
- id: TS-02 | gejala: Klik Pindai Salah Ucap ditolak dengan kode TRANSCRIPT_REQUIRED | kode: TRANSCRIPT_REQUIRED | dampak: rendah
  cek: log: response HTTP 400 di Network tab | file: apps/api/src/services/media.service.ts
  sql: SELECT id, original_filename, status, has_audio, CASE WHEN transcript_json IS NULL THEN 0 ELSE 1 END AS has_transcript FROM media_assets WHERE campaign_id = ?
  penyebab: Video mentah belum memiliki peta waktu per kata dari hasil Transkripsi AI
  solusi: Klik tombol Transkrip Kata (AI) terlebih dahulu pada kartu video mentah hingga selesai, baru jalankan Pindai Salah Ucap & Retake
  terkait: UC-05, FN-03
- id: TS-03 | gejala: Upload video gagal dengan kode MEDIA_PROBE_FAILED atau MISSING_UPLOAD_CHUNK | kode: MEDIA_PROBE_FAILED | dampak: sedang
  cek: log: stdout terminal API :4000 & folder storage/temp | file: apps/api/src/services/media/media-probe.service.ts
  sql: SELECT id, original_filename, asset_type, file_size_bytes, status, error_message FROM media_assets WHERE campaign_id = ? ORDER BY created_at DESC LIMIT 10
  penyebab: File video korup saat diunduh dari sumber asli atau koneksi browser sempat terputus di tengah unggahan chunk 4 MB
  solusi: Pastikan file video dapat diputar normal di komputer lalu unggah ulang melalui form Media di Studio Campaign
  terkait: UC-01, FN-01
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / File yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Chunked upload MP4 (2 potongan) | Video MP4 uji 4 detik + jeda hening | Progress 0%->100%, muncul kartu video + Diagnosa Audio + jumlah jeda hening | 1 file di `storage/uploads/.../media/`, temp chunk terhapus, `media_assets` terisi |
| `TC-02` | Upload watermark PNG | Gambar `.png` 128x64 | Muncul pada bagian *Supporting Assets* dengan badge `WATERMARK` | Baris `media_assets` dengan `asset_type = 'watermark'` |
| `TC-03` | Pindai Retake (Talking-Head vs Live Audio) | Transkrip dengan stutter `"kita eh kita mulai"` + kata penekanan `"sangat sangat"` | Kandidat stutter tercentang, penekanan berbadge `low` tak tercentang; Live Audio tampil banner bypass | `audio_diagnostic_json.retakePlan` tersimpan akurat |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Berapa ukuran maksimal video mentah yang bisa diunggah?**
   Hingga `2 GB` per berkas berkat sistem chunked upload `4 MB` per potongan sehingga memori browser maupun server lokal tetap ringan.
2. **Apakah Pindai Salah Ucap & Retake memakan kuota AI atau biaya tambahan?**
   Tidak (`$0`). Fitur ini berjalan 100% deterministik lokal membaca hasil transkrip kata yang sudah ada, tanpa panggilan LLM tambahan.
3. **Apakah fitur Retake Cutter mengubah atau menimpa video mentah asli saya?**
   Tidak. Video mentah asli tidak pernah dimodifikasi; potongan retake hanya dipakai secara non-destruktif oleh AI Director saat menyusun segmen EDL pada render hasil klip.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-26 | `c6ca4ec` | AhmadArifff | **M5** | Implementasi chunked upload 4 MB, FFprobe, 1-pass Audio Diagnostic & Silence Detect, Supporting Assets, serta Auto-Chunked STT Adapter. |
| 2026-11-28 | `HEAD` | AhmadArifff | **M16 & M20** | Tambah fallback Gemini Native Audio STT, deteksi 3 lapis subtitle bawaan (`ffprobe` + Gemini Vision cached + saklar manual `PATCH /embedded-subtitle`), dan filter halusinasi Whisper `isSpokenWordToken`. |
| 2026-11-29 | `HEAD` | AhmadArifff | **M23B** | Tambah `detectAudioEnergyPeaks()` (FFmpeg PCM RMS 8kHz mono) untuk menemukan Top 5 detik klimaks musik live. |
| 2026-12-06 | `609307e` | AhmadArifff | **M25B** | Tambah **Pembersih Salah Ucap & Retake (Review-Gated `$0`)** (`retake-detector.service.ts`, `/scan-retakes`, `/retake-cuts`, & panel checkbox review di `studio.vue`) dengan pengecualian penekanan retoris dan bypass Live Audio. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Input File Media & Jenis Berkas**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `useChunkedUploader().uploadMediaFile()` | `POST /api/campaigns/:id/media/chunk` -> `POST /api/campaigns/:id/media/complete` | `mediaController` -> `mediaService` -> `probeMediaAsset()` -> `mediaRepository.create` | `media_assets` (`INSERT`), `storage/uploads/` |
| **2** | **Tombol Transkrip Kata (AI)**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `apiRequest('/api/media/:id/transcribe')` | `POST /api/media/:mediaId/transcribe` | `mediaController.transcribe` -> `mediaService.transcribeAsset` -> `transcribeMediaWithAutoChunking` | `media_assets` (`UPDATE`: `transcript_json`) |
| **3** | **Tombol Cek Subtitle (AI) & Saklar Subtitle Bawaan**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `apiRequest('/api/media/:id/detect-subtitle')` & `PATCH .../embedded-subtitle` | `POST /api/media/:mediaId/detect-subtitle`, `PATCH /api/media/:mediaId/embedded-subtitle` | `mediaController` -> `mediaService` -> `detectEmbeddedSubtitlesForMedia` | `media_assets` (`UPDATE`: `audio_diagnostic_json`) |
| **4** | **Panel Pindai & Konfirmasi Salah Ucap (Retake)**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `apiRequest('/api/media/:id/scan-retakes')` & `PATCH .../retake-cuts` | `POST /api/media/:mediaId/scan-retakes`, `PATCH /api/media/:mediaId/retake-cuts` | `mediaController` -> `mediaService` -> `detectRetakeCandidatesFromTranscript` | `media_assets` (`UPDATE`: `audio_diagnostic_json.retakePlan`) |
| **5** | **Tombol Hapus Media / Asset**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `apiRequest('/api/media/:id')` | `DELETE /api/media/:mediaId` | `mediaController.remove` -> `mediaService.deleteAsset` | `media_assets` (`DELETE`), hapus file fisik |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Chunked Upload Video Mentah, Diagnosa Audio & Pindai Retake
- **Kondisi Awal di Layar:** Bagian *Video Mentah (0)* kosong; badge atas menampilkan `Lengkapi Brief & Video Mentah`.
- **Langkah Uji:** Pilih jenis `Video Mentah Utama` -> unggah `sample-raw.mp4` -> jalankan **`Transkrip Kata (AI)`** -> klik **`Pindai Salah Ucap & Retake`** -> centang kandidat `high` lalu klik **`Simpan Potongan Terpilih`**.
- **Hasil UI yang Diharapkan:** Progress bar mencapai `100%`, kartu `sample-raw.mp4` tampil bersama **Diagnosa Audio**, daftar kandidat retake tampil rapi, dan status berubah `Potongan Retake Disimpan`.
- **Hasil DB / File yang Diharapkan:** `media_assets` menyimpan `transcript_json` & `audio_diagnostic_json.retakePlan.approvedCutRanges`; folder `storage/temp/chunks_*` bersih.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/campaigns/:id/studio`) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Audio Mode** | Mendiagnosa audio video mentah & memberi **saran rekomendasi** sebelum generate. | Mengatur volume/mute batch (`M6`) atau mengubah volume 1 klip spesifik via prompt (`M8`). | Modul ini bersifat diagnostik (read-only pada video mentah), tidak memodifikasi file mentah. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Unggahan media mentah/pendukung, verifikasi FFprobe, diagnosa audio, deteksi puncak klimaks musik, deteksi subtitle bawaan, transkripsi kata, dan pemindaian retake review-gated.
  - **TIDAK MENANGANI:** Rendering potongan video klip atau scoring viral.

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..04`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `probeMediaAsset` & `detectAudioEnergyPeaks` (`apps/api/src/services/media/media-probe.service.ts`) | `SHARED` | Membaca metadata FFprobe, volume, silence intervals, dan puncak RMS audio 8kHz mono tanpa shell injection. |
| **FN-02** | `transcribeMediaWithAutoChunking` (`apps/api/src/services/ai/stt.adapter.ts`) | `SHARED` | Memecah audio panjang per 10 menit (overlap 2s), memanggil Groq/OpenAI/Deepgram/Gemini STT, dan membersihkan token halusinasi. |
| **FN-03** | `detectRetakeCandidatesFromTranscript` & `splitSegmentsExcludingCuts` (`apps/api/src/services/media/retake-detector.service.ts`) | `OPEN` | Deteksi stutter/false_start/retake dwibahasa dengan whitelist penekanan & pembagi segmen anti-fragmen `< 0.45s`. |
| **FN-04** | `detectEmbeddedSubtitlesForMedia` (`apps/api/src/services/ai/embedded-caption-detector.service.ts`) | `OPEN` | Deteksi 3 lapis subtitle tertanam (FFprobe stream + Gemini Vision 1x cache + override manual). |

### 11B. Sequence Diagram Chunked Upload & Retake Review (`sequenceDiagram`)

```mermaid
sequenceDiagram
    participant U as Kreator
    participant W as studio.vue (useChunkedUploader)
    participant S as mediaService + mediaProbe + retakeDetector
    participant DB as SQLite (media_assets)

    U->>W: Pilih Video Mentah (misal 600 MB)
    loop Per Potongan 4 MB
        W->>S: POST /media/chunk (part_i)
    end
    W->>S: POST /media/complete
    S->>S: Gabung File + FFprobe + Audio Diagnostic + Hapus Temp
    S->>DB: INSERT media_assets (status=ready)
    U->>W: Klik Transkrip -> Klik Pindai Salah Ucap
    W->>S: POST /media/:id/scan-retakes
    S-->>W: Daftar Kandidat Retake (high/medium/low)
    U->>W: Centang & Simpan Potongan Terpilih
    W->>S: PATCH /media/:id/retake-cuts
    S->>DB: UPDATE audio_diagnostic_json.retakePlan
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-006** | 2026-12-06 | `media_assets.audio_diagnostic_json` (`FN-03`) | Menyimpan hasil `retakePlan` & `embeddedSubtitle` di dalam struktur JSON `audio_diagnostic_json` yang sudah ada agar fitur M20 & M25B berjalan dengan 0 migrasi skema tambahan dan tetap backward-compatible dengan data campaign lama. | Disetujui pada Review Task M20 & M25B |

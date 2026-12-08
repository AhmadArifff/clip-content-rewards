---
id: "ai-video-generator"
title: "Target Audience Matrix, Multi-Variant AI Auto-Editor & Smart SFX Engine"
project: "clip-content-rewards"
category: "03-studio"
route: "/campaigns/:id/batches/:batchId"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "PARTIAL_LOCK"
last_commit: "c1f05bc"
last_updated: "2026-12-07"
last_verified_against_code: "2026-12-07"
archify_diagram: "/diagrams/clip-content-rewards/video-ai-pipeline.html"
tags: ["ai-director", "edl-json", "ffmpeg", "sse", "safe-zone", "multi-variant", "cinema-remix", "sfx-engine"]
database_tables:
  - "generation_batches"
  - "clips"
  - "clip_versions"
  - "render_jobs"
  - "target_profiles"
shared_dependencies:
  - "edl-director.service.ts"
  - "edl-renderer.service.ts"
  - "sfx-engine.service.ts"
  - "audio-qa-meter.service.ts"
  - "render-queue.worker.ts"
cross_menu_links:
  - "raw-media-ingestion"
  - "viral-score-dan-playbook"
  - "prompt-reeditor-versioning"
  - "download-dan-bundle"
---

# Target Audience Matrix, Multi-Variant AI Auto-Editor & Smart SFX Engine

> **Informasi Modul**: Route: `/campaigns/:id/studio` (Tahap 3) & `/campaigns/:id/batches/:batchId` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Memungkinkan kreator mengonfigurasi target audiens dan strategi viral secara lengkap (negara/kunci bahasa, usia, persona, gaya editing, 3+ mode framing 9:16, Brand Kit, Pacing Cloner, mode audio awal, serta paket efek suara transisi `$0`) lalu men-generate 1-10 variasi video sekaligus secara otomatis.
2. **Alur & Data Kunci**: AI Director (`edl-director.service.ts`) merancang rencana edit deterministik (`EDL JSON v1.1`) termasuk *True Multi-Video Cinema Remix* dan potongan Retake terkonfirmasi, lalu antrean render lokal SQLite (`MAX_RENDER_CONCURRENCY=1`) mengeksekusi FFmpeg 8.1.2 (`xfade`, Color Grading, ASS Safe-Zone Captions, `sfx-engine.service.ts` `t - peak_s`, dan pengukuran BS.1770) sambil menyiarkan progres live via SSE (`/api/batches/:batchId/stream`).
3. **Dampak Nyata**: Kreator dapat mencetak batch variasi video `1080x1920` (atau `16:9`) 100% lokal gratis tanpa watermark, dengan audio tervalidasi (*Original -14 LUFS*, *Ducking 20%*, atau *Mute 0%* `anullsrc < -60 dB`), perlindungan anti-potong kalimat, dan streaming preview cepat HTTP `206 Partial Content`.

> [!NOTE] **Penjelasan Bahasa Awam**
> Modul ini adalah **mesin perakitan video otomatis** di studio Anda. Setelah brief dan video mentah siap, Anda tinggal memilih siapa penonton targetnya (misalnya anak muda Indonesia atau Amerika), gaya potong, Brand Kit logo, dan apakah ingin menambah efek suara *whoosh/pop* gratis. Begitu klik **Generate**, mesin lokal akan merakit banyak versi video satu per satu secara rapi sambil menampilkan bar progres langsung di layar sehingga laptop tidak berat dan Anda langsung punya banyak pilihan klip siap uji viral.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Target Audience Matrix (Studio) & Antrean Detail Batch | route: /campaigns/:id/batches/:batchId | layout: single
header: breadcrumb: Campaign > Studio > Detail Batch | title: Antrean Render & Daftar Variasi Klip | subtitle: Pantau progres FFmpeg lokal real-time, urutkan berdasarkan Skor Viral tertinggi, dan ekspor paket ZIP | badge: Concurrency=1 (SSE Live)
cards:
  - Status Batch | COMPLETED / PROCESSING | emerald | Progres antrean real-time via EventSource SSE
  - Variasi Selesai | X / N Klip | emerald | Jumlah variasi MP4 yang siap tonton & unduh
  - Skor Viral Tertinggi | 0-100 pt | amber | Menyorot klip terbaik untuk prioritas upload pertama
filters: Urutkan (select: Skor Tertinggi/Urutan) | Saring Status (chips: Semua/Skor >= 80/Final)
buttons:
  - primary | Cek Estimasi Token & Waktu | #btn-estimate-batch | Menghitung perkiraan pemakaian token AI & durasi render sebelum mulai
  - primary | Generate X Variasi | #btn-start-batch | Memasukkan batch ke persistent SQLite queue dan membuka halaman Detail Batch
  - secondary | Pratinjau SFX (Speaker) | .btn-preview-sfx | Memutar contoh efek suara WAV 48kHz (/api/sfx/preview/:presetId) sebelum generate
  - secondary | Batalkan Batch / Coba Ulang Klip | .btn-cancel-retry | Membatalkan sisa antrean atau mengulang hanya 1 klip yang gagal
  - primary | Inspeksi & Edit Klip | .btn-inspect-clip | Membuka Clip Inspector (/clips/:clipId) untuk cek Playbook, Re-Editor & Audio QA
panels:
  - col: full | title: Target Audience Matrix & Konfigurator (Tahap 3 Studio) | kind: text | items: Target Profile Reusable, Negara/Bahasa Lock, Mode Framing 9:16 (auto_face_track/fit_blur_bg/center_crop/split_screen), Brand Kit, Pacing Cloner, Mode Audio & SFX Pack, Mode Anti-Double-Caption | desc: Mengonsumsi 41 preset dinamis dari master_presets
  - col: full | title: Grid Kartu Variasi Hasil Render | kind: grid | items: Video Preview HTTP 206, Badge Skor Viral & Compliance, Mode Director/Cinema Remix, Badge Audio & SFX, Tombol Unduh MP4/Playbook & Checkbox Export ZIP | desc: Perbandingan langsung seluruh variasi dalam satu batch
toasts:
  - success | "Batch selesai dirender! Variasi siap diinspeksi dan diunduh." | Muncul setelah SSE status completed
  - error | "Belum ada video mentah yang diunggah pada campaign ini." | HTTP 400 | TS-01
  - error | "Satu variasi gagal dirender (status partial_success)." | SSE partial_success | TS-02
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Target Audience Matrix & Multi-Variant AI Auto-Editor
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Pengatur Strategi & Pemantau Batch
  - id: ai | label: BYOK AI Director (Fallback Lokal) | type: system | side: right | role: Perencana Multi-Variasi EDL JSON v1.1
  - id: ffmpeg | label: Local Render Worker & FFmpeg 8.1.2 | type: system | side: right | role: Render 9:16, VFX, ASS, SFX & Audio QA
  - id: sqlite | label: SQLite Queue & Storage Renders | type: system | side: right | role: generation_batches, clips, clip_versions, render_jobs
usecases:
  - id: UC-01 | label: Atur Target Matrix, SFX & Cek Estimasi | summary: Memilih profil audiens, framing, Brand Kit, Pacing, paket SFX $0, dan melihat estimasi sebelum render
  - id: UC-02 | label: Rancang Multi-Variasi EDL (Cinema Remix & Retake Split) | summary: Membuat 1-10 rencana potong tervalidasi Zod melintasi seluruh video mentah & memori campaign 70/30
  - id: UC-03 | label: Render Antrean Lokal (Concurrency 1) + Live SSE | summary: Merender MP4 1080x1920 dengan ASS Safe-Zone, SFX t-peak_s, dan pengukuran BS.1770 sambil menyiarkan progres live
  - id: UC-04 | label: Retry Parsial Klip & Streaming Preview HTTP 206 | summary: Mengulang hanya klip yang gagal dan memutar video secara instan dengan dukungan Range scrubbing
links:
  - creator -> UC-01
  - creator -> UC-04
  - UC-01 -.include.-> UC-02
  - UC-02 -.include.-> UC-03
  - UC-02 -> ai : Rancang N EDL (Gemini Vision Storyboard / Heuristik)
  - UC-03 -> ffmpeg : Render MP4 + ASS + SFX + Cover + BS.1770
  - UC-03 -> sqlite : Simpan clips/clip_versions & file di storage/renders/
  - UC-04 -> sqlite : Retry 1 render_job atau stream MP4 HTTP 206
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Campaign memiliki minimal 1 video mentah di `/campaigns/:id/studio`. | 1. Mengisi Target Matrix (atau memuat *Target Profile*), memilih Brand Kit/Pacing/SFX Pack (bisa klik speaker untuk dengar contoh SFX).<br>2. Klik **Cek Estimasi** -> melihat perkiraan token & waktu render -> klik **Generate X Variasi**. | Jika brief mengunci `strict_keep_original` (Live Audio) atau user pilih `Mute 0%`, kontrol SFX otomatis terkunci mati (`0 SFX`). | Record `generation_batches` & `render_jobs` terbentuk; browser berpindah ke `/campaigns/:id/batches/:batchId`. |
| **UC-02** | Sistem | Worker mengambil job dari antrean `render_jobs`. | 1. Memastikan transkrip & storyboard tersedia, menyuntikkan potongan Retake terkonfirmasi & Memori 70/30.<br>2. `edl-director.service.ts` menyusun N rencana EDL valid (termasuk Cinema Remix lintas video mentah & kunci bahasa negara target). | Jika kunci AI belum ada atau limit `429`, fallback heuristik lokal tetap membentuk N variasi EDL valid. | N variasi `EDL JSON v1.1` lolos validasi Zod & clamp durasi FFprobe. |
| **UC-03** | Sistem | EDL siap dirender oleh `edl-renderer.service.ts`. | 1. Menyusun ASS Safe-Zone (`computeEdlSegmentTimeline()` sinkron `speed` + `xfade`, skip segmen bersubtitle bawaan).<br>2. Menjalankan FFmpeg (`cwd` aman Windows, framing, color grade, SFX `adelay`/`amix`/`alimiter`, `-map_metadata -1`), lalu mengukur BS.1770 (`audio-qa-meter.service.ts`) & Viral Score. | Jika 1 klip gagal, klip lain tetap lanjut (`partial_success`) dan klip gagal bisa di-retry satuan. | `video.mp4`, `subtitles.ass`, `subtitles.srt`, `cover.jpg` siap di `storage/renders/<batchId>/<clipId>/v1/`. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Konfigurasi Target Matrix + SFX Pack + Cek Estimasi"] --> B["POST /api/campaigns/:id/batches"]
  B --> C["AI Director (Cinema Remix + Retake Split + 70/30 Memory) -> N EDL v1.1"]
  C --> D["Local Render Queue (Concurrency = 1) + SSE Stream"]
  D --> E["FFmpeg: Framing + VFX + Watermark + Audio/SFX + ASS Safe-Zone"]
  E --> F["FFprobe + BS.1770 Audio QA + Viral Score + Cover.jpg -> HTTP 206 Preview"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Components & Pages**: `apps/web/components/studio/TargetGeneratorPanel.vue`, `apps/web/pages/campaigns/[id]/studio.vue`, `apps/web/pages/campaigns/[id]/batches/[batchId].vue`
- **Backend Routes & Controllers**: `apps/api/src/routes/batch.routes.ts`, `apps/api/src/routes/sfx.routes.ts`, `apps/api/src/controllers/batch.controller.ts`, `apps/api/src/controllers/sfx.controller.ts`
- **Backend Services & Worker**: `apps/api/src/services/batch.service.ts`, `apps/api/src/services/ai/edl-director.service.ts`, `apps/api/src/services/media/ass-subtitle.builder.ts`, `apps/api/src/services/media/edl-renderer.service.ts`, `apps/api/src/services/media/sfx-engine.service.ts`, `apps/api/src/services/media/audio-qa-meter.service.ts`, `apps/api/src/workers/render-queue.worker.ts`
- **Repository**: `apps/api/src/repositories/batch.repository.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `generation_batches` | `target_config_json`, `batch_diversity_mode`, `requested_count`, `status`, `estimated_tokens`, `actual_tokens` | `INSERT` / `UPDATE` | **Core Flow** | Transisi `queued -> processing -> completed/partial_success/failed/cancelled` |
| `clips` & `clip_versions` | `angle_title`, `edl_json`, `output_video_path`, `output_srt_path`, `cover_image_path`, `actual_duration_sec`, `viral_score_total`, `upload_playbook_json` | `INSERT` / `UPDATE` | **Core Flow** | Simpan rencana EDL (termasuk `sfxCues` & `audioQa`), hasil render `v1`, & skor |
| `render_jobs` | `job_type`, `entity_id`, `status`, `progress_pct`, `stage_label`, `retry_count` | `INSERT` / `UPDATE` | **Core Flow** | Persistent queue lokal (`MAX_RENDER_CONCURRENCY=1`) & zombie recovery saat restart |
| `storage/renders/<batchId>/<clipId>/v1/` | `video.mp4`, `subtitles.ass`, `subtitles.srt`, `cover.jpg` | `WRITE` | **Core Flow** | Output video 1080x1920 H.264/AAC siap upload + strip metadata (`-map_metadata -1`) |
| `storage/cache/sfx/` | `v1_<presetId>.wav` | `WRITE` / `READ` | **M25A/M29B SFX Cache** | Cache 12 preset efek suara stereo 48kHz sintetis lokal (`$0`, termasuk 6 preset Meme/Promo) |
| `meme_clip_assets` & `storage/meme-vault/` | `title`, `category`, `file_path`, `duration_sec`, `has_audio` | `INSERT` / `DELETE` | **M29B Meme Vault** | Koleksi klip meme/reaksi pendek (`<= 12s`) lokal per user dengan Payout Guard |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `.env` (root) | Mesin render video, SFX mixing, ASS burn-in, dan BS.1770 `ebur128`. | Tidak |
| `MAX_RENDER_CONCURRENCY` | `.env` (root) | Batas antrean FFmpeg paralel (default `1`, maks `2`) untuk melindungi CPU/RAM laptop. | Tidak |
| `APP_ENCRYPTION_KEY` | `.env` (root) | Dekripsi kunci BYOK `brain` untuk AI Director Multimodal Vision (opsional, ada fallback lokal). | **Ya (Key-Only)** |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Windows Path Escaping Safe (`cwd`)**: FFmpeg dijalankan dengan `cwd: absDir` dan filter `ass=subtitles.ass` tanpa path absolut huruf drive `C:\` agar 100% stabil di Windows.
2. **Audio Mute Valid (`anullsrc`) & Hard Guard 2 Lapis SFX**: Mode `mute_for_platform_sound` tetap menulis trek AAC stereo hening 48kHz (`< -60 dB`) agar tidak ditolak TikTok/iOS, serta mengunci `0 SFX` pada mode Mute `0%` maupun brief `strict_keep_original` (Live Audio).
3. **Clamp Durasi EDL & Anti-Potong Kalimat**: Setiap `startSec`/`endSec` diselaraskan ke batas kalimat (`snapSegmentToSpeechBoundary`) dan di-clamp terhadap `mediaAsset.durationSec` aktual.
4. **HTTP `206 Partial Content`**: Endpoint `/api/clips/:clipId/stream-video` dan `/api/sfx/preview/:presetId` mendukung header `Range` penuh agar scrubbing player & pratinjau SFX instan.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/campaigns/:id/batches/recommend-strategies` | `POST` | `{ "requestedCount": 4, "useAi": false }` | `200 OK` `{ "analysisMode", "diagnosticSummary", "dataSignals", "recommendations": [...] }` (0 tulis DB) |
| `/api/campaigns/:id/batches/estimate` | `POST` | `{ "requestedCount": 3, "targetConfig": { ... } }` | `200 OK` `{ "estimatedTokens": 2400, "estimatedRenderSec": 45 }` |
| `/api/campaigns/:id/batches` | `POST` | `{ "targetConfig": { ... }, "variantTargetConfigs": [...] }` | `201 Created` `{ "id": "...", "status": "queued" }` |
| `/api/batches/:batchId/stream` | `GET` | `Accept: text/event-stream` | Stream SSE event `progress` (`progressPct`, `stageLabel`, `clips[]`) hingga terminal |
| `/api/sfx/catalog` & `/api/sfx/preview/:presetId` | `GET` | `Range: bytes=0-` | Daftar 12 preset & 6 paket SFX `$0` + streaming audio `audio/wav` HTTP `206` |
| `/api/meme-vault`, `/upload`, `/:id/stream`, `/:id` | `GET`/`POST`/`DELETE` | Multipart video `<= 12s` | CRUD Brankas Meme Lokal + preview HTTP `206` + blokir HTTP `400` pada brief ketat |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/batches/*`, `/api/clips/:id/stream-video`, dan `/api/sfx/*` wajib melewati `requireAuth`.
- `SfxPresetIdSchema` memvalidasi ketat ID preset SFX terhadap daftar 6 preset resmi (*anti path-traversal*).
- Eksekusi FFmpeg 100% menggunakan `spawn(bin, argsArray, { cwd, shell: false })`.

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Video sumber 16:9 berisi teks di pinggir layar | Center crop ke 9:16 memotong teks penting | Mode `fit_blur_bg` menjaga lebar 16:9 utuh di tengah latar blur | Tersedia 4 mode: `fit_blur_bg`, `auto_face_track`, `center_crop`, `split_screen`. |
| User belum memasang kunci AI `brain` saat uji lokal | Generator gagal total | Fallback perencana heuristik lokal tetap mencetak multi-variasi valid | `edl-director.service.ts` jatuh aman ke rencana deterministik tervalidasi Zod. |
| 1 dari 5 variasi gagal render | Seluruh batch sia-sia | 4 variasi sukses tetap bisa ditonton/unduh; klip gagal punya tombol Retry | Status batch `partial_success` + endpoint `POST /api/clips/:clipId/retry`. |
| User mengunggah 3 video mentah sekaligus | Hanya video pertama yang terpotong | Variasi otomatis terdistribusi dan mendukung *Cinema Remix* lintas video | `render-queue.worker.ts` meneruskan seluruh `rawVideos[]` ke AI Director (`M17`/`M19`). |
| Pembicara terpotong di tengah kalimat | Video terasa gantung | Potongan otomatis berhenti di akhir kalimat (`.!?`) atau jeda bicara | `snapSegmentToSpeechBoundary()` + 3 mode `clipEndingMode` (`complete_story`/`full_source`/`part_series`). |
| Target negara US/Global namun teks Hook/CTA masih Indonesia | Algoritma pasar luar salah baca | 100% teks layar & Playbook dikunci Bahasa Inggris untuk target non-ID | `resolveContentLanguage()` + auto-sync negara di `TargetGeneratorPanel.vue`. |
| Subtitle muncul prematur `0:00` atau double di atas video bersubtitle bawaan | Subtitle tidak sinkron saat `speed`/`xfade` atau menimpa teks permanen | Timing 100% sinkron dan segmen bersubtitle bawaan dilewati otomatis (tetap jalan meski offline/404) | `computeEdlSegmentTimeline()` + `captionOverlapMode = 'auto_skip_embedded'` + fallback lokal `$0` CPU `detectEmbeddedSubtitlesLocalHeuristic()` (`M20`/`M29A`). |
| Banyak video kreator berbicara + B-Roll produk dalam 1 campaign (misal 11 video) | Suara 2-3 kreator bertabrakan dalam 1 klip & Gemini Vision kena timeout 55s / 404 | 1 klip mengunci tepat 1 kreator A-Roll utuh + 2-3 B-Roll True L-Cut (suara tetap utuh), Vision dibatasi maks 4 storyboard, & model BYOK auto-discover | `classifyRawSources()`, `bRollCutaways[]` FFmpeg `overlay=enable='between(t,...)'`, `discoverAvailableGeminiModels()`, & banner fallback transparan di Detail Batch (`M29A`). |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Target Audience Matrix & Multi-Variant AI Auto-Editor | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Gagal memulai generate batch dengan kode RAW_VIDEO_REQUIRED | kode: RAW_VIDEO_REQUIRED | dampak: tinggi
  cek: log: response HTTP 400 di Network tab | file: apps/api/src/services/batch.service.ts
  sql: SELECT id, original_filename, asset_type, status FROM media_assets WHERE campaign_id = ? AND asset_type = 'raw_video'
  penyebab: Belum ada berkas bertipe raw_video berstatus ready pada campaign tersebut
  solusi: Unggah minimal 1 video mentah di Kolom Kanan Studio Campaign sampai progress 100% lalu ulangi Generate
  terkait: UC-01, FN-01
- id: TS-02 | gejala: Status batch menjadi partial_success atau failed pada 1 klip | kode: RENDER_JOB_FAILED | dampak: sedang
  cek: log: stdout terminal API :4000 & kolom error_message | file: apps/api/src/workers/render-queue.worker.ts
  sql: SELECT id, status, progress_pct, stage_label, error_message, retry_count FROM render_jobs WHERE entity_id = ? ORDER BY created_at DESC LIMIT 10
  penyebab: File video sumber rusak pada detik tertentu, kehabisan ruang disk sementara, atau server dimatikan saat render
  solusi: Periksa error_message pada kartu klip terkait, pastikan ruang disk cukup, lalu klik tombol Coba Ulang Klip Ini
  terkait: UC-04, FN-03
- id: TS-03 | gejala: SFX transisi tidak terdengar pada hasil klip walau sudah dipilih | kode: SFX_GUARD_BYPASS | dampak: rendah
  cek: log: badge audio & edl_json.sfxCues di Clip Inspector | file: apps/api/src/services/media/sfx-engine.service.ts
  sql: SELECT id, version_number, actual_duration_sec FROM clip_versions WHERE clip_id = ? ORDER BY version_number DESC LIMIT 5
  penyebab: Mode audio diatur ke Mute 0% (Sound Platform) atau brief mengaktifkan Kunci Audio Live 100% (strict_keep_original) yang sengaja memblokir SFX
  solusi: Gunakan mode Original (-14 LUFS) atau Ducking 20% pada brief non-live bila ingin mengaktifkan efek suara SFX transisi
  terkait: UC-03, FN-04
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / Media yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Render batch 2 variasi `fit_blur_bg` + `mute_for_platform_sound` | Raw video 16:9 4-5 detik | Progress SSE `100% COMPLETED`, 2 player MP4 siap putar | `ffprobe` memverifikasi `1080x1920`, `hasAudio: true`, `meanVolumeDb < -60 dB`, `0 SFX` |
| `TC-02` | Render dengan Smart SFX Pack (`cinematic_punch`) pada mode Original | Raw video 2 segmen + `sfxPack: 'cinematic_punch'` | Badge SFX aktif di kartu klip & Audio Mix QA optimal | `ffprobe` & `ebur128` mendeteksi puncak SFX tanpa clipping (`True Peak <= -1 dBTP`) |
| `TC-03` | HTTP Range Streaming `bytes=0-1023` | `GET /api/clips/:id/stream-video` & `/api/sfx/preview/whoosh_transition` | Video scrubbing & pratinjau SFX instan | HTTP `206 Partial Content` + header `Content-Range` valid |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Mengapa render berjalan 1 video per waktu di laptop?**
   Batas `MAX_RENDER_CONCURRENCY=1` melindungi CPU dan RAM laptop (terutama kelas 8 GB) agar tidak hang saat menghasilkan 5-10 variasi sekaligus.
2. **Apakah efek suara transisi (SFX) memerlukan biaya atau install software luar?**
   Tidak (`$0`). Mesin SFX bawaan mensintesis 6 preset stereo 48kHz langsung secara lokal (`whoosh_transition`, `cinematic_riser`, `impact_boom`, `hook_pop`, `camera_shutter`, `subtle_tick`) dan meng-cache hasilnya di `storage/cache/sfx/`.
3. **Apa yang terjadi jika browser saya tertutup saat render batch sedang berjalan?**
   Render tetap berjalan aman di backend lokal (`renderQueueWorker`). Saat Anda membuka kembali halaman Detail Batch, koneksi SSE langsung menyambung ulang ke progres terkini.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-26 | `HEAD` | AhmadArifff | **M6** | Implementasi Target Audience Matrix, Reusable Target Profiles, AI Director EDL Planner, Local Queue + SSE, FFmpeg 9:16 Safe-Zone Renderer & Range Streaming. |
| 2026-11-28 | `HEAD` | AhmadArifff | **M17** | Upgrade Multi-Video Director (distribusi seluruh `rawVideos[]`), Anti-Cut Speech Boundary Snapper + `clipEndingMode`, & Kunci Bahasa Target Negara (US/Global -> 100% English). |
| 2026-11-28 | `HEAD` | AhmadArifff | **M19** | Upgrade AI Multimodal Cinema Remix Engine `$0`: Auto-Transcribe, Contact-Sheet Storyboard -> Gemini Vision (`thinkingBudget: 0`), True Cross-Video Montage, & FFmpeg Cinema VFX (`xfade`, Color Grading, Speed Ramp, `zoompan`). |
| 2026-11-28 | `HEAD` | AhmadArifff | **M20** | Precision Subtitle Sync (`computeEdlSegmentTimeline`) & Smart Anti-Double-Caption per segmen (`auto_skip_embedded`). |
| 2026-12-06 | `be71bdc` | AhmadArifff | **M25A** | Tambah **Smart Transition & Hook SFX Audio Engine** (6 preset WAV 48kHz `$0` + `t - peak_s` `adelay`/`amix`/`alimiter`, pratinjau `/api/sfx/preview/:presetId` HTTP 206, & Hard Guard `0 SFX` pada Live Audio & Mute `0%`). |
| 2026-12-06 | `609307e` | AhmadArifff | **M25B** | Integrasi pemecah segmen otomatis dari potongan Retake terkonfirmasi (`splitSegmentsExcludingCuts`) dan pengukuran pasca-render **BS.1770 Audio Mix QA** (`audio-qa-meter.service.ts`). |
| 2026-12-07 | `96e035c` | AhmadArifff | **M27** | Tambah **AI Strategy Recommender & Multi-Variant Auto-Config** (`target-strategy-recommender.service.ts`, `POST /api/campaigns/:id/batches/recommend-strategies`): memindai Brief, rasio/transkrip video mentah, & riwayat Autopsi Performa untuk mencetak N strategi settingan berskor 4-komponen (`0-100`, `$0` Lokal + AI BYOK null-safe), tombol **1-Klik Terapkan ke Form**, serta dukungan **Mode Multi-Strategi (`variantTargetConfigs[]`)** per klip dalam 1 batch. |
| 2026-12-07 | `d2ee1de` | AhmadArifff | **M29A** | **Story-Coherent Director + True L-Cut B-Roll + BYOK Auto-Discovery + Local `$0` Subtitle Detector**: memisahkan A-Roll kreator berbicara vs B-Roll visual (`classifyRawSources`) sehingga 1 klip mengunci tepat 1 kreator utuh + 2-3 overlay visual `bRollCutaways[]` tanpa memutus audio (FFmpeg `overlay`), membatasi Vision storyboard maks 4 video (anti-timeout 55s), menambah `discoverAvailableGeminiModels()` anti-404 pada `llm-json.adapter.ts` & `provider-ping.adapter.ts`, menambah fallback `$0` CPU `detectEmbeddedSubtitlesLocalHeuristic()` anti-double subtitle, serta banner peringatan AI fallback transparan + tombol langsung ke `/settings/api-keys` di halaman Detail Batch. |
| 2026-12-07 | `e9bdf21` | AhmadArifff | **M29B** | **Viral Meme/Comedy SFX `$0` + Brankas Meme Clip Lokal + Payout Compliance Guard**: menambah 6 preset SFX prosedural 48kHz (`vine_boom`, `record_scratch`, `cash_register`, `cartoon_boing`, `bruh_horn`, `glitch_zap`) & 2 paket (`viral_meme_comedy`, `sales_hype_promo`) menjadi 12 preset/6 paket; membangun tabel `MemeClipAsset` & API `/api/meme-vault/*` (upload `<= 12s`, HTTP 206 preview, hapus); menambahkan `isExternalVisualBlockedByRulebook()` Hard-Guard (blokir HTTP 400 + kunci UI pada brief ketat seperti Samsung `approved_footage_only`, terbuka pada brief fleksibel); integrasi FFmpeg cutaway `memeInserts[]` & `MemeVaultModal.vue`. |
| 2026-12-08 | `HEAD` | AhmadArifff | **M29C** | **AI Supplementary Visual / Promo Insert (`$0` Pollinations / BYOK / Kartu Promo Lokal) + Animasi 2.5D Ken Burns FFmpeg**: menambah `AiSupplementaryVisualModeSchema` & `EdlAiVisualInsertSchema` di `@clip/shared`, helper `generateSupplementaryPromoImage()` (Pollinations `$0` -> BYOK Gemini/OpenAI Image -> fallback pasti Kartu Promo Lokal `$0` anti-gagal batch), Payout Compliance Hard-Guard HTTP 400 (`AI_VISUAL_BLOCKED_BY_BRIEF`), overlay FFmpeg 2.5D Ken Burns RAM-aman (`540x960 -> 1080x1920`) tanpa memutus audio A-Roll, serta pemilih Visual Promo AI & badge `+ X Visual AI` di Studio. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Tombol Cek Estimasi**<br>`apps/web/components/studio/TargetGeneratorPanel.vue` | `apiRequest('/api/campaigns/:id/batches/estimate')` | `POST /api/campaigns/:id/batches/estimate` | `batchController.estimate` -> `batchService.estimate` -> `estimateBatchCost` | `campaigns`, `media_assets` (`SELECT`) |
| **2** | **Pemilih Paket SFX & Pratinjau Audio**<br>`apps/web/components/studio/TargetGeneratorPanel.vue` | `apiRequest('/api/sfx/catalog')` + `new Audio()` | `GET /api/sfx/catalog`, `GET /api/sfx/preview/:presetId` | `sfxController` -> `sfx-engine.service` | `storage/cache/sfx/v1_*.wav` |
| **3** | **Tombol Generate X Variasi**<br>`apps/web/components/studio/TargetGeneratorPanel.vue` | `apiRequest('/api/campaigns/:id/batches')` | `POST /api/campaigns/:id/batches` | `batchController.start` -> `batchService.startBatch` -> `renderQueueWorker.enqueueBatch` | `generation_batches`, `clips`, `clip_versions`, `render_jobs`, `storage/renders/` |
| **4** | **Live Progress Bar & Video Player**<br>`apps/web/pages/campaigns/[id]/batches/[batchId].vue` | `EventSource('/api/batches/:id/stream')` + `<video src>` | `GET /api/batches/:id/stream`, `GET /api/clips/:id/stream-video` | `batchController.streamProgress`, `batchController.streamVideo` | `render_jobs` (`SELECT`), stream MP4 `206` |
| **5** | **Analisis & Rekomendasi Strategi Viral (`$0` / AI BYOK)**<br>`apps/web/components/studio/TargetGeneratorPanel.vue` | `apiRequest('/api/campaigns/:id/batches/recommend-strategies')` | `POST /api/campaigns/:id/batches/recommend-strategies` | `batchController.recommendStrategies` -> `targetStrategyRecommenderService.recommendStrategiesForCampaign` | `campaigns`, `campaign_briefs`, `media_assets`, `clip_performance_logs`, `campaign_learning_playbooks` (`SELECT` read-only) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Generate 2 Variasi 9:16 Mode Mute 0% & Uji Guard SFX
- **Kondisi Awal di Layar:** Campaign memiliki 1 video mentah 16:9 (`sample-raw-m6.mp4`).
- **Langkah Uji:** Pilih Mode Audio `Mute Total 0%`, Framing `Fit-Width + Latar Blur`, Jumlah Variasi `2` -> klik **`Cek Estimasi`** -> klik **`Generate 2 Variasi`**.
- **Hasil UI yang Diharapkan:** Redirect ke `/campaigns/:id/batches/:batchId`, progress SSE bergerak hingga `100% | Status: COMPLETED`, tampil 2 kartu video dengan badge `Mute 0% (Sound Platform)` dan tombol `Unduh MP4`.
- **Hasil DB / Media yang Diharapkan:** 2 file `video.mp4` (`1080x1920`), `subtitles.ass`, `subtitles.srt`, dan `cover.jpg` terbentuk di `storage/renders/<batchId>/` dengan `audioQa.verdict = 'mute_verified'`.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/batches/:batchId`) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Mode Audio (Mute / Ducking / SFX)** | Setting awal serentak untuk seluruh variasi dalam 1 batch (`initialAudioMode`, `sfxConfig`). | Mengubah audio/SFX hanya pada 1 klip spesifik lewat prompt (`M8` Prompt Re-Editor -> `v2`) atau Visual Timeline (`M12`). | Batch generator membuat `v1` untuk semua klip; Re-Editor hanya mem-patch 1 klip. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Perencanaan multi-varian EDL, antrean render FFmpeg lokal, mixing SFX transisi, streaming progres SSE, dan preview hasil batch.
  - **TIDAK MENANGANI:** Penilaian detail playbook & Dewan Kritikus (`M7`/`M21`), patching prompt per klip (`M8`), atau bulk ZIP streaming (`M9`).

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..04`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `planMultiVariantEdls` (`apps/api/src/services/ai/edl-director.service.ts`) | `SHARED` | Merancang N variasi `EDL JSON v1.1` (termasuk Cinema Remix, Retake Split, Pacing Cloner, 70/30 Memory, & Language Lock). |
| **FN-02** | `renderEdlToMp4` (`apps/api/src/services/media/edl-renderer.service.ts`) | `LOCKED` | Menjalankan FFmpeg `cwd` aman Windows: framing 9:16, VFX, watermark, audio pipeline, SFX mix, ASS Safe-Zone, `-map_metadata -1`, & BS.1770 QA. |
| **FN-03** | `renderQueueWorker.enqueueBatch` (`apps/api/src/workers/render-queue.worker.ts`) | `LOCKED` | Mengelola antrean lokal SQLite `concurrency=1`, siaran SSE progres, retry parsial, dan zombie recovery saat startup. |
| **FN-04** | `appendSfxMixToFilterGraph` (`apps/api/src/services/media/sfx-engine.service.ts`) | `SHARED` | Menyelaraskan puncak SFX pada `t - peak_s` via `adelay` + `amix normalize=0` + `alimiter` dengan Hard Guard `0 SFX` pada Live Audio & Mute `0%`. |

### 11B. State Machine Status Batch (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> queued: POST /api/campaigns/:id/batches
    queued --> processing: renderQueueWorker mengambil antrean
    processing --> completed: Semua variasi sukses + BS.1770 QA + Viral Score
    processing --> partial_success: Sebagian klip sukses, >=1 klip gagal (siap retry)
    processing --> failed: Seluruh klip gagal / zombie timeout
    processing --> cancelled: User klik Batalkan Batch
    partial_success --> completed: Klip gagal berhasil di-retry satuan
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-007** | 2026-12-06 | `renderEdlToMp4` (`FN-02`, `LOCKED`) | Penambahan filter SFX opsional (`M25A`) dan pemanggilan pasca-render `measureAudioMixQa` (`M25B`) dilakukan secara aditif dengan Hard Guard 2 lapis sehingga output `Mute 0%` (`< -60 dB`) dan `strict_keep_original` tetap 100% tidak berubah. | Disetujui pada Review Task M25A & M25B |
| **EXC-2026-008** | 2026-12-07 | `planMultiVariantEdls` (`FN-01`, `SHARED`) & `renderQueueWorker` (`FN-03`, `LOCKED`) | Penambahan parameter opsional aditif `variantTargetConfigs[]` (`M27`) untuk mendukung Mode Multi-Strategi per variasi dalam 1 batch tanpa mengubah schema database Prisma maupun alur single-config eksisting. | Disetujui pada Review Task M27 |

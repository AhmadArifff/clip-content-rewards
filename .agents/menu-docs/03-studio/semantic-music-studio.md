---
id: "semantic-music-studio"
title: "Semantic Music Video Studio, Device Feasibility Advisor, Local Renderer, AI/TTS Bridge & SFX"
project: "clip-content-rewards"
category: "03-studio"
route: "/music-studio"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "PARTIAL_LOCK"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/video-ai-pipeline.html"
tags: ["music-studio", "sound-only", "device-profiler", "feasibility-advisor", "beat-grid", "shot-director", "instagram-agent", "still-to-film-25d", "ffmpeg-canvas", "comfyui-guard", "audio8-tts", "voiceover-ducking", "sfx-engine", "audio-qa"]
database_tables:
  - "music_studio_projects"
  - "campaign_briefs"
  - "generation_batches"
  - "clips"
  - "clip_versions"
  - "api_keys"
shared_dependencies:
  - "device-profiler.service.ts"
  - "feasibility-advisor.service.ts"
  - "music-video-renderer.service.ts"
  - "ai-media-bridge.service.ts"
  - "tts-narration.service.ts"
  - "sfx-engine.service.ts"
  - "audio-qa-meter.service.ts"
cross_menu_links:
  - "campaign-dan-brief"
  - "byok-api-keys"
  - "viral-score-dan-playbook"
  - "panduan-interaktif-dan-troubleshooter"
---

# Semantic Music Video Studio, Device Feasibility Advisor, Local Renderer, AI/TTS Bridge & SFX

> **Informasi Modul**: Route: `/music-studio`, `/campaigns/:id/studio` & `/settings/api-keys` | Penanggung Jawab: **AhmadArifff** | Status: **`Done` (M24A-C + M25A/B)** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Menyediakan ruang kerja lengkap `/music-studio` bagi brief campaign *Sound-Only / Visual Bebas* agar kreator dapat memeriksa kelayakan perangkat nyata terhadap 4 jalur mesin visual (Opsi A CPU Gratis, Opsi B Still-to-Film 2.5D, Opsi C1 ComfyUI GPU Lokal, Opsi C2 Cloud Video), menyusun storyboard terkunci beat lagu, serta merender MP4 9:16 lengkap dengan SFX transisi, Voiceover TTS, dan Audio Mix QA.
2. **Alur & Data Kunci**: Pintu masuk terhubung dari `/campaigns/:id/studio` (membawa kebijakan *strictest-wins* `aiVisualPolicy`), menjalankan Device Readiness Profiler lokal (CPU/RAM/GPU/VRAM/Disk/FFmpeg/ComfyUI `:8188`), FFmpeg PCM Beat Grid + Storyboard `shot-director` + Linter Caption `instagram-agent`, lalu merender lewat `music-video-renderer.service.ts` (Opsi A1 Canvas / A2 B-Roll / B 2.5D `540x960` + opsional AI Bridge/TTS/SFX + BS.1770) yang otomatis menyatu ke `GenerationBatch` -> `Clip` -> `ClipVersion v1`.
3. **Dampak Nyata**: Melindungi laptop kelas ringan (RAM 8 GB / non-CUDA) dari crash OOM lewat *Hardware Hard-Guard*, menjaga kepatuhan brief larangan visual AI lewat *Payout Guard `403`* & *Mandatory Cost Approval Token*, dan memberi akses penuh ke Skor Viral, Upload Playbook, Kalender Excel, serta Autopsi Performa.

> [!NOTE] **Penjelasan Bahasa Awam**
> Jika Anda mendapat brief campaign yang **hanya memberi file lagu atau tautan Official Sound tanpa video mentah**, `/music-studio` adalah studio khusus untuk membuatnya dari nol. Pertama, sistem memeriksa kuat-tidaknya laptop Anda secara jujur agar tidak salah pilih mode berat. Kedua, sistem membaca ketukan irama (BPM) dan puncak reff (*Chorus*) lagu, menyusun papan adegan vertikal 9:16, lalu merakit videonya memakai kanvas artistik (`$0`), klip B-Roll, atau foto yang digerakkan ala kamera 2.5D lengkap dengan opsi efek suara, narasi TTS gratis, dan hasil akhir yang langsung masuk ke Inspektor Klip.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Semantic Music Video Studio & Hardware Advisor | route: /music-studio | layout: split-2col
header: breadcrumb: Studio > Music Studio | title: Semantic Music Video Studio & Hardware Advisor | subtitle: Pindai kesiapan perangkat Opsi A/B/C, ekstrak Beat Grid & chorus lagu, susun storyboard 9:16, dan render MP4 siap tayang | badge: Opsi A/B $0 + Bridge Opsional
alerts:
  - warning | Payout Guard Aktif: Brief melarang visual AI (forbidden_no_ai) | Tampil saat proyek tertaut ke campaign berlarangan visual AI; tombol AI generator dikunci aman
buttons:
  - primary | Buat Proyek Baru | #btn-create-music-project | Membuat proyek studio musik (tertaut campaign atau mandiri)
  - secondary | Pindai Ulang Perangkat / Rekomendasi AI | #btn-refresh-feasibility | Membaca ulang CPU/RAM/GPU/VRAM/Disk nyata & meminta saran naratif AI
  - primary | Buat Storyboard Sinematik Terkunci Beat | #btn-generate-storyboard | Menyusun shot 9:16 (Frame 0 Poster) & Linter Caption instagram-agent
  - primary | Render Video Sinematik 1080x1920 | #btn-render-music | Mengirim render ke antrean concurrency=1 (Opsi A1/A2/B + SFX + TTS + BS.1770)
  - secondary | Cek Estimasi Biaya (Cost Gate) | #btn-estimate-ai-media | Menerbitkan token persetujuan biaya HMAC-SHA256 10 menit sebelum generate berbayar
  - secondary | Sintesis Narasi Voiceover (TTS) | #btn-synthesize-tts | Membuat audio narasi via Windows SAPI ($0), Audio8 TTS, OpenAI TTS, atau upload VO
panels:
  - col: full | title: Panel 1 - Device Feasibility Advisor (4 Kartu Opsi A / B / C1 / C2) | kind: grid | items: Verdict Deterministik, Dampak RAM/CPU, Estimasi ETA, Kualitas Hasil, Risiko Bug & Mitigasi | desc: Hardware Hard-Guard otomatis pada non-CUDA < 8 GB VRAM
  - col: left | title: Panel 2 - Proyek Musik, Upload Lagu / Official Sound & Beat Grid | kind: kv | items: Daftar Proyek, Saklar Upload Lagu vs Official Sound Manual, BPM & Puncak Chorus, Lirik & Mood | desc: Ekstraksi ritme FFmpeg PCM 8kHz lokal gratis
  - col: right | title: Panel 3 - Storyboard 6 Lapis Shot-Director & Linter Caption IG | kind: list | items: Shot #1 Frame 0 Poster, Gerak Kamera 9:16, Prompt Visual, Lipatan 125 Karakter, Batas 5 Hashtag | desc: Editor papan adegan terkunci beat dengan pembersih anti-slop
  - col: full | title: Panel 4 & 5 - Galeri Aset, SFX Beat, AI Visual/TTS Bridge & Preview 9:16 | kind: media | items: Upload Foto/B-Roll (maks 24), Pemilih SFX + Speaker Preview, Tab AI Keyframes ($0 Pollinations / BYOK / ComfyUI), Tab TTS Auto-Ducking 25%, Player HTTP 206 & Link Clip Inspector | desc: Perakitan MP4 lokal hingga terhubung penuh ke pipeline Campaign Clip
toasts:
  - success | "Render video musik selesai! Klik Buka di Clip Inspector untuk melihat Skor Viral & Playbook." | Muncul saat render-status completed
  - error | "Brief campaign melarang penggunaan gambar/video AI (Payout Guard 403)." | HTTP 403 | TS-01
  - error | "Perangkat tidak memenuhi syarat GPU NVIDIA CUDA >= 8 GB untuk ComfyUI lokal." | HTTP 400 | TS-02
  - error | "Persetujuan estimasi biaya belum dikonfirmasi atau kedaluwarsa (10 menit)." | HTTP 400 | TS-03
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Semantic Music Video Studio (/music-studio)
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Sutradara Klip Musik Sound-Only
  - id: localhw | label: Local Hardware Probe & FFmpeg 8.1.2 | type: system | side: right | role: Profiler CPU/RAM/GPU, Beat Grid, Renderer Opsi A/B, SFX & BS.1770
  - id: aibridge | label: Optional AI Visual & TTS Providers | type: system | side: right | role: Pollinations $0, Gemini/OpenAI/Fal, ComfyUI LAN, Windows SAPI / Audio8 TTS
  - id: sqlite | label: SQLite (MusicStudioProject & Clip Pipeline) | type: system | side: right | role: Proyek, Batch, Clip, ClipVersion & Receipts
usecases:
  - id: UC-01 | label: Pindai Kelayakan Perangkat & Advisor 5 Dimensi | summary: Membaca CPU/RAM/GPU/Disk nyata untuk memberi verdict jujur pada Opsi A, B, C1, dan C2
  - id: UC-02 | label: Ekstrak Beat Grid & Susun Storyboard 9:16 | summary: Memindai BPM/chorus lagu (atau Official Sound Manual), menyusun shot vertikal, & melint caption IG
  - id: UC-03 | label: Render Video Lokal Gratis (Opsi A1/A2/B 2.5D + SFX) | summary: Merender MP4 1080x1920 dengan kamera 2.5D hemat RAM, SFX beat, Audio QA BS.1770 & integrasi Clip Inspector
  - id: UC-04 | label: Generate Keyframe AI / ComfyUI (Payout & Cost Gate) | summary: Membuat aset visual opsional ($0 Pollinations atau BYOK) dengan token biaya 10 menit & guard 403
  - id: UC-05 | label: Sintesis Voiceover TTS & Auto-Ducking 25% | summary: Menambahkan narasi suara gratis offline Windows SAPI / Audio8 / OpenAI yang otomatis mengecilkan musik latar
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -> localhw : Probe CPU/RAM/GPU/Disk/ComfyUI (read-only)
  - UC-02 -> localhw : FFmpeg PCM onset Beat Grid + Chorus Peaks
  - UC-03 -> localhw : RenderQueueWorker -> FFmpeg Opsi A/B + SFX + BS.1770
  - UC-03 -> sqlite : Auto-create GenerationBatch, Clip & ClipVersion v1
  - UC-04 -> aibridge : Pollinations / BYOK / ComfyUI (wajib Cost Token & Payout Guard)
  - UC-05 -> aibridge : Windows SAPI ($0) / Audio8 / OpenAI TTS
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Membuka `/music-studio` (langsung atau via tombol 1-klik dari brief Sound-Only). | 1. Sistem memindai spesifikasi CPU, RAM, GPU/VRAM, Disk, dan port ComfyUI `:8188`.<br>2. Menampilkan 4 kartu kelayakan 5 dimensi; pada laptop 8 GB non-CUDA, Opsi A & B hijau dan Opsi C1 merah terkunci aman. | Klik **Penjelasan Mendalam AI** -> AI memperkaya narasi tanpa boleh mengubah verdict deterministik hardware. | Kreator memilih mesin render yang aman tanpa risiko laptop hang. |
| **UC-02** | Kreator | Membuat proyek musik di Panel 2. | 1. Unggah `.mp3/.wav/.m4a/.ogg` untuk memindai BPM & puncak chorus (atau pilih *Official Sound Manual*).<br>2. Klik **Buat Storyboard Sinematik Terkunci Beat** -> papan adegan 9:16 & Linter Caption IG (lipatan 125 karakter, maks 5 hashtag) tampil siap sunting. | Jika file audio rusak/korup, langsung dihapus dan ditolak `400 INVALID_AUDIO_FILE`. | `music_studio_projects.status = 'storyboard_ready'`. |
| **UC-03** | Kreator | Storyboard siap; opsional sudah mengunggah foto/B-Roll, SFX Pack, atau Voiceover. | 1. Pilih offset mulai Chorus, Color Grading, mode audio (`keep_song_100` vs `mute_for_official_sound`), lalu klik **Render Video Sinematik 1080x1920**.<br>2. `renderQueueWorker` merender MP4, mengukur BS.1770 Audio QA, dan otomatis membuat `GenerationBatch` -> `Clip` -> `ClipVersion v1`. | Jika file foto hilang di disk sebelum render, slot otomatis jatuh aman ke Opsi A1 Canvas agar render tetap sukses. | MP4 9:16 siap putar HTTP 206 & link **Buka di Clip Inspector** aktif. |
| **UC-04** | Kreator | Ingin memakai generator gambar/video AI di Panel 5. | 1. Pilih penyedia (`pollinations_free` `$0`, BYOK cloud, atau ComfyUI LAN).<br>2. Klik **Cek Estimasi Biaya** -> centang persetujuan -> klik **Generate** (memakai token HMAC 10 menit + cache receipt `$0` untuk retake). | Jika brief tertaut menetapkan `forbidden_no_ai`, langsung diblokir `403 AI_VISUAL_FORBIDDEN_BY_BRIEF`; ComfyUI non-CUDA diblokir `400 LOCAL_GPU_INSUFFICIENT`. | Aset visual tersimpan dan otomatis dipetakan ke slot shot storyboard. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Upload Brief di /campaigns/:id/studio"] --> B{"visualSourceMode?"}
  B -- "approved_footage_only" --> C["Lanjut Studio Clipping Biasa"]
  B -- "sound_only_free_visual" --> D["Banner 1-Klik ke /music-studio?campaignId=..."]
  D --> E["Device Readiness Profiler + Feasibility Advisor 5 Dimensi"]
  E --> F["Upload Audio (FFmpeg Beat Grid) atau Mode Official Sound Manual"]
  F --> G["Generate Storyboard Shot-Director + IG Hook/Caption Linter"]
  G --> H["Aset Foto/B-Roll / AI Bridge (Payout & Cost Gate) / TTS Auto-Ducking"]
  H --> I["RenderQueueWorker -> FFmpeg 1080x1920 (Opsi A1/A2/B + SFX + BS.1770)"]
  I --> J["Simpan ke Clip Campaign + Viral Score + Playbook + Preview HTTP 206"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Page**: `apps/web/pages/music-studio/index.vue`
- **Frontend Components**: `apps/web/components/music/DeviceFeasibilityPanel.vue`, `apps/web/components/music/MusicStoryboardPanel.vue`, `apps/web/components/music/MusicVisualRenderPanel.vue`, `apps/web/components/music/MusicAiBridgeAndTtsPanel.vue`, `apps/web/components/studio/BriefCapabilityGuardCard.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`BriefVisualSourceModeSchema`, `BriefAiVisualPolicySchema`, `DeviceFeasibilityReportSchema`, `MusicBeatGridSchema`, `MusicStoryboardSchema`, `MusicHookCaptionKitSchema`, `RenderMusicProjectInputSchema`, `AiMediaCostEstimateSchema`, `GenerateAiMediaInputSchema`, `SynthesizeMusicTtsInputSchema`)
- **Backend Route & Controller**: `apps/api/src/routes/music-studio.routes.ts`, `apps/api/src/controllers/music-studio.controller.ts`
- **Backend Services & Worker**: `apps/api/src/services/device-profiler.service.ts`, `apps/api/src/services/ai/feasibility-advisor.service.ts`, `apps/api/src/services/ai/ai-media-bridge.service.ts`, `apps/api/src/services/ai/tts-narration.service.ts`, `apps/api/src/services/music-semantic-analyzer.service.ts`, `apps/api/src/services/media/music-video-renderer.service.ts`, `apps/api/src/services/media/sfx-engine.service.ts`, `apps/api/src/services/media/audio-qa-meter.service.ts`, `apps/api/src/services/music-studio.service.ts`, `apps/api/src/workers/render-queue.worker.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Direktori Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `music_studio_projects` | `id`, `user_id`, `campaign_id`, `selected_engine_tier`, `ai_visual_policy`, `beat_grid_json`, `storyboard_json`, `shot_assets_json`, `generation_receipts_json`, `voiceover_file_path`, `voiceover_enabled`, `last_rendered_clip_id`, `status` | `INSERT` / `UPDATE` / `DELETE` / `SELECT` | **Core Flow** | Transisi status: `draft` -> `analyzed` -> `storyboard_ready` -> `rendered` |
| `generation_batches`, `clips`, `clip_versions` | `batch_diversity_mode: 'music_studio_semantic'`, `output_video_path`, `viral_score_total`, `upload_playbook_json`, `originality_audit_json` | `INSERT` / `UPDATE` | **Clip Pipeline (`M24B`)** | Menyatukan hasil render `/music-studio` ke Clip Inspector, Audio QA, Kalender/Excel, Bulk ZIP & Autopsi |
| `campaign_briefs` | `parsed_rulebook_json`, `capability_audit_json` | `SELECT` | **Strictest-Wins Guard** | Membaca `visualSourceMode`, `aiVisualPolicy`, & `audioPolicy` campaign tertaut |
| `storage/music-studio/<projectId>/` | `source_<ts>.<ext>`, `assets/msa_*.<ext>`, `voiceover/vo_*.wav` | `WRITE` / `DELETE` | **Media Assets** | Menyimpan lagu, maksimal 24 aset visual, & file voiceover TTS (bersih saat hapus proyek) |
| `storage/renders/<batchId>/<clipId>/v1/` | `video.mp4`, `subtitles.ass`, `subtitles.srt`, `cover.jpg` | `WRITE` / `READ` | **Render Output** | Format output standar yang kompatibel 100% dengan Clip Inspector & Bulk ZIP |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `.env` (root) | PCM Beat Grid, render Opsi A/B, SFX mix, TTS `-14 LUFS` + auto-ducking `25%`, dan BS.1770 QA. | Tidak |
| `JWT_SECRET` | `.env` (root) | Penandatanganan HMAC-SHA256 Mandatory Cost Approval Token (masa berlaku 10 menit) di AI Visual Bridge. | **Ya (Key-Only)** |
| `APP_ENCRYPTION_KEY` | `.env` (root) | Dekripsi kunci opsional BYOK (`gemini`, `openai`, `fal`, `comfyui_local`, `audio8_tts`). | **Ya (Key-Only)** |
| `MAX_RENDER_CONCURRENCY` | `.env` (root) | Berbagi antrean render tunggal (`1`) dengan Clip Auto-Editor agar RAM 8 GB tetap stabil. | Tidak |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Anti-Shell Injection & Read-Only Hardware Probe**: Seluruh pemanggilan `nvidia-smi`, PowerShell CIM, `ffmpeg`, `ffprobe`, dan Windows SAPI TTS memakai `spawn(bin, argsArray, { shell: false })` dengan parameter lewat *environment variable* aman.
2. **Zero-Hallucination Hardware Hard-Guard**: Keputusan `verdict` (`recommended`, `possible_with_caution`, `not_recommended_cloud_only`) dan blokir ComfyUI `< 8 GB VRAM / non-CUDA` dihitung 100% deterministik; AI tidak pernah boleh mengesampingkan batas perangkat keras.
3. **Strictest-Wins Payout Guard (`403`) & Live Audio Lock**: Jika brief tertaut melarang visual AI (`forbidden_no_ai`), seluruh generator visual AI diblokir `403 AI_VISUAL_FORBIDDEN_BY_BRIEF`. Jika brief mengunci audio live (`strict_keep_original`), Voiceover TTS dan SFX otomatis diblokir (`403 LIVE_AUDIO_LOCKED_NO_VOICEOVER` / `0 SFX`).
4. **Mandatory Cost Preview & Approval Token**: Pemanggilan AI gambar/video berbayar mewajibkan `POST /ai-media/estimate` -> token HMAC-SHA256 berlaku 10 menit + cache receipt per shot agar retake `$0`.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/music-studio/device-readiness` | `GET` | `?campaignId=...&aiVisualPolicy=allowed` | `200 OK` `{ "hardware": { ... }, "options": [A, B, C1, C2] }` |
| `/api/music-studio/projects/:id/render` | `POST` | `{ "engineTier": "option_b_still2film", "outputAudioMode": "keep_song_100", "sfxPack": "cinematic_punch" }` | `202 Accepted` `{ "renderState": { "status": "queued", "clipId": "..." } }` |
| `/api/music-studio/projects/:id/ai-media/estimate` | `POST` | `{ "mode": "image", "provider": "pollinations_free", "shotIndices": [1, 2] }` | `200 OK` `{ "estimatedUsd": 0, "approvalToken": "..." }` |
| `/api/music-studio/projects/:id/voiceover/synthesize` | `POST` | `{ "provider": "windows_sapi_free", "scriptText": "Dengarkan lagu terbaru..." }` | `200 OK` `{ "voiceoverFilePath": "...", "durationSec": 4.2 }` |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/music-studio/*` wajib `requireAuth` + validasi kepemilikan `userId` atas proyek maupun `campaignId`.
- Validasi anti-SSRF membatasi URL `comfyui_local` & `audio8_tts` hanya ke `localhost`/IP LAN privat, dan validator ComfyUI menolak Canvas UI JSON yang bukan API Prompt Graph.
- Batas maksimal **24 aset visual** per proyek (`ASSET_LIMIT_REACHED`) dengan pruning aman dan validasi ekstensi/FFprobe (`.jpg/.png/.webp/.mp4/.mov/.ogg`).

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Laptop 8 GB RAM / non-CUDA mencoba Opsi C1 ComfyUI Lokal | Crash OOM, Windows macet, atau render >45 menit | Opsi C1 otomatis dikunci aman & diarahkan ke Opsi A/B (`$0`) | *Hardware Hard-Guard* mengembalikan `400 LOCAL_GPU_INSUFFICIENT`. |
| Brief hanya memberi tautan Official Sound tanpa file MP3 | Kreator buntu tanpa file lagu | Mode **Official Sound Manual** tetap membangun Beat Grid & tips sinkron `00:00` | `buildManualBeatGrid()` + mode `mute_for_official_sound` (`< -60 dB`, `0 SFX`). |
| Brief Live Performance ("Approved folder only") memuat kata "music/song" | Salah redirect ke `/music-studio` | Tetap terkunci di Studio Clipping biasa | Prioritas 1 `hasStrictApprovedFootageRequirement()` mengunci `approved_footage_only`. |
| Upload file rusak / bukan audio ber-ekstensi `.mp3` | Beat Grid palsu dan file rusak menumpuk | File langsung dihapus & ditolak ramah | Verifikasi `ffprobe` -> `400 INVALID_AUDIO_FILE`. |
| Offset mulai lagu melebihi durasi file audio atau MP4 tanpa trek audio | FFmpeg gagal seek past EOF | Offset di-clamp aman & audio dipad dengan `apad`/`anullsrc` | `probeAudioStreamInfo()` sebelum eksekusi FFmpeg. |
| File foto/B-Roll terhapus manual sebelum render | Render gagal di tengah jalan | Slot kosong otomatis fallback mulus ke Opsi A1 Canvas | Pengecekan `fs.existsSync()` per slot di `music-video-renderer.service.ts`. |
| Render gagal setelah baris `GenerationBatch`/`Clip` dibuat | Muncul klip macet `rendering` selamanya di Campaign | Status batch/klip otomatis ditandai `failed` beserta pesan ramah | Blok `catch` di `startProjectRender()` memperbarui status `Clip` & `GenerationBatch`. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Semantic Music Video Studio | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Generator AI Visual ditolak dengan HTTP 403 AI_VISUAL_FORBIDDEN_BY_BRIEF | kode: AI_VISUAL_FORBIDDEN_BY_BRIEF | dampak: tinggi
  cek: log: banner Payout Guard di /music-studio | file: apps/api/src/services/ai/ai-media-bridge.service.ts
  sql: SELECT id, title, campaign_id, ai_visual_policy, selected_engine_tier FROM music_studio_projects WHERE id = ?
  penyebab: Dokumen brief campaign yang tertaut melarang penggunaan gambar atau video hasil AI (strictest-wins policy)
  solusi: Gunakan Opsi A1 (Kanvas Artistik Prosedural), Opsi A2 (B-Roll lokal asli), atau Opsi B menggunakan foto asli Anda sendiri
  terkait: UC-04, FN-04
- id: TS-02 | gejala: ComfyUI lokal ditolak dengan kode LOCAL_GPU_INSUFFICIENT | kode: LOCAL_GPU_INSUFFICIENT | dampak: tinggi
  cek: log: Panel 1 Device Feasibility Advisor | file: apps/api/src/services/device-profiler.service.ts
  sql: SELECT id, title, selected_engine_tier, status FROM music_studio_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 10
  penyebab: Perangkat lokal tidak memiliki GPU NVIDIA CUDA dengan VRAM minimal 8 GB
  solusi: Pilih Opsi A1/A2 atau Opsi B Still-to-Film 2.5D ($0 CPU lokal), Pollinations Free Keyframes, atau arahkan URL ComfyUI ke PC GPU NVIDIA di LAN
  terkait: UC-01, FN-01
- id: TS-03 | gejala: Generate AI berbayar gagal dengan COST_APPROVAL_REQUIRED atau COST_APPROVAL_INVALID | kode: COST_APPROVAL_REQUIRED | dampak: sedang
  cek: log: Panel 5 AI Bridge & network response 400 | file: apps/api/src/services/ai/ai-media-bridge.service.ts
  sql: SELECT id, title, status, last_render_error FROM music_studio_projects WHERE id = ?
  penyebab: Belum menekan Cek Estimasi Biaya, mengubah penyedia setelah estimasi, atau token persetujuan 10 menit telah habis
  solusi: Klik Cek Estimasi Biaya kembali, centang konfirmasi biaya, lalu klik Generate dalam waktu 10 menit
  terkait: UC-04, FN-04
- id: TS-04 | gejala: Sintesis Voiceover TTS gagal atau ditolak Live Audio Lock | kode: TTS_SYNTHESIS_FAILED | dampak: sedang
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/ai/tts-narration.service.ts
  sql: SELECT id, title, voiceover_provider, voiceover_enabled, output_audio_mode FROM music_studio_projects WHERE id = ?
  penyebab: Server lokal Audio8 TTS belum berjalan, naskah kosong, atau brief mengunci audio live 100% (LIVE_AUDIO_LOCKED_NO_VOICEOVER)
  solusi: Gunakan penyedia Windows Offline SAPI ($0 Gratis tanpa install) atau matikan Voiceover jika brief mewajibkan audio konser asli 100%
  terkait: UC-05, FN-05
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / File Media yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Deteksi Brief Sound-Only & Device Profiler | Brief *"Use this sound... Free visuals"* di laptop 8 GB non-CUDA | Banner 1-klik **Buka di Music Studio**; Opsi A/B Hijau, Opsi C1 Merah (`Non-CUDA`) | `parsed_rulebook_json.visualSourceMode === 'sound_only_free_visual'`; HTTP `200` |
| `TC-02` | Render Opsi A1/B + SFX + BS.1770 Audio QA | Proyek `.wav` 10s 120 BPM + Storyboard 4 shot + SFX `cinematic_punch` | Player preview HTTP 206 siap putar + tombol **Buka di Clip Inspector** | `video.mp4` (`1080x1920`), `cover.jpg`, `audioQa` terukur, `clips` & `clip_versions` terbentuk |
| `TC-03` | Payout Guard `403` & Voiceover Windows SAPI `$0` | Proyek tertaut brief `forbidden_no_ai`; sintesis TTS naskah 220 karakter | AI Bridge diblokir `403`; TTS Windows Offline menghasilkan audio VO + auto-ducking `25%` | Chunking TTS `<= 150c`, normalisasi `-14 LUFS`, 0 bocor ke brief live audio |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah saya harus punya GPU NVIDIA mahal untuk memakai `/music-studio`?**
   Tidak. Pada laptop RAM 8 GB tanpa NVIDIA, **Opsi A (CPU 100% Gratis)** dan **Opsi B (Still-to-Film 2.5D mode hemat RAM `540x960`)** tetap berjalan lancar. Opsi C1 GPU Lokal hanya terbuka otomatis jika komputer memiliki GPU CUDA minimal 8 GB VRAM.
2. **Apakah video hasil render `/music-studio` bisa diedit ulang, diberi skor viral, dan masuk Kalender Excel?**
   Ya. Setiap render di `/music-studio` otomatis membuat `GenerationBatch` -> `Clip` -> `ClipVersion v1` sehingga langsung mewarisi Skor Viral, Upload Playbook, Audio Mix QA, Dewan Kritikus, Kalender Excel, Bulk ZIP, dan Autopsi Performa.
3. **Apakah fitur narasi suara (TTS) membutuhkan API berbayar?**
   Tidak wajib. Tersedia pilihan **Windows Offline SAPI (`$0` Gratis, 100% lokal tanpa internet)** dan jembatan **Audio8 TTS lokal/LAN**, di samping opsi OpenAI TTS atau upload rekaman suara sendiri.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-30 | `97c175b` | AhmadArifff | **M24A** | Pembangunan awal menu `/music-studio`, Detektor Brief Sound-Only & AI Policy, Device Readiness Profiler & AI Feasibility Advisor 5 Dimensi, FFmpeg PCM Beat Grid, Shot-Director Storyboard, dan IG Hook/Caption Linter. |
| 2026-11-30 | `94b2547` | AhmadArifff | **M24B** | Mesin render FFmpeg lokal gratis Opsi A1 (Canvas), Opsi A2 (B-Roll Beat-Sync), dan Opsi B (Still-to-Film 2.5D `540x960`), galeri aset per shot, preview HTTP 206, & penyatuan penuh ke pipeline `Clip`. |
| 2026-11-30 | `d78de62` | AhmadArifff | **M24C** | Jembatan opsional AI Visual (`$0` Pollinations, BYOK, ComfyUI CUDA Guard & validator API JSON, Cost Approval Token, Payout Guard `403`, receipt cache) + Voiceover TTS (`windows_sapi_free`, `audio8-tts <= 150c`, OpenAI TTS, upload VO, auto-ducking `25%`). |
| 2026-12-06 | `be71bdc` | AhmadArifff | **M25A** | Integrasi **Smart Transition & Hook SFX Audio Engine** (`$0` DSP 6 preset + pratinjau audio `/api/sfx/preview/:presetId`) di `MusicVisualRenderPanel.vue` + guard `0 SFX` pada Mute `0%` & Live Audio. |
| 2026-12-06 | `609307e` | AhmadArifff | **M25B** | Pengukuran otomatis pasca-render **BS.1770 Audio Mix QA** (`audio-qa-meter.service.ts`) pada output `music-video-renderer.service.ts`. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (*Button, Form, Modal & Player*)

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Tombol Pindai Ulang / Detail AI**<br>`apps/web/components/music/DeviceFeasibilityPanel.vue` | `apiRequest()` | `GET /api/music-studio/device-readiness`, `POST .../ai-advice` | `musicStudioController` -> `probeDeviceHardwareProfile` -> `evaluateDeviceFeasibilityWithOptionalAi` | `campaign_briefs` (`SELECT`), read-only OS/FFmpeg/ComfyUI |
| **2** | **Form Buat / Simpan / Hapus Proyek**<br>`apps/web/pages/music-studio/index.vue` | `apiRequest()` | `POST / PATCH / DELETE /api/music-studio/projects` | `musicStudioController` -> `musicStudioService` | `music_studio_projects` (`INSERT/UPDATE/DELETE`) + folder `storage/music-studio/:id` |
| **3** | **Upload Audio & Pindai Beat Grid**<br>`apps/web/pages/music-studio/index.vue` | `fetch(FormData)` & `apiRequest()` | `POST .../audio`, `POST .../analyze-audio` | `musicStudioService` -> `analyzeUploadedAudioBeatGrid` / `buildManualBeatGrid` | `music_studio_projects` (`UPDATE`) + `source_*.ext` |
| **4** | **Tombol Buat & Simpan Storyboard**<br>`apps/web/components/music/MusicStoryboardPanel.vue` | `apiRequest()` | `POST .../generate-storyboard`, `PATCH .../storyboard` | `musicStudioService` -> `generateSemanticMusicStoryboard` -> `lintInstagramAgentHookAndCaption` | `music_studio_projects` (`UPDATE`) |
| **5** | **Galeri Aset Visual, SFX & Tombol Render MP4**<br>`apps/web/components/music/MusicVisualRenderPanel.vue` | `fetch(FormData)`, `apiRequest()`, `<video>` | `POST/PATCH/DELETE .../assets`, `POST .../render`, `GET .../render-status`, `GET /api/sfx/*` | `musicStudioService.startProjectRender` -> `renderQueueWorker` -> `renderMusicStoryboardToMp4` + `appendSfxMixToFilterGraph` + `measureAudioMixQa` | `generation_batches`, `clips`, `clip_versions`, `music_studio_projects`, `storage/renders/` |
| **6** | **Tab AI Visual Bridge & Voiceover TTS**<br>`apps/web/components/music/MusicAiBridgeAndTtsPanel.vue` | `apiRequest()` & `fetch(FormData)` | `POST .../ai-media/estimate`, `POST .../ai-media/generate`, `POST .../voiceover/synthesize` | `ai-media-bridge.service` & `tts-narration.service` | `music_studio_projects` (`shot_assets_json`, `generation_receipts_json`, `voiceover_*`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar
- **Konten #1 (Device Feasibility Advisor):** Klik *Pindai Ulang Perangkat* -> API mengembalikan `{ hardware: { cpuLogicalCores: 8, ramTotalGB: 7.28, gpuVramMB: 512, isCudaCapable: false }, options: [option_a_cpu: 'recommended', option_b_still2film: 'recommended', option_c1_local_gpu: 'not_recommended_cloud_only', option_c2_cloud_video: 'possible_with_caution'] }`.
- **Konten #2-5 (Audio Beat Grid -> Storyboard -> Render MP4 -> Clip Inspector):** Upload `.wav` 10s 120 BPM -> API mengisi `beatGrid.bpm` & `sections` -> klik *Buat Storyboard* (`Frame 0 Poster` pada Shot #1) -> klik *Render Video Sinematik* -> polling `render-status` mencapai `completed`, preview HTTP 206 siap putar, dan klik *Buka di Clip Inspector* menampilkan Skor Viral, Playbook, & Audio Mix QA BS.1770.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Fitur Serupa di Menu Lain | Perbedaan Utama dengan `/music-studio` | Kapan Memakai `/music-studio`? |
| :--- | :--- | :--- |
| **Studio Campaign (`/campaigns/:id/studio`)** | Berfokus pada pemotongan video mentah resmi dari folder brief (`approved_footage_only`, termasuk konser live M23B). | Gunakan `/music-studio` ketika brief **hanya mewajibkan lagu/sound resmi** dan membebaskan visual sinematik (`sound_only_free_visual`). |
| **Ritme Referensi (`/pacing`)** | Mengekstrak pola tempo & durasi shot dari *video viral referensi*. | Gunakan `/music-studio` untuk memindai **BPM & struktur lagu (Intro/Chorus)** serta menyusun storyboard visual baru dari lirik dan genre musik. |
| **System Doctor (`/settings/api-keys`)** | Memeriksa kesehatan binary FFmpeg, SQLite WAL, font, dan ruang disk dasar studio. | Gunakan **Device Feasibility Panel** di `/music-studio` untuk membandingkan CPU/RAM/GPU/VRAM terhadap 4 opsi mesin render video musik secara detail 5 dimensi. |

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..05`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `probeDeviceHardwareProfile` & `evaluateDeviceFeasibilityWithOptionalAi` (`device-profiler.service.ts` & `feasibility-advisor.service.ts`) | `LOCKED` | Pembacaan hardware read-only & keputusan deterministik anti-halusinasi (Opsi C1 wajib CUDA >= 8 GB VRAM). |
| **FN-02** | `analyzeUploadedAudioBeatGrid` & `generateSemanticMusicStoryboard` (`music-semantic-analyzer.service.ts`) | `OPEN` | Ekstraksi BPM/chorus FFmpeg PCM lokal, penyusunan shot 9:16, dan linter caption 125-char/5-hashtag. |
| **FN-03** | `renderMusicStoryboardToMp4` (`apps/api/src/services/media/music-video-renderer.service.ts`) | `LOCKED` | Renderer lokal Opsi A1/A2/B 2.5D (`540x960` -> `1080x1920`), auto-ducking TTS `25%`, SFX beat mix, & BS.1770 QA. |
| **FN-04** | `estimateAiMediaGeneration` & `generateAiMediaForProject` (`apps/api/src/services/ai/ai-media-bridge.service.ts`) | `LOCKED` | Menegakkan Payout Guard `403`, Hardware Hard-Guard CUDA, validator ComfyUI API JSON, HMAC Cost Token 10 menit, & receipt cache. |
| **FN-05** | `synthesizeMusicVoiceover` (`apps/api/src/services/ai/tts-narration.service.ts`) | `OPEN` | Chunking teks `<= 150 karakter`, sintesis Windows SAPI `$0` / Audio8 TTS / OpenAI TTS, dan normalisasi `-14 LUFS`. |

### 11B. State Machine Proyek Music Studio (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> draft: Buat Proyek Baru
    draft --> analyzed: Upload Lagu / Pindai Beat Grid
    analyzed --> storyboard_ready: Generate Storyboard 9:16 + Lint Caption
    storyboard_ready --> storyboard_ready: Upload Aset / AI Keyframes / Voiceover TTS
    storyboard_ready --> rendered: RenderQueueWorker Selesai -> Auto-Create Clip v1
    rendered --> rendered: Re-Render dengan Pengaturan / SFX / TTS Baru
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-009** | 2026-12-06 | `renderMusicStoryboardToMp4` (`FN-03`, `LOCKED`) | Penambahan filter auto-ducking Voiceover `25%` (`M24C`), SFX Beat Mix (`M25A`), dan pengukuran pasca-render BS.1770 (`M25B`) dilakukan secara aditif tanpa mengubah proteksi `403` Live Audio maupun skala hemat RAM `540x960` pada Opsi B 2.5D. | Disetujui pada Review Task M24C, M25A, & M25B |

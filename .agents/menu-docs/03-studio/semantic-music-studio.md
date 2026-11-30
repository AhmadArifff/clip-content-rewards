---
id: "semantic-music-studio"
title: "Semantic Music Video Studio, Device Feasibility Advisor & Sound-Only Router"
project: "clip-content-rewards"
category: "03-studio"
route: "/music-studio"
lead_developer: "AhmadArifff"
status: "Done"
last_commit: "HEAD"
last_updated: "2026-11-30"
tags: ["music-studio", "sound-only", "device-profiler", "feasibility-advisor", "beat-grid", "shot-director", "instagram-agent"]
database_tables:
  - "music_studio_projects"
  - "campaign_briefs"
---

# Semantic Music Video Studio, Device Feasibility Advisor & Sound-Only Router

> **Informasi Modul**: Route: `/music-studio` & `/campaigns/:id/studio` | Penanggung Jawab: **AhmadArifff** | Status: **`Done` (Pilar M24A)** | Terakhir Diperbarui: **2026-11-30**

---

## 1. Ringkasan Eksekutif (3 Kalimat Inti)

1. **Fungsi Produk**: Menyediakan ruang kerja khusus `/music-studio` bagi brief campaign *Sound-Only / Visual Bebas* agar kreator dapat memeriksa kemampuan perangkat nyata terhadap 3 opsi mesin visual (Opsi A CPU Gratis, Opsi B Still-to-Film 2.5D, Opsi C GPU Lokal / Cloud) sekaligus menyusun storyboard sinematik terkunci ketukan beat lagu.
2. **Alur & Mesin Utama**: Pintu masuk tetap tunggal dari `/campaigns/:id/studio` (Brief Parser + Capability Guard otomatis mendeteksi `visualSourceMode: 'sound_only_free_visual'` & `aiVisualPolicy`), lalu memicu Device Readiness Profiler lokal (CPU/RAM/GPU/VRAM/Disk/FFmpeg/ComfyUI `:8188`), AI Feasibility Advisor 5 dimensi, FFmpeg PCM Beat Grid + Song Structure Analyzer, serta penyusun Storyboard `shot-director` & Linter Caption `instagram-agent`.
3. **Dampak Nyata**: Melindungi perangkat laptop kelas ringan (RAM 8 GB / non-CUDA) dari crash OOM lewat *Hardware Hard-Guard*, menjaga kepatuhan brief larangan visual AI (*Payout Guard*), dan menghasilkan papan adegan sinematik siap render untuk Pilar M24B.

---

## 2. Core Flow & Topologi Arsitektur

### Alur Kerja Normal (Happy Path)
1. **Pintu Masuk Tunggal di Campaign**: Kreator mengunggah/menempel brief di `/campaigns/:id/studio`. Jika brief hanya mewajibkan lagu/sound resmi dan membebaskan visual (`visualSourceMode: 'sound_only_free_visual'`), kartu Perisai Kapabilitas menampilkan tombol 1-klik **Buka di Music Studio** (`/music-studio?campaignId=...`).
2. **Pemindaian Perangkat & Feasibility Advisor**: Halaman `/music-studio` langsung memanggil `GET /api/music-studio/device-readiness`, membaca spesifikasi nyata perangkat secara lokal (read-only, cache 60 detik), dan menampilkan 4 kartu kelayakan 5 dimensi (*Opsi A CPU*, *Opsi B Still-to-Film 2.5D*, *Opsi C1 ComfyUI GPU Lokal*, *Opsi C2 Cloud BYOK Video*). Pengguna juga bisa klik **Penjelasan Mendalam AI (BYOK)** untuk memperkaya saran teknis tanpa mengubah verdict deterministik.
3. **Input Lagu atau Official Sound Manual**: Kreator membuat proyek (terhubung Campaign atau mandiri), memilih mode **Upload File Lagu** (`.mp3/.wav/.m4a/.mp4`) atau **Official Sound Manual** (tautan sound + BPM + lirik), serta saklar audio final (`Audio Lagu 100%` vs `Mute 0% Official Sound`).
4. **Ekstraksi Beat Grid & Struktur Lagu**: Backend menjalankan FFmpeg PCM s16le 8kHz mono onset/energy envelope secara 100% lokal (atau kalkulasi BPM manual) untuk menghasilkan tempo BPM, interval beat (`60/BPM`), durasi bar (`240/BPM`), Top 5 puncak energi, dan pembagian bagian lagu (*Intro -> Verse -> Build-Up -> Chorus -> Outro*).
5. **Storyboard Shot-Director & Hook/Caption Linter**: Kreator mengklik **Buat Storyboard Sinematik Terkunci Beat** -> sistem menyusun shot vertikal 9:16 dengan aturan Frame 0 Poster, gerak kamera ramah vertikal, prompt visual per shot, serta Linter Caption `instagram-agent` (Skor Hook 0-100, pratinjau lipatan 125 karakter, batas 5 hashtag, dan pembersih anti-slop).

### Diagram Alir Proses (Mermaid)
```mermaid
graph TD
  A["Upload Brief di /campaigns/:id/studio"] --> B{"visualSourceMode?"}
  B -- "approved_footage_only" --> C["Lanjut Studio Clipping Biasa"]
  B -- "sound_only_free_visual" --> D["Banner 1-Klik ke /music-studio?campaignId=..."]
  D --> E["Device Readiness Profiler + Feasibility Advisor 5 Dimensi"]
  E --> F["Upload Audio (FFmpeg Beat Grid) atau Mode Official Sound Manual"]
  F --> G["Generate Storyboard Shot-Director + IG Hook/Caption Linter"]
  G --> H["Simpan Draft ke music_studio_projects (Siap Render M24B)"]
```

### Peta Komponen Arsitektur
- **Frontend Page**: `apps/web/pages/music-studio/index.vue`
- **Frontend Components**: `apps/web/components/music/DeviceFeasibilityPanel.vue`, `apps/web/components/music/MusicStoryboardPanel.vue`, `apps/web/components/studio/BriefCapabilityGuardCard.vue`, `apps/web/components/layout/StudioShell.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`BriefVisualSourceModeSchema`, `BriefAiVisualPolicySchema`, `DeviceHardwareProfileSchema`, `DeviceFeasibilityReportSchema`, `MusicBeatGridSchema`, `MusicStoryboardSchema`, `MusicHookCaptionKitSchema`)
- **Backend Route & Controller**: `apps/api/src/routes/music-studio.routes.ts`, `apps/api/src/controllers/music-studio.controller.ts`
- **Backend Services**: `apps/api/src/services/device-profiler.service.ts`, `apps/api/src/services/ai/feasibility-advisor.service.ts`, `apps/api/src/services/music-semantic-analyzer.service.ts`, `apps/api/src/services/music-studio.service.ts`, `apps/api/src/services/brief-parser.service.ts`, `apps/api/src/services/ai/brief-capability-guard.service.ts`

---

## 3. Matriks Keterlibatan Basis Data & Storage Lokal

| Tabel Prisma / Direktori Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `music_studio_projects` | `id`, `user_id`, `campaign_id`, `selected_engine_tier`, `audio_source_mode`, `output_audio_mode`, `ai_visual_policy`, `bpm`, `beat_grid_json`, `storyboard_json`, `hook_caption_kit_json`, `status` | `INSERT` / `UPDATE` / `DELETE` / `SELECT` | **Core Flow** | Transisi status: `draft` -> `analyzed` -> `storyboard_ready` -> `rendered` (M24B) |
| `campaign_briefs` | `parsed_rulebook_json`, `capability_audit_json` | `UPDATE` / `SELECT` | **Single-Door Entry** | Menyimpan `visualSourceMode` & `aiVisualPolicy` hasil ekstraksi brief |
| `storage/music-studio/<projectId>/` | `source_<ts>.<ext>` | `WRITE` / `DELETE` | **Audio Upload** | Menyimpan berkas lagu unggahan (validasi FFprobe wajib; otomatis dibersihkan saat ganti file atau hapus proyek) |

---

## 4. Logika Bisnis, Keamanan & Validasi Kunci

1. **Anti-Shell Injection & Read-Only Hardware Probe**: Seluruh pemanggilan `nvidia-smi`, PowerShell CIM, `ffmpeg`, dan `ffprobe` wajib memakai `spawn(bin, argsArray, { shell: false })` dengan batas timeout ketat (`2.5-3.8 detik`) serta fallback aman tanpa pernah melempar HTTP `500`.
2. **Zero-Hallucination Hardware Hard-Guard**: Keputusan `verdict` (`recommended`, `possible_with_caution`, `not_recommended_cloud_only`) dan `blockedByBriefPolicy` dihitung 100% secara deterministik. Pemanggilan BYOK AI hanya memperkaya penjelasan naratif dan tidak pernah diizinkan mengubah status GPU non-CUDA menjadi aman.
3. **Prioritas Strict Approved Footage & Strictest-Wins AI Policy**: Brief yang memuat frasa folder footage wajib (seperti *Mumford & Sons Live CMA*) selalu terkunci pada `approved_footage_only`. Untuk `aiVisualPolicy`, kebijakan paling ketat (`forbidden_no_ai`) selalu menang atas nilai lebih longgar agar payout kreator tetap terlindungi.
4. **Validasi Berkas Audio Nyata**: Upload audio melewati whitelist ekstensi, batas `150 MB`, sanitasi path `resolveSafeStoragePath()`, dan verifikasi stream `ffprobe` sebelum disimpan; berkas rusak langsung dihapus dan ditolak dengan HTTP `400`.
5. **Auth & Isolasi Kepemilikan**: Seluruh endpoint `/api/music-studio/*` wajib `requireAuth` dan memvalidasi `userId` baik pada proyek maupun `campaignId` yang ditautkan.

---

## 5. Skenario Edge Cases & Celah Lapangan (*Field Edge-Case & Gap Audit*)

| No | Skenario Edge Case | Potensi Risiko Lapangan | Solusi & Penanganan Sistem |
| :---: | :--- | :--- | :--- |
| 1 | **Laptop 8 GB RAM / GPU Non-CUDA mencoba Opsi C1 Lokal** | Crash CUDA/System OOM, Windows macet, atau render >45 menit. | *Hardware Hard-Guard* mengunci Opsi C1 (`not_recommended_cloud_only`), menjelaskan selisih VRAM/RAM aktual, dan mengarahkan ke Opsi A/B atau C2 Cloud. |
| 2 | **Brief hanya memberi tautan Official Sound tanpa file MP3** | Kreator terhambat karena tidak punya file audio untuk diunggah. | Mode **Official Sound Manual** menghitung Beat Grid dari BPM + durasi + lirik manual dan mengaktifkan tips sinkron detik `00:00` untuk mode `Mute 0%`. |
| 3 | **Brief Live Performance ("Approved folder only") mengandung kata "music/song"** | Salah redirect ke `/music-studio` padahal wajib memakai video konser resmi. | Aturan prioritas 1 `hasStrictApprovedFootageRequirement()` mengunci `approved_footage_only` bahkan jika respons AI keliru. |
| 4 | **Upload file rusak / bukan audio ber-ekstensi `.mp3`** | Beat Grid menghasilkan angka palsu dan file rusak menumpuk di disk. | `uploadProjectAudio()` memverifikasi durasi lewat `ffprobe`; jika gagal, file langsung dihapus dan API mengembalikan `400 INVALID_AUDIO_FILE`. |
| 5 | **Lagu singkat (10s) dengan banyak shot (8 shot) pada BPM pelan (60 BPM)** | Shot terakhir melewati batas durasi lagu aktual. | `buildBeatSnappedWindows()` menurunkan `beatsPerShot` ke 1 beat bila perlu dan mengunci akhir shot terakhir tepat di `safeDuration`. |

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / File Media yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Deteksi Brief Sound-Only | Teks brief *"Use this sound... Free visuals"* di Studio Campaign | Banner 1-klik **Buka di Music Studio** muncul dengan badge `Sound-Only (Bebas)` | `parsed_rulebook_json.visualSourceMode === 'sound_only_free_visual'` |
| `TC-02` | Device Readiness Profiler | Buka `/music-studio` di laptop 8 GB non-CUDA | 4 kartu kelayakan tampil; Opsi A/B Hijau, Opsi C1 Merah (`Non-CUDA`), Drawer 5 Dimensi terbuka | Response `200` valid sesuai `DeviceFeasibilityReportSchema` |
| `TC-03` | Upload WAV & Storyboard | Upload `.wav` 10s 120 BPM lalu klik *Buat Storyboard* | Beat Grid `ffmpeg_pcm_onset`, 4 shot terkunci beat, Shot #1 berlabel `Frame 0 Poster`, Linter IG tampil | `music_studio_projects.status === 'storyboard_ready'` & file tersimpan aman |
| `TC-04` | Validasi Audio Rusak & Anti-Slop | Upload file teks ber-ekstensi `.mp3`; simpan caption dengan em-dash | Upload ditolak ramah `400`; em-dash dibersihkan otomatis saat simpan caption | 0 file yatim tersisa; `hookCaptionKit.captionFull` bebas em-dash |

---

## 7. Panduan Tanya-Jawab Cepat (*Operational Q&A*)

- **Pertanyaan:** *Apakah saya harus punya GPU NVIDIA mahal untuk memakai `/music-studio`?*
  - **Jawaban:** Tidak. Pada laptop RAM 8 GB tanpa NVIDIA, **Opsi A (CPU 100% Gratis)** dan **Opsi B (Still-to-Film 2.5D mode hemat RAM 540x960)** tetap berjalan lancar. Opsi C1 GPU Lokal hanya terbuka otomatis jika komputer memiliki GPU CUDA minimal 8 GB VRAM.
- **Pertanyaan:** *Kapan storyboard di `/music-studio` bisa dirender menjadi MP4 dan masuk ke daftar Clip Campaign?*
  - **Jawaban:** Pada Pilar **M24A** ini, fondasi deteksi brief, profiler perangkat 5 dimensi, Beat Grid lokal, dan editor Storyboard + Linter Caption sudah selesai dan tersimpan penuh di database. Mesin render MP4 fisik (Opsi A & Opsi B 2.5D) yang mengalirkan hasilnya ke tabel `Clip` Campaign akan diaktifkan di Pilar berikutnya (**M24B**).

---

## 8. Riwayat Perubahan (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-30 | `HEAD` | AhmadArifff | **M24A (V2)** | Pembangunan awal menu `/music-studio`, Detektor Brief Sound-Only & AI Policy, Device Readiness Profiler & AI Feasibility Advisor 5 Dimensi, FFmpeg PCM Beat Grid Analyzer, Shot-Director Storyboard Editor, dan Instagram-Agent Hook/Caption Linter. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (*Button, Form, Modal & Player*)

### 9A. Matriks Keterlacakan Per-Konten (*UI Element -> Composable/API -> Backend Call Chain -> DB/Storage*)

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Tombol Pindai Ulang / Detail AI**<br>File: `apps/web/components/music/DeviceFeasibilityPanel.vue` | `apiRequest()`<br>File: `apps/web/composables/useApi.ts` | `GET /api/music-studio/device-readiness`<br>`POST /api/music-studio/device-readiness/ai-advice` | `musicStudioController -> musicStudioService.getDeviceReadiness -> probeDeviceHardwareProfile -> evaluateDeviceFeasibilityWithOptionalAi` | `campaign_briefs` (`SELECT` opsional), read-only OS/FFmpeg/ComfyUI |
| **2** | **Form Buat / Simpan / Hapus Proyek**<br>File: `apps/web/pages/music-studio/index.vue` | `apiRequest()` | `POST /api/music-studio/projects`<br>`PATCH / DELETE /api/music-studio/projects/:id` | `musicStudioController -> musicStudioService.create/update/deleteProject` | `music_studio_projects` (`INSERT/UPDATE/DELETE`) + hapus folder `storage/music-studio/:id` |
| **3** | **Upload Audio & Pindai Beat Grid**<br>File: `apps/web/pages/music-studio/index.vue` | `fetch(FormData)` & `apiRequest()` | `POST /api/music-studio/projects/:id/audio`<br>`POST /api/music-studio/projects/:id/analyze-audio` | `musicStudioController -> musicStudioService.upload/analyzeProjectAudio -> analyzeUploadedAudioBeatGrid / buildManualBeatGrid` | `music_studio_projects` (`UPDATE`) + `storage/music-studio/:id/source_*.ext` |
| **4** | **Tombol Buat & Simpan Storyboard**<br>File: `apps/web/components/music/MusicStoryboardPanel.vue` | `apiRequest()` | `POST /api/music-studio/projects/:id/generate-storyboard`<br>`PATCH /api/music-studio/projects/:id/storyboard` | `musicStudioController -> musicStudioService.generate/saveStoryboard -> generateSemanticMusicStoryboard -> lintInstagramAgentHookAndCaption` | `music_studio_projects` (`UPDATE`) |
| **5** | **Banner Pengalihan Sound-Only**<br>File: `apps/web/components/studio/BriefCapabilityGuardCard.vue` | `<NuxtLink>` | Navigasi `/music-studio?campaignId=:id` | Membaca `audit.visualSourceMode` dari `campaign_briefs` | `campaign_briefs` (`SELECT`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar
- **Konten #1 (Device Feasibility Advisor):** Klik *Pindai Ulang Perangkat* -> API mengembalikan `{ hardware: { cpuLogicalCores: 8, ramTotalGB: 7.28, gpuVramMB: 512, isCudaCapable: false }, options: [option_a_cpu: 'recommended', option_b_still2film: 'recommended', option_c1_local_gpu: 'not_recommended_cloud_only', option_c2_cloud_video: 'possible_with_caution'] }` -> Drawer 5 dimensi menampilkan dampak RAM, ETA, kualitas hasil, dan mitigasi bug.
- **Konten #2-4 (Audio Beat Grid -> Storyboard -> Lint Caption):** Upload `.wav` 10s 120 BPM -> API mengisi `beatGrid.bpm`, `sections: [Intro, Build-Up, Chorus, Outro]` -> klik *Buat Storyboard* -> API menyusun 4 shot terkunci beat dengan `isFrameZeroPoster: true` pada Shot #1 -> edit caption menyisipkan karakter terlarang lalu klik *Simpan* -> API membersihkan karakter tersebut dan memperbarui badge `Lipatan 125 Karakter` serta `Hashtag: N/5`.

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa di Menu Lain | Perbedaan Utama dengan `/music-studio` | Kapan Memakai `/music-studio`? |
| :--- | :--- | :--- |
| **Studio Campaign (`/campaigns/:id/studio`)** | Berfokus pada pemotongan video mentah resmi dari folder brief (`approved_footage_only`, termasuk konser live M23B). | Gunakan `/music-studio` ketika brief **hanya mewajibkan lagu/sound resmi** dan membebaskan visual sinematik (`sound_only_free_visual`). |
| **Ritme Referensi (`/pacing`)** | Mengekstrak pola tempo & durasi shot dari *video viral referensi* untuk ditiru potongannya ke video mentah. | Gunakan `/music-studio` untuk memindai **BPM & struktur lagu (Intro/Chorus)** serta menyusun storyboard visual baru dari lirik dan genre musik. |
| **System Doctor (`/settings/api-keys`)** | Memeriksa kesehatan binary FFmpeg, SQLite WAL, font, dan ruang disk dasar studio. | Gunakan **Device Feasibility Panel** di `/music-studio` untuk membandingkan spesifikasi CPU/RAM/GPU/VRAM perangkat terhadap 3 opsi mesin render video musik (Opsi A/B/C) secara detail 5 dimensi. |

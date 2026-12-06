---
id: "visual-timeline-editor"
title: "Visual Multi-Track Timeline Editor Interaktif (Direct EDL v1.1)"
project: "clip-content-rewards"
category: "03-studio"
route: "/clips/:clipId"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/video-ai-pipeline.html"
tags: ["timeline-editor", "multi-track", "split-segment", "zoom", "edl-render", "openmotion", "M12"]
database_tables:
  - "clips"
  - "clip_versions"
  - "media_assets"
shared_dependencies:
  - "edl-renderer.service.ts"
  - "viral-evaluator.service.ts"
  - "sfx-engine.service.ts"
cross_menu_links:
  - "prompt-reeditor-versioning"
  - "smart-autocrop-dan-cover"
  - "ai-video-generator"
---

# Visual Multi-Track Timeline Editor Interaktif (`M12`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menghadirkan editor visual 4-track (*Overlay Hook/CTA*, *Potongan Video*, *Subtitle Safe-Zone*, dan *Audio Mixing & SFX*) langsung di browser pada Tab ke-4 `/clips/:clipId` agar kreator dapat memangkas, membelah (*split*), menyusun ulang potongan, mengatur zoom/crop, dan memindahkan posisi safe-zone secara presisi tanpa bergantung pada prompt teks saja.
2. **Alur & Data Kunci**: Komponen `VisualTimelineEditor.vue` menyinkronkan jarum playhead secara live terhadap pemutar `<video>`, membaca batas durasi aktual `media_assets` (`sourceMediaList`), memodifikasi draft `EdlDocument v1.1`, lalu mengirimnya ke `POST /api/clips/:clipId/render-edl` (validasi ketat `EdlSchema` Zod) untuk dirender FFmpeg `8.1.2` ke versi non-destruktif `v(N+1)` pada `clip_versions`.
3. **Dampak Nyata**: Kreator mendapatkan kecepatan AI sekaligus kendali presisi ala mini-NLE lokal (`$0` biaya cloud), lengkap dengan pembaruan skor viral otomatis, sinkronisasi Upload Playbook terhadap volume audio, dan rollback instan ke versi sebelumnya.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan sebuah meja potong video mini langsung di dalam browser Anda (mirip aplikasi editing video di laptop, tetapi lebih ringkas). Anda cukup klik garis waktu untuk melompat ke detik tertentu, tekan **Belah Segmen** untuk memotong bagian yang terlalu panjang, geser slider **Zoom**, naik-turunkan posisi **Subtitle**, atau geser volume suara ke `0%`/`25%`, lalu klik **Render Timeline** untuk mencetak versi baru (`v2`) tanpa merusak versi sebelumnya.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Clip Inspector - Tab 4 Visual Multi-Track Timeline Editor | route: /clips/:clipId | layout: player-plus-4track-timeline
header: breadcrumb: Campaign > Batch > Inspektor Klip > Timeline Visual | title: Visual Multi-Track Timeline Editor (Direct EDL v1.1) | subtitle: Kendali presisi 4 track (Hook/CTA, Video Segments, Subtitle Safe-Zone, Audio & SFX) langsung ke FFmpeg lokal | badge: M12 AKTIF ($0)
buttons:
  - secondary | Belah Segmen / Duplikat / Geser / Hapus | #btn-tl-segment-ops | Memanipulasi blok potongan video dengan batas aman minimal 0.5s
  - secondary | Auto-Deteksi Fokus Subjek | #btn-tl-autotrack | Memindai koordinat Fokus X wajah/subjek per segmen (integrasi M13)
  - secondary | Preset Audio: Mute 0% / Duck 15% / Duck 25% / 100% | #btn-tl-audio-presets | Mengatur cepat volume suara asli & menyinkronkan status sound platform
  - primary | Render Timeline ke v(N+1) | #btn-tl-render-edl | Memvalidasi EdlSchema dan merender versi baru non-destruktif via FFmpeg
panels:
  - col: top | title: Time Ruler & 4 Track Visual Interaktif | kind: timeline | items: Jarum Playhead Live Sync, Track 1 Hook/CTA, Track 2 Blok Segmen Video, Track 3 Subtitle Safe-Zone, Track 4 Audio & SFX | desc: Representasi visual durasi & susunan potongan klip
  - col: bottom | title: Inspektor Properti Segmen & Kontrol Global | kind: form-grid | items: In/Out Detik, Zoom 1.0x-2.0x, Slider Fokus X (8%-92%), Framing 9:16, Teks Hook & CTA, Offset Vertikal Subtitle (45%-82%), Slider Volume & Paket SFX | desc: Penyetelan angka presisi untuk segmen terpilih
filters: Pemilih Segmen Aktif (#1..#N) | Mode Framing (center_crop / fit_blur_bg / split_screen / auto_face_track)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Visual Multi-Track Timeline Editor (M12)
actors:
  - id: creator | label: Kreator Clipper | type: person | side: left | role: Editor Presisi Timeline Klip
  - id: timelineApi | label: Express Direct EDL Renderer & Evaluator | type: system | side: right | role: Validator Zod EdlSchema, FFmpeg Clamping & Scorer
usecases:
  - id: UC-01 | label: Scrubbing Playhead & Manipulasi Blok Segmen | summary: Kreator melompat via Time Ruler, memangkas in/out, membelah, menduplikat, atau menggeser urutan segmen
  - id: UC-02 | label: Atur Zoom, Framing, Fokus X, Hook & Safe-Zone | summary: Kreator menyesuaikan tampilan visual per segmen dan posisi teks agar aman dari tombol platform
  - id: UC-03 | label: Atur Mixing Audio Asli & Paket SFX ($0) | summary: Kreator mengatur volume 0%-120% atau preset Ducking/Mute beserta efek suara transisi
  - id: UC-04 | label: Render Langsung Draft EDL ke v(N+1) | summary: Sistem memvalidasi EDL, merender MP4 baru non-destruktif, dan menghitung ulang skor + Playbook
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-04 -> timelineApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 s.d UC-04 (Edit Visual 4-Track -> Render `v(N+1)`)**:
  - *Pre-Condition*: Klip terbuka di `/clips/:clipId` dengan minimal 1 segmen aktif pada `EdlDocument` dan media sumber tersedia di `storage/uploads/`.
  - *Post-Condition*: Draft `EdlDocument` lolos `EdlSchema` + `clampEdlToMediaDurations()`, FFmpeg menghasilkan `v(N+1)/video.mp4` (`1080x1920`), `clip_versions` bertambah 1 baris baru, dan Upload Playbook sinkron otomatis.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["Tab Timeline Visual + Live Playhead Sync (<video>)"] --> B["Trim / Split / Duplikat / Zoom / Hook / Safe-Zone / Audio Slider"]
  B --> C["POST /api/clips/:clipId/render-edl"]
  C --> D["Validasi EdlSchema (Zod) + clampEdlToMediaDurations()"]
  D --> E["FFmpeg 8.1.2 Multi-Segment Render -> folder v(N+1)"]
  E --> F["evaluateClipVersion -> Skor Baru & Playbook Sinkron"]
  F --> G["Simpan clip_versions v(N+1) + Update activeVersionId (Siap Rollback)"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Schema** | `packages/shared/src/index.ts` | `EdlSchema` v1.1 (`segments`, `audio`, `hookBanner`, `captions`, `supportingOverlays`, `complianceOverlays`) |
| **Frontend Editor** | `apps/web/components/studio/VisualTimelineEditor.vue`, `apps/web/pages/clips/[clipId].vue` | Antarmuka 4-track responsif 3 tema (termasuk mobile `390px` min-height `44px`), sinkronisasi playhead `@timeupdate`/`@seek` |
| **Backend Render Direct** | `apps/api/src/routes/clip.routes.ts`, `apps/api/src/controllers/clip.controller.ts`, `apps/api/src/services/clip.service.ts` (`renderCustomEdl`) | Validasi Zod, clamping durasi terhadap `media_assets`, render FFmpeg `v(N+1)`, & evaluasi skor ulang |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/clips/:clipId` | Wajib Cookie | - | `200 OK` menyertakan `sourceMediaList[]` (durasi & dimensi sumber) sebagai batas trim timeline |
| `POST /api/clips/:clipId/render-edl` | Wajib Cookie | `{ edl: EdlDocument, labelNote? }` | `201 Created` versi `v(N+1)` / `422` bila `segments` kosong atau EDL ilegal |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Zero Unvalidated EDL ke FFmpeg**: Seluruh payload `POST /api/clips/:clipId/render-edl` divalidasi penuh lewat `EdlSchema` (Zod) dan di-clamp oleh `clampEdlToMediaDurations()` agar tidak pernah melewati panjang fisik footage sumber.
2. **Proteksi Segmen Pendek & Hapus Terakhir**: UI mencegah split pada segmen `< 1.0s`, menjaga `endSec >= startSec + 0.5s`, dan menonaktifkan tombol hapus jika tinggal 1 segmen tersisa.
3. **Sinkronisasi Otomatis Mode Audio ke Playbook**: Menggeser volume ke `0%` otomatis menetapkan `muteOriginal: true` dan `< 90%` menyalakan panduan sound platform di Upload Playbook.
4. **Responsivitas 4 Tab pada Layar `390px`**: Label tab otomatis menyusut rapi (`Skor`, `Playbook`, `Prompt`, `Timeline`) dengan target sentuh minimal `44px`.

---

## 6. Ketergantungan Lintas Modul

- **Smart Auto-Crop & Cover (`smart-autocrop-dan-cover.md`)**: Tombol *Auto-Deteksi Fokus Subjek* dan slider *Fokus X* terpasang langsung di dalam komponen `VisualTimelineEditor.vue`.
- **Smart Transition SFX (`ai-video-generator.md`)**: Pilihan paket SFX `minimal_pro`/`energetic_shorts`/`cinematic_build` dapat diubah langsung di Track 4 Audio Timeline.
- **Prompt Re-Editor & Versioning (`prompt-reeditor-versioning.md`)**: Berbagi Riwayat Versi (`v1..vN`) dan tombol Rollback yang sama.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek versi klip yang dirender langsung dari Visual Timeline Editor (read-only)
SELECT clip_id, version_number, user_prompt, actual_duration_sec, viral_score_total, render_duration_ms, created_at
FROM clip_versions
WHERE user_prompt LIKE '%Timeline%' OR user_prompt LIKE '%Direct EDL%'
ORDER BY created_at DESC
LIMIT 20;

# Cek durasi & dimensi media sumber yang menjadi batas trim timeline (read-only)
SELECT id, campaign_id, original_name, duration_sec, width, height, has_audio
FROM media_assets
WHERE asset_type = 'raw_video'
ORDER BY created_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `media_assets`, `clips`, & `clip_versions` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg `8.1.2` lokal untuk mengeksekusi render langsung `EdlDocument` |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | Tab `Timeline Visual` (`POST /render-edl`) | Klik **Belah Segmen**, ubah teks Hook, pilih **Duck 25%**, lalu klik **Render Timeline ke v2** | `v2` aktif dengan `2` segmen, strip audio `Ducking 25%`, Playbook menampilkan `Audio Asli Dikecilkan (Ducking 25%)`, & `ffprobe` membaca `1080x1920` |
| `FN-02` | Live Playhead Sync | Klik titik tertentu pada Time Ruler | Pemutar `<video>` melompat ke detik tersebut dan garis playhead bergerak sinkron saat video diputar |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Kirim `POST /render-edl` dengan `segments: []` | Validasi Zod `EdlSchema` | Ditolak HTTP `422` tanpa memicu proses FFmpeg |
| `EXC-02` | Klik **Belah Segmen** pada potongan `< 1.0s` | Guard durasi UI `VisualTimelineEditor.vue` | Menampilkan pesan ramah durasi minimal `1.0 detik` tanpa merusak draft EDL |
| `EXC-03` | Akses `/api/clips/:clipId/render-edl` tanpa cookie login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Tab `Timeline Visual` (`M12`)** vs **Tab `Edit Prompt` (`M8`)** | `/clips/:clipId` Tab 4 vs Tab 3 | Timeline Visual memodifikasi langsung struktur `EdlDocument` (detik potong, split, zoom, slider audio) tanpa LLM (`$0`); Edit Prompt menggunakan instruksi teks alami & preset cepat. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M12`**: `apps/api/src/__tests__/m12.visual-timeline.test.ts` memverifikasi render direct multi-segmen `v2` nyata FFmpeg `1080x1920`, sinkronisasi Ducking `25%` pada Playbook, & penolakan HTTP `422` pada payload `segments: []`.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-28` | `v1.1.0-M12` | Rilis Visual Multi-Track Timeline Editor 4-track (`VisualTimelineEditor.vue`), endpoint `POST /api/clips/:clipId/render-edl`, & live playhead sync. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

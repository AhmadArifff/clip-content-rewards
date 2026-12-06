---
id: "smart-autocrop-dan-cover"
title: "Smart Face-Tracking Auto-Crop 9:16 & Cover Frame Selector"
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
tags: ["smart-autocrop", "face-tracking", "cover-selector", "ml-vision", "9-16-crop", "ffmpeg", "M13", "M21"]
database_tables:
  - "master_presets"
  - "clips"
  - "clip_versions"
  - "media_assets"
shared_dependencies:
  - "edl-renderer.service.ts"
  - "render-queue.worker.ts"
  - "VisualTimelineEditor.vue"
cross_menu_links:
  - "visual-timeline-editor"
  - "ai-video-generator"
  - "download-dan-bundle"
---

# Smart Face-Tracking Auto-Crop 9:16 & Cover Frame Selector (`M13` / `M21`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini memotong video horizontal (`16:9`) menjadi vertikal (`9:16`) sambil mengikuti posisi wajah atau pembicara aktif secara otomatis (*Smart Auto-Track 9:16*) serta menyediakan pemindai 6 kandidat frame sampul (*cover*) non-AI terbaik lengkap dengan unduhan langsung resolusi **HD asli** maupun **Thumbnail YouTube 16:9 (`1280x720`)**.
2. **Alur & Data Kunci**: Mesin vision lokal murni Node.js + FFmpeg (`vision-tracker.service.ts`) membaca sampel RGB24 ringan (`160x90 @ 2fps`) lewat pipe memori tanpa Python maupun file sementara, menghitung klaster wajah (*YCbCr skin cluster* + delta gerakan/tepi) menjadi koordinat `focusX` (`0.08`-`0.92`) pada `edl_json`, serta menulis kandidat `cover-cand-0..5.jpg` dan `cover.jpg` aktif di folder versi klip.
3. **Dampak Nyata**: Video podcast 2-pembicara atau rekaman panggung lebar tetap terpusat rapi di `1080x1920` bebas wajah terpotong, sementara thumbnail terbaik yang 100% berasal dari frame asli video (lolos larangan cover AI brief) langsung terbawa ke tombol unduh satuan dan Bulk ZIP.

> [!NOTE] **Penjelasan Bahasa Awam**
> Saat mengubah video horizontal YouTube menjadi video vertikal HP, masalah tersering adalah wajah pembicara terpotong di pinggir layar dan sampul video buram saat sedang berkedip. Fitur ini bekerja seperti **juru kamera otomatis** yang menggeser bingkai mengikuti posisi wajah pembicara di kiri atau kanan, sekaligus memotret 6 momen paling tajam agar Anda tinggal klik sampul paling menarik (atau unduh langsung ukuran Thumbnail YouTube 16:9) dalam 1 detik!

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Cover Frame Selector & Smart Auto-Track 9:16 | route: /clips/:clipId & /campaigns/:id/studio | layout: player-cover-grid-plus-timeline
header: breadcrumb: Campaign > Batch > Inspektor Klip > Sampul & Auto-Track | title: Smart Face-Tracking Auto-Crop 9:16 & Cover Selector | subtitle: Pelacakan fokus subjek lokal $0 & pemilih 6 kandidat cover frame asli (HD + Thumbnail YT 16:9) | badge: M13 / M21 AKTIF ($0)
buttons:
  - primary | Pindai 6 Kandidat Cover | #btn-scan-covers | Mengekstrak & memeringkat 6 frame paling tajam dengan 1 badge TOP
  - secondary | Pakai Frame Playhead | #btn-cover-playhead | Mengambil frame persis pada detik pemutar video saat ini sebagai cover.jpg
  - secondary | Unduh HD / YT 16:9 | #btn-download-cover-variant | Mengunduh langsung frame kandidat dalam resolusi Full HD atau 1280x720 fit-blur-bg
  - primary | Auto-Deteksi Fokus Subjek | #btn-tl-autotrack | Memindai koordinat focusX (8%-92%) untuk seluruh segmen di Tab Timeline Visual
panels:
  - col: left | title: Panel Pemilih Sampul / Cover Terbaik (100% Frame Asli) | kind: grid | items: 6 Kartu Thumbnail 320px, Skor Ketajaman, Badge TOP, Tombol Terapkan, Unduh HD & YT 16:9 | desc: Ganti cover tanpa render ulang MP4
  - col: right | title: Kontrol Mode Framing auto_face_track & Slider Fokus X | kind: form | items: Dropdown Framing (auto_face_track), Slider Fokus X (8%-92%), Indikator Metode Deteksi (skin_cluster / motion_edge) | desc: Penyesuaian crop horizontal per segmen di Visual Timeline & Target Matrix
filters: Preset Mode Framing (auto_face_track di master_presets) | Format Unduh Cover (HD Asli / YouTube 16:9)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Smart Auto-Crop 9:16 & Cover Frame Selector (M13 / M21)
actors:
  - id: creator | label: Kreator Clipper | type: person | side: left | role: Pengatur Framing 9:16 & Pemilih Sampul
  - id: visionApi | label: Express FFmpeg Vision & Cover API | type: system | side: right | role: Pelacak RGB24 YCbCr & Pemeringkat 6 Cover
usecases:
  - id: UC-01 | label: Aktifkan Smart Auto-Track 9:16 Saat Generate Batch | summary: Worker otomatis memindai fokus wajah/gerakan dan mengisi focusX sebelum merender crop dinamis
  - id: UC-02 | label: Pindai & Sesuaikan Fokus X per Segmen di Timeline | summary: Kreator menjalankan auto-deteksi fokus subjek dan menyempurnakan slider 8%-92% sebelum render v(N+1)
  - id: UC-03 | label: Pindai 6 Kandidat Cover atau Pakai Frame Playhead | summary: Kreator memilih frame paling tajam sebagai cover.jpg tanpa merender ulang MP4
  - id: UC-04 | label: Unduh Kandidat Cover HD Asli atau Thumbnail YT 16:9 | summary: Kreator langsung mengunduh gambar frame pilihan dalam ukuran asli maupun 1280x720
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-02 -> visionApi
  - UC-03 -> visionApi
  - UC-04 -> visionApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Smart Auto-Track 2-Pembicara)**:
  - *Pre-Condition*: Video sumber `16:9` telah diunggah di `storage/uploads/` dan mode `auto_face_track` dipilih.
  - *Post-Condition*: Setiap segmen mendapat koordinat `focusX` akurat (`left < 0.38`, `right > 0.62`, atau fallback `motion_edge`/`0.50` bila tanpa wajah) dan FFmpeg mencetak `1080x1920` terpusat pada subjek.
- **UC-03 & UC-04 (Pilih Cover & Unduh HD / YT 16:9)**:
  - *Pre-Condition*: Versi klip telah memiliki `video.mp4` di folder versi.
  - *Post-Condition*: `cover.jpg` diperbarui dengan `Cache-Control: no-store` dan cache-bust `?cb=...`, otomatis terbawa ke unduhan satuan maupun Bulk ZIP.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["Video Sumber 16:9 (Raw Media)"] --> B["FFmpeg RGB24 Pipe Memori (160x90 @ 2fps)"]
  B --> C["vision-tracker.service.ts (YCbCr Skin + Motion + Edge)"]
  C --> D["Koordinat focusX (0.08-0.92) per Segmen -> Dynamic Crop FFmpeg 1080x1920"]
  D --> E["GET /cover-candidates -> 6 Thumbnail + Skor + Badge TOP"]
  E --> F["PATCH /cover (Timpa cover.jpg) atau Unduh Langsung HD / YT 16:9 (1280x720)"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Schema** | `packages/shared/src/index.ts` | `FramingModeSchema` (`'auto_face_track'`) & `EdlSegmentSchema.focusX` (`0.08`-`0.92`) |
| **Vision & Renderer** | `apps/api/src/services/media/vision-tracker.service.ts`, `apps/api/src/services/media/edl-renderer.service.ts` | `analyzeSubjectFocusTrack()`, `extractAndRankCoverCandidates()`, `extractCoverVariantAtTimestamp()` (`hd`/`yt16x9`), & dynamic crop terpusat FFmpeg |
| **Worker & Controller** | `apps/api/src/workers/render-queue.worker.ts`, `apps/api/src/services/clip.service.ts`, `apps/api/src/controllers/clip.controller.ts` | Integrasi auto-track batch & endpoint `/auto-track-crop`, `/cover-candidates`, `/cover-candidate/:idx`, `PATCH /cover` |
| **Frontend UI** | `apps/web/pages/clips/[clipId].vue`, `apps/web/components/studio/VisualTimelineEditor.vue` | Panel Pemilih Sampul 6 kandidat + tombol HD/YT 16:9 + slider Fokus X |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `POST /api/clips/:clipId/auto-track-crop` | Wajib Cookie | `{ segments[] }` | `200 OK` koordinat `focusX` & `cropX` terhitung per segmen |
| `GET /api/clips/:clipId/cover-candidates` | Wajib Cookie | `?versionId=...` | `200 OK` daftar 6 kandidat (timestamp, skor, `isTop`) |
| `GET /api/clips/:clipId/cover-candidate/:idx` | Wajib Cookie | `?versionId=...&download=1&format=hd\|yt16x9` | `200 OK` (`image/jpeg`) pratinjau atau unduhan HD / YT `1280x720` / `400 INVALID_CANDIDATE_INDEX` |
| `PATCH /api/clips/:clipId/cover` | Wajib Cookie | `{ versionId, timestampSec }` | `200 OK` memperbarui `cover.jpg` dan `clip_versions.cover_image_path` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Zero Shell Injection & Validasi Indeks Ketat**: Seluruh proses FFmpeg memakai `spawn(env.FFMPEG_PATH, argsArray, { shell: false })`, path terisolasi `resolveSafeStoragePath()`, dan indeks kandidat divalidasi ketat `0 <= idx <= 5` (`400 INVALID_CANDIDATE_INDEX`).
2. **Rumus Geometri Crop Terpusat**: Ekspresi `crop=W:H:x='trunc(clip(iw*focusX-W/2,0,iw-W))':y='trunc((ih-H)/2)'` mencegah subjek di sisi ekstrem kiri/kanan terpotong bingkai.
3. **Anti-Stale Cache & Reset Ganti Versi**: Header `Cache-Control: no-store`, query cache-bust `?cb=...`, serta watcher `selectedVersion` yang mereset daftar kandidat saat user berpindah `v1` <-> `v2`.
4. **100% Lokal & Non-AI Cover**: Bebas Python/ONNX tambahan dan 100% diekstrak dari frame asli video agar patuh pada larangan gambar AI dari brief brand.

---

## 6. Ketergantungan Lintas Modul

- **Visual Timeline Editor (`visual-timeline-editor.md`)**: Menjadi lokasi kontrol tombol *Auto-Deteksi Fokus Subjek* dan slider *Fokus X*.
- **AI Auto-Editor (`ai-video-generator.md`)**: Memakai preset `auto_face_track` (preset ke-38 di `master_presets`) pada saat generate batch awal.
- **Download & Bulk ZIP (`download-dan-bundle.md`)**: Otomatis menyertakan berkas `cover.jpg` terbaru yang dipilih user.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek preset auto_face_track di master_presets (read-only)
SELECT category, code, label_id, is_active
FROM master_presets
WHERE code = 'auto_face_track';

# Cek versi klip yang memiliki cover_image_path aktif terbaru (read-only)
SELECT id, clip_id, version_number, cover_image_path, created_at
FROM clip_versions
WHERE cover_image_path IS NOT NULL
ORDER BY created_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `master_presets` dan `clip_versions` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg lokal untuk RGB24 pipe, ekstraksi kandidat cover, & thumbnail YT 16:9 |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | Tab `Timeline Visual` (`POST /auto-track-crop`) | Pindai video 2-pembicara (kiri `0-3s`, kanan `3-6s`) lalu render `v2` | Segmen 0 `focusX < 0.38`, Segmen 1 `focusX > 0.62`, output `v2/video.mp4` lolos `ffprobe 1080x1920` |
| `FN-02` | Panel Cover Selector (`GET /cover-candidates`, `PATCH /cover`) | Klik **Pindai 6 Kandidat Cover** lalu pilih kandidat ke-2 | Tampil 6 thumbnail + 1 badge `TOP`; `cover.jpg` terbarui `> 1 KB` (`image/jpeg`) dan `<video poster>` langsung segar |
| `FN-03` | Unduh Cover HD & YT 16:9 | Klik `HD` dan `YT 16:9` pada kartu kandidat | Mengunduh JPEG Full HD asli dan `1280x720` (`ffprobe` 16:9 valid) |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Akses `GET /cover-candidate/9` (di luar rentang `0..5`) | Validator indeks `clipController` | Ditolak HTTP `400 INVALID_CANDIDATE_INDEX` |
| `EXC-02` | Video tanpa wajah manusia (rekaman layar / produk) | Fallback `motion_edge` / `balanced_center` | Tetap mengembalikan `focusX` valid (`0.50`) tanpa crash |
| `EXC-03` | Akses endpoint vision/cover tanpa sesi login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Framing `auto_face_track` (`M13`)** vs **`center_crop` (`M6`)** | Dropdown Mode Framing | `center_crop` selalu memotong tetap di tengah (`50%`); `auto_face_track` menghitung `focusX` per segmen mengikuti posisi pembicara/subjek. |
| **Cover Frame Selector (`M13/M21`)** vs **Cover Otomatis Awal (`M6`)** | Panel Kiri `/clips/:clipId` vs Worker Render | Render awal otomatis memotret 1 frame default di `1.2s`; Cover Selector memindai 6 momen terbaik + frame playhead + ekspor HD/YT 16:9 tanpa render ulang MP4. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M13` & `M21`**: `apps/api/src/__tests__/m13.vision-crop-cover.test.ts` dan `apps/api/src/__tests__/m21.cover-download-and-critic-council.test.ts` memverifikasi pelacakan 2-pembicara kiri/kanan, 6 kandidat cover, pembaruan `cover.jpg`, unduhan HD & YT 16:9 (`1280x720`), & guard indeks ilegal `400`.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-28` | `v1.1.0-M13` | Rilis `vision-tracker.service.ts` (YCbCr Skin + Motion/Edge Auto-Track & 6-Candidate Cover Ranker), dynamic crop FFmpeg, & Panel Cover Selector. |
| `2026-11-28` | `v1.6.0-M21` | Tambah unduhan langsung kandidat cover resolusi `HD` asli dan Thumbnail YouTube `16:9` (`1280x720`) via `extractCoverVariantAtTimestamp()`. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

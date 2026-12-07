---
id: "anotasi-frame-dan-brand-kit"
title: "Frame-by-Frame Visual Annotation & Brand Asset Kit Reusable"
project: "clip-content-rewards"
category: "03-studio"
route: "/brand-kits"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-07"
last_verified_against_code: "2026-12-07"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["frame-annotation", "pin-notes", "brand-asset-kit", "ass-colors", "watermark", "motlab", "M15"]
database_tables:
  - "clip_annotations"
  - "brand_asset_kits"
  - "clips"
  - "clip_versions"
shared_dependencies:
  - "StudioShell.vue"
  - "ass-subtitle.builder.ts"
  - "render-queue.worker.ts"
  - "TargetGeneratorPanel.vue"
cross_menu_links:
  - "prompt-reeditor-versioning"
  - "ai-video-generator"
  - "brankas-produk-dan-ugc"
---

# Frame-by-Frame Visual Annotation & Brand Asset Kit Reusable (`M15`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan dua kemampuan identifikasi visual terpadu: **Brand Asset Kit Reusable** (`/brand-kits`) untuk mengunci logo PNG, warna utama/aksen (`#RRGGBB`), font subtitle, posisi watermark, dan CTA wajib lintas campaign, serta **Frame-by-Frame Visual Annotation** (`/clips/:clipId`) untuk menempelkan pin catatan revisi presisi pada detik dan koordinat `(X%, Y%)` frame video.
2. **Alur & Data Kunci**: Data disimpan di tabel Prisma `brand_asset_kits` (beserta file logo lokal di `storage/brand-kits/<kitId>/`) dan `clip_annotations` (cascade otomatis saat klip dihapus). Saat batch dirender, `render-queue.worker.ts` & `ass-subtitle.builder.ts` mengonversi hex `#RRGGBB` ke format ASS `&H00BBGGRR` serta menempelkan logo watermark; di Clip Inspector, pin catatan dapat dikompilasi 1 klik ke Tab Edit Prompt (`M8`).
3. **Dampak Nyata**: Identitas visual merek/klien selalu konsisten dari video pertama hingga ke-100 tanpa mengatur ulang logo maupun warna, sementara catatan revisi menjadi seakurat menunjuk layar langsung tanpa salah detik.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan Anda menyimpan satu kotak seragam merek (**Brand Asset Kit**) berisi logo resmi, warna teks khas, jenis huruf, dan ajakan CTA sehingga setiap kali bikin video baru tinggal pilih 1 klik saja. Selain itu, saat meninjau hasil video, Anda bisa menggeser frame satu per satu (`-1f`/`+1f`) lalu menempelkan **stiker pin catatan** tepat di titik gambar yang ingin diperbaiki, dan mengirim semua catatan itu langsung ke kotak Edit Prompt!

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Pustaka Brand Asset Kit & Pin Catatan Frame | route: /brand-kits & /clips/:clipId | layout: split-form-preview-plus-overlay
header: breadcrumb: Studio > Brand Asset Kit & Pin Frame | title: Pustaka Brand Asset Kit & Anotasi Frame-by-Frame | subtitle: Kunci logo, warna ASS (#RRGGBB -> &H00BBGGRR), font & CTA reusable + pin koordinat (X%, Y%) di atas frame video | badge: M15 AKTIF ($0)
buttons:
  - primary | Simpan Brand Kit | #btn-save-brand-kit | Menyimpan konfigurasi warna hex, font, posisi watermark, & CTA ke brand_asset_kits
  - secondary | Unggah Logo (PNG/JPG/WebP <= 5MB) | #btn-upload-kit-logo | Menyimpan logo lokal tervalidasi MIME ke storage/brand-kits/<kitId>/
  - secondary | Langkah Frame (-1f / +1f) | #btn-frame-step | Menggeser pemutar video per 1 frame (1/30 detik) untuk ketepatan revisi
  - secondary | Mode Pin Catatan Frame | #btn-toggle-pin-mode | Mengubah kursor di atas video menjadi crosshair agar klik mencatat koordinat (X%, Y%)
  - primary | Terapkan ke Edit Prompt | #btn-compile-pins | Menggabungkan seluruh pin aktif beserta timestamp & koordinat ke Tab Edit Prompt
panels:
  - col: left | title: Form Brand Kit + Pratinjau Live Overlay 9:16 | kind: form-preview | items: Nama Kit, Color Picker Utama & Aksen, Font Subtitle, Posisi & Opasitas Watermark, Template CTA, Preview 9:16 Live | desc: Rancang tampilan merek langsung terlihat sebelum disimpan
  - col: right | title: Daftar Brand Kit Tersimpan & Panel Pin Catatan Aktif | kind: list | items: Kartu Kit + Preview Logo + Hapus Bersih, Daftar Pin Bernomor (Detik, X%, Y%, Kategori, Resolve/Hapus) | desc: Pengelolaan aset merek & catatan revisi per klip
filters: Dropdown Brand Asset Kit di TargetGeneratorPanel | Kategori Pin Catatan (Visual / Teks / Audio / Timing)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Frame-by-Frame Annotation & Brand Asset Kit (M15)
actors:
  - id: creator | label: Kreator / Editor Studio | type: person | side: left | role: Pengelola Identitas Merek & Pemberi Catatan Revisi
  - id: m15Api | label: Express Brand Kit & Annotation API | type: system | side: right | role: Validasi Hex/Logo, Konverter ASS & Penyimpan Pin Frame
usecases:
  - id: UC-01 | label: Buat Brand Asset Kit & Unggah Logo PNG | summary: Kreator menyimpan palet hex, font, posisi watermark, CTA default, & file logo <= 5 MB
  - id: UC-02 | label: Pasang Brand Kit pada Generate Batch Campaign | summary: Worker menyuntikkan warna ASS (&H00BBGGRR), font, CTA, & logo watermark otomatis ke FFmpeg
  - id: UC-03 | label: Tempel Pin Catatan Revisi pada Koordinat Frame (X%, Y%) | summary: Kreator melangkah -1f/+1f, mengklik titik di atas frame video, & menyimpan catatan
  - id: UC-04 | label: Kompilasi 1-Klik Pin Aktif ke Tab Edit Prompt | summary: Sistem merangkai daftar pin aktif menjadi instruksi prompt presisi siap regenerate v(N+1)
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -> m15Api
  - UC-03 -> m15Api
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Brand Kit -> Render FFmpeg)**:
  - *Pre-Condition*: User mengisi warna hex valid (`^#[0-9A-Fa-f]{6}$`) dan logo `PNG`/`JPG`/`WebP` (`<= 5 MB`) di `/brand-kits`, lalu memilih kit di `TargetGeneratorPanel.vue`.
  - *Post-Condition*: `subtitles.ass` memuat warna ASS `&H00BBGGRR`, font & CTA kit, dan logo tampil sebagai watermark bila campaign belum memasang watermark khusus.
- **UC-03 & UC-04 (Pin Frame -> Kompilasi Prompt)**:
  - *Pre-Condition*: Klip terbuka di `/clips/:clipId` dan `Mode Pin Catatan Frame` dinyalakan.
  - *Post-Condition*: Pin tersimpan di `clip_annotations`, otomatis tersembunyi saat playhead menjauh (`> 0.7s`) di playback normal, dan dapat dikirim ke kotak `#regen-prompt` dalam 1 klik.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["/brand-kits: Logo PNG + Hex Utama/Aksen + Font + CTA"] --> B["Simpan ke brand_asset_kits & storage/brand-kits/<kitId>/"]
  B --> C["TargetGeneratorPanel: Pilih Brand Kit"]
  C --> D["render-queue.worker.ts -> hexToAssColor (&H00BBGGRR) + Watermark FFmpeg"]
  D --> E["/clips/:clipId: -1f/+1f + Klik Pin (X%,Y%) di FrameAnnotationOverlay"]
  E --> F["POST /api/clips/:clipId/annotations -> clip_annotations"]
  F --> G["1-Klik Terapkan ke Edit Prompt -> Regenerate v(N+1) & Tandai Resolve"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database & Shared** | `apps/api/prisma/schema.prisma` (`ClipAnnotation`, `BrandAssetKit`), `packages/shared/src/index.ts` | Model Prisma & skema Zod `HexColorSchema`, `CreateClipAnnotationInputSchema`, `CreateBrandKitInputSchema` |
| **Backend Services & Routes** | `apps/api/src/services/brand-kit.service.ts`, `apps/api/src/services/brand-layout-presets.ts`, `annotation.service.ts`, `apps/api/src/routes/m15.routes.ts`, `apps/api/src/services/media/ass-subtitle.builder.ts` | CRUD Brand Layout Kit (kolom aditif `layout_theme_json`) + upload logo, Katalog 10 Tema Visual 9:16 + Generator Niche (`$0` Lokal & AI BYOK null-safe + cek kontras WCAG AA), CRUD Pin Frame, konversi warna `hexToAssColor()` |
| **Frontend UI** | `apps/web/pages/brand-kits.vue`, `apps/web/utils/brand-layout-canvas.ts`, `apps/web/components/studio/FrameAnnotationOverlay.vue`, `apps/web/pages/clips/[clipId].vue`, `apps/web/components/studio/TargetGeneratorPanel.vue` | Brand Layout Kit Studio V2 (10 preset tema, Generator Niche, Preview Canvas 4 Scene + toggle Safe-Zone 25%/36%, Export PNG transparan `1080x1920`), overlay pin frame, & dropdown Brand Kit |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Multipart | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/brand-kits/presets` | Wajib Cookie | - | `200 OK` 10 koleksi tema visual + daftar 12 font Windows-native |
| `POST /api/brand-kits/generate-draft` | Wajib Cookie | `{ brandName, nichePrompt, safeZonePreset?, useAi? }` | `200 OK` draft Brand Layout Kit + rasio kontras WCAG AA (`0` tulis DB) |
| `GET / POST /api/brand-kits` | Wajib Cookie | `CreateBrandKitInput` (termasuk `layoutTheme?`) | `200 OK` / `201 Created` |
| `PATCH / DELETE /api/brand-kits/:id` | Wajib Cookie | `UpdateBrandKitInput` | `200 OK` (delete ikut menghapus `storage/brand-kits/<id>/`) |
| `POST / GET /api/brand-kits/:id/logo` | Wajib Cookie | `multipart/form-data` (`logo`, <= 5 MB) | `200 OK` / `400 INVALID_LOGO_FORMAT` |
| `GET / POST /api/clips/:clipId/annotations` | Wajib Cookie | `CreateClipAnnotationInput` (`timestampSec`, `xPct`, `yPct`, `noteText`) | `200 OK` / `201 Created` |
| `PATCH / DELETE /api/annotations/:id` | Wajib Cookie | `{ status: 'open' \| 'resolved' }` | `200 OK` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Validasi MIME & Batas 5 MB Logo**: Hanya mengizinkan `image/png`, `image/jpeg`, `image/webp` via `multer.memoryStorage()`; file non-gambar ditolak `400 INVALID_LOGO_FORMAT`.
2. **Konversi Warna ASS Aman (`hexToAssColor`)**: Regex ketat `^#[0-9A-Fa-f]{6}$` mencegah karakter ilegal merusak syntax `subtitles.ass`.
3. **Isolasi Klik Video vs Mode Pin**: `FrameAnnotationOverlay.vue` memakai `pointer-events-none` saat mode pin mati agar kontrol pemutar video tidak pernah terhalang, dan menyembunyikan pin yang berjarak `> 0.7s` saat playback normal.
4. **Prioritas Watermark & Cleanup Folder**: Watermark khusus campaign diprioritaskan di atas logo Brand Kit; menghapus kit otomatis membersihkan direktori fisik `storage/brand-kits/<id>/`.

---

## 6. Ketergantungan Lintas Modul

- **AI Auto-Editor (`ai-video-generator.md`)**: Mengonsumsi `brandKitId` dari `TargetGeneratorPanel.vue` saat worker menyusun `subtitles.ass` & watermark FFmpeg.
- **Iterative Prompt Re-Editor (`prompt-reeditor-versioning.md`)**: Menerima teks kompilasi pin aktif langsung ke kotak prompt `#regen-prompt`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek daftar Brand Asset Kit beserta warna hex & path logo lokal (read-only)
SELECT id, name, primary_color_hex, accent_color_hex, caption_font_family, logo_file_path, updated_at
FROM brand_asset_kits
ORDER BY updated_at DESC
LIMIT 20;

# Cek pin anotasi frame terbaru yang masih berstatus aktif (read-only)
SELECT id, clip_id, timestamp_sec, x_pct, y_pct, category, status, note_text, created_at
FROM clip_annotations
WHERE status = 'open'
ORDER BY created_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `brand_asset_kits` & `clip_annotations` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg lokal untuk overlay watermark logo & burn-in warna ASS |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/brand-kits` (`POST /api/brand-kits`, `/logo`) | Buat kit (`#E11D48`, `#F59E0B`, `Arial`), unggah logo PNG, lalu generate 1 klip memakai kit | `subtitles.ass` memuat `&H00481DE1`, `&H000B9EF5`, `Arial`, & CTA kit; `ffprobe` MP4 `1080x1920` |
| `FN-02` | `/clips/:clipId` (`POST /annotations`) | Klik `+1f`, aktifkan Pin Mode, klik `(45%, 65%)`, simpan catatan, lalu klik **Terapkan ke Edit Prompt** | Pin bernomor tampil, `clip_annotations` bertambah 1 baris, dan kotak `#regen-prompt` terisi teks pin lengkap |
| `FN-03` | Hapus Brand Kit (`DELETE /api/brand-kits/:id`) | Klik hapus kit berlogo | Record DB terhapus dan folder `storage/brand-kits/<id>/` bersih tanpa file yatim |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Unggah file `.pdf`/`.txt` pada slot logo Brand Kit | MIME filter `brandKitController` | Ditolak HTTP `400 INVALID_LOGO_FORMAT` sebelum menulis disk |
| `EXC-02` | Kirim kode warna hex tidak valid (`"merah"`) | Zod `HexColorSchema` | Ditolak HTTP `422` sebelum menyentuh DB/ASS |
| `EXC-03` | Akses `/api/brand-kits` atau `/api/annotations` tanpa sesi login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Brand Asset Kit (`/brand-kits`)** vs **Brankas Talent UGC (`/affiliate/ugc`)** | Clipper vs Affiliate | `/brand-kits` menyimpan identitas merek (logo, warna ASS, font, CTA) untuk Clipper; `/affiliate/ugc` menyimpan foto wajah, tubuh, klip talking-head, & suara user berizin untuk Affiliate. |
| **Catatan Pin Frame (`M15`)** vs **Kritik AI (`M7`)** | `/clips/:clipId` | Pin Frame adalah catatan manual presisi di koordinat `(X%, Y%)`; Kritik AI adalah evaluasi otomatis 6 dimensi; keduanya dapat dikirim 1 klik ke Tab Edit Prompt. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M15`**: `apps/api/src/__tests__/m15.annotation-brandkit.test.ts` memverifikasi konversi warna `hexToAssColor()`, upload/validasi logo PNG, injeksi Brand Kit ke render FFmpeg nyata, CRUD pin frame, & pembersihan folder logo saat hapus.
- **Suite Integrasi `M28A` (Brand Layout Kit Studio V2)**: `apps/api/src/__tests__/m28a.brand-layout-kit.test.ts` (3 blok uji: auth 401 & 10 tema Windows-font lulus kontras WCAG AA `>= 4.5:1`, generator draft niche `$0` lokal + deteksi Affiliate Safe-Zone 36% + null-safe AI schema, serta CRUD `layoutThemeJson` backward-compatible dengan kit M15).

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-28` | `v1.1.0-M15` | Rilis `ClipAnnotation` & `BrandAssetKit`, konversi warna ASS `hexToAssColor`, integrasi watermark/font/CTA di worker & renderer, overlay pin frame `-1f/+1f`, & halaman `/brand-kits`. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |
| `2026-12-07` | `v2.16.0-M28A` | Upgrade `/brand-kits` menjadi **Brand Layout Kit Studio V2 (Pilar `M28A`)**: kolom aditif `layout_theme_json`, katalog **10 Tema Visual 9:16** (4 warna HEX lolos WCAG AA + dual-font Windows-native), Generator Draft Niche (`$0` Lokal & AI BYOK null-safe), 2 preset Safe-Zone (Creator 25% vs Affiliate 36%), 3 level intensitas overlay, preview Canvas interaktif 4 Scene (*Intro*, *Main Full/Split*, *Highlight/Quote*, *Outro CTA*), & Export PNG transparan `1080x1920`. |
| `2026-12-07` | `v2.19.0-M28B` | Integrasi **Brand Layout Kit 10 Tema -> Render MP4 FFmpeg (Pilar `M28B`)**: snapshot `brandLayoutTheme` & `brandKitName` pada EDL `supportingOverlays`, dukungan dual-font (`hookFontFamily` + `subtitleFontFamily`), `HookBadge` intro, Safe-Zone otomatis `25%` vs `36%` (`MarginV >= 710`) di `ass-subtitle.builder.ts`, bingkai & garis aksen FFmpeg SIMD `$0` (`buildBrandThemeDrawboxFilters`) sesuai 3 level `overlayIntensity`, auto-sync `recommendedColorGrade` di `render-queue.worker.ts` & `TargetGeneratorPanel.vue`, serta badge tema di kartu hasil batch. |

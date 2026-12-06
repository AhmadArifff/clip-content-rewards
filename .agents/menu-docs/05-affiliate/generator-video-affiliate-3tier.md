---
id: "generator-video-affiliate-3tier"
title: "Studio Generator Video Affiliate 3-Tier ($0 CPU), Safe-Zone Keranjang Marketplace & Sprint 7 Hari Kalender"
project: "clip-content-rewards"
category: "05-affiliate"
route: "/affiliate/studio"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["affiliate", "video-generator", "tier1-ugc", "tier2-25d", "safe-zone", "sprint-7-days", "calendar-sync", "M26D"]
database_tables:
  - "affiliate_video_projects"
  - "affiliate_products"
  - "ugc_talent_profiles"
shared_dependencies:
  - "StudioShell.vue"
  - "render-queue.worker.ts"
  - "sfx-engine.service.ts"
  - "audio-qa-meter.service.ts"
  - "tts-narration.service.ts"
  - "device-profiler.service.ts"
  - "calendar.service.ts"
cross_menu_links:
  - "brankas-produk-dan-ugc"
  - "kalender-dan-excel"
  - "suite-company-profile-dan-switcher"
---

# Studio Generator Video Affiliate 3-Tier ($0 CPU), Safe-Zone Keranjang & Sprint 7 Hari (`M26D`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan Studio Produksi Video Afiliasi (`/affiliate/studio`) untuk merakit dan merender video vertikal 9:16 (`1080x1920`) khusus **TikTok Shop**, **Shopee Video**, dan **Tokopedia** berbasis 3-Tier Engine hemat CPU lokal (`Tier 1 $0 Real UGC Split-Screen/PiP`, `Tier 2 $0 Photo 2.5D`, dan `Tier 3 AI Talking-Avatar` berpenjaga hardware CUDA >= 8 GB VRAM) lengkap dengan **Auto-Generate Sprint 7 Hari** yang langsung tersinkron ke Google Calendar Drag & Drop (`/calendar?workspace=affiliate`).
2. **Alur & Data Kunci**: Data disimpan pada tabel Prisma aditif `affiliate_video_projects` dengan output video fisik terisolasi di `storage/affiliate/renders/<projectId>/` (`video.mp4`, `cover.jpg`, `subtitles.ass`). Setiap render wajib melewati **Pre-Flight Anti-Overclaim & Cross-Marketplace Guard (`400`)**, **Tier 3 Hardware Hard-Guard (`400`)**, antrean tunggal bersama `renderQueueWorker` (`concurrency = 1`), Smart SFX `$0` (`sfx-engine.service.ts`), TTS lokal/BYOK (`tts-narration.service.ts`), dan pengukuran pasca-render BS.1770 (`audio-qa-meter.service.ts`).
3. **Dampak Nyata**: Kreator dapat mengubah 1 produk dari Brankas Produk menjadi paket 7 video terkalibrasi keranjang kuning/oranye/hijau dalam satu klik tanpa biaya cloud maupun hang laptop 8 GB RAM, serta langsung menjadwalkan dan memindahkan unggahan mingguan lewat Drag & Drop di Kalender Affiliate yang terisolasi 100% dari workspace Clipper.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan ruang perakitan video jualan otomatis di komputer Anda: cukup pilih produk dari Brankas Produk dan profil host dari Brankas Talent UGC, lalu klik **Susun Sprint 7 Hari**. Sistem langsung membuatkan 7 konsep video berbeda untuk Senin sampai Minggu yang aman dari tombol keranjang kuning TikTok Shop, kartu oranye Shopee, maupun banner hijau Tokopedia. Saat Anda klik **Render**, komputer lokal Anda merakit klip reaksi asli + foto/video produk + teks aman + efek suara gratis satu per satu agar laptop tetap enteng, lalu jadwalnya langsung muncul di Kalender Google Drag & Drop siap tayang!

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Studio Video Affiliate 3-Tier & Kalender Sprint 7 Hari | route: /affiliate/studio & /calendar?workspace=affiliate | layout: two-column-builder-preview
header: breadcrumb: Affiliate Studio > Studio Video 3-Tier | title: Studio Generator Video Affiliate 3-Tier ($0 CPU) | subtitle: Rakit video TikTok Shop, Shopee Video & Tokopedia aman keranjang kuning/oranye, susun Sprint 7 Hari & sinkron ke Kalender | badge: M26D AKTIF ($0 CPU)
buttons:
  - primary | Susun Sprint 7 Hari (Otomatis Masuk Kalender) | #btn-sprint-7-days | Membuat 7 proyek video harian terjadwal berurutan (7 sudut hook berbeda)
  - secondary | Buat 1 Draft Video | #btn-create-single | Membuat 1 proyek draft video tunggal untuk uji cepat
  - secondary | Render Semua Draft | #btn-bulk-render | Memasukkan seluruh draft produk ke antrean render bersama (concurrency = 1)
  - primary | Render Video Ini ($0) | #btn-render-project | Menjalankan Pre-Flight Compliance Guard, Hardware Guard, & FFmpeg lokal
  - secondary | Unduh MP4 | #link-download-mp4 | Mengunduh video hasil render 1080x1920 siap upload ke HP/marketplace
  - secondary | Kalender Affiliate | #link-affiliate-calendar | Membuka /calendar?workspace=affiliate untuk Drag & Drop jadwal Sprint 7 Hari
panels:
  - col: left | title: Konfigurator 3-Tier & Daftar Proyek Sprint | kind: form-list | items: Pilih Produk, Pilih Talent UGC, Marketplace Target, Pilihan Tier 1/2/3, Layout Split/PiP/2.5D, Mode Audio/TTS/Mute 0%, Paket SFX $0, Daftar Proyek Sprint | desc: Pengaturan perakitan video & pemilih proyek aktif
  - col: right | title: Pratinjau Player 9:16 + Saklar Safe-Zone Keranjang | kind: video-card | items: Video Player HTTP 206, Overlay TikTok Shop (34%), Overlay Shopee Video (36%), Overlay Tokopedia (32%), Status Compliance & BS.1770 Audio QA | desc: Verifikasi visual sebelum diunduh agar teks tidak tertutup keranjang belanja
  - col: right | title: Editor Naskah Inline (Hook / USP / CTA) | kind: form | items: Input Hook 3 Detik, Textarea Poin USP, Input CTA Marketplace, Pilihan Tier & Layout, Simpan & Hapus | desc: Penyesuaian naskah cepat untuk memperbaiki frasa berisiko overclaim sebelum render ulang
filters: Produk Affiliate (select) | Talent UGC (select) | Marketplace Target (TikTok Shop / Shopee Video / Tokopedia)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Studio Generator Video Affiliate 3-Tier & Sprint Calendar (M26D)
actors:
  - id: creator | label: Kreator Affiliate | type: person | side: left | role: Pembuat Konten & Pengelola Sprint 7 Hari
  - id: studioApi | label: Express Affiliate Studio & FFmpeg Worker | type: system | side: right | role: Compliance Guard, Hardware Guard, Renderer 3-Tier & Calendar Sync
usecases:
  - id: UC-01 | label: Susun Sprint 7 Hari atau 1 Draft Video | summary: Kreator membangkitkan 7 proyek sudut hook harian atau 1 draft tunggal dari Brankas Produk + Talent UGC
  - id: UC-02 | label: Audit Naskah & Pratinjau Safe-Zone Keranjang | summary: Kreator memeriksa peringatan overclaim, mengedit Hook/USP/CTA, dan mengecek overlay zona aman TikTok Shop/Shopee/Tokopedia
  - id: UC-03 | label: Render Video 3-Tier ($0 CPU) & Bulk Queue | summary: Sistem merender Tier 1 Real UGC (Split/PiP) atau Tier 2 Photo 2.5D (540x960->1080x1920) via antrean tunggal + Audio QA BS.1770
  - id: UC-04 | label: Putar Streaming 206, Unduh MP4 & Tandai Final | summary: Kreator memutar hasil render lokal, mengecek loudness LUFS, menandai Final, atau mengunduh MP4 ke HP
  - id: UC-05 | label: Drag & Drop Jadwal di Kalender Affiliate | summary: Kreator memindahkan jadwal Sprint 7 Hari di /calendar?workspace=affiliate dengan deteksi bentrok <2 jam & pin evaluasi H+1/H+3/H+7
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -> studioApi
  - UC-03 -> studioApi
  - UC-05 -> studioApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-03 (Sprint 7 Hari -> Render Tier 1 / Tier 2)**:
  - *Pre-Condition*: User telah memiliki minimal 1 `AffiliateProduct` (dan opsional `UgcTalentProfile` untuk Tier 1) serta memilih marketplace target (`tiktok_shop`, `shopee_video`, atau `tokopedia`).
  - *Post-Condition*: 7 proyek terjadwal tersimpan di `affiliate_video_projects`; saat dirender, FFmpeg menghasilkan `video.mp4` (`1080x1920`, `-map_metadata -1`), `cover.jpg`, `subtitles.ass` (`MarginV` adaptif marketplace), dan skor BS.1770 `audioQa` tanpa membebani CPU (`concurrency = 1`).
- **UC-05 (Sinkronisasi Kalender Affiliate Terisolasi)**:
  - *Pre-Condition*: Proyek Affiliate memiliki `scheduledDate` (atau dibuat lewat Sprint 7 Hari).
  - *Post-Condition*: `/calendar?workspace=affiliate` hanya menampilkan proyek Affiliate (`itemType: 'affiliate'`), pemindahan kartu memanggil `PATCH /api/affiliate/projects/:id/schedule`, status `published` memicu Pin Evaluasi `H+1/H+3/H+7`, dan `/calendar?workspace=clipper` tetap 100% terisolasi.

### 2B. Diagram Alur Proses (Mermaid)

```mermaid
flowchart TD
  A["Studio Affiliate (/affiliate/studio)"] --> B["Pilih Produk + Talent UGC + Marketplace + Tier 1/2/3"]
  B --> C["Buat 1 Draft / Susun Sprint 7 Hari -> affiliate_video_projects"]
  C --> D["Klik Render / Bulk Render"]
  D --> E{"Tier 3 AI Avatar?"}
  E -- "Ya & Non-CUDA / VRAM < 8GB" --> F["Tolak HTTP 400 AFFILIATE_TIER3_HARDWARE_OR_COST_GATE"]
  E -- "Tier 1 atau Tier 2" --> G{"Audit Compliance High-Risk?"}
  G -- "Ya & Tanpa Override" --> H["Tolak HTTP 400 AFFILIATE_COMPLIANCE_BLOCKED"]
  G -- "Aman" --> I["Masuk renderQueueWorker Bersama (concurrency = 1)"]
  I --> J["FFmpeg 8.1.2: Split/PiP Tier 1 atau 2.5D 540x960->1080x1920 + ASS Safe-Zone + SFX $0 / TTS / Mute 0%"]
  J --> K["Ekstrak cover.jpg + Ukur BS.1770 Audio QA -> Status ready"]
  K --> L["Pratinjau 206 + Overlay Keranjang & Drag-Drop di /calendar?workspace=affiliate"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database & Storage** | `apps/api/prisma/schema.prisma`, `apps/api/src/config/storage.ts` | Model aditif `AffiliateVideoProject` (`affiliate_video_projects`) + subdirektori `storage/affiliate/renders` |
| **Shared Contracts** | `packages/shared/src/index.ts` | Zod schemas: `AffiliateRenderMarketplaceSchema`, `AffiliateUgcTierSchema`, `AffiliateLayoutModeSchema`, `AffiliateVoiceModeSchema`, `Create/Update/Sprint/Render` |
| **FFmpeg Renderer** | `apps/api/src/services/media/affiliate-video-renderer.service.ts` | `buildAffiliateSafeZoneAss()` (`MarginV` 690/710/660 + anti-emoji tofu), `renderAffiliateVideoToMp4()` Tier 1 Split/PiP & Tier 2 2.5D RAM-safe, TTS cleanup, Smart SFX `$0`, Mute `0%`, `cover.jpg`, BS.1770 QA |
| **Studio & Queue Service** | `apps/api/src/services/affiliate-studio.service.ts`, `apps/api/src/workers/render-queue.worker.ts` | CRUD proyek, `generateSprint7Days()`, Pre-Flight Compliance & Tier 3 Hardware Guards, bulk queue `enqueueCustomRenderTask()` (`concurrency = 1`), cleanup folder fisik |
| **Calendar Integration** | `apps/api/src/services/calendar.service.ts`, `apps/api/src/controllers/calendar.controller.ts` | Filter `workspace=affiliate` membaca `affiliate_video_projects` lengkap dengan deteksi bentrok `< 2 jam`, `H+1/H+3/H+7`, & isolasi penuh dari Clipper |
| **Controller & Routes** | `apps/api/src/controllers/affiliate.controller.ts`, `apps/api/src/routes/affiliate.routes.ts` | Endpoint auth-guarded `/api/affiliate/projects/*`, `/render-sprint`, HTTP `206 Range` video, `?download=1`, & `cover.jpg` |
| **Frontend UI** | `apps/web/pages/affiliate/studio.vue`, `apps/web/components/affiliate/AffiliateSafeZoneOverlay.vue`, `apps/web/pages/calendar.vue`, `apps/web/components/layout/StudioShell.vue` | Studio Generator 3-Tier, Overlay Safe-Zone Keranjang 4 mode, sinkronisasi Drag & Drop `/calendar?workspace=affiliate`, & sidebar/panduan `/guide` |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/affiliate/projects` | Wajib Cookie | `?productId=...&status=...` | `200 OK` daftar proyek + `complianceAudit` + `audioQa` + URL preview/unduh |
| `POST /api/affiliate/projects` | Wajib Cookie | `CreateAffiliateVideoProjectInput` | `201 Created` proyek draft baru + audit compliance `$0` |
| `POST /api/affiliate/projects/sprint-7-days` | Wajib Cookie | `GenerateAffiliateSprintInput` | `201 Created` `{ createdCount: 7, startDate, projects[] }` terjadwal otomatis |
| `PATCH /api/affiliate/projects/:id` | Wajib Cookie | `UpdateAffiliateVideoProjectInput` | `200 OK` pembaruan naskah/tier/layout/final + re-audit compliance |
| `PATCH /api/affiliate/projects/:id/schedule` | Wajib Cookie | `UpdateClipScheduleInput` | `200 OK` sinkronisasi Drag & Drop tanggal/jam/status tayang dari `/calendar` |
| `POST /api/affiliate/projects/:id/render` | Wajib Cookie | `{ allowComplianceOverride?: boolean }` | `202 Accepted` / `400 AFFILIATE_COMPLIANCE_BLOCKED` / `400 AFFILIATE_TIER3_HARDWARE_OR_COST_GATE` / `409 RENDER_IN_PROGRESS` |
| `POST /api/affiliate/products/:productId/render-sprint` | Wajib Cookie | `{ allowComplianceOverride?: boolean }` | `202 Accepted` `{ queuedCount, skippedCount }` |
| `GET /api/affiliate/projects/:id/video` | Wajib Cookie | Header `Range` / `?download=1` | `200 OK` / `206 Partial Content` (`video/mp4`) atau attachment download |
| `GET /api/affiliate/projects/:id/cover` | Wajib Cookie | - | `200 OK` (`image/jpeg`) frame sampul asli `1.0s` |
| `DELETE /api/affiliate/projects/:id` | Wajib Cookie | - | `200 OK` + hapus folder fisik `storage/affiliate/renders/<id>` |
| `GET /api/calendar?workspace=affiliate` | Wajib Cookie | `?campaignId&platform&publishStatus&onlyApproved` | `200 OK` item `itemType: 'affiliate'` + `evaluationCheckpoints` + `campaigns[]` produk |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Tier 3 Hardware & Cost Hard-Guard (`AFFILIATE_TIER3_HARDWARE_OR_COST_GATE`)**: Mencegah pengguna laptop non-CUDA / VRAM `< 8 GB` membeku atau terkena biaya cloud diam-diam; secara eksplisit mengarahkan ke Tier 1 (`$0` CPU Real UGC) atau Tier 2 (`$0` Photo 2.5D).
2. **Pre-Flight Compliance Guard (`AFFILIATE_COMPLIANCE_BLOCKED`)**: Menahan render sebelum FFmpeg berjalan apabila naskah mengandung klaim BPOM/medis/absolut atau penyebutan marketplace kompetitor (`high_risk`).
3. **Anti-OOM & CPU Protection**: Antrean render tunggal bersama (`renderQueueWorker` `concurrency = 1`), zoompan Tier 2 diproses pada `540x960` lalu di-upscale bilinear ke `1080x1920`, serta pembersihan otomatis folder sementara TTS (`music-studio/aff_<id>`) pada blok `finally`.
4. **Anti-Tofu & Safe-Zone Marketplace Adaptif**: `sanitizeAssBurnInText()` membersihkan emoji bermasalah di libass Windows, sedangkan `MarginV` otomatis menjaga seluruh teks di atas Keranjang Kuning TikTok Shop (`690`), Kartu Oranye Shopee (`710`), atau Banner Hijau Tokopedia (`660`).
5. **Isolasi Workspace 100%**: Proyek Affiliate dan jadwal kalendernya tidak pernah bocor ke query `/api/calendar?workspace=clipper` maupun mengubah data Campaign Clipper yang sudah ada.

---

## 6. Ketergantungan Lintas Modul

- **Brankas Produk & Talent UGC (`brankas-produk-dan-ugc.md`)**: Pemasok data produk, harga promo, foto/video produk, dan klip/foto Talent UGC berizin.
- **Kalender Timeline Drag & Drop (`kalender-dan-excel.md`)**: Konsumen jadwal Sprint 7 Hari pada mode `?workspace=affiliate`, mendukung Drag & Drop antar hari/pita jam, Undo 5 detik, `.ics`, serta Pin Evaluasi `H+1/H+3/H+7`.
- **Smart SFX, TTS & Audio QA (`ai-video-generator.md`, `semantic-music-studio.md`)**: Berbagi mesin procedural SFX `$0`, Windows Offline/Audio8/OpenAI TTS, dan meter loudness BS.1770.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek status render dan jadwal proyek video affiliate terbaru (read-only)
SELECT id, title, target_marketplace, ugc_tier, layout_mode, status, is_approved, scheduled_date, publish_status, updated_at
FROM affiliate_video_projects
ORDER BY updated_at DESC
LIMIT 20;

# Hitung sebaran status render & publikasi proyek affiliate (read-only)
SELECT status, publish_status, COUNT(*) AS total
FROM affiliate_video_projects
GROUP BY status, publish_status;
```

---

## 8. Konfigurasi Environment (Key-Only)

Modul `M26D` berjalan 100% lokal `$0` memakai variabel standar proyek:

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan tabel `affiliate_video_projects` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg `8.1.2+` lokal untuk rendering Tier 1, Tier 2, SFX, & cover |
| `FFPROBE_PATH` | Ya | Binary FFprobe lokal untuk pengukuran durasi & integritas hasil render |
| `BYOK_ENCRYPTION_KEY` | Opsional | Hanya diperlukan bila user secara sadar memilih mode narasi `openai_tts` |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/affiliate/studio` (`POST /api/affiliate/projects/:id/render`) | Render proyek Tier 1 Real UGC (`split_screen`, `minimal_pro` SFX `$0`, `6s`) | Status menjadi `ready`, `ffprobe` membaca `1080x1920`, `audioQa.integratedLufs` terisi, `cover.jpg` 200 OK, streaming HTTP `206` & `?download=1` aktif |
| `FN-02` | `/affiliate/studio` (`POST /api/affiliate/projects/:id/render`) | Render proyek Tier 2 Photo 2.5D (`product_showcase_25d`, `mute_for_platform_sound`, `shopee_video`) | Status `ready`, `audioQa.verdict = mute_verified`, ASS memakai `MarginV = 710` aman Kartu Oranye Shopee |
| `FN-03` | Sprint 7 Hari + `/calendar?workspace=affiliate` | Klik **Susun Sprint 7 Hari**, lalu pindahkan 1 proyek ke tanggal lain & tandai `published` | 7 proyek muncul di `/calendar?workspace=affiliate`, pemindahan tersimpan via `PATCH /api/affiliate/projects/:id/schedule`, pin `H+1/H+3/H+7` otomatis terbentuk |
| `FN-04` | Hapus Proyek (`DELETE /api/affiliate/projects/:id`) | Klik **Hapus** pada proyek selesai render | Record DB dan folder fisik `storage/affiliate/renders/<id>` terhapus bersih |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Render naskah overclaim (*"putih permanen 3 hari"*) + sebut *"Shopee"* pada target `tiktok_shop` | Pre-Flight Compliance Guard `affiliateStudioService` | Render ditahan HTTP `400 AFFILIATE_COMPLIANCE_BLOCKED` sebelum memakan CPU |
| `EXC-02` | Pilih `tier3_cloud_avatar` pada laptop non-CUDA / VRAM `< 8 GB` | Hardware & Cost Hard-Guard (`probeDeviceHardwareProfile`) | Ditolak HTTP `400 AFFILIATE_TIER3_HARDWARE_OR_COST_GATE` dengan rekomendasi Tier 1/2 |
| `EXC-03` | Panggil `GET /api/calendar?workspace=clipper` saat sudah ada Sprint 7 Hari Affiliate | Isolasi Query Workspace `calendarService` | Zero kebocoran item `itemType: 'affiliate'` di kalender Clipper |
| `EXC-04` | Akses `/api/affiliate/projects` tanpa cookie sesi | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Studio Video Affiliate (`/affiliate/studio`)** vs **Auto-Editor Clipper (`/campaigns/:id/studio`)** | `/affiliate/studio` vs `/campaigns/:id/studio` | Clipper memotong footage mentah berdasarkan brief klien & skor viral payout; Studio Affiliate merakit video jualan produk + UGC (Split/PiP/2.5D) aman keranjang belanja marketplace & Sprint 7 Hari. |
| **Overlay Safe-Zone Keranjang (`AffiliateSafeZoneOverlay.vue`)** vs **Overlay Safe-Zone Clipper (`SafeZoneOverlay.vue`)** | `/affiliate/studio` vs `/clips/:clipId` | Overlay Clipper memetakan tombol umum TikTok/YT Shorts; Overlay Affiliate menambahkan zona kuning Keranjang TikTok Shop (`34%`), Kartu Oranye Shopee (`36%`), dan Banner Hijau Tokopedia (`32%`). |
| **Kalender Affiliate (`/calendar?workspace=affiliate`)** vs **Kalender Clipper (`/calendar`)** | 1 halaman terisolasi workspace | Berbagi mesin UI Google Calendar Drag & Drop yang sama, namun sumber data, filter marketplace/platform, dan endpoint PATCH jadwalnya terpisah 100%. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M26D`**: `apps/api/src/__tests__/m26d.affiliate-video-renderer-and-sprint.test.ts` (5 blok uji otomatis lengkap: auth & ASS Safe-Zone 3 marketplace anti-tofu, Pre-Flight Compliance Guard 400 & Tier 3 Hardware Guard 400, real FFmpeg Tier 1 Split-Screen + SFX `$0` & Tier 2 Photo 2.5D Mute `0%` 1080x1920 + HTTP 206 + cleanup, Sprint 7 Hari + Calendar Drag & Drop + H+1/3/7 + isolasi Clipper, serta Registry `v2.13.0-M26D` & zero em-dash).

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-12-06` | `v2.13.0-M26D` | Rilis awal Pilar `M26D`: Model Prisma `AffiliateVideoProject`, renderer FFmpeg 3-Tier (`affiliate-video-renderer.service.ts`) + Safe-Zone ASS Keranjang Marketplace, TTS & Smart SFX `$0`, BS.1770 Audio QA, Tier 3 Hardware & Compliance Hard-Guards, Auto-Generate Sprint 7 Hari + Bulk Render (`concurrency = 1`), halaman `/affiliate/studio` + `AffiliateSafeZoneOverlay.vue`, serta sinkronisasi penuh Google Calendar Drag & Drop `/calendar?workspace=affiliate`. |

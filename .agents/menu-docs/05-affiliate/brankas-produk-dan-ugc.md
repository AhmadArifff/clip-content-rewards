---
id: "brankas-produk-dan-ugc"
title: "Brankas Produk Affiliate (TikTok Shop/Shopee/Tokopedia), Parser Anti-Overclaim & Brankas Talent UGC"
project: "clip-content-rewards"
category: "05-affiliate"
route: "/affiliate"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-11"
last_verified_against_code: "2026-12-11"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["affiliate", "tiktok-shop", "shopee-video", "tokopedia", "anti-overclaim", "ugc", "product-vault", "voice-clone", "voxcpm2", "audio8", "M26C", "M30A"]
database_tables:
  - "affiliate_products"
  - "ugc_talent_profiles"
shared_dependencies:
  - "StudioShell.vue"
  - "llm-json.adapter.ts"
  - "storage.ts"
  - "system-capability-registry.ts"
cross_menu_links:
  - "suite-company-profile-dan-switcher"
  - "kalender-dan-excel"
  - "byok-api-keys"
---

# Brankas Produk Affiliate, Parser Anti-Overclaim & Brankas Talent UGC (`M26C`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan ruang manajemen bahan produksi konten afiliasi TikTok Shop, Shopee Video, dan Tokopedia secara terpisah dari Clipper Content Rewards, mencakup Brankas Produk (`/affiliate`), Parser Informasi Produk + Anti-Overclaim Guard, serta Brankas Talent UGC (`/affiliate/ugc`) untuk menyimpan foto wajah, foto tubuh, klip reaksi/talking-head, dan sampel suara pemilik secara 100% lokal.
2. **Alur & Data Kunci**: Data disimpan pada 2 tabel Prisma aditif (`affiliate_products` & `ugc_talent_profiles`) beserta aset lokal terisolasi di `storage/affiliate/products/` & `storage/affiliate/ugc/`. Setiap deskripsi produk dianalisis secara deterministik `$0` terlebih dahulu (USP, pain points, kalkulasi diskon & komisi per order, 7 sudut hook harian, plus deteksi klaim BPOM/medis/absolut & sebutan kompetitor), dengan tombol opt-in opsional **Perdalam AI BYOK** serta **Hard-Guard `consentConfirmed = true`** pada seluruh aset wajah/tubuh UGC.
3. **Dampak Nyata**: Melindungi akun kreator dari pelanggaran overclaim & shadowban lintas-marketplace sejak tahap penyiapan bahan, menghemat token AI (`$0` default), serta memverifikasi kesiapan aset Tier 1 (`$0` CPU Real UGC) dan Tier 2 (`$0` 2.5D Photo UGC) sebelum masuk tahap render video `M26D`.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan dua lemari rapi di studio konten jualan Anda: Lemari pertama (**Brankas Produk**) menampung foto, video produk, harga promo, komisi, dan deskripsi lengkap. Begitu disimpan, pemeriksa otomatis langsung mencari kata berisiko melanggar aturan TikTok Shop/Shopee (seperti klaim medis atau salah menyebut nama toko pesaing) sekaligus menyusun 7 ide sudut video untuk seminggu penuh tanpa biaya AI. Lemari kedua (**Brankas Talent UGC**) menyimpan foto wajah, foto tubuh, dan klip video reaksi Anda sendiri secara 100% lokal di komputer Anda (dilindungi centang konfirmasi izin kepemilikan) agar siap dipakai ulang untuk berbagai produk.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Brankas Produk Affiliate & Brankas Talent UGC | route: /affiliate & /affiliate/ugc | layout: split-master-detail
header: breadcrumb: Affiliate Studio > Brankas Produk / Talent UGC | title: Brankas Produk Affiliate & Anti-Overclaim Guard | subtitle: Simpan produk TikTok Shop, Shopee & Tokopedia, lampiran visual, & profil wajah/tubuh/klip UGC 100% lokal | badge: M26C AKTIF ($0)
buttons:
  - primary | Tambah Produk Affiliate | [data-tour="affiliate-add-product"] | Membuka formulir penyimpanan produk & analisis otomatis $0
  - secondary | Brankas Talent UGC | #link-affiliate-ugc | Membuka halaman /affiliate/ugc untuk mengelola foto wajah, tubuh, klip & suara
  - secondary | Analisis Lokal ($0) | #btn-parse-local | Menjalankan ulang ekstraksi USP, 7 angle, & Anti-Overclaim tanpa token AI
  - primary | Perdalam AI BYOK | #btn-parse-ai | Opsi eksplisit memperkaya USP & 7 sudut hook menggunakan kunci AI BYOK aktif
  - primary | Buat Profil Talent UGC | [data-tour="ugc-create-btn"] | Membuka formulir profil persona UGC dengan wajib centang consentConfirmed
panels:
  - col: left | title: Daftar Produk / Profil Talent | kind: list | items: Badge Marketplace, Badge Risiko Klaim, Harga & Estimasi Komisi, Jumlah Lampiran | desc: Pemilih cepat produk atau profil UGC aktif
  - col: right | title: Kalkulator Komisi, Audit Anti-Overclaim, 7 Sudut Harian & Galeri Lampiran | kind: card | items: Est. Komisi/Order, Simulasi 10/50 Order, Daftar Frasa Berisiko + Saran Aman, Upload Foto/Video FFprobe | desc: Ruang kerja terpadu produk terpilih
  - col: right | title: Indikator Kesiapan 3-Tier UGC & Galeri Aset Wajah/Tubuh/Klip | kind: grid | items: Tier 1 Real UGC, Tier 2 Photo 2.5D, Tier 3 Avatar Opsional, Slot Foto Wajah, Foto Tubuh, Suara, Klip Talking-Head | desc: Verifikasi langsung kesiapan aset UGC untuk M26D
filters: Cari Nama/Brand (text) | Marketplace (TikTok Shop / Shopee Video / Tokopedia / Multi) | Kategori (7 kategori)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Brankas Produk Affiliate & Talent UGC (M26C)
actors:
  - id: creator | label: Kreator Affiliate | type: person | side: left | role: Pengelola Produk & Pemilik Aset UGC
  - id: api | label: Express Affiliate Vault API | type: system | side: right | role: Parser $0/AI, Anti-Overclaim, FFprobe & Storage Lokal
usecases:
  - id: UC-01 | label: Simpan Produk & Hitung Komisi Otomatis | summary: Kreator menyimpan informasi produk, harga normal/promo, persentase komisi, dan deskripsi
  - id: UC-02 | label: Audit Anti-Overclaim & Lintas-Marketplace ($0 / Opt-In AI) | summary: Sistem menandai klaim BPOM/medis/absolut & sebutan kompetitor beserta saran kalimat aman serta 7 ide sudut konten
  - id: UC-03 | label: Unggah Lampiran Foto & Video Produk (FFprobe) | summary: Kreator mengunggah foto produk, kemasan, bukti ulasan, dan video demo yang divalidasi FFprobe
  - id: UC-04 | label: Buat Profil Talent UGC dengan Consent Guard | summary: Kreator membuat persona UGC dengan preset pose/pencahayaan & centang izin kepemilikan wajib
  - id: UC-05 | label: Unggah Foto Wajah, Tubuh, Klip Reaksi & Sampel Suara | summary: Kreator melengkapi aset UGC lokal untuk mengaktifkan kesiapan Tier 1 ($0 CPU) & Tier 2 (2.5D)
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -> api
  - UC-03 -> api
  - UC-05 -> api
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Simpan Produk + Audit Anti-Overclaim)**:
  - *Pre-Condition*: User terautentikasi berada di `/affiliate` dan mengisi nama produk, marketplace target, serta deskripsi minimal 10 karakter.
  - *Post-Condition*: Produk tersimpan di `affiliate_products`, komisi & diskon terhitung transparan, audit Anti-Overclaim + 7 ide hook tersimpan otomatis (`$0`), dan dapat diperdalam lewat tombol opt-in AI BYOK.
- **UC-04 & UC-05 (Buat Talent UGC + Upload Aset)**:
  - *Pre-Condition*: User berada di `/affiliate/ugc` dan mencentang konfirmasi kepemilikan/izin resmi (`consentConfirmed = true`).
  - *Post-Condition*: Profil tersimpan di `ugc_talent_profiles`, berkas foto/klip/suara tersimpan aman di `storage/affiliate/ugc/<id>/`, video lolos FFprobe, dan status `tierReadiness` otomatis menyala.

### 2B. Diagram Alur Proses (Mermaid)

```mermaid
flowchart TD
  A["Form Produk (/affiliate)"] --> B["Validasi Zod (promoPrice <= price)"]
  B --> C["Parser Deterministik $0 + Anti-Overclaim & Cross-Marketplace Audit"]
  C --> D["Simpan ke affiliate_products + Upload Lampiran (FFprobe Video)"]
  D --> E{"User Klik Perdalam AI BYOK?"}
  E -- "Ya" --> F["llm-json.adapter.ts + Re-Audit Anti-Overclaim Wajib"]
  E -- "Tidak" --> G["Siap Masuk Generator 3-Tier M26D"]
  F --> G
  H["Form Talent UGC (/affiliate/ugc)"] --> I{"consentConfirmed == true?"}
  I -- "Tidak" --> J["Tolak HTTP 400 UGC_CONSENT_REQUIRED"]
  I -- "Ya" --> K["Simpan ugc_talent_profiles + Upload Wajah/Tubuh/Klip ke storage/affiliate/ugc/"]
  K --> L["Hitung Kesiapan Tier 1 ($0 Real UGC) & Tier 2 (2.5D)"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database & Storage** | `apps/api/prisma/schema.prisma`, `apps/api/src/config/storage.ts` | Model aditif `AffiliateProduct` & `UgcTalentProfile`, subdirektori `storage/affiliate/products` & `storage/affiliate/ugc` |
| **Shared Contracts** | `packages/shared/src/index.ts` | Skema Zod Produk, Lampiran, Overclaim Audit, 7-Day Hook Angles, & Talent UGC (`posewear` framing/lighting presets) |
| **Parser & Guard Service** | `apps/api/src/services/affiliate-product-parser.service.ts`, `apps/api/src/services/affiliate-autofill-sanitizer.service.ts` | `auditAffiliateOverclaims()`, `computeProductFinancials()`, `parseAffiliateProductDeterministic()`, `parseAffiliateProductBrief()`, serta **Smart Paste Pre-Sanitizer & DOM-Anchor Auto-Fill** (penyelamat JSON-LD/OG + anchor DOM Tokopedia/Shopee/TikTok/`<h1>`, depth-balanced stripper widget keranjang/ongkir/QR/ulasan, blacklist URL kategori, dedupe foto HD, null-safe `AiAutofillExtractionSchema`, filter harga jebakan & rentang varian, konversi komisi Rp -> `%`) |
| **Vault Service** | `apps/api/src/services/affiliate-vault.service.ts`, `apps/api/src/services/affiliate-voice-clone.service.ts` | CRUD Produk + Lampiran (FFprobe, batas 20 aset, cleanup folder), CRUD Talent UGC + Consent Guard + Studio Kloning Suara Pribadi (`M30A`: Auto-Transkrip sampel via Groq/Gemini STT, inspeksi kualitas FFprobe, & pratinjau kloning suara) |
| **Voice Clone Engine** | `apps/api/src/services/ai/tts-narration.service.ts`, `apps/api/src/services/ai/provider-ping.adapter.ts` | `M30A` VoxCPM2 48kHz (`vLLM-Omni` HTTP `/v1/audio/speech` + fallback lokal `voxcpm2-cli` GGUF, aturan mutual-exclusion Ultimate/Controllable/Design) & Audio8 Realistic Air 0.6B (`<=150` char chunking) + normalisasi `-14 LUFS` 48kHz WAV |
| **Controller & Routes** | `apps/api/src/controllers/affiliate.controller.ts`, `apps/api/src/routes/affiliate.routes.ts`, `apps/api/src/app.ts` | Auth-guarded `/api/affiliate/*`, upload disk-backed `multer` (hemat RAM 8 GB), streaming preview HTTP `206 Range` |
| **Frontend UI** | `apps/web/pages/affiliate/index.vue`, `apps/web/pages/affiliate/ugc.vue`, `apps/web/components/layout/StudioShell.vue` | Brankas Produk Affiliate, Brankas Talent UGC, dan navigasi sidebar Affiliate terpisah |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Multipart | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/affiliate/products` | Wajib Cookie | `?marketplace&category&status&search` | `200 OK` daftar produk + `parsedBrief` + `assets[]` |
| `POST /api/affiliate/products` | Wajib Cookie | `CreateAffiliateProductInput` | `201 Created` (otomatis parse `$0`) / `422` bila `promoPriceIdr > priceIdr` |
| `POST /api/affiliate/products/autofill-extract` | Wajib Cookie | `{ rawInput (<= 500KB), useAi?, preferredMarketplace? }` | `200 OK` form auto-fill + `sanitizationStats` + `missingFields[]` + `insights[]` + `referenceImageUrls[]` (0 tulis DB) |
| `PATCH /api/affiliate/products/:id` | Wajib Cookie | `UpdateAffiliateProductInput` | `200 OK` (auto re-parse `$0`) |
| `POST /api/affiliate/products/:id/parse` | Wajib Cookie | `{ useAi: boolean }` | `200 OK` `{ product, note }` |
| `POST /api/affiliate/products/:id/assets` | Wajib Cookie | `multipart/form-data` (`file`, `role`) | `201 Created` / `400 INVALID_MEDIA_FILE` |
| `GET /api/affiliate/products/:id/assets/:assetId/file` | Wajib Cookie | Header opsional `Range` | `200 OK` / `206 Partial Content` |
| `DELETE /api/affiliate/products/:id` | Wajib Cookie | - | `200 OK` + hapus folder fisik |
| `GET / POST /api/affiliate/ugc-talents` | Wajib Cookie | `CreateUgcTalentInput` (`consentConfirmed: true`) | `201 Created` / `400 UGC_CONSENT_REQUIRED` |
| `POST /api/affiliate/ugc-talents/:id/assets` | Wajib Cookie | `multipart/form-data` (`file`, `slot`, `label?`) | `201 Created` (`face_image`, `body_image`, `reference_clip`, `voice_sample`) |
| `GET / DELETE /api/affiliate/ugc-talents/:id/assets/:slot(/file)` | Wajib Cookie | `?clipId=...` (untuk `reference_clip`) | `200` / `206` stream atau hapus aset |
| `GET /api/affiliate/ugc-talents/voice-clone-status` | Wajib Cookie | - | `200 OK` status server VoxCPM2 / Audio8 / GGUF Lokal / STT Auto-Transkrip |
| `POST /api/affiliate/ugc-talents/:id/transcribe-voice-sample` | Wajib Cookie | - | `200 OK` `{ voiceSampleTranscript, sttProvider, voiceSampleQuality }` |
| `POST /api/affiliate/ugc-talents/:id/preview-voice-clone` | Wajib Cookie | `PreviewVoiceCloneInput` (`engine`, `text`, `speed?`, `stylePrompt?`) | `200 OK` `{ previewUrl, durationSec, modeLabel, voiceSampleQuality }` / `400 VOICE_SAMPLE_REQUIRED` |
| `GET /api/affiliate/ugc-talents/:id/voice-preview` | Wajib Cookie | Header opsional `Range` | `200 OK` / `206 Partial Content` WAV 48kHz `-14 LUFS` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Consent Hard-Guard (`UGC_CONSENT_REQUIRED`)**: Pembuatan profil UGC, pembaruan consent menjadi `false`, dan upload aset wajah/tubuh/klip ditolak HTTP `400` bila `consentConfirmed !== true`.
2. **Privasi Lokal & Anti-Path Traversal**: Seluruh file ditulis dengan nama UUID lewat `resolveSafeStoragePath()`, tidak pernah keluar folder `storage/`, dilayani dengan `Cache-Control: no-store` setelah cek kepemilikan `userId`, dan folder fisiknya langsung dihapus saat entitas dihapus.
3. **Upload Hemat RAM 8 GB**: Menggunakan `multer.diskStorage` ke `storage/temp/` dengan batas `120 MB` dan pembersihan temp di blok `finally`.
4. **Anti-Overclaim Berlapis**: Bahkan saat user memilih opt-in **Perdalam AI BYOK**, hasil keluaran LLM wajib diaudit ulang oleh `auditAffiliateOverclaims()` agar tidak pernah meloloskan klaim medis atau sebutan kompetitor.

---

## 6. Ketergantungan Lintas Modul

- **Workspace Switcher (`suite-company-profile-dan-switcher.md`)**: Sidebar Affiliate otomatis menampilkan `/affiliate` (`Brankas Produk`) dan `/affiliate/ugc` (`Brankas Talent UGC`).
- **Brankas API BYOK (`byok-api-keys.md`)**: Dipakai secara opsional bila user mengklik tombol *Perdalam AI BYOK* (`getActiveKeyForRole(userId, 'brain')`).
- **Generator Video Affiliate 3-Tier (`M26D`)**: Akan membaca `affiliate_products` + `ugc_talent_profiles` untuk merender video Tier 1/2/3 dan mengisi Sprint 7 Hari ke `/calendar`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek daftar produk affiliate beserta ringkasan harga & marketplace (read-only)
SELECT id, title, marketplace, category, price_idr, promo_price_idr, commission_pct, status, updated_at
FROM affiliate_products
ORDER BY updated_at DESC
LIMIT 20;

# Cek profil Talent UGC & status konfirmasi izin kepemilikan (read-only)
SELECT id, name, persona_style, pose_framing_preset, voice_provider, consent_confirmed, updated_at
FROM ugc_talent_profiles
ORDER BY updated_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

Modul `M26C` menggunakan variabel standar studio lokal tanpa tambahan kredensial eksternal wajib:

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `affiliate_products` & `ugc_talent_profiles` |
| `FFPROBE_PATH` | Ya | Binary FFprobe lokal untuk memvalidasi video produk & klip reaksi UGC |
| `BYOK_ENCRYPTION_KEY` | Ya | Dekripsi kunci AI BYOK hanya saat user mengklik tombol opt-in *Perdalam AI BYOK* |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/affiliate` (`POST /api/affiliate/products`) | Simpan produk TikTok Shop `Rp89.000` promo `Rp69.000` komisi `12%` dengan deskripsi berklaim *"putih permanen"* & *"Shopee"* | Diskon `22%`, komisi `Rp8.280/order`, `riskLevel = high_risk`, 7 ide hook harian terbentuk `$0` |
| `FN-02` | Lampiran Produk (`POST .../assets`) | Unggah foto `.png` dan video `.mp4` valid lalu preview | Foto tampil, video terbaca FFprobe (`width`, `height`, `durationSec`) & lolos HTTP `206 Range` |
| `FN-03` | `/affiliate/ugc` (`POST /api/affiliate/ugc-talents`) | Buat profil dengan `consentConfirmed: true`, unggah foto wajah & 1 klip `.mp4` | `tier2Photo25dReady = true` dan `tier1RealUgcReady = true` |
| `FN-04` | Hapus Produk / Profil UGC | Klik **Hapus Produk** atau **Hapus Profil** | Record DB terhapus dan folder fisik `storage/affiliate/.../<id>` hilang bersih tanpa orphan |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Kirim `promoPriceIdr > priceIdr` | Validasi Zod `CreateAffiliateProductInputSchema` | Ditolak HTTP `422` dengan pesan bahasa Indonesia ramah |
| `EXC-02` | Unggah file rusak ber-ekstensi `.mp4` pada produk/UGC | FFprobe Validator `probeLocalMedia()` | File temp dihapus, ditolak HTTP `400 INVALID_MEDIA_FILE` |
| `EXC-03` | Buat profil Talent UGC dengan `consentConfirmed: false` | Consent Hard-Guard `affiliateVaultService` | Ditolak HTTP `400 UGC_CONSENT_REQUIRED` |
| `EXC-04` | Akses `/api/affiliate/*` tanpa cookie sesi | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Brankas Produk Affiliate (`/affiliate`)** vs **Campaign Clipper (`/campaigns`)** | `/affiliate` vs `/campaigns` | `/campaigns` mengelola brief PDF/DOCX klien Content Rewards & video mentah; `/affiliate` mengelola produk e-commerce (harga, komisi, foto/video produk, Anti-Overclaim BPOM/marketplace). |
| **Brankas Talent UGC (`/affiliate/ugc`)** vs **Brand Asset Kit (`/brand-kits`)** | `/affiliate/ugc` vs `/brand-kits` | `/brand-kits` menyimpan logo, warna, & font visual brand untuk Clipper; `/affiliate/ugc` menyimpan identitas persona wajah, tubuh, klip talking-head, & suara user berizin eksplisit untuk video afiliasi. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M26C`**: `apps/api/src/__tests__/m26c.affiliate-product-and-ugc-vault.test.ts` (3 blok uji lengkap dengan FFmpeg/FFprobe nyata, HTTP 206, Consent Guard 400, Overclaim Guard, & verifikasi pembersihan direktori fisik).
- **Suite Integrasi `M26F` (Smart Paste Auto-Fill & DOM-Anchor Precision)**: `apps/api/src/__tests__/m26f.affiliate-smart-autofill.test.ts` (6 blok uji: auth 401 & validasi 422, sanitasi HTML DevTools > 85% hemat token + JSON-LD rescue + 0 tulis DB, block-copy TikTok Shop filter harga jebakan/footer + konversi Komisi Rp -> `%`, deteksi rentang multi-varian & pre-check overclaim, regresi DOM Tokopedia nyata `#main-pdp-container` judul/toko/harga/deskripsi bersih/foto HD unik, serta validasi `AiAutofillExtractionSchema` null-tolerant & blacklist URL kategori).

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-12-06` | `v2.12.0-M26C` | Rilis awal Pilar `M26C`: Model Prisma aditif `AffiliateProduct` & `UgcTalentProfile`, Parser Produk `$0` + Opt-In AI, Anti-Overclaim & Anti-Cross-Marketplace Guard, Brankas Lampiran Produk (FFprobe + HTTP `206`), Brankas Talent UGC + Consent Hard-Guard, dan halaman `/affiliate` serta `/affiliate/ugc` pada 3 tema. |
| `2026-12-06` | `v2.14.1-M26F` | Tambah fitur **Smart Paste & Pre-Sanitizer Auto-Fill** di form *Simpan Produk Affiliate Baru* (`/affiliate`, endpoint `POST /api/affiliate/products/autofill-extract`): penyelamat JSON-LD/OG, pembuang kode HTML/SVG/CSS/base64/footer lokal (hemat hingga 98% token AI), 2 mode (`$0 Lokal` vs `AI BYOK`), filter harga jebakan & rentang varian, konversi Komisi Rp -> `%`, panel Insight kolom kurang + highlight kuning sebelum simpan, & referensi URL foto DevTools. |
| `2026-12-06` | `v2.14.2-M26F.2` | Peningkatan presisi Smart Paste hasil uji Tokopedia nyata: Semantic DOM Anchor Extractor lintas Tokopedia/Shopee/TikTok/`<h1>` sebelum strip tag, depth-balanced stripper widget keranjang/ongkir/QR/laporkan/ulasan, perbaikan null-tolerant `AiAutofillExtractionSchema` + `maxOutputTokens: 1400`, blacklist URL kategori `/p/` & `/etalase/`, deduplikasi foto HD (buang duplikat `:200` & thumbnail ulasan `:100`), ringkasan social proof terjual/rating, tombol preset cepat Komisi (`5%`-`15%`), & pemisahan insight wajib vs opsional. |

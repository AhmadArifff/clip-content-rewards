---
id: "campaign-dan-brief"
title: "Manajemen Campaign & Parser Brief (.doc/.docx/.pdf) + Editable Rulebook"
project: "clip-content-rewards"
category: "02-campaign"
route: "/campaigns"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["campaign", "brief-parser", "pdf", "docx", "byok-ai", "payout-guard", "sound-only"]
database_tables:
  - "campaigns"
  - "campaign_briefs"
shared_dependencies:
  - "brief-parser.service.ts"
  - "llm-json.adapter.ts"
  - "brief-capability-guard.service.ts"
  - "BriefCapabilityGuardCard.vue"
cross_menu_links:
  - "raw-media-ingestion"
  - "radar-kapabilitas-fitur"
  - "semantic-music-studio"
  - "maintenance-dan-retensi"
---

# Manajemen Campaign & Parser Brief (`.doc/.docx/.pdf`)

> **Informasi Modul**: Route: `/campaigns` & `/campaigns/:id/studio` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Mengelola daftar sesi campaign Content Rewards (TikTok, Instagram Reels, YouTube Shorts, YouTube 16:9) serta mengekstrak dokumen brief pemilik campaign (`.pdf`, `.docx`, `.doc`, `.txt`, atau tempel teks langsung) menjadi **Brief Rulebook** terstruktur yang bisa disunting dan dikonfirmasi.
2. **Alur & Mesin Utama**: Dokumen dibaca lewat `unpdf` (`.pdf`), `mammoth` (`.docx`), dan ekstraktor teks fallback (`.doc`), lalu diterjemahkan ke kontrak `BriefRulebookSchema` melalui BYOK AI (`llm-json.adapter.ts`) dengan fallback ekstraktor heuristik lokal (`$0`), sekaligus otomatis mendeteksi aturan khusus (*Sound-Only -> Music Studio*, *Larangan Visual AI*, *Kunci Audio Live 100%*, *Teks Lowercase*, & *Payout Qualification ER*).
3. **Dampak Nyata**: Kreator dapat mengunci seluruh syarat wajib (*Do's*), larangan keras (*Don'ts*), hashtag, mention, serta batas durasi sebelum men-generate variasi video agar setiap klip mematuhi brief dan lolos pencairan reward.

> [!NOTE] **Penjelasan Bahasa Awam**
> Anggap halaman **Campaign** seperti **rak map proyek klien**. Satu map untuk satu campaign brand atau artis agar aturan dan videonya tidak pernah tertukar. Begitu Anda mengunggah file PDF/Word aturan brief di dalam map tersebut, sistem otomatis membaca isinya seperti asisten teliti: menandai durasi minimal, hashtag wajib, apakah audio konser dilarang diubah, atau apakah gambar AI dilarang, sehingga Anda tinggal mengecek dan menekan **Konfirmasi**.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Daftar Campaign Content Rewards & Parser Brief | route: /campaigns | layout: single
header: breadcrumb: Campaign > Daftar Campaign | title: Konsol Campaign Content Rewards | subtitle: Pusat eksekusi brief PDF/DOCX dan bahan video mentah ke variasi siap tayang | badge: Multi-Platform (TikTok/Reels/YT)
alerts:
  - warning | Pengingat Pemeliharaan Disk (bila ada klip menganggur >= 30 hari / kuota disk) | Tampil proaktif di atas daftar campaign dengan tombol Kelola di Maintenance
buttons:
  - primary | Buat Campaign Baru | [data-tour="campaigns-create-btn"] | Membuka/menutup formulir pembuatan sesi campaign baru
  - primary | Buka Studio | .btn-open-studio | Masuk ke ruang kerja /campaigns/:id/studio (Brief, Media, Target Matrix)
  - secondary | Hapus Campaign | .btn-delete-campaign | Menghapus campaign beserta seluruh relasi DB dan folder storage/uploads/<id>
  - primary | Ekstrak Aturan Brief Otomatis | #btn-parse-brief | Mem-parse berkas .pdf/.docx/.doc/.txt atau teks tempelan ke BriefRulebook di Studio
  - primary | Simpan & Konfirmasi Aturan Brief | #btn-confirm-rulebook | Mengunci Rulebook yang sudah disunting dan mengubah status campaign menjadi ready
panels:
  - col: full | title: Daftar Kartu Campaign Aktif | kind: grid | items: Judul Campaign, Badge Brief Terkonfirmasi/Draft Setup, Pemilik Brand & Catatan Reward, Chip Platform (TikTok/Reels/Shorts/YT), Jumlah Media | desc: Grid 2 kolom (Editing Room/Tactile) atau daftar editorial bergaris (Daylight Editorial)
  - col: full | title: Badge Aturan Khusus Brief (di /campaigns/:id/studio) | kind: kv | items: Mode Sound-Only -> Music Studio, Payout Guard forbidden_no_ai, Kunci Audio Live 100%, Teks Layar Wajib, Syarat Minimum Views & Tier ER | desc: Pengaman otomatis yang langsung aktif ke seluruh mesin generator
form: Nama Campaign (text, wajib) | Pemilik Brand (text) | Platform Target (multi-toggle: tiktok/instagram_reels/youtube_shorts/youtube_long, wajib) | Catatan Reward/CPM (text) | File Brief (.pdf/.docx/.doc/.txt) atau Teks Tempelan (textarea)
toasts:
  - success | "Aturan brief berhasil diekstrak dan dikonfirmasi." | Muncul setelah HTTP 200 & status campaign berubah ready
  - error | "Isi brief kosong atau PDF berupa hasil scan gambar." | HTTP 400 | TS-01
  - error | "Format berkas brief tidak didukung (hanya PDF, DOCX, DOC, TXT)." | HTTP 400 | TS-02
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Manajemen Campaign & Parser Brief (.doc/.docx/.pdf)
actors:
  - id: creator | label: Kreator / Clipper | type: person | side: left | role: Pembuat Campaign & Kurator Rulebook
  - id: byok | label: BYOK LLM / Heuristic Parser | type: system | side: right | role: Ekstraktor Aturan Brief JSON
  - id: sqlite | label: SQLite & Local Storage | type: system | side: right | role: Tabel campaigns, campaign_briefs & uploads/
usecases:
  - id: UC-01 | label: Buat, Lihat & Hapus Campaign | summary: Mengelola sesi campaign lintas platform (TikTok, Instagram Reels, YT Shorts, YT Long) beserta pembersihan file
  - id: UC-02 | label: Ekstrak File Brief (.pdf/.docx/.doc) atau Teks | summary: Membaca dokumen brief dan menghasilkan BriefRulebook tervalidasi Zod beserta deteksi guard khusus
  - id: UC-03 | label: Sunting & Konfirmasi Editable Rulebook | summary: Memverifikasi durasi, hashtag, larangan, dan mengonfirmasi kesiapan campaign ke status ready
  - id: UC-04 | label: Pengalihan 1-Klik Brief Sound-Only ke Music Studio | summary: Mendeteksi brief tanpa footage (visual bebas) dan menawarkan tombol langsung ke /music-studio
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - UC-01 -> sqlite : CRUD campaigns & cleanup storage/uploads/<id>
  - UC-02 -> byok : Ekstrak BriefRulebook JSON (fallback lokal gratis)
  - UC-02 -> sqlite : Upsert campaign_briefs & simpan berkas asli
  - UC-02 -.extend.-> UC-04
  - UC-03 -> sqlite : Set confirmed_by_user=1 & campaigns.status='ready'
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Login dan membuka `/campaigns`. | 1. Klik **Buat Campaign Baru**, isi judul, pemilik brand, pilih 1-4 target platform, klik **Simpan & Buka Studio**.<br>2. Sistem menyimpan campaign (`draft`) dan langsung membuka `/campaigns/:id/studio`. | Saat klik hapus campaign, seluruh data relasi SQLite dan berkas fisik di `storage/uploads/<campaignId>` ikut terhapus bersih. | Sesi campaign aktif siap menerima brief & media. |
| **UC-02** | Kreator | Berada di `/campaigns/:id/studio` (Kolom Kiri). | 1. Unggah `.pdf/.docx/.doc/.txt` (maks `20 MB`) atau tempel teks brief -> klik **Ekstrak Aturan Brief Otomatis**.<br>2. Parser mengekstrak `BriefRulebook` (BYOK AI atau heuristik lokal gratis) dan otomatis menjalankan Brief Capability Guard. | Jika PDF hasil scan gambar (`< 30` karakter teks), muncul peringatan ramah agar menempel teks manual ke kotak yang tersedia. | Form Editable Rulebook terisi otomatis beserta badge aturan khusus (Live Audio, Payout Guard, Sound-Only). |
| **UC-03** | Kreator | Rulebook hasil ekstraksi sudah tampil di layar. | 1. Kreator meninjau & menyunting tujuan, durasi min/maks, Do's/Don'ts, hashtag, dan mention.<br>2. Klik **Simpan & Konfirmasi Aturan Brief**. | Tidak ada (validasi Zod memeriksa angka durasi & panjang teks). | `confirmed_by_user = true` dan status campaign berubah `ready`. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Upload .pdf/.docx/.doc atau Paste Teks"] --> B["Ekstrak Teks (unpdf / mammoth / fallback)"]
  B --> C{"PDF Scan Kosong (< 30 karakter)?"}
  C -- "Ya" --> D["Tampilkan Peringatan + Form Sunting Manual"]
  C -- "Tidak" --> E["Parse Rulebook (BYOK AI / Local Heuristic)"]
  E --> F["Deteksi Guard Khusus (Sound-Only / Live Audio / No-AI / Payout ER)"]
  F --> G["Auto-Run Brief Capability Guard (M23A)"]
  G --> H["User Sunting & Konfirmasi -> Status Ready"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Pages**: `apps/web/pages/campaigns/index.vue`, `apps/web/pages/campaigns/[id]/studio.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`CreateCampaignInputSchema`, `PlatformTargetSchema`, `BriefRulebookSchema`, `UpdateBriefRulebookInputSchema`)
- **Backend Routes & Controller**: `apps/api/src/routes/campaign.routes.ts`, `apps/api/src/controllers/campaign.controller.ts`
- **Backend Services**: `apps/api/src/services/campaign.service.ts`, `apps/api/src/services/brief-parser.service.ts`, `apps/api/src/services/ai/llm-json.adapter.ts`, `apps/api/src/services/ai/brief-capability-guard.service.ts`
- **Repository**: `apps/api/src/repositories/campaign.repository.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `campaigns` | `title`, `brand_owner`, `platform_targets_json`, `reward_notes`, `status` | `INSERT` / `UPDATE` / `DELETE` | **Core Flow** | CRUD campaign & transisi `draft -> ready` |
| `campaign_briefs` | `source_type`, `original_filename`, `stored_file_path`, `raw_text`, `parsed_rulebook_json`, `capability_audit_json`, `confirmed_by_user` | `UPSERT` / `UPDATE` | **Core Flow** | Simpan berkas asli, rulebook terstruktur (termasuk guard M23B/M24A), & hasil audit kapabilitas |
| `storage/uploads/<campaignId>/briefs/` | `<uuid>.(pdf|docx|doc|txt)` | `WRITE` / `DELETE` | **Core Flow** | Isolasi berkas brief per campaign + cleanup otomatis saat campaign dihapus |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `DATABASE_URL` | `.env` (root) | Lokasi file SQLite penyimpan `campaigns` dan `campaign_briefs`. | Tidak |
| `APP_ENCRYPTION_KEY` | `.env` (root) | Diperlukan untuk mendekripsi kunci BYOK `brain` bila parsing brief memakai LLM (opsional, ada fallback heuristik lokal). | **Ya (Key-Only)** |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Whitelist Ekstensi & Batas Ukuran**: Hanya mengizinkan `.pdf`, `.docx`, `.doc`, `.txt` maksimal `20 MB` dengan penamaan UUID terisolasi di dalam `storage/`.
2. **Validasi Zod Mutlak**: Seluruh hasil ekstraksi AI maupun suntingan manual user wajib lolos `BriefRulebookSchema` (termasuk `audioPolicy`, `visualSourceMode`, `aiVisualPolicy`, `onScreenTextRule`, dan `payoutQualification`).
3. **Graceful Fallback (`$0` Tanpa API Key)**: Jika user belum memasang API Key `brain` atau API AI sedang limit `429`, sistem otomatis mengalihkan ke `buildHeuristicRulebook()` lokal agar workflow tidak pernah buntu.
4. **Cascade Disk Hygiene**: Menghapus 1 campaign otomatis membersihkan relasi tabel anak dan seluruh direktori `storage/uploads/<campaignId>` agar tidak meninggalkan file yatim.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/campaigns` | `POST` | `{ "title": "Promo Konser Q4", "brandOwner": "Label X", "platformTargets": ["tiktok", "instagram_reels"] }` | `201 Created` objek campaign (`status: "draft"`) |
| `/api/campaigns/:id/brief/upload` | `POST` | `multipart/form-data` (`briefFile` atau `pastedText`) | `200 OK` `{ "brief": { "rulebook": { ... }, "capabilityAudit": { ... } }, "parseSource": "byok_llm" \| "local_heuristic" }` |
| `/api/campaigns/:id/brief` | `PATCH` | `{ "rulebook": { ... }, "confirmedByUser": true }` | `200 OK` memperbarui rulebook & status campaign ke `ready` |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/campaigns/*` dilindungi `requireAuth` dengan pengecekan kepemilikan `campaign.userId === req.user.id`.
- Nama file asli tidak pernah dipakai langsung sebagai path penyimpanan disk (selalu diganti UUID + sanitasi path di dalam `storage/uploads/`).

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| File `.pdf` berupa hasil scan gambar | Ekstraksi teks kosong membuat rulebook gagal | Banner peringatan ramah muncul + form tempel/sunting manual langsung siap dipakai | Deteksi `rawText.length < 30` -> `EMPTY_BRIEF_CONTENT` / saran paste manual. |
| Campaign dihapus saat sudah memiliki file brief & video | Meninggalkan file yatim berukuran besar di disk lokal | Seluruh berkas fisik campaign ikut terhapus rapi | `campaignService.deleteCampaign()` menghapus relasi cascade + `fs.rmSync(storage/uploads/<campaignId>)`. |
| BYOK LLM mengembalikan markdown ` ```json ... ``` ` | `JSON.parse` gagal membaca hasil AI | Ekstraktor membersihkan pembungkus markdown otomatis | `extractJsonObject()` pada `llm-json.adapter.ts` mengekstrak objek JSON bersih sebelum validasi Zod. |
| Brief hanya menyebut durasi minimum tunggal ("8 seconds minimum") | Parser lama salah mengisi durasi maks/min | Parser menangkap batas minimum tunggal secara akurat | Ekstraktor dwibahasa EN/ID (`M23B`) mengenali pola `"8 seconds minimum"`, `"at least 8 seconds"`, `"minimal 8 detik"`. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Manajemen Campaign & Parser Brief | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Ekstraksi file PDF gagal dengan pesan EMPTY_BRIEF_CONTENT atau isi terlalu pendek | kode: EMPTY_BRIEF_CONTENT | dampak: sedang
  cek: log: stdout terminal API :4000 | file: apps/api/src/services/brief-parser.service.ts
  sql: SELECT campaign_id, source_type, original_filename, LENGTH(raw_text) AS text_len, confirmed_by_user FROM campaign_briefs WHERE campaign_id = ?
  penyebab: File PDF berupa gambar hasil scan tanpa lapisan teks yang bisa dibaca oleh library unpdf
  solusi: Buka PDF brief secara manual, salin isi teks aturannya ke kolom Tempel Teks Brief Langsung di Studio Campaign, lalu klik Ekstrak ulang
  terkait: UC-02, FN-02
- id: TS-02 | gejala: Upload brief ditolak dengan pesan UNSUPPORTED_BRIEF_FORMAT | kode: UNSUPPORTED_BRIEF_FORMAT | dampak: rendah
  cek: log: response HTTP 400 di Network tab | file: apps/api/src/routes/campaign.routes.ts
  sql: SELECT id, title, status, created_at FROM campaigns WHERE user_id = ? ORDER BY created_at DESC LIMIT 10
  penyebab: Ekstensi file bukan .pdf, .docx, .doc, atau .txt (misalnya gambar .png/.jpg atau arsip .zip)
  solusi: Konversi dokumen ke PDF/DOCX/TXT atau salin teks brief secara langsung ke kolom tempel teks
  terkait: UC-02, FN-02
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Buat campaign multi-platform & ekstrak teks brief | Platform `tiktok` + `instagram_reels`, teks `#BrandE2E`, `@brande2e`, `20-45 detik` | Form Rulebook terisi otomatis `#BrandE2E`, min `20`, max `45` | Baris `campaigns` & `campaign_briefs` tersimpan |
| `TC-02` | Konfirmasi aturan brief | Edit tone -> klik *Konfirmasi Aturan Brief* | Badge `Terkonfirmasi` muncul | `confirmed_by_user = 1`, `campaigns.status = 'ready'` |
| `TC-03` | Deteksi guard Sound-Only / Live Audio / No-AI | Teks brief musik live atau brief sound-only `no AI visuals` | Badge aturan khusus & tombol cepat Music Studio tampil otomatis | `parsed_rulebook_json` memuat `audioPolicy`/`visualSourceMode`/`aiVisualPolicy` |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah saya harus punya API Key dulu hanya untuk mengunggah brief?**
   Tidak wajib untuk mencoba; ekstraktor heuristik lokal (`$0`) tetap membaca hashtag, mention, durasi, larangan AI, kunci audio live, dan poin wajib/larangan yang bisa langsung Anda sunting. Memasang kunci Gemini/OpenAI gratis akan membuat ekstraksi jauh lebih mendalam.
2. **Kenapa setelah upload brief tertentu muncul tombol "Buka di Music Studio"?**
   Karena parser mendeteksi brief bertipe *Sound-Only* (hanya memberi lagu/sound tanpa video mentah resmi). Tombol tersebut langsung membawa ID campaign Anda ke `/music-studio` agar aturan Payout Guard tetap ikut terbawa.
3. **Apakah menghapus campaign aman bagi ruang penyimpanan lokal?**
   Ya. Menghapus campaign otomatis menghapus seluruh file brief dan video mentah milik campaign tersebut di `storage/uploads/<campaignId>` agar SSD tidak menumpuk file yatim.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-26 | `c6ca4ec` | AhmadArifff | **M5** | Implementasi CRUD Campaign, parser `.pdf/.docx/.doc`/teks, BYOK LLM JSON adapter, heuristic fallback, & Editable Brief Rulebook UI (3 tema). |
| 2026-11-28 | `HEAD` | AhmadArifff | **M18** | Penambahan banner alert proaktif pemeliharaan disk & retensi klip `>= 30 hari` di bagian atas `/campaigns`. |
| 2026-11-29 | `HEAD` | AhmadArifff | **M23A/B** | Integrasi Brief Capability Guard otomatis saat upload brief, dukungan `instagram_reels`, durasi minimum tunggal (`8s`), kunci audio live musik (`strict_keep_original`), bank teks layar (`lowercase`), & tabel syarat payout ER. |
| 2026-11-30 | `d78de62` | AhmadArifff | **M24A** | Deteksi otomatis `visualSourceMode` (`sound_only_free_visual`) & `aiVisualPolicy` (`forbidden_no_ai`) beserta tombol pengalihan 1-klik ke `/music-studio?campaignId=...`. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Form Buat Campaign Baru**<br>`apps/web/pages/campaigns/index.vue` | `apiRequest('/api/campaigns')` | `POST /api/campaigns` | `campaignController.create` -> `campaignService.createCampaign` -> `campaignRepository.create` | `campaigns` (`INSERT`) |
| **2** | **Upload / Paste Brief & Tombol Ekstrak**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `fetch('/api/campaigns/:id/brief/upload')` | `POST /api/campaigns/:id/brief/upload` | `campaignController.uploadBrief` -> `campaignService.uploadOrParseBrief` -> `brief-parser.service` + `brief-capability-guard.service` | `campaign_briefs` (`UPSERT`), `system_feature_insights` (`UPSERT`), `storage/uploads/` |
| **3** | **Form Editable Rulebook & Konfirmasi**<br>`apps/web/pages/campaigns/[id]/studio.vue` | `apiRequest('/api/campaigns/:id/brief')` | `PATCH /api/campaigns/:id/brief` | `campaignController.updateBrief` -> `campaignService.updateBriefRulebook` | `campaign_briefs` (`UPDATE`), `campaigns` (`UPDATE`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Ekstrak & Konfirmasi Brief Campaign
- **Kondisi Awal di Layar:** Halaman `/campaigns/:id/studio` menampilkan kotak upload brief dan status `Draft Setup`.
- **Langkah Uji:** Tempel teks brief berisi `#BrandE2E`, `@brande2e`, `20-45 detik` -> klik **`Ekstrak Aturan Brief Otomatis`** -> periksa field `#rb-tags` -> klik **`Simpan & Konfirmasi Aturan Brief`**.
- **Hasil UI yang Diharapkan:** Field hashtag terisi `#BrandE2E`, badge berubah `Terkonfirmasi`.
- **Hasil DB yang Diharapkan:** `campaign_briefs.confirmed_by_user = 1` dan `campaigns.status = 'ready'`.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/campaigns`) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Penyuntingan Teks** | Menyunting aturan global campaign (`BriefRulebook`). | Menyunting typo subtitle pada 1 klip spesifik (`M8` Inline Subtitle Editor di `/clips/:clipId`). | Modul ini mengatur syarat payout campaign, bukan teks subtitle per detik. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Siklus hidup Campaign, ekstraksi & konfirmasi aturan Brief, serta pemicuan audit kapabilitas otomatis.
  - **TIDAK MENANGANI:** Pemotongan video FFmpeg, penilaian skor viral per klip, atau render kanvas musik.

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..03`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `campaignService.createCampaign` & `deleteCampaign` (`apps/api/src/services/campaign.service.ts`) | `SHARED` | CRUD campaign terisolasi `userId` dengan pembersihan fisik `storage/uploads/<campaignId>` saat delete. |
| **FN-02** | `parseBriefDocument` (`apps/api/src/services/brief-parser.service.ts`) | `SHARED` | Membaca `.pdf/.docx/.doc/.txt` + ekstraksi BYOK LLM / fallback heuristik lokal ke `BriefRulebookSchema`. |
| **FN-03** | `campaignService.updateBriefRulebook` (`apps/api/src/services/campaign.service.ts`) | `OPEN` | Memvalidasi suntingan rulebook user, mengunci `confirmed_by_user`, dan memindahkan status campaign ke `ready`. |

### 11B. State Machine Status Campaign (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> draft: Buat Campaign Baru
    draft --> draft: Ekstrak Brief (Menunggu Konfirmasi User)
    draft --> ready: User Klik Konfirmasi Aturan Brief
    ready --> ready: Sunting Ulang Rulebook / Tambah Batch Generate
    draft --> [*]: Hapus Campaign (+ Cleanup Disk)
    ready --> [*]: Hapus Campaign (+ Cleanup Disk)
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-005** | 2026-11-30 | `parseBriefDocument` (`FN-02`, `SHARED`) | Perluasan `BriefRulebookSchema` secara backward-compatible dengan nilai default aman untuk mendukung `audioPolicy`, `visualSourceMode`, `aiVisualPolicy`, `onScreenTextRule`, dan `payoutQualification` (M23B & M24A). | Disetujui pada Review Task M23B & M24A |

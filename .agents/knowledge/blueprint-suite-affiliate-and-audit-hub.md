# Technical & Product Blueprint (`M26-PLAN`): Dual-Workspace Creator Suite (Company Profile Hub + Affiliate Video Studio + Unified Virtual Team Audit & 7-Day Evaluation)

> **Status Dokumen**: `DRAFT FOR REVIEW (NOL KODE APLIKASI DIUBAH)`
> **Target Arsitektur**: 1 Monorepo (`clip-content-rewards`: `packages/shared`, `apps/api`, `apps/web`), 1 Server Lokal, 1 Database SQLite WAL, **2 Workspace Terisolasi (Clipper Content Rewards vs Affiliate Commerce)** dengan **Halaman Company Profile & Suite Launcher (`/`)** + **Jembatan 1-Klik Switch Sistem**.
> **Tanggal**: 2026-12-06 | **Pemilik**: AhmadArifff

---

## 1. Visi Arsitektur: 1 Monorepo, 2 Sistem Terpisah, 1 Jembatan Pindah Tampilan

Untuk menjaga pengalaman pengguna tetap fokus (tidak pusing dengan belasan menu tercampur), aplikasi berevolusi menjadi **Suite Dual-Workspace** dengan 3 lapis navigasi bersih:

1. **Pintu Depan Publik (`/`) - Company Profile & Suite Launcher**:
   - Menjelaskan ekosistem studio lokal gratis (`$0` render) secara utuh untuk pemilik, tim, maupun calon pengguna/klien.
   - Menampilkan **2 Kartu Sistem Utama** lengkap dengan status nyata (`LIVE` vs `IN DEVELOPMENT`), keunggulan, alur kerja, dan daftar fitur aktif vs roadmap pengembangan:
     - **Sistem A: Clip Content Rewards Studio** (Status: `LIVE v2.9`) - khusus brief campaign CPM/views TikTok, Instagram Reels, YouTube Shorts/Long, & Sound-Only Music Studio.
     - **Sistem B: Affiliate Commerce Video Studio** (Status: `IN DEVELOPMENT -> M26`) - khusus produk & komisi TikTok Shop, Shopee Video, & Tokopedia dengan UGC muka/tubuh/suara user, 7-Day Upload Sprint, & Evaluasi Tim Virtual.
   - Memuat **Peta Roadmap Transparan** (Fitur Selesai & Aktif vs Sedang Dibangun) yang membaca metadata publik read-only dari `GET /api/system/public-overview` (zero data pribadi/secret).
   - Klik salah satu sistem -> mengarah ke **Login Kontekstual** (`/login?workspace=clipper` atau `/login?workspace=affiliate`). Jika pengguna sudah login (Remember Me 30 Hari), tombol otomatis berubah menjadi **"Lanjut Buka Workspace ->"**.
2. **Autentikasi Terpadu (Single Sign-On Lokal) + 1 Brankas BYOK Bersama**:
   - Pengguna cukup memakai **1 akun lokal** dan **1 Brankas BYOK (`AES-256-GCM`) + System Doctor** untuk kedua sistem (tidak perlu input kunci Gemini/Groq/TTS dua kali).
   - Halaman `/login?workspace=...` menampilkan identitas visual, badge, dan ringkasan sistem yang dipilih lalu otomatis mendarat ke beranda workspace tujuan (`/campaigns` untuk Clipper; `/affiliate` untuk Affiliate).
3. **Jembatan 1-Klik Switch Sistem (`Workspace Switcher` di `StudioShell.vue`)**:
   - Di pojok atas sidebar/header (di ketiga tema: `editing-room`, `daylight-editorial`, `creator-tactile`), tersedia pill pemindah sistem: **`[ Clipper Rewards | Affiliate Commerce ]`** + tautan cepat ke Beranda Suite (`/`).
   - Saat berpindah workspace, **daftar menu sidebar langsung berganti penuh** sesuai sistem aktif agar tampilan selalu ringkas (6-8 menu fokus) dan ada warna/badge identitas agar pengguna tidak pernah salah ruang kerja.

---

## 2. Pemetaan Menu Terpisah per Workspace (Zero Clutter)

| Kelompok Menu | Workspace 1: **Clip Content Rewards** (`workspace = 'clipper'`) | Workspace 2: **Affiliate Commerce Studio** (`workspace = 'affiliate'`) |
| :--- | :--- | :--- |
| **Inti Produksi** | 1. Campaign & Brief (`/campaigns`)<br>2. Studio Musik (`/music-studio`)<br>3. Kloning Ritme (`/pacing`)<br>4. Brand Kit (`/brand-kits`) | 1. Gudang Produk & Deskripsi (`/affiliate`)<br>2. Brankas UGC Muka/Tubuh/Suara (`/affiliate/ugc`)<br>3. Generator Video Affiliate 3-Tier (`/affiliate/studio`)<br>4. Timeline Sprint 7 Hari (`/affiliate/sprint`) |
| **Audit & Publikasi (Unified Engine, Terfilter per Workspace)** | 5. **Audit & Evaluasi Tim Virtual** (`/audit?mode=clipper`)<br>6. Kalender & Excel (`/calendar?mode=clipper`) | 5. **Audit & Evaluasi Tim Virtual** (`/audit?mode=affiliate`)<br>6. Kalender & Excel (`/calendar?mode=affiliate`) |
| **Shared Core Utilities** | 7. Radar Fitur (`/capabilities`), Maintenance (`/maintenance`)<br>8. Brankas API & Preset (`/settings/*`), Panduan (`/guide`) | 7. Maintenance (`/maintenance`)<br>8. Brankas API & Preset (`/settings/*`), Panduan (`/guide`) |

---

## 3. Nilai Jual & Jalur Uang (*Commercial Core Value & Money Path*)

| Indikator | Workspace Clipper Content Rewards | Workspace Affiliate Commerce Studio |
| :--- | :--- | :--- |
| **Arketipe Mesin Uang** | Content / Clip CPM Campaign Payout | E-Commerce Affiliate Commission (TikTok Shop, Shopee Video, Tokopedia) |
| **Jalur Uang (*Money Path*)** | Brief Rulebook + Video Mentah/Lagu + Audit Tim Virtual -> Views & ER Lolos Syarat -> **Payout Campaign Cair** | Info Produk + UGC User + Safe-Zone Keranjang + Sprint 7 Hari + Audit Tim Virtual -> CTR Keranjang & Order -> **Komisi Affiliate Cair** |
| **Rumus KPI Utama** | `Payout Eligible = Views >= MinViews && ER >= TierER && BriefCompliance == PASS` | `Est. Komisi = Views * CTR_Keranjang * Conversion_Rate * Harga_Produk * (%Komisi / 100)` |
| **Monetization Blindspots (Wajib Dilindungi Guard)** | Live Audio berubah, visual AI saat `forbidden_no_ai`, durasi di bawah minimum brief. | **Overclaim produk** (klaim medis/BPOM palsu), **logo marketplace kompetitor bocor** (watermark Shopee di TikTok = shadowban), **teks/subtitle menabrak Keranjang Kuning/Orange** di kiri bawah layar. |

---

## 4. Arsitektur 3-Tier Hybrid UGC Engine (Jujur terhadap Hardware RAM 8 GB Non-CUDA)

Berdasarkan profil hardware aktual (`Ryzen 3 7320U / 8 GB RAM / 512 MB AMD iGPU non-CUDA`), generator UGC muka & tubuh user menerapkan **3 Tier Terkalibrasi** dengan *Hardware Hard-Guard* & *Mandatory Cost Approval Token*:

| Tier | Mode & Biaya | Cara Kerja Muka/Tubuh User + Produk | Kelayakan Laptop 8 GB | Keamanan Kebijakan Marketplace |
| :---: | :--- | :--- | :---: | :--- |
| **Tier 1 (Default)** | **Real UGC Composer (`$0` CPU Lokal)** | User mengunggah 1-3 klip pendek dirinya berbicara/reaksi/memegang HP (atau klip dasar reusable) + foto/B-roll produk. FFmpeg lokal merakit **Split-Screen / Picture-in-Picture / Cutaway Produk 2.5D** + kartu harga/promo + SFX `$0` + Safe-Zone Keranjang. | **100% Aman & Cepat** | **Tertinggi (100% Manusia Asli, anti-flag AI/Unoriginal TikTok Shop & Shopee)** |
| **Tier 2** | **Photo Persona + 2.5D Product Storyboard (`$0` / BYOK Murah)** | Menggunakan foto wajah/tubuh user + foto produk sebagai rangkaian adegan 2.5D (`540x960` -> `1080x1920` hemat RAM) + Voiceover suara rekaman user / Windows SAPI `$0` / Audio8 TTS / OpenAI TTS + teks hook jualan. | **100% Aman di CPU** | **Tinggi** (disertai label transparansi & variasi visual asli produk) |
| **Tier 3 (Opsional)** | **AI Talking-Avatar / Lip-Sync Cloud atau GPU LAN (Cost Gate)** | Jembatan opsional ke BYOK Cloud Video/Avatar (misal `fal.ai` / API lip-sync) atau ComfyUI di PC GPU NVIDIA LAN (`>= 8 GB VRAM`) untuk menganimasikan foto wajah/tubuh berbicara. Wajib **Cost Approval Token 10 Menit** & **Hardware Hard-Guard**. | **Cloud / PC GPU LAN Saja** (diblokir lokal non-CUDA) | **Perlu Cek Kebijakan Toko** (peringatan disclosure AI otomatis) |

### Safe-Zone Khusus Marketplace Affiliate (`AffiliateSafeZoneOverlay.vue`)
Selain Safe-Zone TikTok & YouTube Shorts standar (`M17`), Affiliate Studio menambahkan area proteksi khusus:
- **TikTok Shop (9:16)**: Zona merah eksklusif **Anchor Keranjang Kuning** di kiri bawah (`x: 3%-68%, y: 68%-82%`) + kolom caption & interaksi kanan. Subtitle & stiker promo otomatis diangkat ke zona aman tengah-atas (`y: 48%-64%`).
- **Shopee Video (9:16)**: Zona merah **Kartu Produk Orange** di kiri bawah (`x: 3%-74%, y: 70%-86%`) + ikon keranjang & voucher kanan.
- **Tokopedia Video / Feed (9:16)**: Zona **Banner Produk Hijau** di bagian bawah (`y: 72%-88%`).
- **Anti-Cross-Marketplace Guard**: Saat mengekspor paket untuk TikTok Shop, sistem memberi peringatan & membersihkan stiker/CTA yang menyebut *"Shopee / Tokopedia"* (dan sebaliknya).

---

## 5. Pusat Audit & Evaluasi Tim Virtual (`/audit`) untuk **Clipper** & **Affiliate**

Konsep *"Full Tim yang Saling Bekerja Sama"* diwujudkan dalam **4 Peran Auditor Virtual Terstruktur** yang bekerja secara berurutan (pipeline deterministik lokal `$0` + pendalaman naratif opsional BYOK AI):

```text
[Input: Klip / Proyek Clipper ATAU Affiliate + Data Hasil Tayang H+1 / H+3 / H+7 / H+14+]
   |
   +--> [1. Creative & Hook Strategist]
   |       Audit: Kekuatan Hook 3 detik, kejelasan USP produk / sudut pandang brief,
   |              kejenuhan angle dibanding konten 7 hari terakhir.
   |
   +--> [2. Video Editor & Compliance QA]
   |       Audit: Safe-Zone keranjang/platform, Audio Mix QA BS.1770 (LUFS/True Peak),
   |              pacing/retake, anti-overclaim BPOM/medis, anti-watermark kompetitor, Originality Shield.
   |
   +--> [3. Algorithm & Growth Analyst]
   |       Audit: Tren performa nyata berkala (H+1 -> H+3 -> H+7 -> H+14+):
   |              - Clipper: Views, Stayed-to-Watch 3s, Avg % Viewed, Engagement Rate vs Payout Tier.
   |              - Affiliate: Views, CTR Klik Keranjang, Klik Produk, Order, GMV, Conversion Rate.
   |
   +--> [4. Revenue & Sprint Manager (Sintesis Final)]
           Output:
           - Skor Konsensus Tim (0-100) + Ringkasan Rapat 4 Peran (Bahasa Awam)
           - Vonis Tegas: [SCALE] (gandakan variasi pemenang), [ITERATE] (perbaiki 1 titik lemah via 1-klik Prompt), atau [KILL] (hentikan angle/produk)
           - Auto-Generate Rencana Sprint 7 Hari Berikutnya (memasukkan pola pemenang 70% & uji angle baru 30%!)
```

### Siklus Evaluasi 7 Hari ke Depan & Berkelanjutan (*Closed-Loop Weekly Sprint*)
1. **Hari 0 (Pre-Flight Audit)**: Sebelum satu pun video di-upload, Tim Virtual mengaudit seluruh 7-14 video dalam Sprint 7 Hari (lolos Safe-Zone, Audio QA, Compliance).
2. **Hari 1-7 (Eksekusi Timeline Upload)**: Jadwal tayang 7 hari tampil di `/affiliate/sprint` dan `/calendar` (berbeda angle setiap hari: Hari 1 *Problem-Agitate-Solve*, Hari 2 *Demo/Unboxing*, Hari 3 *Review Jujur*, Hari 4 *Perbandingan*, Hari 5 *FAQ Keberatan Pembeli*, Hari 6 *Social Proof/Testimoni*, Hari 7 *Urgensi Promo/Voucher*).
3. **Checkpoint Evaluasi (`H+1`, `H+3`, `H+7`, `H+14+`)**: Pengguna cukup memasukkan angka performa (manual cepat, Screenshot Vision Pre-Fill, atau CSV) -> sistem mendeteksi apakah video naik daun atau macet di detik ke-3 -> Tim Virtual menerbitkan **Laporan Evaluasi Mingguan** & tombol **1-Klik "Susun Sprint 7 Hari Berikutnya"**!

---

## 6. Rancangan Skema Database Prisma (100% Aditif, 0 Breaking Change pada Clipper)

Seluruh model baru ditambahkan di `apps/api/prisma/schema.prisma` tanpa mengubah kolom eksisting milik Clipper:

1. **`AffiliateProduct` (`affiliate_products`)**:
   - `id`, `userId`, `title`, `marketplace` (`tiktok_shop` | `shopee_video` | `tokopedia` | `multi_marketplace`), `category`, `priceIdr`, `promoPriceIdr`, `commissionPct`, `productUrl`, `rawDescription`, `parsedProductBriefJson` (USP, pain points, target buyer, forbidden claim flags), `assetsJson` (foto/video produk lokal di `storage/affiliate/products/<id>/`), `status` (`draft` | `ready` | `archived`), `createdAt`, `updatedAt`.
2. **`UgcTalentProfile` (`ugc_talent_profiles`)**:
   - `id`, `userId`, `name`, `personaStyle` (`friendly_reviewer` | `expert_demo` | `energetic_host` | `soft_aesthetic`), `faceImagePath`, `bodyImagePath`, `referenceClipPathsJson` (klip talking-head/reaksi user untuk Tier 1), `voiceProvider` (`original_audio` | `windows_sapi_free` | `audio8_tts` | `openai_tts`), `voiceSamplePath`, `consentConfirmed` (Boolean konfirmasi kepemilikan wajah/tubuh user sendiri), `createdAt`, `updatedAt`.
3. **`AffiliateVideoProject` (`affiliate_video_projects`)**:
   - `id`, `userId`, `productId`, `talentId`, `targetMarketplace`, `angleType` (`pas_hook` | `unboxing_demo` | `honest_review` | `comparison` | `faq_objection` | `promo_urgency` | `storytelling`), `ugcTier` (`tier1_real_ugc` | `tier2_photo_25d` | `tier3_cloud_avatar`), `scriptJson`, `edlJson`, `outputVideoPath`, `coverImagePath`, `audioQaJson`, `complianceAuditJson`, `status`, `scheduledDate`, `publishStatus`, `publishedUrl`, `createdAt`, `updatedAt`.
4. **`WeeklySprintPlan` (`weekly_sprint_plans`)**:
   - `id`, `userId`, `workspaceType` (`clipper` | `affiliate`), `entityId` (`campaignId` atau `productId`), `sprintNumber`, `startDate`, `endDate`, `goalSummary`, `slotsJson` (Hari 1..7 + status + target KPI), `status` (`planned` | `active` | `evaluated`), `createdAt`, `updatedAt`.
5. **`VirtualTeamAuditReport` (`virtual_team_audit_reports`)**:
   - `id`, `userId`, `workspaceType` (`clipper` | `affiliate`), `auditStage` (`preflight` | `checkin_d1` | `checkin_d3` | `checkin_d7` | `weekly_retrospective`), `entityId` (`clipId` / `campaignId` / `affiliateProjectId` / `productId`), `sprintPlanId`, `overallScore`, `verdict` (`scale` | `iterate` | `kill` | `pass_ready` | `fix_before_upload`), `strategistJson`, `editorQaJson`, `growthAnalystJson`, `revenueManagerJson`, `nextActionChecklistJson`, `createdAt`.
6. **`AffiliatePerformanceCheckin` (`affiliate_performance_checkins`)**:
   - `id`, `userId`, `affiliateProjectId`, `productId`, `marketplace`, `checkpointDay` (`1` | `3` | `7` | `14` | `30`), `views`, `avgWatchSec`, `productClicks`, `cartClicks`, `ordersCount`, `gmvIdr`, `estimatedCommissionIdr`, `notes`, `createdAt`.
   - *(Untuk Clipper, checkpoint H+1/H+3/H+7 membaca langsung & memperkaya tabel `clip_performance_logs` yang sudah ada agar tidak ada duplikasi data!)*

---

## 7. Visual-First ASCII Wireframe (Desktop 1440px & Mobile 390px)

### 7A. Halaman Publik `/` (Company Profile & Suite Launcher)
```text
Desktop (1440px):
+----------------------------------------------------------------------------------+
| [BrandLogo] Clip & Commerce AI Studio    [Fitur] [Roadmap] [Tema]  [Masuk ->]    |
+----------------------------------------------------------------------------------+
|  100% LOKAL ($0 RENDER) | BYOK AI | DUAL-WORKSPACE CREATOR SUITE                 |
|  Satu Mesin Produksi Video Lokal untuk Clipper Content Rewards & Affiliate       |
|  [ Pilih Workspace di Bawah ]               [ Lihat Peta Fitur Aktif & Roadmap ] |
+----------------------------------------------------------------------------------+
|  +------------------------------------+   +------------------------------------+ |
|  | [LIVE v2.9] CLIP CONTENT REWARDS   |   | [M26 DEV] AFFILIATE VIDEO STUDIO   | |
|  | Khusus brief CPM TikTok/Reels/YT   |   | Khusus TikTok Shop/Shopee/Tokped   | |
|  | - Brief PDF/DOCX + Payout Guard    |   | - Gudang Produk & Anti-Overclaim   | |
|  | - Multi-Variant Auto-Editor & SFX  |   | - UGC Muka/Tubuh User (3-Tier)     | |
|  | - Semantic Music Studio (Opsi A/B) |   | - Timeline Sprint 7 Hari + Audit   | |
|  | [ Masuk Clip Content Rewards -> ]  |   | [ Masuk Affiliate Studio -> ]      | |
|  +------------------------------------+   +------------------------------------+ |
|                                                                                  |
|  +----------------------------------------------------------------------------+  |
|  | FITUR AKTIF VS ROADMAP PENGEMBANGAN (Transparan & Live dari Sistem)        |  |
|  | [AKTIF] Auto-Editor 9:16, Music Studio, SFX $0, Retake, Audio QA, /guide   |  |
|  | [M26A] Company Profile Hub & Workspace Switcher  [M26B] Produk & UGC Vault |  |
|  | [M26C] Affiliate Video Engine & Sprint 7 Hari    [M26D] Tim Audit Virtual  |  |
|  +----------------------------------------------------------------------------+  |
+----------------------------------------------------------------------------------+
```

### 7B. Jembatan Pindah Sistem (`Workspace Switcher` di `StudioShell.vue`)
```text
Sidebar / Header Aktif (Terlihat di semua 3 Tema):
+----------------------------------------------------------------------------------+
| [Beranda /]  [ (o) Clipper Rewards | ( ) Affiliate Commerce ]  [Panduan (?)]     |
+----------------------------------------------------------------------------------+
Saat pilih "Clipper Rewards"    -> Sidebar menampilkan HANYA menu Clipper + Audit Clipper
Saat pilih "Affiliate Commerce" -> Sidebar menampilkan HANYA menu Affiliate + Audit Affiliate
(1 akun login + 1 Brankas BYOK bersama, 0 logout/login ulang!)
```

### 7C. Halaman `/audit` (Pusat Audit & Evaluasi Tim Virtual - Clipper & Affiliate)
```text
+----------------------------------------------------------------------------------+
| Pusat Audit & Evaluasi Tim Virtual     [Filter: Clipper Rewards | Affiliate]     |
|----------------------------------------------------------------------------------|
| KPI: [Skor Tim: 84/100] [Siap Scale: 3] [Perlu Iterate: 2] [Sprint H+1..H+7]     |
|----------------------------------------------------------------------------------|
| Rapat 4 Peran Tim Virtual (Untuk Klip / Produk Terpilih):                        |
|  +-----------------------------------+  +-----------------------------------+    |
|  | 1. Creative & Hook Strategist     |  | 2. Editor & Compliance QA         |    |
|  | Hook 3s kuat, angle belum jenuh.  |  | Safe-Zone Keranjang OK, -14 LUFS. |    |
|  +-----------------------------------+  +-----------------------------------+    |
|  +-----------------------------------+  +-----------------------------------+    |
|  | 3. Algorithm & Growth Analyst     |  | 4. Revenue & Sprint Manager       |    |
|  | H+3: CTR Keranjang 4.2% (Naik).   |  | VONIS: [SCALE] Buat 3 variasi!    |    |
|  +-----------------------------------+  +-----------------------------------+    |
|  [ + Input Checkpoint H+1 / H+3 / H+7 ]   [ Susun Sprint 7 Hari Berikutnya -> ]  |
+----------------------------------------------------------------------------------+
```

---

## 8. Matriks Adopsi Skill Global yang Sudah Ada (Terverifikasi dari `.agents/skills/README.md`)

Seluruh pengembangan `M26A`-`M26E` memaksimalkan **skill yang sudah terpasang di sistem** tanpa mengulang dari nol:

| Domain / Fitur Baru | Skill Teradopsi (Eksisting di Sistem) | Peran Teknis Konkret |
| :--- | :--- | :--- |
| **Company Profile Hub (`/`) & Switcher** | `untitled-ui`, `shadcn-ui`, `magic-ui`, `21st-dev`, `design-dna`, `paint`, `antislop-ui`, `unslop` | Tata letak Company Profile editorial/bento yang bersih, kontras WCAG AA di 3 tema (`editing-room`, `daylight-editorial`, `creator-tactile`), bebas AI slop. |
| **Google-Calendar Drag & Drop + Animasi** | **`motion`**, **`motion-design`**, **`motion-design-skill`**, **`cast`**, `animejs`, `antislop-human`, `antislop-layoutmobile` | Fisika gerak drag-and-drop (*lift & tilt* saat diseret, *magnetic dropzone glow*, FLIP `<TransitionGroup>` reflow, spring settle, toast Undo 5 detik, dukungan `prefers-reduced-motion`, & fallback Quick-Move HP `390px` + keyboard). |
| **Affiliate Multi-Varian UGC & Produk** | **`hypit`**, **`posewear`**, `still-to-film`, `shot-director`, `ffmpeg-skill`, `edl-video-renderer` (lokal), `herk-edit-kit`, `earshot`, `audio8-tts`, opsional `voxcpm` / `mocha` / `comfyui` | Swap produk & sudut jualan word-anchored (`hypit`), brief pose/ekspresi/pencahayaan UGC (`posewear`), kamera 2.5D foto produk (`still-to-film` + `shot-director`), potong salah ucap talking-head (`herk-edit-kit`), SFX `$0` & BS.1770 (`earshot`), TTS gratis/LAN (`audio8-tts`/`voxcpm`), & jembatan opsional Tier 3 (`mocha`/`comfyui` dengan CUDA Hard-Guard). |
| **Copywriting Jualan & Tim Audit Virtual** | **`instagram-agent`** (13 modul), **`commercial-value-strategist`**, `agentic-ai`, `tech-critic`, `excel-export` | 26 formula hook & linter 125-karakter/anti-slop (`instagram-agent`), rumus KPI komisi & payout (`commercial-value-strategist`), pemisahan 4 peran auditor virtual independen (`agentic-ai` + `tech-critic`), dan ekspor Excel laporan mingguan (`excel-export`). |
| **Skema DB, Keamanan & QA** | `database-architect`, `backend`, `frontend`, `defensive-security-review`, `qa`, `playwright` | 6 tabel Prisma aditif + composite index (`deadlineAt`, `scheduledDate`, `workspaceType`), keamanan endpoint publik `public-overview`, konfirmasi izin wajah/tubuh UGC, dan verifikasi Vitest/build. |

---

## 9. Spesifikasi Unified Google-Calendar Interactive Drag & Drop Timeline (`/calendar`)

Berlaku seragam untuk **Clipper Content Rewards** (`mode=clipper`) dan **Affiliate Commerce** (`mode=affiliate`):

```text
+-----------------------------------------------------------------------------------------+
| Kalender Posting Interaktif   [Mingguan (7 Hari) | Bulanan | Tabel]  [Hanya Approved]   |
| [ Auto-Jadwalkan Sebelum Deadline ]   [ Unduh Excel 3-Sheet ]        [<] Des 2026 [>]   |
+-------------------+---------------------------------------------------------------------+
| DOCK SIAP UPLOAD  |  SEN 7     |  SEL 8     |  RAB 9     |  KAM 10    |  JUM 11 [!] DL  |
| (Approved / Final)|------------+------------+------------+------------+-----------------|
| +---------------+ | +--------+ |            | +--------+ |            | === DEADLINE ===|
| | [img] Hook #2 | | | 19:00  | | (Dropzone  | | 12:00  | | [H+3 Cek]  | Campaign Promo  |
| | Skor 88 | 9:16| | | Clip#1 | |  Highlight | | Clip#3 | | Audit Tim  | (Tenggat 23:59) |
| | :: Seret ->   | | | TikTok | |  saat Drag)| | Reels  | | Clip#1     |                 |
| +---------------+ | +--------+ |            | +--------+ |            | [!] Blokir /    |
| +---------------+ |            |            |            |            | Peringatan jika |
| | [img] PAS #1  | |            |            |            |            | Drop > Deadline |
| | Produk Serum  | |            |            |            |            |                 |
| +---------------+ |            |            |            |            |                 |
+-------------------+---------------------------------------------------------------------+
```

### Fitur & Guard Lapangan pada Google Calendar Timeline:
1. **Input Tenggat Waktu (`deadlineAt`) di Form Campaign Clipper**: Mengaktifkan UI pemilih tanggal tenggat (`Campaign.deadlineAt` yang sudah ada di Prisma `schema.prisma` & `campaign.service.ts`) agar garis merah **DEADLINE CAMPAIGN** otomatis tampil di kalender + pengingat hitung mundur (`H-2`, `H-1`, `Hari Terakhir!`).
2. **Guard Anti-Lewat Tenggat (`Deadline Guard`)**: Jika user men-drag klip Clipper ke tanggal **setelah `deadlineAt`**, muncul dialog konfirmasi peringatan merah (*"Tanggal ini melewati tenggat campaign! Klaim reward berisiko tidak dihitung"*).
3. **Dock "Hasil Approved Siap Dijadwalkan"**: Seluruh video berstatus `Approved / Final` yang belum punya jadwal berkumpul di panel kiri (siap diseret langsung ke hari/jam mana pun di grid Google Calendar, atau klik **Auto-Jadwalkan Sebelum Deadline**).
4. **Animasi Halus & Responsif HP (`390px`)**:
   - Desktop: HTML5/Pointer Drag & Drop dengan kartu *lifted tilt*, *dropzone glow*, animasi perpindahan `<TransitionGroup>` FLIP/spring, serta **Toast Undo 5 detik** (Optimistic UI dengan auto-rollback bila jaringan gagal).
   - Mobile `390px` & Keyboard: Tombol 1-klik **"Pindah Tanggal / Jam"** pada setiap kartu agar pengguna yang membuka dari HP lewat Wi-Fi LAN tetap bisa mengatur jadwal dengan mudah (kepatuhan WCAG AA & `prefers-reduced-motion`).
5. **Anti-Bentrok Jam Upload (`< 2 Jam`) & Pin Evaluasi Tim Virtual**:
   - Memberi badge kuning lembut jika 2 video platform sama dijadwalkan berdekatan `< 2 jam`.
   - Menampilkan chip **Checkpoint Evaluasi (`H+1`, `H+3`, `H+7`)** otomatis setelah video berstatus `Sudah Tayang` agar user langsung klik menuju `/audit`.

---

## 10. Peta Roadmap Eksekusi Bertahap (Phased Pillar Delivery + Approval Gate)

Setiap pilar dieksekusi berurutan, lulus Vitest + `typecheck` + `build` + Self-Audit, dan **STOP menunggu approval user** sebelum commit/push & pindah pilar:

| Pilar | Fokus Deliverable | Estimasi Dampak |
| :---: | :--- | :--- |
| **`M26A`** | **Company Profile Hub (`/`), Context-Aware Login (`/login?workspace=...`), Public Overview API, 1-Klik Workspace Switcher Bridge (`StudioShell.vue`), & Input Tenggat Waktu (`deadlineAt`) pada Form Campaign Clipper**. | Gerbang depan ekosistem profesional, pemisahan penuh Clipper vs Affiliate dengan jembatan 1-klik, dan tenggat campaign mulai tercatat. |
| **`M26B`** | **Google-Calendar-Style Interactive Drag & Drop Posting Timeline (`/calendar`)** dengan animasi FLIP/Spring (`motion`/`motion-design`/`cast`), Dock *Approved Siap Upload*, Garis & Guard **Deadline Campaign**, Anti-Bentrok `< 2 jam`, Undo 5 detik, dukungan `instagram_reels`, & Quick-Move HP `390px`. | Langsung menaikkan pengalaman Clipper Content Rewards hari ini sekaligus menyiapkan mesin kalender untuk Sprint 7 Hari Affiliate! |
| **`M26C`** | **Affiliate Product Vault, Parser Informasi Produk, Anti-Overclaim Guard & Brankas UGC Muka/Tubuh/Suara User** (`/affiliate` & `/affiliate/ugc`, adopsi `posewear`, `instagram-agent`, `herk-edit-kit`). | Seluruh bahan produk, USP, komisi, dan persona UGC user tersimpan aman & siap produksi. |
| **`M26D`** | **Affiliate Video Generator 3-Tier** (`hypit`, `still-to-film`, `shot-director`, `ffmpeg-skill`, `earshot`, `audio8-tts`, Safe-Zone Keranjang TikTok Shop/Shopee/Tokopedia, opsional Tier 3 Cost Gate) + **Auto-Generate Sprint 7 Hari** langsung masuk Google Calendar Drag & Drop. | Menghasilkan variasi video affiliate siap tayang 7 hari penuh di laptop 8 GB (`$0` Tier 1/2). |
| **`M26E`** | **Pusat Audit & Evaluasi Tim Virtual (`/audit`) untuk Clipper Content Rewards & Affiliate Commerce** (4 peran tim virtual saling bekerja sama + pin evaluasi `H+1/H+3/H+7/H+14+` di kalender + vonis `SCALE / ITERATE / KILL` + Auto-Feed Sprint Berikutnya + integrasi `/guide` & Docs V3 ke `documentasi-projects`). | Kedua sistem bekerja layaknya tim agensi penuh dengan siklus evaluasi berkelanjutan. |

---

## 11. Audit Celah Lapangan & Proteksi Penting (Pre-Mortem Tech Critic)

1. **Keamanan Halaman Publik `/`**: `GET /api/system/public-overview` tidak pernah mengembalikan data akun, nama campaign, API key, maupun statistik pribadi; hanya status fitur/versi/roadmap publik.
2. **Anti-Lockout Remember Me**: User yang sudah login dan membuka `/` tidak dipaksa redirect keluar jika sengaja ingin melihat Company Profile, tetapi mendapat tombol instan **"Lanjut ke Workspace Terakhir"** (dan akses langsung ke `/campaigns` atau `/affiliate` tetap langsung masuk seperti biasa).
3. **Konfirmasi Kepemilikan Wajah/Tubuh UGC**: Tabel `ugc_talent_profiles` wajib mencatat `consentConfirmed = true` sebagai penegasan bahwa aset wajah/tubuh adalah milik user sendiri (atau berizin resmi).
4. **Berbagi Antrean Render (`concurrency=1`)**: Render video Affiliate & Clipper memakai `renderQueueWorker` yang sama agar laptop RAM 8 GB tidak pernah menjalankan 2 proses FFmpeg bersamaan.

---

## 12. Master Pre-Development Quality Contract (Anti-Rework, Anti-AI-Slop & Anti-Boros Token)

Kontrak acuan terukur yang **wajib lulus di setiap pilar (`M26A`-`M26E`)** agar pengembangan lurus tanpa bolak-balik membetulkan bug dasar maupun membuang token AI pengguna:

### 12A. Enam Kunci Anti-Boros Token & Anti-AI-Slop
1. **Deterministic-First (`$0` Token Default)**: Parser USP produk, Anti-Overclaim Guard, Anti-Cross-Marketplace Watermark Check, Auto-Schedule Before Deadline, Pre-Flight QA Tim Virtual (Safe-Zone + BS.1770 + Compliance), dan FFmpeg Tier 1/2 UGC Composer **WAJIB bekerja 100% lokal gratis tanpa LLM dulu**. Panggilan BYOK AI hanya dipicu lewat tombol eksplisit pengguna (*opt-in*), tidak pernah jalan otomatis saat membuka halaman atau drag-and-drop.
2. **Zero AI Call pada Navigasi & Kalender**: Membuka `/`, pindah workspace (`Clipper <-> Affiliate`), drag-and-drop kartu di Google Calendar, cek countdown deadline, atau membuka `/audit` wajib **`0` panggilan AI API (`0` token)**.
3. **Satu Antrean Render Bersama (`MAX_RENDER_CONCURRENCY=1`)**: Render Clipper & Affiliate berbagi `renderQueueWorker` yang sama agar laptop RAM 8 GB non-CUDA bebas crash/OOM.
4. **Anti-Slop Visual Gate (3 Tema Konsisten)**: Halaman Company Profile `/`, Workspace Switcher, Google Calendar, `/affiliate`, dan `/audit` 100% memakai token CSS 3 tema (`editing-room`, `daylight-editorial`, `creator-tactile`) - nol gradien neon ungu generik, nol angka omzet/testimoni fiktif, nol em-dash (`EM_DASH_COUNT=0`), dan label Bahasa Indonesia human-friendly.
5. **Zero Breaking Change pada Data Clipper Nyata**: Seluruh perubahan Prisma murni aditif (tabel baru atau kolom opsional) tanpa pernah menyentuh akun produksi `arif@gmail.studio`, campaign, maupun kunci BYOK tersimpan; seluruh tes regresi `M4`-`M25C` wajib tetap hijau.
6. **Zero Fake Dead Buttons**: Setiap fitur yang belum dibangun di pilar aktif harus tampil dengan status jujur (`M26C/M26D`) dan peta progres, bukan tombol palsu yang error saat diklik.

### 12B. 12 Celah Nyata Terdeteksi Sebelum Koding (*Code-Grounded Pre-Mortem*)

| No | Celah Lapangan / Codebase Aktual | Pilar Penutup | Dampak Jika Diabaikan | Solusi Terkunci |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Konflik Redirect `/` & `/login`** (`auth.global.ts` lempar ke `/settings/api-keys`, `login.vue` ke `/campaigns`) | `M26A` | User bingung terlempar tidak konsisten atau tidak bisa membuka Company Profile `/` saat sudah Remember Me. | 1 helper `resolveWorkspaceHome(workspace)`, izinkan `/` tampil publik maupun terautentikasi tanpa paksa redirect, hormati `?workspace=`. |
| **2** | **Kebocoran Data Pribadi di Halaman Publik `/`** | `M26A` | Orang lain yang membuka `/` sebelum login bisa melihat jumlah campaign/email/kunci user. | `GET /api/system/public-overview` murni metadata versi/roadmap statis + manifest kapabilitas (0 query tabel `users`/`campaigns`/`api_keys`). |
| **3** | **Bug Pergeseran Tanggal WIB (`UTC+7`) pada `deadlineAt` & `scheduledDate`** (`calendar.service.ts` `toDateKeyUtc`) | `M26A/B` | Memilih deadline `2026-12-11` di WIB bisa tersimpan jadi `2026-12-10` (maju 1 hari!). | Selalu normalisasi tanggal murni ke `YYYY-MM-DDT12:00:00.000Z` (UTC noon) sehingga aman di seluruh zona waktu (`UTC-12` s.d. `UTC+14`). |
| **4** | **Label `instagram_reels` & Marketplace Hilang di `calendar.service.ts` & `calendar.vue`** | `M26B` | Kartu kalender & Excel mencetak teks mentah `instagram_reels` / `tiktok_shop`. | Satukan kamus label platform (`tiktok`, `instagram_reels`, `youtube_shorts`, `youtube_long`, `tiktok_shop`, `shopee_video`, `tokopedia`). |
| **5** | **Drag & Drop Gagal / Licin di HP `390px` & Keyboard** | `M26B` | Pengguna yang buka via Wi-Fi LAN HP tidak bisa memindah jadwal klip. | Sediakan tombol 1-klik **Pindah Tanggal/Jam** + dukungan keyboard & `prefers-reduced-motion` selain Drag & Drop desktop. |
| **6** | **Klip Clipper Terjadwal Melewati `deadlineAt` Campaign** | `M26B` | Video tayang setelah campaign tutup -> klaim reward hangus. | Garis merah **DEADLINE** di grid kalender + dialog guard saat drop `> deadlineAt` + algoritma **Auto-Jadwalkan Sebelum Deadline**. |
| **7** | **Salah Geser Kartu atau Putus Jaringan saat Drop** | `M26B` | Jadwal berantakan tanpa bisa dibatalkan. | Optimistic UI + **Toast Undo 5 Detik** + auto-rollback ke tanggal asal bila HTTP `PATCH` gagal. |
| **8** | **Overclaim Produk & Watermark Marketplace Kompetitor** | `M26C/D` | Video TikTok Shop/Shopee kena pelanggaran/shadowban karena klaim medis atau logo kompetitor. | Linter kata terlarang BPOM/medis (`Anti-Overclaim Guard`) + peringatan keras lintas-marketplace saat pilih target ekspor. |
| **9** | **Teks/Subtitle Menutupi Keranjang Kuning / Orange di Kiri Bawah** | `M26D` | CTA terpotong tombol keranjang sehingga CTR klik produk anjlok. | Preset `AffiliateSafeZoneOverlay` khusus TikTok Shop, Shopee Video, & Tokopedia + batas koordinat ASS terkalibrasi di atas area keranjang. |
| **10** | **OOM/Hang Laptop RAM 8 GB Non-CUDA saat UGC Wajah/Tubuh** | `M26D` | Render macet total atau gagal. | Kunci default **Tier 1 (`$0` CPU Real UGC + Produk PiP)** & **Tier 2 (`540x960` 2.5D)**; Tier 3 AI Avatar dikunci Hardware Hard-Guard + Cost Token 10 menit. |
| **11** | **Risiko Etika/Privasi Foto Wajah & Tubuh UGC** | `M26C` | Pemakaian wajah pihak lain tanpa izin. | Wajib centang `consentConfirmed = true` + penyimpanan 100% lokal di `storage/affiliate/ugc/` (git-ignored, tidak dikirim ke cloud kecuali Tier 3 disetujui). |
| **12** | **Audit Tim Virtual Boros Token & Menghasilkan Saran Klise (Slop)** | `M26E` | Menghabiskan kuota Gemini & hanya memberi saran normatif *"buat hook lebih menarik"*. | Skor 4 Peran Tim Virtual dihitung deterministik berbasis data fisik (`BS.1770`, `Safe-Zone`, `ER`, `CTR`, `Deadline`) dengan output konkret 1-klik aksi (`Scale/Iterate/Kill`); AI narasi bersifat opt-in hemat token (`<= 1` call ringkas per rapat). |

### 12C. Definisi Selesai Terukur per Pilar (*Measurable Exit Gate*)

| Pilar | Syarat Lulus Wajib (Otomatis + Manual) |
| :---: | :--- |
| **`M26A`** | `/` tampil publik & login (0 data pribadi bocor di `GET /api/system/public-overview`); `/login?workspace=clipper\|affiliate` redirect akurat; Workspace Switcher 1-klik memisah sidebar Clipper vs Affiliate di 3 tema; input `deadlineAt` tersimpan tanpa geser tanggal WIB; Vitest + `typecheck` + `build` + `EM_DASH_COUNT=0`. |
| **`M26B`** | Grid Google Calendar (Mingguan 7 Hari + Bulanan + Tabel), Dock *Approved*, Drag & Drop dengan animasi FLIP/Spring + Toast Undo 5 detik, Garis & Guard Deadline, peringatan bentrok `< 2 jam`, Quick-Move mobile `390px`, dan Excel 3-sheet tetap lulus; Vitest + `typecheck` + `build`. |
| **`M26C`** | CRUD Produk + Upload Foto/Video Produk + Parser Deskripsi (`$0` lokal + opt-in AI) + Anti-Overclaim Guard + CRUD Brankas UGC Wajah/Tubuh/Suara (`consentConfirmed`); Vitest + `typecheck` + `build`. |
| **`M26D`** | Render FFmpeg nyata Tier 1 & Tier 2 (`1080x1920`, Safe-Zone Keranjang, BS.1770 QA, SFX `$0`, berbagi `concurrency=1`) + Generator Timeline Sprint 7 Hari masuk otomatis ke `/calendar`; Vitest real-FFmpeg + `typecheck` + `build`. |
| **`M26E`** | Halaman `/audit` 4 Peran Tim Virtual bekerja untuk **Clipper** & **Affiliate** (Pre-Flight + Check-in `H+1/H+3/H+7/H+14+` tampil di kalender + Vonis `SCALE/ITERATE/KILL` + Auto-Feed Sprint 7 Hari Berikutnya) + update `/guide` & sinkronisasi V3 `documentasi-projects`; full regression test PASS. |


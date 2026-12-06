---
id: "suite-company-profile-dan-switcher"
title: "Company Profile Suite (/), Context-Aware Login, Workspace Switcher 1-Klik & Tenggat Campaign"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["company-profile", "workspace-switcher", "affiliate", "context-login", "campaign-deadline", "M26A"]
database_tables:
  - "campaigns"
shared_dependencies:
  - "StudioShell.vue"
  - "WorkspaceSwitcher.vue"
  - "useWorkspaceStore"
  - "auth.global.ts"
  - "public-suite.service.ts"
  - "system-capability-registry.ts"
cross_menu_links:
  - "byok-api-keys"
  - "campaign-dan-brief"
  - "kalender-dan-excel"
  - "panduan-interaktif-dan-troubleshooter"
---

# Company Profile Suite (`/`), Context-Aware Login, Workspace Switcher 1-Klik & Tenggat Campaign (`M26A`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan pintu depan Company Profile Suite (`/`) yang menjelaskan secara transparan dua workspace video AI lokal dalam satu atap (**Clip Content Rewards [LIVE]** dan **Affiliate Commerce Studio [M26 IN DEV]**), disertai pemilihan sistem sejak halaman login, jembatan pindah workspace 1-klik di seluruh 3 tema studio, serta pengaturan tenggat waktu campaign Clipper.
2. **Alur & Data Kunci**: Endpoint publik zero-PII `GET /api/system/public-overview` memasok ringkasan kapabilitas & roadmap M26A-M26E ke `/`; pilihan workspace disimpan di `useWorkspaceStore` (`localStorage` `clip_suite_workspace_v1`) dan disinkronkan melalui `auth.global.ts` + `WorkspaceSwitcher.vue`; sementara `Campaign.deadlineAt` dinormalisasi ke `YYYY-MM-DDT12:00:00.000Z` (UTC noon) melalui `normalizeDeadlineDateIso()` agar bebas pergeseran tanggal `-1 hari` pada zona waktu WIB (`UTC+7`).
3. **Dampak Nyata**: Kreator dapat memisahkan fokus kerja Clipper CPM dan Affiliate Marketplace tanpa rasa campur aduk, tetap login satu kali dengan Brankas BYOK bersama (`AES-256-GCM`), menghemat `$0` biaya token AI & 0 migrasi database, serta memiliki pondasi tanggal deadline campaign yang presisi untuk Kalender Drag & Drop `M26B`.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan sebuah gedung studio kreatif yang punya dua ruangan khusus: Ruangan 1 untuk produksi klip Content Rewards (sudah siap beroperasi penuh) dan Ruangan 2 untuk video afiliasi TikTok Shop, Shopee, & Tokopedia (sedang dilengkapi bertahap). Halaman depan (`/`) adalah lobi resmi yang menjelaskan fasilitas kedua ruangan beserta rencana pengembangannya. Cukup masuk pakai satu kartu akses lokal, lalu di dalam studio Anda bisa berpindah antar ruangan cukup dengan 1 klik di bilah atas tanpa pernah keluar sesi atau mengetik ulang kunci API.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Company Profile & Dual-Workspace Suite Launcher | route: / | layout: full-width
header: breadcrumb: Clip & Commerce AI Studio | title: Dua Workspace Video AI Lokal dalam Satu Suite Terpadu | subtitle: Pemisahan bersih Clipper Rewards (Live) & Affiliate Studio (M26) dengan 1 akun lokal & 1-klik switcher | badge: v2.10.0-M26A
buttons:
  - primary | Masuk ke Clip Content Rewards / Buka Workspace Clipper | #btn-enter-clipper | Mengatur workspace ke clipper lalu membuka /login?workspace=clipper atau /campaigns
  - secondary | Masuk ke Affiliate Studio / Buka Hub Affiliate | #btn-enter-affiliate | Mengatur workspace ke affiliate lalu membuka /login?workspace=affiliate atau /affiliate
  - secondary | Switcher Clipper / Affiliate / Suite | [data-tour="workspace-switcher"] | Jembatan 1-klik di seluruh 3 tema StudioShell untuk ganti workspace dan kembali ke /
  - secondary | Simpan Tenggat Campaign | #studio-campaign-deadline | Menyimpan deadlineAt ternormalisasi UTC noon pada Studio Campaign & Daftar Campaign
panels:
  - col: full | title: Hero Suite & 4 Kartu Fakta Kapabilitas Nyata | kind: grid | items: Kapabilitas Engine Aktif, Pemisahan 2 Workspace, 6 Kanal Platform, $0 Biaya Server Render | desc: Data dibaca langsung dari GET /api/system/public-overview (zero PII & zero angka fiktif)
  - col: left | title: Kartu Launcher Clip Content Rewards (LIVE) | kind: card | items: Jalur Nilai Payout, 4 Platform Target, 6 Fitur Aktif, 2 Upgrade M26 | desc: Pintu masuk workspace Clipper
  - col: right | title: Kartu Launcher Affiliate Commerce Studio (M26 IN DEV) | kind: card | items: Jalur Nilai Komisi, 3 Marketplace, Fondasi M26A, Roadmap M26B-E | desc: Pintu masuk workspace Affiliate tanpa tombol palsu
  - col: full | title: Fondasi Bersama & Peta Pengembangan M26A-M26E | kind: list | items: Single BYOK Vault, Kalender Drag & Drop M26B, Brankas Produk & UGC M26C, Generator 3-Tier M26D, Audit Tim Virtual 4 Peran M26E | desc: Status transparan Aktif Sekarang / Tahap Berikutnya / Terjadwal
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Dual-Workspace Suite Hub & Campaign Deadline (M26A)
actors:
  - id: guest | label: Pengunjung / Pemilik Belum Login | type: person | side: left | role: Meninjau Suite & Memilih Sistem
  - id: creator | label: Kreator Terautentikasi | type: person | side: left | role: Pengguna Harian Clipper & Affiliate
  - id: api | label: Express Local API | type: system | side: right | role: Public Overview Zero-PII & Campaign CRUD
usecases:
  - id: UC-01 | label: Tinjau Company Profile & Roadmap (/) | summary: Pengunjung atau user login melihat ringkasan kedua workspace, fitur live vs pengembangan, tanpa bocor PII
  - id: UC-02 | label: Login Kontekstual per Workspace | summary: Pengguna memilih Clipper atau Affiliate dari / atau /login dan langsung mendarat di home workspace terkait
  - id: UC-03 | label: Pindah Workspace 1-Klik via Switcher | summary: Pengguna berpindah antara Clipper Rewards (/campaigns) dan Affiliate Hub (/affiliate) tanpa logout
  - id: UC-04 | label: Tinjau Hub Affiliate Jujur (/affiliate) | summary: Pengguna melihat kesiapan BYOK & FFmpeg bersama, link perangkat aktif, dan tahapan M26B-E tanpa tombol palsu
  - id: UC-05 | label: Atur Tenggat Waktu Campaign Anti-WIB Shift | summary: Pengguna menetapkan atau menghapus deadlineAt di daftar/studio campaign dengan countdown harian presisi
links:
  - guest -> UC-01
  - guest -> UC-02
  - creator -> UC-01
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -> api
  - UC-05 -> api
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 (Tinjau Company Profile `/`)**:
  - *Pre-Condition*: Server Express lokal berjalan (bahkan bila API sedang dingin, fallback statis lokal tetap langsung tampil).
  - *Post-Condition*: Halaman `/` menampilkan versi aktual (`v2.10.0-M26A`), status 2 workspace, dan tetap dapat dibuka meski user sedang login Remember Me 30 hari.
- **UC-02 (Login Kontekstual `?workspace=clipper|affiliate`)**:
  - *Pre-Condition*: User memilih salah satu kartu workspace di `/` atau mengubah toggle target di `/login`.
  - *Post-Condition*: Sesi cookie HttpOnly tersimpan, `useWorkspaceStore` mencatat workspace pilihan, dan router mengarahkan ke `/campaigns` (Clipper) atau `/affiliate` (Affiliate).
- **UC-03 (Pindah Workspace 1-Klik)**:
  - *Pre-Condition*: User terautentikasi berada di dalam `StudioShell.vue` pada salah satu dari 3 tema.
  - *Post-Condition*: Daftar menu sidebar/topbar berganti dinamis sesuai konteks workspace tanpa kehilangan sesi login maupun kunci BYOK.
- **UC-05 (Atur Tenggat Waktu Campaign)**:
  - *Pre-Condition*: User berada di `/campaigns` (form buat campaign) atau `/campaigns/:id/studio`.
  - *Post-Condition*: Tanggal `YYYY-MM-DD` dinormalisasi menjadi `YYYY-MM-DDT12:00:00.000Z` di SQLite dan tampil dengan badge `Sisa X hari` / `Hari Ini!` / `Lewat X hari`.

### 2B. Diagram Alur Proses (Mermaid)

```mermaid
flowchart TD
  A["Buka / (Company Profile)"] --> B["GET /api/system/public-overview (Zero-PII)"]
  A --> C{"Sudah Login?"}
  C -- "Belum" --> D["Pilih Clipper / Affiliate -> /login?workspace=..."]
  D --> E["POST /api/auth/login (1 Akun Lokal)"]
  E --> F["useWorkspaceStore.setWorkspace()"]
  C -- "Sudah (Remember Me)" --> F
  F --> G{"Workspace Aktif"}
  G -- "clipper" --> H["/campaigns + Sidebar Clipper (10 Menu)"]
  G -- "affiliate" --> I["/affiliate + Sidebar Affiliate (6 Menu)"]
  H <-->|"WorkspaceSwitcher 1-Klik"| I
  H --> J["Input Tenggat YYYY-MM-DD -> UTC Noon 12:00Z"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Contract** | `packages/shared/src/index.ts` | `StudioWorkspaceIdSchema`, `PublicSuiteOverviewSchema`, `CampaignDeadlineInputSchema`, `normalizeDeadlineDateIso()` |
| **API Route** | `apps/api/src/routes/system.routes.ts` | Route publik `GET /api/system/public-overview` (tanpa `requireAuth`, privat `/doctor`, `/storage`, `/cleanup-temp` tetap terkunci) |
| **API Service** | `apps/api/src/services/public-suite.service.ts` | Menyusun overview suite dari `system-capability-registry.ts` tanpa query Prisma PII |
| **Campaign Service** | `apps/api/src/services/campaign.service.ts` | Menormalisasi `deadlineAt` via `toNormalizedDeadlineDate()` saat create & update |
| **Registry** | `apps/api/src/services/system-capability-registry.ts` | Versi `v2.10.0-M26A` dan kapabilitas `dual_workspace_suite_hub` |
| **Web Store & Middleware** | `apps/web/stores/workspace.ts`, `apps/web/stores/auth.ts`, `apps/web/middleware/auth.global.ts` | Persistensi workspace, `resolveWorkspaceHome()`, silent auth hydrate, akses `/` untuk publik & user login |
| **Web Pages & Components** | `apps/web/pages/index.vue`, `apps/web/pages/login.vue`, `apps/web/pages/affiliate/index.vue`, `apps/web/components/shared/WorkspaceSwitcher.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/utils/campaign-deadline.ts`, `apps/web/pages/campaigns/index.vue`, `apps/web/pages/campaigns/[id]/studio.vue` | Company Profile `/`, Login Kontekstual, Switcher 3 Tema, Hub Affiliate Jujur, Input & Badge Tenggat Campaign |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Request / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/system/public-overview` | Publik (Zero-PII) | - | `200 OK` `{ success: true, data: PublicSuiteOverview }` |
| `POST /api/campaigns` | Wajib Cookie | `{ title, brandOwner?, platformTargets, rewardNotes?, deadlineAt?: "YYYY-MM-DD" \| ISO \| null }` | `201 Created` (`deadlineAt` tersimpan `YYYY-MM-DDT12:00:00.000Z`) / `422` bila tanggal invalid |
| `PATCH /api/campaigns/:id` | Wajib Cookie | `{ deadlineAt?: "YYYY-MM-DD" \| ISO \| "" \| null, ... }` | `200 OK` / `422` bila format tanggal tidak valid |

**Dampak Database**: `0` migrasi Prisma baru. Memanfaatkan kolom `Campaign.deadlineAt` (`DateTime?`) yang sudah ada sejak skema M4.

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Zero-PII Public Endpoint**: `public-suite.service.ts` tidak mengimpor `prisma` dan tidak menyentuh tabel `users`, `campaigns`, atau `api_keys`. Seluruh endpoint sensitif (`/api/system/doctor`, `/api/system/storage`, `/api/system/cleanup-temp`, `/api/campaigns`, `/api/api-keys`) tetap wajib `requireAuth` (`HTTP 401` tanpa cookie).
2. **Silent Session Check**: `useAuthStore.hydrate()` memanggil `/api/auth/setup-status` dan `/api/auth/me` dengan `{ silent: true }` agar pengunjung yang belum login di `/` atau `/login` tidak memicu error pill TroubleHelperDrawer.
3. **Anti-WIB Timezone Shift**: Input tanggal murni `YYYY-MM-DD` (atau ISO lokal `T00:00:00+07:00`) selalu disimpan pada `12:00:00.000Z` (UTC noon) sehingga tanggal kalender tetap identik di seluruh zona waktu `UTC-11` hingga `UTC+11`.
4. **Anti-Dead-Button & Zero AI Token Waste**: Halaman `/`, switcher, dan `/affiliate` tidak melakukan pemanggilan LLM apa pun (`$0` token) dan tidak menampilkan tombol palsu untuk fitur yang baru hadir di `M26B`-`M26E`.

---

## 6. Ketergantungan Lintas Modul

- **System Capability Registry (`system-capability-registry.ts`)**: Sumber jumlah kapabilitas aktif & versi sistem untuk `GET /api/system/public-overview`.
- **Brankas API BYOK (`byok-api-keys.md`)**: Dipakai bersama oleh Clipper dan Affiliate tanpa konfigurasi ganda; dicek secara read-only di `/affiliate`.
- **Kalender Publikasi (`kalender-dan-excel.md`)**: Menggunakan `Campaign.deadlineAt` sebagai pondasi garis batas deadline pada tahap `M26B`.
- **Panduan Interaktif (`panduan-interaktif-dan-troubleshooter.md`)**: Mendaftarkan pola rute `/affiliate` di `ROUTE_TUTORIALS`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Verifikasi read-only kolom tenggat waktu campaign yang sudah ternormalisasi UTC noon (12:00:00Z)
SELECT id, title, status, deadline_at, updated_at
FROM campaigns
ORDER BY deadline_at IS NULL, deadline_at ASC
LIMIT 20;

# Verifikasi read-only jumlah campaign aktif yang sudah memiliki tenggat waktu vs belum
SELECT
  COUNT(*) AS total_campaigns,
  SUM(CASE WHEN deadline_at IS NOT NULL THEN 1 ELSE 0 END) AS with_deadline,
  SUM(CASE WHEN deadline_at IS NULL THEN 1 ELSE 0 END) AS without_deadline
FROM campaigns;
```

---

## 8. Konfigurasi Environment (Key-Only)

Modul `M26A` tidak menambah variabel `.env` baru dan menggunakan kunci environment standar yang sudah berjalan:

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `PORT` | Ya | Port server Express lokal (default `4000`) |
| `DATABASE_URL` | Ya | Lokasi berkas SQLite WAL lokal |
| `JWT_SECRET` | Ya | Penanda tangan token sesi cookie HttpOnly untuk SSO kedua workspace |
| `BYOK_ENCRYPTION_KEY` | Ya | Kunci 32-byte hex enkripsi AES-256-GCM Brankas API BYOK bersama |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `GET /api/system/public-overview` | Kirim request tanpa cookie sesi | HTTP `200`, lolos `PublicSuiteOverviewSchema`, 2 workspace (`clipper` live, `affiliate` in_development), zero PII/email/secret |
| `FN-02` | `/` (Company Profile) | Buka `/` saat logged-out dan saat logged-in (Remember Me 30 hari) | Tetap menampilkan halaman Company Profile di 3 tema tanpa dipaksa redirect keluar; tombol CTA menyesuaikan status login |
| `FN-03` | `/login?workspace=affiliate` | Buka `/login?workspace=affiliate`, login dengan akun lokal | Otomatis mendarat ke `/affiliate` dan sidebar menampilkan menu Affiliate |
| `FN-04` | `WorkspaceSwitcher.vue` | Klik tombol `Clipper` lalu `Affiliate` lalu `Suite` di 3 tema & viewport `390px` | Pindah mulus antara `/campaigns`, `/affiliate`, dan `/` tanpa logout & tanpa overflow horizontal |
| `FN-05` | `/campaigns` & `/campaigns/:id/studio` | Simpan tanggal tenggat `2026-12-11`, ubah ke `2026-12-20`, lalu hapus | Tersimpan `2026-12-11T12:00:00.000Z`, `2026-12-20T12:00:00.000Z`, lalu `null`; badge `Sisa X hari` tampil akurat |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Akses `/api/system/doctor`, `/storage`, `/cleanup-temp` tanpa login | `requireAuth` middleware | Ditolak dengan HTTP `401 Unauthorized` |
| `EXC-02` | Kirim tanggal kalender mustahil (`2026-02-30` atau teks acak) pada `deadlineAt` | `CampaignDeadlineInputSchema` (Zod) | Ditolak dengan HTTP `422 Unprocessable Entity` |
| `EXC-03` | Pengunjung belum login membuka `/` dan `auth.hydrate()` menerima `401` dari `/api/auth/me` | `apiRequest(..., { silent: true })` | Tidak memunculkan floating error pill TroubleHelperDrawer |
| `EXC-04` | Pengguna mencoba menekan tombol fitur M26C/M26D di `/affiliate` | Desain jujur anti-fake-button | Kartu tahap M26B-M26E bersifat informatif; hanya tautan perangkat aktif (Brankas API, Kalender, Panduan, Clipper) yang interaktif |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Company Profile Suite (`/`)** vs **Panduan Interaktif (`/guide`)** | `/` vs `/guide` | `/` adalah beranda publik & peluncur dua workspace (Clipper vs Affiliate + roadmap suite); `/guide` adalah buku panduan operasional dalam studio (live checklist, 4 workcase, tur per menu, troubleshooter). |
| **Tenggat Waktu Campaign (`Campaign.deadlineAt`)** vs **Jadwal Upload Klip (`Clip.scheduledAt`)** | `/campaigns` & `/studio` vs `/calendar` | `deadlineAt` adalah batas akhir keseluruhan campaign dari pemilik brand; `scheduledAt` adalah tanggal & jam tayang masing-masing klip yang di `M26B` akan dijaga agar tidak melewati `deadlineAt`. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Otomatis**: `apps/api/src/__tests__/m26a.suite-overview-and-deadline.test.ts` (5 tes integrasi + kontrak zero-PII + anti-WIB shift + zero em-dash).
- **Verifikasi Statis**: `npm run typecheck` (`@clip/shared`, `@clip/api`, `@clip/web` `nuxt typecheck`) dan `npm run build` penuh.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-12-06` | `v2.10.0-M26A` | Rilis awal Pilar `M26A`: Company Profile `/`, `GET /api/system/public-overview` zero-PII, Context-Aware Login, Workspace Switcher 1-Klik di 3 tema, Hub Affiliate jujur `/affiliate`, dan Tenggat Waktu Campaign anti-WIB shift. |

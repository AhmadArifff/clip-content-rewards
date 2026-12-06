---
id: "pusat-audit-tim-virtual"
title: "Pusat Audit & Evaluasi Tim Virtual 4 Peran (/audit) untuk Clipper & Affiliate + Auto-Feed Sprint 70/30"
project: "clip-content-rewards"
category: "05-affiliate"
route: "/audit"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["audit", "virtual-team", "scale-iterate-kill", "sprint-70-30", "clipper", "affiliate", "M26E"]
database_tables:
  - "virtual_team_audit_records"
  - "affiliate_video_projects"
  - "clips"
shared_dependencies:
  - "StudioShell.vue"
  - "calendar.vue"
  - "llm-json.adapter.ts"
  - "affiliate-product-parser.service.ts"
  - "system-capability-registry.ts"
cross_menu_links:
  - "generator-video-affiliate-3tier"
  - "kalender-dan-excel"
  - "autopsi-performa-dan-originalitas"
  - "panduan-interaktif-dan-troubleshooter"
---

# Pusat Audit & Evaluasi Tim Virtual 4 Peran (`/audit`, `M26E`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan Pusat Audit & Evaluasi Tim Virtual terpadu (`/audit`) untuk **kedua workspace** (**Clipper Content Rewards** dan **Affiliate Commerce Studio**), menggabungkan 4 peran auditor independen (**Creative & Hook Strategist**, **Editor & Compliance QA**, **Algorithm & Growth Analyst**, dan **Revenue & Sprint Manager**) guna menilai performa berkala (`Pre-Flight`, `H+1`, `H+3`, `H+7`, `H+14`, `H+30`) dan mengetok vonis objektif **`SCALE`**, **`ITERATE`**, atau **`KILL`**.
2. **Alur & Data Kunci**: Data disimpan pada tabel Prisma aditif `virtual_team_audit_records` yang terisolasi per `userId` dan `workspaceType` (`clipper` vs `affiliate`). Evaluasi berjalan **100% deterministik `$0` lokal** membaca sinyal fisik nyata (`briefCompliance`, `audioMixQa` BS.1770, `deadlineAt`, `auditAffiliateOverclaims`, CTR Keranjang, CVR Order, estimasi komisi/CPM), dengan tombol opt-in opsional **Perdalam Ringkasan via AI BYOK**, **Early-Stage Guard** anti-vonis `KILL` prematur di `H+1`, serta 1-klik **Auto-Feed Sprint 7 Hari Berikutnya (70% Exploit / 30% Explore)** untuk Affiliate.
3. **Dampak Nyata**: Menutup lingkaran penuh ekosistem dari produksi -> Kalender Drag & Drop -> pin evaluasi `Audit H+1/H+3/H+7` -> rapat 4 peran -> penggandaan sudut pemenang (5 Exploit + 2 Explore) tanpa membuang token AI maupun menggandakan naskah overclaim berisiko violation.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan Anda memiliki 4 anggota tim agensi di komputer lokal Anda setiap kali video selesai tayang 1 hari, 3 hari, atau 7 hari: Orang 1 menilai daya tarik hook 3 detik, Orang 2 mengecek kelayakan audio & aturan marketplace/brief, Orang 3 membaca grafik views/klik keranjang/order, dan Orang 4 menghitung estimasi uang masuk lalu memberi keputusan tegas: **SCALE** (gandakan), **ITERATE** (perbaiki & uji lagi), atau **KILL** (hentikan). Untuk Affiliate yang menang, 1 klik langsung melahirkan 7 jadwal video minggu berikutnya (5 variasi jurus pemenang + 2 ide segar) di Kalender!

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Pusat Audit & Evaluasi Tim Virtual 4 Peran | route: /audit?workspace=clipper|affiliate | layout: kpi-strip-plus-master-detail
header: breadcrumb: Studio > Tim Audit Virtual | title: Pusat Audit & Evaluasi Tim Virtual (4 Peran) | subtitle: Catat checkpoint H+1/H+3/H+7/H+14/H+30, jalankan rapat 4 peran ($0 atau opt-in AI BYOK), & susun Sprint 70/30 | badge: M26E LIVE ($0)
buttons:
  - secondary | Switcher Clipper Rewards / Affiliate Commerce | #audit-workspace-toggle | Mengganti sumber audit & menyinkronkan sidebar workspace aktif
  - primary | Jalankan Rapat 4 Peran ($0 Lokal) | #btn-run-audit-local | Mengevaluasi 4 peran independen secara deterministik tanpa biaya token AI
  - secondary | Perdalam Ringkasan via AI BYOK (Opsional) | #btn-run-audit-ai | Memanggil maksimal 1 request JSON ringkas ke kunci AI BYOK aktif
  - primary | Susun Sprint 7 Hari Berikutnya (70/30) | #btn-spawn-next-sprint | Mengubah sudut Affiliate terpilih menjadi 5 proyek Exploit + 2 proyek Explore di Kalender
  - secondary | Buka Kalender | #link-audit-calendar | Kembali ke Google Calendar Drag & Drop sesuai workspace aktif
panels:
  - col: top | title: 5 Kartu KPI Ringkasan Audit | kind: kpi-grid | items: Konten Diaudit & Rata-rata Skor, Vonis SCALE, Vonis ITERATE, Vonis KILL, Est. Komisi / Proyeksi Payout CPM | desc: Ringkasan eksekutif berbasis audit terbaru per konten
  - col: left | title: Daftar Konten Siap Audit (Filter Semua / Tayang / Diaudit) | kind: list | items: Badge Platform, Badge Vonis & Skor, Judul Konten, Nama Campaign/Produk, Petunjuk Kualitas Fisik | desc: Pemilih konten terisolasi per workspace
  - col: right | title: Form Checkpoint Berkala + Grid Rapat 4 Peran + Riwayat Evaluasi | kind: card-grid | items: Tahap Pre-Flight/H+1/H+3/H+7/H+14/H+30, Input Views/Retensi/ER atau Klik/Order/GMV, 4 Kartu Peran Independen, Panel Auto-Feed Sprint 70/30, Timeline Riwayat | desc: Meja kerja rapat & keputusan scaling
filters: Workspace (Clipper Rewards / Affiliate Commerce) | Status Konten (Semua / Tayang / Diaudit) | Tahap Checkpoint (Pre-Flight / H+1 / H+3 / H+7 / H+14 / H+30)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Pusat Audit & Evaluasi Tim Virtual 4 Peran (M26E)
actors:
  - id: creator | label: Kreator Clipper / Affiliate | type: person | side: left | role: Pemilik Akun & Pengambil Keputusan Scaling
  - id: auditApi | label: Express Virtual Team Audit API | type: system | side: right | role: Evaluator 4 Peran $0/AI, Early-Stage Guard, & Sprint 70/30 Spawner
usecases:
  - id: UC-01 | label: Buka Audit dari Pin Kalender H+1/H+3/H+7 | summary: Kreator mengklik pin Audit pada /calendar dan langsung diarahkan ke konten & tahap checkpoint terkait di /audit
  - id: UC-02 | label: Catat Metrik Checkpoint & Jalankan Rapat 4 Peran ($0) | summary: Sistem menilai Creative, Editor/QA, Growth, dan Revenue berbasis bukti fisik + metrik aktual tanpa token AI
  - id: UC-03 | label: Perdalam Ringkasan Rapat via AI BYOK (Opsional) | summary: Kreator menekan tombol opt-in AI untuk menyusun ringkasan eksekutif maksimal 1 panggilan LLM ringkas
  - id: UC-04 | label: Auto-Feed Sprint 7 Hari Berikutnya (70/30 Affiliate) | summary: Sistem membuat 5 proyek Exploit sudut pemenang + 2 proyek Explore baru langsung terjadwal di Kalender Affiliate
  - id: UC-05 | label: Bandingkan Riwayat Checkpoint & Isolasi Workspace | summary: Kreator meninjau perkembangan H+1 -> H+3 -> H+7 serta berpindah bersih antara audit Clipper dan Affiliate
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-02 -> auditApi
  - UC-03 -> auditApi
  - UC-04 -> auditApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Rapat 4 Peran dari Pin Kalender)**:
  - *Pre-Condition*: User telah memiliki minimal 1 klip Clipper atau proyek video Affiliate dan membuka `/audit` (atau mengklik pin `Audit H+1/H+3/H+7` di `/calendar`).
  - *Post-Condition*: Catatan audit tersimpan di `virtual_team_audit_records` lengkap dengan skor 4 peran, CTR/CVR/estimasi komisi atau proyeksi CPM, serta vonis `SCALE`/`ITERATE`/`KILL` dengan Early-Stage Guard aktif untuk `Pre-Flight`/`H+1`.
- **UC-04 (Auto-Feed Sprint 70/30)**:
  - *Pre-Condition*: Audit milik workspace `affiliate` dan naskah sumber lolos pemeriksaan `auditAffiliateOverclaims()` (bukan `high_risk`).
  - *Post-Condition*: 7 proyek baru (`5` Exploit sudut juara + `2` Explore sudut baru) tersimpan di `affiliate_video_projects` dengan status `scheduled` dan otomatis tampil di `/calendar?workspace=affiliate`.

### 2B. Diagram Alur Proses (Mermaid)

```mermaid
flowchart TD
  A["Pin Audit H+1/H+3/H+7 di /calendar atau Sidebar /audit"] --> B["GET /api/audit/overview?workspace=clipper|affiliate"]
  B --> C["Isi Metrik Checkpoint & Klik Jalankan Rapat 4 Peran ($0)"]
  C --> D["Audit 4 Peran Independen: Creative + Editor/QA + Growth + Revenue"]
  D --> E{"Pre-Flight / H+1 atau High-Risk Compliance?"}
  E -- "High-Risk Compliance" --> F["Tahan SCALE -> Vonis ITERATE/KILL + Peringatan Perbaikan"]
  E -- "Early Stage H+1 Aman" --> G["Early-Stage Guard -> Cegah KILL Prematur"]
  E -- "Matang H+3/H+7+" --> H["Vonis Tegas SCALE / ITERATE / KILL"]
  F --> I["Simpan ke virtual_team_audit_records"]
  G --> I
  H --> I
  I --> J{"Klik Spawn Sprint 70/30 (Affiliate)?"}
  J -- "Naskah High-Risk" --> K["Tolak HTTP 400 AUDIT_SPAWN_COMPLIANCE_BLOCKED"]
  J -- "Naskah Aman" --> L["Buat 5 Exploit + 2 Explore di affiliate_video_projects -> /calendar?workspace=affiliate"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database** | `apps/api/prisma/schema.prisma` | Model aditif `VirtualTeamAuditRecord` (`virtual_team_audit_records`) + relasi `User.virtualAudits` |
| **Shared Contracts** | `packages/shared/src/index.ts` | Skema Zod `AuditCheckpointStageSchema`, `AuditVerdictSchema`, `VirtualTeamRoleCardSchema`, `RunVirtualTeamAuditInputSchema`, `SpawnNextSprintFromAuditInputSchema` |
| **Audit Engine Service** | `apps/api/src/services/virtual-team-audit.service.ts` | Evaluasi 4 peran deterministik `$0` (Clipper & Affiliate), Early-Stage Guard, opt-in AI BYOK, deteksi tren antar checkpoint, & `spawnNextSprintFromAudit()` 70/30 |
| **Controller & Routes** | `apps/api/src/controllers/audit.controller.ts`, `apps/api/src/routes/audit.routes.ts`, `apps/api/src/app.ts` | Endpoint auth-guarded `/api/audit/overview`, `/api/audit/evaluate`, `/api/audit/:id/spawn-next-sprint`, & `DELETE /api/audit/:id` |
| **Registry & Public Suite** | `apps/api/src/services/system-capability-registry.ts`, `apps/api/src/services/public-suite.service.ts` | Versi `v2.14.0-M26E`, kapabilitas `virtual_team_audit_hub: supported`, kedua workspace LIVE pada Company Profile `/` |
| **Frontend UI & Guide** | `apps/web/pages/audit/index.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/pages/calendar.vue`, `apps/web/data/studio-guides.ts`, `apps/web/composables/useThemeCopy.ts` | Meja rapat `/audit` 3 tema, navigasi sidebar di kedua workspace, klik pin kalender langsung ke `/audit`, Workcase 5 & tutorial `/audit` di `/guide` |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/audit/overview` | Wajib Cookie | `?workspace=clipper\|affiliate` | `200 OK` `{ workspaceType, summary, entities[], records[] }` terisolasi |
| `POST /api/audit/evaluate` | Wajib Cookie | `RunVirtualTeamAuditInput` | `201 Created` catatan audit 4 peran + CTR/CVR/estimasi payout / `422` bila angka negatif |
| `POST /api/audit/:id/spawn-next-sprint` | Wajib Cookie | `{ startDate?, defaultSlot? }` | `201 Created` `{ createdCount: 7, exploitCount: 5, exploreCount: 2, projects[] }` / `400 AUDIT_SPAWN_COMPLIANCE_BLOCKED` / `400 AUDIT_SPAWN_AFFILIATE_ONLY` |
| `DELETE /api/audit/:id` | Wajib Cookie | - | `200 OK` `{ deletedId }` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Isolasi Ownership & Workspace 100%**: Seluruh query memfilter ketat `userId = req.user.sub` dan `workspaceType`; klip Clipper tidak pernah tampil pada `/audit?workspace=affiliate` dan sebaliknya.
2. **Early-Stage Guard Anti-KILL Prematur**: Konten pada tahap `pre_flight` atau `h1` tidak pernah divonis `KILL` selama lolos kepatuhan dasar, agar algoritma distribusi tetap diberi ruang minimal 72 jam (`H+3`).
3. **Compliance Blocker saat Scaling (`AUDIT_SPAWN_COMPLIANCE_BLOCKED`)**: Mencegah penggandaan 7 proyek baru dari naskah Affiliate yang masih mengandung klaim BPOM/medis palsu atau penyebutan marketplace kompetitor.
4. **Zero-Token Default (`$0`)**: Membuka `/audit`, mencatat checkpoint, menghitung 4 peran, dan men-spawn Sprint 70/30 memakan `0` token AI; panggilan AI BYOK hanya berjalan jika user secara sadar menekan tombol opt-in **Perdalam Ringkasan via AI BYOK**.
5. **Rumus Finansial & Rasio Transparan**: CTR dan CVR terlindung dari pembagian nol (`0%` jika penyebut `0`, di-clamp `<= 100%`), estimasi komisi dihitung langsung dari `GMV x commissionPct` atau `ordersCount x komisi/order`, dan proyeksi CPM Clipper mencantumkan kurs eksplisit `Rp16.000/USD`.

---

## 6. Ketergantungan Lintas Modul

- **Kalender Timeline Drag & Drop (`kalender-dan-excel.md`)**: Pin `Audit H+1/H+3/H+7` langsung mengarah ke `/audit?workspace=...&entityId=...&stage=...`, sedangkan hasil **Spawn Sprint 70/30** langsung muncul di `/calendar?workspace=affiliate`.
- **Studio Affiliate 3-Tier (`generator-video-affiliate-3tier.md`)**: Sumber proyek & telemetri compliance/BS.1770 untuk audit Affiliate serta tujuan render proyek hasil Spawn Sprint 70/30.
- **Autopsi & Clip Inspector (`autopsi-performa-dan-originalitas.md`)**: Sumber prefill `ClipPerformanceLog`, skor viral, kepatuhan brief, dan `audioMixQa` BS.1770 untuk audit Clipper.
- **Panduan Interaktif (`/guide`) (`panduan-interaktif-dan-troubleshooter.md`)**: Menyediakan Alur 5 (Affiliate -> Sprint -> Audit), tur rute `/audit`, dan solusi otomatis kode `AFFILIATE_COMPLIANCE_BLOCKED`, `AUDIT_SPAWN_COMPLIANCE_BLOCKED`, & `AFFILIATE_TIER3_HARDWARE_OR_COST_GATE`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek catatan audit terbaru lintas workspace beserta vonis & jumlah sprint lahir (read-only)
SELECT id, workspace_type, entity_title, checkpoint_stage, views, product_clicks, orders_count, overall_score, verdict, spawned_sprint_count, updated_at
FROM virtual_team_audit_records
ORDER BY updated_at DESC
LIMIT 20;

# Distribusi vonis SCALE / ITERATE / KILL per workspace (read-only)
SELECT workspace_type, verdict, COUNT(*) AS total, ROUND(AVG(overall_score), 1) AS avg_score
FROM virtual_team_audit_records
GROUP BY workspace_type, verdict;
```

---

## 8. Konfigurasi Environment (Key-Only)

Modul `M26E` berjalan 100% lokal `$0` tanpa variabel tambahan baru:

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `virtual_team_audit_records` |
| `BYOK_ENCRYPTION_KEY` | Opsional | Hanya dipakai bila user secara eksplisit menekan tombol *Perdalam Ringkasan via AI BYOK* |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/audit?workspace=affiliate` (`POST /api/audit/evaluate`) | Jalankan audit `H+1` dengan `views=150, productClicks=5` pada proyek bersih | 4 peran lengkap dihasilkan `$0`, Early-Stage Guard aktif sehingga vonis bukan `KILL` |
| `FN-02` | `/audit?workspace=affiliate` (`POST /api/audit/evaluate` + `spawn-next-sprint`) | Jalankan audit `H+7` dengan `views=12000, clicks=520, orders=24, gmv=2136000` lalu klik **Susun Sprint 7 Hari Berikutnya** | Vonis `SCALE`, CTR `4.33%`, CVR `4.62%`, komisi `Rp256.320`, 7 proyek baru (`5` Exploit + `2` Explore) langsung muncul di `/calendar?workspace=affiliate` |
| `FN-03` | `/audit?workspace=clipper` (`POST /api/audit/evaluate`) | Jalankan audit `H+3` pada klip brief `PASS` dengan `views=18000, ER=6.2%, CPM=$1.5` | Vonis `SCALE`, proyeksi payout `Rp432.000`, 4 peran lengkap |
| `FN-04` | Hapus Catatan Audit (`DELETE /api/audit/:id`) | Klik ikon hapus pada catatan audit terpilih | Catatan terhapus dari DB dan KPI ringkasan langsung terbarui |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Panggil `spawn-next-sprint` pada proyek Affiliate ber-overclaim `high_risk` | Compliance Guard `virtualTeamAuditService` | Ditolak HTTP `400 AUDIT_SPAWN_COMPLIANCE_BLOCKED` |
| `EXC-02` | Panggil `spawn-next-sprint` pada catatan audit milik workspace `clipper` | Workspace Guard `virtualTeamAuditService` | Ditolak HTTP `400 AUDIT_SPAWN_AFFILIATE_ONLY` |
| `EXC-03` | Kirim nilai metrik negatif (`views: -50`) | Validasi Zod `RunVirtualTeamAuditInputSchema` | Ditolak HTTP `422` sebelum menyentuh DB |
| `EXC-04` | Akses `/api/audit/*` tanpa cookie sesi | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Pusat Audit Tim Virtual (`/audit`)** vs **Tab Autopsi Klip (`/clips/:clipId`)** | `/audit` vs `/clips/:clipId` | Tab Autopsi di Clip Inspector khusus membedah 1 klip Clipper secara mendalam (Screenshot Vision + CSV YouTube + Payout Gate brief); `/audit` adalah meja komando lintas-konten 4 peran independen untuk **Clipper** dan **Affiliate** yang langsung terhubung ke Pin Kalender & Auto-Feed Sprint 70/30. |
| **Auto-Feed Sprint 70/30 (`/audit`)** vs **Auto-Generate Sprint 7 Hari (`/affiliate/studio`)** | `/audit` vs `/affiliate/studio` | Studio Affiliate membuat sprint awal 7 sudut seimbang (Hari 1-7) untuk produk baru; Auto-Feed Sprint di `/audit` memproduksi sprint putaran berikutnya berbasis data pemenang (5 Exploit sudut juara + 2 Explore sudut segar). |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M26E`**: `apps/api/src/__tests__/m26e.virtual-team-audit-hub.test.ts` (4 blok uji otomatis lengkap: auth 401 & validasi 422, Rapat 4 Peran Affiliate + Early-Stage Guard + SCALE H+7 + Spawn Sprint 70/30 + Compliance Guard 400, Rapat 4 Peran Clipper + isolasi penuh Clipper vs Affiliate + hapus audit, serta Registry `v2.14.0-M26E`, 2 workspace LIVE pada `/api/system/public-overview`, & zero em-dash).

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-12-06` | `v2.14.0-M26E` | Rilis final rangkaian `M26`: Model Prisma aditif `VirtualTeamAuditRecord`, mesin evaluasi Tim Virtual 4 Peran (`virtual-team-audit.service.ts`) untuk Clipper & Affiliate (`$0` + opt-in AI BYOK), Early-Stage Guard, Compliance Guard & Auto-Feed Sprint 70/30, halaman `/audit` 3 tema, tautan pin kalender `Audit H+1/H+3/H+7 -> /audit`, pembaruan `/guide` (Alur 5 + 2 kode troubleshooting baru), dan status LIVE penuh untuk kedua workspace di Company Profile `/`. |

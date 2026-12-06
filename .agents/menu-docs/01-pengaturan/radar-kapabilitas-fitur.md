---
id: "radar-kapabilitas-fitur"
title: "Brief Capability Guard & Radar Kapabilitas Fitur Self-Evolving"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/capabilities"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "c1f05bc"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["capability-guard", "feature-insights", "self-evolving", "brief-audit", "roadmap"]
database_tables:
  - "campaign_briefs"
  - "system_feature_insights"
shared_dependencies:
  - "system-capability-registry.ts"
  - "brief-capability-guard.service.ts"
  - "BriefCapabilityGuardCard.vue"
  - "StudioShell.vue"
cross_menu_links:
  - "campaign-dan-brief"
  - "semantic-music-studio"
  - "panduan-interaktif-dan-troubleshooter"
---

# Brief Capability Guard & Radar Kapabilitas Fitur Self-Evolving

> **Informasi Modul**: Route: `/capabilities` & `/campaigns/:id/studio` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Standar: **`V3`** | Terakhir Diperbarui: **2026-12-06**

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Memeriksa otomatis setiap dokumen brief campaign baru (`.pdf`, `.docx`, `.doc`, `.txt`, atau paste teks) terhadap katalog fitur aktual aplikasi (**`v2.9.0-M25C`**, 18 modul terindeks) agar kreator langsung tahu sebelum produksi apakah seluruh syarat brief sudah terakomodir atau ada risiko gagal payout.
2. **Alur & Mesin Utama**: `system-capability-registry.ts` mengindeks modul nyata dari `.agents/menu-docs/README.md` + manifest kemampuan engine, lalu `brief-capability-guard.service.ts` menghitung **Skor Kesiapan Sistem (0-100%)** dan mendeduplikasi setiap temuan celah (`gap`/`partial`) ke tabel `system_feature_insights` (`demandCount` lintas campaign).
3. **Dampak Nyata**: Sistem terus berevolusi secara terarah dari versi ke versi berdasarkan kebutuhan nyata brief Content Rewards di lapangan, lengkap dengan menu manajemen backlog `/capabilities`, badge notifikasi live di sidebar, dan ekspor 1-klik **Blueprint Upgrade Milestone (Markdown)**.

> [!NOTE] **Penjelasan Bahasa Awam**
> Anggap menu ini sebagai **detektor kecocokan antara permintaan klien (brief) dengan peralatan bengkel kita**. Begitu Anda mengunggah dokumen brief baru, sistem langsung mencocokkannya dengan kemampuan aplikasi saat ini. Jika ada syarat khusus (misal meminta impor langsung dari tautan Dropbox atau ekspor 60 FPS) yang belum ada, sistem langsung memberi peringatan di awal dan mencatatnya ke daftar *wishlist* `/capabilities` lengkap dengan hitungan berapa campaign yang meminta fitur tersebut.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Radar Kapabilitas Sistem & Backlog Insight Fitur | route: /capabilities | layout: single
header: breadcrumb: Pengaturan > Radar Fitur | title: Radar Kapabilitas Sistem & Backlog Insight Fitur | subtitle: Pantau kesesuaian fitur lokal terhadap brief baru, kelola prioritas celah lintas campaign, dan ekspor blueprint upgrade | badge: v2.9.0-M25C (18 Modul)
cards:
  - Versi & Modul Terindeks | v2.9.0-M25C / 18 Modul | emerald | Membaca langsung .agents/menu-docs/README.md dan manifest engine
  - Temuan Terbuka (Discovered) | Dinamis | amber | Jumlah celah fitur baru dari brief yang belum dijadwalkan
  - Prioritas Kritis | Dinamis | rose | Temuan berdampak langsung pada risiko pencairan payout
  - Sudah Dirilis (Shipped) | Dinamis | emerald | Fitur yang awalnya celah lalu berhasil dibangun di milestone baru
filters: Cari Judul/Kode Insight (text) | Status (select: Semua/Temuan Baru/Masuk Rencana/Sedang Dibangun/Sudah Dirilis) | Kategori (select)
buttons:
  - primary | Ekspor Blueprint Upgrade | #btn-export-blueprint | Menghasilkan draf Markdown prioritas milestone siap salin
  - secondary | Tambah Insight Manual | #btn-add-insight | Membuka form penambahan kebutuhan fitur baru secara manual
  - secondary | Segarkan Indeks Docs | #btn-refresh-registry | Memuat ulang snapshot indeks .agents/menu-docs/README.md tanpa restart server
panels:
  - col: full | title: Daftar Backlog Insight Fitur (Terurut Prioritas & Demand) | kind: list | items: Badge Severity, Demand Count Lintas Campaign, Tautan Campaign Asal (anti dead-link), Status Dropdown, Target Milestone & Catatan | desc: Mengelola evolusi fitur berdasarkan kebutuhan lapangan
  - col: full | title: Katalog Kemampuan Engine Aktual (Supported / Partial / Gap) | kind: grid | items: Daftar EngineCapabilitySpec v2.9.0-M25C | desc: Transparansi penuh kemampuan nyata sistem saat ini
form: Kode Unik (text, wajib) | Judul Fitur (text, wajib) | Kategori (select) | Tingkat Dampak (select) | Ringkasan Celah (textarea) | Solusi Usulan (textarea)
toasts:
  - success | "Status insight diperbarui dan badge sidebar disinkronkan." | Muncul setelah PATCH 200 + event clipstudio:capabilities-updated
  - error | "Kode kapabilitas tersebut sudah tercatat di Radar Fitur." | HTTP 409 | TS-02
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Brief Capability Guard & Radar Kapabilitas Fitur (/capabilities)
actors:
  - id: creator | label: Kreator / Product Owner | type: person | side: left | role: Pengaudit Brief & Kurator Backlog
  - id: docsfs | label: Indeks .agents/menu-docs & Manifest | type: system | side: right | role: Ground-Truth Kemampuan Sistem
  - id: sqlite | label: SQLite (campaign_briefs & insights) | type: system | side: right | role: Penyimpanan Audit & Demand Count
usecases:
  - id: UC-01 | label: Audit Kesiapan Sistem Saat Upload Brief | summary: Menghitung skor kesiapan 0-100% dan mendeteksi syarat brief yang didukung, parsial, atau belum tersedia
  - id: UC-02 | label: Auto-Upsert Celah Fitur Anti-Inflasi | summary: Menggabungkan temuan celah yang sama lintas campaign dengan deduplikasi campaignId
  - id: UC-03 | label: Kurasi Status Backlog & Tambah Insight Manual | summary: Mengubah status Temuan Baru -> Direncanakan -> Dirilis tanpa ditimpa ulang pemindaian berikutnya
  - id: UC-04 | label: Ekspor Blueprint Upgrade Milestone (Markdown) | summary: Menyusun dokumen ringkas prioritas pengembangan versi berikutnya berdasarkan demand tertinggi
links:
  - creator -> UC-01
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -.include.-> UC-02
  - UC-01 -> docsfs : Baca README.md & ENGINE_CAPABILITY_MANIFEST
  - UC-02 -> sqlite : Upsert unik (user_id, capability_key)
  - UC-03 -> sqlite : Update status/target_milestone/user_notes
  - UC-04 -> sqlite : Select backlog terbuka urut severity & demand_count
```

### 2B. Tabel Use Case Scenario (Bahasa Awam)

| ID | Aktor | Kondisi Awal (Pre-Condition) | Alur Utama (Aksi -> Respon Sistem) | Alur Alternatif | Kondisi Akhir (Post-Condition) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Kreator | Mengunggah atau menempel teks brief di `/campaigns/:id/studio`. | 1. Parser selesai mengekstrak `BriefRulebook`.<br>2. Sistem otomatis membandingkan teks brief terhadap manifest `v2.9.0-M25C` + indeks 18 menu.<br>3. Kartu Perisai tampil di bawah Rulebook menampilkan Skor Kesiapan & daftar `SIAP`/`PARSIAL`/`CELAH`. | Jika brief berupa PDF scan terlalu pendek (`< 30` karakter), audit memberi peringatan baca manual agar tidak salah menyimpulkan. | `campaign_briefs.capability_audit_json` tersimpan dan tampil di Studio. |
| **UC-02** | Sistem | Ditemukan poin `gap` atau `partial` dari UC-01. | 1. Sistem mengecek apakah `(userId, capabilityKey)` sudah ada di `system_feature_insights`.<br>2. Jika sudah ada, `sourceCampaigns` dideduplikasi per `campaignId` dan status kurasi user tetap dilestarikan. | Jika suatu kapabilitas kini sudah `shipped` di manifest baru (misal TTS M24C atau SFX M25A), insight terkait otomatis disinkronkan ke status `shipped`. | `demand_count` selalu mencerminkan jumlah campaign unik yang meminta fitur itu. |
| **UC-03** | Kreator | Membuka menu `/capabilities`. | 1. Menyaring daftar temuan, mengubah status ke `Masuk Rencana` + mengisi target milestone, atau menambah insight manual.<br>2. Sidebar langsung memperbarui angka badge notifikasi lewat event `clipstudio:capabilities-updated`. | Menambah insight manual dengan `capabilityKey` yang sudah dipakai ditolak `409 INSIGHT_ALREADY_EXISTS`. | Backlog terkurasi rapi dan tersimpan di SQLite. |
| **UC-04** | Kreator | Ingin merencanakan versi upgrade berikutnya. | 1. Klik **Ekspor Blueprint Upgrade** (`POST /api/capabilities/export-blueprint`).<br>2. Layar menampilkan kotak Markdown siap salin berisi daftar fitur prioritas beserta cuplikan bukti brief. | Jika semua fitur sudah `shipped`, blueprint menyatakan seluruh kapabilitas terpantau sudah terpenuhi. | Blueprint Markdown siap dipakai sebagai dasar Review Task milestone baru. |

### 2C. Diagram Alir Proses (`Mermaid`)

```mermaid
graph TD
  A["Upload / Paste Brief Campaign"] --> B["Parse BriefRulebook (M5)"]
  B --> C["Load Indeks .agents/menu-docs (18 Modul) + Engine Manifest v2.9.0-M25C"]
  C --> D["Brief Capability Guard (Deterministik + Opsional BYOK AI)"]
  D --> E["Simpan capability_audit_json + Tampil Kartu Perisai"]
  D --> F["Auto-Upsert Gap/Partial ke system_feature_insights"]
  F --> G["Kelola Backlog & Ekspor Blueprint di /capabilities"]
```

### 2D. Peta Komponen Arsitektur
- **Frontend Pages & Components**: `apps/web/pages/capabilities/index.vue`, `apps/web/components/studio/BriefCapabilityGuardCard.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/pages/campaigns/[id]/studio.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`BriefCapabilityAuditSchema`, `BriefCapabilityFindingSchema`, `CreateFeatureInsightInputSchema`, `UpdateFeatureInsightInputSchema`)
- **Backend Routes & Controller**: `apps/api/src/routes/capability.routes.ts`, `apps/api/src/controllers/capability.controller.ts`, `apps/api/src/routes/campaign.routes.ts`
- **Backend Services**: `apps/api/src/services/system-capability-registry.ts`, `apps/api/src/services/ai/brief-capability-guard.service.ts`, `apps/api/src/services/capability-insight.service.ts`, `apps/api/src/services/campaign.service.ts`

---

## 3. Matriks Basis Data & Prasyarat `.env` (Key-Only)

### 3A. Matriks Tabel & Kolom DB

| Tabel Prisma / Berkas | Kolom / Sumber Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `campaign_briefs` | `capability_audit_json` | `UPDATE` / `SELECT` | **Core Flow** | Menyimpan hasil audit kesiapan terbaru per brief campaign |
| `system_feature_insights` | `capability_key`, `severity`, `status`, `demand_count`, `source_campaigns_json`, `target_milestone`, `shipped_version`, `user_notes` | `UPSERT` / `UPDATE` / `DELETE` | **Core Flow** | Unique `(user_id, capability_key)` agar kebutuhan lintas campaign teragregasi bersih |
| `campaigns` | `id` | `SELECT` | **Anti Dead-Link** | Memverifikasi `campaignExists` saat menampilkan tautan campaign sumber pada kartu insight |
| `.agents/menu-docs/README.md` | Tabel 18 modul & frontmatter tiap `.md` | `READ` | **Registry Index** | Sumber fakta daftar modul aktif aplikasi (dapat di-refresh via tombol UI) |

### 3B. Prasyarat `.env` & Infrastruktur (Key-Only, Zero Value)

| Nama Variabel `.env` | Lokasi | Fungsi | Rahasia? |
| :--- | :--- | :--- | :---: |
| `DATABASE_URL` | `.env` (root) | Lokasi file SQLite penyimpan `system_feature_insights` & `campaign_briefs`. | Tidak |
| `JWT_SECRET` | `.env` (root) | Autentikasi `requireAuth` seluruh endpoint `/api/capabilities/*`. | **Ya (Key-Only)** |

---

## 4. Aturan Bisnis, Kontrak API & Keamanan Per-Menu

### 4A. Aturan Main (Bahasa Awam) & Logika Kunci
1. **Zero Hallucination Grounding**: Evaluasi kapabilitas utama dijalankan secara deterministik berbasis fakta manifest engine (`v2.9.0-M25C`) + indeks nyata `.agents/menu-docs/`; tahap BYOK AI bersifat opsional dan dilarang menduplikasi `capabilityKey` eksisting.
2. **Anti-Inflasi `demandCount`**: Jika campaign yang sama memindai ulang brief 5 kali, `source_campaigns_json` dideduplikasi berdasarkan `campaignId` sehingga `demandCount` tetap mencerminkan jumlah campaign unik.
3. **Pelestarian Kurasi Pengguna**: Pemindaian brief baru tidak pernah menimpa balik status insight yang sudah dikurasi pengguna (`planned`, `in_progress`, `shipped`).
4. **Anti Dead-Link Campaign Terhapus**: Jika campaign asal sudah dihapus, API menyertakan flag `campaignExists: false` sehingga UI menampilkan label arsip alih-alih tautan rusak `404`.

### 4B. Kontrak Payload API

| Endpoint | Method | Contoh Request / Query | Contoh Response (`200 / 201`) |
| :--- | :---: | :--- | :--- |
| `/api/capabilities/overview` | `GET` | `?refreshDocs=true` | `{ "success": true, "data": { "snapshot": { "systemVersion": "v2.9.0-M25C", "docsIndexedCount": 18 }, "insights": [...] } }` |
| `/api/capabilities/alert-summary` | `GET` | *(cookie sesi)* | `{ "success": true, "data": { "criticalCount": 0, "openDiscoveredCount": 1 } }` |
| `/api/capabilities/insights/:id` | `PATCH` | `{ "status": "planned", "targetMilestone": "M26", "userNotes": "Prioritas kuartal ini" }` | `200 OK` objek insight terbaru |
| `/api/capabilities/export-blueprint` | `POST` | `{ "includeStatuses": ["discovered", "planned"] }` | `200 OK` `{ "markdown": "# Blueprint Upgrade...", "includedCount": 2 }` |

### 4C. Keamanan & Privasi Per-Menu
- Seluruh endpoint `/api/capabilities/*` dilindungi `requireAuth` dan memfilter kepemilikan `userId`.
- Pembacaan `.agents/menu-docs/README.md` murni read-only terhadap path root proyek tervalidasi (tidak menerima input path dari user).

---

## 5. Kendala Lapangan (5A Edge Cases) & Runbook Troubleshooting (5B)

### 5A. Tabel Edge Cases Lapangan

| Kendala Lapangan | Dampak Awam | Respon Sistem | Mekanisme Teknis |
| :--- | :--- | :--- | :--- |
| Brief diunggah tanpa API Key BYOK aktif | Audit kapabilitas gagal atau kosong | Audit tetap berjalan 100% gratis untuk seluruh aturan utama | Layer deterministik lokal `auditBriefCapabilities()` menganalisis EN & ID tanpa perlu LLM. |
| Pemindaian ulang brief pada campaign yang sama | `demandCount` membengkak palsu | Hitungan permintaan tetap akurat per campaign unik | Deduplikasi `sourceCampaigns` berdasarkan `campaignId`. |
| Insight manual memakai kode yang sudah ada | Error bentrok database mentah di layar | Sistem menolak dengan pesan Bahasa Indonesia ramah | Cek unique `(userId, capabilityKey)` -> kembalikan `409 INSIGHT_ALREADY_EXISTS`. |
| Campaign lama (sebelum M23A) belum punya audit | Kartu tampil kosong atau error | Muncul tombol 1-klik **Pindai Kesiapan Brief** | `POST /api/campaigns/:id/brief/audit-capabilities` menghitung & menyimpan `capability_audit_json` on-demand. |

### 5B. Runbook Troubleshooting (`runbook`)

```runbook
menu: Brief Capability Guard & Radar Kapabilitas Fitur | owner: AhmadArifff | escalate: AhmadArifff
- id: TS-01 | gejala: Jumlah modul terindeks di /capabilities tidak sesuai daftar menu terbaru | kode: DOCS_INDEX_STALE | dampak: rendah
  cek: log: output GET /api/capabilities/overview?refreshDocs=true | file: apps/api/src/services/system-capability-registry.ts
  sql: SELECT capability_key, status, demand_count, shipped_version FROM system_feature_insights ORDER BY demand_count DESC LIMIT 20
  penyebab: Cache in-memory cachedSnapshot masih menyimpan hasil bacaan README.md sebelum pembaruan file
  solusi: Klik tombol Segarkan Indeks Docs di halaman /capabilities atau muat ulang dengan parameter refreshDocs=true
  terkait: UC-01, FN-01
- id: TS-02 | gejala: Gagal menambah insight manual dengan status HTTP 409 | kode: INSIGHT_ALREADY_EXISTS | dampak: rendah
  cek: log: response HTTP 409 di Network tab | file: apps/api/src/services/capability-insight.service.ts
  sql: SELECT id, capability_key, title, status, demand_count FROM system_feature_insights WHERE user_id = ? AND capability_key = ?
  penyebab: Kode capability_key sudah tercatat sebelumnya oleh audit otomatis atau input manual terdahulu
  solusi: Cari kode tersebut di kotak pencarian /capabilities lalu perbarui status atau catatannya secara langsung
  terkait: UC-03, FN-03
```

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Upload brief musik live & cek manifest terbaru | Brief Mumford & Sons x Chris Stapleton | Kartu Perisai menampilkan poin M23B sudah `SIAP` dan menyorot sisa celah nyata (misal Dropbox) | `capability_audit_json` terisi & hanya `gap`/`partial` masuk `system_feature_insights` |
| `TC-02` | Scan ulang + campaign ke-2 | Klik *Pindai Ulang* lalu unggah brief ke-2 | `demandCount` tetap 1 saat scan ulang, naik ke 2 di campaign ke-2 | Status `planned` tetap lestari |
| `TC-03` | Ekspor Blueprint & CRUD Manual | Tambah insight manual + klik *Ekspor Blueprint* | Kotak Markdown siap salin muncul memuat prioritas tertinggi | HTTP `201`, duplikat `409`, `DELETE` `200` |

---

## 7. Panduan Tanya-Jawab Cepat (Executive & User Q&A)

1. **Apakah temuan celah fitur memblokir saya untuk tetap mengedit dan merender video?**
   Tidak. Perisai Kapabilitas bersifat peringatan informatif (*advisory*) agar Anda mengetahui risiko payout sebelum produksi dan bisa menjadwalkan upgrade fitur di versi berikutnya.
2. **Dari mana Radar Fitur mengetahui fitur apa saja yang sudah selesai dibangun?**
   Dari dua sumber nyata: (1) indeks tabel aktual `.agents/menu-docs/README.md` (18 modul) dan (2) manifest kemampuan engine `ENGINE_CAPABILITY_MANIFEST` pada `system-capability-registry.ts` (saat ini `v2.9.0-M25C`).
3. **Kenapa insight tertentu otomatis berubah status menjadi `Sudah Dirilis (Shipped)`?**
   Setiap kali milestone baru dirilis (misal M23B Music Live, M24C Voiceover TTS, M25A SFX Engine, M25B Retake & Audio QA, M25C Guide), manifest memperbarui status kapabilitasnya menjadi `supported` sehingga insight lama otomatis ditandai tuntas.

---

## 8. Riwayat Perubahan & Komitmen Tim (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :---: | :--- | :---: | :--- |
| 2026-11-29 | `HEAD` | AhmadArifff | **M23A** | Implementasi `system-capability-registry`, `brief-capability-guard`, `capability-insight` API, kartu guard Studio Campaign, dan halaman menu `/capabilities` 3 tema. |
| 2026-11-29 | `HEAD` | AhmadArifff | **M23B** | Upgrade manifest `v2.3.0-M23B` (dukungan Instagram Reels, Live Audio Lock, Energy Peaks, Lowercase Text, Payout Gate) + auto-shipped insights. |
| 2026-11-30 | `d78de62` | AhmadArifff | **M24A-C** | Upgrade manifest `v2.4.0` -> `v2.6.0-M24C` (Sound-Only Music Studio router 1-klik + menutup celah `ai_voiceover_dubbing_tts` menjadi `supported`). |
| 2026-12-06 | `c1f05bc` | AhmadArifff | **M25A-C** | Upgrade manifest ke **`v2.9.0-M25C`** (menambahkan `smart_transition_sfx_engine`, `retake_mistake_cutter_and_audio_qa`, & `in_app_interactive_guide`; 18 modul terindeks). |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / API Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Berkas Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Kartu Perisai Kapabilitas Brief**<br>`apps/web/components/studio/BriefCapabilityGuardCard.vue` | `apiRequest('/api/campaigns/:id/brief/audit-capabilities')` | `POST /api/campaigns/:id/brief/audit-capabilities` | `campaignController.auditBriefCapabilities` -> `campaignService.reAuditBriefCapabilities` -> `auditBriefCapabilities` | `campaign_briefs` (`UPDATE`), `system_feature_insights` (`UPSERT`) |
| **2** | **Menu Radar Fitur & Backlog**<br>`apps/web/pages/capabilities/index.vue` | `apiRequest('/api/capabilities/overview')` | `GET /api/capabilities/overview` | `capabilityController.overview` -> `capabilityInsightService.getOverview` | `system_feature_insights` (`SELECT`), `.agents/menu-docs/README.md` (`READ`) |
| **3** | **Ubah Status / Target Milestone**<br>`apps/web/pages/capabilities/index.vue` | `apiRequest('/api/capabilities/insights/:id')` | `PATCH /api/capabilities/insights/:id` | `capabilityController.updateInsight` -> `capabilityInsightService.updateInsight` | `system_feature_insights` (`UPDATE`) |
| **4** | **Ekspor Blueprint Upgrade**<br>`apps/web/pages/capabilities/index.vue` | `apiRequest('/api/capabilities/export-blueprint')` | `POST /api/capabilities/export-blueprint` | `capabilityController.exportBlueprint` -> `capabilityInsightService.exportMilestoneBlueprint` | `system_feature_insights` (`SELECT`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Audit Otomatis Brief & Pengelolaan Backlog
- **Kondisi Awal di Layar:** Halaman `/campaigns/:id/studio` pada campaign baru.
- **Langkah Uji:** Tempel teks brief berisi kebutuhan tautan Dropbox & 60 FPS -> klik **`Ekstrak Aturan Brief Otomatis`** -> amati kartu **Perisai Kapabilitas Sistem** -> klik **`Kelola di Radar Fitur`** -> ubah status `cloud_folder_direct_import` menjadi `Masuk Rencana` -> klik **`Ekspor Blueprint Upgrade`**.
- **Hasil UI yang Diharapkan:** Skor kesiapan dan temuan celah tampil jelas; di `/capabilities`, daftar gap tampil terurut dari prioritas tertinggi dengan `Diminta 1 Campaign`, dan kotak Markdown Blueprint siap disalin.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/capabilities`) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Audit / Pemeriksaan** | Memeriksa apakah **fitur aplikasi** sudah mendukung syarat dokumen **Brief Campaign**. | Memeriksa **kualitas video / skor viral / originalitas / performa views** sebuah klip (`/clips/:clipId`, `M7`/`M22`) atau **kelayakan hardware laptop** (`/music-studio`, `M24A`). | Modul ini mengaudit kesiapan *fitur aplikasi* dan melacak roadmap upgrade, bukan mengaudit hasil render 1 klip atau spesifikasi CPU/GPU. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Pengindeksan kapabilitas dokumentasi sistem, audit kecocokan brief terhadap sistem, pencatatan backlog insight fitur lintas campaign, dan ekspor blueprint milestone.
  - **TIDAK MENANGANI:** Rendering video FFmpeg, penyuntingan Rulebook campaign, atau panduan tutorial penggunaan end-user (`/guide`).

---

## 11. Peta Fungsi, Kontrak Lock & Diagram Teknis Lanjutan

### 11A. Registry Kontrak Fungsi (`FN-01..03`)

| Kode | Nama Fungsi / File | Status Lock | Kontrak Ringkas |
| :--- | :--- | :---: | :--- |
| **FN-01** | `loadSystemCapabilitySnapshot` (`apps/api/src/services/system-capability-registry.ts`) | `SHARED` | Mem-parse `.agents/menu-docs/README.md` + `ENGINE_CAPABILITY_MANIFEST` (`v2.9.0-M25C`) dengan opsi `forceReload`. |
| **FN-02** | `auditBriefCapabilities` (`apps/api/src/services/ai/brief-capability-guard.service.ts`) | `OPEN` | Mengevaluasi brief secara deterministik dwibahasa (EN/ID) + opsional BYOK AI untuk menghasilkan `BriefCapabilityAudit`. |
| **FN-03** | `capabilityInsightService.syncAuditFindings` (`apps/api/src/services/capability-insight.service.ts`) | `OPEN` | Auto-upsert `gap`/`partial` dengan deduplikasi `campaignId` dan pelestarian status kurasi pengguna. |

### 11B. State Machine Siklus Insight Fitur (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> discovered: Celah terdeteksi dari Brief / Input Manual
    discovered --> planned: Kurasi User (Masuk Rencana Milestone)
    planned --> in_progress: Mulai Pengembangan Pilar
    in_progress --> shipped: Milestone Dirilis & Manifest Updated
    discovered --> shipped: Auto-Shipped saat Engine Manifest mendukung
    discovered --> dismissed: Diabaikan oleh User
```

---

## 12. Log Pengecualian & Penyesuaian Flow (*Exception / ADR Log*)

| ID | Tanggal | Fungsi / Komponen Terdampak | Alasan Penyesuaian | Persetujuan |
| :--- | :---: | :--- | :--- | :---: |
| **EXC-2026-004** | 2026-12-06 | `ENGINE_CAPABILITY_MANIFEST` (`FN-01`, `SHARED`) | Pemutakhiran berturut-turut `v2.3.0` -> `v2.9.0-M25C` secara aditif seiring dirilisnya fitur Music Live, Music Studio, TTS, SFX Engine, Retake Cutter, Audio QA, dan In-App Guide. | Disetujui pada setiap gerbang rilis M23B-M25C |

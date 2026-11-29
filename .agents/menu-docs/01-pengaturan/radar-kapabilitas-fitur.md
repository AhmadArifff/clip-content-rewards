---
id: "radar-kapabilitas-fitur"
title: "Brief Capability Guard & Radar Kapabilitas Fitur Self-Evolving"
project: "clip-content-rewards"
category: "01-pengaturan"
route: "/capabilities"
lead_developer: "AhmadArifff"
status: "Done"
last_commit: "HEAD"
last_updated: "2026-11-29"
tags: ["capability-guard", "feature-insights", "self-evolving", "brief-audit", "roadmap"]
database_tables:
  - "campaign_briefs"
  - "system_feature_insights"
---

# Brief Capability Guard & Radar Kapabilitas Fitur Self-Evolving

> **Informasi Modul**: Route: `/capabilities` & `/campaigns/:id/studio` | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Terakhir Diperbarui: **2026-11-29**

---

## 1. Ringkasan Eksekutif (3 Kalimat Inti)

1. **Fungsi Produk**: Memeriksa otomatis setiap dokumen brief campaign baru (`.pdf`, `.docx`, `.doc`, `.txt`, atau paste teks) terhadap katalog fitur aktual aplikasi agar kreator langsung tahu sebelum produksi apakah seluruh syarat brief sudah terakomodir atau ada risiko gagal payout.
2. **Alur & Mesin Utama**: `system-capability-registry.ts` mengindeks modul nyata dari `.agents/menu-docs/README.md` + manifest kemampuan engine, lalu `brief-capability-guard.service.ts` menghitung **Skor Kesiapan Sistem (0-100%)** dan mendeduplikasi setiap temuan celah (`gap`/`partial`) ke tabel `system_feature_insights` (`demandCount` lintas campaign).
3. **Dampak Nyata**: Sistem terus berevolusi secara terarah dari versi ke versi berdasarkan kebutuhan nyata brief Content Rewards di lapangan, lengkap dengan menu manajemen backlog `/capabilities` dan ekspor 1-klik **Blueprint Upgrade Milestone (Markdown)**.

---

## 2. Core Flow & Topologi Arsitektur

### Alur Kerja Normal (Happy Path)
1. Kreator mengunggah atau menempelkan teks brief di `/campaigns/:id/studio` lalu menekan **Ekstrak Aturan Brief Otomatis**.
2. Backend menjalankan parser `BriefRulebook` diikuti `auditBriefCapabilities()` secara otomatis.
3. Kartu **Perisai Kapabilitas Sistem Terhadap Brief** langsung muncul di bawah Rulebook menampilkan Skor Kesiapan, peringatan risiko payout kritis, serta rincian poin `SIAP`, `PARSIAL`, dan `CELAH FITUR`.
4. Seluruh poin `CELAH FITUR` dan `PARSIAL` otomatis dicatat (atau digabungkan `demandCount`-nya) ke tabel `system_feature_insights`.
5. Kreator membuka menu **Radar Fitur (`/capabilities`)** untuk memprioritaskan backlog (`Temuan Baru` -> `Masuk Rencana` -> `Sedang Dibangun` -> `Sudah Dirilis`), mengisi target milestone, mencatat insight manual, atau mengekspor **Blueprint Upgrade**.

### Diagram Alir Proses (Mermaid)
```mermaid
graph TD
  A["Upload / Paste Brief Campaign"] --> B["Parse BriefRulebook (M5)"]
  B --> C["Load Indeks .agents/menu-docs + Engine Manifest"]
  C --> D["Brief Capability Guard (Deterministik + Opsional BYOK AI)"]
  D --> E["Simpan capability_audit_json + Tampil Kartu Perisai"]
  D --> F["Auto-Upsert Gap/Partial ke system_feature_insights"]
  F --> G["Kelola Backlog & Ekspor Blueprint di /capabilities"]
```

### Peta Komponen Arsitektur
- **Frontend Pages & Components**: `apps/web/pages/capabilities/index.vue`, `apps/web/components/studio/BriefCapabilityGuardCard.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/pages/campaigns/[id]/studio.vue`
- **Shared Zod Contracts**: `packages/shared/src/index.ts` (`BriefCapabilityAuditSchema`, `BriefCapabilityFindingSchema`, `CreateFeatureInsightInputSchema`, `UpdateFeatureInsightInputSchema`)
- **Backend Routes & Controller**: `apps/api/src/routes/capability.routes.ts`, `apps/api/src/controllers/capability.controller.ts`, `apps/api/src/routes/campaign.routes.ts`
- **Backend Services**: `apps/api/src/services/system-capability-registry.ts`, `apps/api/src/services/ai/brief-capability-guard.service.ts`, `apps/api/src/services/capability-insight.service.ts`, `apps/api/src/services/campaign.service.ts`

---

## 3. Matriks Keterlibatan Basis Data & Storage Lokal

| Tabel Prisma / Berkas | Kolom / Sumber Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `campaign_briefs` | `capability_audit_json` | `UPDATE` / `SELECT` | **Core Flow** | Menyimpan hasil audit kesiapan terbaru per brief campaign |
| `system_feature_insights` | `capability_key`, `severity`, `status`, `demand_count`, `source_campaigns_json`, `target_milestone` | `UPSERT` / `UPDATE` / `DELETE` | **Core Flow** | Unique `(user_id, capability_key)` agar kebutuhan lintas campaign teragregasi bersih |
| `.agents/menu-docs/README.md` | Tabel modul & frontmatter tiap `.md` | `READ` | **Registry Index** | Sumber fakta daftar modul aktif aplikasi (dapat di-refresh via tombol UI) |

---

## 4. Logika Bisnis, Keamanan & Validasi Kunci

1. **Zero Hallucination Grounding**: Evaluasi kapabilitas utama dijalankan secara deterministik berbasis fakta manifest engine + indeks nyata `.agents/menu-docs/`; tahap BYOK AI bersifat opsional dan dilarang menduplikasi `capabilityKey` eksisting.
2. **Anti-Inflasi `demandCount`**: Jika campaign yang sama memindai ulang brief 5 kali, `source_campaigns_json` dideduplikasi berdasarkan `campaignId` sehingga `demandCount` tetap mencerminkan jumlah campaign unik.
3. **Pelestarian Kurasi Pengguna**: Pemindaian brief baru tidak pernah menimpa balik status insight yang sudah dikurasi pengguna (`planned`, `in_progress`, `shipped`).
4. **Isolasi Multi-User & Auth Guard**: Seluruh endpoint `/api/capabilities/*` dilindungi `requireAuth` dan memfilter kepemilikan `userId`.

---

## 5. Skenario Edge Cases & Celah Lapangan (*Field Edge-Case & Gap Audit*)

| No | Skenario Edge Case | Potensi Risiko Lapangan | Solusi & Penanganan Sistem |
| :---: | :--- | :--- | :--- |
| 1 | **Brief diunggah tanpa API Key BYOK aktif** | Audit gagal atau kosong. | Layer deterministik lokal tetap menganalisis seluruh syarat utama brief (musik live, Instagram Reels, lowercase, payout gate, Dropbox, 4K, TTS) secara 100% gratis. |
| 2 | **Pemindaian ulang brief pada campaign yang sama** | `demandCount` membengkak palsu. | Deduplikasi `sourceCampaigns` berdasarkan `campaignId` sehingga hitungan selalu akurat per campaign unik. |
| 3 | **Insight manual memakai kode yang sudah ada** | Bentrok unique constraint SQLite. | Service memeriksa keberadaan `(userId, capabilityKey)` lebih dulu dan mengembalikan HTTP `409` berpesan bahasa Indonesia ramah. |
| 4 | **Campaign lama (sebelum M23A) belum punya audit** | Kartu tampil kosong atau error. | Kartu menampilkan ajakan 1-klik **Pindai Kesiapan Brief** (`POST /api/campaigns/:id/brief/audit-capabilities`). |

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Upload brief musik live | Brief Mumford & Sons x Chris Stapleton | Kartu Perisai tampil `< 65%`, badge `Perlu Adaptasi Fitur`, peringatan payout muncul | `capability_audit_json` terisi & >=5 insight masuk `system_feature_insights` |
| `TC-02` | Scan ulang + campaign ke-2 | Klik *Pindai Ulang* lalu unggah brief ke-2 | `demandCount` tetap 1 saat scan ulang, naik ke 2 di campaign ke-2 | Status `planned` tetap lestari |
| `TC-03` | Ekspor Blueprint & CRUD Manual | Tambah insight manual + klik *Ekspor Blueprint* | Kotak Markdown siap salin muncul memuat prioritas tertinggi | HTTP `201`, duplikat `409`, `DELETE` `200` |

---

## 7. Panduan Tanya-Jawab Cepat (*Operational Q&A*)

- **Pertanyaan:** *Apakah temuan celah fitur memblokir saya untuk tetap mengedit dan merender video?*
  - **Jawaban:** Tidak. Perisai Kapabilitas bersifat peringatan informatif (*advisory*) agar Anda mengetahui risiko payout sebelum produksi dan bisa menjadwalkan upgrade fitur di versi berikutnya.

---

## 8. Riwayat Perubahan (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-29 | `HEAD` | AhmadArifff | **M23A** | Implementasi `system-capability-registry`, `brief-capability-guard`, `capability-insight` API, kartu guard Studio Campaign, dan halaman menu `/capabilities` 3 tema. |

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

#### Konten 1: Audit Otomatis Brief Musik Live & Pengelolaan Backlog
- **Kondisi Awal di Layar:** Halaman `/campaigns/:id/studio` pada campaign baru.
- **Langkah Uji:** Tempel teks brief Mumford & Sons Live Performance -> klik **`Ekstrak Aturan Brief Otomatis`** -> amati kartu **Perisai Kapabilitas Sistem** -> klik **`Kelola di Radar Fitur`** -> ubah status `instagram_reels_target` menjadi `Masuk Rencana` -> klik **`Ekspor Blueprint Upgrade`**.
- **Hasil UI yang Diharapkan:** Skor kesiapan `< 65%` tampil bersama peringatan payout kritis; di `/capabilities`, daftar gap tampil terurut dari `KRITIS` dengan `Diminta 1 Campaign`, dan kotak Markdown Blueprint siap disalin.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (`/capabilities`) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Audit / Pemeriksaan** | Memeriksa apakah **fitur aplikasi** sudah mendukung syarat dokumen **Brief Campaign**. | Memeriksa **kualitas video / skor viral / originalitas / performa views** sebuah klip (`/clips/:clipId`, `M7`/`M22`). | Modul ini mengaudit kesiapan *sistem/fitur aplikasi* dan melacak roadmap upgrade, bukan mengaudit hasil render 1 klip video. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Pengindeksan kapabilitas dokumentasi sistem, audit kecocokan brief terhadap sistem, pencatatan backlog insight fitur lintas campaign, dan ekspor blueprint milestone.
  - **TIDAK MENANGANI:** Rendering video FFmpeg, penyuntingan Rulebook campaign, atau analisis performa views klip pasca-upload.

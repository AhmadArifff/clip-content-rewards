---
id: "download-dan-bundle"
title: "Single Download & Bulk Streaming ZIP Bundle + Storage Hygiene"
project: "clip-content-rewards"
category: "04-export"
route: "/campaigns/:id/batches/:batchId"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["export", "download", "streaming-zip", "archiver", "storage-hygiene", "cleanup", "M9"]
database_tables:
  - "generation_batches"
  - "clips"
  - "clip_versions"
  - "render_jobs"
shared_dependencies:
  - "DoctorPanel.vue"
  - "storage.ts"
  - "maintenance.service.ts"
cross_menu_links:
  - "maintenance-dan-retensi"
  - "viral-score-dan-playbook"
  - "smart-autocrop-dan-cover"
---

# Single Download & Bulk Streaming ZIP Bundle + Storage Hygiene (`M9`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan pengunduhan aset per klip secara satuan (`.mp4`, `upload-playbook.txt`, `subtitles.srt`, `cover.jpg`) di `/clips/:clipId`, pengemasan banyak variasi sekaligus dalam 1 arsip **Bulk Streaming ZIP** terstruktur di `/campaigns/:id/batches/:batchId`, serta pembersihan cepat berkas sementara (`storage/temp/`) melalui `DoctorPanel.vue`.
2. **Alur & Data Kunci**: Backend membaca versi aktif (`clips.active_version_id`) dari `clip_versions` (sekaligus mencatat metrik `download_count` & `last_downloaded_at` untuk retensi `M18`), mengalirkan arsip `.zip` langsung ke client lewat `archiver` dengan mode `store: true` pada `.mp4`/`.jpg` (anti-OOM dan tanpa kompresi ganda), serta memblokir pembersihan temp (`409 RENDER_IN_PROGRESS`) apabila masih ada `render_jobs` aktif.
3. **Dampak Nyata**: Kreator dapat memindahkan seluruh paket video siap upload beserta ringkasan jadwal `00-RINGKASAN-CAMPAIGN-DAN-JADWAL-UPLOAD.md` dari PC lokal ke HP atau tim uploader dalam satu klik tanpa korup, tanpa membebani RAM 8 GB, dan tanpa risiko menghapus berkas aktif saat render berlangsung.

> [!NOTE] **Penjelasan Bahasa Awam**
> Setelah video-video Anda selesai diedit dan dinilai, modul ini berfungsi sebagai **meja pengemasan akhir**. Anda bisa mengunduh satu per satu file (video MP4, panduan teks Playbook, subtitle SRT, atau sampul JPG), atau mengepak sekaligus semua video berlabel **Final** / skor tinggi ke dalam satu file `.zip` rapi yang langsung siap dikirim ke HP Anda lewat jaringan Wi-Fi lokal.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Panel Export Bulk Streaming ZIP, Paket Unduh Satuan & Temp Cleanup | route: /campaigns/:id/batches/:batchId & /clips/:clipId | layout: export-toolbar-plus-checklist
header: breadcrumb: Campaign > Detail Batch > Export & Unduh | title: Export Satuan & Bulk Streaming ZIP Bundle | subtitle: Unduh MP4, Playbook, SRT, Cover satuan atau paket ZIP terstruktur anti-OOM lengkap ringkasan jadwal | badge: M9 AKTIF ($0)
buttons:
  - primary | Unduh Semua Siap (Bulk ZIP) | #btn-zip-all | Mengemas seluruh variasi berstatus ready ke 1 arsip .zip streaming
  - secondary | ZIP Skor >= 80 / ZIP Hanya Final | #btn-zip-filtered | Memfilter otomatis variasi terbaik sebelum streaming header ZIP
  - secondary | ZIP Terpilih (N) | #btn-zip-selected | Mengemas hanya klip yang dicentang oleh user pada daftar variasi
  - secondary | Unduh Satuan (.mp4 / .txt / .srt / .jpg) | #btn-single-download | Mengunduh 1 tipe aset spesifik dari versi aktif di /clips/:clipId
  - secondary | Bersihkan File Sementara | #btn-cleanup-temp | Menghapus isi storage/temp/ dengan guard 409 anti-render aktif di DoctorPanel
panels:
  - col: top | title: Panel Export & Unduh Keseluruhan (di Detail Batch) | kind: toolbar | items: Tombol Filter ZIP (Semua / Skor >= 80 / Final / Terpilih), Checklist per Kartu Klip, Status Progress Unduh | desc: Kontrol pengemasan massal anti-OOM
  - col: left | title: Paket Unduh Satuan (di Clip Inspector) | kind: card | items: Video (.mp4), Playbook (.txt), Subtitle (.srt), Cover (.jpg) | desc: Unduhan cepat 4 aset versi aktif atau versi pilihan
  - col: bottom | title: Storage Breakdown & Cleanup (di DoctorPanel /settings/api-keys) | kind: card | items: Kapasitas Uploads / Renders / Temp, Tombol Bersihkan File Sementara | desc: Pemantauan ruang disk & higiene temp cepat
filters: Mode Filter ZIP (all / minScore80 / approvedOnly / selectedIds) | Pilihan Versi Klip (versionId)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Single Download, Bulk Streaming ZIP & Storage Hygiene (M9)
actors:
  - id: creator | label: Kreator / Tim Uploader | type: person | side: left | role: Pengunduh Paket Video & Pengelola Disk Lokal
  - id: exportApi | label: Express Streaming Export & Doctor API | type: system | side: right | role: Archiver Streaming ZIP, Sanitasi Nama File & Guard Cleanup
usecases:
  - id: UC-01 | label: Unduh Satuan 4 Tipe Aset Klip | summary: Kreator mengunduh .mp4, upload-playbook.txt, .srt, atau cover.jpg dari versi aktif klip
  - id: UC-02 | label: Ekspor Bulk Streaming ZIP dengan Filter & Checklist | summary: Sistem membungkus 00-RINGKASAN-CAMPAIGN-DAN-JADWAL-UPLOAD.md + folder terurut skor ke aliran application/zip
  - id: UC-03 | label: Pantau Kapasitas & Bersihkan Folder Sementara (storage/temp/) | summary: Kreator menghapus file sementara secara aman setelah sistem memastikan 0 job render aktif
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - UC-01 -> exportApi
  - UC-02 -> exportApi
  - UC-03 -> exportApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Download Satuan & Bulk Streaming ZIP)**:
  - *Pre-Condition*: Batch memiliki minimal 1 klip berstatus `ready` sesuai filter yang dipilih dan berkas MP4 aktif tersedia di disk.
  - *Post-Condition*: Header magic ZIP (`PK\x03\x04`) dialirkan tanpa membebani RAM (`store: true`), nama berkas/folder aman lintas OS via `slugifyFilename()`, dan `clips.download_count` bertambah.
- **UC-03 (Safe Temp Cleanup)**:
  - *Pre-Condition*: Tidak ada `render_jobs` berstatus `queued` atau `processing`.
  - *Post-Condition*: Seluruh isi di dalam `storage/temp/` bersih, kapasitas temp kembali `0 MB`, sementara database SQLite & folder `storage/renders/` 100% utuh.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["Pilihan Export: Satuan (.mp4/.txt/.srt/.jpg) atau Bulk ZIP"] --> B["Validasi Auth, Kepemilikan User & Filter Klip"]
  B --> C{"Jumlah Klip Cocok > 0?"}
  C -- "Tidak (0 Klip)" --> D["Tolak JSON HTTP 400 NO_MATCHING_CLIPS_FOR_EXPORT"]
  C -- "Ya" --> E["Archiver Streaming ZIP (store:true untuk MP4/JPG) + Update downloadCount"]
  E --> F["HTTP application/zip -> Browser / HP LAN Download"]
  G["DoctorPanel: Bersihkan File Sementara"] --> H{"Active render_jobs === 0?"}
  H -- "Ada Render Aktif" --> I["Tolak HTTP 409 RENDER_IN_PROGRESS"]
  H -- "Aman" --> J["Hapus isi storage/temp/ via resolveSafeStoragePath('temp')"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Backend Export & Doctor** | `apps/api/src/services/export.service.ts`, `apps/api/src/controllers/export.controller.ts`, `apps/api/src/routes/export.routes.ts`, `apps/api/src/services/doctor.service.ts` | `resolveSingleClipDownload()`, `prepareBatchZipExport()` (`archiver` streaming), `slugifyFilename()`, tracking `downloadCount`, & `cleanupTemp()` |
| **Frontend UI** | `apps/web/pages/campaigns/[id]/batches/[batchId].vue`, `apps/web/pages/clips/[clipId].vue`, `apps/web/components/studio/DoctorPanel.vue` | Panel Bulk ZIP + checklist per variasi, Paket Unduh Satuan 4 tombol, & Storage Breakdown |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/clips/:clipId/download` | Wajib Cookie | `?type=video\|playbook\|srt\|cover&versionId=...` | `200 OK` (`Content-Disposition: attachment`) |
| `POST /api/batches/:batchId/export-zip` | Wajib Cookie | `{ mode: 'all' \| 'minScore' \| 'approved' \| 'selected', minScore?, clipIds? }` | `200 OK` (`application/zip`) / `400 NO_MATCHING_CLIPS_FOR_EXPORT` |
| `GET /api/system/storage` | Wajib Cookie | - | `200 OK` pemakaian ruang `uploads`, `renders`, `temp`, & DB |
| `POST /api/system/cleanup-temp` | Wajib Cookie | `{}` | `200 OK` jumlah berkas & ruang dibebaskan / `409 RENDER_IN_PROGRESS` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Anti-OOM & Bebas Double Compression**: `.mp4` dan `.jpg` memakai `{ store: true }` pada `archiver` sehingga RAM laptop 8 GB tetap stabil meski total ZIP ratusan MB.
2. **Validasi Sebelum Streaming Header ZIP**: Filter dengan `0` klip cocok mengembalikan JSON error `400 NO_MATCHING_CLIPS_FOR_EXPORT` sebelum header ZIP dikirim, mencegah browser mengunduh arsip rusak.
3. **Sanitasi Nama Berkas Lintas OS**: `slugifyFilename()` membersihkan emoji, tanda kutip, dan slash (`/`) agar 100% dapat diekstrak di Windows Explorer, macOS, Android, dan iOS.
4. **Proteksi Cleanup `409` & Isolasi `storage/temp/`**: `cleanupTemp()` memeriksa `render_jobs` aktif dan membatasi penghapusan ketat ke `resolveSafeStoragePath('temp')`.

---

## 6. Ketergantungan Lintas Modul

- **Cover Selector (`smart-autocrop-dan-cover.md`)**: Berkas `cover.jpg` yang diperbarui di Clip Inspector otomatis masuk ke unduhan satuan maupun Bulk ZIP.
- **Storage Maintenance (`maintenance-dan-retensi.md`)**: Setiap unduhan memperbarui `clips.download_count` dan `clips.last_downloaded_at` sebagai sinyal retensi nyata.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek klip dengan jumlah unduhan terbanyak & status arsip media (read-only)
SELECT id, angle_title, is_approved, download_count, last_downloaded_at, media_pruned_at
FROM clips
ORDER BY download_count DESC, updated_at DESC
LIMIT 20;

# Cek apakah ada job render aktif sebelum menjalankan cleanup-temp (read-only)
SELECT id, entity_type, status, progress_pct, stage_label, updated_at
FROM render_jobs
WHERE status IN ('queued', 'processing');
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `clips`, `clip_versions`, & `render_jobs` |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/clips/:clipId` (`GET /download`) | Unduh `.mp4`, `.txt`, `.srt`, dan `.jpg` dari versi aktif | Header `Content-Disposition: attachment` valid; `.txt` sinkron kondisi audio MP4; `download_count` bertambah |
| `FN-02` | `/batches/:batchId` (`POST /export-zip`) | Ekspor mode `all` dan mode `selected` (1 klip dicentang) | File ZIP valid (magic `PK\x03\x04`) memuat `00-RINGKASAN-CAMPAIGN-DAN-JADWAL-UPLOAD.md` + folder variasi terurut skor |
| `FN-03` | `DoctorPanel` (`POST /cleanup-temp`) | Jalankan pembersihan saat 0 job render aktif | Berkas uji di `storage/temp/` terhapus, file MP4 di `storage/renders/` tetap utuh |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Klik `ZIP Hanya Final` saat belum ada klip ditandai Final | Validasi prasyarat `exportService` | Ditolak JSON HTTP `400 NO_MATCHING_CLIPS_FOR_EXPORT` tanpa mengunduh ZIP korup |
| `EXC-02` | Panggil `POST /cleanup-temp` saat ada job render aktif | Guard konkurensi `doctorService` | Ditolak HTTP `409 RENDER_IN_PROGRESS` |
| `EXC-03` | Akses `/api/clips/:id/download` atau `/export-zip` tanpa login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Download MP4 (`/download`, `M9`)** vs **Stream Video (`/stream-video`, `M6`)** | `/clips/:clipId` | `/stream-video` menyajikan HTTP `206 Partial Content` untuk scrubbing pemutar video; `/download` & `/export-zip` mengunduh berkas siap distribusi (`attachment`) beserta `.txt`/`.srt`/`.jpg`. |
| **Bersihkan Temp Cepat (`DoctorPanel`, `M9`)** vs **Pusat Maintenance (`/maintenance`, `M18`)** | `/settings/api-keys` vs `/maintenance` | `DoctorPanel` hanya membersihkan cepat `storage/temp/`; `/maintenance` mengelola siklus hidup 6 kategori media, retensi 30 hari, Arsip Ringan, & audit log. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M9`**: `apps/api/src/__tests__/m9.export-zip-storage.test.ts` memverifikasi 4 tipe unduhan satuan, header ZIP valid `PK\x03\x04`, inspeksi isi `tar -tf`, penolakan `400` pada filter kosong, & pembersihan aman `storage/temp/`.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-27` | `v1.0.0-M9` | Rilis Single Download 4 aset, Bulk Streaming ZIP (`archiver` `store: true` + filter & checklist), serta Storage Breakdown & Safe Temp Cleanup. |
| `2026-11-28` | `v1.3.0-M18` | Penambahan instrumentasi `downloadCount` & `lastDownloadedAt` pada setiap aksi unduhan untuk pelacakan retensi. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

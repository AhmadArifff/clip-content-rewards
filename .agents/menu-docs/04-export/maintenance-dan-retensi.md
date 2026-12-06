---
id: "maintenance-dan-retensi"
title: "Storage Maintenance, Lifecycle Retention & Content Hygiene Center"
project: "clip-content-rewards"
category: "04-export"
route: "/maintenance"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["maintenance", "storage", "retention-policy", "arsip-ringan", "orphan-cleanup", "M18"]
database_tables:
  - "clips"
  - "clip_versions"
  - "media_assets"
  - "master_presets"
  - "storage_cleanup_logs"
  - "render_jobs"
shared_dependencies:
  - "StudioShell.vue"
  - "storage.ts"
  - "export.service.ts"
cross_menu_links:
  - "download-dan-bundle"
  - "kalender-dan-excel"
  - "master-presets-doctor"
---

# Storage Maintenance, Lifecycle Retention & Content Hygiene Center (`M18`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan pusat pemeliharaan penyimpanan lokal (`/maintenance`) untuk memantau kapasitas folder `storage/`, mendeteksi klip menganggur `>= 30 hari` (peringatan dini `14 hari`) tanpa dicek atau dijadwalkan upload, serta mengeksekusi pembersihan terukur di bawah kebijakan mutlak **Zero Silent Auto-Delete**.
2. **Alur & Data Kunci**: Backend melacak sinyal interaksi nyata (`last_inspected_at`, `download_count`, `last_downloaded_at`), membaca kebijakan retensi dinamis dari `master_presets` (`category='retention_policy'`), menyediakan **Arsip Ringan (`prune-media`)** yang menghapus file MP4/subtitle besar sambil menjaga Skor Viral, Playbook, Kalender, & Excel tetap utuh, serta mencatat setiap penghematan MB ke `storage_cleanup_logs` dengan guard konkurensi `409 RENDER_IN_PROGRESS`.
3. **Dampak Nyata**: SSD laptop/PC kreator tetap lega bebas tumpukan file MP4 terlupa, versi percobaan lama, raw video kedaluwarsa, maupun berkas orphan, tanpa pernah kehilangan histori laporan bisnis maupun menghapus aset penting secara diam-diam.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan modul ini sebagai **petugas kebersihan pintar yang selalu minta izin dulu** untuk ruang penyimpanan komputer Anda. Jika ada klip video yang sudah 30 hari dibuat tapi lupa dicek atau belum dijadwalkan tayang, muncul lencana peringatan di menu samping. Anda bisa memilih untuk langsung menjadwalkannya, melindunginya dengan **Pin**, menunda peringatan (**Snooze 30 Hari**), atau memakai **Arsip Ringan** (menghapus file MP4 yang berat tetapi catatan Skor Viral, Playbook, Kalender, dan Excel-nya tetap utuh!).

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Pusat Maintenance Disk, Retensi 30 Hari & Arsip Ringan | route: /maintenance | layout: kpi-strip-plus-6tabs
header: breadcrumb: Studio > Maintenance Disk & Retensi | title: Storage Maintenance, Lifecycle Retention & Hygiene Center | subtitle: Pantau kapasitas lokal, tangani klip menganggur >= 30 hari, arsipkan MP4 ringan, & lihat audit log | badge: M18 ZERO AUTO-DELETE
buttons:
  - secondary | Lindungi (Pin) / Snooze 30 Hari | #btn-retention-protect | Mengeluarkan klip evergreen dari daftar peringatan & pembersihan massal
  - primary | Arsip Ringan (Hapus MP4 Saja) | #btn-prune-media | Menghapus MP4/ASS/SRT besar sambil mempertahankan Skor, Playbook, Kalender & Excel
  - secondary | Hapus Permanen / Bersihkan Versi Lama / Orphan | #btn-cleanup-action | Membuka modal konfirmasi Dry-Run estimasi MB sebelum menghapus
  - primary | Simpan Kebijakan Retensi | #btn-save-policy | Mengubah ambang hari peringatan/kritis & kuota peringatan disk di master_presets
panels:
  - col: top | title: 4 Kartu KPI Kapasitas & Bar Distribusi Folder | kind: kpi-grid | items: Total Storage, Klip Kritis >= 30h, Estimasi Ruang Bisa Dihemat, Total Ruang Dibebaskan | desc: Ringkasan langsung kesehatan SSD lokal
  - col: bottom | title: 6 Tab Pemeliharaan + Modal Konfirmasi Dry-Run MB | kind: tabs-table | items: Perlu Keputusan, Sudah Tayang, Versi Lama, Raw Video, Sampah & Orphan, Dilindungi & Log Audit | desc: Kendali penuh pembersihan lintas 6 kategori dengan proteksi render 409
filters: Tab Kategori (6 Tab) | Pengaturan Ambang Retensi (7 / 14 / 30 / 60 Hari & Kuota GB)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Storage Maintenance & Lifecycle Retention Center (M18)
actors:
  - id: creator | label: Kreator Studio | type: person | side: left | role: Pengambil Keputusan Retensi & Pembersihan Disk
  - id: maintApi | label: Express Maintenance & Retention API | type: system | side: right | role: Pemindai Disk, Penjaga 409 Render Lock & Audit Log
usecases:
  - id: UC-01 | label: Pantau Badge Alert Sidebar & Overview Kapasitas | summary: Sistem menghitung klip melewati ambang retensi & pemakaian folder uploads/renders/temp
  - id: UC-02 | label: Lindungi (Pin) atau Snooze 30 Hari Klip Evergreen | summary: Kreator mengecualikan klip tertentu dari peringatan retensi dan seleksi massal
  - id: UC-03 | label: Eksekusi Arsip Ringan (Hapus MP4, Jaga Playbook & Excel) | summary: Sistem menghapus file MP4/ASS/SRT besar, mengisi media_pruned_at, & tetap menjaga cover + laporan
  - id: UC-04 | label: Bersihkan Versi Lama, Raw Kedaluwarsa & Berkas Orphan | summary: Kreator meninjau Dry-Run MB lalu membersihkan sampah disk dengan pencatatan storage_cleanup_logs
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -> maintApi
  - UC-02 -> maintApi
  - UC-03 -> maintApi
  - UC-04 -> maintApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-02 (Pin / Snooze)**:
  - *Pre-Condition*: Terdapat klip yang muncul di Tab *Perlu Keputusan* karena melewati ambang hari retensi.
  - *Post-Condition*: `clips.retention_protected = true` atau `clips.snoozed_until > now` sehingga klip langsung hilang dari daftar peringatan.
- **UC-03 (Arsip Ringan Non-Destruktif)**:
  - *Pre-Condition*: Tidak ada job render aktif (`render_jobs` = 0) dan user menyetujui modal Dry-Run estimasi MB.
  - *Post-Condition*: File `.mp4/.ass/.srt` terhapus dari disk, `clips.media_pruned_at` terisi, `cover.jpg` + `upload_playbook_json` + jadwal Kalender/Excel tetap utuh, dan 1 baris audit masuk `storage_cleanup_logs`.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["Interaksi User: Inspect / Download / Schedule"] --> B["Update Sinyal di clips (lastInspectedAt / downloadCount)"]
  B --> C["GET /api/maintenance/alert-summary & /overview"]
  C --> D["Badge Sidebar + Banner Dashboard + 6 Tab /maintenance"]
  D --> E{"Keputusan Eksplisit User (Zero Silent Auto-Delete)"}
  E -- "Pin / Snooze" --> F["PATCH /api/maintenance/clips/:id/retention"]
  E -- "Arsip Ringan / Hapus" --> G{"Active render_jobs === 0?"}
  G -- "Ada Render Aktif" --> H["Tolak HTTP 409 RENDER_IN_PROGRESS"]
  G -- "Aman" --> I["Hapus File dalam resolveSafeStoragePath() + Catat storage_cleanup_logs"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database & Shared** | `apps/api/prisma/schema.prisma` (`StorageCleanupLog`, 6 kolom retensi `Clip`), `packages/shared/src/index.ts` | Skema retensi, audit log pembersihan, & 5 kontrak Zod M18 |
| **Backend Service & Routes** | `apps/api/src/services/maintenance.service.ts`, `apps/api/src/controllers/maintenance.controller.ts`, `apps/api/src/routes/maintenance.routes.ts` | Pemindai disk & orphan, aturan retensi dinamis `master_presets`, Arsip Ringan, guard `409`, & audit log |
| **Frontend UI** | `apps/web/pages/maintenance.vue`, `apps/web/components/layout/StudioShell.vue`, `apps/web/pages/campaigns/index.vue`, `apps/web/pages/clips/[clipId].vue` | Halaman 6 tab `/maintenance` 3 tema, modal Dry-Run MB, badge sidebar, banner dashboard, & fallback Arsip Ringan di Clip Inspector |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/maintenance/alert-summary` | Wajib Cookie | - | `200 OK` `{ criticalCount, warningCount, totalAlerts }` untuk badge sidebar |
| `GET /api/maintenance/overview` | Wajib Cookie | - | `200 OK` KPI, 6 kategori item, kebijakan aktif, & histori `storage_cleanup_logs` |
| `PATCH /api/maintenance/policy` | Wajib Cookie | `UpdateRetentionPolicyInput` | `200 OK` simpan ambang hari & kuota disk ke `master_presets` |
| `PATCH /api/maintenance/clips/:id/retention` | Wajib Cookie | `{ action: 'pin' \| 'unpin' \| 'snooze' \| 'clear_snooze', snoozeDays? }` | `200 OK` |
| `POST /api/maintenance/actions/prune-media` | Wajib Cookie | `{ clipIds: string[] }` | `200 OK` Arsip Ringan / `409 RENDER_IN_PROGRESS` |
| `POST /api/maintenance/actions/delete-clips` | Wajib Cookie | `{ clipIds: string[] }` | `200 OK` hapus permanen / `409 RENDER_IN_PROGRESS` |
| `POST /api/maintenance/actions/cleanup-inactive-versions` | Wajib Cookie | `{}` | `200 OK` hapus versi non-aktif lama / `409` |
| `POST /api/maintenance/actions/cleanup-orphans` | Wajib Cookie | `{}` | `200 OK` bersihkan file orphan & gagal / `409` |
| `POST /api/maintenance/actions/delete-raw-assets` | Wajib Cookie | `{ mediaAssetIds: string[] }` | `200 OK` hapus raw video campaign selesai / `409` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Zero Silent Auto-Delete Policy**: Tidak pernah menghapus media secara otomatis di background tanpa konfirmasi eksplisit user lewat modal Dry-Run perkiraan MB.
2. **Render Lock Guard (`409 RENDER_IN_PROGRESS`)**: `assertNoActiveRenderJobs()` mengunci seluruh mutasi penghapusan disk bila ada job render berstatus `queued`/`processing`.
3. **Arsip Ringan Utuh untuk Laporan**: Menghapus `.mp4/.ass/.srt` namun menjaga `cover.jpg`, Skor Viral, Playbook, Kalender, & Excel tetap dapat dibuka dengan pesan ramah di Clip Inspector.
4. **IDOR & Path Traversal Guard**: Seluruh aksi memverifikasi `campaign.userId === req.user.sub` dan semua jalur disk wajib melewati `resolveSafeStoragePath()`.

---

## 6. Ketergantungan Lintas Modul

- **Download & Bulk ZIP (`download-dan-bundle.md`)**: Menyuplai sinyal interaksi `download_count` dan `last_downloaded_at` pada `clips`.
- **Kalender & Excel (`kalender-dan-excel.md`)**: Data klip yang di-Arsip Ringan tetap terbaca lengkap pada Kalender & laporan Excel 3-sheet.
- **StudioShell (`suite-company-profile-dan-switcher.md`)**: Menampilkan badge alert `/maintenance` pada sidebar workspace Clipper maupun Affiliate.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek histori audit pembersihan disk & total ruang dibebaskan (read-only)
SELECT id, action_type, items_affected, freed_bytes, summary, created_at
FROM storage_cleanup_logs
ORDER BY created_at DESC
LIMIT 20;

# Cek daftar klip berstatus Arsip Ringan atau dilindungi Pin/Snooze (read-only)
SELECT id, angle_title, publish_status, retention_protected, snoozed_until, media_pruned_at, updated_at
FROM clips
WHERE retention_protected = 1 OR snoozed_until IS NOT NULL OR media_pruned_at IS NOT NULL
ORDER BY updated_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `clips`, `master_presets`, & `storage_cleanup_logs` |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/maintenance` (`GET /overview`, `PATCH /retention`) | Deteksi klip menganggur 35 hari -> klik **Lindungi (Pin)** atau **Snooze 30 Hari** | Badge merah tampil sebelum aksi, hilang setelah Pin/Snooze (`retention_protected = true` / `snoozed_until > now`) |
| `FN-02` | Arsip Ringan (`POST /actions/prune-media`) | Klik **Arsip MP4** -> konfirmasi modal Dry-Run MB | File `.mp4/.ass/.srt` terhapus, `cover.jpg` + Playbook + Excel utuh, `storage_cleanup_logs` bertambah 1 baris |
| `FN-03` | Kebijakan Dinamis (`PATCH /policy`) | Ubah ambang kritis retensi atau batas kuota disk lalu simpan | Tersimpan di `master_presets` (`category='retention_policy'`) dan langsung diterapkan pada pemindaian berikutnya |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Panggil aksi pembersihan saat ada `render_jobs` berstatus `processing` | `assertNoActiveRenderJobs()` | Ditolak HTTP `409 RENDER_IN_PROGRESS` tanpa menghapus 1 file pun |
| `EXC-02` | User mencoba menghapus klip/raw milik akun lain | IDOR Ownership Check `maintenanceService` | Ditolak aman (tidak memengaruhi data akun lain) |
| `EXC-03` | Akses `/api/maintenance/*` tanpa sesi login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Pusat Maintenance (`/maintenance`, `M18`)** vs **Bersihkan Temp (`DoctorPanel`, `M9`)** | `/maintenance` vs `/settings/api-keys` | `DoctorPanel` hanya pembersihan cepat `storage/temp/`; `/maintenance` mengelola siklus hidup 6 kategori media, retensi 30 hari, Pin/Snooze, Arsip Ringan, & audit log. |
| **Status Jadwal di `/maintenance`** vs **Kalender Interaktif (`/calendar`)** | `/maintenance` vs `/calendar` | `/maintenance` hanya membaca status publikasi untuk mendeteksi klip terlupa; penjadwalan Drag & Drop dan ekspor Excel/.ics berada di `/calendar`. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M18`**: `apps/api/src/__tests__/m18.maintenance-retention.test.ts` memverifikasi deteksi klip menganggur 35 hari, aksi Pin/Snooze, Arsip Ringan (`prune-media`) dengan preservasi Playbook/cover, proteksi `409` saat render aktif, & pencatatan `storage_cleanup_logs`.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-28` | `v1.3.0-M18` | Rilis Storage Maintenance, Lifecycle Retention Policy dinamis, Tracking Interaksi (`lastInspectedAt`/`downloadCount`), Arsip Ringan, Orphan/Version/Raw Cleanup, & `StorageCleanupLog`. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

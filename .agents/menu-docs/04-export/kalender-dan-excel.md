---
id: "kalender-dan-excel"
title: "Kalender Timeline Interaktif Drag & Drop (Google Calendar), Guard Deadline, .ics & Export Excel 3-Sheet"
project: "clip-content-rewards"
category: "04-export"
route: "/calendar"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["content-calendar", "drag-and-drop", "google-calendar", "deadline-guard", "auto-schedule", "ics", "excel-export", "M14", "M26B"]
database_tables:
  - "campaigns"
  - "generation_batches"
  - "clips"
  - "clip_versions"
shared_dependencies:
  - "StudioShell.vue"
  - "CalendarQuickMoveModal.vue"
  - "CalendarDeadlineGuardModal.vue"
  - "calendar-grid.ts"
  - "xlsx-report.builder.ts"
cross_menu_links:
  - "campaign-dan-brief"
  - "suite-company-profile-dan-switcher"
  - "download-dan-bundle"
  - "autopsi-performa-dan-originalitas"
---

# Kalender Timeline Interaktif Drag & Drop (Google Calendar), Guard Deadline, `.ics` & Export Excel 3-Sheet (`M14` + `M26B`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menyediakan pusat jadwal publikasi konten interaktif bergaya Google Calendar (`/calendar`) untuk workspace Clipper Content Rewards dan Affiliate Commerce Studio, lengkap dengan Drag & Drop beranimasi halus, pita merah penjaga tenggat campaign (`deadlineAt`), deteksi bentrok jam upload `< 2 jam`, ekspor `.ics` ke Google Calendar HP, serta laporan Excel `.xlsx` 3-sheet.
2. **Alur & Data Kunci**: Backend membaca `Campaign.deadlineAt` dan 5 kolom jadwal pada tabel `clips` (tanpa migrasi baru), mendeteksi bentrok slot jam `< 120 menit` per `(tanggal, platform)`, menyusun pin checkpoint evaluasi `H+1 / H+3 / H+7` untuk klip tayang, serta mengeksekusi penjadwalan otomatis `autoScheduleClips({ respectDeadline: true })` maupun streaming OpenXML `.xlsx` melalui `xlsx-report.builder.ts`.
3. **Dampak Nyata**: Kreator dapat menyusun jadwal 10+ klip dalam hitungan detik tanpa risiko upload melewati tenggat campaign (payout hangus) maupun kanibal algoritma akibat bentrok jam tayang, lengkap tombol **Urungkan (Undo) 5 detik**, **Pindah Cepat mobile 390px**, dan ekspor `.ics` / `.xlsx` dengan biaya `$0`.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan papan magnetik jadwal siaran seperti Google Calendar di ruang kerja Anda: di sisi kiri terdapat rak **Dock Siap Upload** yang menampung seluruh video jadi. Anda cukup menyeret kartu video ke kotak hari dan pita jam (Pagi, Siang, atau Malam), dan kartu mendarat mulus dengan tombol **Urungkan (Undo)** selama 5 detik bila salah geser. Jika tanggal yang dipilih melewati batas akhir campaign, muncul peringatan merah agar reward tidak hangus; jika 2 video platform sama terlalu rapat (< 2 jam), muncul tanda kuning; dan setelah tayang, kalender otomatis memasang pengingat **Audit H+1, H+3, dan H+7**.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Kalender Timeline Drag & Drop & Export Excel | route: /calendar | layout: split-grid
header: breadcrumb: Ekspor & Jadwal > Kalender & Excel | title: Kalender Publikasi & Laporan Excel | subtitle: Seret kartu klip ke grid Mingguan/Bulanan ala Google Calendar, pantau batas deadline campaign, & ekspor .ics/.xlsx | badge: 100% Lokal ($0)
buttons:
  - primary | Auto-Jadwalkan Sebelum Tenggat | #btn-auto-schedule | Menempatkan klip skor tertinggi <= campaign.deadlineAt pada slot optimal anti-bentrok
  - secondary | Impor Google Cal (.ics) | #btn-export-ics | Mengunduh berkas RFC 5545 .ics berisi jadwal upload & tenggat campaign untuk HP
  - primary | Unduh Excel (.xlsx) | #btn-export-excel | Mengalirkan laporan OpenXML 3-sheet (Ringkasan, Kalender Upload + Tenggat, Matriks Skor)
  - secondary | Mingguan (7 Hari) / Bulanan / Tabel Matriks | #btn-view-mode | Beralih antar 3 tampilan kalender tanpa kehilangan filter
panels:
  - col: full | title: 4 Kartu KPI Kesehatan Jadwal | kind: grid | items: Total Klip Siap, Terjadwal & Dock, Sudah Tayang & Pin Audit, Kesehatan Jadwal (Lewat Tenggat & Bentrok <2j) | desc: Pemantauan instan kepatuhan jadwal lintas campaign
  - col: left | title: Dock Siap Upload (Unscheduled Drop Zone) | kind: list | items: Tab Semua Siap / Final, Kartu Draggable, Tombol Pindah 1-Klik | desc: Sumber kartu siap seret sekaligus area drop untuk membatalkan jadwal
  - col: right | title: Grid Google Calendar (Mingguan 7 Hari x 3 Pita Jam / Bulanan) | kind: grid | items: Pita Merah BATAS CAMPAIGN, Pin Audit H+1/H+3/H+7, Kartu Klip FLIP/Spring, Badge Bentrok <2j | desc: Kanvas interaktif drag-and-drop & mode pemilih hari mobile 390px
filters: Campaign (select) | Platform (TikTok / Instagram Reels / YT Shorts / YT 16:9) | Status Publikasi | Hanya Klip Final (checkbox)
modals:
  - #quick-move-modal | Atur & Pindah Jadwal Cepat | Pemilih tanggal, 3 pita jam cepat Pagi/Siang/Malam, status, link, catatan, tombol Kembali ke Dock | Kembali ke Dock, Tandai Tayang, Simpan Jadwal
  - #deadline-guard-modal | Jadwal Melewati Tenggat Campaign! | Peringatan risiko payout saat drop klip > campaign.deadlineAt | Batalkan (Tetap Aman), Tetap Pindahkan Lewat Tenggat
toasts:
  - info | "Dipindahkan ke Rab, 09 Des (19:00-21:00 WIB) [Urungkan (Undo)]" | Toast Optimistic Undo 5 detik dengan auto-rollback bila PATCH gagal | FN-02
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Kalender Timeline Interaktif & Export (.ics / .xlsx)
actors:
  - id: creator | label: Kreator / Uploader | type: person | side: left | role: Menjadwalkan Klip & Ekspor Laporan
  - id: api | label: Express Calendar Service | type: system | side: right | role: Validasi Deadline, Deteksi Bentrok, Auto-Schedule & Excel Stream
usecases:
  - id: UC-01 | label: Drag & Drop Jadwal di Grid Mingguan/Bulanan | summary: Kreator menyeret klip dari Dock ke kotak tanggal & pita jam dengan animasi FLIP/Spring & Undo 5 detik
  - id: UC-02 | label: Guard Deadline & Auto-Schedule Sebelum Tenggat | summary: Sistem mencegah penjadwalan melewati deadlineAt campaign secara tak sengaja dan membatasi auto-schedule <= deadlineAt
  - id: UC-03 | label: Deteksi Bentrok < 2 Jam & Pin Evaluasi H+1/H+3/H+7 | summary: Sistem menandai 2 klip platform sama yang terlalu rapat dan memasang pin evaluasi pasca-tayang
  - id: UC-04 | label: Pindah Cepat Mobile 390px & Keyboard | summary: Kreator di HP menekan tombol Pindah untuk mengubah tanggal, pita jam, atau menandai tayang tanpa drag sentuh
  - id: UC-05 | label: Ekspor Google Calendar (.ics) & Laporan Excel 3-Sheet | summary: Kreator mengunduh file .ics untuk kalender HP serta laporan .xlsx 3-sheet kebal Formula Injection
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - creator -> UC-05
  - UC-01 -> api
  - UC-02 -> api
  - UC-05 -> api
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 (Drag & Drop + Undo 5 Detik)**:
  - *Pre-Condition*: Minimal 1 klip berstatus `ready` tampil di Dock atau Grid kalender.
  - *Post-Condition*: Posisi klip langsung berpindah secara optimistic, tersimpan via `PATCH /api/clips/:clipId/schedule` (`T12:00:00.000Z`), dan dapat dibatalkan 1 klik melalui Toast Undo 5 detik.
- **UC-02 (Guard Deadline & Auto-Schedule)**:
  - *Pre-Condition*: Campaign memiliki nilai `deadlineAt`.
  - *Post-Condition*: Sel tanggal `deadlineAt` menampilkan pita merah `BATAS CAMPAIGN`, drop ke tanggal `> deadlineAt` memicu modal konfirmasi, dan `autoScheduleClips` hanya mengisi tanggal `<= deadlineAt` sembari melaporkan `skippedPastDeadlineCount`.
- **UC-05 (Ekspor `.ics` & Excel `.xlsx`)**:
  - *Pre-Condition*: Minimal 1 klip siap tayang atau jadwal aktif tersedia.
  - *Post-Condition*: Unduhan `.ics` menghasilkan berkas `BEGIN:VCALENDAR` valid dan unduhan `.xlsx` menghasilkan 3 worksheet dengan label platform lengkap (termasuk `Instagram Reels`) dan kolom `Tenggat Campaign`.

### 2B. Diagram Alur Proses (Mermaid)

```mermaid
flowchart TD
  A["Buka /calendar (Dock + Grid Mingguan/Bulanan/Tabel)"] --> B["GET /api/calendar (deadlineAt + Bentrok <2j + Pin H+1/3/7)"]
  B --> C{"Aksi Kreator"}
  C -- "Drag & Drop / Klik Pindah" --> D{"Tanggal > deadlineAt?"}
  D -- "Ya" --> E["Modal Guard Deadline (Batal / Tetap Pindah)"]
  D -- "Tidak" --> F["Optimistic UI + PATCH /api/clips/:id/schedule"]
  E -- "Konfirmasi" --> F
  F -- "Sukses" --> G["Animasi Settle + Toast Undo 5 Detik"]
  F -- "Gagal HTTP" --> H["Auto-Rollback ke Posisi Asal + Pesan Error"]
  C -- "Auto-Jadwalkan" --> I["POST /api/calendar/auto-schedule (respectDeadline=true)"]
  C -- "Ekspor" --> J["Unduh .ics Lokal / Stream GET /api/export/calendar.xlsx"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Contract** | `packages/shared/src/index.ts` | `formatStudioPlatformLabel()`, `CalendarTimeBandIdSchema`, `CalendarEvaluationCheckpointSchema`, `AutoScheduleInputSchema.respectDeadline` |
| **API Route & Controller** | `apps/api/src/routes/calendar.routes.ts`, `apps/api/src/controllers/calendar.controller.ts` | Endpoint auth-guarded `GET /api/calendar`, `POST /api/calendar/auto-schedule`, `PATCH /api/clips/:clipId/schedule`, `GET /api/export/calendar.xlsx` |
| **API Service & Excel** | `apps/api/src/services/calendar.service.ts`, `apps/api/src/services/export/xlsx-report.builder.ts` | Agregasi deadline, `parseSlotStartMinutes()`, `annotateSlotCollisions()`, `buildEvaluationCheckpoints()`, auto-schedule before deadline, streaming OpenXML `.xlsx` 3-sheet |
| **Frontend Grid & Motion** | `apps/web/utils/calendar-grid.ts`, `apps/web/assets/css/themes.css` | Pembangun grid Mingguan/Bulanan anti-WIB (`todayLocalDateKey()`), generator `.ics` RFC 5545, animasi GPU FLIP/Spring + `prefers-reduced-motion` |
| **Frontend UI & Modals** | `apps/web/pages/calendar.vue`, `apps/web/components/calendar/CalendarQuickMoveModal.vue`, `apps/web/components/calendar/CalendarDeadlineGuardModal.vue` | Kanvas Google Calendar 3 tema + Dock Siap Upload + Toast Undo 5s + Modal Pindah Cepat Mobile & Guard Deadline |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response Kunci |
| :--- | :---: | :--- | :--- |
| `GET /api/calendar` | Wajib Cookie | `?campaignId&platform&publishStatus&onlyApproved` | `{ campaigns[] (+ deadlineDate), summary (+ afterDeadlineCount, collisionCount, evaluationCheckpointsCount), evaluationCheckpoints[], items[] (+ campaignDeadlineDate, isAfterDeadline, hasTimeCollision, collisionNote) }` |
| `POST /api/calendar/auto-schedule` | Wajib Cookie | `{ campaignId?, startDate?, maxPerPlatformPerDay?, onlyApproved?, respectDeadline?: true }` | `{ scheduledCount, startDate, skippedPastDeadlineCount, deadlineWarning }` |
| `PATCH /api/clips/:clipId/schedule` | Wajib Cookie | `{ scheduledDate, scheduledSlot, publishStatus, publishedUrl, calendarNote }` | `{ clipId, scheduledDate, scheduledSlot, publishStatus, ... }` |
| `GET /api/export/calendar.xlsx` | Wajib Cookie | Filter identik `GET /api/calendar` | Stream OpenXML `.xlsx` 3-sheet (`Ringkasan Campaign`, `Kalender Upload` + `Tenggat Campaign`, `Perbandingan Variasi`) |

**Dampak Database**: `0` migrasi Prisma baru (menggunakan `campaigns.deadline_at` dan 5 kolom jadwal `clips` yang sudah tersedia sejak M4/M14).

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Proteksi Excel Formula Injection & XML Escaping**: `sanitizeSpreadsheetText()` mengimbuhkan prefix `'` pada awalan berbahaya (`=`, `+`, `-`, `@`, `\t`, `\r`) agar file `.xlsx` aman dibuka di Excel.
2. **Anti-WIB Date Shift**: Tanggal jadwal disimpan pada `T12:00:00.000Z` (UTC noon) dan frontend memakai `todayLocalDateKey()` lokal (bukan `toISOString().slice(0, 10)`) agar tombol *Tandai Tayang* pada dini hari WIB (`00:00`-`06:59`) tidak mundur 1 hari.
3. **Zero AI Token Waste**: Seluruh fitur Drag & Drop, deteksi bentrok, guard deadline, pin evaluasi `H+1/H+3/H+7`, dan ekspor `.ics`/`.xlsx` bekerja 100% deterministik (`$0` token AI).
4. **Aksesibilitas & Performa GPU**: Animasi hanya memakai `transform` & `opacity` dengan fallback `@media (prefers-reduced-motion: reduce)` dan tombol **`Pindah`** 1-klik untuk pengguna mobile `390px` & keyboard.

---

## 6. Ketergantungan Lintas Modul

- **Campaign & Tenggat (`campaign-dan-brief.md` + `suite-company-profile-dan-switcher.md`)**: `Campaign.deadlineAt` dari `/campaigns` & `/studio` langsung tampil sebagai pita merah `BATAS CAMPAIGN` di grid `/calendar`.
- **Autopsi & Hub Audit (`autopsi-performa-dan-originalitas.md`)**: Pin `Audit H+1 / H+3 / H+7` mengarahkan pengguna langsung ke `/clips/:clipId` (dan siap tersambung ke Hub `/audit` di `M26E`).
- **Workspace Affiliate (`suite-company-profile-dan-switcher.md`)**: Rute `/calendar?workspace=affiliate` menampilkan konteks Affiliate dan siap menerima jadwal 7-Day Sprint dari `M26C`-`M26D`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek klip terjadwal yang melewati tenggat waktu campaign (read-only)
SELECT
  c.id AS clip_id,
  c.angle_title,
  c.publish_status,
  c.scheduled_at,
  c.scheduled_slot,
  camp.title AS campaign_title,
  camp.deadline_at
FROM clips c
JOIN generation_batches b ON b.id = c.batch_id
JOIN campaigns camp ON camp.id = b.campaign_id
WHERE c.status = 'ready'
  AND c.scheduled_at IS NOT NULL
  AND camp.deadline_at IS NOT NULL
  AND c.scheduled_at > camp.deadline_at
ORDER BY c.scheduled_at ASC;

# Ringkasan distribusi status publikasi klip siap tayang (read-only)
SELECT publish_status, COUNT(*) AS total_clips
FROM clips
WHERE status = 'ready'
GROUP BY publish_status;
```

---

## 8. Konfigurasi Environment (Key-Only)

Modul kalender & ekspor tidak memerlukan variabel `.env` tambahan selain konfigurasi inti studio lokal:

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Path database SQLite WAL tempat tabel `campaigns` dan `clips` disimpan |
| `JWT_SECRET` | Ya | Validasi sesi cookie HttpOnly pada seluruh endpoint `/api/calendar*` & `/api/export/*` |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/calendar` (Mingguan & Dock) | Buka `/calendar` saat ada klip belum terjadwal (`0` final), lalu seret 1 klip dari Dock ke kotak `Rab / Malam` | Seluruh klip muncul di tab `Semua Siap`, kartu berpindah mulus dengan animasi settle, tersimpan ke DB, dan muncul Toast Undo 5 detik |
| `FN-02` | Toast Undo 5 Detik | Klik tombol **Urungkan (Undo)** pada toast pasca-drop | Klip kembali ke posisi/tanggal asal di UI & DB |
| `FN-03` | `POST /api/calendar/auto-schedule` | Jalankan Auto-Jadwalkan pada campaign ber-`deadlineAt` ketat (`2 hari x 1/hari` untuk 3 klip) | 2 klip skor tertinggi terjadwal `<= deadlineAt`, `skippedPastDeadlineCount = 1`, banner peringatan tampil jujur |
| `FN-04` | Deteksi Bentrok & Pin Evaluasi | Jadwalkan 2 klip `instagram_reels` di hari sama jam `19:00` & `20:00`, tandai 1 klip `published` | Keduanya mendapat `hasTimeCollision = true`, label tampil `Instagram Reels (9:16)`, dan 3 pin `H+1 / H+3 / H+7` terbentuk |
| `FN-05` | Ekspor `.ics` & `.xlsx` | Klik **Impor Google Cal (.ics)** dan **Unduh Excel (.xlsx)** | File `.ics` memuat `BEGIN:VCALENDAR` + event upload & tenggat; file `.xlsx` 3-sheet valid dan bebas Formula Injection |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Drag/Pindah klip ke tanggal `> campaign.deadlineAt` | `CalendarDeadlineGuardModal.vue` | Muncul dialog konfirmasi merah; klik *Batalkan* menjaga klip tetap di tanggal aman |
| `EXC-02` | Permintaan `PATCH /api/clips/:id/schedule` gagal (putus jaringan / 500) | Optimistic Auto-Rollback di `calendar.vue` | Posisi kartu otomatis kembali ke tanggal & slot asal disertai pesan error jelas |
| `EXC-03` | Pengguna mengosongkan tanggal di `CalendarQuickMoveModal` saat status `scheduled` | Normalisasi status `CalendarQuickMoveModal` | Status otomatis diselaraskan menjadi `unscheduled` (tidak ada klip terjadwal tanpa tanggal) |
| `EXC-04` | Filter menghasilkan 0 klip lalu klik Ekspor Excel | Validasi `400 NO_CLIPS_FOR_EXCEL` | Menampilkan peringatan ramah tanpa mengunduh file Excel rusak |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Kalender Timeline Upload (`/calendar`)** vs **Tenggat Waktu Campaign (`/campaigns` & `/studio`)** | `/calendar` vs `/campaigns` | `/campaigns` menetapkan batas akhir campaign (`deadlineAt`); `/calendar` mengatur tanggal & jam tayang per klip (`scheduledAt`) serta menjaga agar klip tidak melampaui `deadlineAt`. |
| **Export Excel 3-Sheet (`.xlsx`)** vs **Impor Google Calendar (`.ics`)** vs **Bulk Streaming ZIP (`M9`)** | `/calendar` vs `/batches/:batchId` | `.xlsx` untuk laporan manajemen/klien; `.ics` untuk pengingat jadwal di kalender HP; ZIP (`M9`) untuk mengunduh berkas media fisik `.mp4`, `.srt`, dan `cover.jpg`. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M26B`**: `apps/api/src/__tests__/m26b.interactive-calendar-deadline.test.ts` (3 blok uji lengkap: Auto-Schedule Before Deadline, Bentrok `< 2 jam`, `isAfterDeadline`, Checkpoint `H+1/H+3/H+7`, helper grid WIB, `.ics`, Registry `v2.11.0-M26B`, & zero em-dash).
- **Suite Regresi `M14`**: `apps/api/src/__tests__/m14.calendar-excel.test.ts` (real-FFmpeg + OpenXML 3-sheet + Formula Injection).

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-28` | `M14 (V2)` | Rilis awal Kalender Konten, Auto-Schedule anti-bentrok, dan Export Excel `.xlsx` 3-sheet OpenXML. |
| `2026-12-06` | `v2.11.0-M26B` | Upgrade ke Google-Calendar Drag & Drop (Mingguan 7 Hari x 3 Pita Jam + Bulanan + Dock Siap Upload), animasi FLIP/Spring, Toast Undo 5 detik + Auto-Rollback, Garis & Modal Guard Deadline, Auto-Schedule Before Deadline, deteksi bentrok `< 2 jam`, Pin Evaluasi `H+1/H+3/H+7`, Quick-Move mobile `390px`, label `Instagram Reels` & marketplace, ekspor `.ics`, dan peningkatan dokumen ke Standar V3. |

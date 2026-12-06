---
id: "prompt-reeditor-versioning"
title: "Iterative Prompt Re-Editor, Inline Subtitle & Clip Versioning"
project: "clip-content-rewards"
category: "03-studio"
route: "/clips/:clipId"
lead_developer: "AhmadArifff"
status: "Done"
doc_standard: "V3"
lock_status: "OPEN"
last_commit: "HEAD"
last_updated: "2026-12-06"
last_verified_against_code: "2026-12-06"
archify_diagram: "/diagrams/clip-content-rewards/video-ai-pipeline.html"
tags: ["prompt-reeditor", "edl-patch", "versioning", "rollback", "mute-audio", "inline-subtitle", "critic-council", "anti-hallucination", "M8", "M21"]
database_tables:
  - "clips"
  - "clip_versions"
  - "master_presets"
shared_dependencies:
  - "edl-renderer.service.ts"
  - "ass-subtitle.builder.ts"
  - "viral-evaluator.service.ts"
  - "sfx-engine.service.ts"
cross_menu_links:
  - "viral-score-dan-playbook"
  - "visual-timeline-editor"
  - "master-presets-doctor"
---

# Iterative Prompt Re-Editor, Dewan Kritikus AI & Non-Destructive Versioning (`M8` / `M21`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini memungkinkan kreator merevisi **hanya 1 video spesifik** di `/clips/:clipId` memakai prompt bahasa alami, kombinasi Preset Cepat Lapangan dari `master_presets` (seperti *Mute Audio Asli 0%*, *Ducking 15%*, *Tambah SFX Transisi*), koreksi teks subtitle inline, serta masukan dari **Dewan Kritikus AI 9 Peran** (`CriticCouncilPanel.vue`) tanpa mengulang seluruh batch.
2. **Alur & Data Kunci**: `edl-patcher.service.ts` menerjemahkan instruksi menjadi `EdlPatchSchema` tervalidasi Zod, memverifikasi perubahan nyata terhadap `availableSources[]` lewat `verifyAndDiffEdlPatch()` (Dry-Run `POST /preview-patch` + **Zero Silent No-Op Guard `422`**), merender ke folder terpisah `storage/renders/<batchId>/<clipId>/v(N+1)/`, lalu menghitung ulang Viral Score & Upload Playbook secara otomatis.
3. **Dampak Nyata**: Revisi lapangan berlangsung presisi tanpa pernah menimpa file versi lama (`v1`, `v2`, `v3`), mendukung **Rollback 1-Klik** tanpa render ulang, melindungi dari halusinasi AI atau perubahan kosong, serta menandai klip **Final** untuk ekspor satuan/ZIP dan Kalender.

> [!NOTE] **Penjelasan Bahasa Awam**
> Jika Anda sudah suka 90% hasil video tetapi hanya ingin mematikan suara asli agar bisa diganti lagu TikTok, memperbaiki salah ketik nama merek di subtitle, atau meminta kritik ala kritikus film terkenal, Anda tidak perlu mengedit ulang dari nol. Cukup ketik perintah atau klik tombol preset cepat di Tab **Edit Ulang**: sistem menampilkan pratinjau perubahan sebelum merender, mencetak salinan baru (`v2`) tanpa menghapus `v1`, dan Anda bebas kembali ke `v1` kapan saja dengan 1 klik.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Clip Inspector - Tab Edit Prompt, Dewan Kritikus & Riwayat Versi | route: /clips/:clipId | layout: two-column-player-tabs
header: breadcrumb: Campaign > Batch > Inspektor Klip > Edit Ulang | title: Iterative Prompt Re-Editor, Dewan Kritikus & Versioning | subtitle: Revisi 1 klip dengan preset cepat, subtitle inline, dry-run diff anti-halusinasi, & rollback non-destruktif | badge: M8 / M21 AKTIF
buttons:
  - secondary | Chip Preset Cepat Lapangan (Dinamis master_presets) | #chip-prompt-presets | Memilih 1 atau lebih perbaikan instan (Mute 0%, Ducking 15%, Naikkan Subtitle, SFX)
  - secondary | Pratinjau Perubahan (Dry-Run Diff) | #btn-preview-patch | Memeriksa perubahan nyata Before vs After sebelum menjalankan FFmpeg
  - primary | Regenerate Versi v(N+1) | #btn-regenerate-clip | Menerapkan patch EDL, merender folder versi baru, & menyinkronkan Playbook
  - secondary | Minta Review Dewan Kritikus (1-3 Peran) | #btn-critic-council | Menjalankan audit 9 peran kritikus grounded terhadap kemampuan FFmpeg nyata
  - secondary | Jadikan Versi Aktif (Rollback) | #btn-rollback-version | Mengembalikan versi aktif klip ke v1/v2 secara instan tanpa render ulang
  - primary | Tandai Final (Approve) | #btn-approve-clip | Mengunci klip siap tayang untuk Dock Kalender & Export ZIP
panels:
  - col: left | title: Panel Riwayat Versi (v1..vN) & Status Final | kind: list | items: Daftar Versi + Delta Skor, Badge Aktif, Tombol Rollback, Tombol Tandai Final | desc: Kontrol versi non-destruktif per klip
  - col: right | title: Tab 3: Editor Prompt, Chip Preset, Dry-Run Diff & Subtitle Inline | kind: form | items: Daftar Chip Preset Cepat, Kotak Prompt Bebas, Tabel Diff Before vs After, Editor Typo Subtitle Inline | desc: Ruang revisi terarah berbasis kontrak EDL
  - col: right | title: Panel Dewan Kritikus AI (9 Lensa Terkurasi) | kind: card | items: 4 Preset Dua Kutub, Pemilih 1-3 Peran Kritikus, Rekomendasi Terverifikasi Engine Manifest, 1-Klik Terapkan ke Prompt | desc: Masukan penyutradaraan bebas AI slop
filters: Pemilih Versi Riwayat (v1..vN) | Pemilih Peran Dewan Kritikus (9 peran, maks 3 sekaligus)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Iterative Prompt Re-Editor & Versioning (M8 / M21)
actors:
  - id: creator | label: Kreator Clipper | type: person | side: left | role: Pengarah Revisi & Penentu Versi Final
  - id: patchApi | label: Express EDL Patcher, Critic Council & FFmpeg | type: system | side: right | role: Patcher Anti-Halusinasi, Renderer v(N+1) & Evaluator
usecases:
  - id: UC-01 | label: Pratinjau & Eksekusi Revisi via Prompt / Preset Cepat | summary: Kreator memilih preset cepat/prompt, mengecek dry-run diff, lalu merender v(N+1)
  - id: UC-02 | label: Koreksi Typo Subtitle Secara Inline | summary: Kreator memperbaiki ejaan nama merek/produk langsung pada daftar baris subtitle
  - id: UC-03 | label: Konsultasi Dewan Kritikus AI (9 Peran Grounded) | summary: Kreator menggabungkan 1-3 lensa kritikus dan langsung menerapkan saran ke kotak prompt
  - id: UC-04 | label: Rollback Versi & Approval Final | summary: Kreator membandingkan v1 vs v2, melakukan rollback instan, atau menandai klip Final
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -> patchApi
  - UC-03 -> patchApi
  - UC-04 -> patchApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Regenerate `v1 -> v2` + Sinkronisasi Playbook)**:
  - *Pre-Condition*: Klip sudah memiliki minimal `v1` dan user mengisi minimal 1 dari `userPrompt`, `presetCodes`, atau `subtitleOverrides`.
  - *Post-Condition*: Patch lolos `verifyAndDiffEdlPatch()`, FFmpeg menulis berkas baru ke `storage/renders/<batch>/<clip>/v(N+1)/`, audio mute terverifikasi `< -60 dB`, dan Upload Playbook otomatis sinkron.
- **UC-04 (Rollback & Final)**:
  - *Pre-Condition*: Klip memiliki `>= 2` versi tersimpan di `clip_versions`.
  - *Post-Condition*: `clips.active_version_id` berpindah ke versi pilihan secara instan tanpa render ulang dan `clips.is_approved` terbarui.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["Prompt User + Preset Cepat + Inline Subtitle / Saran Kritikus"] --> B["Dry-Run POST /preview-patch atau POST /regenerate"]
  B --> C["planEdlPatchWithPrompt -> EdlPatchSchema (Zod)"]
  C --> D["verifyAndDiffEdlPatch (Validasi availableSources[] & Diff)"]
  D --> E{"Ada Perubahan Efektif?"}
  E -- "Tidak (No-Op)" --> F["Tolak HTTP 422 PATCH_NO_EFFECTIVE_CHANGE"]
  E -- "Ya" --> G["FFmpeg Render Non-Destruktif ke folder v(N+1)"]
  G --> H["evaluateClipVersion + Simpan clip_versions v(N+1) + Rollback / Final"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Contracts** | `packages/shared/src/index.ts` | `EdlPatchSchema`, `CriticCouncilInputSchema`, & `CriticRoleIdSchema` (9 peran) |
| **Patcher & Critic Services** | `apps/api/src/services/ai/edl-patcher.service.ts`, `apps/api/src/services/ai/critic-council.service.ts` | Terjemahan prompt/preset (`colorGrade`, speed, transition, motion, audio, SFX), `verifyAndDiffEdlPatch()`, Zero Silent No-Op Guard, & Dewan Kritikus berbasis Engine Capability Manifest |
| **Clip Service & Renderer** | `apps/api/src/services/clip.service.ts`, `apps/api/src/services/media/edl-renderer.service.ts`, `apps/api/src/services/media/ass-subtitle.builder.ts` | Eksekusi render versi `v(N+1)`, preservasi `subtitleOverrides`, rollback, & approval Final |
| **Routes & Frontend UI** | `apps/api/src/routes/clip.routes.ts`, `apps/web/pages/clips/[clipId].vue`, `apps/web/components/studio/CriticCouncilPanel.vue` | Endpoint `/preview-patch`, `/regenerate`, `/critic-review`, `/active-version`, `/approve` serta antarmuka 3 tema |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `POST /api/clips/:clipId/preview-patch` | Wajib Cookie | `{ userPrompt, presetCodes, subtitleOverrides }` | `200 OK` tabel diff *Before vs After* tanpa merender FFmpeg |
| `POST /api/clips/:clipId/regenerate` | Wajib Cookie | `{ userPrompt, presetCodes, subtitleOverrides }` | `201 Created` versi `v(N+1)` / `400 EMPTY_REGENERATE_INSTRUCTION` / `422 PATCH_NO_EFFECTIVE_CHANGE` |
| `POST /api/clips/:clipId/critic-review` | Wajib Cookie | `{ roleIds (1-3 peran), focusNote? }` | `200 OK` masukan terstruktur Dewan Kritikus + saran prompt siap pakai |
| `PATCH /api/clips/:clipId/active-version` | Wajib Cookie | `{ versionId }` | `200 OK` rollback instan ke versi pilihan |
| `PATCH /api/clips/:clipId/approve` | Wajib Cookie | `{ isApproved: boolean }` | `200 OK` status `FINAL` untuk Kalender & ZIP |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Zero Silent No-Op & Anti-Hallucination Guard (`M21`)**: `verifyAndDiffEdlPatch()` memvalidasi `mediaAssetId` terhadap `availableSources[]` dan menolak patch kosong (`422 PATCH_NO_EFFECTIVE_CHANGE`) agar CPU tidak membuang waktu merender kloningan `v1`.
2. **Engine-Grounded Critic Council**: Dewan Kritikus hanya boleh menyarankan aksi yang didukung manifest FFmpeg lokal (dilarang menyarankan CGI/aktor fiktif).
3. **Non-Destructive Versioning**: Folder `v1/`, `v2/`, `v3/` terisolasi penuh; `stream-video?versionId=...` memungkinkan perbandingan visual sebelum rollback.
4. **Kunci Audio Live Brief (`M23B`)**: Bila campaign berkategori `strict_keep_original`, patcher mengunci agar prompt tidak merusak audio live asli atau mengubah kecepatan di luar `1.0x`.

---

## 6. Ketergantungan Lintas Modul

- **Master Presets (`master-presets-doctor.md`)**: Menyediakan chip dinamis `category = 'prompt_preset'` di Tab Edit Ulang.
- **Viral Score & Playbook (`viral-score-dan-playbook.md`)**: Menghitung ulang skor dan menyinkronkan panduan audio Playbook setiap kali `v(N+1)` selesai.
- **Visual Timeline Editor (`visual-timeline-editor.md`)**: Berbagi tabel `clip_versions` dan panel Riwayat Versi yang sama.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek riwayat revisi versi sebuah klip beserta prompt & skor viral (read-only)
SELECT clip_id, version_number, user_prompt, viral_score_total, render_duration_ms, created_at
FROM clip_versions
ORDER BY created_at DESC
LIMIT 20;

# Cek daftar chip Preset Cepat Lapangan aktif di master_presets (read-only)
SELECT code, label_id, is_active, sort_order
FROM master_presets
WHERE category = 'prompt_preset'
ORDER BY sort_order ASC;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `clips`, `clip_versions`, & `master_presets` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg lokal untuk merender folder versi non-destruktif `v(N+1)` |
| `BYOK_ENCRYPTION_KEY` | Opsional | Dekripsi kunci AI BYOK untuk prompt patcher kompleks & Dewan Kritikus AI |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/clips/:clipId` (`POST /regenerate`) | Pilih chip `mute_original_audio` + naikkan subtitle -> klik **Regenerate Versi v2** | `v2` dirender di folder baru, `ffprobe` memverifikasi `meanVolumeDb < -60 dB`, Playbook berubah ke `Audio Asli Di-Mute Penuh (0%)` |
| `FN-02` | Dry-Run & Dewan Kritikus (`POST /preview-patch`, `/critic-review`) | Jalankan review 2 peran kritikus lalu klik **Pratinjau Perubahan** | Daftar kritik grounded tampil, tabel diff *Before vs After* tampil akurat sebelum FFmpeg berjalan |
| `FN-03` | Rollback & Final (`PATCH /active-version`, `/approve`) | Klik kartu `v1` -> klik **Rollback** -> klik **Tandai Final** | `clips.active_version_id === v1.id` dan `clips.is_approved === true` tanpa render ulang |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Kirim regenerate tanpa prompt, preset, maupun subtitle override | Validasi controller `EMPTY_REGENERATE_INSTRUCTION` | Ditolak HTTP `400` sebelum menyentuh AI/FFmpeg |
| `EXC-02` | Instruksi menghasilkan EDL identik 100% dengan versi aktif | Zero Silent No-Op Guard `verifyAndDiffEdlPatch()` | Ditolak HTTP `422 PATCH_NO_EFFECTIVE_CHANGE` |
| `EXC-03` | Akses endpoint edit klip tanpa cookie login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Tab Edit Prompt (`M8`)** vs **Tab Timeline Visual (`M12`)** | `/clips/:clipId` Tab 3 vs Tab 4 | Tab Edit Prompt menerjemahkan instruksi bahasa alami, chip preset, & saran Dewan Kritikus menjadi patch EDL; Tab Timeline Visual memberikan kendali langsung slider trim, split, zoom, & audio track per segmen. |
| **Edit 1 Klip (`/clips/:clipId`)** vs **Target Matrix Batch (`/campaigns/:id/studio`)** | `/clips/:clipId` vs `/campaigns/:id/studio` | Target Matrix mengatur konfigurasi awal seluruh variasi batch (`M6`); Re-Editor hanya menyentuh 1 klip spesifik secara non-destruktif. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M7-M8` & `M21`**: `apps/api/src/__tests__/m7-m8.score-playbook-reedit.test.ts` dan `apps/api/src/__tests__/m21.cover-download-and-critic-council.test.ts` memverifikasi mute `< -60 dB`, sinkronisasi Playbook, rollback, Dewan Kritikus 9 peran, Dry-Run Diff, & Zero Silent No-Op Guard `422`.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-26` | `v1.0.0-M8` | Rilis Iterative Prompt Re-Editor (`edl-patcher.service.ts`), Preset Cepat dinamis, Inline Subtitle Editor, Non-Destructive Versioning (`v1..vN`), Rollback, & Approval Final. |
| `2026-11-28` | `v1.6.0-M21` | Tambah Panel Dewan Kritikus AI 9 peran (`CriticCouncilPanel.vue`), patch `colorGrade`/speed/transition/motion, Dry-Run `POST /preview-patch`, & Zero Silent No-Op Guard `422`. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

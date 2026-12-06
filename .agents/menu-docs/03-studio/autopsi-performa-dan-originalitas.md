---
id: "autopsi-performa-dan-originalitas"
title: "Post-Upload Algorithm Autopsy, Originality Shield & 70/30 Campaign Memory"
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
archify_diagram: "/diagrams/clip-content-rewards/core-architecture.html"
tags: ["algorithm-autopsy", "originality-shield", "phash", "csv-import", "closed-loop-memory", "payout-gate", "M22", "M23B"]
database_tables:
  - "clip_versions"
  - "clip_performance_logs"
  - "campaign_learning_playbooks"
shared_dependencies:
  - "edl-director.service.ts"
  - "render-queue.worker.ts"
  - "llm-json.adapter.ts"
cross_menu_links:
  - "pusat-audit-tim-virtual"
  - "viral-score-dan-playbook"
  - "prompt-reeditor-versioning"
---

# Post-Upload Algorithm Autopsy, Originality Shield & 70/30 Campaign Memory (`M22` / `M23B`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini menutup siklus produksi Content Rewards dari pra-upload hingga evaluasi pasca-upload lewat empat kemampuan terpadu: **Pre-Upload Originality Shield** (anti-duplicate soft advisory), **Post-Upload Algorithm Autopsy 4 Pilar** (Screenshot Analytics Pre-Fill + Form Manual + Bulk CSV Upsert YouTube Studio), **Payout Qualification Gate** (`M23B` minimum views & tabel ER), serta **Rolling Campaign Playbook 70/30** yang melatih AI Director pada batch berikutnya.
2. **Alur & Data Kunci**: Setiap render FFmpeg menyertakan `-map_metadata -1` dan diaudit lokal oleh `originality-shield.service.ts` (64-bit Visual dHash + Struktur Edit + Audio Transform -> `clip_versions.originality_audit_json`). Pasca-upload, `performance-autopsy.service.ts` menyimpan log anti-duplikat di `clip_performance_logs`, membedah penyebab views rendah berkorelasi langsung dengan segmen EDL nyata, lalu `campaign-memory.service.ts` mengompilasi `campaign_learning_playbooks` (ambang minimal `3` sampel + rasio 70% Exploit / 30% Explore).
3. **Dampak Nyata**: Kreator terhindar dari jebakan *Unoriginal Content*, langsung tahu segmen EDL mana yang membuat penonton swipe di detik ke-2, memastikan syarat minimum payout terpenuhi, dan mencegah *overfitting* dari 1 video anomali saat melatih batch berikutnya.

> [!NOTE] **Penjelasan Bahasa Awam**
> Anggap modul ini sebagai **laboratorium bedah performa & pelindung keaslian video** untuk Clipper. Sebelum video di-upload, **Originality Shield** mengecek apakah potongan & metadata video sudah cukup unik agar tidak dianggap re-upload. Setelah tayang, Anda cukup unggah screenshot analitik HP (atau impor CSV YouTube Studio): sistem langsung mendiagnosis apakah masalah ada di hook 3 detik pertama, memeriksa apakah views & ER sudah lolos syarat pencairan payout, lalu menyimpan pelajarannya agar video batch berikutnya otomatis lebih tajam!

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Originality Shield, Tab Autopsi 4 Pilar & Campaign Memory 70/30 | route: /clips/:clipId & /campaigns/:id/studio | layout: shield-card-plus-autopsy-panel
header: breadcrumb: Campaign > Inspektor Klip > Tab 5 Autopsi | title: Algorithm Autopsy 4 Pilar, Originality Shield & Memori 70/30 | subtitle: Audit keaslian dHash lokal, ekstraksi screenshot pre-fill 2 detik, Bulk CSV YouTube, Payout Gate & memori AI Director | badge: M22 / M23B AKTIF ($0)
buttons:
  - secondary | Pindai Ulang Originality Shield | #btn-scan-originality | Menghitung ulang 64-bit Visual dHash, Struktur Edit, & Audio Transform
  - primary | Unggah Screenshot Analytics (Pre-Fill) | #btn-upload-screenshot | Membaca angka Views/Stayed/Drop via Vision AI ke form tanpa menyimpan paksa
  - primary | Konfirmasi & Jalankan Autopsi 4 Pilar | #btn-run-autopsy | Menyimpan metrik terkonfirmasi, cek Payout Gate, & membedah korelasi segmen EDL
  - secondary | Kirim Resep Perbaikan ke Tab Edit Prompt | #btn-send-autopsy-prompt | Meneruskan perbaikan konkret langsung ke Tab Edit Ulang (M8)
  - secondary | Impor Bulk CSV YouTube Studio | #btn-import-yt-csv | Bulk Upsert mingguan di /campaigns/:id/studio tanpa menggandakan sampel
panels:
  - col: left | title: Kartu Originality Shield (Soft Advisory Non-Blocking) | kind: card | items: Skor 0-100, Visual dHash Delta %, Struktur Edit, Audio Transform / Mode Aman Musik Live, Saran Anti-Duplikat | desc: Peringatan lembut tanpa memblokir tombol unduh MP4
  - col: right | title: Tab 5 Autopsi: Form Pre-Fill, Gerbang Payout & 4 Pilar Diagnosis | kind: form-card | items: Form Views/Stayed/Avg%/Drop/Likes/Comments, Status Layak Payout (Views & ER), Verdict & 4 Kartu Pilar Berkorelasi Segmen EDL | desc: Bedah performa nyata per klip
  - col: bottom | title: Panel Rolling Campaign Playbook 70/30 (di Studio Campaign) | kind: card | items: Status Kematangan (Collecting/Emerging/Proven), 3 Winning Hooks, 3 Retention Killers, Active Guardrails (>= 3 sampel) | desc: Memori terdistilasi ~200 token yang masuk otomatis ke AI Director
filters: Platform Log (TikTok / Instagram Reels / YouTube Shorts / YouTube Long) | Sumber Data (Manual / Screenshot / CSV)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Post-Upload Algorithm Autopsy & 70/30 Memory (M22 / M23B)
actors:
  - id: creator | label: Kreator Clipper | type: person | side: left | role: Pengunggah & Analis Performa Campaign
  - id: autopsyApi | label: Express Originality, Autopsy & Memory API | type: system | side: right | role: Auditor dHash, Pre-Fill Vision, Payout Gate & Playbook 70/30
usecases:
  - id: UC-01 | label: Periksa Originality Shield Sebelum Upload | summary: Sistem menghitung dHash visual, transformasi struktur & audio, dan memberi saran lembut anti-duplikat
  - id: UC-02 | label: Ekstrak Screenshot Pre-Fill & Konfirmasi Autopsi 4 Pilar | summary: Kreator mengecek angka hasil pre-fill selama 2 detik lalu menjalankan bedah 4 pilar berkorelasi segmen EDL & cek Payout Gate
  - id: UC-03 | label: Impor Bulk CSV YouTube Studio Anti-Duplikat | summary: Kreator mengunggah CSV mingguan untuk Bulk Upsert performa seluruh video dalam 1 campaign
  - id: UC-04 | label: Distilasi Rolling Campaign Playbook 70/30 ke AI Director | summary: Sistem menaikkan pola konsisten (>= 3 sampel) menjadi guardrail aktif hemat token untuk batch berikutnya
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -> autopsyApi
  - UC-02 -> autopsyApi
  - UC-03 -> autopsyApi
  - UC-04 -> autopsyApi
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-02 (Screenshot Pre-Fill -> Konfirmasi -> Autopsi 4 Pilar)**:
  - *Pre-Condition*: Klip telah tayang di platform target dan user membuka Tab 5 `Autopsi` di `/clips/:clipId`.
  - *Post-Condition*: `extract-screenshot` mengisi form (belum menyentuh DB); setelah klik Konfirmasi, `clip_performance_logs` diperbarui, status kelayakan payout dihitung, dan `campaign_learning_playbooks` ikut diregenerasi.
- **UC-03 & UC-04 (Bulk CSV Upsert -> Status `PROVEN` >= 5 Sampel)**:
  - *Pre-Condition*: User mengunggah file CSV YouTube Studio di `/campaigns/:id/studio`.
  - *Post-Condition*: Baris ringkasan `Total` diabaikan, re-import file sama memperbarui angka (`updated`) tanpa menambah baris duplikat, dan guardrail kuat aktif setelah `>= 3` sampel konsisten.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["FFmpeg Render (-map_metadata -1)"] --> B["originality-shield.service.ts (64-bit dHash + Struktur + Audio)"]
  B --> C["Upload ke TikTok / Instagram Reels / YouTube Shorts"]
  C --> D["Upload Screenshot (Pre-Fill Only) / Input Manual / Bulk CSV YouTube"]
  D --> E["Konfirmasi 2 Detik -> POST /performance (Autopsi 4 Pilar x EDL + Payout Gate)"]
  E --> F["rebuildCampaignLearningPlaybook (Ambang >= 3 Sampel, 70% Exploit / 30% Explore)"]
  F --> G["Injeksi Hemat Token (~200 Token) ke AI Director Batch Berikutnya"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Database & Shared** | `apps/api/prisma/schema.prisma`, `packages/shared/src/index.ts` | Tabel `clip_performance_logs`, `campaign_learning_playbooks`, `clip_versions.originality_audit_json`, & 5 kontrak Zod M22 |
| **Backend Services** | `apps/api/src/services/media/originality-shield.service.ts`, `apps/api/src/services/ai/performance-autopsy.service.ts`, `apps/api/src/services/ai/campaign-memory.service.ts`, `apps/api/src/services/performance.service.ts` | Audit 64-bit dHash (dengan fallback aman bila raw telah diarsip ringan), normalisasi angka `1.2K`/`14,5 rb`, Payout Gate, Bulk Upsert CSV RFC-4180, & memori 70/30 |
| **Routes & Frontend** | `apps/api/src/routes/performance.routes.ts`, `apps/web/components/studio/PerformanceAutopsyPanel.vue`, `apps/web/components/studio/CampaignMemoryPanel.vue`, `apps/web/pages/clips/[clipId].vue` | Endpoint `/originality-audit`, `/extract-screenshot`, `/performance`, `/learning-playbook`, `/import-csv` & panel 3 tema |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Multipart | Response / Status |
| :--- | :---: | :--- | :--- |
| `POST /api/clips/:clipId/originality-audit` | Wajib Cookie | `{ versionId? }` | `200 OK` hasil audit dHash + struktur + audio (soft advisory) |
| `POST /api/clips/:clipId/performance/extract-screenshot` | Wajib Cookie | `multipart/form-data` (`screenshot`, <= 8 MB) | `200 OK` prefill angka form (0 tulis DB) |
| `POST /api/clips/:clipId/performance` | Wajib Cookie | `PerformanceMetricInput` | `201 Created` Autopsi 4 Pilar + Payout Gate + pembaruan Playbook 70/30 |
| `GET /api/campaigns/:id/learning-playbook` | Wajib Cookie | - | `200 OK` status kematangan (`collecting`/`emerging`/`proven`) & 3 daftar pola |
| `POST /api/campaigns/:id/performance/import-csv` | Wajib Cookie | `multipart/form-data` (`csv`) | `200 OK` `{ inserted, updated, skippedTotalRows }` |

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Pre-Fill Confirmation Anti-OCR Error**: Endpoint `extract-screenshot` tidak pernah menulis langsung ke DB; angka wajib diverifikasi pengguna sebelum disimpan.
2. **Soft Advisory Originality Shield**: Tidak pernah memblokir unduh MP4/ZIP; mendukung *Mode Aman Musik Live* (`M23B`) agar audio asli 100% tidak salah dinilai sebagai duplikat.
3. **Anti-Overfitting Ambang `>= 3` Sampel & Split 70/30**: `activeGuardrails` kosong pada status `collecting` (`< 3` video) dan setiap batch selalu menyisakan 30% variasi eksplorasi.
4. **Upload Memori Bersih**: Screenshot (`<= 8 MB`, `png`/`jpeg`/`webp`) dan CSV diproses di RAM (`multer.memoryStorage`) tanpa meninggalkan file sampah di disk.

---

## 6. Ketergantungan Lintas Modul

- **Pusat Audit Tim Virtual (`/audit`, `pusat-audit-tim-virtual.md`)**: Membaca `clip_performance_logs` terbaru sebagai angka prefill otomatis saat mengaudit klip Clipper di `/audit`.
- **AI Auto-Editor (`ai-video-generator.md`)**: Menginjeksi ringkasan `campaign_learning_playbooks` (~200 token) ke `edl-director.service.ts`.
- **Storage Maintenance (`maintenance-dan-retensi.md`)**: Bila raw video sudah dihapus via Arsip Ringan (`M18`), `auditClipOriginality()` tetap berjalan mulus dengan fallback Struktur + Audio.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek log performa & verdict autopsi terbaru per campaign (read-only)
SELECT id, campaign_id, clip_id, platform, views, stayed_to_watch_pct, retention_drop_sec, verdict, root_cause_category, updated_at
FROM clip_performance_logs
ORDER BY updated_at DESC
LIMIT 20;

# Cek tingkat kematangan Rolling Campaign Playbook 70/30 (read-only)
SELECT campaign_id, total_samples, winner_count, underperform_count, maturity_level, exploration_ratio_pct, updated_at
FROM campaign_learning_playbooks
ORDER BY updated_at DESC
LIMIT 20;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `clip_performance_logs` & `campaign_learning_playbooks` |
| `FFMPEG_PATH` | Ya | Binary FFmpeg lokal untuk ekstraksi frame 64-bit Visual dHash |
| `BYOK_ENCRYPTION_KEY` | Opsional | Dekripsi kunci Vision AI hanya saat user mengunggah screenshot analytics |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | Kartu Originality Shield (`POST /originality-audit`) | Jalankan audit originalitas pasca-render | Skor `0-100`, Visual dHash Delta %, Struktur, & Audio Unik tersimpan di `clip_versions.originality_audit_json` |
| `FN-02` | Tab 5 Autopsi (`POST /performance`) | Isi `Views=280`, `Stayed=42%`, `Drop=1.8s` lalu klik **Konfirmasi & Jalankan Autopsi 4 Pilar** | Verdict `RE-EDIT HOOK 0-3s`, bukti korelasi `Segmen #1`, memori tetap `collecting` (`activeGuardrails = []`), tombol kirim ke Edit Prompt aktif |
| `FN-03` | Bulk CSV Upsert (`POST /import-csv`) | Impor file CSV YouTube Studio berisi 5 video + 1 baris `Total` sebanyak 2x berturut-turut | Baris `Total` diabaikan, impor ke-2 menghasilkan `inserted=0, updated=5`, status memori naik ke `proven` (`totalSamples = 5`) |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Raw video sudah dihapus via Arsip Ringan (`M18`) saat scan ulang Originality | Fallback `auditClipOriginality()` | Beralih aman ke evaluasi Struktur + Audio + Metadata Strip tanpa error 500 |
| `EXC-02` | Hanya 1 sampel performa tersimpan (`< 3` sampel) | Anti-Overfitting Threshold `campaign-memory.service.ts` | `maturityLevel = 'collecting'` dan `activeGuardrails = []` |
| `EXC-03` | Akses endpoint autopsi/CSV tanpa cookie login | Middleware `requireAuth` | Ditolak HTTP `401 Unauthorized` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Tab Autopsi Klip (`M22`)** vs **Pusat Audit Tim Virtual (`/audit`, `M26E`)** | `/clips/:clipId` vs `/audit` | Tab Autopsi membedah 1 klip Clipper secara mendalam (Screenshot Vision + Bulk CSV YouTube + Payout Gate + Memori 70/30); `/audit` adalah meja rapat 4 peran lintas-konten untuk **Clipper** dan **Affiliate** yang tersambung ke Pin Kalender & Auto-Feed Sprint. |
| **Autopsi Performa (`M22`)** vs **Skor Viral (`M7`)** | Tab 5 vs Tab 1 `/clips/:clipId` | Skor Viral adalah prediksi pra-upload; Autopsi adalah bedah pasca-upload berbasis metrik nyata. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M22` & `M23B`**: `apps/api/src/__tests__/m22.autopsy-originality-memory.test.ts` dan `apps/api/src/__tests__/m23b.music-live-and-payout-gate.test.ts` memverifikasi 64-bit dHash, Autopsi 4 Pilar, Bulk Upsert CSV anti-duplikat, ambang `>= 3` sampel 70/30, & Gerbang Kelayakan Payout.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-29` | `v1.7.0-M22` | Rilis Pre-Upload Originality Shield (`-map_metadata -1` + 64-bit dHash), Post-Upload Algorithm Autopsy 4 Pilar, Bulk CSV Upsert YouTube Studio, & Rolling Campaign Playbook 70/30. |
| `2026-11-29` | `v2.3.0-M23B` | Tambah Mode Aman Musik Live pada Originality Shield & Gerbang Kelayakan Pencairan Payout (minimum views + tabel ER bertingkat). |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

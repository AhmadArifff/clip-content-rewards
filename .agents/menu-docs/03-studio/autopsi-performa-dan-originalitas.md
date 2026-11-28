---
id: "autopsi-performa-dan-originalitas"
title: "Post-Upload Algorithm Autopsy, Originality Shield & 70/30 Campaign Memory"
project: "clip-content-rewards"
category: "03-studio"
route: "/clips/:clipId"
lead_developer: "AhmadArifff"
status: "Done"
last_commit: "HEAD"
last_updated: "2026-11-29"
tags: ["algorithm-autopsy", "originality-shield", "phash", "csv-import", "closed-loop-memory", "cpm"]
database_tables:
  - "clip_versions"
  - "clip_performance_logs"
  - "campaign_learning_playbooks"
---

# Post-Upload Algorithm Autopsy, Originality Shield & 70/30 Campaign Memory

> **Informasi Modul**: Route: `/clips/:clipId` (Kartu Originality Shield + Tab 5 `Autopsi`) & `/campaigns/:id/studio` (Panel `Rolling Campaign Playbook & Import CSV`) | Penanggung Jawab: **AhmadArifff** | Status: **`Done`** | Terakhir Diperbarui: **2026-11-29**

---

## 1. Ringkasan Eksekutif (3 Kalimat Inti)

1. **Fungsi Produk**: Menutup siklus produksi Content Rewards dari pra-upload hingga evaluasi pasca-upload guna memaksimalkan CPM/Views, dengan tiga mesin terpadu: **Pre-Upload Anti-Duplicate Originality Shield**, **Post-Upload Algorithm Autopsy 4 Pilar** (Screenshot Vision Pre-Fill + Form Manual + Bulk CSV Upsert), dan **Rolling Campaign Playbook 70/30** yang memberi memori ke AI Director.
2. **Alur & Mesin Utama**: Setiap render FFmpeg kini menyertakan `-map_metadata -1` dan diaudit lokal oleh `originality-shield.service.ts` (64-bit Visual dHash + Struktur Edit + Sidik Jari Audio, bersifat rekomendasi lembut tanpa memblokir ekspor); pasca-upload, `performance-autopsy.service.ts` membedah penyebab views rendah berkorelasi langsung dengan segmen EDL nyata; lalu `campaign-memory.service.ts` mendistilasi pola pemenang/gagal ke `CampaignLearningPlaybook` dengan ambang sampel minimal `3` video (`collecting`/`emerging`/`proven`) dan rasio `70% Eksploitasi / 30% Eksplorasi`.
3. **Dampak Nyata**: Kreator tidak lagi menebak kenapa video mentok 200 views atau swipe-away tinggi, terhindar dari jebakan filter *Unoriginal Content* dan *overfitting* 1 video anomali, serta bisa langsung mengirim resep perbaikan ke Tab Edit Prompt dalam 1 klik.

---

## 2. Core Flow & Topologi Arsitektur

### Alur Kerja Normal (Happy Path)
1. **Pra-Upload (`Originality Shield`)**: Begitu klip selesai dirender, worker & `clip.service.ts` otomatis menghitung `originalityAuditJson` (skor 0-100, risiko `low`/`medium`/`high`, Visual dHash Delta %, Struktur Edit, Audio Transform). Jika risiko sedang/tinggi, kreator dapat menekan 1-klik **Terapkan Saran Anti-Duplikat ke Edit Prompt** atau tetap langsung mengunduh MP4.
2. **Pasca-Upload Harian (`Screenshot Vision Pre-Fill -> Verifikasi 2 Detik -> Autopsi`)**: Di Tab 5 **`Autopsi`** pada `/clips/:clipId`, kreator mengunggah screenshot Analytics HP (`POST /api/clips/:clipId/performance/extract-screenshot`). Gemini Vision mengisi form metrik secara otomatis (**belum disimpan**). Setelah dicek 2 detik, kreator menekan **Konfirmasi & Jalankan Autopsi 4 Pilar** (`POST /api/clips/:clipId/performance`).
3. **Evaluasi Mingguan Volume Besar (`Bulk CSV Upsert`)**: Di `/campaigns/:id/studio`, kreator mengunggah berkas CSV YouTube Studio (`POST /api/campaigns/:campaignId/performance/import-csv`) yang melakukan **Bulk Upsert** berbasis `externalVideoId` / judul tanpa menggandakan baris sampel.
4. **Closed-Loop 70/30 ke AI Director**: Setiap penyimpanan log performa otomatis meregenerasi `CampaignLearningPlaybook`. Saat batch baru digenerate, `render-queue.worker.ts` meneruskan ringkasan terdistilasi (~200 token) ke `edl-director.service.ts` dengan aturan 70% Eksploitasi pola pemenang & 30% Eksplorasi angle baru.

### Diagram Alir Proses (Mermaid)
```mermaid
graph TD
  A["FFmpeg Render (-map_metadata -1)"] --> B["originality-shield.service.ts (64-bit dHash + Struktur + Audio)"]
  B --> C["Upload ke TikTok / YT Shorts / Reels"]
  C --> D["Upload Screenshot Analytics (Pre-Fill Only) / CSV YouTube Studio"]
  D --> E["Konfirmasi 2 Detik -> POST /performance (Autopsi 4 Pilar x EDL)"]
  E --> F["rebuildCampaignLearningPlaybook (Ambang >=3 Video, 70/30)"]
  F --> G["Injeksi Hemat Token ke AI Director Batch Berikutnya"]
```

### Peta Komponen Arsitektur
- **Shared Contracts**: `packages/shared/src/index.ts` (`OriginalityAuditSchema`, `PerformanceMetricInputSchema`, `ScreenshotExtractPrefillSchema`, `PerformanceAutopsySchema`, `CampaignLearningPlaybookDataSchema`)
- **Backend Services**: `apps/api/src/services/media/originality-shield.service.ts`, `apps/api/src/services/ai/performance-autopsy.service.ts`, `apps/api/src/services/ai/campaign-memory.service.ts`, `apps/api/src/services/performance.service.ts`
- **Backend Routes & Controller**: `apps/api/src/routes/performance.routes.ts`, `apps/api/src/controllers/performance.controller.ts`
- **Frontend UI**: `apps/web/components/studio/PerformanceAutopsyPanel.vue`, `apps/web/components/studio/CampaignMemoryPanel.vue`, `apps/web/pages/clips/[clipId].vue`, `apps/web/pages/campaigns/[id]/studio.vue`

---

## 3. Matriks Keterlibatan Basis Data & Storage Lokal

| Tabel Prisma / Storage | Kolom / File Kunci | Tipe Aksi | Skenario Alur | Keterangan & Logika Status |
| :--- | :--- | :--- | :--- | :--- |
| `clip_versions` | `originality_audit_json` | `UPDATE` | **Pre-Upload Shield** | Cache hasil audit Visual dHash, Struktur, & Audio per versi |
| `clip_performance_logs` | `campaign_id`, `clip_id`, `platform`, `external_video_id`, `views`, `stayed_to_watch_pct`, `avg_pct_viewed`, `retention_drop_sec`, `verdict`, `root_cause_category`, `autopsy_json` | `INSERT` / `UPDATE` (Upsert) | **Autopsi & Bulk CSV** | Anti-duplikat berdasarkan `(campaign_id, platform, external_video_id)` atau `(campaign_id, clip_id, platform)` |
| `campaign_learning_playbooks` | `campaign_id`, `total_samples`, `maturity_level`, `exploration_ratio_pct`, `playbook_json` | `UPSERT` | **Closed-Loop Memory** | Ringkasan terdistilasi 3 Winning Hooks, 3 Retention Killers, & 3 Active Guardrails |

---

## 4. Logika Bisnis, Keamanan & Validasi Kunci

1. **Pre-Fill Confirmation Anti-OCR Error**: Endpoint `extract-screenshot` tidak pernah menulis langsung ke database; angka ekstraksi AI selalu melewati verifikasi cepat pengguna di form sebelum disimpan.
2. **Soft Advisory Originality Shield**: Audit tidak pernah memblokir tombol Unduh MP4 maupun Export ZIP agar fleksibel saat butuh tayang cepat.
3. **Anti-Overfitting Sample Threshold & 70/30 Split**: Aturan baru hanya naik ke `activeGuardrails` (`status: 'strong_rule'`) setelah konsisten di minimal `3` video (`collecting` <3 -> hipotesis ringan, `emerging` 3-4, `proven` >=5), dan AI Director menyisakan 30% variasi eksplorasi di setiap batch.
4. **Keamanan Upload Memori**: Screenshot (maks `8 MB`, MIME `png`/`jpeg`/`webp`) dan CSV diproses murni di RAM (`multer.memoryStorage`) tanpa meninggalkan file sampah di disk.

---

## 5. Skenario Edge Cases & Celah Lapangan (*Field Edge-Case & Gap Audit*)

| No | Skenario Edge Case | Potensi Risiko Lapangan | Solusi & Penanganan Sistem |
| :---: | :--- | :--- | :--- |
| 1 | **Screenshot berisi angka singkat `1.2K`, `14,5 rb`, atau durasi `0:18`** | Salah baca angka merusak analisis autopsi. | `parseCompactMetricNumber()` menormalisasi shorthand & durasi, lalu tampil di form *pre-filled* agar user cek 2 detik sebelum simpan. |
| 2 | **Re-import CSV YouTube Studio yang sama tiap minggu** | Jumlah sampel di Memori Campaign membengkak ganda. | Bulk Upsert mengecek `(campaignId, platform, externalVideoId)` terlebih dahulu sehingga memperbarui angka terbaru tanpa menambah baris duplikat. |
| 3 | **1 video kebetulan viral/sepi di awal campaign** | AI Director meniru/memblokir secara berlebihan (*overfitting*). | Status `collecting` (`< 3` sampel) menjaga `activeGuardrails = []` dan memberi instruksi ke AI bahwa pola masih hipotesis awal. |
| 4 | **Raw video sudah dihapus lewat Arsip Ringan (`M18`)** | Scan ulang Originality Shield gagal membuka file raw. | `auditClipOriginality()` otomatis fallback mulus ke perhitungan Struktur Edit + Audio Transform + Metadata Strip tanpa crash. |

---

## 6. Checklist Pengujian & Hasil yang Diharapkan (Smoke Test)

| ID Uji | Skenario Uji | Input Data | Hasil UI yang Diharapkan | Hasil DB / API yang Diharapkan |
| :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Audit Originality Shield | `POST /api/clips/:id/originality-audit` | Badge skor `0-100`, Visual dHash Delta %, Struktur, Audio Unik | `clip_versions.originality_audit_json` tersimpan valid |
| `TC-02` | Simpan Metrik & Autopsi 4 Pilar (`1` sampel) | Views `280`, Stayed `42%`, Drop `1.8s` | Verdict `RE-EDIT HOOK 0-3s`, korelasi `Segmen #1`, memori `collecting` | `clip_performance_logs` +1, `activeGuardrails = []` |
| `TC-03` | Bulk Upsert CSV YouTube Studio (2x import) | CSV 5 video + baris `Total` | Baris `Total` diabaikan; import ke-2 `inserted=0, updated=5`; status naik `PROVEN` | `totalSamples === 5`, `activeGuardrails.length >= 1` (`sampleCount >= 3`) |

---

## 7. Panduan Tanya-Jawab Cepat (*Operational Q&A*)

- **Pertanyaan:** *Apakah saya wajib mengunggah screenshot untuk memakai Autopsi Performa?*
  - **Jawaban:** Tidak. Anda dapat langsung mengetik angka inti di Form Manual Cepat (10 detik) atau mengimpor CSV YouTube Studio di halaman Studio Campaign untuk evaluasi batch mingguan.

---

## 8. Riwayat Perubahan (*Changelog*)

| Tanggal | Commit Hash | Pengembang | Milestone | Ringkasan Perubahan & Dampak |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-29 | `HEAD` | AhmadArifff | **M22 (V2)** | Implementasi Pre-Upload Originality Shield (`-map_metadata -1` + 64-bit Visual dHash + Struktur + Audio), Post-Upload Algorithm Autopsy 4 Pilar (Screenshot Pre-Fill + Manual Confirm + Bulk CSV Upsert), dan Rolling Campaign Playbook 70/30 (`>=3` sampel) terhubung ke AI Director. |

---

## 9. Peta Alur & Flow Testing Per-Konten UI

### 9A. Matriks Keterlacakan Per-Konten

| No | Elemen UI & File Vue | Composable / Client | Endpoint HTTP | Rantai Fungsi Backend | Tabel DB / Storage Terdampak |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Kartu Originality Shield**<br>`apps/web/pages/clips/[clipId].vue` | `apiRequest('/api/clips/:id/originality-audit')` | `POST /api/clips/:clipId/originality-audit` | `performanceController.auditOriginality` -> `auditClipOriginality` | `clip_versions` (`UPDATE`) |
| **2** | **Upload Screenshot Pre-Fill & Form Autopsi**<br>`apps/web/components/studio/PerformanceAutopsyPanel.vue` | `fetch('/extract-screenshot')` & `apiRequest('/performance')` | `POST /api/clips/:clipId/performance/extract-screenshot`, `POST /api/clips/:clipId/performance` | `performanceController` -> `performanceService` -> `runPerformanceAutopsy` -> `rebuildCampaignLearningPlaybook` | `clip_performance_logs` (`UPSERT`), `campaign_learning_playbooks` (`UPSERT`) |
| **3** | **Panel Rolling Playbook & Import CSV**<br>`apps/web/components/studio/CampaignMemoryPanel.vue` | `apiRequest('/learning-playbook')` & `fetch('/import-csv')` | `GET /api/campaigns/:id/learning-playbook`, `POST /api/campaigns/:id/performance/import-csv` | `performanceController` -> `performanceService.importYoutubeStudioCsv` -> `rebuildCampaignLearningPlaybook` | `clip_performance_logs` (`UPSERT`), `campaign_learning_playbooks` (`UPSERT`) |

### 9B. Flow Testing Per-Konten dengan Ilustrasi Data Kasar

#### Konten 1: Autopsi Views Rendah & Kirim Resep ke Edit Prompt
- **Kondisi Awal di Layar:** Klip `v1` terbuka di `/clips/:clipId` Tab **`Autopsi`**.
- **Langkah Uji:** Isi `Views = 280`, `Stayed = 42`, `Drop Grafik = 1.8` -> klik **`Konfirmasi & Jalankan Autopsi 4 Pilar`** -> klik **`Kirim ke Tab Edit Prompt`**.
- **Hasil UI yang Diharapkan:** Muncul verdict `RE-EDIT HOOK 0-3s & RE-UPLOAD`, 4 kartu pilar dengan bukti `Segmen #1`, dan klik tombol langsung berpindah ke Tab `Edit Prompt` dengan resep terisi.
- **Hasil DB yang Diharapkan:** 1 baris `clip_performance_logs` tersimpan dan `campaign_learning_playbooks.totalSamples` bertambah 1.

---

## 10. Disambiguasi Fitur Kembar & Batas Konteks Lintas-Menu

| Topik / Fitur Mirip | Yang Ditangani di Modul INI (M22 Autopsi & Originalitas) | Yang Berada di Modul LAIN | Perbedaan Kunci |
| :--- | :--- | :--- | :--- |
| **Skor Viral vs Autopsi Performa** | Menganalisis **data performa nyata pasca-upload** (views, swipe-away, retensi, CPM) dan melatih Memori 70/30. | Skor Viral (`M7`) & Dewan Kritikus (`M21`) mengevaluasi **prediksi pra-upload** sebelum video ditayangkan. | M7/M21 bersifat *pre-flight prediction*; M22 adalah *post-mortem learning loop* berbasis data nyata. |

- **Batas Tanggung Jawab Modul Ini:**
  - **BERTANGGUNG JAWAB ATAS:** Audit originalitas visual/struktur/audio, ekstraksi screenshot pre-fill, autopsi 4 pilar pasca-upload, bulk upsert CSV YouTube Studio, dan distilasi Rolling Campaign Playbook 70/30.
  - **TIDAK MENANGANI:** Scraping akun pribadi platform maupun eksekusi render FFmpeg secara langsung (diteruskan ke Tab Edit Prompt `M8`/`M21` dan AI Director `M19`).

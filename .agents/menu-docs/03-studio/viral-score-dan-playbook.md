---
id: "viral-score-dan-playbook"
title: "Viral Score Engine, Projected Impact, Critique & Upload Playbook"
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
tags: ["viral-score", "upload-playbook", "brief-compliance", "critique", "safe-zone", "M7", "M17"]
database_tables:
  - "clips"
  - "clip_versions"
  - "generation_batches"
  - "campaign_briefs"
shared_dependencies:
  - "StudioShell.vue"
  - "SafeZoneOverlay.vue"
  - "llm-json.adapter.ts"
  - "content-language.helper.ts"
cross_menu_links:
  - "ai-video-generator"
  - "prompt-reeditor-versioning"
  - "autopsi-performa-dan-originalitas"
---

# Viral Score Engine, Projected Impact, Critique & Upload Playbook (`M7` / `M17`)

---

## 1. Ringkasan Eksekutif & Preview Tata Letak UI (`uimap`)

### 1A. Tiga Kalimat Emas (Executive Summary)
1. **Fungsi Bisnis**: Modul ini mengevaluasi setiap versi hasil render video menggunakan rubrik transparan 6 dimensi (0-100), memeriksa kepatuhan terhadap aturan brief campaign (`PASS`/`WARN`/`FAIL`), memproyeksikan dampak saat di-upload ke audiens target, memberi kritik bertimestamp, serta menyusun **Upload Playbook** siap tempel yang terkunci pada bahasa negara target (`ID`, `US`, `UK`, `MY`, `SG`, `Global`).
2. **Alur & Data Kunci**: Setelah setiap klip selesai dirender FFmpeg, `viral-evaluator.service.ts` menjalankan evaluasi terstruktur Zod via BYOK LLM (dengan fallback deterministik lokal `$0`), menyimpannya pada `clip_versions` (`viral_score_total`, `brief_compliance`, `score_breakdown_json`, `impact_critique_json`, `upload_playbook_json`), dan menautkan panduan audio secara sinkron terhadap kondisi fisik audio aktual pada EDL.
3. **Dampak Nyata**: Kreator dapat langsung memilih variasi berpotensi viral tertinggi di daftar batch, memverifikasi posisi tombol TikTok/YouTube Shorts lewat `SafeZoneOverlay.vue` (kalibrasi proporsi HP 2026), melompat tepat ke detik kritik, dan menyalin caption/hashtag/jadwal upload tanpa melanggar brief maupun salah bahasa pasar.

> [!NOTE] **Penjelasan Bahasa Awam**
> Bayangkan modul ini seperti **juri sekaligus buku panduan upload pribadi** untuk setiap video yang baru selesai diedit. Begitu video jadi, sistem langsung memberi nilai rapor 0-100, mengecek apakah syarat dari brand sudah terpenuhi, memperingatkan jika ada bagian yang terlalu lambat atau suara terlalu keras, lalu menyiapkan judul, caption, hashtag wajib, komentar pin, serta jam tayang terbaik yang tinggal disalin 1 klik ke TikTok, Instagram Reels, atau YouTube Shorts.

### 1B. Preview Tata Letak & Katalog Elemen UI

```uimap
screen: Clip Inspector - Tab Skor Viral, Kritik & Upload Playbook | route: /clips/:clipId | layout: two-column-player-tabs
header: breadcrumb: Campaign > Batch > Inspektor Klip | title: Viral Score, Proyeksi Dampak, Kritik & Upload Playbook | subtitle: Nilai 6 dimensi, audit brief PASS/WARN/FAIL, overlay Safe-Zone 2026, & panduan upload siap tempel | badge: M7 / M17 AKTIF
buttons:
  - secondary | Overlay Safe-Zone: Off / TikTok / YT Shorts | #btn-safezone-toggle | Menampilkan batas zona tombol & caption HP nyata 2026 di atas pemutar video
  - secondary | Lompat ke 00:xx | #btn-seek-critique | Menggeser playhead video langsung ke detik temuan kritik
  - primary | Perbaiki dengan Prompt | #btn-fix-critique | Memindahkan rekomendasi kritik langsung ke Tab Edit Ulang (M8)
  - primary | Salin Semua Playbook | #btn-copy-playbook | Menyalin judul, caption, hashtag, pinned comment, & panduan audio (tahan HTTP LAN)
panels:
  - col: left | title: Pemutar Video 9:16 + SafeZoneOverlay & Riwayat Versi | kind: video-card | items: Video Streaming HTTP 206, Overlay TikTok & YT Shorts, Delta Skor antar Versi (v1 vs v2), Tombol Final | desc: Pratinjau visual area aman tombol aplikasi HP
  - col: right | title: Tab 1: Skor 6 Dimensi, Audit Brief, Proyeksi Dampak & Kritik | kind: card | items: Skor Total 0-100, 6 Bar Dimensi, Status Brief PASS/WARN/FAIL, 4 Kartu Proyeksi Dampak, Daftar Kritik Bertimestamp | desc: Diagnostik mutu konten sebelum tayang
  - col: right | title: Tab 2: Upload Playbook Siap Tempel | kind: card | items: Status Audio Fisik & Instruksi Mixing, 3 Opsi Judul, Caption + Hashtag Wajib, Pinned Comment, Jadwal Zona Waktu Target | desc: Panduan publikasi sinkron 100% dengan file MP4
filters: Filter Ranking Batch (Semua / Skor >= 80 / Brief PASS / Ditandai Final) | Mode Safe-Zone (Off / TikTok / YT Shorts)
```

---

## 2. Use Case (Diagram + Skenario Awam), Alur Proses & Peta Komponen

### 2A. Diagram Use Case Interaktif

```usecase
system: Viral Score Engine & Upload Playbook (M7 / M17)
actors:
  - id: creator | label: Kreator Clipper | type: person | side: left | role: Peninjau Mutu & Pengunggah Klip
  - id: evaluator | label: Express Viral Evaluator & Playbook API | type: system | side: right | role: Penilai 6 Dimensi, Audit Brief & Generator Playbook
usecases:
  - id: UC-01 | label: Ranking & Filter Variasi Batch Terbaik | summary: Kreator menyaring variasi di halaman batch berdasarkan skor >= 80, status Brief PASS, atau tanda Final
  - id: UC-02 | label: Audit 6 Dimensi Skor, Proyeksi Dampak & Kritik | summary: Kreator meninjau kelemahan tiap detik dan melompat langsung ke timestamp video atau ke Tab Edit Prompt
  - id: UC-03 | label: Verifikasi Visual Safe-Zone TikTok & YT Shorts | summary: Kreator mengaktifkan overlay Safe-Zone 2026 di atas video untuk memastikan subtitle & hook bebas tertutup tombol
  - id: UC-04 | label: Salin Upload Playbook Sinkron Audio & Bahasa Negara | summary: Kreator menyalin judul, caption, hashtag wajib, komentar pin, & panduan mixing musik sesuai kondisi MP4
links:
  - creator -> UC-01
  - creator -> UC-02
  - creator -> UC-03
  - creator -> UC-04
  - UC-01 -> evaluator
  - UC-02 -> evaluator
  - UC-04 -> evaluator
```

**Skenario Utama (Pre-Condition & Post-Condition):**
- **UC-01 & UC-02 (Evaluasi Pasca-Render & Inspeksi Kritik)**:
  - *Pre-Condition*: Minimal 1 variasi klip pada batch telah selesai dirender FFmpeg ke `v1` (atau `v(N+1)`).
  - *Post-Condition*: Skor 6 dimensi, kepatuhan brief (`PASS`/`WARN`/`FAIL`), proyeksi dampak, kritik bertimestamp, dan Upload Playbook tersimpan valid di `clip_versions` serta tampil di `/clips/:clipId`.
- **UC-04 (Salin Playbook pada HP via Wi-Fi LAN)**:
  - *Pre-Condition*: User membuka `/clips/:clipId` di desktop atau HP melalui IP LAN HTTP.
  - *Post-Condition*: Seluruh teks Upload Playbook tersalin bersih via Clipboard API atau fallback `textarea` + `execCommand('copy')` dengan bahasa terkunci sesuai negara target.

### 2B. Diagram Alir Proses (Mermaid)

```mermaid
flowchart TD
  A["FFmpeg Render Selesai (v1 / vN)"] --> B["evaluateClipVersion (BYOK LLM / Fallback Deterministik $0)"]
  B --> C["Validasi Zod: ViralScoreCritique & UploadPlaybook"]
  C --> D["Kunci Bahasa Target Negara & Sinkronisasi Audio Fisik EDL"]
  D --> E["Simpan ke clip_versions -> Ranking & Filter di /batches/:batchId"]
  E --> F["Clip Inspector /clips/:clipId + SafeZoneOverlay 2026"]
  F --> G["Seek Timestamp / 1-Klik Perbaiki Kritik (M8) / Salin Playbook"]
```

---

## 3. Arsitektur Layer & Peta Berkas Sumber

| Lapisan | Berkas Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **Shared Contracts** | `packages/shared/src/index.ts` | Kontrak Zod `ViralScoreCritiqueSchema` & `UploadPlaybookSchema` |
| **Evaluator & Language Lock** | `apps/api/src/services/ai/viral-evaluator.service.ts`, `apps/api/src/services/ai/content-language.helper.ts` | Rubrik 6 dimensi, audit brief, proyeksi dampak, kritik bertimestamp, kunci bahasa negara (anti-bocor `#tiktokindonesia` pada pasar US/UK/Global), & sinkronisasi audio fisik |
| **Clip Service & Worker** | `apps/api/src/services/clip.service.ts`, `apps/api/src/workers/render-queue.worker.ts`, `apps/api/src/controllers/clip.controller.ts` | Pemicu evaluasi otomatis pasca-render, verifikasi kepemilikan IDOR (`userId === req.user.sub`), & penyajian detail klip |
| **Frontend UI** | `apps/web/pages/clips/[clipId].vue`, `apps/web/components/studio/SafeZoneOverlay.vue`, `apps/web/pages/campaigns/[id]/batches/[batchId].vue` | Ranking batch, Tab Skor & Kritik, Tab Upload Playbook dengan fallback copy LAN HTTP, & overlay Safe-Zone 2026 |

---

## 4. Kontrak API & Database

| Endpoint | Auth | Payload / Query | Response / Status |
| :--- | :---: | :--- | :--- |
| `GET /api/batches/:batchId` | Wajib Cookie | - | `200 OK` daftar klip terurut skor viral tertinggi + ringkasan kepatuhan brief |
| `GET /api/clips/:clipId` | Wajib Cookie | - | `200 OK` detail klip, seluruh `versions[]` lengkap `scoreBreakdown`, `impactCritique`, `uploadPlaybook`, & delta skor |

**Tabel Prisma Terlibat:** `clip_versions` (`viral_score_total`, `brief_compliance`, `score_breakdown_json`, `impact_critique_json`, `upload_playbook_json`), `clips` (`active_version_id`, `is_approved`), `generation_batches`, & `campaign_briefs` (`parsed_rulebook_json`).

---

## 5. Keamanan, Guardrails & Anti-Slop

1. **Sinkronisasi Audio Fisik ke Upload Playbook**: Instruksi mixing musik di `uploadPlaybook.audioMusicGuide` diturunkan langsung dari `edl.audio.muteOriginal` dan `edl.audio.originalVolume` aktual sehingga tidak pernah bertentangan dengan berkas MP4.
2. **Validasi Skema Zod & Fallback Deterministik**: Keluaran AI divalidasi ketat oleh Zod; bila kuota LLM habis atau error, mesin fallback lokal `$0` menjamin skor dan Playbook tetap lengkap.
3. **Kunci Bahasa Target Negara (`M17`)**: Target `US`/`UK`/`Global` dikunci 100% Bahasa Inggris dengan penyaring blocklist tag lokal Indonesia agar distribusi algoritma tidak melenceng.
4. **Isolasi Kepemilikan Data (IDOR Guard)**: `GET /api/clips/:clipId` selalu memverifikasi `batch.campaign.userId === req.user.sub`.

---

## 6. Ketergantungan Lintas Modul

- **AI Auto-Editor (`ai-video-generator.md`)**: Menghasilkan render `v1` yang langsung dievaluasi modul ini.
- **Iterative Prompt Re-Editor (`prompt-reeditor-versioning.md`)**: Menerima klik tombol **Perbaiki dengan Prompt** dari kartu kritik untuk menghasilkan `v(N+1)` dan perbandingan delta skor.
- **Campaign & Brief Parser (`campaign-dan-brief.md`)**: Menyediakan `parsed_rulebook_json` sebagai acuan audit `PASS`/`WARN`/`FAIL`.

---

## 7. Runbook Operasional & Pemeriksaan Data (Read-Only SQL)

```runbook
# Cek ranking skor viral & status kepatuhan brief terbaru per versi klip (read-only)
SELECT cv.id, cv.clip_id, cv.version_number, cv.viral_score_total, cv.brief_compliance, cv.created_at
FROM clip_versions cv
ORDER BY cv.created_at DESC
LIMIT 20;

# Hitung sebaran kepatuhan brief PASS / WARN / FAIL pada versi aktif (read-only)
SELECT cv.brief_compliance, COUNT(*) AS total, ROUND(AVG(cv.viral_score_total), 1) AS avg_score
FROM clips c
JOIN clip_versions cv ON cv.id = c.active_version_id
GROUP BY cv.brief_compliance;
```

---

## 8. Konfigurasi Environment (Key-Only)

| Nama Variabel | Wajib | Keterangan Fungsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Lokasi SQLite WAL penyimpan `clip_versions` dan `campaign_briefs` |
| `BYOK_ENCRYPTION_KEY` | Opsional | Dekripsi kunci AI BYOK bila evaluasi memakai LLM (otomatis fallback `$0` bila kosong) |

---

## 9. Peta Alur & Flow Testing Per-Konten UI (`9A` & `9B`)

### 9A. Skenario Fungsional Utama (`FN`)

| Kode Uji | Halaman / Endpoint | Langkah Uji | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `FN-01` | `/clips/:clipId` (`GET /api/clips/:clipId`) | Inspeksi `v1` pasca-render target ID TikTok (audio `100%`) | Skor 6 dimensi tampil, audit brief terisi, kritik audio TikTok muncul, Playbook menampilkan jadwal `Asia/Jakarta (WIB)` & status audio `100%` |
| `FN-02` | `SafeZoneOverlay.vue` & Seek Kritik | Klik tombol `TikTok` lalu klik `Lompat ke 00:xx` pada kartu kritik | Overlay batas zona HP 2026 tampil tanpa menghalangi kontrol player; `<video>` melompat tepat ke detik kritik |
| `FN-03` | Salin Playbook di HP LAN HTTP | Klik **Salin Semua Playbook** pada browser HTTP LAN | Teks judul, caption, hashtag, & komentar pin tersalin bersih via Clipboard API atau fallback `textarea` |

### 9B. Skenario Pengecualian & Penjaga (`EXC`)

| Kode Uji | Kondisi Pemicu | Guard yang Bekerja | Hasil Diharapkan |
| :--- | :--- | :--- | :--- |
| `EXC-01` | Target negara `US`/`UK`/`Global` dengan tag Indonesia di brief/LLM | `content-language.helper.ts` & blocklist tag | Playbook terkunci 100% Bahasa Inggris tanpa kebocoran `#tiktokindonesia` |
| `EXC-02` | Kuota BYOK LLM habis (`429`) saat evaluasi pasca-render | Fallback deterministik `viral-evaluator.service.ts` | Skor viral & Playbook tetap terbentuk valid `$0` tanpa menggagalkan render klip |
| `EXC-03` | Akses `/api/clips/:clipId` milik user lain atau tanpa sesi | Middleware `requireAuth` + IDOR ownership check | Ditolak HTTP `401` atau `404` |

---

## 10. Disambiguasi Fitur Kembar Lintas-Menu

| Fitur Serupa | Lokasi | Perbedaan Peran yang Tegas |
| :--- | :--- | :--- |
| **Audit Kepatuhan Brief (`/clips/:clipId`)** vs **Editor Rulebook Brief (`/campaigns/:id/studio`)** | `/clips/:clipId` vs `/campaigns/:id/studio` | Studio Campaign (`M5`) menetapkan & mengedit aturan sumber dari PDF/DOCX; Clip Inspector (`M7`) menilai apakah hasil MP4 memenuhi aturan tersebut (`PASS`/`WARN`/`FAIL`). |
| **Safe-Zone Clipper (`SafeZoneOverlay.vue`)** vs **Safe-Zone Affiliate (`AffiliateSafeZoneOverlay.vue`)** | `/clips/:clipId` vs `/affiliate/studio` | Overlay Clipper memetakan tombol umum TikTok/YT Shorts 2026; Overlay Affiliate menambahkan zona khusus Keranjang Kuning TikTok Shop, Kartu Oranye Shopee, & Banner Hijau Tokopedia. |

---

## 11. Observabilitas & Uji Otomatis

- **Suite Integrasi `M7-M8` & `M17`**: `apps/api/src/__tests__/m7-m8.score-playbook-reedit.test.ts` dan `apps/api/src/__tests__/m17.multivideo-lang-boundary.test.ts` memverifikasi skor 6 dimensi, sinkronisasi audio fisik Playbook, kunci bahasa negara, dan delta skor lintas versi.

---

## 12. Riwayat Perubahan

| Tanggal | Versi | Ringkasan Perubahan |
| :--- | :---: | :--- |
| `2026-11-26` | `v1.0.0-M7` | Rilis Viral Score Engine 6 dimensi, Brief Compliance Checklist, Projected Impact, Kritik bertimestamp, Upload Playbook sinkron audio, ranking batch, & Safe-Zone Overlay. |
| `2026-11-28` | `v1.2.0-M17` | Kunci Bahasa Target Negara pada Upload Playbook (anti-bocor tag lokal pada pasar global) & kalibrasi presisi `SafeZoneOverlay.vue` mengikuti layar HP 2026. |
| `2026-12-06` | `v2.14.0-V3` | Upgrade dokumentasi ke Standar V3 Gold (Ringkasan Awam, `uimap`, `usecase`, `runbook` SQL read-only, `.env` Key-Only, & skenario `FN`/`EXC`). |

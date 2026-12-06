# Indeks Dokumentasi Menu & Modul - `clip-content-rewards` (Standar V3 Gold 22/22)

> **Single Source of Truth (SSOT) Dokumentasi Operasional**: Direktori ini menyimpan dokumentasi seluruh 22 halaman dan modul aplikasi mengikuti **Standar V3 Gold (12 Bagian: Ringkasan Eksekutif & Penjelasan Awam, Preview UI `uimap`, Diagram `usecase` + `mermaid`, Arsitektur Layer, Kontrak API/DB, Guardrails, Runbook SQL Read-Only, `.env` Key-Only, Peta Alur & Flow Testing `9A`/`9B`, Disambiguasi Fitur Kembar, Observabilitas, & Riwayat Perubahan)**. Seluruh dokumen dicerminkan otomatis ke portal SaaS `documentasi-projects` melalui `node .agents/scripts/sync-docs.js`.

---

## Peta Modul Terencana (M4 - M26E)

| No | Kategori | Nama Menu / Modul | Route | Milestone | Status | Berkas Dokumen |
| :-: | :--- | :--- | :--- | :---: | :---: | :--- |
| **01** | **01-pengaturan** | Autentikasi Lokal (Remember Me 30 Hari) & Brankas BYOK API Keys | `/settings/api-keys` | `M4-M25B (V3)` | `Done` | [`01-pengaturan/byok-api-keys.md`](./01-pengaturan/byok-api-keys.md) |
| **02** | **01-pengaturan** | Master Presets Dinamis (41 Presets) & System Doctor | `/settings/presets` | `M4-M25A (V3)` | `Done` | [`01-pengaturan/master-presets-doctor.md`](./01-pengaturan/master-presets-doctor.md) |
| **03** | **02-campaign** | Manajemen Campaign & Parser Brief (`.doc/.docx/.pdf`) + Editable Rulebook | `/campaigns` | `M5-M24A (V3)` | `Done` | [`02-campaign/campaign-dan-brief.md`](./02-campaign/campaign-dan-brief.md) |
| **04** | **02-campaign** | Raw Video Ingestion, Transkrip, Subtitle Detector & Retake Cutter | `/campaigns/:id/studio` | `M5-M25B (V3)` | `Done` | [`02-campaign/raw-media-ingestion.md`](./02-campaign/raw-media-ingestion.md) |
| **05** | **03-studio** | Target Audience Matrix, Multi-Variant Auto-Editor & Smart SFX Engine | `/campaigns/:id/batches/:batchId` | `M6-M25A (V3)` | `Done` | [`03-studio/ai-video-generator.md`](./03-studio/ai-video-generator.md) |
| **06** | **03-studio** | Viral Score, Projected Impact, Critique & Upload Playbook | `/clips/:clipId` | `M7-M17 (V3)` | `Done` | [`03-studio/viral-score-dan-playbook.md`](./03-studio/viral-score-dan-playbook.md) |
| **07** | **03-studio** | Iterative Prompt Re-Editor, Inline Subtitle & Versioning | `/clips/:clipId` | `M8-M21 (V3)` | `Done` | [`03-studio/prompt-reeditor-versioning.md`](./03-studio/prompt-reeditor-versioning.md) |
| **08** | **04-export** | Single Download & Bulk Streaming ZIP Bundle + Storage Hygiene | `/campaigns/:id/batches/:batchId` | `M9-M18 (V3)` | `Done` | [`04-export/download-dan-bundle.md`](./04-export/download-dan-bundle.md) |
| **09** | **03-studio** | Reference Video Pacing Cloner (Style-Only Rhythm & Tempo) | `/pacing` | `M11 (V3)` | `Done` | [`03-studio/reference-pacing-cloner.md`](./03-studio/reference-pacing-cloner.md) |
| **10** | **03-studio** | Visual Multi-Track Timeline Editor Interaktif | `/clips/:clipId` | `M12 (V3)` | `Done` | [`03-studio/visual-timeline-editor.md`](./03-studio/visual-timeline-editor.md) |
| **11** | **03-studio** | Smart Face-Tracking Auto-Crop 9:16 & Cover Frame Selector | `/clips/:clipId` | `M13-M21 (V3)` | `Done` | [`03-studio/smart-autocrop-dan-cover.md`](./03-studio/smart-autocrop-dan-cover.md) |
| **12** | **04-export** | Kalender Timeline Drag & Drop (Google Calendar), Guard Deadline, `.ics` & Export Excel 3-Sheet | `/calendar` | `M14-M26B (V3)` | `Done` | [`04-export/kalender-dan-excel.md`](./04-export/kalender-dan-excel.md) |
| **13** | **03-studio** | Frame-by-Frame Visual Annotation & Brand Asset Kit Reusable | `/brand-kits` | `M15 (V3)` | `Done` | [`03-studio/anotasi-frame-dan-brand-kit.md`](./03-studio/anotasi-frame-dan-brand-kit.md) |
| **14** | **04-export** | Storage Maintenance, Lifecycle Retention & Content Hygiene Center | `/maintenance` | `M18 (V3)` | `Done` | [`04-export/maintenance-dan-retensi.md`](./04-export/maintenance-dan-retensi.md) |
| **15** | **03-studio** | Post-Upload Algorithm Autopsy, Originality Shield & 70/30 Memory | `/clips/:clipId` | `M22-M23B (V3)` | `Done` | [`03-studio/autopsi-performa-dan-originalitas.md`](./03-studio/autopsi-performa-dan-originalitas.md) |
| **16** | **01-pengaturan** | Brief Capability Guard & Radar Kapabilitas Fitur Self-Evolving | `/capabilities` | `M23A-M25C (V3)` | `Done` | [`01-pengaturan/radar-kapabilitas-fitur.md`](./01-pengaturan/radar-kapabilitas-fitur.md) |
| **17** | **03-studio** | Semantic Music Video Studio, Device Feasibility Advisor, Local Renderer, AI/TTS Bridge & SFX | `/music-studio` | `M24A-M25B (V3)` | `Done` | [`03-studio/semantic-music-studio.md`](./03-studio/semantic-music-studio.md) |
| **18** | **01-pengaturan** | Panduan Interaktif Dalam Aplikasi (`/guide`), Tur Per-Menu & Contextual Troubleshooter | `/guide` | `M25C (V3)` | `Done` | [`01-pengaturan/panduan-interaktif-dan-troubleshooter.md`](./01-pengaturan/panduan-interaktif-dan-troubleshooter.md) |
| **19** | **01-pengaturan** | Company Profile Suite (`/`), Context-Aware Login, Workspace Switcher 1-Klik & Tenggat Campaign | `/` | `M26A (V3)` | `Done` | [`01-pengaturan/suite-company-profile-dan-switcher.md`](./01-pengaturan/suite-company-profile-dan-switcher.md) |
| **20** | **05-affiliate** | Brankas Produk Affiliate (TikTok Shop/Shopee/Tokopedia), Parser Anti-Overclaim & Brankas Talent UGC | `/affiliate` | `M26C (V3)` | `Done` | [`05-affiliate/brankas-produk-dan-ugc.md`](./05-affiliate/brankas-produk-dan-ugc.md) |
| **21** | **05-affiliate** | Studio Generator Video Affiliate 3-Tier (`$0` CPU), Safe-Zone Keranjang Marketplace & Sprint 7 Hari Kalender | `/affiliate/studio` | `M26D (V3)` | `Done` | [`05-affiliate/generator-video-affiliate-3tier.md`](./05-affiliate/generator-video-affiliate-3tier.md) |
| **22** | **05-affiliate** | Pusat Audit & Evaluasi Tim Virtual 4 Peran (Clipper & Affiliate) + Auto-Feed Sprint 70/30 | `/audit` | `M26E (V3)` | `Done` | [`05-affiliate/pusat-audit-tim-virtual.md`](./05-affiliate/pusat-audit-tim-virtual.md) |

---

## 4 Dokumen Fondasi Global (Otomatis Dicerminkan via `sync-docs.js`)

1. [../rules/10-architecture.md](../rules/10-architecture.md) -> `system-architecture.md`
2. [../rules/50-video-ai-pipeline.md](../rules/50-video-ai-pipeline.md) -> `video-ai-pipeline.md`
3. [../knowledge/bug-cases.md](../knowledge/bug-cases.md) -> `production-bug-cases.md`
4. [../knowledge/cross-menu-disambiguation.md](../knowledge/cross-menu-disambiguation.md) -> `cross-menu-disambiguation.md`

---

## Template & Sinkronisasi

- Template wajib setiap modul baru: [TEMPLATE-MENU-DOC.md](./TEMPLATE-MENU-DOC.md)
- Simulasi sinkronisasi aman (tanpa menulis keluar workspace): `node .agents/scripts/sync-docs.js --dry-run`
- Sinkronisasi ke portal `documentasi-projects`: `node .agents/scripts/sync-docs.js`

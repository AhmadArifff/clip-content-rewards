import {
  PublicSuiteOverviewSchema,
  type PublicSuiteOverview,
  type ServiceResult
} from '@clip/shared';
import {
  CURRENT_SYSTEM_VERSION,
  ENGINE_CAPABILITY_MANIFEST,
  loadSystemCapabilitySnapshot
} from './system-capability-registry.js';

// Endpoint publik Company Profile wajib 100% zero-PII dan tidak boleh membaca tabel user/campaign/API key.
export const publicSuiteService = {
  getPublicOverview(): ServiceResult<PublicSuiteOverview> {
    const snapshot = loadSystemCapabilitySnapshot();
    const liveCapabilitiesCount = ENGINE_CAPABILITY_MANIFEST.filter(
      (spec) => spec.status === 'supported'
    ).length;

    const payload: PublicSuiteOverview = PublicSuiteOverviewSchema.parse({
      suiteName: 'Clip & Commerce AI Studio',
      suiteTagline:
        'Dua workspace produksi video lokal ($0 biaya render) yang terpisah rapi namun terhubung 1-klik: Clip Content Rewards untuk campaign CPM dan Affiliate Commerce Studio untuk video produk & UGC marketplace.',
      systemVersion: CURRENT_SYSTEM_VERSION,
      localExecutionGuarantee:
        '100% Lokal di Perangkat Anda (FFmpeg + SQLite WAL + Brankas BYOK AES-256-GCM)',
      hardwareProfileNote:
        'CPU-First ramah laptop 8 GB RAM; fitur AI Visual/Avatar opsional selalu melalui gerbang persetujuan biaya & hardware.',
      stats: {
        liveCapabilitiesCount,
        docsIndexedCount: snapshot.docsIndexedCount,
        activeWorkspacesCount: 2,
        inDevWorkspacesCount: 0,
        supportedPlatformsCount: 6
      },
      workspaces: [
        {
          id: 'clipper',
          name: 'Clip Content Rewards',
          shortLabel: 'Clipper Rewards',
          badge: 'LIVE & SIAP PRODUKSI',
          status: 'live',
          tagline:
            'Ubah brief campaign PDF/DOCX dan rekaman mentah (atau lagu sound-only) menjadi batch klip vertikal 9:16 patuh brief, skor viral terukur, serta siap cair payout.',
          moneyPath:
            'Brief Compliance + Hook 3 Detik + Audio QA -> Retensi & Views Tinggi -> Syarat Payout Campaign CPM Cair',
          targetPlatforms: ['TikTok 9:16', 'Instagram Reels', 'YouTube Shorts', 'YouTube 16:9'],
          readyFeatures: [
            'Parser Brief PDF/DOCX + Payout Guard & Kunci Audio Live Asli 100%',
            'AI Auto-Editor Batch 3-10 Variasi (EDL JSON + Safe-Zone + Smart SFX $0)',
            'Semantic Music Video Studio (/music-studio) untuk brief sound-only visual bebas',
            'Retake/Mistake Cutter (Review-Gated) & Audio Mix Loudness QA Meter (BS.1770)',
            'Autopsi Algoritma 4 Pilar, Originality Shield, Brand Kit & Panduan Interaktif (/guide)',
            'Input & Pengingat Tenggat Waktu Campaign (anti-geser timezone WIB)',
            'M26B: Kalender Drag & Drop gaya Google Calendar (Mingguan/Bulanan, Guard Deadline, Anti-Bentrok < 2 jam, Undo 5 detik & Ekspor .ics)',
            'M26E: Pusat Audit & Evaluasi Tim Virtual 4 Peran (/audit) dengan vonis SCALE / ITERATE / KILL'
          ],
          upcomingFeatures: [],
          loginRoute: '/login?workspace=clipper',
          homeRoute: '/campaigns'
        },
        {
          id: 'affiliate',
          name: 'Affiliate Commerce Studio',
          shortLabel: 'Affiliate Studio',
          badge: 'LIVE & SIAP PRODUKSI',
          status: 'live',
          tagline:
            'Workspace terpisah khusus konten afiliasi TikTok Shop, Shopee Video, dan Tokopedia dengan Brankas Produk, UGC wajah/tubuh pemilik, Generator 3-Tier $0, dan rencana Sprint 7 Hari.',
          moneyPath:
            'Info Produk Akurat + Safe-Zone Keranjang Kuning + UGC Konsisten -> Klik Keranjang & Order -> Komisi Afiliasi Cair',
          targetPlatforms: ['TikTok Shop', 'Shopee Video', 'Tokopedia Video'],
          readyFeatures: [
            'M26A: Hub Workspace Affiliate terpisah, Login Kontekstual & Jembatan Switcher 1-Klik',
            'M26B: Mesin Kalender Drag & Drop gaya Google Calendar + Pin Evaluasi H+1/H+3/H+7 + Ekspor .ics',
            'M26C: Brankas Produk (TikTok Shop/Shopee/Tokopedia), Parser Anti-Overclaim ($0 + AI) & Brankas Talent UGC Wajah/Tubuh/Klip',
            'M26D: Generator Video Afiliasi 3-Tier ($0 CPU Tier 1/2 + Tier 3 Guard), Safe-Zone Keranjang & Auto-Generate Sprint 7 Hari',
            'M26E: Pusat Audit Tim Virtual 4 Peran (/audit) + Auto-Feed Sprint 7 Hari Berikutnya (70% Exploit / 30% Explore)',
            'Brankas API BYOK bersama (AES-256-GCM) & System Doctor lokal siap pakai'
          ],
          upcomingFeatures: [],
          loginRoute: '/login?workspace=affiliate',
          homeRoute: '/affiliate'
        }
      ],
      sharedPillars: [
        {
          id: 'single-local-vault',
          title: 'Satu Akun Lokal & Brankas BYOK Bersama',
          status: 'live',
          description:
            'Login sekali untuk dua sistem. Kunci API Gemini, OpenAI, Claude, dan Groq tetap terenkripsi AES-256-GCM di mesin Anda tanpa input ulang.'
        },
        {
          id: 'google-calendar-timeline',
          title: 'Kalender Timeline Drag & Drop (Clipper & Affiliate)',
          status: 'live',
          description:
            'Jadwal upload interaktif bergaya Google Calendar (Mingguan & Bulanan) lengkap guard deadline campaign, anti-bentrok < 2 jam, Undo 5 detik, & ekspor .ics.'
        },
        {
          id: 'virtual-team-audit',
          title: 'Hub Audit & Evaluasi Tim Virtual 4 Peran (/audit)',
          status: 'live',
          description:
            'Evaluasi terstruktur Pre-Flight, H+1, H+3, H+7 hingga H+30 dari 4 sudut pandang independen untuk menghasilkan vonis Scale, Iterate, atau Kill + Auto-Feed Sprint 7 Hari.'
        },
        {
          id: 'guided-troubleshooter',
          title: 'Panduan Interaktif & Laci Solusi (/guide)',
          status: 'live',
          description:
            'Checklist kesiapan studio live, tur langkah demi langkah per menu, dan pencocokan solusi otomatis berbasis kode kendala aktual.'
        }
      ],
      roadmap: [
        {
          code: 'M26A',
          title: 'Company Profile, Login Kontekstual, Switcher 1-Klik & Tenggat Campaign',
          status: 'live',
          statusLabel: 'Aktif Sekarang',
          workspaceScope: 'shared',
          summary:
            'Beranda Suite (/), endpoint overview publik zero-PII, pemilihan workspace sejak login, switcher 1-klik di 3 tema, hub Affiliate jujur, dan tenggat waktu campaign.'
        },
        {
          code: 'M26B',
          title: 'Kalender Timeline Interaktif Drag & Drop Gaya Google Calendar',
          status: 'live',
          statusLabel: 'Aktif Sekarang',
          workspaceScope: 'shared',
          summary:
            'Tampilan bulanan & mingguan drag-and-drop dengan animasi halus, penjaga deadline campaign Clipper, deteksi bentrok < 2 jam, penanda evaluasi H+1/H+3/H+7, ekspor .ics, dan tombol pindah cepat mobile.'
        },
        {
          code: 'M26C',
          title: 'Brankas Produk Affiliate, Info Parser Anti-Overclaim & Talent UGC',
          status: 'live',
          statusLabel: 'Aktif Sekarang',
          workspaceScope: 'affiliate',
          summary:
            'Unggah foto/video produk + deskripsi untuk TikTok Shop, Shopee, Tokopedia, Parser Anti-Overclaim ($0 + AI opt-in), serta Brankas Talent UGC wajah/tubuh/klip/suara berizin eksplisit.'
        },
        {
          code: 'M26D',
          title: 'Generator Video Afiliasi 3-Tier & Safe-Zone Keranjang Marketplace',
          status: 'live',
          statusLabel: 'Aktif Sekarang',
          workspaceScope: 'affiliate',
          summary:
            'Render lokal $0 (Tier 1 Real UGC & Tier 2 2.5D) dan Guard Tier 3 Avatar, lengkap Safe-Zone Keranjang Kuning/Oranye/Hijau, BS.1770 QA, dan auto-isi sprint 7 hari ke Kalender.'
        },
        {
          code: 'M26E',
          title: 'Hub Audit & Evaluasi Tim Virtual 4 Peran (Clipper + Affiliate)',
          status: 'live',
          statusLabel: 'Aktif Sekarang',
          workspaceScope: 'shared',
          summary:
            'Meja evaluasi kinerja H+1/H+3/H+7/H+14/H+30 dengan 4 peran independen (Creative, Editor QA, Growth Analyst, Revenue Manager) yang langsung memasok Sprint 7 Hari 70/30.'
        }
      ],
      generatedAt: new Date().toISOString()
    });

    return {
      ok: true,
      data: payload
    };
  }
};

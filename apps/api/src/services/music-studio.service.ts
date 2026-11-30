import fs from 'node:fs';
import path from 'node:path';
import type { MusicStudioProject } from '@prisma/client';
import {
  BriefRulebookSchema,
  MusicBeatGridSchema,
  MusicHookCaptionKitSchema,
  MusicStoryboardSchema,
  type AnalyzeMusicManualInput,
  type BriefAiVisualPolicy,
  type BriefRulebook,
  type CreateMusicProjectInput,
  type DeviceFeasibilityReport,
  type GenerateMusicStoryboardInput,
  type MusicAudioSourceMode,
  type MusicBeatGrid,
  type MusicHookCaptionKit,
  type MusicOutputAudioMode,
  type MusicProjectEngineTier,
  type MusicStoryboard,
  type ServiceResult,
  type UpdateMusicProjectInput,
  type UpdateMusicStoryboardInput
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { evaluateDeviceFeasibilityWithOptionalAi } from './ai/feasibility-advisor.service.js';
import { getActiveKeyForRole } from './ai/llm-json.adapter.js';
import { transcribeMediaWithAutoChunking } from './ai/stt.adapter.js';
import { probeDeviceHardwareProfile } from './device-profiler.service.js';
import {
  analyzeUploadedAudioBeatGrid,
  buildManualBeatGrid,
  generateSemanticMusicStoryboard,
  lintInstagramAgentHookAndCaption,
  probeAudioDurationSec
} from './music-semantic-analyzer.service.js';

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.mp4', '.mov']);

export interface SerializedMusicProject {
  id: string;
  campaignId: string | null;
  campaignTitle: string | null;
  title: string;
  selectedEngineTier: MusicProjectEngineTier;
  audioSourceMode: MusicAudioSourceMode;
  outputAudioMode: MusicOutputAudioMode;
  aiVisualPolicy: BriefAiVisualPolicy;
  audioFilePath: string | null;
  audioOriginalName: string | null;
  audioDurationSec: number | null;
  officialSoundUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  genre: string | null;
  mood: string | null;
  bpm: number;
  lyricsText: string | null;
  beatGrid: MusicBeatGrid | null;
  storyboard: MusicStoryboard | null;
  hookCaptionKit: MusicHookCaptionKit | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function safeParseJson<T>(raw: string | null | undefined, parser: { parse: (v: unknown) => T }): T | null {
  if (!raw) return null;
  try {
    return parser.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

function serializeProject(
  row: MusicStudioProject & { campaign?: { id: string; title: string } | null }
): SerializedMusicProject {
  return {
    id: row.id,
    campaignId: row.campaignId,
    campaignTitle: row.campaign?.title ?? null,
    title: row.title,
    selectedEngineTier: row.selectedEngineTier as MusicProjectEngineTier,
    audioSourceMode: row.audioSourceMode as MusicAudioSourceMode,
    outputAudioMode: row.outputAudioMode as MusicOutputAudioMode,
    aiVisualPolicy: row.aiVisualPolicy as BriefAiVisualPolicy,
    audioFilePath: row.audioFilePath,
    audioOriginalName: row.audioOriginalName,
    audioDurationSec: row.audioDurationSec,
    officialSoundUrl: row.officialSoundUrl,
    songTitle: row.songTitle,
    artistName: row.artistName,
    genre: row.genre,
    mood: row.mood,
    bpm: row.bpm,
    lyricsText: row.lyricsText,
    beatGrid: safeParseJson(row.beatGridJson, MusicBeatGridSchema),
    storyboard: safeParseJson(row.storyboardJson, MusicStoryboardSchema),
    hookCaptionKit: safeParseJson(row.hookCaptionKitJson, MusicHookCaptionKitSchema),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

async function loadCampaignRulebookForUser(
  userId: string,
  campaignId: string | null | undefined
): Promise<{ campaignTitle: string; rulebook: BriefRulebook | null } | null> {
  if (!campaignId) return null;
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, userId },
    include: { brief: true }
  });
  if (!campaign) return null;
  const rulebook = safeParseJson(campaign.brief?.parsedRulebookJson, BriefRulebookSchema);
  return {
    campaignTitle: campaign.title,
    rulebook
  };
}

export const musicStudioService = {
  async getDeviceReadiness(params: {
    userId: string;
    forceRefresh?: boolean;
    aiVisualPolicy?: BriefAiVisualPolicy;
    campaignId?: string;
    useAiDeepExplanation?: boolean;
  }): Promise<ServiceResult<DeviceFeasibilityReport>> {
    // Aturan strictest-wins: jika proyek ATAU brief campaign melarang AI visual, kunci ke forbidden_no_ai
    let effectivePolicy: BriefAiVisualPolicy = params.aiVisualPolicy ?? 'allowed';
    if (params.campaignId) {
      const linked = await loadCampaignRulebookForUser(params.userId, params.campaignId);
      if (linked?.rulebook?.aiVisualPolicy === 'forbidden_no_ai') {
        effectivePolicy = 'forbidden_no_ai';
      }
    }

    const hardware = await probeDeviceHardwareProfile({ forceRefresh: params.forceRefresh });
    const report = await evaluateDeviceFeasibilityWithOptionalAi({
      userId: params.userId,
      hardware,
      aiVisualPolicy: effectivePolicy,
      useAiDeepExplanation: params.useAiDeepExplanation
    });

    return { ok: true, data: report };
  },

  async listProjects(
    userId: string,
    campaignId?: string
  ): Promise<ServiceResult<SerializedMusicProject[]>> {
    const rows = await prisma.musicStudioProject.findMany({
      where: {
        userId,
        ...(campaignId ? { campaignId } : {})
      },
      include: {
        campaign: { select: { id: true, title: true } }
      },
      orderBy: { updatedAt: 'desc' },
      take: 40
    });

    return {
      ok: true,
      data: rows.map(serializeProject)
    };
  },

  async getProject(userId: string, projectId: string): Promise<ServiceResult<SerializedMusicProject>> {
    const row = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId },
      include: { campaign: { select: { id: true, title: true } } }
    });
    if (!row) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }
    return { ok: true, data: serializeProject(row) };
  },

  async createProject(
    userId: string,
    input: CreateMusicProjectInput
  ): Promise<ServiceResult<SerializedMusicProject>> {
    let linkedCampaignId: string | null = null;
    let inheritedPolicy: BriefAiVisualPolicy = input.aiVisualPolicy ?? 'allowed';
    let inheritedOutputAudio: MusicOutputAudioMode = input.outputAudioMode ?? 'keep_song_100';

    if (input.campaignId) {
      const linked = await loadCampaignRulebookForUser(userId, input.campaignId);
      if (!linked) {
        return {
          ok: false,
          code: 'CAMPAIGN_NOT_FOUND',
          message: 'Campaign yang ditautkan tidak ditemukan.',
          statusCode: 404
        };
      }
      linkedCampaignId = input.campaignId;
      if (linked.rulebook?.aiVisualPolicy === 'forbidden_no_ai') {
        inheritedPolicy = 'forbidden_no_ai';
      }
      if (linked.rulebook?.audioPolicy === 'platform_sound_required' && !input.outputAudioMode) {
        inheritedOutputAudio = 'mute_for_official_sound';
      }
    }

    const safeTier: MusicProjectEngineTier =
      inheritedPolicy === 'forbidden_no_ai' && input.selectedEngineTier === 'option_c_ai_video'
        ? 'option_a_cpu'
        : input.selectedEngineTier ?? 'option_a_cpu';

    const created = await prisma.musicStudioProject.create({
      data: {
        userId,
        campaignId: linkedCampaignId,
        title: input.title,
        selectedEngineTier: safeTier,
        audioSourceMode: input.audioSourceMode ?? 'uploaded_audio',
        outputAudioMode: inheritedOutputAudio,
        aiVisualPolicy: inheritedPolicy,
        officialSoundUrl: input.officialSoundUrl ?? null,
        songTitle: input.songTitle ?? null,
        artistName: input.artistName ?? null,
        genre: input.genre ?? null,
        mood: input.mood ?? null,
        bpm: input.bpm ?? 120,
        lyricsText: input.lyricsText ?? null,
        status: 'draft'
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(created) };
  },

  async updateProject(
    userId: string,
    projectId: string,
    input: UpdateMusicProjectInput
  ): Promise<ServiceResult<SerializedMusicProject>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    let linkedPolicy: BriefAiVisualPolicy | null = null;
    if (input.campaignId) {
      const linked = await loadCampaignRulebookForUser(userId, input.campaignId);
      if (!linked) {
        return {
          ok: false,
          code: 'CAMPAIGN_NOT_FOUND',
          message: 'Campaign yang ditautkan tidak ditemukan.',
          statusCode: 404
        };
      }
      linkedPolicy = linked.rulebook?.aiVisualPolicy ?? null;
    }

    const effectivePolicy: BriefAiVisualPolicy =
      linkedPolicy === 'forbidden_no_ai' || input.aiVisualPolicy === 'forbidden_no_ai'
        ? 'forbidden_no_ai'
        : input.aiVisualPolicy ?? (existing.aiVisualPolicy as BriefAiVisualPolicy);
    let nextTier = input.selectedEngineTier ?? (existing.selectedEngineTier as MusicProjectEngineTier);
    if (effectivePolicy === 'forbidden_no_ai' && nextTier === 'option_c_ai_video') {
      nextTier = 'option_a_cpu';
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.campaignId !== undefined ? { campaignId: input.campaignId } : {}),
        selectedEngineTier: nextTier,
        ...(input.audioSourceMode !== undefined ? { audioSourceMode: input.audioSourceMode } : {}),
        ...(input.outputAudioMode !== undefined ? { outputAudioMode: input.outputAudioMode } : {}),
        aiVisualPolicy: effectivePolicy,
        ...(input.officialSoundUrl !== undefined ? { officialSoundUrl: input.officialSoundUrl } : {}),
        ...(input.songTitle !== undefined ? { songTitle: input.songTitle } : {}),
        ...(input.artistName !== undefined ? { artistName: input.artistName } : {}),
        ...(input.genre !== undefined ? { genre: input.genre } : {}),
        ...(input.mood !== undefined ? { mood: input.mood } : {}),
        ...(input.bpm !== undefined ? { bpm: input.bpm } : {}),
        ...(input.lyricsText !== undefined ? { lyricsText: input.lyricsText } : {})
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async deleteProject(userId: string, projectId: string): Promise<ServiceResult<{ deleted: boolean }>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    await prisma.musicStudioProject.delete({ where: { id: projectId } });

    try {
      const folderAbs = resolveSafeStoragePath(`music-studio/${projectId}`);
      if (fs.existsSync(folderAbs)) {
        fs.rmSync(folderAbs, { recursive: true, force: true });
      }
    } catch {
      // Abaikan kegagalan hapus temp file
    }

    return { ok: true, data: { deleted: true } };
  },

  async uploadProjectAudio(
    userId: string,
    projectId: string,
    file: Express.Multer.File | undefined
  ): Promise<ServiceResult<SerializedMusicProject>> {
    if (!file) {
      return {
        ok: false,
        code: 'AUDIO_FILE_REQUIRED',
        message: 'Pilih berkas audio/lagu (.mp3, .wav, .m4a, atau .mp4) terlebih dahulu.',
        statusCode: 400
      };
    }

    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    const ext = path.extname(file.originalname || '').toLowerCase() || '.mp3';
    if (!ALLOWED_AUDIO_EXTS.has(ext)) {
      return {
        ok: false,
        code: 'UNSUPPORTED_AUDIO_FORMAT',
        message: 'Format berkas tidak didukung. Gunakan .mp3, .wav, .m4a, .aac, .ogg, atau .mp4.',
        statusCode: 400
      };
    }

    const safeRelPath = `music-studio/${projectId}/source_${Date.now()}${ext}`;
    const absPath = resolveSafeStoragePath(safeRelPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, file.buffer);

    // Validasi integritas stream media via FFprobe sebelum diterima agar berkas rusak tidak meninggalkan file yatim
    const verifiedDuration = await probeAudioDurationSec(safeRelPath);
    if (verifiedDuration === null || verifiedDuration < 1) {
      try {
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
      } catch {
        // Abaikan error hapus file rusak
      }
      return {
        ok: false,
        code: 'INVALID_AUDIO_FILE',
        message: 'Berkas tidak dapat dibaca sebagai audio/video yang valid. Pastikan file tidak rusak dan berdurasi minimal 1 detik.',
        statusCode: 400
      };
    }

    // Hapus file audio lama milik proyek yang sama agar tidak menumpuk di storage
    if (existing.audioFilePath && existing.audioFilePath !== safeRelPath) {
      try {
        const oldAbs = resolveSafeStoragePath(existing.audioFilePath);
        if (fs.existsSync(oldAbs)) fs.unlinkSync(oldAbs);
      } catch {
        // Abaikan
      }
    }

    const beatGrid = await analyzeUploadedAudioBeatGrid({
      relativePath: safeRelPath,
      fallbackBpm: existing.bpm
    });

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        audioSourceMode: 'uploaded_audio',
        audioFilePath: safeRelPath,
        audioOriginalName: file.originalname,
        audioDurationSec: beatGrid.durationSec,
        bpm: beatGrid.bpm,
        beatGridJson: JSON.stringify(beatGrid),
        status: existing.storyboardJson ? 'storyboard_ready' : 'analyzed'
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async analyzeProjectAudio(
    userId: string,
    projectId: string,
    input: AnalyzeMusicManualInput
  ): Promise<ServiceResult<{ project: SerializedMusicProject; transcriptNote: string }>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    let beatGrid: MusicBeatGrid;
    let nextLyrics = input.lyricsText ?? existing.lyricsText ?? '';
    let transcriptNote = '';

    if (existing.audioSourceMode === 'uploaded_audio' && existing.audioFilePath) {
      beatGrid = await analyzeUploadedAudioBeatGrid({
        relativePath: existing.audioFilePath,
        fallbackBpm: input.bpm ?? existing.bpm
      });

      if (input.transcribeAudio) {
        const sttKey = await getActiveKeyForRole(userId, 'stt');
        if (sttKey) {
          try {
            const sttRes = await transcribeMediaWithAutoChunking({
              mediaId: `music_${projectId}`,
              mediaRelativePath: existing.audioFilePath,
              durationSec: beatGrid.durationSec,
              sttKey
            });
            if (sttRes.fullText.trim().length > 0) {
              nextLyrics = sttRes.fullText.trim();
              transcriptNote = `Lirik berhasil ditranskrip otomatis via ${sttKey.provider.toUpperCase()}.`;
            } else {
              transcriptNote = 'Audio tampak instrumental atau vokal tidak terdeteksi STT; silakan tempel lirik manual.';
            }
          } catch {
            transcriptNote = 'Transkrip STT sedang tidak merespons; Beat Grid lokal tetap berhasil dihitung.';
          }
        } else {
          transcriptNote = 'Belum ada kunci STT aktif di Brankas API; Beat Grid lokal dihitung tanpa transkrip otomatis.';
        }
      }
    } else {
      beatGrid = buildManualBeatGrid({
        bpm: input.bpm ?? existing.bpm ?? 120,
        durationSec: input.durationSec ?? existing.audioDurationSec ?? 20
      });
      transcriptNote = 'Beat Grid dihitung dari BPM & durasi manual (Mode Official Sound).';
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        bpm: beatGrid.bpm,
        audioDurationSec: beatGrid.durationSec,
        genre: input.genre ?? existing.genre,
        mood: input.mood ?? existing.mood,
        lyricsText: nextLyrics || null,
        beatGridJson: JSON.stringify(beatGrid),
        status: existing.storyboardJson ? 'storyboard_ready' : 'analyzed'
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return {
      ok: true,
      data: {
        project: serializeProject(updated),
        transcriptNote
      }
    };
  },

  async generateStoryboard(
    userId: string,
    projectId: string,
    input: GenerateMusicStoryboardInput
  ): Promise<ServiceResult<SerializedMusicProject>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    const linked = await loadCampaignRulebookForUser(userId, existing.campaignId);
    const effectivePolicy: BriefAiVisualPolicy =
      linked?.rulebook?.aiVisualPolicy === 'forbidden_no_ai'
        ? 'forbidden_no_ai'
        : (existing.aiVisualPolicy as BriefAiVisualPolicy);

    const existingBeatGrid = safeParseJson(existing.beatGridJson, MusicBeatGridSchema);
    const beatGrid =
      existingBeatGrid ??
      buildManualBeatGrid({
        bpm: existing.bpm || 120,
        durationSec: existing.audioDurationSec ?? input.targetDurationSec
      });

    let effectiveTier: MusicProjectEngineTier =
      input.selectedEngineTier ?? (existing.selectedEngineTier as MusicProjectEngineTier);
    if (effectivePolicy === 'forbidden_no_ai' && effectiveTier === 'option_c_ai_video') {
      effectiveTier = 'option_a_cpu';
    }

    const { storyboard, hookCaptionKit } = await generateSemanticMusicStoryboard({
      userId,
      songTitle: existing.songTitle,
      artistName: existing.artistName,
      genre: existing.genre,
      mood: existing.mood,
      lyricsText: existing.lyricsText,
      beatGrid,
      selectedEngineTier: effectiveTier,
      outputAudioMode: existing.outputAudioMode as MusicOutputAudioMode,
      officialSoundUrl: existing.officialSoundUrl,
      aiVisualPolicy: effectivePolicy,
      campaignRulebook: linked?.rulebook ?? null,
      input
    });

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        selectedEngineTier: effectiveTier,
        aiVisualPolicy: effectivePolicy,
        beatGridJson: JSON.stringify(beatGrid),
        storyboardJson: JSON.stringify(storyboard),
        hookCaptionKitJson: JSON.stringify(hookCaptionKit),
        genre: storyboard.genre,
        mood: storyboard.mood,
        status: 'storyboard_ready'
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async saveStoryboard(
    userId: string,
    projectId: string,
    input: UpdateMusicStoryboardInput
  ): Promise<ServiceResult<SerializedMusicProject>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'MUSIC_PROJECT_NOT_FOUND',
        message: 'Proyek studio musik tidak ditemukan.',
        statusCode: 404
      };
    }

    const linked = await loadCampaignRulebookForUser(userId, existing.campaignId);
    let nextHookKit: MusicHookCaptionKit | null = safeParseJson(
      existing.hookCaptionKitJson,
      MusicHookCaptionKitSchema
    );

    if (input.hookCaptionKit) {
      // Linting ulang aturan 125 karakter, batas 5 hashtag & anti-slop saat user menyunting caption
      nextHookKit = lintInstagramAgentHookAndCaption({
        hookVariants: input.hookCaptionKit.hookVariants,
        captionFull: input.hookCaptionKit.captionFull,
        hashtags: input.hookCaptionKit.hashtags,
        requiredHashtags: linked?.rulebook?.requiredHashtags ?? [],
        outputAudioMode: existing.outputAudioMode as MusicOutputAudioMode,
        officialSoundUrl: existing.officialSoundUrl
      });
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        storyboardJson: JSON.stringify(input.storyboard),
        ...(nextHookKit ? { hookCaptionKitJson: JSON.stringify(nextHookKit) } : {}),
        status: 'storyboard_ready'
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  }
};

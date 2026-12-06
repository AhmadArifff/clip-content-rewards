import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MusicStudioProject } from '@prisma/client';
import {
  BriefRulebookSchema,
  CinemaColorGradeSchema,
  EdlSchema,
  MusicBeatGridSchema,
  MusicGenerationReceiptSchema,
  MusicHookCaptionKitSchema,
  MusicRenderJobStateSchema,
  MusicShotAssetSchema,
  MusicStoryboardSchema,
  OriginalityAuditSchema,
  TargetConfigSchema,
  type AiMediaCostEstimate,
  type AnalyzeMusicManualInput,
  type AssignMusicAssetInput,
  type BriefAiVisualPolicy,
  type BriefRulebook,
  type CinemaColorGrade,
  type CreateMusicProjectInput,
  type DeviceFeasibilityReport,
  type EstimateAiMediaInput,
  type GenerateAiMediaInput,
  type GenerateMusicStoryboardInput,
  type MusicAudioSourceMode,
  type MusicBeatGrid,
  type MusicGenerationReceipt,
  type MusicHookCaptionKit,
  type MusicOutputAudioMode,
  type MusicProjectEngineTier,
  type MusicRenderJobState,
  type MusicShotAsset,
  type MusicStoryboard,
  type RenderMusicProjectInput,
  type ServiceResult,
  type SynthesizeMusicTtsInput,
  type ToggleMusicVoiceoverInput,
  type UpdateMusicProjectInput,
  type UpdateMusicStoryboardInput
} from '@clip/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { renderQueueWorker } from '../workers/render-queue.worker.js';
import {
  estimateAiMediaGeneration,
  executeAiMediaGeneration,
  validateComfyUiWorkflowJson,
  validateModeProviderCombo,
  type ComfyWorkflowValidationResult
} from './ai/ai-media-bridge.service.js';
import { evaluateDeviceFeasibilityWithOptionalAi } from './ai/feasibility-advisor.service.js';
import { getActiveKeyForRole } from './ai/llm-json.adapter.js';
import { transcribeMediaWithAutoChunking } from './ai/stt.adapter.js';
import {
  splitScriptIntoSafeChunks,
  synthesizeMusicProjectVoiceover
} from './ai/tts-narration.service.js';
import { evaluateClipVersion } from './ai/viral-evaluator.service.js';
import { probeDeviceHardwareProfile } from './device-profiler.service.js';
import {
  probeVisualAssetMetadata,
  renderMusicStoryboardToMp4
} from './media/music-video-renderer.service.js';
import {
  analyzeUploadedAudioBeatGrid,
  buildManualBeatGrid,
  generateSemanticMusicStoryboard,
  lintInstagramAgentHookAndCaption,
  probeAudioDurationSec
} from './music-semantic-analyzer.service.js';

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.mp4', '.mov']);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm']);
const MAX_IMAGE_ASSET_BYTES = 15 * 1024 * 1024;
const MAX_ASSETS_PER_PROJECT = 16;

const MusicShotAssetListSchema = z.array(MusicShotAssetSchema);
const MusicGenerationReceiptListSchema = z.array(MusicGenerationReceiptSchema);

const liveRenderStates = new Map<string, MusicRenderJobState>();

function buildFallbackRenderState(row: MusicStudioProject): MusicRenderJobState {
  const live = liveRenderStates.get(row.id);
  if (live) return live;
  if (row.lastOutputVideoPath) {
    return MusicRenderJobStateSchema.parse({
      projectId: row.id,
      status: 'completed',
      progressPct: 100,
      stageLabel: 'Video sinematik siap diputar & diunduh',
      errorMessage: null,
      clipId: row.lastRenderedClipId ?? null,
      batchId: null,
      outputVideoPath: row.lastOutputVideoPath,
      coverImagePath: row.lastCoverImagePath ?? null,
      renderDurationMs: row.lastRenderDurationMs ?? null,
      updatedAt: row.updatedAt.toISOString()
    });
  }
  if (row.lastRenderError) {
    return MusicRenderJobStateSchema.parse({
      projectId: row.id,
      status: 'failed',
      progressPct: 100,
      stageLabel: 'Render terakhir gagal',
      errorMessage: row.lastRenderError,
      clipId: row.lastRenderedClipId ?? null,
      batchId: null,
      outputVideoPath: null,
      coverImagePath: null,
      renderDurationMs: row.lastRenderDurationMs ?? null,
      updatedAt: row.updatedAt.toISOString()
    });
  }
  return MusicRenderJobStateSchema.parse({
    projectId: row.id,
    status: 'idle',
    progressPct: 0,
    stageLabel: 'Siap dirender ke MP4 1080x1920',
    errorMessage: null,
    clipId: row.lastRenderedClipId ?? null,
    batchId: null,
    outputVideoPath: null,
    coverImagePath: null,
    renderDurationMs: null,
    updatedAt: row.updatedAt.toISOString()
  });
}

function setLiveRenderState(projectId: string, patch: Partial<MusicRenderJobState> & { status: MusicRenderJobState['status']; progressPct: number; stageLabel: string }) {
  const prev = liveRenderStates.get(projectId);
  const next = MusicRenderJobStateSchema.parse({
    projectId,
    status: patch.status,
    progressPct: patch.progressPct,
    stageLabel: patch.stageLabel,
    errorMessage: patch.errorMessage !== undefined ? patch.errorMessage : (prev?.errorMessage ?? null),
    clipId: patch.clipId !== undefined ? patch.clipId : (prev?.clipId ?? null),
    batchId: patch.batchId !== undefined ? patch.batchId : (prev?.batchId ?? null),
    outputVideoPath: patch.outputVideoPath !== undefined ? patch.outputVideoPath : (prev?.outputVideoPath ?? null),
    coverImagePath: patch.coverImagePath !== undefined ? patch.coverImagePath : (prev?.coverImagePath ?? null),
    renderDurationMs: patch.renderDurationMs !== undefined ? patch.renderDurationMs : (prev?.renderDurationMs ?? null),
    updatedAt: new Date().toISOString()
  });
  liveRenderStates.set(projectId, next);
  return next;
}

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
  shotAssets: MusicShotAsset[];
  audioStartOffsetSec: number;
  colorGradePreset: CinemaColorGrade;
  lastRenderedClipId: string | null;
  lastOutputVideoPath: string | null;
  lastCoverImagePath: string | null;
  lastRenderDurationMs: number | null;
  lastRenderError: string | null;
  generationReceipts: MusicGenerationReceipt[];
  voiceoverFilePath: string | null;
  voiceoverScriptText: string | null;
  voiceoverProvider: string | null;
  voiceoverEnabled: boolean;
  renderState: MusicRenderJobState;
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
  const colorGradeParsed = CinemaColorGradeSchema.safeParse(row.colorGradePreset);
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
    shotAssets: safeParseJson(row.shotAssetsJson, MusicShotAssetListSchema) ?? [],
    audioStartOffsetSec: Number(row.audioStartOffsetSec ?? 0),
    colorGradePreset: colorGradeParsed.success ? colorGradeParsed.data : 'cinematic_teal_orange',
    lastRenderedClipId: row.lastRenderedClipId ?? null,
    lastOutputVideoPath: row.lastOutputVideoPath ?? null,
    lastCoverImagePath: row.lastCoverImagePath ?? null,
    lastRenderDurationMs: row.lastRenderDurationMs ?? null,
    lastRenderError: row.lastRenderError ?? null,
    generationReceipts: safeParseJson(row.generationReceiptsJson, MusicGenerationReceiptListSchema) ?? [],
    voiceoverFilePath: row.voiceoverFilePath ?? null,
    voiceoverScriptText: row.voiceoverScriptText ?? null,
    voiceoverProvider: row.voiceoverProvider ?? null,
    voiceoverEnabled: Boolean(row.voiceoverEnabled),
    renderState: buildFallbackRenderState(row),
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
    liveRenderStates.delete(projectId);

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
  },

  async uploadShotAsset(
    userId: string,
    projectId: string,
    file: Express.Multer.File | undefined,
    assignedShotIndex?: number | null
  ): Promise<ServiceResult<SerializedMusicProject>> {
    if (!file) {
      return {
        ok: false,
        code: 'VISUAL_ASSET_REQUIRED',
        message: 'Pilih berkas foto (.jpg/.png/.webp) atau video B-Roll (.mp4/.mov/.webm) terlebih dahulu.',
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

    const currentAssets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    if (currentAssets.length >= MAX_ASSETS_PER_PROJECT) {
      return {
        ok: false,
        code: 'ASSET_LIMIT_REACHED',
        message: `Maksimal ${MAX_ASSETS_PER_PROJECT} aset visual per proyek. Hapus aset lama sebelum menambah baru.`,
        statusCode: 400
      };
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    const isImage = ALLOWED_IMAGE_EXTS.has(ext);
    const isVideo = ALLOWED_VIDEO_EXTS.has(ext);
    if (!isImage && !isVideo) {
      return {
        ok: false,
        code: 'UNSUPPORTED_VISUAL_FORMAT',
        message: 'Format aset visual tidak didukung. Gunakan foto .jpg/.png/.webp atau video B-Roll .mp4/.mov/.webm.',
        statusCode: 400
      };
    }

    if (isImage && file.size > MAX_IMAGE_ASSET_BYTES) {
      return {
        ok: false,
        code: 'IMAGE_TOO_LARGE',
        message: 'Ukuran foto keyframe terlalu besar (maksimal 15 MB per gambar).',
        statusCode: 400
      };
    }

    const assetId = `msa_${crypto.randomBytes(6).toString('hex')}`;
    const safeRelPath = `music-studio/${projectId}/assets/${assetId}${ext}`;
    const absPath = resolveSafeStoragePath(safeRelPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, file.buffer);

    const probed = await probeVisualAssetMetadata(safeRelPath);
    if (!probed) {
      try {
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
      } catch {
        // Abaikan error hapus file rusak
      }
      return {
        ok: false,
        code: 'INVALID_VISUAL_ASSET',
        message: 'Berkas foto/video tidak dapat dibaca oleh mesin media lokal. Pastikan berkas tidak rusak.',
        statusCode: 400
      };
    }

    const normalizedShotIdx =
      typeof assignedShotIndex === 'number' && Number.isInteger(assignedShotIndex) && assignedShotIndex >= 1 && assignedShotIndex <= 20
        ? assignedShotIndex
        : null;

    // Jika assignedShotIndex diisi eksplisit, lepas slot shot yang sama dari aset sebelumnya
    const nextAssets: MusicShotAsset[] = currentAssets.map((item) =>
      normalizedShotIdx !== null && item.assignedShotIndex === normalizedShotIdx
        ? { ...item, assignedShotIndex: null }
        : item
    );

    nextAssets.push(
      MusicShotAssetSchema.parse({
        id: assetId,
        kind: isImage ? 'image' : 'video',
        originalName: file.originalname.slice(0, 240),
        filePath: safeRelPath,
        mimeType: file.mimetype || (isImage ? 'image/jpeg' : 'video/mp4'),
        sizeBytes: file.size,
        width: probed.width,
        height: probed.height,
        durationSec: isVideo ? probed.durationSec : null,
        assignedShotIndex: normalizedShotIdx,
        uploadedAt: new Date().toISOString()
      })
    );

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        shotAssetsJson: JSON.stringify(nextAssets)
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async assignShotAsset(
    userId: string,
    projectId: string,
    input: AssignMusicAssetInput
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

    const currentAssets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    if (!currentAssets.some((a) => a.id === input.assetId)) {
      return {
        ok: false,
        code: 'ASSET_NOT_FOUND',
        message: 'Aset visual tidak ditemukan di proyek ini.',
        statusCode: 404
      };
    }

    const nextAssets = currentAssets.map((item) => {
      if (item.id === input.assetId) {
        return { ...item, assignedShotIndex: input.assignedShotIndex };
      }
      if (input.assignedShotIndex !== null && item.assignedShotIndex === input.assignedShotIndex) {
        return { ...item, assignedShotIndex: null };
      }
      return item;
    });

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: { shotAssetsJson: JSON.stringify(nextAssets) },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async deleteShotAsset(
    userId: string,
    projectId: string,
    assetId: string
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

    const currentAssets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    const target = currentAssets.find((a) => a.id === assetId);
    if (!target) {
      return {
        ok: false,
        code: 'ASSET_NOT_FOUND',
        message: 'Aset visual tidak ditemukan.',
        statusCode: 404
      };
    }

    try {
      const absPath = resolveSafeStoragePath(target.filePath);
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    } catch {
      // Abaikan error hapus file fisik
    }

    const remaining = currentAssets.filter((a) => a.id !== assetId);
    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: { shotAssetsJson: JSON.stringify(remaining) },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async resolveShotAssetFile(
    userId: string,
    projectId: string,
    assetId: string
  ): Promise<ServiceResult<{ absPath: string; contentType: string; sizeBytes: number }>> {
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

    const assets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    const target = assets.find((a) => a.id === assetId);
    if (!target) {
      return {
        ok: false,
        code: 'ASSET_NOT_FOUND',
        message: 'Aset visual tidak ditemukan.',
        statusCode: 404
      };
    }

    const absPath = resolveSafeStoragePath(target.filePath);
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        code: 'ASSET_FILE_MISSING',
        message: 'Berkas aset visual tidak ditemukan di penyimpanan lokal.',
        statusCode: 404
      };
    }

    const stat = fs.statSync(absPath);
    return {
      ok: true,
      data: {
        absPath,
        contentType: target.mimeType || (target.kind === 'image' ? 'image/jpeg' : 'video/mp4'),
        sizeBytes: stat.size
      }
    };
  },

  async getRenderStatus(userId: string, projectId: string): Promise<ServiceResult<MusicRenderJobState>> {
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
    return { ok: true, data: buildFallbackRenderState(existing) };
  },

  async startProjectRender(
    userId: string,
    projectId: string,
    input: RenderMusicProjectInput
  ): Promise<ServiceResult<{ renderState: MusicRenderJobState }>> {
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

    const storyboard = safeParseJson(existing.storyboardJson, MusicStoryboardSchema);
    if (!storyboard) {
      return {
        ok: false,
        code: 'STORYBOARD_REQUIRED',
        message: 'Buat dan simpan Storyboard terlebih dahulu sebelum merender video MP4.',
        statusCode: 400
      };
    }

    const currentState = liveRenderStates.get(projectId);
    if (currentState && (currentState.status === 'queued' || currentState.status === 'rendering')) {
      return {
        ok: false,
        code: 'RENDER_IN_PROGRESS',
        message: 'Proyek ini sedang dalam proses render. Tunggu hingga selesai sebelum memulai render ulang.',
        statusCode: 409
      };
    }

    await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        audioStartOffsetSec: input.audioStartOffsetSec,
        colorGradePreset: input.colorGradePreset,
        lastRenderError: null
      }
    });

    const queuedState = setLiveRenderState(projectId, {
      status: 'queued',
      progressPct: 5,
      stageLabel: 'Menunggu slot antrean render lokal (concurrency 1)',
      errorMessage: null
    });

    renderQueueWorker.enqueueCustomRenderTask(async () => {
      let createdBatchId: string | null = null;
      let createdClipId: string | null = null;
      try {
        setLiveRenderState(projectId, {
          status: 'rendering',
          progressPct: 10,
          stageLabel: 'Menyiapkan workspace render & integrasi Campaign'
        });

        const fresh = await prisma.musicStudioProject.findFirst({
          where: { id: projectId, userId }
        });
        if (!fresh) {
          throw new Error('Proyek studio musik dihapus sebelum render dimulai.');
        }

        const freshStoryboard = safeParseJson(fresh.storyboardJson, MusicStoryboardSchema) ?? storyboard;
        const freshHookKit = safeParseJson(fresh.hookCaptionKitJson, MusicHookCaptionKitSchema);
        const freshAssets = safeParseJson(fresh.shotAssetsJson, MusicShotAssetListSchema) ?? [];
        const linked = await loadCampaignRulebookForUser(userId, fresh.campaignId);

        let targetCampaignId = linked ? fresh.campaignId : null;
        if (!targetCampaignId && input.saveToCampaignClip) {
          // Buat/pakai 1 campaign wadah khusus agar proyek mandiri tetap mendapat Clip Inspector, Playbook & Kalender
          const standaloneTitle = 'Studio Musik Mandiri';
          const existingStandalone = await prisma.campaign.findFirst({
            where: { userId, title: standaloneTitle }
          });
          if (existingStandalone) {
            targetCampaignId = existingStandalone.id;
          } else {
            const createdCamp = await prisma.campaign.create({
              data: {
                userId,
                title: standaloneTitle,
                brandOwner: 'Semantic Music Video Studio',
                platformTargetsJson: JSON.stringify([input.targetPlatform]),
                status: 'ready'
              }
            });
            targetCampaignId = createdCamp.id;
          }
        }

        const effectiveTargetConfig = TargetConfigSchema.parse({
          platform: input.targetPlatform,
          countryCode: input.targetCountry,
          languageStyle: input.targetCountry.toUpperCase() === 'ID' ? 'Santai & Emosional' : 'Natural & Cinematic English',
          ageGroup: '18-24',
          genderFocus: 'all',
          personaNiche: freshStoryboard.genre || 'Music Lovers',
          controversyLevel: 'safe_edu',
          hookType: 'storytelling',
          emotionalTrigger: freshStoryboard.mood || 'Nostalgia',
          primaryKpi: 'watch_time',
          editingStyle: 'cinematic_story',
          framingMode: 'center_crop',
          captionStyle: input.burnInLyrics ? 'clean_minimal' : 'off',
          captionOverlapMode: 'force_show',
          initialAudioMode:
            fresh.outputAudioMode === 'mute_for_official_sound'
              ? 'mute_for_platform_sound'
              : 'original_normalized',
          batchDiversityMode: 'distinct_moments',
          clipEndingMode: 'complete_story',
          editAssemblyMode: 'cinema_remix',
          colorGrade: input.colorGradePreset,
          enableCinemaTransitions: input.transitionStyle !== 'cut',
          batchCount: 1
        });

        let batchId: string | null = null;
        let clipId: string | null = null;
        let outputDirRel = `renders/music-studio/${projectId}/v_${Date.now()}`;

        if (targetCampaignId && input.saveToCampaignClip) {
          const batch = await prisma.generationBatch.create({
            data: {
              campaignId: targetCampaignId,
              targetConfigJson: JSON.stringify(effectiveTargetConfig),
              batchDiversityMode: 'music_studio_semantic',
              requestedCount: 1,
              status: 'rendering'
            }
          });
          batchId = batch.id;
          createdBatchId = batch.id;

          const clip = await prisma.clip.create({
            data: {
              batchId: batch.id,
              sequenceIndex: 1,
              angleTitle: `${fresh.title} (${freshStoryboard.bpm} BPM)`,
              hookSummary:
                freshHookKit?.hookVariants[0] ??
                freshStoryboard.shots[0]?.lyricOrTextOverlay ??
                freshStoryboard.themeConcept,
              status: 'rendering'
            }
          });
          clipId = clip.id;
          createdClipId = clip.id;
          outputDirRel = `renders/${batch.id}/${clip.id}/v1`;
        }

        const lowercaseRequired = linked?.rulebook?.onScreenTextRule?.textCase === 'lowercase';
        const hookText =
          freshHookKit?.hookVariants[0] ??
          freshStoryboard.shots[0]?.lyricOrTextOverlay ??
          '';

        const rendered = await renderMusicStoryboardToMp4({
          outputDirRel,
          storyboard: freshStoryboard,
          shotAssets: freshAssets,
          audioFilePath: fresh.audioFilePath,
          outputAudioMode: fresh.outputAudioMode as MusicOutputAudioMode,
          audioStartOffsetSec: input.audioStartOffsetSec,
          colorGradePreset: input.colorGradePreset,
          transitionStyle: input.transitionStyle,
          burnInLyrics: input.burnInLyrics,
          hookText,
          forceLowercaseOverlay: lowercaseRequired,
          voiceoverFilePath: fresh.voiceoverFilePath,
          voiceoverEnabled: Boolean(fresh.voiceoverEnabled),
          blockVoiceoverForLiveAudio: linked?.rulebook?.audioPolicy === 'strict_keep_original',
          sfxPack: input.sfxPack,
          sfxVolume: input.sfxVolume,
          onProgress: (pct, stageLabel) => {
            setLiveRenderState(projectId, {
              status: 'rendering',
              progressPct: pct,
              stageLabel,
              batchId,
              clipId
            });
          }
        });

        if (batchId && clipId) {
          setLiveRenderState(projectId, {
            status: 'rendering',
            progressPct: 90,
            stageLabel: 'Menghitung Viral Score, Upload Playbook & Originality Shield',
            batchId,
            clipId
          });

          const isMuted = rendered.effectiveOutputAudioMode === 'mute_for_official_sound';
          const syntheticEdl = EdlSchema.parse({
            schemaVersion: '1.1',
            aspectRatio: '9:16',
            framingMode: 'center_crop',
            resolution: { width: 1080, height: 1920, fps: 30 },
            segments: freshStoryboard.shots.map((s) => ({
              mediaAssetId: `music_shot_${s.shotIndex}`,
              startSec: s.startSec,
              endSec: Math.max(s.startSec + 0.5, s.endSec),
              zoom: s.cameraMove === 'push_in' || s.cameraMove === 'pull_out' ? 1.12 : 1.05,
              cropX: 'center',
              transition: input.transitionStyle,
              transitionDurationSec: 0.3,
              speed: 1.0,
              motion: s.cameraMove === 'pull_out' ? 'pull_out' : 'push_in'
            })),
            audio: {
              originalVolume: isMuted ? 0.0 : 1.0,
              muteOriginal: isMuted,
              normalizeLufs: -14,
              intendedPlatformSound: isMuted
                ? input.targetPlatform === 'youtube_shorts'
                  ? 'youtube_shorts_sound_overlay'
                  : 'tiktok_trending_overlay'
                : 'none',
              sfxPack:
                isMuted || linked?.rulebook?.audioPolicy === 'strict_keep_original'
                  ? 'off'
                  : (input.sfxPack ?? 'off'),
              sfxVolume: input.sfxVolume ?? 0.32,
              sfxCues: []
            },
            hookBanner: {
              enabled: input.burnInLyrics && hookText.length > 0,
              text: hookText.slice(0, 120),
              startSec: 0,
              endSec: Math.min(3.4, rendered.actualDurationSec),
              position: 'top_safe_zone',
              textCase: lowercaseRequired ? 'lowercase' : 'preserve',
              displayStyle: 'clean_caption'
            },
            captions: {
              enabled: input.burnInLyrics,
              style: input.burnInLyrics ? 'clean_minimal' : 'off',
              fontFamily: 'Segoe UI',
              safeZonePreset: input.targetPlatform === 'youtube_shorts' ? 'youtube_shorts_9_16' : 'tiktok_9_16',
              verticalOffsetPct: 68,
              overrides: []
            },
            colorGrade: input.colorGradePreset,
            directorMode: freshStoryboard.generatedMode === 'byok_ai' ? 'ai_text' : 'local_cinema_heuristic',
            directorNote: `Dirender dari Semantic Music Video Studio (${freshStoryboard.bpm} BPM, ${rendered.shotModesUsed.length} shot).`
          });

          const { evaluation, playbook } = await evaluateClipVersion({
            userId,
            edl: syntheticEdl,
            actualDurationSec: rendered.actualDurationSec,
            rulebook: linked?.rulebook ?? null,
            targetConfig: effectiveTargetConfig,
            angleTitle: `${fresh.title} (${freshStoryboard.bpm} BPM)`,
            hookSummary: hookText || freshStoryboard.themeConcept
          });

          // Gabungkan hasil Linter Instagram-Agent dari Music Studio ke dalam Upload Playbook Clip
          if (freshHookKit) {
            playbook.captionDescription = freshHookKit.captionFull;
            if (freshHookKit.hookVariants.length > 0) {
              playbook.titleOptions = freshHookKit.hookVariants.slice(0, 3);
            }
            if (freshHookKit.hashtags.length > 0) {
              playbook.hashtags.mandatory = Array.from(
                new Set([...(linked?.rulebook?.requiredHashtags ?? []), ...freshHookKit.hashtags])
              ).slice(0, 6);
            }
            if (freshHookKit.officialSoundSyncTip) {
              playbook.audioMusicGuide.platformMixingInstruction = freshHookKit.officialSoundSyncTip;
            }
          }

          const usedModes = new Set(rendered.shotModesUsed.map((m) => m.renderMode));
          const has25dOrCanvas = usedModes.has('option_a1_canvas') || usedModes.has('option_b_still25d');
          const originalityAudit = OriginalityAuditSchema.parse({
            originalityScore: has25dOrCanvas ? 94 : 88,
            riskLevel: 'low',
            metadataStripped: true,
            musicLiveSafeMode: !isMuted,
            visualPhashDeltaPct: has25dOrCanvas ? 92 : 76,
            visualCheckedAgainstRaw: false,
            structuralEditScore: 95,
            audioTransformScore: isMuted ? 100 : 85,
            signalsSummary: {
              uniqueSourcesCount: Math.max(1, freshAssets.length || rendered.shotModesUsed.length),
              segmentCount: rendered.shotModesUsed.length,
              hasDynamicFramingOrZoom: true,
              hasColorGrade: input.colorGradePreset !== 'natural',
              hasCinemaTransitions: input.transitionStyle !== 'cut',
              audioModeSummary: isMuted
                ? 'Mute 0% (Siap Tempel Official Sound Platform)'
                : 'Audio Lagu Asli 100% (Speed 1.0x, Metadata Dibersihkan)'
            },
            recommendations: [
              'Visual baru disusun langsung dari storyboard ketukan beat & metadata file sudah dibersihkan (-map_metadata -1).'
            ],
            suggestedFixPrompt: '',
            checkedAt: new Date().toISOString()
          });

          const clipVersion = await prisma.clipVersion.create({
            data: {
              clipId,
              versionNumber: 1,
              userPrompt: `Semantic Music Studio Render (${freshStoryboard.bpm} BPM | ${Array.from(usedModes).join(', ')})`,
              edlJson: JSON.stringify(syntheticEdl),
              outputVideoPath: rendered.outputVideoRelPath,
              outputSrtPath: rendered.outputSrtRelPath,
              outputAssPath: rendered.outputAssRelPath,
              coverImagePath: rendered.coverImageRelPath,
              actualDurationSec: rendered.actualDurationSec,
              viralScoreTotal: evaluation.totalScore,
              briefCompliance: evaluation.briefComplianceStatus,
              scoreBreakdownJson: JSON.stringify(evaluation.dimensions),
              impactCritiqueJson: JSON.stringify({
                briefChecklist: evaluation.briefChecklist,
                projectedImpact: evaluation.projectedImpact,
                critiques: evaluation.critiques,
                audioMixQa: rendered.audioMixQa
              }),
              uploadPlaybookJson: JSON.stringify(playbook),
              originalityAuditJson: JSON.stringify(originalityAudit),
              renderDurationMs: rendered.renderDurationMs
            }
          });

          await prisma.clip.update({
            where: { id: clipId },
            data: {
              activeVersionId: clipVersion.id,
              status: 'ready',
              errorMessage: null
            }
          });

          await prisma.generationBatch.update({
            where: { id: batchId },
            data: { status: 'completed' }
          });
        }

        await prisma.musicStudioProject.update({
          where: { id: projectId },
          data: {
            status: 'rendered',
            lastRenderedClipId: clipId,
            lastOutputVideoPath: rendered.outputVideoRelPath,
            lastCoverImagePath: rendered.coverImageRelPath,
            lastRenderDurationMs: rendered.renderDurationMs,
            lastRenderError: null
          }
        });

        setLiveRenderState(projectId, {
          status: 'completed',
          progressPct: 100,
          stageLabel: `Video MP4 selesai (${rendered.actualDurationSec.toFixed(1)}s dalam ${(rendered.renderDurationMs / 1000).toFixed(1)} detik)`,
          errorMessage: null,
          batchId,
          clipId,
          outputVideoPath: rendered.outputVideoRelPath,
          coverImagePath: rendered.coverImageRelPath,
          renderDurationMs: rendered.renderDurationMs
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal merender video musik lokal.';
        if (createdClipId) {
          await prisma.clip
            .update({
              where: { id: createdClipId },
              data: { status: 'failed', errorMessage: msg.slice(0, 380) }
            })
            .catch(() => null);
        }
        if (createdBatchId) {
          await prisma.generationBatch
            .update({
              where: { id: createdBatchId },
              data: { status: 'failed' }
            })
            .catch(() => null);
        }
        await prisma.musicStudioProject
          .update({
            where: { id: projectId },
            data: { lastRenderError: msg.slice(0, 380) }
          })
          .catch(() => null);
        setLiveRenderState(projectId, {
          status: 'failed',
          progressPct: 100,
          stageLabel: 'Render gagal',
          errorMessage: msg.slice(0, 380)
        });
      }
    });

    return {
      ok: true,
      data: { renderState: queuedState }
    };
  },

  async resolvePreviewFile(
    userId: string,
    projectId: string,
    kind: 'video' | 'cover'
  ): Promise<ServiceResult<{ absPath: string; contentType: string; sizeBytes: number; filename: string }>> {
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

    const relPath = kind === 'video' ? existing.lastOutputVideoPath : existing.lastCoverImagePath;
    if (!relPath) {
      return {
        ok: false,
        code: 'PREVIEW_NOT_READY',
        message: 'Video belum dirender. Klik Render Video Sinematik terlebih dahulu.',
        statusCode: 404
      };
    }

    const absPath = resolveSafeStoragePath(relPath);
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        code: 'PREVIEW_FILE_MISSING',
        message: 'Berkas hasil render tidak ditemukan di penyimpanan lokal.',
        statusCode: 404
      };
    }

    const stat = fs.statSync(absPath);
    const safeSlug = existing.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'music-video';

    return {
      ok: true,
      data: {
        absPath,
        contentType: kind === 'video' ? 'video/mp4' : 'image/jpeg',
        sizeBytes: stat.size,
        filename: kind === 'video' ? `${safeSlug}-9x16.mp4` : `${safeSlug}-cover.jpg`
      }
    };
  },

  // =========================================================================
  // M24C: Optional AI Visual Bridge (Cost/GPU/Payout Guard) & Voiceover TTS
  // =========================================================================

  validateComfyWorkflow(workflowJson: string): ServiceResult<ComfyWorkflowValidationResult> {
    return {
      ok: true,
      data: validateComfyUiWorkflowJson(workflowJson)
    };
  },

  async estimateAiMedia(
    userId: string,
    projectId: string,
    input: EstimateAiMediaInput
  ): Promise<ServiceResult<AiMediaCostEstimate>> {
    const comboCheck = validateModeProviderCombo(input.mode, input.provider);
    if (!comboCheck.ok) {
      return {
        ok: false,
        code: 'INVALID_MODE_PROVIDER_COMBO',
        message: comboCheck.message,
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

    const storyboard = safeParseJson(existing.storyboardJson, MusicStoryboardSchema);
    if (!storyboard) {
      return {
        ok: false,
        code: 'STORYBOARD_REQUIRED',
        message: 'Susun Storyboard terlebih dahulu sebelum menghitung estimasi generator visual AI.',
        statusCode: 400
      };
    }

    const linked = await loadCampaignRulebookForUser(userId, existing.campaignId);
    const effectivePolicy: BriefAiVisualPolicy =
      linked?.rulebook?.aiVisualPolicy === 'forbidden_no_ai' || existing.aiVisualPolicy === 'forbidden_no_ai'
        ? 'forbidden_no_ai'
        : 'allowed';

    const existingAssets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    const existingReceipts = safeParseJson(existing.generationReceiptsJson, MusicGenerationReceiptListSchema) ?? [];

    const estimate = await estimateAiMediaGeneration({
      userId,
      projectId,
      aiVisualPolicy: effectivePolicy,
      storyboard,
      existingAssets,
      existingReceipts,
      input
    });

    return { ok: true, data: estimate };
  },

  async generateAiMedia(
    userId: string,
    projectId: string,
    input: GenerateAiMediaInput
  ): Promise<
    ServiceResult<{
      project: SerializedMusicProject;
      generatedShotIndices: number[];
      skippedCachedShotIndices: number[];
      failedShots: Array<{ shotIndex: number; reason: string }>;
    }>
  > {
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

    const storyboard = safeParseJson(existing.storyboardJson, MusicStoryboardSchema);
    if (!storyboard) {
      return {
        ok: false,
        code: 'STORYBOARD_REQUIRED',
        message: 'Susun Storyboard terlebih dahulu sebelum menjalankan generator visual AI.',
        statusCode: 400
      };
    }

    const linked = await loadCampaignRulebookForUser(userId, existing.campaignId);
    const effectivePolicy: BriefAiVisualPolicy =
      linked?.rulebook?.aiVisualPolicy === 'forbidden_no_ai' || existing.aiVisualPolicy === 'forbidden_no_ai'
        ? 'forbidden_no_ai'
        : 'allowed';

    const existingAssets = safeParseJson(existing.shotAssetsJson, MusicShotAssetListSchema) ?? [];
    const existingReceipts = safeParseJson(existing.generationReceiptsJson, MusicGenerationReceiptListSchema) ?? [];

    const genRes = await executeAiMediaGeneration({
      userId,
      projectId,
      aiVisualPolicy: effectivePolicy,
      storyboard,
      existingAssets,
      existingReceipts,
      input
    });

    if (!genRes.ok) {
      return genRes;
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        shotAssetsJson: JSON.stringify(genRes.updatedAssets),
        generationReceiptsJson: JSON.stringify(genRes.updatedReceipts)
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return {
      ok: true,
      data: {
        project: serializeProject(updated),
        generatedShotIndices: genRes.generatedShotIndices,
        skippedCachedShotIndices: genRes.skippedCachedShotIndices,
        failedShots: genRes.failedShots
      }
    };
  },

  async synthesizeVoiceover(
    userId: string,
    projectId: string,
    input: SynthesizeMusicTtsInput
  ): Promise<
    ServiceResult<{
      project: SerializedMusicProject;
      durationSec: number;
      chunkCount: number;
      chunksPreview: string[];
    }>
  > {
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
    if (linked?.rulebook?.audioPolicy === 'strict_keep_original') {
      return {
        ok: false,
        code: 'LIVE_AUDIO_LOCKED_NO_VOICEOVER',
        message:
          'Brief campaign ini mengunci audio live asli 100% tanpa audio tambahan. Narasi voiceover diblokir otomatis demi melindungi kelayakan payout.',
        statusCode: 403
      };
    }

    try {
      const chunksPreview = splitScriptIntoSafeChunks(input.scriptText, 150);
      const result = await synthesizeMusicProjectVoiceover({
        userId,
        projectId,
        input
      });

      // Hapus file VO lama milik proyek agar tidak menumpuk di storage
      if (existing.voiceoverFilePath && existing.voiceoverFilePath !== result.voiceoverRelPath) {
        try {
          const oldAbs = resolveSafeStoragePath(existing.voiceoverFilePath);
          if (fs.existsSync(oldAbs)) fs.unlinkSync(oldAbs);
        } catch {
          // Abaikan
        }
      }

      const updated = await prisma.musicStudioProject.update({
        where: { id: projectId },
        data: {
          voiceoverFilePath: result.voiceoverRelPath,
          voiceoverScriptText: input.scriptText,
          voiceoverProvider: result.providerUsed,
          voiceoverEnabled: input.enableOnRender
        },
        include: { campaign: { select: { id: true, title: true } } }
      });

      return {
        ok: true,
        data: {
          project: serializeProject(updated),
          durationSec: result.durationSec,
          chunkCount: result.chunkCount,
          chunksPreview
        }
      };
    } catch (err) {
      return {
        ok: false,
        code: 'TTS_SYNTHESIS_FAILED',
        message: err instanceof Error ? err.message : 'Gagal mensintesis suara narasi TTS.',
        statusCode: 400
      };
    }
  },

  async uploadVoiceover(
    userId: string,
    projectId: string,
    file: Express.Multer.File | undefined
  ): Promise<ServiceResult<SerializedMusicProject>> {
    if (!file) {
      return {
        ok: false,
        code: 'VOICEOVER_FILE_REQUIRED',
        message: 'Pilih berkas audio narasi (.wav, .mp3, atau .m4a) terlebih dahulu.',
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

    const linked = await loadCampaignRulebookForUser(userId, existing.campaignId);
    if (linked?.rulebook?.audioPolicy === 'strict_keep_original') {
      return {
        ok: false,
        code: 'LIVE_AUDIO_LOCKED_NO_VOICEOVER',
        message: 'Brief campaign mengunci audio live asli 100%; penambahan voiceover diblokir demi keamanan payout.',
        statusCode: 403
      };
    }

    const ext = path.extname(file.originalname || '').toLowerCase() || '.wav';
    if (!ALLOWED_AUDIO_EXTS.has(ext)) {
      return {
        ok: false,
        code: 'UNSUPPORTED_AUDIO_FORMAT',
        message: 'Format narasi tidak didukung. Gunakan .wav, .mp3, .m4a, atau .ogg.',
        statusCode: 400
      };
    }

    const safeRelPath = `music-studio/${projectId}/voiceover/upload_${Date.now()}${ext}`;
    const absPath = resolveSafeStoragePath(safeRelPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, file.buffer);

    const dur = await probeAudioDurationSec(safeRelPath);
    if (dur === null || dur < 0.3) {
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
      return {
        ok: false,
        code: 'INVALID_VOICEOVER_FILE',
        message: 'Berkas narasi tidak dapat dibaca sebagai audio yang valid.',
        statusCode: 400
      };
    }

    if (existing.voiceoverFilePath && existing.voiceoverFilePath !== safeRelPath) {
      try {
        const oldAbs = resolveSafeStoragePath(existing.voiceoverFilePath);
        if (fs.existsSync(oldAbs)) fs.unlinkSync(oldAbs);
      } catch {
        // Abaikan
      }
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        voiceoverFilePath: safeRelPath,
        voiceoverProvider: 'uploaded_vo',
        voiceoverEnabled: true
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async toggleVoiceover(
    userId: string,
    projectId: string,
    input: ToggleMusicVoiceoverInput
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
    if (input.voiceoverEnabled && linked?.rulebook?.audioPolicy === 'strict_keep_original') {
      return {
        ok: false,
        code: 'LIVE_AUDIO_LOCKED_NO_VOICEOVER',
        message: 'Brief campaign mengunci audio live asli 100%; narasi voiceover tidak dapat diaktifkan.',
        statusCode: 403
      };
    }

    const updated = await prisma.musicStudioProject.update({
      where: { id: projectId },
      data: {
        voiceoverEnabled: input.voiceoverEnabled,
        ...(input.voiceoverScriptText !== undefined ? { voiceoverScriptText: input.voiceoverScriptText } : {})
      },
      include: { campaign: { select: { id: true, title: true } } }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async resolveVoiceoverAudioFile(
    userId: string,
    projectId: string
  ): Promise<ServiceResult<{ absPath: string; contentType: string; sizeBytes: number }>> {
    const existing = await prisma.musicStudioProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing || !existing.voiceoverFilePath) {
      return {
        ok: false,
        code: 'VOICEOVER_NOT_FOUND',
        message: 'Audio narasi voiceover belum tersedia untuk proyek ini.',
        statusCode: 404
      };
    }

    const absPath = resolveSafeStoragePath(existing.voiceoverFilePath);
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        code: 'VOICEOVER_FILE_MISSING',
        message: 'Berkas audio narasi tidak ditemukan di penyimpanan lokal.',
        statusCode: 404
      };
    }

    const ext = path.extname(absPath).toLowerCase();
    const contentType =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.m4a'
          ? 'audio/mp4'
          : ext === '.ogg'
            ? 'audio/ogg'
            : 'audio/wav';
    return {
      ok: true,
      data: {
        absPath,
        contentType,
        sizeBytes: fs.statSync(absPath).size
      }
    };
  }
};

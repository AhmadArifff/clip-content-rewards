import fs from 'node:fs';
import type {
  AiProvider,
  PreviewVoiceCloneInput,
  ServiceResult,
  VoiceSampleQuality
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { apiKeyRepository } from '../repositories/api-key.repository.js';
import { decryptSecret } from '../utils/crypto.js';
import type { ActiveAiKeyRecord } from './ai/llm-json.adapter.js';
import { transcribeMediaWithAutoChunking } from './ai/stt.adapter.js';
import {
  inspectVoiceReferenceAudio,
  probeVoiceCloneRuntime,
  synthesizeVoiceClone
} from './ai/tts-narration.service.js';

async function resolveActiveSttKeyForUser(userId: string): Promise<ActiveAiKeyRecord | null> {
  const keys = await apiKeyRepository.listRawActiveByUser(userId);
  const candidate =
    keys.find((k) => k.role === 'stt' && (k.provider === 'groq' || k.provider === 'deepgram' || k.provider === 'openai')) ??
    keys.find((k) => k.provider === 'groq') ??
    keys.find((k) => k.provider === 'deepgram') ??
    keys.find((k) => k.provider === 'openai') ??
    keys.find((k) => k.provider === 'gemini');

  if (!candidate) return null;

  return {
    id: candidate.id,
    provider: candidate.provider as AiProvider,
    defaultModel: candidate.defaultModel,
    rawApiKey: decryptSecret({
      encryptedKey: candidate.encryptedKey,
      iv: candidate.iv,
      authTag: candidate.authTag
    })
  };
}

export const affiliateVoiceCloneService = {
  async getRuntimeStatus(userId: string): Promise<ServiceResult<Awaited<ReturnType<typeof probeVoiceCloneRuntime>>>> {
    const status = await probeVoiceCloneRuntime(userId);
    return { ok: true, data: status };
  },

  async transcribeTalentVoiceSample(
    userId: string,
    talentId: string
  ): Promise<
    ServiceResult<{
      talentId: string;
      voiceSampleTranscript: string;
      language: string | null;
      sttProvider: string;
      voiceSampleQuality: VoiceSampleQuality;
    }>
  > {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }
    if (!talent.consentConfirmed) {
      return {
        ok: false,
        code: 'UGC_CONSENT_REQUIRED',
        message: 'Konfirmasi kepemilikan suara wajib aktif sebelum memproses sampel suara.',
        statusCode: 400
      };
    }
    if (!talent.voiceSamplePath) {
      return {
        ok: false,
        code: 'VOICE_SAMPLE_REQUIRED',
        message: 'Unggah sampel suara Anda (5-10 detik) terlebih dahulu sebelum menjalankan Auto-Transkrip.',
        statusCode: 400
      };
    }

    const sampleAbs = resolveSafeStoragePath(talent.voiceSamplePath);
    if (!fs.existsSync(sampleAbs)) {
      return {
        ok: false,
        code: 'ASSET_FILE_MISSING',
        message: 'Berkas sampel suara tidak ditemukan di penyimpanan lokal. Silakan unggah ulang.',
        statusCode: 404
      };
    }

    const voiceSampleQuality = await inspectVoiceReferenceAudio(talent.voiceSamplePath);
    const sttKey = await resolveActiveSttKeyForUser(userId);
    if (!sttKey) {
      return {
        ok: false,
        code: 'STT_KEY_REQUIRED',
        message:
          'Belum ada kunci API STT (Groq Whisper / Deepgram / OpenAI) atau Gemini aktif di Brankas API. Anda tetap dapat mengetik transkrip sampel suara secara manual.',
        statusCode: 400
      };
    }

    try {
      const transcript = await transcribeMediaWithAutoChunking({
        mediaId: `ugc_${talent.id}`,
        mediaRelativePath: talent.voiceSamplePath,
        durationSec: Math.max(1, voiceSampleQuality.durationSec || 8),
        sttKey
      });

      const cleanText = (transcript.fullText || '').replace(/\u2014/g, ', ').replace(/\s+/g, ' ').trim();
      if (!cleanText) {
        return {
          ok: false,
          code: 'EMPTY_VOICE_TRANSCRIPT',
          message: 'Tidak terdengar ucapan yang jelas pada sampel suara. Pastikan rekaman tanpa musik latar dan suara cukup lantang.',
          statusCode: 422
        };
      }

      await prisma.ugcTalentProfile.update({
        where: { id: talent.id },
        data: { voiceSampleTranscript: cleanText }
      });

      return {
        ok: true,
        data: {
          talentId: talent.id,
          voiceSampleTranscript: cleanText,
          language: transcript.language ?? null,
          sttProvider: sttKey.provider,
          voiceSampleQuality
        }
      };
    } catch (err) {
      return {
        ok: false,
        code: 'VOICE_TRANSCRIBE_FAILED',
        message: err instanceof Error ? err.message : 'Gagal mentranskrip sampel suara secara otomatis.',
        statusCode: 502
      };
    }
  },

  async previewTalentVoiceClone(
    userId: string,
    talentId: string,
    input: PreviewVoiceCloneInput
  ): Promise<
    ServiceResult<{
      talentId: string;
      previewUrl: string;
      durationSec: number;
      chunkCount: number;
      engineUsed: string;
      modeLabel: string;
      voiceSampleQuality: VoiceSampleQuality | null;
    }>
  > {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }
    if (!talent.consentConfirmed) {
      return {
        ok: false,
        code: 'UGC_CONSENT_REQUIRED',
        message: 'Konfirmasi kepemilikan atau izin resmi suara wajib aktif sebelum melakukan kloning suara.',
        statusCode: 400
      };
    }
    if (input.engine !== 'voxcpm_design' && !talent.voiceSamplePath) {
      return {
        ok: false,
        code: 'VOICE_SAMPLE_REQUIRED',
        message: 'Unggah sampel suara Anda (5-10 detik) terlebih dahulu untuk mencoba mode Voice Clone.',
        statusCode: 400
      };
    }

    const voiceSampleQuality = talent.voiceSamplePath
      ? await inspectVoiceReferenceAudio(talent.voiceSamplePath)
      : null;

    const previewRelPath = `affiliate/ugc/${talent.id}/preview_clone.wav`;

    try {
      const synth = await synthesizeVoiceClone({
        userId,
        engine: input.engine,
        text: input.text,
        outputRelPath: previewRelPath,
        referenceAudioRelPath: talent.voiceSamplePath,
        referenceTranscript: talent.voiceSampleTranscript,
        stylePrompt: input.stylePrompt ?? talent.voiceStylePrompt,
        speed: input.speed,
        endpointUrlOverride: input.endpointUrl
      });

      return {
        ok: true,
        data: {
          talentId: talent.id,
          previewUrl: `/api/affiliate/ugc-talents/${talent.id}/voice-preview?t=${Date.now()}`,
          durationSec: synth.durationSec,
          chunkCount: synth.chunkCount,
          engineUsed: synth.engineUsed,
          modeLabel: synth.modeLabel,
          voiceSampleQuality
        }
      };
    } catch (err) {
      return {
        ok: false,
        code: 'VOICE_CLONE_PREVIEW_FAILED',
        message: err instanceof Error ? err.message : 'Gagal menghasilkan pratinjau kloning suara.',
        statusCode: 400
      };
    }
  },

  async resolveTalentVoicePreviewFile(
    userId: string,
    talentId: string
  ): Promise<ServiceResult<{ absPath: string; mimeType: string; sizeBytes: number }>> {
    const talent = await prisma.ugcTalentProfile.findFirst({
      where: { id: talentId, userId }
    });
    if (!talent) {
      return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
    }

    const absPath = resolveSafeStoragePath(`affiliate/ugc/${talent.id}/preview_clone.wav`);
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        code: 'VOICE_PREVIEW_NOT_FOUND',
        message: 'Belum ada hasil pratinjau kloning suara untuk profil ini. Klik Tes Pratinjau terlebih dahulu.',
        statusCode: 404
      };
    }

    return {
      ok: true,
      data: {
        absPath,
        mimeType: 'audio/wav',
        sizeBytes: fs.statSync(absPath).size
      }
    };
  }
};

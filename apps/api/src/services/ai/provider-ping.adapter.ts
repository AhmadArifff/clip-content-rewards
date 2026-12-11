import type { AiProvider } from '@clip/shared';
import { sanitizeSecretFromText } from '../../utils/crypto.js';
import { validateLocalOrLanEndpointUrl } from './ai-media-bridge.service.js';
import { rankDiscoveredGeminiModels } from './llm-json.adapter.js';
import { validateVoiceServerEndpointUrl } from './tts-narration.service.js';

export interface ProviderPingResult {
  ok: boolean;
  statusMessage: string;
  latencyMs: number;
}

export async function pingAiProvider(
  provider: AiProvider,
  rawApiKey: string,
  defaultModel?: string
): Promise<ProviderPingResult> {
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    let url = '';
    const headers: Record<string, string> = {};

    switch (provider) {
      case 'gemini':
        url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(rawApiKey)}`;
        break;
      case 'openai':
        url = 'https://api.openai.com/v1/models';
        headers.Authorization = `Bearer ${rawApiKey}`;
        break;
      case 'anthropic':
        url = 'https://api.anthropic.com/v1/models';
        headers['x-api-key'] = rawApiKey;
        headers['anthropic-version'] = '2023-06-01';
        break;
      case 'openrouter':
        url = 'https://openrouter.ai/api/v1/auth/key';
        headers.Authorization = `Bearer ${rawApiKey}`;
        break;
      case 'groq':
        url = 'https://api.groq.com/openai/v1/models';
        headers.Authorization = `Bearer ${rawApiKey}`;
        break;
      case 'deepgram':
        url = 'https://api.deepgram.com/v1/projects';
        headers.Authorization = `Token ${rawApiKey}`;
        break;
      case 'fal':
        url = 'https://rest.alpha.fal.ai/tokens/';
        headers.Authorization = `Key ${rawApiKey}`;
        break;
      case 'comfyui_local': {
        const check = validateLocalOrLanEndpointUrl(rawApiKey);
        if (!check.ok) {
          return { ok: false, statusMessage: check.reason, latencyMs: Date.now() - started };
        }
        url = `${check.normalizedUrl}/system_stats`;
        break;
      }
      case 'audio8_tts': {
        const check = validateVoiceServerEndpointUrl(rawApiKey);
        if (!check.ok) {
          return { ok: false, statusMessage: check.reason, latencyMs: Date.now() - started };
        }
        url = `${check.normalizedUrl}/v1/models`;
        break;
      }
      case 'voxcpm_tts': {
        const check = validateVoiceServerEndpointUrl(rawApiKey);
        if (!check.ok) {
          return { ok: false, statusMessage: check.reason, latencyMs: Date.now() - started };
        }
        url = `${check.normalizedUrl}/v1/models`;
        break;
      }
    }

    let res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal
    });

    // Server TTS lokal/remote tertentu hanya mengekspos /health (bukan /v1/models)
    if ((provider === 'audio8_tts' || provider === 'voxcpm_tts') && !res.ok) {
      const check = validateVoiceServerEndpointUrl(rawApiKey);
      if (check.ok) {
        res = await fetch(`${check.normalizedUrl}/health`, {
          method: 'GET',
          headers,
          signal: controller.signal
        });
      }
    }

    const latencyMs = Date.now() - started;

    if (res.ok) {
      if (provider === 'gemini' && defaultModel) {
        try {
          const payload = (await res.json()) as {
            models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
          };
          const usableNames = (payload.models ?? [])
            .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
            .map((m) => (m.name ?? '').replace(/^models\//, ''));
          const rankedTop = rankDiscoveredGeminiModels(usableNames).slice(0, 3);
          const exactMatch = usableNames.includes(defaultModel.trim());
          if (exactMatch) {
            return {
              ok: true,
              statusMessage: `Koneksi GEMINI terverifikasi & model "${defaultModel}" aktif (${latencyMs} ms).`,
              latencyMs
            };
          }
          const recText = rankedTop.length > 0 ? rankedTop.join(', ') : 'gemini-2.5-flash, gemini-2.0-flash';
          return {
            ok: false,
            statusMessage: `Kunci GEMINI valid, tetapi model "${defaultModel}" TIDAK tersedia (404) pada akun Anda. Ganti model ke salah satu yang aktif: ${recText}.`,
            latencyMs
          };
        } catch {
          // Lanjutkan pesan sukses standar
        }
      }
      return {
        ok: true,
        statusMessage: `Koneksi ke ${provider.toUpperCase()} terverifikasi (${latencyMs} ms).`,
        latencyMs
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        statusMessage: 'API Key ditolak oleh penyedia layanan. Periksa kembali salinan kunci Anda.',
        latencyMs
      };
    }

    if (res.status === 429) {
      return {
        ok: false,
        statusMessage: 'Batas permintaan (rate limit) atau kuota penyedia API sedang habis.',
        latencyMs
      };
    }

    return {
      ok: false,
      statusMessage: `Penyedia merespons status HTTP ${res.status}. Silakan coba beberapa saat lagi.`,
      latencyMs
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const msg = err instanceof Error ? sanitizeSecretFromText(err.message, [rawApiKey]) : 'Network error';
    const isLocalBridge = provider === 'comfyui_local' || provider === 'audio8_tts' || provider === 'voxcpm_tts';
    return {
      ok: false,
      statusMessage: msg.includes('abort')
        ? isLocalBridge
          ? 'Koneksi ke server lokal/remote TTS/GPU melebihi batas waktu (8 detik). Pastikan service sedang berjalan.'
          : 'Koneksi ke penyedia AI melebihi batas waktu (8 detik). Periksa koneksi internet Anda.'
        : isLocalBridge
          ? 'Gagal menghubungi server ComfyUI/Audio8/VoxCPM2. Pastikan server sudah aktif dan alamat port benar.'
          : 'Gagal menghubungi server penyedia AI. Periksa koneksi internet Anda.',
      latencyMs
    };
  } finally {
    clearTimeout(timeout);
  }
}

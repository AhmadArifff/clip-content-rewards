import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { DeviceHardwareProfileSchema, type DeviceHardwareProfile } from '@clip/shared';
import { env } from '../config/env.js';
import { STORAGE_ROOT } from '../config/storage.js';

interface CommandOutput {
  ok: boolean;
  stdout: string;
}

const CACHE_TTL_MS = 60_000;
const DEFAULT_COMFYUI_ENDPOINT = 'http://127.0.0.1:8188';

let cachedProfile: { data: DeviceHardwareProfile; expiresAt: number } | null = null;

function runSafeCommand(bin: string, args: string[], timeoutMs = 3500): Promise<CommandOutput> {
  return new Promise((resolve) => {
    let stdout = '';
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve({ ok, stdout });
    };

    try {
      const proc = spawn(bin, args, { shell: false, windowsHide: true });
      const timer = setTimeout(() => {
        try {
          proc.kill();
        } catch {
          // Abaikan error saat menutup proses yang timeout
        }
        finish(false);
      }, timeoutMs);

      proc.stdout.on('data', (chunk) => {
        stdout += String(chunk);
      });

      proc.on('error', () => {
        clearTimeout(timer);
        finish(false);
      });

      proc.on('close', (code) => {
        clearTimeout(timer);
        finish(code === 0);
      });
    } catch {
      finish(false);
    }
  });
}

async function detectGpuInfo(): Promise<{ gpuName: string; gpuVramMB: number; isCudaCapable: boolean }> {
  // 1. Prioritas utama: nvidia-smi untuk membaca VRAM CUDA NVIDIA secara akurat (bebas batas 4 GB Win32_VideoController)
  const nv = await runSafeCommand(
    'nvidia-smi',
    ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'],
    2500
  );
  if (nv.ok && nv.stdout.trim().length > 0) {
    const lines = nv.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let bestName = '';
    let bestVram = 0;
    for (const line of lines) {
      const [rawName, rawMem] = line.split(',').map((s) => s.trim());
      const parsedMem = Math.max(0, Math.round(Number(rawMem) || 0));
      if (rawName && parsedMem >= bestVram) {
        bestName = rawName;
        bestVram = parsedMem;
      }
    }
    if (bestName) {
      return {
        gpuName: bestName,
        gpuVramMB: bestVram,
        isCudaCapable: true
      };
    }
  }

  // 2. Fallback Windows: baca adapter grafis lewat PowerShell CIM secara read-only
  if (process.platform === 'win32') {
    const ps = await runSafeCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress'
      ],
      3800
    );
    if (ps.ok && ps.stdout.trim().length > 0) {
      try {
        const parsed = JSON.parse(ps.stdout.trim()) as
          | { Name?: string; AdapterRAM?: number }
          | Array<{ Name?: string; AdapterRAM?: number }>;
        const list = Array.isArray(parsed) ? parsed : [parsed];
        let bestName = '';
        let bestVramMB = 0;
        for (const item of list) {
          const name = String(item?.Name ?? '').trim();
          if (!name) continue;
          const vramMB = Math.max(0, Math.round((Number(item?.AdapterRAM) || 0) / (1024 * 1024)));
          if (!bestName || vramMB > bestVramMB) {
            bestName = name;
            bestVramMB = vramMB;
          }
        }
        if (bestName) {
          const looksNvidia = /\bnvidia\b|\bgeforce\b|\brtx\b|\bgtx\b|\bquadro\b/i.test(bestName);
          return {
            gpuName: bestName,
            gpuVramMB: bestVramMB,
            isCudaCapable: looksNvidia && bestVramMB >= 4096
          };
        }
      } catch {
        // Lanjut ke fallback aman
      }
    }
  }

  return {
    gpuName: 'GPU Terintegrasi / Non-CUDA',
    gpuVramMB: 0,
    isCudaCapable: false
  };
}

function detectDiskFreeGB(): number {
  try {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
    const stats = fs.statfsSync(STORAGE_ROOT);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    if (!Number.isFinite(freeBytes) || freeBytes < 0) return 0;
    return Math.round((freeBytes / (1024 ** 3)) * 100) / 100;
  } catch {
    return 0;
  }
}

async function detectFfmpegEncoders(): Promise<{ available: boolean; encoders: string[] }> {
  const res = await runSafeCommand(env.FFMPEG_PATH, ['-hide_banner', '-encoders'], 3500);
  if (!res.ok) {
    return { available: false, encoders: [] };
  }
  const candidates = ['libx264', 'h264_nvenc', 'h264_amf', 'h264_qsv', 'h264_videotoolbox'];
  const found = candidates.filter((enc) => new RegExp(`\\b${enc}\\b`).test(res.stdout));
  return {
    available: true,
    encoders: found
  };
}

async function probeLocalComfyUi(endpoint = DEFAULT_COMFYUI_ENDPOINT): Promise<boolean> {
  try {
    const resp = await fetch(`${endpoint}/system_stats`, {
      method: 'GET',
      signal: AbortSignal.timeout(1200)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function probeDeviceHardwareProfile(options?: {
  forceRefresh?: boolean;
}): Promise<DeviceHardwareProfile> {
  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh && cachedProfile && Date.now() < cachedProfile.expiresAt) {
    return cachedProfile.data;
  }

  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model?.trim() || 'Prosesor Lokal';
  const cpuLogicalCores = Math.max(1, cpus.length);
  const ramTotalGB = Math.round((os.totalmem() / (1024 ** 3)) * 100) / 100;
  const ramFreeGB = Math.round((os.freemem() / (1024 ** 3)) * 100) / 100;
  const diskFreeGB = detectDiskFreeGB();

  const [gpu, ffmpeg, comfyUiReachable] = await Promise.all([
    detectGpuInfo(),
    detectFfmpegEncoders(),
    probeLocalComfyUi(DEFAULT_COMFYUI_ENDPOINT)
  ]);

  const profile = DeviceHardwareProfileSchema.parse({
    platform: os.platform(),
    arch: os.arch(),
    cpuModel,
    cpuLogicalCores,
    ramTotalGB,
    ramFreeGB,
    gpuName: gpu.gpuName,
    gpuVramMB: gpu.gpuVramMB,
    isCudaCapable: gpu.isCudaCapable,
    diskFreeGB,
    ffmpegAvailable: ffmpeg.available,
    ffmpegHardwareEncoders: ffmpeg.encoders,
    comfyUiReachable,
    comfyUiEndpoint: DEFAULT_COMFYUI_ENDPOINT,
    probedAt: new Date().toISOString()
  });

  cachedProfile = {
    data: profile,
    expiresAt: Date.now() + CACHE_TTL_MS
  };

  return profile;
}

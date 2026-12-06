import {
  RetakeAuditSchema,
  type EdlDocument,
  type RetakeAudit,
  type RetakeCandidate,
  type WordTimestamp
} from '@clip/shared';

// Daftar kata penekanan retoris yang sering diulang dengan sengaja (ditandai confidence: low agar tidak otomatis terpotong)
const EMPHATIC_DOUBLE_WORDS = new Set([
  'sangat',
  'benar',
  'betul',
  'pelan',
  'cepat',
  'jangan',
  'harus',
  'wajib',
  'banyak',
  'lama',
  'jauh',
  'never',
  'very',
  'really',
  'so',
  'no',
  'yes',
  'wait',
  'stop',
  'please',
  'more',
  'too',
  'always'
]);

const FILLER_STUTTERS = new Set(['eh', 'em', 'emm', 'uh', 'uhh', 'um', 'umm', 'anu', 'eee', 'hmm']);

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function joinWords(words: WordTimestamp[], fromIdx: number, toIdxInclusive: number): string {
  return words
    .slice(Math.max(0, fromIdx), Math.min(words.length, toIdxInclusive + 1))
    .map((w) => w.word.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 230);
}

function buildContextSnippet(words: WordTimestamp[], startIdx: number, endIdx: number): string {
  const from = Math.max(0, startIdx - 3);
  const to = Math.min(words.length - 1, endIdx + 5);
  return joinWords(words, from, to).slice(0, 310);
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  const setA = new Set(tokensA.filter((t) => t.length >= 2));
  const setB = new Set(tokensB.filter((t) => t.length >= 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

// Deteksi kandidat salah ucap, gagap, dan retake dari transkrip kata (100% lokal $0, review-gated)
export function scanTranscriptForRetakes(words: WordTimestamp[]): RetakeAudit {
  const cleanWords = words
    .filter((w) => normalizeToken(w.word).length > 0 && w.endSec >= w.startSec)
    .sort((a, b) => a.startSec - b.startSec);

  const norm = cleanWords.map((w) => normalizeToken(w.word));
  const rawCandidates: RetakeCandidate[] = [];
  let seq = 1;

  // 1. Deteksi Retake (frasa 3-9 kata yang diulang dalam jendela <= 12 detik dengan Jaccard >= 0.60)
  for (let i = 0; i < cleanWords.length - 5; i += 1) {
    let matchedRetake = false;
    for (let winLen = 7; winLen >= 3; winLen -= 1) {
      if (i + winLen * 2 > cleanWords.length) continue;
      const firstTokens = norm.slice(i, i + winLen);
      const firstEnd = cleanWords[i + winLen - 1].endSec;

      for (let j = i + winLen; j <= Math.min(cleanWords.length - winLen, i + winLen + 10); j += 1) {
        const secondStart = cleanWords[j].startSec;
        if (secondStart - firstEnd > 12.0) break;
        const secondTokens = norm.slice(j, j + winLen);

        const sim = jaccardSimilarity(firstTokens, secondTokens);
        const sameOpening = firstTokens[0] === secondTokens[0] && firstTokens[1] === secondTokens[1];
        if (sim >= 0.62 || (sameOpening && sim >= 0.5)) {
          const cutStart = Math.max(0, cleanWords[i].startSec - 0.03);
          const cutEnd = Math.max(cutStart + 0.15, cleanWords[j].startSec - 0.04);
          if (cutEnd - cutStart >= 0.25 && cutEnd - cutStart <= 14.0) {
            rawCandidates.push({
              id: `ret_${seq++}`,
              type: 'retake',
              startSec: Math.round(cutStart * 100) / 100,
              endSec: Math.round(cutEnd * 100) / 100,
              durationSec: Math.round((cutEnd - cutStart) * 100) / 100,
              removesText: joinWords(cleanWords, i, j - 1),
              keepsText: joinWords(cleanWords, j, Math.min(cleanWords.length - 1, j + winLen + 2)),
              contextText: buildContextSnippet(cleanWords, i, j + winLen - 1),
              reason: `Pengulangan kalimat terdeteksi (kemiripan ${Math.round(sim * 100)}%); usulkan buang take awal & pertahankan take kedua.`,
              confidence: sim >= 0.75 ? 'high' : 'medium',
              recommended: true
            });
            i = j + winLen - 1;
            matchedRetake = true;
            break;
          }
        }
      }
      if (matchedRetake) break;
    }
  }

  // 2. Deteksi False Start (1-3 kata terpotong jeda >= 0.22s lalu mengulang kata pembuka yang sama)
  for (let i = 0; i < cleanWords.length - 3; i += 1) {
    for (let len = 1; len <= 3; len += 1) {
      const nextStartIdx = i + len;
      if (nextStartIdx + len > cleanWords.length) continue;
      const pauseSec = cleanWords[nextStartIdx].startSec - cleanWords[nextStartIdx - 1].endSec;
      const sameFirst = norm[i] === norm[nextStartIdx];
      const sameSecond = len >= 2 ? norm[i + 1] === norm[nextStartIdx + 1] : true;
      if (sameFirst && sameSecond && pauseSec >= 0.22 && pauseSec <= 3.5 && norm[i].length >= 2) {
        const isEmphaticSingle = len === 1 && EMPHATIC_DOUBLE_WORDS.has(norm[i]);
        const cutStart = Math.max(0, cleanWords[i].startSec - 0.02);
        const cutEnd = Math.max(cutStart + 0.12, cleanWords[nextStartIdx].startSec - 0.03);
        rawCandidates.push({
          id: `fs_${seq++}`,
          type: 'false_start',
          startSec: Math.round(cutStart * 100) / 100,
          endSec: Math.round(cutEnd * 100) / 100,
          durationSec: Math.round((cutEnd - cutStart) * 100) / 100,
          removesText: joinWords(cleanWords, i, nextStartIdx - 1),
          keepsText: joinWords(cleanWords, nextStartIdx, Math.min(cleanWords.length - 1, nextStartIdx + 4)),
          contextText: buildContextSnippet(cleanWords, i, nextStartIdx + 3),
          reason: isEmphaticSingle
            ? `Kata "${cleanWords[i].word}" diulang setelah jeda; periksa apakah penekanan sengaja atau salah mulai.`
            : `Salah mulai (${len} kata terhenti jeda ${pauseSec.toFixed(2)}s lalu diulang kembali).`,
          confidence: isEmphaticSingle ? 'low' : len >= 2 ? 'high' : 'medium',
          recommended: !isEmphaticSingle
        });
        i = nextStartIdx;
        break;
      }
    }
  }

  // 3. Deteksi Stutter / Gagap Langsung (kata sama persis berurutan atau kata gumaman pengisi)
  for (let i = 0; i < cleanWords.length - 1; i += 1) {
    const cur = norm[i];
    const nxt = norm[i + 1];
    const gap = cleanWords[i + 1].startSec - cleanWords[i].endSec;

    if (cur === nxt && gap >= -0.05 && gap <= 0.85 && cur.length >= 2) {
      const isEmphatic = EMPHATIC_DOUBLE_WORDS.has(cur);
      const cutStart = Math.max(0, cleanWords[i].startSec - 0.02);
      const cutEnd = Math.max(cutStart + 0.1, cleanWords[i + 1].startSec - 0.02);
      rawCandidates.push({
        id: `st_${seq++}`,
        type: 'stutter',
        startSec: Math.round(cutStart * 100) / 100,
        endSec: Math.round(cutEnd * 100) / 100,
        durationSec: Math.round((cutEnd - cutStart) * 100) / 100,
        removesText: cleanWords[i].word,
        keepsText: joinWords(cleanWords, i + 1, Math.min(cleanWords.length - 1, i + 4)),
        contextText: buildContextSnippet(cleanWords, i, i + 3),
        reason: isEmphatic
          ? `Pengulangan "${cleanWords[i].word} ${cleanWords[i + 1].word}" berpotensi penekanan retoris; tidak dicentang otomatis.`
          : `Pengulangan kata langsung / gagap ("${cleanWords[i].word} ${cleanWords[i + 1].word}").`,
        confidence: isEmphatic ? 'low' : 'high',
        recommended: !isEmphatic
      });
    } else if (FILLER_STUTTERS.has(cur) && gap >= 0.15) {
      const cutStart = Math.max(0, cleanWords[i].startSec - 0.02);
      const cutEnd = Math.max(cutStart + 0.12, cleanWords[i].endSec + 0.04);
      rawCandidates.push({
        id: `fl_${seq++}`,
        type: 'stutter',
        startSec: Math.round(cutStart * 100) / 100,
        endSec: Math.round(cutEnd * 100) / 100,
        durationSec: Math.round((cutEnd - cutStart) * 100) / 100,
        removesText: cleanWords[i].word,
        keepsText: joinWords(cleanWords, i + 1, Math.min(cleanWords.length - 1, i + 4)),
        contextText: buildContextSnippet(cleanWords, i, i + 3),
        reason: `Gumaman pengisi jeda ("${cleanWords[i].word}") sebelum kalimat berlanjut.`,
        confidence: 'medium',
        recommended: false
      });
    }
  }

  // Deduplikasi rentang tumpang-tindih (prioritaskan retake > false_start > stutter)
  const priority: Record<RetakeCandidate['type'], number> = {
    retake: 3,
    false_start: 2,
    stutter: 1
  };
  rawCandidates.sort((a, b) => priority[b.type] - priority[a.type] || a.startSec - b.startSec);

  const deduped: RetakeCandidate[] = [];
  for (const cand of rawCandidates) {
    const overlaps = deduped.some((d) => cand.startSec < d.endSec && cand.endSec > d.startSec);
    if (!overlaps) {
      deduped.push(cand);
    }
    if (deduped.length >= 40) break;
  }

  deduped.sort((a, b) => a.startSec - b.startSec);

  return RetakeAuditSchema.parse({
    scannedAt: new Date().toISOString(),
    totalWordsScanned: cleanWords.length,
    candidates: deduped,
    approvedCutIds: [],
    savedAt: null
  });
}

export interface ApprovedCutInterval {
  startSec: number;
  endSec: number;
}

// Pecah segmen EDL agar melewati rentang retake/salah ucap yang disetujui user tanpa menyisakan fragmen mikro < 0.45s
export function splitSegmentsExcludingCuts(
  segments: EdlDocument['segments'],
  approvedCutsByMediaId: Map<string, ApprovedCutInterval[]>
): EdlDocument['segments'] {
  if (approvedCutsByMediaId.size === 0) return segments;

  const result: EdlDocument['segments'] = [];
  const MIN_KEEP_SEC = 0.45;

  for (const seg of segments) {
    const cuts = approvedCutsByMediaId.get(seg.mediaAssetId);
    if (!cuts || cuts.length === 0) {
      result.push(seg);
      continue;
    }

    const overlapping = cuts
      .filter((c) => c.endSec > seg.startSec + 0.05 && c.startSec < seg.endSec - 0.05)
      .sort((a, b) => a.startSec - b.startSec);

    if (overlapping.length === 0) {
      result.push(seg);
      continue;
    }

    let cursor = seg.startSec;
    const pieces: EdlDocument['segments'] = [];
    for (const cut of overlapping) {
      const keepEnd = Math.min(seg.endSec, cut.startSec);
      if (keepEnd - cursor >= MIN_KEEP_SEC) {
        pieces.push({
          ...seg,
          startSec: Math.round(cursor * 100) / 100,
          endSec: Math.round(keepEnd * 100) / 100,
          transition: pieces.length === 0 ? seg.transition : 'cut'
        });
      }
      cursor = Math.max(cursor, cut.endSec);
    }

    if (seg.endSec - cursor >= MIN_KEEP_SEC) {
      pieces.push({
        ...seg,
        startSec: Math.round(cursor * 100) / 100,
        endSec: Math.round(seg.endSec * 100) / 100,
        transition: pieces.length === 0 ? seg.transition : 'cut'
      });
    }

    // Jika seluruh segmen habis terpotong, pertahankan segmen asli agar render tidak kosong
    if (pieces.length > 0) {
      result.push(...pieces);
    } else {
      result.push(seg);
    }
  }

  return result;
}

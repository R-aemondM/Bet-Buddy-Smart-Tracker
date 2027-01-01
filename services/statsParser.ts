/**
 * Deterministic, zero-AI match stats parser & client-side OCR preprocessor.
 * Supports:
 *   1. Uploading or pasting screenshots of dark- or light-mode Team Stats panels
 *      (e.g. Google Football "TEAM STATS" with colored pill highlights)
 *   2. Pasting copied Team Stats text directly
 *
 * Uses pure pixel math (<canvas>) + local Tesseract.js OCR — zero AI/LLM calls,
 * zero API keys, and zero server cost.
 */

export interface ParsedMatchStats {
  homeGoals?: number;
  awayGoals?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeYellowCards?: number;
  awayYellowCards?: number;
  homeRedCards?: number;
  awayRedCards?: number;
  homeFouls?: number;
  awayFouls?: number;
  homeShots?: number;
  awayShots?: number;
  homeShotsOnTarget?: number;
  awayShotsOnTarget?: number;
  rawText: string;
  matchedLabels: string[];
}

type StatFieldPair = {
  patterns: RegExp[];
  label: string;
  homeKey: keyof ParsedMatchStats;
  awayKey: keyof ParsedMatchStats;
  max: number;
};

const STAT_DEFINITIONS: StatFieldPair[] = [
  {
    patterns: [/\byellow\s*cards?\b/i, /\byellow\s*card\b/i, /\bbookings?\b/i],
    label: 'Yellow cards',
    homeKey: 'homeYellowCards',
    awayKey: 'awayYellowCards',
    max: 25,
  },
  {
    patterns: [/\bred\s*cards?\b/i, /\bred\s*card\b/i, /\bsend(?:ing)?\s*off\b/i, /\bdismissals?\b/i],
    label: 'Red cards',
    homeKey: 'homeRedCards',
    awayKey: 'awayRedCards',
    max: 10,
  },
  {
    patterns: [/\bcorners?\b/i, /\bcorner\s*kicks?\b/i, /\bcom(?:er|ers)\b/i],
    label: 'Corners',
    homeKey: 'homeCorners',
    awayKey: 'awayCorners',
    max: 40,
  },
  {
    patterns: [/\bshots?\s*on\s*target\b/i],
    label: 'Shots on target',
    homeKey: 'homeShotsOnTarget',
    awayKey: 'awayShotsOnTarget',
    max: 60,
  },
  {
    patterns: [/\bshots?\b/i],
    label: 'Shots',
    homeKey: 'homeShots',
    awayKey: 'awayShots',
    max: 80,
  },
  {
    patterns: [/\bfouls?\b/i],
    label: 'Fouls',
    homeKey: 'homeFouls',
    awayKey: 'awayFouls',
    max: 60,
  },
  {
    patterns: [/\bgoals?\b/i, /\bscore\b/i, /\bfull\s*time\b/i, /\bhalf\s*time\b/i],
    label: 'Score',
    homeKey: 'homeGoals',
    awayKey: 'awayGoals',
    max: 30,
  },
];

// Common OCR character lookalikes for single digits
const fixDigitLike = (token: string): string =>
  token
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[Bb]/g, '8');

const parseStrictInt = (raw: string, max: number): number | null => {
  const cleaned = fixDigitLike(raw.trim().replace(/[()[\]{}.,;:]+/g, ''));
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const n = parseInt(cleaned, 10);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return n;
};

/**
 * Extract the leading (home) and trailing (away) numeric tokens around a stat label line.
 * Handles:
 *   "2 Yellow cards 2"
 *   "1   Red cards   0"
 *   "(9) Corners 5"
 *   "Yellow cards\n2\n2" (multi-line copy-paste)
 */
const extractLeftRightNumbers = (
  line: string,
  pattern: RegExp,
  max: number
): [number, number] | null => {
  const match = line.match(pattern);
  if (!match || match.index === undefined) return null;

  const before = line.slice(0, match.index).trim();
  const after = line.slice(match.index + match[0].length).trim();

  // Pick the closest number before the label and the closest number after the label
  const beforeTokens = before.match(/[0-9OoQDIl|!ZzSsBb]+/g) || [];
  const afterTokens = after.match(/[0-9OoQDIl|!ZzSsBb]+/g) || [];

  if (beforeTokens.length > 0 && afterTokens.length > 0) {
    const left = parseStrictInt(beforeTokens[beforeTokens.length - 1], max);
    const right = parseStrictInt(afterTokens[0], max);
    if (left !== null && right !== null) return [left, right];
  }

  // Fallback for "Corners 9 - 5" or "Yellow cards: 2 2"
  const afterOnly = afterTokens
    .map((t) => parseStrictInt(t, max))
    .filter((v): v is number => v !== null);
  if (beforeTokens.length === 0 && afterOnly.length >= 2) {
    return [afterOnly[0], afterOnly[1]];
  }

  return null;
};

/**
 * Parse raw OCR or pasted Team Stats text deterministically into structured counts.
 */
export function parseTeamStatsText(rawText: string): ParsedMatchStats {
  const result: ParsedMatchStats = {
    rawText,
    matchedLabels: [],
  };

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const assignIfUnset = (def: StatFieldPair, home: number, away: number) => {
    if (result[def.homeKey] !== undefined && result[def.awayKey] !== undefined) return;
    (result as Record<string, any>)[def.homeKey] = home;
    (result as Record<string, any>)[def.awayKey] = away;
    if (!result.matchedLabels.includes(def.label)) {
      result.matchedLabels.push(def.label);
    }
  };

  // Pass 1: single-row "left label right" matching
  for (const line of lines) {
    for (const def of STAT_DEFINITIONS) {
      // Avoid matching "Shots on target" as "Shots"
      if (def.homeKey === 'homeShots' && /on\s*target/i.test(line)) continue;
      // Avoid matching "Yellow cards" / "Red cards" as generic "Goals"
      if (def.homeKey === 'homeGoals' && /card|corner|shot|foul|offside|pass|possess/i.test(line)) continue;

      for (const pat of def.patterns) {
        if (!pat.test(line)) continue;
        const pair = extractLeftRightNumbers(line, pat, def.max);
        if (pair) {
          assignIfUnset(def, pair[0], pair[1]);
          break;
        }
      }
    }
  }

  // Pass 2: multi-line copy-paste (e.g. "2\nYellow cards\n2" or "Yellow cards\n2\n2")
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const def of STAT_DEFINITIONS) {
      if (result[def.homeKey] !== undefined) continue;
      if (def.homeKey === 'homeShots' && /on\s*target/i.test(line)) continue;
      if (!def.patterns.some((p) => p.test(line))) continue;

      // Pattern A: prev line is home, next line is away
      if (i > 0 && i < lines.length - 1) {
        const left = parseStrictInt(lines[i - 1], def.max);
        const right = parseStrictInt(lines[i + 1], def.max);
        if (left !== null && right !== null) {
          assignIfUnset(def, left, right);
          continue;
        }
      }
      // Pattern B: next two lines are home, away
      if (i + 2 < lines.length) {
        const left = parseStrictInt(lines[i + 1], def.max);
        const right = parseStrictInt(lines[i + 2], def.max);
        if (left !== null && right !== null) {
          assignIfUnset(def, left, right);
        }
      }
    }
  }

  // Check standalone score line like "2 - 1" or "1 : 0" near top if goals not found yet
  if (result.homeGoals === undefined && lines.length > 0) {
    for (const line of lines.slice(0, 4)) {
      const m = line.match(/^(?:(?:FT|HT|Score)\s*[:\-]?\s*)?(\d{1,2})\s*[-–:]\s*(\d{1,2})(?:\s*(?:FT|HT))?$/i);
      if (m) {
        const h = parseInt(m[1], 10);
        const a = parseInt(m[2], 10);
        if (h <= 30 && a <= 30) {
          result.homeGoals = h;
          result.awayGoals = a;
          if (!result.matchedLabels.includes('Score')) result.matchedLabels.push('Score');
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Preprocess a Team Stats screenshot on an offscreen canvas so Tesseract reads
 * both normal text AND dark digits inside colored/gray pill badges cleanly.
 * Works for both dark-mode (Google dark theme) and light-mode screenshots.
 */
async function preprocessStatsImage(file: File | Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width < 900 ? 2 : 1.5;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported in this browser.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  // Luminance buffer (0..255)
  const lum = new Uint8Array(total);
  let borderSum = 0;
  let borderCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const l = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      lum[y * w + x] = l;
      if (y < 6 || y >= h - 6 || x < 6 || x >= w - 6) {
        borderSum += l;
        borderCount += 1;
      }
    }
  }

  const isDarkMode = borderCount > 0 ? borderSum / borderCount < 128 : true;

  // Fast integral image to estimate local neighborhood brightness (pill detector)
  const radius = Math.max(5, Math.round(10 * scale));
  const stride = w + 1;
  const integral = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const base = (y + 1) * stride;
    const prev = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += lum[y * w + x];
      integral[base + x + 1] = integral[prev + x + 1] + rowSum;
    }
  }

  const out = ctx.createImageData(w, h);
  const oData = out.data;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h, y + radius + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w, x + radius + 1);
      const area = (y1 - y0) * (x1 - x0);
      const localMean =
        (integral[r1 + x1] - integral[r0 + x1] - integral[r1 + x0] + integral[r0 + x0]) / area;

      const l = lum[y * w + x];
      const diff = l - localMean;
      let ink = false;

      if (isDarkMode) {
        // Case 1: Bright white text on dark background (normal rows & labels)
        if (l > 165 && diff > 15) {
          ink = true;
        } else if (l > 175 && localMean < 145) {
          ink = true;
        } else if (localMean > 80 && l < localMean - 38 && l < 110) {
          // Case 2: Dark digits sitting inside a colored or gray pill badge
          ink = true;
        }
      } else {
        // Light mode: dark text on white background, OR bright text inside colored pill
        if (l < 130 && diff < -18) {
          ink = true;
        } else if (localMean < 195 && l > localMean + 42 && l > 180) {
          ink = true;
        }
      }

      const v = ink ? 0 : 255;
      const idx = (y * w + x) * 4;
      oData[idx] = v;
      oData[idx + 1] = v;
      oData[idx + 2] = v;
      oData[idx + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  if (typeof bitmap.close === 'function') bitmap.close();
  return canvas;
}

/**
 * Run local browser OCR (tesseract.js) on a match stats screenshot.
 * Zero AI, zero API keys, runs directly in the browser.
 */
export async function extractStatsFromImage(
  file: File | Blob,
  onProgress?: (pct: number, status: string) => void
): Promise<ParsedMatchStats> {
  onProgress?.(5, 'Preparing image...');
  const canvas = await preprocessStatsImage(file);

  onProgress?.(18, 'Loading local OCR engine...');
  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(25 + Math.round(m.progress * 70), 'Reading stats...');
      }
    },
  });

  try {
    // PSM 6 treats the stats table as a uniform block of text rows
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });

    const { data } = await worker.recognize(canvas);
    const parsed = parseTeamStatsText(data?.text || '');
    onProgress?.(100, 'Done');
    return parsed;
  } finally {
    await worker.terminate();
  }
}

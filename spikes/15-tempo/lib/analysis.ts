// Pure analysis of captured or rendered samples. Silence and missing audio give NaN or an empty
// result, never a zero that could pass.

import { MARKER_HZ, MARKER_SPACING, markerTime } from './signals.ts';

/** Index of the first sample louder than `threshold`, or -1. */
export function onsetIndex(samples: Float32Array, threshold = 0.01): number {
  return samples.findIndex((x) => Math.abs(x) > threshold);
}

export function lastIndex(samples: Float32Array, threshold = 0.01): number {
  return samples.findLastIndex((x) => Math.abs(x) > threshold);
}

export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const x of samples) sum += x * x;
  return Math.sqrt(sum / samples.length);
}

/** A crossing counts only once the signal has swung this far, as a part of the tone's amplitude. */
const HYSTERESIS = 0.1;

/**
 * Frequency from the interpolated positive-going zero crossings. A crossing counts only after the
 * signal has been below -h and then reaches +h, so that a small spike near zero does not add one.
 */
export function frequency(samples: Float32Array, sampleRate: number): number {
  // The peak of a sine with this RMS: one spike hardly moves it, unlike the largest sample.
  const h = HYSTERESIS * Math.SQRT2 * rms(samples);
  let armed = false;
  let crossing = NaN;
  let first = NaN;
  let last = NaN;
  let count = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i] < -h) armed = true;
    if (!armed) continue;
    if (samples[i - 1] < 0 && samples[i] >= 0) {
      crossing = i - 1 + samples[i - 1] / (samples[i - 1] - samples[i]);
    }
    if (samples[i] > h) {
      if (count === 0) first = crossing;
      last = crossing;
      count++;
      armed = false;
    }
  }
  return count < 2 ? NaN : ((count - 1) * sampleRate) / (last - first);
}

export function cents(hz: number, reference: number): number {
  return 1200 * Math.log2(hz / reference);
}

export interface PitchResult {
  meanCents: number;
  /** The 200 ms window furthest from the reference: shows warble and gaps. */
  worstCents: number;
  pass: boolean;
}

export const PITCH_LIMIT_CENTS = 10;

/** A tone between its onset and its end, leaving out `edge` seconds at both. */
export function pitch(
  samples: Float32Array,
  sampleRate: number,
  reference: number,
  edge = 0.3,
): PitchResult {
  const from = onsetIndex(samples) + Math.round(edge * sampleRate);
  const to = lastIndex(samples) - Math.round(edge * sampleRate);
  const window = Math.round(0.2 * sampleRate);
  if (to - from < window) return { meanCents: NaN, worstCents: NaN, pass: false };
  const meanCents = cents(frequency(samples.subarray(from, to), sampleRate), reference);
  let worstCents = 0;
  for (let at = from; at + window <= to; at += window) {
    const c = cents(frequency(samples.subarray(at, at + window), sampleRate), reference);
    // A window with no frequency stays the worst: no later number is compared greater than NaN.
    if (Number.isNaN(c) || Math.abs(c) > Math.abs(worstCents)) worstCents = c;
  }
  const pass =
    Math.abs(meanCents) <= PITCH_LIMIT_CENTS && Math.abs(worstCents) <= PITCH_LIMIT_CENTS;
  return { meanCents, worstCents, pass };
}

export interface Gap {
  at: number; // seconds into the samples
  length: number; // seconds
}

/**
 * Silences longer than `minimum` inside a continuous tone, between its first and last sound. A dip
 * that stays above the threshold, or a jump in phase, is not seen.
 */
export function gaps(
  samples: Float32Array,
  sampleRate: number,
  minimum = 0.005,
  threshold = 0.005,
): Gap[] {
  const found: Gap[] = [];
  const end = lastIndex(samples, threshold);
  let start = -1;
  for (let i = Math.max(0, onsetIndex(samples, threshold)); i <= end; i++) {
    if (Math.abs(samples[i]) <= threshold) {
      if (start < 0) start = i;
    } else {
      if (start >= 0 && i - start > minimum * sampleRate) {
        found.push({ at: start / sampleRate, length: (i - start) / sampleRate });
      }
      start = -1;
    }
  }
  return found;
}

/** Where "high" starts, and how high a peak up there must be to count as a click. */
export const CLICK_HZ = 6000;
export const CLICK_LEVEL = 0.003;

/**
 * What is above `hz`: a steep windowed-sinc filter (Blackman), so that loud low notes do not leak
 * through. Only where the whole filter fits, so the ends of the samples add nothing.
 */
export function highpass(samples: Float32Array, sampleRate: number, hz = CLICK_HZ): Float32Array {
  const half = 255;
  const taps = new Float64Array(2 * half + 1);
  let sum = 0;
  for (let n = -half; n <= half; n++) {
    const x = (Math.PI * n) / (half + 1);
    const blackman = 0.42 + 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
    const sinc = n
      ? Math.sin((2 * Math.PI * hz * n) / sampleRate) / (Math.PI * n)
      : (2 * hz) / sampleRate;
    taps[n + half] = sinc * blackman;
    sum += taps[n + half];
  }
  // The low-pass, exact at 0 Hz, taken away from the signal itself.
  for (let i = 0; i < taps.length; i++) taps[i] /= -sum;
  taps[half] += 1;
  const out = new Float32Array(Math.max(0, samples.length - taps.length + 1));
  for (let i = 0; i < out.length; i++) {
    let y = 0;
    for (let k = 0; k < taps.length; k++) y += taps[k] * samples[i + k];
    out[i] = y;
  }
  return out;
}

/**
 * Energy above `CLICK_HZ` in dB against the whole, and clicks per second up there: peaks over
 * `CLICK_LEVEL`, those within 2 ms of the last counted one belonging to it.
 */
export function clicks(samples: Float32Array, sampleRate: number) {
  const high = highpass(samples, sampleRate);
  let count = 0;
  let last = -Infinity;
  high.forEach((x, i) => {
    if (Math.abs(x) <= CLICK_LEVEL || i - last < 0.002 * sampleRate) return;
    count++;
    last = i;
  });
  return {
    db: 20 * Math.log10(rms(high) / rms(samples)),
    count,
    perSecond: count / (high.length / sampleRate),
  };
}

/** The largest sample, and how many are beyond full scale. */
export function overs(samples: Float32Array) {
  let peak = 0;
  let over = 0;
  for (const x of samples) {
    peak = Math.max(peak, Math.abs(x));
    if (Math.abs(x) > 1) over++;
  }
  return { peak, over };
}

export interface Marker {
  time: number; // energy centre, seconds into the samples
  index: number; // 0 to 15, from the frequency
  energy: number; // of the whole piece
}

/** Power at one frequency. */
function goertzel(samples: Float32Array, sampleRate: number, hz: number): number {
  const k = 2 * Math.cos((2 * Math.PI * hz) / sampleRate);
  let a = 0;
  let b = 0;
  for (const x of samples) [a, b] = [x + k * a - b, a];
  return a * a + b * b - k * a * b;
}

/**
 * The marker bursts in the samples. `scaleAt` is the factor by which pitch is shifted at a time: 1
 * for anything that keeps pitch, the playback rate for the plain source node.
 */
export function findMarkers(
  samples: Float32Array,
  sampleRate: number,
  scaleAt: (time: number) => number = () => 1,
): Marker[] {
  const hop = Math.round(0.002 * sampleRate);
  const loud: boolean[] = [];
  for (let at = 0; at < samples.length; at += hop) {
    loud.push(rms(samples.subarray(at, at + hop)) > 0.05);
  }
  // Loud hops closer than 30 ms belong to one burst.
  const bursts: [number, number][] = [];
  loud.forEach((is, i) => {
    if (!is) return;
    const previous = bursts.at(-1);
    if (previous && i - previous[1] <= 15) previous[1] = i;
    else bursts.push([i, i]);
  });
  const found: Marker[] = [];
  for (const [a, b] of bursts) {
    // Under 10 ms is a fragment (a click, or a burst cut by a pause).
    if ((b - a + 1) * hop < 0.01 * sampleRate) continue;
    const from = Math.max(0, (a - 5) * hop);
    const burst = samples.subarray(from, (b + 6) * hop);
    let sum = 0;
    let weighted = 0;
    burst.forEach((x, i) => {
      sum += x * x;
      weighted += i * x * x;
    });
    const time = (from + weighted / sum) / sampleRate;
    const scale = scaleAt(time);
    const power = MARKER_HZ.map((hz) => goertzel(burst, sampleRate, hz * scale));
    found.push({ time, index: power.indexOf(Math.max(...power)), energy: sum });
  }
  return found;
}

/**
 * A burst may come out as a strong piece with fainter copies around it. Splits the found pieces into
 * the strongest of each burst and the rest, each of those with its offset and energy against it.
 */
export function splitCopies(found: Marker[]) {
  const bursts: Marker[][] = [];
  for (const piece of found) {
    const last = bursts.at(-1)?.at(-1);
    if (last && last.index === piece.index && piece.time - last.time < 0.2) {
      bursts.at(-1)!.push(piece);
    } else bursts.push([piece]);
  }
  const main: Marker[] = [];
  const copies: { offset: number; energy: number }[] = [];
  for (const burst of bursts) {
    const strongest = burst.reduce((a, b) => (b.energy > a.energy ? b : a));
    main.push(strongest);
    for (const piece of burst) {
      if (piece === strongest) continue;
      copies.push({
        offset: piece.time - strongest.time,
        energy: piece.energy / strongest.energy,
      });
    }
  }
  return { main, copies };
}

/**
 * First to last burst, by the strongest piece of each, and how many bursts: a faint copy ahead of
 * the first or behind the last does not stretch the span.
 */
export function burstSpan(found: Marker[]) {
  const { main } = splitCopies(found);
  return {
    seconds: (main.at(-1)?.time ?? NaN) - (main[0]?.time ?? NaN),
    bursts: main.length,
  };
}

/** How many copies, how far off at most, and their energy against the main burst. */
export function copySummary(copies: { offset: number; energy: number }[]) {
  return {
    copies: copies.length,
    offset: Math.max(0, ...copies.map((c) => Math.abs(c.offset))),
    // One loud copy at the start of a track must not stand for the rest.
    medianEnergy: median(copies.map((c) => c.energy)),
    maxEnergy: Math.max(0, ...copies.map((c) => c.energy)),
  };
}

/** The original time of the marker with this index that is nearest to `position`. */
export function originalNear(index: number, position: number): number {
  const cycle = MARKER_HZ.length * MARKER_SPACING;
  const base = markerTime(index);
  return base + Math.max(0, Math.round((position - base) / cycle)) * cycle;
}

/**
 * Original times for markers played in order from the first marker of a signal, with no seek. A gap
 * of 16 markers or more between two found ones would not be seen.
 */
export function unwrap(found: Marker[]): { time: number; original: number }[] {
  let n = 0;
  return found.map((marker, i) => {
    if (i === 0) n = marker.index;
    else n += (marker.index - found[i - 1].index + MARKER_HZ.length) % MARKER_HZ.length;
    return { time: marker.time, original: markerTime(n) };
  });
}

export interface Line {
  slope: number;
  intercept: number;
}

/** Least squares. */
export function fitLine(points: [number, number][]): Line {
  const n = points.length;
  const x = points.reduce((s, p) => s + p[0], 0) / n;
  const y = points.reduce((s, p) => s + p[1], 0) / n;
  const top = points.reduce((s, p) => s + (p[0] - x) * (p[1] - y), 0);
  const bottom = points.reduce((s, p) => s + (p[0] - x) ** 2, 0);
  const slope = n < 2 ? NaN : top / bottom;
  return { slope, intercept: y - slope * x };
}

export function intersection(a: Line, b: Line): number {
  return (b.intercept - a.intercept) / (a.slope - b.slope);
}

/**
 * When the output's timing bent to a new tempo, in ms after `command`: where the lines through the
 * main bursts before and after it meet. Faint copies are left out, as they would tilt the lines.
 * `from` is the time of the first sample on the clock that `command` was read from.
 */
export function tempoBend(found: Marker[], from: number, command: number) {
  const points = unwrap(splitCopies(found).main).map((p): [number, number] => [
    from + p.time - command,
    p.original,
  ]);
  const old = fitLine(points.filter(([t]) => t >= -2 && t < -0.03));
  const next = fitLine(points.filter(([t]) => t >= 0.4 && t < 2.4));
  const slopes: [number, number] = [old.slope, next.slope];
  return { ms: intersection(old, next) * 1000, slopes };
}

/**
 * An engine's play latency over an immediate start. The plain control starts `leadMs` ahead on
 * purpose, so that lead is taken back out of its figure before subtracting.
 */
export function latencyExcess(ms: number, plain: { median: number; leadMs: number }): number {
  return ms - (plain.median - plain.leadMs);
}

export function median(values: number[]): number {
  if (values.length === 0 || values.some(Number.isNaN)) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

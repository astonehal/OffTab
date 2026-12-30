// Generated test audio. Pure functions: no Web Audio, no files, no randomness that varies by run.

export const SAMPLE_RATE = 48000;

export type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

function stereo(mono: Float32Array<ArrayBuffer>): Stereo {
  return [mono, mono.slice()];
}

export function sine(hz: number, seconds: number, sampleRate = SAMPLE_RATE): Stereo {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  for (let i = 0; i < out.length; i++) out[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  return stereo(out);
}

/** A marker is a shaped tone burst. Its frequency says which one of a cycle of 16 it is. */
export const MARKER_SPACING = 0.25;
export const MARKER_LENGTH = 0.05;
/** 500 Hz upwards, a sixth of an octave apart. */
export const MARKER_HZ = Array.from({ length: 16 }, (_, k) => 500 * 2 ** (k / 6));

/** Original time of the energy centre of the n-th marker. */
export function markerTime(n: number): number {
  return n * MARKER_SPACING + MARKER_LENGTH / 2;
}

export function markers(seconds: number, sampleRate = SAMPLE_RATE): Stereo {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const length = Math.round(MARKER_LENGTH * sampleRate);
  for (let n = 0; n * MARKER_SPACING + MARKER_LENGTH <= seconds; n++) {
    const start = Math.round(n * MARKER_SPACING * sampleRate);
    const hz = MARKER_HZ[n % MARKER_HZ.length];
    for (let i = 0; i < length; i++) {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length);
      out[start + i] = 0.8 * window * Math.sin((2 * Math.PI * hz * i) / sampleRate);
    }
  }
  return stereo(out);
}

/** Seeded noise (mulberry32), so every run renders the same drums. */
function noise(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** A 120 bpm kick, snare and hat over changing chords: something for a stretcher to chew on. */
export function drumsAndChords(seconds: number, sampleRate = SAMPLE_RATE): Stereo {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const random = noise(15);
  const chords = [
    [110, 220, 277.18, 329.63],
    [87.31, 174.61, 220, 261.63],
    [130.81, 196, 261.63, 329.63],
    [98, 196, 246.94, 293.66],
  ];
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    const beat = t % 0.5;
    const backbeat = (t + 0.5) % 1;
    const eighth = t % 0.25;
    const kick = 0.5 * Math.exp(-beat * 18) * Math.sin(2 * Math.PI * 55 * beat);
    const n = random();
    const snare = 0.3 * Math.exp(-backbeat * 25) * n;
    const hat = 0.12 * Math.exp(-eighth * 90) * n;
    let chord = 0;
    for (const hz of chords[Math.floor(t / 2) % chords.length]) {
      for (let h = 1; h <= 3; h++) chord += Math.sin(2 * Math.PI * hz * h * t) / (h * h);
    }
    out[i] = kick + snare + hat + 0.07 * chord;
  }
  return stereo(out);
}

/** 0 to 1 over `attack`, then back to 0 over the last `release` of `length`, all in seconds. */
function fade(t: number, length: number, attack: number, release: number): number {
  const x = Math.max(0, Math.min(1, t / attack, (length - t) / release));
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

/**
 * Bass notes and held chords with nothing above about 1 kHz and no sudden edge, so that anything
 * high in a render of it was put there by the engine.
 */
export function bassAndChords(seconds: number, sampleRate = SAMPLE_RATE): Stereo {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const chords = [
    [220, 277.18, 329.63],
    [174.61, 220, 261.63],
    [196, 261.63, 329.63],
    [196, 246.94, 293.66],
  ];
  const bass = [55, 43.65, 65.41, 49];
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    const bar = Math.floor(t / 2) % chords.length;
    // A bass note every half second, an octave up on the off-beats.
    const beat = t % 0.5;
    const root = bass[bar] * (Math.floor(t / 0.5) % 2 ? 2 : 1);
    let note = 0;
    for (let h = 1; h <= 3; h++) note += Math.sin(2 * Math.PI * root * h * beat) / h;
    let chord = 0;
    for (const hz of chords[bar]) {
      for (let h = 1; h <= 3; h++) chord += Math.sin(2 * Math.PI * hz * h * t) / (h * h);
    }
    out[i] =
      fade(t, seconds, 0.1, 0.1) *
      (0.25 * Math.exp(-beat * 4) * fade(beat, 0.5, 0.01, 0.05) * note +
        0.08 * fade(t % 2, 2, 0.05, 0.05) * chord);
  }
  return stereo(out);
}

/** Scaled so that the loudest sample is exactly `peak`. */
export function normalize([left]: Stereo, peak = 1): Stereo {
  const loudest = left.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  return stereo(left.map((x) => (x / loudest) * peak));
}

/** 16-bit PCM WAV, for the media element engine and for file inputs. */
export function encodeWav(channels: Float32Array[], sampleRate = SAMPLE_RATE): ArrayBuffer {
  const frames = channels[0].length;
  const bytes = frames * channels.length * 2;
  const data = new ArrayBuffer(44 + bytes);
  const view = new DataView(data);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, bytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      view.setInt16(at, Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767), true);
      at += 2;
    }
  }
  return data;
}

/** Audio made in code, so that no audio file is committed. */

/** A sine tone: 16-bit mono WAV. */
export function toneWav(seconds = 2.5, hertz = 440): Buffer {
  const rate = 8000;
  const samples = Math.round(rate * seconds);
  const file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); // length of the format chunk
  file.writeUInt16LE(1, 20); // PCM
  file.writeUInt16LE(1, 22); // one channel
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28); // bytes a second
  file.writeUInt16LE(2, 32); // bytes a sample frame
  file.writeUInt16LE(16, 34); // bits a sample
  file.write('data', 36);
  file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    const value = 3000 * Math.sin((2 * Math.PI * hertz * i) / rate);
    file.writeInt16LE(Math.round(value), 44 + i * 2);
  }
  return file;
}

/**
 * A silent MP3: MPEG-1 Layer III frames at 128 kbit/s, 44.1 kHz, mono. A frame is 417 bytes and
 * 1152 samples; with its side information and data all zero it is silent.
 */
export function silentMp3(seconds = 3.5): Buffer {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0xc0]);
  return Buffer.concat(Array<Buffer>(Math.ceil((seconds * 44100) / 1152)).fill(frame));
}

/** A mono 16-bit WAV of the given samples (-1 to 1). */
function wav(rate: number, samples: number, value: (index: number) => number): Buffer {
  const file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20); // PCM
  file.writeUInt16LE(1, 22); // one channel
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) file.writeInt16LE(Math.round(32767 * value(i)), 44 + i * 2);
  return file;
}

/** The level a ramp starts at, and how much it rises from its first sample to its last. */
export const RAMP_FLOOR = 0.05;
export const RAMP_RISE = 0.9;

/**
 * A level that rises steadily, so that any sample that reaches the output says which second of the
 * file it is: (level - RAMP_FLOOR) / RAMP_RISE * seconds. Never zero, so that zero is silence.
 */
export function rampWav(seconds: number): Buffer {
  const samples = 8000 * seconds;
  return wav(8000, samples, (i) => RAMP_FLOOR + (RAMP_RISE * i) / samples);
}

/** A long, quiet tone at the lowest rate a browser takes, to keep an hour and more small. */
export function longWav(seconds: number): Buffer {
  return wav(3000, 3000 * seconds, (i) => (i % 6 < 3 ? 0.05 : -0.05));
}

function crc(bytes: Uint8Array, width: 8 | 16 | 32, polynomial: number): number {
  const top = 2 ** (width - 1);
  let value = 0;
  for (const byte of bytes) {
    value = (value ^ (byte * 2 ** (width - 8))) >>> 0;
    for (let bit = 0; bit < 8; bit += 1) {
      const carry = value >= top;
      value = (value * 2) % 2 ** width;
      if (carry) value = (value ^ polynomial) >>> 0;
    }
  }
  return value;
}

/** A FLAC file of a 440 Hz tone, mono 16-bit 8 kHz, in uncompressed (verbatim) frames. */
export function toneFlac(seconds: number): Buffer {
  const rate = 8000;
  const block = 4000;
  const frames = Math.round((seconds * rate) / block);
  const info = Buffer.alloc(34);
  info.writeUInt16BE(block, 0);
  info.writeUInt16BE(block, 2);
  // Rate (20 bits), channels - 1 (3), bits - 1 (5), total samples (36).
  info.writeBigUInt64BE((BigInt(rate) << 44n) | (15n << 36n) | BigInt(frames * block), 10);
  const parts = [Buffer.from('fLaC'), Buffer.from([0x80, 0, 0, 34]), info];
  for (let n = 0; n < frames; n += 1) {
    // Block size in 16 bits after the frame number; rate from STREAMINFO; 16-bit mono.
    const head = Buffer.from([0xff, 0xf8, 0x70, 0x08, n, (block - 1) >> 8, (block - 1) & 0xff]);
    const body = Buffer.alloc(1 + block * 2);
    body[0] = 0x02;
    for (let i = 0; i < block; i += 1) {
      const sample = 3000 * Math.sin((2 * Math.PI * 440 * (n * block + i)) / rate);
      body.writeInt16BE(Math.round(sample), 1 + i * 2);
    }
    const frame = Buffer.concat([head, Buffer.from([crc(head, 8, 0x07)]), body]);
    const check = Buffer.alloc(2);
    check.writeUInt16BE(crc(frame, 16, 0x8005));
    parts.push(frame, check);
  }
  return Buffer.concat(parts);
}

function oggPage(type: number, granule: number, sequence: number, packets: Buffer[]): Buffer {
  const head = Buffer.alloc(27 + packets.length);
  head.write('OggS', 0);
  head[5] = type;
  head.writeBigUInt64LE(BigInt(granule), 6);
  head.writeUInt32LE(1, 14); // stream serial number
  head.writeUInt32LE(sequence, 18);
  head[26] = packets.length;
  packets.forEach((packet, i) => (head[27 + i] = packet.length)); // each under 255 bytes
  const page = Buffer.concat([head, ...packets]);
  page.writeUInt32LE(crc(page, 32, 0x04c11db7), 22);
  return page;
}

/** Silent Opus in an Ogg container, as .opus and many .ogg files are. */
export function silentOggOpus(seconds: number): Buffer {
  const skip = 312;
  const id = Buffer.alloc(19);
  id.write('OpusHead', 0);
  id[8] = 1; // version
  id[9] = 1; // one channel
  id.writeUInt16LE(skip, 10);
  id.writeUInt32LE(48000, 12);
  const tags = Buffer.alloc(16);
  tags.write('OpusTags', 0);
  const pages = [oggPage(2, 0, 0, [id]), oggPage(0, 0, 1, [tags])];
  // A packet is 20 ms (960 samples at 48 kHz): these three bytes decode to silence.
  const packet = Buffer.from([0xf8, 0xff, 0xfe]);
  const total = skip + seconds * 48000;
  const count = Math.ceil(total / 960);
  for (let done = 0; done < count; done += 250) {
    const here = Math.min(250, count - done);
    const last = done + here === count;
    const granule = last ? total : (done + here) * 960;
    pages.push(oggPage(last ? 4 : 0, granule, pages.length, Array<Buffer>(here).fill(packet)));
  }
  return Buffer.concat(pages);
}

// One silent AAC-LC frame: 1024 samples, mono, 44.1 kHz.
const AAC_FRAME = [0x00, 0xc8, 0x00, 0x80, 0x23, 0x80];
const aacFrames = (seconds: number) => Math.ceil((seconds * 44100) / 1024);

/** Silent AAC in ADTS frames, as an .aac file is. */
export function silentAac(seconds: number): Buffer {
  const length = 7 + AAC_FRAME.length;
  const header = [0xff, 0xf1, 0x50, 0x40, length >> 3, ((length & 7) << 5) | 0x1f, 0xfc];
  const frame = Buffer.from([...header, ...AAC_FRAME]);
  return Buffer.concat(Array<Buffer>(aacFrames(seconds)).fill(frame));
}

const u16 = (...values: number[]) =>
  Buffer.concat(values.map((value) => Buffer.from([value >> 8, value & 0xff])));
const u32 = (...values: number[]) =>
  Buffer.concat(values.map((value) => Buffer.from(Uint32Array.of(value).buffer).reverse()));
const zeros = (count: number) => Buffer.alloc(count);
const box = (type: string, ...content: Buffer[]) => {
  const body = Buffer.concat(content);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type), body]);
};
/** An MPEG-4 descriptor shorter than 128 bytes. */
const descriptor = (tag: number, ...content: Buffer[]) => {
  const body = Buffer.concat(content);
  return Buffer.concat([Buffer.from([tag, body.length]), body]);
};

/** The same silent AAC in an MP4 container, as an .m4a file is. */
export function silentM4a(seconds: number): Buffer {
  const count = aacFrames(seconds);
  const length = count * 1024;
  const ftyp = box('ftyp', Buffer.from('M4A '), u32(0), Buffer.from('M4A isommp42'));
  const mdat = box('mdat', ...Array<Buffer>(count).fill(Buffer.from(AAC_FRAME)));
  const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  const config = descriptor(
    4,
    Buffer.from([0x40, 0x15, 0, 0, 0]),
    u32(0, 0),
    descriptor(5, Buffer.from([0x12, 0x08])), // AAC-LC, 44.1 kHz, mono
  );
  const esds = box(
    'esds',
    u32(0),
    descriptor(3, u16(1), zeros(1), config, descriptor(6, Buffer.from([2]))),
  );
  const mp4a = box(
    'mp4a',
    zeros(6),
    u16(1),
    zeros(8),
    u16(1, 16),
    zeros(4),
    u32(44100 * 65536),
    esds,
  );
  const table = box(
    'stbl',
    box('stsd', u32(0, 1), mp4a),
    box('stts', u32(0, 1, count, 1024)),
    box('stsc', u32(0, 1, 1, count, 1)),
    box('stsz', u32(0, AAC_FRAME.length, count)),
    box('stco', u32(0, 1, ftyp.length + 8)),
  );
  const media = box(
    'mdia',
    box('mdhd', u32(0, 0, 0, 44100, length), u16(0x55c4, 0)),
    box('hdlr', u32(0, 0), Buffer.from('soun'), zeros(13)),
    box(
      'minf',
      box('smhd', zeros(8)),
      box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
      table,
    ),
  );
  const header = box(
    'mvhd',
    u32(0, 0, 0, 44100, length, 0x10000),
    u16(0x100),
    zeros(10),
    matrix,
    zeros(24),
    u32(2),
  );
  const track = box('tkhd', u32(7, 0, 0, 1, 0, length, 0, 0, 0), u16(0x100, 0), matrix, u32(0, 0));
  return Buffer.concat([ftyp, mdat, box('moov', header, box('trak', track, media))]);
}

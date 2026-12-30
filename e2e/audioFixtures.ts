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

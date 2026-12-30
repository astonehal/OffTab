/** Test support: the parts of Web Audio the player uses, with a clock the test moves. */
export class FakeSource {
  buffer: AudioBuffer | null = null;
  onended: (() => void) | null = null;
  offset: number | null = null;
  stopped = false;
  connected = false;

  connect() {
    this.connected = true;
  }
  disconnect() {
    this.connected = false;
  }
  start(...[, offset = 0]: number[]) {
    this.offset = offset;
  }
  stop() {
    this.stopped = true;
  }
}

export class FakeContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  destination = {};
  sources: FakeSource[] = [];
  /** The length of the next track decoded; null makes decoding fail. */
  duration: number | null = 200;

  async resume() {
    this.state = 'running';
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  async decodeAudioData(): Promise<AudioBuffer> {
    if (this.duration === null) throw new DOMException('bad file', 'EncodingError');
    return { duration: this.duration } as AudioBuffer;
  }
  /** Sources that can still sound. */
  get active() {
    return this.sources.filter((source) => source.offset !== null && !source.stopped);
  }
}

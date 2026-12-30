/* global AudioWorkletProcessor, registerProcessor, currentFrame */

// Sends the first channel of its input to the page in blocks, each stamped with its context frame.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(4096);
    this.used = 0;
    this.from = 0;
    this.done = false;
    this.port.onmessage = () => {
      this.flush();
      this.port.postMessage(null);
      this.done = true;
    };
  }

  flush() {
    if (this.used)
      this.port.postMessage({ frame: this.from, data: this.block.slice(0, this.used) });
    this.used = 0;
  }

  process(inputs) {
    if (this.done) return false;
    const channel = inputs[0][0];
    if (this.used === 0) this.from = currentFrame;
    // A block with nothing connected is silence, so that the timeline stays whole.
    if (channel) this.block.set(channel, this.used);
    else this.block.fill(0, this.used, this.used + 128);
    this.used += 128;
    if (this.used === this.block.length) this.flush();
    return true;
  }
}

registerProcessor('spike-recorder', Recorder);

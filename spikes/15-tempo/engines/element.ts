import { clamp } from './timeline.ts';
import type { CreateEngine, TempoEngine } from './types.ts';

/** The browser's media element with `preservesPitch`, routed into the graph. */
export const createElementEngine: CreateEngine = (context, output) => {
  const element = new Audio();
  element.preservesPitch = true;
  element.preload = 'auto';
  const source = context.createMediaElementSource(element);
  let url = '';

  const engine: TempoEngine = {
    async load({ blob }) {
      url = URL.createObjectURL(blob);
      source.connect(output);
      await new Promise<void>((resolve, reject) => {
        element.oncanplaythrough = () => resolve();
        element.onerror = () => reject(new Error(element.error?.message || 'media error'));
        element.src = url;
      });
      element.oncanplaythrough = null;
    },
    async play() {
      if (context.state !== 'running') void context.resume();
      await element.play();
    },
    pause: () => element.pause(),
    stop() {
      element.pause();
      element.currentTime = 0;
    },
    seek(seconds) {
      element.currentTime = clamp(seconds, element.duration || 0);
    },
    setRate(rate) {
      // The default rate is what a later load would reset to.
      element.defaultPlaybackRate = rate;
      element.playbackRate = rate;
    },
    position: () => element.currentTime,
    dispose() {
      element.pause();
      element.onended = null;
      element.onerror = null;
      element.removeAttribute('src');
      element.load();
      source.disconnect();
      if (url) URL.revokeObjectURL(url);
    },
  };
  element.onended = () => {
    engine.stop();
    engine.onEnded?.();
  };
  return engine;
};

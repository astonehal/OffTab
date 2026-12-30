// The scripted session of 20 tempo changes with pause, resume and seek between them and together
// with them, run by the measurements and by the prototype's "Run 20 changes" button.

export interface Step {
  rate?: number;
  seek?: number; // original-track seconds
  pause?: boolean;
  play?: boolean;
}

/** Seconds between steps. */
export const STEP_SECONDS = 1.2;

export const STEPS: Step[] = [
  { rate: 0.5 },
  { rate: 0.75 },
  { rate: 1.2 },
  { pause: true },
  { play: true },
  { rate: 1 },
  { rate: 0.6 },
  { seek: 10.3 },
  { rate: 1.1 },
  { pause: true, rate: 0.5 },
  { play: true },
  { rate: 0.9, seek: 2.7 },
  { rate: 0.55 },
  { rate: 1.15 },
  { pause: true },
  { seek: 21.9 },
  { play: true, rate: 0.75 },
  { rate: 1 },
  { rate: 0.5, seek: 6.1 },
  { rate: 0.8 },
  { pause: true },
  { play: true, rate: 1.2 },
  { rate: 0.65 },
  { seek: 15.4 },
  { rate: 0.95 },
  { rate: 0.5 },
  { rate: 1 },
];

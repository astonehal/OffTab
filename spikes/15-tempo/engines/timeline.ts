// Where in the original track the audio is, from the audio clock, for engines driven by samples.

export interface Segment {
  at: number; // context time from which this segment holds
  input: number; // original-track seconds at `at`
  rate: number;
  active: boolean;
}

export class Timeline {
  private segments: Segment[] = [{ at: 0, input: 0, rate: 1, active: false }];

  /** Forgets the past: nothing scheduled before this can still be heard. */
  reset(segment: Segment): void {
    this.segments = [segment];
  }

  /** As Signalsmith's schedule does: a change drops those not yet due at `now`. */
  change(segment: Segment, now: number): void {
    const due = this.segments.filter((s) => s.at < now);
    this.segments = [...(due.length ? due : this.segments.slice(0, 1)), segment];
    // Only the recent past is ever asked about.
    this.segments = this.segments.slice(-8);
  }

  /** The last thing asked for, whether or not it is due yet. */
  latest(): Segment {
    return this.segments[this.segments.length - 1];
  }

  inputAt(time: number): number {
    const segment = this.segments.findLast((s) => s.at <= time) ?? this.segments[0];
    return advance(segment, time);
  }
}

export function advance(s: Segment, time: number): number {
  return s.input + (s.active ? Math.max(0, time - s.at) * s.rate : 0);
}

export const clamp = (seconds: number, duration: number) =>
  Math.min(Math.max(seconds, 0), duration);

/** Calls `end` once `position` reaches `duration`. `cancel` before every change of plan. */
export function endWatcher(position: () => number, duration: () => number, end: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => clearTimeout(timer);
  const watch = (rate: number) => {
    cancel();
    const check = () => {
      const left = duration() - position();
      if (left <= 0.001) end();
      else timer = setTimeout(check, Math.max(20, (left / rate) * 1000));
    };
    timer = setTimeout(check, 20);
  };
  return { watch, cancel };
}

// The throwaway listening page: three engines shown as A, B and C, scored by ear. With
// `?compare=preset`, two Signalsmith presets as A and B, with scores of their own.

import { createElementEngine } from './engines/element.ts';
import { createSignalsmithEngine, signalsmithEngine } from './engines/signalsmith.ts';
import { createSoundTouchEngine } from './engines/soundtouch.ts';
import type { CreateEngine, EngineId, TempoEngine } from './engines/types.ts';
import { STEPS, STEP_SECONDS } from './lib/changes.ts';

type Choice = EngineId | 'signalsmith-default';
interface Offered {
  name: string;
  create: CreateEngine;
}
interface Page {
  engines: Partial<Record<Choice, Offered>>;
  /** Tempos a rating is wanted for. The others can still be chosen and scored. */
  wanted: number[];
  scoresKey: string;
  orderKey: string;
}

const NORMAL: Page = {
  engines: {
    signalsmith: { name: 'Signalsmith Stretch', create: createSignalsmithEngine },
    soundtouch: { name: 'SoundTouchJS', create: createSoundTouchEngine },
    element: { name: 'Browser preservesPitch', create: createElementEngine },
  },
  wanted: [50, 75, 100, 120],
  scoresKey: 'offtab-spike15',
  orderKey: 'offtab-spike15-order',
};
// The ids are what stored scores are kept under: here 'signalsmith' stays the `cheaper` preset.
const PRESETS: Page = {
  engines: {
    signalsmith: {
      name: 'Signalsmith Stretch, cheaper preset',
      create: signalsmithEngine('cheaper'),
    },
    'signalsmith-default': {
      name: 'Signalsmith Stretch, default preset',
      create: signalsmithEngine('default'),
    },
  },
  wanted: [50, 75, 120],
  scoresKey: 'offtab-spike15-preset',
  orderKey: 'offtab-spike15-preset-order',
};

const COMPARE = new URLSearchParams(location.search).get('compare') === 'preset';
const PAGE = COMPARE ? PRESETS : NORMAL;
const IDS = Object.keys(PAGE.engines) as Choice[];
const engineOf = (id: Choice) => PAGE.engines[id]!;
const LETTERS = ['A', 'B', 'C'];
const TEMPOS = [50, 75, 100, 120];
const CLIPS = 3;

interface Score {
  engine: Choice;
  clip: string;
  tempo: number;
  score: number | null;
  notes: string;
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fileInput = el<HTMLInputElement>('file');
const seek = el<HTMLInputElement>('seek');
const scoreSelect = el<HTMLSelectElement>('score');
const notes = el<HTMLInputElement>('notes');
const results = el<HTMLTextAreaElement>('results');
const say = (id: string, text: string) => (el(id).textContent = text);

function loadScores(): Record<string, Score> {
  try {
    const stored = JSON.parse(localStorage.getItem(PAGE.scoresKey) ?? 'null');
    if (stored?.version === 1 && typeof stored.scores === 'object' && stored.scores !== null) {
      return stored.scores;
    }
  } catch {
    // Corrupt or unreadable: start again.
  }
  return {};
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    say('message', 'The scores could not be saved. Press "Copy results" now.');
  }
}

/** The blind order, kept so that a letter means the same engine after a reload. */
function engineOrder(): Choice[] {
  try {
    const stored = JSON.parse(localStorage.getItem(PAGE.orderKey) ?? 'null');
    if (
      Array.isArray(stored) &&
      stored.length === IDS.length &&
      IDS.every((id) => stored.includes(id))
    ) {
      return stored;
    }
  } catch {
    // Corrupt: draw a new order.
  }
  const order = [...IDS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  save(PAGE.orderKey, order);
  return order;
}

const scores = loadScores();
const order = engineOrder();

let context: AudioContext | null = null;
let file: { buffer: AudioBuffer; blob: File } | null = null;
let engine: TempoEngine | null = null;
let selected = 0; // index into `order`
let tempo = 100;
let playing = false;
let revealed = false;
let dragging = false;
let frame = 0;
/** Each load and each run takes a number, so that an overtaken one stops. */
let loading = 0;
let runNumber = 0;
let inRun = false;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;

function showPosition() {
  const position = engine?.position() ?? 0;
  if (!dragging) seek.value = String(position);
  say('readout', `${clock(position)} / ${clock(file?.buffer.duration ?? 0)}`);
}

function follow() {
  cancelAnimationFrame(frame);
  showPosition();
  if (playing) frame = requestAnimationFrame(follow);
}

function setPlaying(next: boolean) {
  playing = next;
  follow();
  // Signalsmith goes on sounding for its latency after a command.
  if (!next) setTimeout(showPosition, 200);
}

function ratingKey() {
  return file ? `${order[selected]}|${file.blob.name}|${tempo}` : '';
}

function render() {
  const ready = engine !== null;
  for (const id of ['transport', 'rating', 'tempos']) el<HTMLFieldSetElement>(id).disabled = !ready;
  [...el('engines').querySelectorAll('button')].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === selected));
    button.textContent = `Engine ${LETTERS[i]}${revealed ? `: ${engineOf(order[i]).name}` : ''}`;
  });
  [...el('tempos').querySelectorAll('button')].forEach((button, i) =>
    button.setAttribute('aria-pressed', String(TEMPOS[i] === tempo)),
  );
  const rating = scores[ratingKey()];
  scoreSelect.value = rating?.score ? String(rating.score) : '';
  notes.value = rating?.notes ?? '';
  say(
    'rating-for',
    file ? `Score: engine ${LETTERS[selected]}, ${file.blob.name}, ${tempo}%` : 'Score',
  );
  const all = Object.values(scores).filter((s) => s.score && PAGE.wanted.includes(s.tempo));
  const here = all.filter((s) => s.clip === file?.blob.name).length;
  const perFile = IDS.length * PAGE.wanted.length;
  say(
    'count',
    `${all.length} ratings in all (${CLIPS * perFile} wanted), ${here} of ${perFile} for this file.`,
  );
  el<HTMLButtonElement>('run').textContent = inRun ? 'Cancel run' : 'Run 20 changes';
}

function cancelRun(reason: string) {
  if (!inRun) return;
  runNumber++;
  inRun = false;
  engine?.stop();
  engine?.setRate(tempo / 100);
  setPlaying(false);
  say('run-status', `Run cancelled: ${reason}.`);
  render();
}

function disposeEngine() {
  cancelRun('the engine changed');
  engine?.dispose();
  engine = null;
  setPlaying(false);
}

/** A new engine instance for the selected letter, keeping the place in the file. */
async function loadEngine() {
  const at = engine?.position() ?? 0;
  disposeEngine();
  render();
  if (!context || !file) return;
  const mine = ++loading;
  const next = engineOf(order[selected]).create(context, context.destination);
  say('status', `Loading engine ${LETTERS[selected]}...`);
  try {
    await next.load(file);
  } catch (error) {
    next.dispose();
    if (mine !== loading) return;
    const reason = error instanceof Error ? error.message : String(error);
    say('status', `Engine ${LETTERS[selected]} could not load this file: ${reason}`);
    return;
  }
  if (mine !== loading) return next.dispose();
  engine = next;
  engine.onEnded = () => {
    cancelRun('the track ended');
    setPlaying(false);
  };
  engine.setRate(tempo / 100);
  engine.seek(at);
  say('status', `${file.blob.name}: engine ${LETTERS[selected]} ready.`);
  render();
  follow();
}

async function chooseFile(chosen: File) {
  disposeEngine();
  file = null;
  const mine = ++loading;
  render();
  say('status', `Decoding ${chosen.name}...`);
  context ??= new AudioContext();
  let buffer: AudioBuffer;
  try {
    buffer = await context.decodeAudioData(await chosen.arrayBuffer());
  } catch {
    if (mine === loading) say('status', `${chosen.name} could not be decoded.`);
    return;
  }
  if (mine !== loading) return;
  file = { buffer, blob: chosen };
  seek.max = String(buffer.duration);
  await loadEngine();
}

const sleep = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

async function runChanges() {
  if (inRun) return cancelRun('you asked');
  if (!engine || !file) return;
  const mine = ++runNumber;
  const running = engine;
  // On a short file the seek targets are pulled in proportionally.
  const scale = Math.min(1, file.buffer.duration / 30);
  inRun = true;
  render();
  running.stop();
  running.setRate(1);
  await context!.resume();
  await running.play();
  // Cancelled while starting: what cancelled it has stopped the engine, and play() ran after.
  if (mine !== runNumber) return running.stop();
  setPlaying(true);
  for (const [i, step] of STEPS.entries()) {
    await sleep(STEP_SECONDS);
    if (mine !== runNumber) return;
    if (step.pause) running.pause();
    if (step.rate !== undefined) running.setRate(step.rate);
    if (step.seek !== undefined) running.seek(step.seek * scale);
    if (step.play) await running.play();
    if (mine !== runNumber) return running.stop();
    if (step.pause) setPlaying(false);
    if (step.play) setPlaying(true);
    showPosition();
    say('run-status', `Step ${i + 1} of ${STEPS.length}.`);
  }
  await sleep(STEP_SECONDS);
  if (mine !== runNumber) return;
  inRun = false;
  running.stop();
  running.setRate(tempo / 100);
  setPlaying(false);
  say('run-status', 'Run finished. Note any click or gap you heard.');
  render();
}

function record() {
  if (!file) return;
  const score = scoreSelect.value ? Number(scoreSelect.value) : null;
  if (score === null && !notes.value) delete scores[ratingKey()];
  else {
    scores[ratingKey()] = {
      engine: order[selected],
      clip: file.blob.name,
      tempo,
      score,
      notes: notes.value,
    };
  }
  save(PAGE.scoresKey, { version: 1, scores });
  render();
}

function markdown(): string {
  const cell = (value: unknown) => String(value).replaceAll('|', '\\|');
  const rows = Object.values(scores)
    .sort(
      (a, b) =>
        a.engine.localeCompare(b.engine) || a.clip.localeCompare(b.clip) || a.tempo - b.tempo,
    )
    .map((s) =>
      [engineOf(s.engine).name, s.clip, `${s.tempo}%`, s.score ?? '', s.notes]
        .map(cell)
        .join(' | '),
    );
  const blind = order.map((id, i) => `${LETTERS[i]} = ${engineOf(id).name}`).join(', ');
  return [
    `Blind order: ${blind}. Browser: ${navigator.userAgent}`,
    '',
    '| Engine | Clip | Tempo | Score | Artifacts |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row} |`),
  ].join('\n');
}

async function copyResults() {
  results.value = markdown();
  results.hidden = false;
  try {
    await navigator.clipboard.writeText(results.value);
    say('message', 'Results copied.');
  } catch {
    results.select();
    say('message', 'Could not reach the clipboard: copy the selected text below.');
  }
}

function button(parent: string, onClick: () => void) {
  const made = document.createElement('button');
  made.type = 'button';
  made.addEventListener('click', onClick);
  el(parent).append(made, ' ');
  return made;
}

order.forEach((_, i) =>
  button('engines', () => {
    if (i === selected) return;
    selected = i;
    void loadEngine();
  }),
);
for (const value of TEMPOS) {
  button('tempos', () => {
    cancelRun('the tempo changed');
    tempo = value;
    engine?.setRate(tempo / 100);
    render();
  }).textContent = `${value}%`;
}

fileInput.addEventListener('change', () => {
  const chosen = fileInput.files?.[0];
  if (chosen) void chooseFile(chosen);
});
el('play').addEventListener('click', async () => {
  cancelRun('Play was pressed');
  if (!engine) return;
  await context!.resume();
  await engine.play();
  setPlaying(true);
});
el('pause').addEventListener('click', () => {
  cancelRun('Pause was pressed');
  engine?.pause();
  setPlaying(false);
});
el('stop').addEventListener('click', () => {
  cancelRun('Stop was pressed');
  engine?.stop();
  setPlaying(false);
});
seek.addEventListener('input', () => {
  dragging = true;
});
seek.addEventListener('change', () => {
  dragging = false;
  const to = Number(seek.value);
  cancelRun('the position changed');
  engine?.seek(to);
  follow();
});
el('run').addEventListener('click', () => void runChanges());
scoreSelect.addEventListener('change', record);
notes.addEventListener('input', record);
el('reveal').addEventListener('click', () => {
  revealed = true;
  render();
});
el('copy').addEventListener('click', () => void copyResults());

if (COMPARE) document.querySelector('h1')!.textContent = 'Tempo spike: comparing two settings';

render();

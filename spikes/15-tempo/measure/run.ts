// One command for every comparison: serves the spike with Vite, drives it with Playwright's
// Chromium, prints markdown tables and writes the numbers to test-results/spike-15/.
//   npm --prefix spikes/15-tempo run measure [-- --only=cpu|pitch|echo|clicks|live|position]

import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from '@playwright/test';
import { build, createServer, preview } from 'vite';
import { latencyExcess, median } from '../lib/analysis.ts';
import type {} from './page.ts';

const spikeDir = resolve(import.meta.dirname, '..');
const outDir = resolve(spikeDir, '../../test-results/spike-15');
const RATES = [0.5, 0.75, 1, 1.2];
const TONES = [82.4, 440, 1318.5];

const { values } = parseArgs({ options: { only: { type: 'string' } } });
const sections = ['cpu', 'pitch', 'echo', 'clicks', 'live', 'position'] as const;
if (values.only && !sections.includes(values.only as (typeof sections)[number])) {
  throw new Error(`--only takes ${sections.join(', ')}`);
}
const wanted = (section: (typeof sections)[number]) => !values.only || values.only === section;

const fixed = (n: number, digits = 1) => (Number.isFinite(n) ? n.toFixed(digits) : 'n/a');
const percent = (rate: number) => `${Math.round(rate * 100)}%`;

function table(title: string, head: string[], rows: string[][]) {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  console.log(`\n### ${title}\n`);
  console.log([head, head.map(() => '---'), ...rows].map(line).join('\n'));
}

function save(name: string, data: unknown) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, `${name}.json`), JSON.stringify(data, null, 2));
}

async function openPage(browser: Browser, url: string): Promise<Page> {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error('page error:', error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error('page console:', message.text());
  });
  await page.goto(`${url}measure.html`);
  await page.waitForFunction(() => 'spike' in window);
  return page;
}

const autoplay = ['--autoplay-policy=no-user-gesture-required'];

async function measureCpu(page: Page) {
  const ids = ['plain', 'signalsmith', 'signalsmith-cheaper', 'soundtouch'] as const;
  const results: Record<string, number> = {};
  const rows: string[][] = [];
  for (const id of ids) {
    const cells: string[] = [id];
    for (const rate of RATES) {
      const runs: number[] = [];
      // The first run warms up and is dropped.
      for (let i = 0; i < 4; i++) {
        const run = await page.evaluate(([i_, r]) => window.spike.cpu(i_, r, 60), [
          id,
          rate,
        ] as const);
        if (!(run.level > 0.02)) throw new Error(`${id} at ${rate} rendered silence`);
        if (i > 0) runs.push(run.percent);
      }
      results[`${id}@${rate}`] = runs.sort((a, b) => a - b)[1];
      cells.push(`${fixed(results[`${id}@${rate}`], 2)}%`);
    }
    rows.push(cells);
  }
  table(
    'CPU: offline render of 60 s of output, wall time / duration (median of 3)',
    ['Engine', ...RATES.map(percent)],
    rows,
  );

  const load: Record<string, number> = {};
  for (const id of ['signalsmith', 'soundtouch', 'element'] as const) {
    const runs: number[] = [];
    for (let i = 0; i < 3; i++) runs.push(await page.evaluate((e) => window.spike.loadOf(e), id));
    load[id] = runs.sort((a, b) => a - b)[1] * 1000;
  }
  table(
    'Load: decoded 5-minute stereo buffer to ready (median of 3)',
    ['Engine', 'ms'],
    Object.entries(load).map(([id, ms]) => [id, fixed(ms)]),
  );
  return { cpuPercent: results, loadMs: load };
}

async function measurePitch(page: Page) {
  const pitch = [];
  const rows: string[][] = [];
  for (const id of [
    'plain',
    'signalsmith',
    'signalsmith-cheaper',
    'soundtouch',
    'element',
  ] as const) {
    for (const hz of TONES) {
      const cells = [id, `${hz} Hz`];
      for (const rate of RATES) {
        const r = await page.evaluate(([i, f, x]) => window.spike.pitchOf(i, f, x), [
          id,
          hz,
          rate,
        ] as const);
        pitch.push({ id, hz, rate, ...r });
        cells.push(`${fixed(r.meanCents)} / ${fixed(r.worstCents)} ${r.pass ? 'pass' : 'FAIL'}`);
      }
      rows.push(cells);
    }
  }
  table(
    'Pitch: cents from the input tone, mean / worst 200 ms window (limit 10). "plain" is the control: it must fail away from 100%',
    ['Engine', 'Tone', ...RATES.map(percent)],
    rows,
  );

  const duration = [];
  const durationRows: string[][] = [];
  const cell = (r: { percent: number; found: number; expected: number }) =>
    `${fixed(r.percent, 2)}% (${r.found}/${r.expected}) ${Math.abs(r.percent) <= 1 ? 'pass' : 'FAIL'}`;
  for (const id of ['plain', 'signalsmith', 'soundtouch', 'element'] as const) {
    const cells: string[] = [id];
    for (const rate of RATES) {
      const r = await page.evaluate(([i, x]) => window.spike.durationOf(i, x), [id, rate] as const);
      duration.push({ id, rate, ...r });
      cells.push(cell(r));
    }
    durationRows.push(cells);
  }
  const wrong = await page.evaluate(() => window.spike.durationOf('plain', 1, 0.75));
  durationRows.push(['control: plain at 100%, judged as 75%', '', cell(wrong), '', '']);
  table(
    'Duration: first to last burst of 30 s of markers, by the main piece of each, against input spacing / tempo (limit 1%), bursts found',
    ['Engine', ...RATES.map(percent)],
    durationRows,
  );

  const delay = [];
  const delayRows: string[][] = [];
  for (const id of ['plain', 'signalsmith', 'soundtouch'] as const) {
    const cells: string[] = [id];
    for (const rate of RATES) {
      const r = await page.evaluate(([i, x]) => window.spike.delayOf(i, x), [id, rate] as const);
      delay.push({ id, rate, ...r });
      const ms = (s: number) => fixed(s * 1000, 0);
      cells.push(`${ms(r.median)} (${ms(r.min)} to ${ms(r.max)}), onset ${ms(r.onset)}`);
    }
    delayRows.push(cells);
  }
  table(
    'Fixed delay, offline: ms the main bursts lag their ideal time, median (range), first onset. Signalsmith is measured from its scheduled start',
    ['Engine', ...RATES.map(percent)],
    delayRows,
  );
  return { pitch, duration, delay };
}

async function measureCopies(page: Page) {
  const results = [];
  const rows: string[][] = [];
  for (const id of ['plain', 'signalsmith', 'signalsmith-cheaper', 'soundtouch'] as const) {
    const cells: string[] = [id];
    for (const rate of RATES) {
      const r = await page.evaluate(([i, x]) => window.spike.copiesOf(i, x), [id, rate] as const);
      results.push({ id, rate, ...r });
      cells.push(
        r.copies
          ? `${r.copies} in ${r.bursts}, up to ${fixed(r.offset * 1000, 0)} ms away, energy median ${fixed(r.medianEnergy * 100)}% max ${fixed(r.maxEnergy * 100)}%`
          : 'none',
      );
    }
    rows.push(cells);
  }
  table(
    'Echoes: fainter copies of the tone bursts in the output (energy against the main burst)',
    ['Engine', ...RATES.map(percent)],
    rows,
  );
  return results;
}

/** Added high-frequency energy and clicks, and output beyond full scale. All offline. */
async function measureClicks(page: Page) {
  const ids = ['plain', 'signalsmith', 'signalsmith-cheaper', 'soundtouch'] as const;
  const clickResults: object[] = [];
  const clickRows: string[][] = [];
  const clickCell = async (id: (typeof ids)[number], rate: number, injected = 0) => {
    const r = await page.evaluate(([i, x, j]) => window.spike.clicksOf(i, x, j), [
      id,
      rate,
      injected,
    ] as const);
    if (!(r.level > 0.02)) throw new Error(`${id} at ${rate} rendered silence`);
    clickResults.push({ id, rate, injected, ...r });
    return `${fixed(r.db)} dB, ${r.count ? `${fixed(r.perSecond, 2)}/s (${r.count})` : 'none'}`;
  };
  for (const id of ids) {
    const cells: string[] = [id];
    for (const rate of RATES) cells.push(await clickCell(id, rate));
    clickRows.push(cells);
  }
  const jump = await clickCell('plain', 1, 0.01);
  clickRows.push(['control: plain at 100%, one sample moved by 0.01', '', '', jump, '']);
  table(
    'Clicks: bass and chords with nothing above 1.5 kHz; energy above 6 kHz against the total, and peaks over 0.003 up there per second (count)',
    ['Engine', ...RATES.map(percent)],
    clickRows,
  );

  const overResults: object[] = [];
  const overRows: string[][] = [];
  const overCell = async (id: (typeof ids)[number], rate: number, peak = 1) => {
    const r = await page.evaluate(([i, x, p]) => window.spike.oversOf(i, x, p), [
      id,
      rate,
      peak,
    ] as const);
    if (!(r.level > 0.02)) throw new Error(`${id} at ${rate} rendered silence`);
    overResults.push({ id, rate, inputPeak: peak, ...r });
    return `${fixed(r.peak, 3)} (${r.over})`;
  };
  for (const id of ids) {
    const cells: string[] = [id];
    for (const rate of RATES) cells.push(await overCell(id, rate));
    overRows.push(cells);
  }
  const loud = await overCell('plain', 1, 1.1);
  overRows.push(['control: plain at 100%, input peak 1.1', '', '', loud, '']);
  table(
    'Full-scale drums and chords (input peak 1.0): output peak (samples over 1.0, which a device would clip)',
    ['Engine', ...RATES.map(percent)],
    overRows,
  );
  return { clicks: clickResults, overs: overResults };
}

const LIVE = ['signalsmith', 'soundtouch', 'element'] as const;

/** The 20-change script for each engine, with a control that must fail. */
async function measurePosition(page: Page) {
  const position = [];
  const positionRows: string[][] = [];
  for (const [label, id, bias] of [
    ['control: plain', 'plain', 0],
    ['control: plain, report biased +60 ms', 'plain', 0.06],
    ['signalsmith', 'signalsmith', 0],
    ['soundtouch', 'soundtouch', 0],
    ['element', 'element', 0],
  ] as const) {
    const r = await page.evaluate(([i, b]) => window.spike.positionError(i, b), [
      id,
      bias,
    ] as const);
    position.push({ label, id, bias, ...r });
    positionRows.push([
      label,
      fixed(r.largest, 0),
      fixed(r.median, 0),
      `${r.over50}/${r.markers}`,
      r.largest <= 50 ? 'pass' : 'FAIL',
      fixed(r.mainLargest, 0),
      `${r.mainOver50}/${r.mainMarkers}`,
    ]);
  }
  table(
    'Position error over 20 tempo changes with pause and seek, ms (limit 50, excluding 200 ms after each command)',
    [
      'Engine',
      'Largest',
      'Median',
      'Markers over 50 ms',
      'Verdict',
      'Largest, main bursts',
      'Over 50 ms, main bursts',
    ],
    positionRows,
  );
  return position;
}

async function measureLive(browser: Browser, page: Page) {
  const all = ['plain', ...LIVE] as const;

  const play = [];
  const playRows: string[][] = [];
  let plain = { median: NaN, leadMs: NaN };
  for (const id of all) {
    const r = await page.evaluate((i) => window.spike.playLatency(i), id);
    if (id === 'plain') plain = r;
    play.push({ id, ...r, excess: latencyExcess(r.median, plain) });
    playRows.push([
      id,
      fixed(r.median),
      `${fixed(Math.min(...r.runs))} to ${fixed(Math.max(...r.runs))}`,
      fixed(latencyExcess(r.median, plain)),
    ]);
  }
  table(
    'Play latency: play() to first captured sound, ms (median of 5). Excess = over an immediate start: "plain" less the 20 ms it schedules ahead',
    ['Engine', 'Median', 'Range', 'Excess'],
    playRows,
  );

  const change = [];
  const changeRows: string[][] = [];
  for (const id of all) {
    const cells: string[] = [id];
    for (const [a, b] of [
      [1, 0.5],
      [0.5, 1.2],
    ]) {
      const r = await page.evaluate(([i, x, y]) => window.spike.tempoLatency(i, x, y), [
        id,
        a,
        b,
      ] as const);
      change.push({ id, from: a, to: b, ...r });
      const slopes = [0, 1].map((k) => fixed(median(r.slopes.map((s) => s[k])), 2));
      cells.push(
        `${fixed(r.median, 0)} (${fixed(Math.min(...r.runs), 0)} to ${fixed(Math.max(...r.runs), 0)}), fitted ${slopes[0]}x then ${slopes[1]}x`,
      );
    }
    changeRows.push(cells);
  }
  table(
    'Tempo-change latency: setRate to the bend in the output timing, ms (median of 5, range)',
    ['Engine', '100% to 50%', '50% to 120%'],
    changeRows,
  );

  const position = await measurePosition(page);

  const cdp = await browser.newBrowserCDPSession();
  const cpuTimes = async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const totals: Record<string, number> = {};
    for (const p of processInfo) totals[p.type] = (totals[p.type] ?? 0) + p.cpuTime;
    return totals;
  };
  const dropouts = [];
  const dropoutRows: string[][] = [];
  let baseline = NaN;
  for (const [label, id, rate, seconds, injected] of [
    ['control: plain, 20 ms gap injected', 'plain', 1, 6, 0.02],
    ['plain 100%', 'plain', 1, 60, 0],
    ['signalsmith 50%', 'signalsmith', 0.5, 60, 0],
    ['soundtouch 50%', 'soundtouch', 0.5, 60, 0],
    ['element 50%', 'element', 0.5, 60, 0],
  ] as const) {
    await page.evaluate(([i, x, s, g]) => window.spike.startDropouts(i, x, s, g), [
      id,
      rate,
      seconds,
      injected,
    ] as const);
    // From here the run is only playing: loading is not in the CPU figure.
    const before = await cpuTimes();
    const started = Date.now();
    const r = await page.evaluate(() => window.spike.finishDropouts());
    const after = await cpuTimes();
    const elapsed = (Date.now() - started) / 1000;
    const used = Object.fromEntries(
      Object.keys(after).map((type) => [type, after[type] - (before[type] ?? 0)]),
    );
    // Renderer and audio service (a utility process), as a share of one core.
    const load = (((used.renderer ?? 0) + (used.utility ?? 0)) / elapsed) * 100;
    if (label === 'plain 100%') baseline = load;
    dropouts.push({ label, ...r, cpuSeconds: used, load });
    const number = (n: number | null, digits = 0) => (n === null ? 'n/a' : fixed(n, digits));
    dropoutRows.push([
      label,
      fixed(r.capturedSeconds, 0),
      number(r.underrunEvents),
      number(r.underrunMs, 1),
      `${r.gaps} (${fixed(r.longestGapMs)} ms)`,
      number(r.soundTouchUnderruns),
      injected ? '' : `${fixed(load)}% (${fixed(load - baseline)})`,
    ]);
  }
  table(
    'Dropouts while playing a tone, headed browser, real output device; CPU of renderer and audio service as % of one core (minus plain)',
    [
      'Run',
      'Seconds',
      'Device underrun events',
      'Underrun ms',
      'Gaps over 5 ms (longest)',
      'SoundTouch short blocks',
      'Live CPU (minus plain)',
    ],
    dropoutRows,
  );
  return { play, change, position, dropouts };
}

/** The pitch check again, against a minified `vite build` of the spike's pages. */
async function measureBuilt(browser: Browser) {
  const configFile = resolve(spikeDir, 'vite.config.ts');
  await build({ configFile, logLevel: 'warn' });
  const served = await preview({
    configFile,
    preview: { port: 5176, strictPort: false },
    logLevel: 'warn',
  });
  try {
    const page = await openPage(browser, served.resolvedUrls!.local[0]);
    const results = [];
    const rows: string[][] = [];
    for (const id of LIVE) {
      const cells: string[] = [id];
      for (const rate of RATES) {
        const r = await page.evaluate(([i, x]) => window.spike.pitchOf(i, 440, x), [
          id,
          rate,
        ] as const);
        results.push({ id, rate, ...r });
        cells.push(`${fixed(r.meanCents)} / ${fixed(r.worstCents)} ${r.pass ? 'pass' : 'FAIL'}`);
      }
      rows.push(cells);
    }
    table(
      'Built app: 440 Hz pitch check against the minified vite build, cents mean / worst',
      ['Engine', ...RATES.map(percent)],
      rows,
    );
    await page.close();
    return results;
  } finally {
    await served.close();
  }
}

const server = await createServer({
  configFile: resolve(spikeDir, 'vite.config.ts'),
  // Any free port from 5175 up: the prototype's server may be running.
  server: { strictPort: false },
  logLevel: 'warn',
});
let browser: Browser | undefined;
try {
  await server.listen();
  const url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ args: autoplay });
  const machine = {
    cpu: os.cpus()[0].model.trim(),
    threads: os.cpus().length,
    ramGiB: Math.round(os.totalmem() / 2 ** 30),
    os: `${os.version()} ${os.release()}`,
    browser: `Chromium ${browser.version()} (Playwright)`,
    date: new Date().toISOString().slice(0, 10),
  };
  table(
    'Machine',
    ['CPU', 'Threads', 'RAM GiB', 'OS', 'Browser', 'Date'],
    [Object.values(machine).map(String)],
  );
  save('machine', machine);
  const page = await openPage(browser, url);
  if (wanted('cpu')) save('cpu', await measureCpu(page));
  if (wanted('pitch')) save('pitch', await measurePitch(page));
  if (wanted('echo')) save('echo', await measureCopies(page));
  if (wanted('clicks')) save('clicks', await measureClicks(page));
  if (values.only === 'position') {
    const headed = await chromium.launch({ headless: false, args: autoplay });
    try {
      save('position', await measurePosition(await openPage(headed, url)));
    } finally {
      await headed.close();
    }
  }
  if (wanted('live')) {
    // Headed, so that audio goes to the real output device.
    const headed = await chromium.launch({ headless: false, args: autoplay });
    try {
      console.log(`\nLive runs: headed Chromium ${headed.version()}`);
      save('live', await measureLive(headed, await openPage(headed, url)));
      save('built', await measureBuilt(headed));
    } finally {
      await headed.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

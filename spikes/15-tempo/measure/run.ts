// One command for every comparison: serves the spike with Vite, drives it with Playwright's
// Chromium, prints markdown tables and writes the numbers to test-results/spike-15/.
//   npm --prefix spikes/15-tempo run measure [-- --only=cpu|pitch|live]

import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer } from 'vite';
import type {} from './page.ts';

const spikeDir = resolve(import.meta.dirname, '..');
const outDir = resolve(spikeDir, '../../test-results/spike-15');
const RATES = [0.5, 0.75, 1, 1.2];
const TONES = [82.4, 440, 1318.5];

const { values } = parseArgs({ options: { only: { type: 'string' } } });
const sections = ['cpu', 'pitch', 'live'] as const;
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
    'Duration: first to last marker of 30 s against input spacing / tempo (limit 1%), markers found',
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
    'Fixed delay, offline: ms the markers lag their ideal time, median (range), first onset. Signalsmith is measured from its scheduled start',
    ['Engine', ...RATES.map(percent)],
    delayRows,
  );
  return { pitch, duration, delay };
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
} finally {
  await browser?.close();
  await server.close();
}

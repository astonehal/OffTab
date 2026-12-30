import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { expect, test as base, type Page, type TestInfo } from '@playwright/test';
import { libraryUrl, practiceUrl } from '../src/lib/trackPath';
import {
  longWav,
  rampWav,
  silentAac,
  silentM4a,
  silentOggOpus,
  toneFlac,
  toneWav,
} from './audioFixtures';
import {
  audible,
  audioLog,
  counts,
  decodingHeld,
  holdDecoding,
  lastStart,
  releaseDecoding,
  reportedError,
  tapReady,
  watchAudio,
} from './audioProbe';
import { sidecar, startServer, trackFolder } from './trackFixtures';

// Every test fails on console errors and uncaught page errors. A test that breaks the server on
// purpose pushes the messages it expects.
const test = base.extend<{ expectedErrors: RegExp[] }>({
  expectedErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      const expected: RegExp[] = [];
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      context.on('weberror', (webError) => errors.push(webError.error().message));
      await use(expected);
      expect(errors.filter((error) => !expected.some((pattern) => pattern.test(error)))).toEqual(
        [],
      );
    },
    { auto: true },
  ],
});

const button = (page: Page, name: 'Play' | 'Pause' | 'Stop') =>
  page.getByRole('button', { name, exact: true });
const slider = (page: Page) => page.getByRole('slider', { name: 'Seek', exact: true });
const time = (page: Page) => page.locator('.player-time');
const value = async (page: Page) => Number(await slider(page).inputValue());
const heading = (page: Page) => page.getByRole('heading', { level: 3 });
const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });
const trackLink = (page: Page, fileName: string) =>
  page
    .getByRole('list', { name: 'Tracks' })
    .getByRole('listitem')
    .filter({ hasText: fileName })
    .getByRole('link');
const loading = (page: Page) => page.getByText('Loading the audio...');

type Folder = ReturnType<typeof trackFolder>;

/** A track with its sidecar. */
function add(folder: Folder, fileName: string, content: Buffer) {
  folder.write(fileName, content);
  folder.write(fileName.replace(/\.[^.]+$/, '.json'), sidecar('C', 'major', 90));
}

/** A 60 s ramp, whose output level says which second is sounding. */
function rampTrack(testInfo: TestInfo, fileName = 'ramp.wav', seconds = 60) {
  const folder = trackFolder(testInfo);
  add(folder, fileName, rampWav(seconds));
  return folder;
}

async function ready(page: Page) {
  await expect(button(page, 'Play')).toBeEnabled();
  await tapReady(page);
}

/** From the Library, as a user would, so that the Library link comes back to the folder. */
async function openFromLibrary(page: Page, folder: Folder, fileName: string) {
  await page.goto(libraryUrl(folder.name));
  await trackLink(page, fileName).click();
  await ready(page);
}

async function open(page: Page, folder: Folder, fileName = 'ramp.wav') {
  await page.goto(practiceUrl(`${folder.name}/${fileName}`));
  await ready(page);
}

/** Clicks the seek slider at a fraction of its width. */
async function clickSeek(page: Page, fraction: number) {
  const box = (await slider(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * fraction, box.y + box.height / 2);
}

/** The position is at rest: the slider holds still and nothing is playing. */
async function expectSilentAt(page: Page, expected: number, tolerance = 0) {
  expect((await counts(page)).active).toBe(0);
  const before = await value(page);
  expect(Math.abs(before - expected)).toBeLessThanOrEqual(tolerance);
  const blocks = (await audioLog(page)).blocks.length;
  await page.waitForTimeout(300);
  expect(await value(page)).toBe(before);
  const later = (await audioLog(page)).blocks.slice(blocks + 40);
  expect(later.filter(([, level]) => level !== 0)).toEqual([]);
  return before;
}

/** The output is the ramp running on at one second a second: no gap, restart or jump. */
function expectUnbroken(blocks: [number, number][], from: number, to: number) {
  const span = blocks.filter(([at]) => at >= from && at <= to);
  expect(span.length).toBeGreaterThan(100);
  const faults: string[] = [];
  for (let i = 1; i < span.length; i += 1) {
    const [at, level] = span[i];
    const [previousAt, previous] = span[i - 1];
    const moved = ((level - previous) / 0.9) * 60;
    if (level <= 0.02 || Math.abs(moved - (at - previousAt)) > 0.01) {
      faults.push(`${previousAt}->${at}: ${previous}->${level}`);
    }
  }
  expect(faults).toEqual([]);
}

// AC1 ---------------------------------------------------------------------------------------------

test('issue 14 AC1: FLAC, Ogg Opus, AAC and M4A files each open silent at 0:00 with a duration', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  add(folder, 'a.flac', toneFlac(4));
  add(folder, 'b.ogg', silentOggOpus(5));
  add(folder, 'c.opus', silentOggOpus(7));
  add(folder, 'd.m4a', silentM4a(9));
  add(folder, 'e.aac', silentAac(11));
  await watchAudio(page);

  for (const [file, shown, type] of [
    ['a.flac', '0:00 / 0:04', 'audio/flac'],
    ['b.ogg', '0:00 / 0:05', 'audio/ogg'],
    ['c.opus', '0:00 / 0:07', 'audio/ogg'],
    ['d.m4a', '0:00 / 0:09', 'audio/mp4'],
    ['e.aac', '0:00 / 0:11', 'audio/aac'],
  ]) {
    const reply = page.waitForResponse((response) => response.url().includes('/api/audio'));
    await open(page, folder, file);
    expect((await reply).headers()['content-type']).toBe(type);
    await expect(time(page)).toHaveText(shown);
    await expect(slider(page)).toHaveValue('0');
    await expect(button(page, 'Stop')).toBeEnabled();
    expect(await counts(page)).toMatchObject({ contexts: 1, starts: 0 });
    await button(page, 'Play').click();
    await expect(button(page, 'Pause')).toBeVisible();
    await expect.poll(() => value(page)).toBeGreaterThan(0.3);
  }
});

// AC2 ---------------------------------------------------------------------------------------------

test('issue 14 AC2: play, pause, stop and seek act on the audio, stopped, paused and playing', async ({
  page,
}, testInfo) => {
  await watchAudio(page);
  await open(page, rampTrack(testInfo));

  // Stopped: a seek moves the position and stays silent; Play starts from there.
  await clickSeek(page, 0.25);
  const sought = await value(page);
  expect(sought).toBeGreaterThan(12);
  expect(sought).toBeLessThan(18);
  await expectSilentAt(page, sought);
  expect((await counts(page)).starts).toBe(0);
  await button(page, 'Play').click();
  await page.waitForTimeout(600);
  expect(lastStart(await audioLog(page)).offset).toBe(sought);
  expect(Math.abs(audible(await audioLog(page), 60)[0][1] - sought)).toBeLessThan(0.05);

  // Pause holds the position of the last sound.
  await button(page, 'Pause').click();
  const paused = await value(page);
  expect(paused).toBeGreaterThan(sought + 0.4);
  await expectSilentAt(page, paused);
  const heard = audible(await audioLog(page), 60).at(-1)!;
  expect(Math.abs(heard[1] - paused)).toBeLessThan(0.05);

  // Play from a pause continues there.
  const before = audible(await audioLog(page), 60).length;
  await button(page, 'Play').click();
  await page.waitForTimeout(500);
  expect(Math.abs(audible(await audioLog(page), 60)[before][1] - paused)).toBeLessThan(0.05);

  // Playing: a seek continues from the new position, forwards and back.
  for (const fraction of [0.75, 0.1]) {
    await clickSeek(page, fraction);
    await page.waitForTimeout(500);
    const log = await audioLog(page);
    const to = lastStart(log).offset;
    expect(Math.abs(to - fraction * 60)).toBeLessThan(3);
    const [at, second] = audible(log, 60).at(-1)!;
    expect(Math.abs(second - (to + at - lastStart(log).when))).toBeLessThan(0.05);
    expect((await counts(page)).active).toBe(1);
    await expect(button(page, 'Pause')).toBeVisible();
  }

  // Paused: a seek moves and stays silent.
  await button(page, 'Pause').click();
  const starts = (await counts(page)).starts;
  await clickSeek(page, 0.5);
  const moved = await value(page);
  expect(Math.abs(moved - 30)).toBeLessThan(3);
  await expectSilentAt(page, moved);
  expect((await counts(page)).starts).toBe(starts);
  await expect(button(page, 'Play')).toBeVisible();

  // Stop from paused, from playing, and after a seek while stopped: silent at 0:00.
  await button(page, 'Stop').click();
  await expectSilentAt(page, 0);
  await button(page, 'Play').click();
  await page.waitForTimeout(400);
  expect(lastStart(await audioLog(page)).offset).toBe(0);
  await button(page, 'Stop').click();
  await expectSilentAt(page, 0);
  await expect(time(page)).toHaveText('0:00 / 1:00');
  await expect(button(page, 'Play')).toBeVisible();
  await clickSeek(page, 0.5);
  await button(page, 'Stop').click();
  await expectSilentAt(page, 0);
  expect((await counts(page)).maxActive).toBe(1);
});

test('issue 14 AC2: the reported position stays within 50 ms of the audio over 24 mixed actions', async ({
  page,
}, testInfo) => {
  await watchAudio(page);
  await open(page, rampTrack(testInfo));
  const play = () => button(page, 'Play').click();
  const pause = () => button(page, 'Pause').click();
  const key = (name: string) => () => slider(page).press(name);
  const click = (fraction: number) => () => clickSeek(page, fraction);
  const actions = [
    ...[play, key('ArrowRight'), pause, click(0.4), play, click(0.7), key('ArrowLeft'), pause],
    ...[key('ArrowRight'), play, pause, play, click(0.2), pause, click(0.6), key('ArrowDown')],
    ...[play, key('ArrowUp'), key('ArrowUp'), pause, play, key('Home'), click(0.5), pause],
  ];
  expect(actions.length).toBeGreaterThanOrEqual(20);

  for (const [index, act] of actions.entries()) {
    await act();
    await page.waitForTimeout(150 + ((index * 37) % 200));
    // At rest after a pause, the slider and the readout are where the sound stopped.
    if (act === pause) {
      const log = await audioLog(page);
      const stop = log.events.at(-1)!;
      const start = lastStart(log);
      expect(stop.type).toBe('stop');
      const scheduled = start.offset + Math.max(0, stop.at - start.when);
      expect(Math.abs((await value(page)) - scheduled)).toBeLessThan(0.05);
    }
  }

  const error = reportedError(await audioLog(page), 60);
  testInfo.annotations.push({ type: 'position error', description: JSON.stringify(error) });
  console.log(`position error ${JSON.stringify(error)} (${testInfo.project.name})`);
  expect(error.comparedScheduled).toBeGreaterThan(20);
  expect(error.comparedOutput).toBeGreaterThan(20);
  expect(error.scheduled).toBeLessThan(0.05);
  expect(error.output).toBeLessThan(0.05);
  expect((await counts(page)).maxActive).toBe(1);
});

// AC3 ---------------------------------------------------------------------------------------------

test('issue 14 AC3: time and slider update at least 4 times a second while playing', async ({
  page,
}, testInfo) => {
  await watchAudio(page);
  await open(page, rampTrack(testInfo));
  await time(page).evaluate((element) => {
    const texts: [string, number][] = [];
    Object.assign(window, { texts });
    new MutationObserver(() => texts.push([element.textContent!, performance.now()])).observe(
      element,
      { characterData: true, childList: true, subtree: true },
    );
  });
  await button(page, 'Play').click();
  await page.waitForTimeout(3300);

  const { writes } = await audioLog(page);
  const gaps = writes.slice(1).map((write, i) => write.wall - writes[i].wall);
  expect(writes.length).toBeGreaterThanOrEqual(13);
  // The median, as a loaded machine can hold back a single timer.
  expect(gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]).toBeLessThanOrEqual(250);
  // The text turns over at each second, within a quarter of a second of it.
  const texts = await page.evaluate(
    () => (window as unknown as { texts: [string, number][] }).texts,
  );
  expect(texts.map(([text]) => text).slice(0, 3)).toEqual([
    '0:01 / 1:00',
    '0:02 / 1:00',
    '0:03 / 1:00',
  ]);
  for (const step of [texts[1][1] - texts[0][1], texts[2][1] - texts[1][1]]) {
    expect(Math.abs(step - 1000)).toBeLessThan(250);
  }
});

test('issue 14 AC3: times are m:ss, and h:mm:ss from one hour', async ({ page }, testInfo) => {
  const folder = trackFolder(testInfo);
  add(folder, 'long.wav', longWav(3605));
  // A 3 kHz context, only so that an hour of audio decodes into a few tens of megabytes.
  await watchAudio(page, 3000);
  await open(page, folder, 'long.wav');
  await expect(time(page)).toHaveText('0:00 / 1:00:05');

  await slider(page).press('End');
  await expect(time(page)).toHaveText('1:00:05 / 1:00:05');
  await slider(page).press('ArrowLeft');
  await expect(time(page)).toHaveText('1:00:00 / 1:00:05');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '1:00:00 of 1:00:05');
  await slider(page).press('ArrowLeft');
  await expect(time(page)).toHaveText('59:55 / 1:00:05');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '59:55 of 1:00:05');
});

// AC4 ---------------------------------------------------------------------------------------------

test('issue 14 AC4: playing runs on unbroken through Library, Review, Back and Forward', async ({
  page,
}, testInfo) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/audio')) requests.push(request.url());
  });
  await watchAudio(page);
  await openFromLibrary(page, rampTrack(testInfo), 'ramp.wav');
  await button(page, 'Play').click();
  await page.waitForTimeout(500);
  const from = (await audioLog(page)).now;

  const back = async () => {
    await expect(button(page, 'Pause')).toBeVisible();
    const log = await audioLog(page);
    const [at, second] = audible(log, 60).at(-1)!;
    // The position shown is where the sound is now, not where it was on leaving.
    expect(Math.abs((await value(page)) - (second + log.now - at))).toBeLessThan(0.3);
  };
  const steps = [
    () => nav(page, 'Library').click(),
    () => nav(page, 'Review').click(),
    () => nav(page, 'Practice').click(),
    () => nav(page, 'Library').click(),
    () => page.goBack(),
    () => nav(page, 'Review').click(),
    () => page.goBack(),
    () => page.goForward(),
    () => page.goBack(),
  ];
  for (const step of steps) {
    await step();
    await page.waitForTimeout(700);
    expect(await counts(page)).toMatchObject({ starts: 1, stops: 0, active: 1, contexts: 1 });
    if (page.url().includes('/practice')) await back();
  }

  const log = await audioLog(page);
  expectUnbroken(log.blocks, from, log.now - 0.1);
  expect(requests).toHaveLength(1);
});

test('issue 14 AC4: a paused track keeps its position, and repeated use keeps to one source', async ({
  page,
}, testInfo) => {
  await watchAudio(page);
  await openFromLibrary(page, rampTrack(testInfo), 'ramp.wav');
  await button(page, 'Play').click();
  await page.waitForTimeout(600);
  await button(page, 'Pause').click();
  const paused = await value(page);
  expect(paused).toBeGreaterThan(0.4);

  for (const away of ['Library', 'Review']) {
    await nav(page, away).click();
    await page.waitForTimeout(500);
    await nav(page, 'Practice').click();
    await expect(button(page, 'Play')).toBeEnabled();
    await expectSilentAt(page, paused);
    await page.goBack();
    await page.goForward();
    await expect(button(page, 'Play')).toBeEnabled();
    await expectSilentAt(page, paused);
  }
  expect((await counts(page)).starts).toBe(1);

  for (let round = 0; round < 5; round += 1) {
    await button(page, 'Play').click();
    await slider(page).press('ArrowRight');
    await nav(page, 'Library').click();
    await nav(page, 'Practice').click();
    await slider(page).press('ArrowLeft');
    expect(await counts(page)).toMatchObject({ active: 1 });
    await button(page, 'Pause').click();
    expect(await counts(page)).toMatchObject({ active: 0 });
    await nav(page, 'Review').click();
    await nav(page, 'Practice').click();
  }
  await button(page, 'Play').click();
  await button(page, 'Stop').click();
  expect(await counts(page)).toMatchObject({ contexts: 1, active: 0, maxActive: 1 });
});

// AC5 ---------------------------------------------------------------------------------------------

for (const stage of ['fetching', 'decoding']) {
  test(`issue 14 AC5: while ${stage}, a message shows, controls are off and the neck works`, async ({
    page,
  }, testInfo) => {
    const folder = rampTrack(testInfo);
    await watchAudio(page);
    let release = () => {};
    if (stage === 'fetching') {
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route('**/api/audio*', async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(practiceUrl(`${folder.name}/ramp.wav`));
    } else {
      // A stand-in for a slow decode: decodeAudioData is held in the page.
      await page.goto(libraryUrl(folder.name));
      await holdDecoding(page, rampWav(60).length);
      await trackLink(page, 'ramp.wav').click();
      await decodingHeld(page);
    }

    await expect(loading(page)).toBeVisible();
    for (const name of ['Play', 'Stop'] as const) await expect(button(page, name)).toBeDisabled();
    await expect(slider(page)).toBeDisabled();
    const neck = page.getByRole('img', { name: /^Guitar fretboard/ });
    await expect(neck).toHaveAccessibleName(/showing C Major/);
    await page.getByRole('combobox', { name: 'Scale' }).selectOption({ label: 'C Blues' });
    await expect(neck).toHaveAccessibleName(/showing C Blues/);
    await page.getByRole('radiogroup', { name: 'Labels' }).getByText('Degrees').click();
    await expect(neck).toHaveAccessibleName(/degrees/);
    await expect(loading(page)).toBeVisible();

    if (stage === 'fetching') release();
    else await releaseDecoding(page);
    await expect(loading(page)).toHaveCount(0);
    await expect(button(page, 'Play')).toBeEnabled();
    await expect(button(page, 'Stop')).toBeEnabled();
    await expect(slider(page)).toBeEnabled();
    // The choices made while loading are still there.
    await expect(neck).toHaveAccessibleName(/showing C Blues degrees/);
  });
}

// AC6 ---------------------------------------------------------------------------------------------

test('issue 14 AC6: a file removed after listing gives an error, and "Try again" loads it', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await page.route('**/api/audio*', async (route) => {
    // The listing has been answered; the file goes before the server is asked for it.
    rmSync(path.join(folder.dir, 'ramp.wav'), { force: true });
    await route.continue();
  });
  expectedErrors.push(/status of 404/);
  await page.goto(practiceUrl(`${folder.name}/ramp.wav`));

  const alert = page.getByRole('alert');
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(alert).toHaveText('The audio could not be loaded.');
  await expect(loading(page)).toHaveCount(0);
  await expect(button(page, 'Play')).toBeDisabled();
  await expect(slider(page)).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('load-error.png') });

  // Still gone: trying again says so again.
  const second = page.waitForResponse((response) => response.url().includes('/api/audio'));
  await again.click();
  expect((await second).status()).toBe(404);
  await expect(alert).toHaveText('The audio could not be loaded.');

  await page.unroute('**/api/audio*');
  folder.write('ramp.wav', rampWav(60));
  await again.press('Enter');
  await expect(button(page, 'Play')).toBeEnabled();
  await expect(alert).toHaveCount(0);
  await expect(again).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(time(page)).toHaveText('0:00 / 1:00');
  await tapReady(page);
  await button(page, 'Play').click();
  await expect.poll(async () => audible(await audioLog(page), 60).length).toBeGreaterThan(50);
  expect((await counts(page)).contexts).toBe(1);
});

test('issue 14 AC6: a server that has stopped gives the same error', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const dir = testInfo.outputPath('tracks');
  mkdirSync(dir);
  writeFileSync(path.join(dir, 'a.wav'), toneWav());
  writeFileSync(path.join(dir, 'a.json'), sidecar('C', 'major', 90));
  const server = await startServer(testInfo.project.name, dir, testInfo.outputPath('vite'));
  let closed = false;
  try {
    await page.route('**/api/audio*', async (route) => {
      if (!closed) {
        // The dev client's socket is refused from here on as well.
        expectedErrors.push(/net::ERR_CONNECTION_REFUSED/);
        closed = true;
        await server.close();
      }
      await route.continue();
    });
    await page.goto(`${server.url}${practiceUrl('a.wav')}`);
    await expect(page.getByRole('alert')).toHaveText('The audio could not be loaded.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert')).toHaveText('The audio could not be loaded.');
    await expect(button(page, 'Play')).toBeDisabled();
  } finally {
    if (!closed) await server.close();
  }
});

// AC7 ---------------------------------------------------------------------------------------------

test('issue 14 AC7: a corrupt or unsupported file is named, and the rest of the view works', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  add(folder, 'noise.mp3', Buffer.from('this is not audio at all, only text '.repeat(50)));
  add(folder, 'header only.flac', toneFlac(4).subarray(0, 42));
  add(folder, 'empty.wav', Buffer.alloc(0));
  add(folder, 'good.wav', toneWav());
  await watchAudio(page);

  for (const file of ['noise.mp3', 'header only.flac', 'empty.wav']) {
    await page.goto(practiceUrl(`${folder.name}/${file}`));
    await expect(page.getByRole('alert')).toHaveText(`${file} cannot be played.`);
    await expect(loading(page)).toHaveCount(0);
    await expect(button(page, 'Play')).toBeDisabled();
    await expect(button(page, 'Stop')).toBeDisabled();
    await expect(slider(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Scale' }).selectOption({ label: 'C Lydian' });
    await expect(page.getByRole('img', { name: /showing C Lydian/ })).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath('decode-error.png') });

  await nav(page, 'Library').click();
  await page.goto(practiceUrl(`${folder.name}/good.wav`));
  await expect(button(page, 'Play')).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

// AC8 (with the other cases in library.spec.ts) ----------------------------------------------------

test('issue 14 AC8: an invalid sidecar or a missing folder gives no player and fetches no audio', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('odd.wav');
  folder.write('odd.json', '{"version":1,"key":{"tonic":"H","mode":"major"},"tempo":90}');
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/audio')) requests.push(request.url());
  });

  for (const [track, message] of [
    [`${folder.name}/odd.wav`, /cannot be opened/],
    [`${folder.name}/no such folder/odd.wav`, /could not be found/],
  ] as const) {
    await page.goto(practiceUrl(track));
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Play|Pause|Stop)$/ })).toHaveCount(0);
    await expect(page.getByRole('slider')).toHaveCount(0);
    await expect(loading(page)).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});

// AC9 ---------------------------------------------------------------------------------------------

for (const state of ['playing', 'paused']) {
  test(`issue 14 AC9: from ${state}, another track stops the old one and loads at 0:00`, async ({
    page,
  }, testInfo) => {
    const folder = rampTrack(testInfo, 'a.wav');
    add(folder, 'b.wav', rampWav(30));
    await watchAudio(page);
    await openFromLibrary(page, folder, 'a.wav');
    await button(page, 'Play').click();
    await page.waitForTimeout(600);
    if (state === 'paused') await button(page, 'Pause').click();

    // Browsing the Library alone leaves it as it is.
    const held = await counts(page);
    await nav(page, 'Library').click();
    await expect(trackLink(page, 'b.wav')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await counts(page)).toEqual(held);
    expect(held.active).toBe(state === 'playing' ? 1 : 0);

    // Held, so that "stops the old one" is seen before the new one has loaded.
    let release = () => {};
    const wait = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/audio*', async (route) => {
      await wait;
      await route.continue();
    });
    await trackLink(page, 'b.wav').click();
    await expect(heading(page)).toHaveText('b');
    await expect(loading(page)).toBeVisible();
    await expect(time(page)).toHaveText('0:00 / 0:00');
    await expect.poll(async () => (await counts(page)).active).toBe(0);
    release();

    await expect(button(page, 'Play')).toBeEnabled();
    await expect(time(page)).toHaveText('0:00 / 0:30');
    await expectSilentAt(page, 0);
    expect((await counts(page)).starts).toBe(1);
    await button(page, 'Play').click();
    await expect.poll(async () => (await counts(page)).starts).toBe(2);
    const log = await audioLog(page);
    expect(lastStart(log)).toMatchObject({ offset: 0, duration: 30 });
    expect(log.contexts).toBe(1);
    expect(log.maxActive).toBe(1);
  });
}

for (const stage of ['fetch', 'decode']) {
  test(`issue 14 AC9: an older ${stage} that finishes late never plays`, async ({
    page,
  }, testInfo) => {
    const folder = rampTrack(testInfo, 'slow.wav');
    add(folder, 'last.wav', rampWav(30));
    await watchAudio(page);
    await page.goto(libraryUrl(folder.name));
    let release = () => {};
    if (stage === 'fetch') {
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(
        (url) => url.searchParams.get('track')?.endsWith('slow.wav') === true,
        async (route) => {
          await held;
          // The page has given the request up by now.
          await route.continue().catch(() => {});
        },
      );
    } else {
      await holdDecoding(page, rampWav(60).length);
    }
    await trackLink(page, 'slow.wav').click();
    await expect(loading(page)).toBeVisible();
    if (stage === 'decode') await decodingHeld(page);
    await nav(page, 'Library').click();
    await trackLink(page, 'last.wav').click();
    await ready(page);
    await expect(time(page)).toHaveText('0:00 / 0:30');

    if (stage === 'fetch') release();
    else await releaseDecoding(page);
    await page.waitForTimeout(700);

    await expect(heading(page)).toHaveText('last');
    await expect(time(page)).toHaveText('0:00 / 0:30');
    await button(page, 'Play').click();
    await expect.poll(async () => (await counts(page)).starts).toBe(1);
    expect(lastStart(await audioLog(page)).duration).toBe(30);
  });
}

test('issue 14 AC9: opening a track that cannot be opened also stops the old one', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  folder.write('bare.wav');
  await watchAudio(page);
  await openFromLibrary(page, folder, 'ramp.wav');
  await button(page, 'Play').click();
  await nav(page, 'Library').click();
  expect((await counts(page)).active).toBe(1);

  await page.evaluate(
    (url) => {
      history.pushState(null, '', url);
      dispatchEvent(new PopStateEvent('popstate'));
    },
    practiceUrl(`${folder.name}/bare.wav`),
  );
  await expect(page.getByText(/cannot be opened/)).toBeVisible();
  await expect.poll(async () => (await counts(page)).active).toBe(0);
});

// AC10 --------------------------------------------------------------------------------------------

for (const [what, message] of [
  ['the file is removed', /could not be found/],
  ['the sidecar is now invalid', /cannot be opened/],
  ['the listing fails', /could not be loaded/],
] as const) {
  test(`issue 14 AC10: returning after ${what} stops playback`, async ({
    page,
    expectedErrors,
  }, testInfo) => {
    const folder = rampTrack(testInfo);
    await watchAudio(page);
    await openFromLibrary(page, folder, 'ramp.wav');
    await button(page, 'Play').click();
    await page.waitForTimeout(500);
    await nav(page, 'Library').click();
    if (what === 'the file is removed') folder.remove('ramp.wav');
    else if (what === 'the sidecar is now invalid') folder.write('ramp.json', '{}');
    else {
      expectedErrors.push(/net::ERR_FAILED/);
      await page.route('**/api/tracks*', (route) => route.abort('failed'));
    }
    expect((await counts(page)).active).toBe(1);

    await nav(page, 'Practice').click();

    await expect(page.getByText(message)).toBeVisible();
    await expect(slider(page)).toHaveCount(0);
    await expect.poll(async () => (await counts(page)).active).toBe(0);
    const blocks = (await audioLog(page)).blocks.length;
    await page.waitForTimeout(400);
    const later = (await audioLog(page)).blocks.slice(blocks + 40);
    expect(later.length).toBeGreaterThan(50);
    expect(later.filter(([, level]) => level !== 0)).toEqual([]);

    // Once the track can be shown again, it is stopped at the start.
    await page.unroute('**/api/tracks*');
    add(folder, 'ramp.wav', rampWav(60));
    await nav(page, 'Library').click();
    await nav(page, 'Practice').click();
    await expect(button(page, 'Play')).toBeEnabled();
    await expectSilentAt(page, 0);
    expect((await counts(page)).starts).toBe(1);
  });
}

// AC11 --------------------------------------------------------------------------------------------

test('issue 14 AC15: a thumb held until the audio runs out plays on from where it is let go', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo, 'ramp.wav', 3);
  await watchAudio(page);
  await open(page, folder);
  await button(page, 'Play').click();
  await expect.poll(() => value(page)).toBeGreaterThan(0.2);

  const box = (await slider(page).boundingBox())!;
  const middle = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.6, middle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, middle, { steps: 4 });
  const held = await value(page);
  expect(held).toBeGreaterThan(0.6);
  expect(held).toBeLessThan(1.2);
  // Held until the sound has ended.
  await expect.poll(async () => (await counts(page)).active, { timeout: 6000 }).toBe(0);
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(slider(page)).toHaveValue(String(held));
  const heard = audible(await audioLog(page), 3).length;

  await page.mouse.up();

  await expect.poll(async () => (await counts(page)).starts).toBe(2);
  expect(lastStart(await audioLog(page)).offset).toBe(held);
  await expect.poll(async () => audible(await audioLog(page), 3).length).toBeGreaterThan(heard);
  expect(Math.abs(audible(await audioLog(page), 3)[heard][1] - held)).toBeLessThan(0.05);
  // Then it ends as any playback does.
  await expect(button(page, 'Play')).toBeVisible({ timeout: 6000 });
  await expect(time(page)).toHaveText('0:00 / 0:03');
  await expectSilentAt(page, 0);
});

test('issue 14 AC15: a press on the slider while loading leaves it working once loaded', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo, 'ramp.wav', 3);
  await watchAudio(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/audio*', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(practiceUrl(`${folder.name}/ramp.wav`));
  await expect(loading(page)).toBeVisible();
  await expect(slider(page)).toBeDisabled();

  await clickSeek(page, 0.5);
  release();
  await ready(page);
  await button(page, 'Play').click();

  await expect.poll(() => value(page)).toBeGreaterThan(0.5);
  await expect(button(page, 'Play')).toBeVisible({ timeout: 6000 });
  await expect(time(page)).toHaveText('0:00 / 0:03');
  await expectSilentAt(page, 0);
});

test('issue 14 AC11: at the end it stops at 0:00, shows Play and does not repeat', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo, 'ramp.wav', 3);
  await watchAudio(page);
  await open(page, folder);
  await button(page, 'Play').click();
  await expect(button(page, 'Pause')).toBeVisible();

  await expect(button(page, 'Play')).toBeVisible({ timeout: 6000 });
  await expect(time(page)).toHaveText('0:00 / 0:03');
  await expectSilentAt(page, 0);
  const log = await audioLog(page);
  const start = lastStart(log);
  const end = log.events.find((event) => event.type === 'ended' && event.id === start.id)!;
  expect(end).toBeDefined();
  expect(end.at - start.when).toBeGreaterThan(2.95);
  expect(Math.max(...audible(log, 3).map(([, second]) => second))).toBeGreaterThan(2.95);
  await page.waitForTimeout(3500);
  expect(await counts(page)).toMatchObject({ starts: 1, active: 0 });

  // Play starts it again from the start, and a second end near a seek behaves the same.
  await button(page, 'Play').click();
  await expect.poll(async () => (await counts(page)).starts).toBe(2);
  expect(lastStart(await audioLog(page)).offset).toBe(0);
  await clickSeek(page, 0.8);
  await expect(button(page, 'Play')).toBeVisible({ timeout: 6000 });
  await expectSilentAt(page, 0);

  // Seeking to the end while playing also ends it.
  await button(page, 'Play').click();
  await slider(page).press('End');
  await expect(button(page, 'Play')).toBeVisible();
  await expectSilentAt(page, 0);
});

test('issue 14 AC11: a track that ends while on the Library is at 0:00 on return', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo, 'ramp.wav', 3);
  await watchAudio(page);
  await openFromLibrary(page, folder, 'ramp.wav');
  await button(page, 'Play').click();
  await nav(page, 'Library').click();
  await expect.poll(async () => (await counts(page)).active, { timeout: 6000 }).toBe(0);
  await nav(page, 'Practice').click();
  await expect(button(page, 'Play')).toBeEnabled();
  await expect(time(page)).toHaveText('0:00 / 0:03');
  await expectSilentAt(page, 0);
  expect((await counts(page)).starts).toBe(1);
});

// AC12 --------------------------------------------------------------------------------------------

for (const state of ['playing', 'paused']) {
  test(`issue 14 AC12: a reload while ${state} loads the same track stopped at 0:00`, async ({
    page,
  }, testInfo) => {
    const folder = rampTrack(testInfo);
    add(folder, 'other.wav', rampWav(30));
    await watchAudio(page);
    await openFromLibrary(page, folder, 'ramp.wav');
    await clickSeek(page, 0.5);
    await button(page, 'Play').click();
    await page.waitForTimeout(500);
    if (state === 'paused') await button(page, 'Pause').click();

    await page.reload();

    await expect(heading(page)).toHaveText('ramp');
    await expect(button(page, 'Play')).toBeEnabled();
    await expect(time(page)).toHaveText('0:00 / 1:00');
    await expect(slider(page)).toHaveValue('0');
    await page.waitForTimeout(500);
    await expect(slider(page)).toHaveValue('0');
    await tapReady(page).catch(() => {});
    expect((await counts(page)).starts).toBe(0);
    await button(page, 'Play').click();
    await expect.poll(async () => audible(await audioLog(page), 60).length).toBeGreaterThan(50);
    const log = await audioLog(page);
    expect(lastStart(log).offset).toBe(0);
    expect(audible(log, 60)[0][1]).toBeLessThan(0.05);
  });
}

// AC13 --------------------------------------------------------------------------------------------

test('issue 14 AC13: Tab reaches Play, Stop and the slider, each operable with visible focus', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await open(page, folder);
  const outline = () => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);

  for (let press = 0; press < 15; press += 1) {
    await page.keyboard.press('Tab');
    if (await button(page, 'Play').evaluate((e) => e === document.activeElement)) break;
  }
  await expect(button(page, 'Play')).toBeFocused();
  expect(await outline()).not.toBe('none');
  await page.screenshot({ path: testInfo.outputPath('focus-play.png') });
  await page.keyboard.press('Enter');
  await expect(button(page, 'Pause')).toBeFocused();
  await expect.poll(async () => (await counts(page)).active).toBe(1);
  await page.keyboard.press('Space');
  await expect(button(page, 'Play')).toBeFocused();
  expect((await counts(page)).active).toBe(0);
  await page.keyboard.press('Space');
  await expect(button(page, 'Pause')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(button(page, 'Stop')).toBeFocused();
  expect(await outline()).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Stop')).toBeFocused();
  expect((await counts(page)).active).toBe(0);
  await expect(slider(page)).toHaveValue('0');
  await button(page, 'Play').press('Space');
  await button(page, 'Stop').focus();
  await page.keyboard.press('Space');
  await expect(button(page, 'Stop')).toBeFocused();
  expect((await counts(page)).active).toBe(0);

  await page.keyboard.press('Tab');
  await expect(slider(page)).toBeFocused();
  expect(await outline()).not.toBe('none');
  await page.screenshot({ path: testInfo.outputPath('focus-slider.png') });

  // Stopped, so the position is exact.
  for (const [key, expected] of [
    ['ArrowRight', 5],
    ['ArrowRight', 10],
    ['ArrowUp', 15],
    ['ArrowLeft', 10],
    ['ArrowDown', 5],
    ['End', 60],
    ['ArrowRight', 60],
    ['ArrowLeft', 55],
    ['Home', 0],
    ['ArrowLeft', 0],
  ] as const) {
    await page.keyboard.press(key);
    await expect(slider(page)).toHaveValue(String(expected));
  }
  expect(await value(page)).toBe(0);

  // Playing: each key moves five seconds from where the sound is.
  await button(page, 'Play').click();
  await slider(page).focus();
  await page.waitForTimeout(300);
  for (const [key, step] of [
    ['ArrowRight', 5],
    ['ArrowRight', 5],
    ['ArrowLeft', -5],
    ['ArrowUp', 5],
    ['ArrowDown', -5],
  ] as const) {
    const previous = lastStart(await audioLog(page));
    await page.keyboard.press(key);
    const next = lastStart(await audioLog(page));
    expect(next.id).toBe(previous.id + 1);
    const from = previous.offset + next.at - previous.when;
    expect(Math.abs(next.offset - (from + step))).toBeLessThan(0.05);
    await page.waitForTimeout(200);
  }
  await page.keyboard.press('Home');
  await expect.poll(async () => lastStart(await audioLog(page)).offset).toBe(0);
  await page.keyboard.press('End');
  await expect(button(page, 'Play')).toBeVisible();
  await expect(slider(page)).toHaveValue('0');
  await expect(slider(page)).toBeFocused();
});

test('issue 14 AC13: focus stays on Play or Pause when the track ends under it', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo, 'ramp.wav', 3);
  await watchAudio(page);
  await open(page, folder);
  await button(page, 'Play').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Pause')).toBeFocused();
  await expect(button(page, 'Play')).toBeFocused({ timeout: 6000 });
});

// AC14 --------------------------------------------------------------------------------------------

test('issue 14 AC14: names follow the action, the slider reads a time and nothing is announced', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await open(page, folder);
  const group = page.locator('.player-bar');
  const expectControls = async (first: 'Play' | 'Pause', reads: string | RegExp) => {
    await expect(group.getByRole('button')).toHaveCount(2);
    await expect(group.getByRole('button').nth(0)).toHaveAccessibleName(first);
    await expect(group.getByRole('button').nth(1)).toHaveAccessibleName('Stop');
    await expect(group.getByRole('slider')).toHaveAccessibleName('Seek');
    await expect(group.getByRole('slider')).toHaveAttribute('aria-valuetext', reads);
  };

  await expectControls('Play', '0:00 of 1:00');
  await slider(page).press('ArrowRight');
  await slider(page).press('ArrowRight');
  await expectControls('Play', '0:10 of 1:00');
  await button(page, 'Play').click();
  await expectControls('Pause', '0:11 of 1:00');

  // No live region holds the running time, or changes while it runs.
  const live = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '[aria-live]:not([aria-live="off"]), [role=status], [role=alert], [role=log], [role=timer], [role=marquee], output',
        ),
      ].map((region) => ({
        text: region.textContent ?? '',
        holdsPlayer: !!region.querySelector('.player-time, .player-seek'),
      })),
    );
  const first = await live();
  await page.waitForTimeout(2200);
  const second = await live();
  expect(second).toEqual(first);
  expect(second.filter((region) => region.holdsPlayer || /\d:\d\d/.test(region.text))).toEqual([]);
  expect(
    await time(page).evaluate(
      (e) =>
        !!e.closest('[aria-live], [role=status], [role=alert], [role=log], [role=timer], output'),
    ),
  ).toBe(false);
  await button(page, 'Pause').click();
  await expectControls('Play', /^0:1\d of 1:00$/);
});

// AC15 --------------------------------------------------------------------------------------------

/** Where the pointer must be for the thumb to stand at `fraction` of the slider. */
async function thumb(page: Page, fraction: number) {
  const box = (await slider(page).boundingBox())!;
  return { x: box.x + 8 + (box.width - 16) * fraction, y: box.y + box.height / 2 };
}

test('issue 14 AC15: dragging while playing shows the thumb time and jumps once, on release', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await open(page, folder);
  await button(page, 'Play').click();
  await page.waitForTimeout(500);

  const from = await thumb(page, (await value(page)) / 60);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const before = await counts(page);
  const dragStart = (await audioLog(page)).now;

  for (const fraction of [0.8, 0.3, 0.55]) {
    const to = await thumb(page, fraction);
    await page.mouse.move(to.x, to.y, { steps: 6 });
    const shown = await value(page);
    expect(Math.abs(shown - fraction * 60)).toBeLessThan(2);
    const text = `0:${String(Math.floor(shown)).padStart(2, '0')}`;
    await expect(time(page)).toHaveText(`${text} / 1:00`);
    await expect(slider(page)).toHaveAttribute('aria-valuetext', `${text} of 1:00`);
    // Held still for longer than several refreshes, playback does not take the thumb back.
    await page.waitForTimeout(600);
    expect(await value(page)).toBe(shown);
    await expect(time(page)).toHaveText(`${text} / 1:00`);
    expect(await counts(page)).toEqual(before);
  }
  const during = await audioLog(page);
  expectUnbroken(during.blocks, dragStart, during.now - 0.1);
  const released = await value(page);
  await page.mouse.up();

  await expect.poll(async () => (await counts(page)).starts).toBe(before.starts + 1);
  expect(await counts(page)).toMatchObject({ stops: before.stops + 1, active: 1 });
  expect(lastStart(await audioLog(page)).offset).toBe(released);
  await page.waitForTimeout(500);
  expect(await value(page)).toBeGreaterThan(released + 0.3);
  expect(await counts(page)).toMatchObject({ starts: before.starts + 1 });
});

test('issue 14 AC15: paused drags stay silent, release outside counts, and a still press does nothing', async ({
  page,
}, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await open(page, folder);

  // Paused at the start: drag, then release well away from the slider.
  await button(page, 'Play').click();
  await button(page, 'Pause').click();
  const start = await thumb(page, (await value(page)) / 60);
  const starts = (await counts(page)).starts;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const to = await thumb(page, 0.6);
  await page.mouse.move(to.x, to.y + 200, { steps: 6 });
  const shown = await value(page);
  expect(Math.abs(shown - 36)).toBeLessThan(2);
  await page.mouse.up();
  await expectSilentAt(page, shown);
  expect((await counts(page)).starts).toBe(starts);
  await button(page, 'Play').click();
  expect(lastStart(await audioLog(page)).offset).toBe(shown);

  // Playing: a press on the thumb with no movement does not restart the audio.
  await page.waitForTimeout(300);
  await button(page, 'Pause').click();
  await button(page, 'Play').click();
  const still = await counts(page);
  const under = await thumb(page, (await value(page)) / 60);
  await page.mouse.move(under.x, under.y);
  await page.mouse.down();
  await page.waitForTimeout(400);
  const pressed = await counts(page);
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(pressed).toEqual(still);
  expect(await counts(page)).toEqual(still);
});

// AC16 --------------------------------------------------------------------------------------------

/** node:http sends the path as written; a browser would tidy ".." away first. */
function raw(baseURL: string, url: string, method = 'GET') {
  const { hostname, port } = new URL(baseURL);
  return new Promise<{ status: number; body: Buffer; headers: http.IncomingHttpHeaders }>(
    (resolve, reject) => {
      http
        .request({ host: hostname, port, path: url, method, agent: false }, (response) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () =>
            resolve({
              status: response.statusCode!,
              body: Buffer.concat(chunks),
              headers: response.headers,
            }),
          );
        })
        .on('error', reject)
        .end();
    },
  );
}

test('issue 14 AC16: the audio route returns listed audio only, to GET and HEAD only', async ({
  baseURL,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  const secret = `SECRET-${folder.name}`;
  const outside = path.join(os.tmpdir(), `offtab-outside-audio-${folder.name}`);
  mkdirSync(outside, { recursive: true });
  writeFileSync(path.join(outside, 'out.mp3'), secret);
  const junction = path.join(folder.dir, 'link');
  symlinkSync(outside, junction, 'junction');
  folder.write('sub/in.mp3', 'INSIDE');
  for (const file of ['.hidden.mp3', '.dot/in.mp3', 'notes.txt', 'in.json', 'dir.mp3/in.txt']) {
    folder.write(file, secret);
  }
  const get = (track: string, method?: string) =>
    raw(baseURL!, `/api/audio?track=${track}`, method);
  const inside = encodeURIComponent(`${folder.name}/sub/in.mp3`);
  const beside = path.basename(outside);

  try {
    const good = await get(inside);
    expect([good.status, good.body.toString()]).toEqual([200, 'INSIDE']);
    expect(good.headers).toMatchObject({
      'content-type': 'audio/mpeg',
      'content-length': '6',
      'x-content-type-options': 'nosniff',
    });
    const head = await get(inside, 'HEAD');
    expect([head.status, head.headers['content-length'], head.body.length]).toEqual([200, '6', 0]);

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const reply = await get(inside, method);
      expect([method, reply.status, reply.body.length]).toEqual([method, 405, 0]);
      expect(reply.headers.allow).toBe('GET, HEAD');
    }

    const name = folder.name;
    for (const track of [
      `../${beside}/out.mp3`,
      `..%2F${beside}%2Fout.mp3`,
      `%2e%2e%5C${beside}%5Cout.mp3`,
      `${name}/../../${beside}/out.mp3`,
      `${name}/sub/../sub/in.mp3`,
      `%252e%252e%252F${beside}%252Fout.mp3`,
      encodeURIComponent(path.join(outside, 'out.mp3')),
      encodeURIComponent(path.join(folder.dir, 'sub', 'in.mp3')),
      `/${name}/sub/in.mp3`,
      `${name}%5Csub%5Cin.mp3`,
      `${name}/link/out.mp3`,
      `${name}/.hidden.mp3`,
      `${name}/.dot/in.mp3`,
      `${name}/notes.txt`,
      `${name}/in.json`,
      `${name}/dir.mp3`,
      `${name}/sub`,
      `${name}/sub/IN.mp3`,
      `${name}/sub/in.mp3.`,
      `${name}/sub/in.mp3%20`,
      `${name}/sub/in.mp3::$DATA`,
      `${name}/sub/absent.mp3`,
      `${name}/sub/in.mp3%00.txt`,
      '',
    ]) {
      for (const method of ['GET', 'HEAD']) {
        const reply = await get(track, method);
        expect([track, method, reply.status, reply.body.length]).toEqual([track, method, 404, 0]);
      }
    }
  } finally {
    rmSync(junction);
    rmSync(outside, { recursive: true });
  }
});

// Screenshots of the states, to be looked at.
test('issue 14 AC1: screenshots of the controls, wide and narrow', async ({ page }, testInfo) => {
  const folder = rampTrack(testInfo);
  await watchAudio(page);
  await open(page, folder);
  for (const [width, label] of [
    [1280, 'wide'],
    [360, 'narrow'],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({ path: testInfo.outputPath(`stopped-${label}.png`) });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await clickSeek(page, 0.4);
  await button(page, 'Play').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('playing.png') });
});

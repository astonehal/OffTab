import { expect, test as base, type Locator, type Page, type TestInfo } from '@playwright/test';
import { libraryUrl, practiceUrl } from '../src/lib/trackPath';
import { audioReady, sidecar, trackFolder } from './trackFixtures';

// Every test fails on console errors and uncaught page errors. A test that breaks a request on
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

const WIDTHS = [1920, 1024, 800, 640, 480, 400, 360];
const FRETS = 22;
/** Semitones above C of each open string, string 1 (high E) first. */
const OPEN_PITCHES = [4, 11, 7, 2, 9, 4];
/** The app's amber focus ring, --accent-strong. */
const RING = 'solid 3px rgb(255, 193, 99)';

/** Each scale's notes and semitones above C, the root first. */
const NOTES = {
  'A Minor pentatonic': ['A C D E G', [9, 0, 2, 4, 7]],
  'A Natural minor (Aeolian)': ['A B C D E F G', [9, 11, 0, 2, 4, 5, 7]],
  'A Blues': ['A C D Eb E G', [9, 0, 2, 3, 4, 7]],
  'E Minor pentatonic': ['E G A B D', [4, 7, 9, 11, 2]],
  'E Natural minor (Aeolian)': ['E F# G A B C D', [4, 6, 7, 9, 11, 0, 2]],
} as const;
type ScaleName = keyof typeof NOTES;

/** "string fret label", with " root" on a root dot, wherever the scale is played on the neck. */
function scaleDots(labels: string[], pitches: readonly number[], fretCount = FRETS) {
  const dots: string[] = [];
  OPEN_PITCHES.forEach((open, index) => {
    for (let fret = 0; fret <= fretCount; fret += 1) {
      const note = pitches.indexOf((open + fret) % 12);
      if (note >= 0) dots.push(`${index + 1} ${fret} ${labels[note]}${note === 0 ? ' root' : ''}`);
    }
  });
  return dots.sort();
}

const allDots = (scale: ScaleName) => scaleDots(NOTES[scale][0].split(' '), NOTES[scale][1]);

/** The box rule as the requirements word it: frets a-1 to a+3, and to a+2 on string 3. */
function inRule(dot: string, anchor: number) {
  const [string, fret] = dot.split(' ').map(Number);
  return fret >= anchor - 1 && fret <= anchor + (string === 3 ? 2 : 3);
}

/** The box anchored at `anchor`: the dots at full strength and the faded rest. */
function split(all: string[], anchor: number) {
  return {
    full: all.filter((dot) => inRule(dot, anchor)),
    faded: all.filter((dot) => !inRule(dot, anchor)),
  };
}

/** Lists of dots written as the requirements write them: frets by string, 6 first. */
const places = (byString: number[][]) =>
  byString.flatMap((frets, index) => frets.map((fret) => `${6 - index} ${fret}`)).sort();
const placesOf = (dots: string[]) => dots.map((dot) => dot.split(' ').slice(0, 2).join(' ')).sort();

/** The requirements' A minor pentatonic boxes, lowest first: position, frets and anchor. */
const AM_BOXES = [
  [4, 0, 3, 0],
  [5, 2, 5, 3],
  [1, 5, 8, 5],
  [2, 7, 10, 8],
  [3, 9, 13, 10],
  [4, 12, 15, 12],
  [5, 14, 17, 15],
  [1, 17, 20, 17],
  [2, 19, 22, 20],
] as const;
/** The requirements' shape letter of each position (AC23). */
const SHAPES = { 1: 'E', 2: 'D', 3: 'C', 4: 'A', 5: 'G' } as const;
const amText = (index: number) =>
  `Position ${AM_BOXES[index][0]} (${SHAPES[AM_BOXES[index][0]]} shape), frets ${AM_BOXES[index][1]}-${AM_BOXES[index][2]}`;
const AM = 'A Minor pentatonic';

const neck = (page: Page) => page.getByRole('img', { name: /^Guitar fretboard/ });
const scrollBox = (page: Page) => page.locator('.fretboard-scroll');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Scale' });
const view = (page: Page) => page.getByRole('radiogroup', { name: 'View' });
const labels = (page: Page) => page.getByRole('radiogroup', { name: 'Labels' });
type View = 'Full neck' | 'One position';
const viewRadio = (page: Page, name: View) => page.getByRole('radio', { name, exact: true });
/** The radios are 1 px and see-through: the player clicks the words. */
const viewPart = (page: Page, name: View) => view(page).getByText(name, { exact: true });
const lower = (page: Page) => page.getByRole('button', { name: 'Lower position', exact: true });
const higher = (page: Page) => page.getByRole('button', { name: 'Higher position', exact: true });
const status = (page: Page) => page.getByRole('status');
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name });
const trackLink = (page: Page, name: string) =>
  page.getByRole('link', { name: new RegExp(`\\b${name}\\.mp3`) });
const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const scrollLeft = (page: Page) => scrollBox(page).evaluate((box) => box.scrollLeft);
/** A button that cannot act stays focusable and says so. */
const expectAvailable = async (button: Locator, available: boolean) => {
  if (available) await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  else await expect(button).toHaveAttribute('aria-disabled', 'true');
};

type TrackSpec = [name: string, tonic: string, mode: string];

function writeTracks(testInfo: TestInfo, tracks: TrackSpec[]) {
  const folder = trackFolder(testInfo);
  for (const [name, tonic, mode] of tracks) {
    folder.write(`${name}.mp3`);
    folder.write(`${name}.json`, sidecar(tonic, mode, 96));
  }
  return folder;
}

/** Opens a track of the given key from the Library and chooses the scale. */
async function openTrack(page: Page, testInfo: TestInfo, tonic: string, scale?: string) {
  const folder = writeTracks(testInfo, [['song', tonic, 'minor']]);
  await page.goto(libraryUrl(folder.name));
  await trackLink(page, 'song').click();
  await expect(neck(page)).toBeVisible();
  await audioReady(page);
  if (scale) await picker(page).selectOption({ label: scale });
  return folder;
}

/** The same, then on to one position. */
async function openBox(page: Page, testInfo: TestInfo, tonic = 'A', scale: string = AM) {
  const folder = await openTrack(page, testInfo, tonic, scale);
  await viewPart(page, 'One position').click();
  await expect(viewRadio(page, 'One position')).toBeChecked();
  return folder;
}

/** Each dot read from where and how it is drawn: its string, fret, label, shape and strength. */
function readNeck(page: Page) {
  return neck(page).evaluate((svg) => {
    const centre = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    const nut = centre(svg.querySelector('.fretboard-nut')!).x;
    const wires = Array.from(svg.querySelectorAll('.fretboard-wire'), (wire) => centre(wire).x);
    const strings = Array.from(svg.querySelectorAll('.fretboard-string'), (s) => centre(s).y).sort(
      (a, b) => a - b,
    );
    // The frets lie to the right of a right-handed nut and to the left of a left-handed one.
    const towards = Math.sign(wires[0] - nut);
    const full: string[] = [];
    const faded: string[] = [];
    for (const note of svg.querySelectorAll('.fretboard-note')) {
      const shape = note.querySelector('rect, circle')!;
      const { x, y } = centre(shape);
      const string = strings.findIndex((candidate) => Math.abs(candidate - y) <= 1) + 1;
      const fret =
        (x - nut) * towards < 0 ? 0 : 1 + wires.filter((wire) => (x - wire) * towards > 0).length;
      const root = shape.tagName === 'rect' ? ' root' : '';
      const dot = `${string} ${fret} ${note.querySelector('text')!.textContent}${root}`;
      // The strength painted: the dot's own and everything around it.
      let opacity = 1;
      for (let at: Element | null = shape; at; at = at.parentElement) {
        opacity *= Number(getComputedStyle(at).opacity);
      }
      if (Math.abs(opacity - 1) < 0.001) full.push(dot);
      else if (Math.abs(opacity - 0.35) < 0.001) faded.push(dot);
      else faded.push(`${dot} at ${opacity}`);
    }
    return { full: full.sort(), faded: faded.sort() };
  });
}

/** Box mode shows this box: its dots, its text, and the neck's name ending with the text. */
/** The text as a pattern: its parentheses stand for themselves. */
const literal = (text: string) => text.replace(/[()]/g, '\\$&');

async function expectBox(page: Page, scale: ScaleName, anchor: number, text: string) {
  await audioReady(page);
  await expect(status(page)).toHaveText(text);
  await expect(neck(page)).toHaveAccessibleName(new RegExp(`root \\S+\\. ${literal(text)}$`));
  expect(await readNeck(page)).toEqual(split(allDots(scale), anchor));
}

const expectAm = (page: Page, index: number) =>
  expectBox(page, AM, AM_BOXES[index][3], amText(index));

/** The full neck: every dot at full strength and no position controls. */
async function expectFullNeck(page: Page, scale: ScaleName) {
  await audioReady(page);
  await expect(viewRadio(page, 'Full neck')).toBeChecked();
  await expect(status(page)).toHaveText('');
  await expect(lower(page)).toHaveCount(0);
  await expect(higher(page)).toHaveCount(0);
  await expect(neck(page)).not.toHaveAccessibleName(/Position/);
  expect(await readNeck(page)).toEqual({ full: allDots(scale), faded: [] });
}

/** Where the neck's parts are on the screen. Wires are listed from the nut. */
const measure = (page: Page) =>
  neck(page).evaluate((svg) => {
    const rect = (element: Element) => {
      const { left, right, top, width, height } = element.getBoundingClientRect();
      return { left, right, top, width, height, x: left + width / 2, y: top + height / 2 };
    };
    const nut = rect(svg.querySelector('.fretboard-nut')!).x;
    return {
      svg: rect(svg),
      box: rect(svg.parentElement!),
      nut,
      wires: Array.from(svg.querySelectorAll('.fretboard-wire'), (wire) => rect(wire).x).sort(
        (a, b) => Math.abs(a - nut) - Math.abs(b - nut),
      ),
      strings: Array.from(svg.querySelectorAll('.fretboard-string'), (s) => rect(s).y).sort(
        (a, b) => a - b,
      ),
    };
  });

/** Where the pointer goes for a fret column, 0 being the open area, between strings 2 and 3. */
async function fretPoint(page: Page, fret: number, between = 2, along = 0.5) {
  const { svg, nut, wires, strings } = await measure(page);
  const ends = [nut, ...wires];
  const leftHanded = wires[0] < nut;
  // The open area runs from the edge of the drawing to the nut.
  const from = fret === 0 ? (leftHanded ? svg.right : svg.left) : ends[fret - 1];
  const x = from + (ends[fret] - from) * along;
  return { x, y: (strings[between - 1] + strings[between]) / 2 };
}

async function clickFret(page: Page, fret: number, between?: number) {
  await neck(page).scrollIntoViewIfNeeded();
  const { x, y } = await fretPoint(page, fret, between);
  await page.mouse.click(x, y);
}

/** Moves the pointer over each fret in turn and gives those where it shows as a pointer. */
async function pointerFrets(page: Page, along?: number) {
  await neck(page).scrollIntoViewIfNeeded();
  const found: number[] = [];
  for (let fret = 0; fret <= FRETS; fret += 1) {
    const { x, y } = await fretPoint(page, fret, 2, along);
    await page.mouse.move(x, y);
    // Rendering follows the move.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    const cursor = await neck(page).evaluate((svg) => getComputedStyle(svg).cursor);
    expect(['auto', 'pointer'], `cursor at fret ${fret}`).toContain(cursor);
    if (cursor === 'pointer') found.push(fret);
  }
  return found;
}

/** Frets first..last as a list. */
const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) => first + index);
/** The frets of any A minor pentatonic box that are outside the box at `index`. */
const amClickable = (index: number) => {
  const [, first, last] = AM_BOXES[index];
  return range(0, FRETS).filter((fret) => fret < first || fret > last);
};

/**
 * Times from the browser's own click to the last change in the panel, laid out. Not to the next
 * frame, which a loaded machine can hold back.
 */
const startTimer = (page: Page) =>
  page.evaluate(() => {
    let started = 0;
    addEventListener('click', () => (started = performance.now()), true);
    const panel = document.querySelector('.panel-body')!;
    new MutationObserver(() => {
      panel.getBoundingClientRect();
      Object.assign(window, { took: performance.now() - started, from: started });
    }).observe(panel, { subtree: true, childList: true, characterData: true, attributes: true });
  });

async function timed(page: Page, action: () => Promise<void>, shown: () => Promise<void>) {
  await page.evaluate(() => Object.assign(window, { took: undefined, from: undefined }));
  await action();
  await shown();
  const { took, from } = await page.evaluate(() => {
    const { took, from } = window as { took?: number; from?: number };
    return { took, from };
  });
  expect(from).toBeGreaterThan(0);
  expect(took).toBeLessThanOrEqual(100);
}

/** Records the text of every live region each time it changes. */
const startListening = (page: Page) =>
  page.evaluate(() => {
    const said: string[] = [];
    const texts = new Map<Element, string>();
    const read = () => {
      for (const region of document.querySelectorAll(
        '[aria-live], [role=status], [role=alert], [role=log]',
      )) {
        const text = region.textContent ?? '';
        if (text !== (texts.get(region) ?? '')) said.push(text);
        texts.set(region, text);
      }
    };
    read();
    said.length = 0;
    new MutationObserver(read).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    Object.assign(window, { said });
  });
const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { said: string[] }).said.splice(0));

const watchRequests = (page: Page) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/|\.mp3|\.json/.test(request.url())) requests.push(request.url());
  });
  return requests;
};
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { marker: 'kept' }));
const readMark = (page: Page) => page.evaluate(() => (window as { marker?: string }).marker);

test('issue 13 AC1: switching the view fades all but position 1, and back, within 100 ms and with no request', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', AM);
  await expectFullNeck(page, AM);
  await mark(page);
  const requests = watchRequests(page);
  await startTimer(page);

  await timed(
    page,
    () => viewPart(page, 'One position').click(),
    () => expect(status(page)).toHaveText('Position 1 (E shape), frets 5-8'),
  );
  await expectAm(page, 2);
  // The requirements' twelve.
  expect(placesOf((await readNeck(page)).full)).toEqual(
    places([
      [5, 8],
      [5, 7],
      [5, 7],
      [5, 7],
      [5, 8],
      [5, 8],
    ]),
  );
  await timed(
    page,
    () => viewPart(page, 'Full neck').click(),
    () => expect(status(page)).toHaveText(''),
  );
  await expectFullNeck(page, AM);

  // No button asks to confirm either change.
  await expect(view(page).getByRole('button')).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(await readMark(page)).toBe('kept');
});

test('issue 13 AC2 AC5 AC7: the buttons walk the nine A minor pentatonic boxes and stop at both ends', async ({
  page,
}, testInfo) => {
  await openBox(page, testInfo);
  await startTimer(page);
  await expectAm(page, 2);

  const step = async (button: Locator, index: number) => {
    await test.step(amText(index), async () => {
      await timed(
        page,
        () => button.click(),
        () => expect(status(page)).toHaveText(amText(index)),
      );
      await expectAm(page, index);
      await expectAvailable(lower(page), index > 0);
      await expectAvailable(higher(page), index < AM_BOXES.length - 1);
      await expect(button).toBeFocused();
    });
  };
  await step(higher(page), 3);
  await step(lower(page), 2);
  await step(lower(page), 1);
  await step(lower(page), 0);

  // At the lowest box: choosing "Lower" by mouse and by both keys does nothing, and keeps focus.
  // The mouse goes there itself, as Playwright's click waits for an aria-disabled button.
  const press = async (button: Locator, index: number) => {
    await startListening(page);
    const box = (await button.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expect(button).toBeFocused();
    await expectAm(page, index);
    expect(await heard(page)).toEqual([]);
  };
  await press(lower(page), 0);

  for (let index = 1; index < AM_BOXES.length; index += 1) await step(higher(page), index);
  await press(higher(page), AM_BOXES.length - 1);
  // Positive control: the same clicks do act away from the end.
  await step(lower(page), AM_BOXES.length - 2);
});

test('issue 13 AC3: the A natural minor and A blues boxes have the listed dots', async ({
  page,
}, testInfo) => {
  await openBox(page, testInfo, 'A', 'A Natural minor (Aeolian)');
  await expectBox(page, 'A Natural minor (Aeolian)', 5, 'Position 1 (E shape), frets 4-8');
  const natural = (await readNeck(page)).full;
  expect(natural).toHaveLength(17);
  expect(placesOf(natural)).toEqual(
    places([
      [5, 7, 8],
      [5, 7, 8],
      [5, 7],
      [4, 5, 7],
      [5, 6, 8],
      [5, 7, 8],
    ]),
  );

  await picker(page).selectOption({ label: 'A Blues' });
  await expectBox(page, 'A Blues', 5, 'Position 1 (E shape), frets 4-8');
  const blues = (await readNeck(page)).full;
  expect(blues).toHaveLength(14);
  expect(blues.filter((dot) => dot.includes(' Eb'))).toEqual(['2 4 Eb', '5 6 Eb']);
});

/** Semitones above the root, and whether the third is minor, by the scale's name in the picker. */
const INTERVALS: Record<string, number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  'Natural minor (Aeolian)': [0, 2, 3, 5, 7, 8, 10],
  'Harmonic minor': [0, 2, 3, 5, 7, 8, 11],
  'Melodic minor': [0, 2, 3, 5, 7, 9, 11],
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  Blues: [0, 3, 5, 6, 7, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

// A sharp minor key and a flat major key: between them every scale the picker offers.
for (const { tonic, mode, pitch } of [
  { tonic: 'F#', mode: 'minor', pitch: 6 },
  { tonic: 'Eb', mode: 'major', pitch: 3 },
]) {
  test(`issue 13 AC3 AC5: every box of every scale of ${tonic} ${mode} follows the rule, positions 1 to 5 in turn`, async ({
    page,
  }, testInfo) => {
    test.slow();
    const folder = writeTracks(testInfo, [['song', tonic, mode]]);
    await page.goto(practiceUrl(`${folder.name}/song.mp3`));
    await audioReady(page);
    await viewPart(page, 'One position').click();
    const offered = await picker(page).locator('option').allTextContents();

    for (const option of offered) {
      await test.step(option, async () => {
        await picker(page).selectOption({ label: option });
        const chosen = (await picker(page).locator('option:checked').textContent())!;
        const intervals = INTERVALS[chosen.slice(tonic.length + 1)];
        const anchors = intervals.includes(3) ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
        const pitches = intervals.map((interval) => (pitch + interval) % 12);
        /** The fret of string 6 (E) that anchors position n, in the lowest octave. */
        const lowest = (position: number) => (pitch + anchors[position - 1] - 4 + 24) % 12;

        /** The box on show, checked against the rule; returns its anchor and position. */
        const shown = async () => {
          const text = (await status(page).textContent())!;
          const [, position, shape, first, last] =
            /^Position ([1-5]) \(([A-G]) shape\), frets (\d+)-(\d+)$/
              .exec(text)!
              .map((part, index) => (index === 2 ? part : Number(part))) as [
              unknown,
              number,
              string,
              number,
              number,
            ];
          // AC23: 1 E, 2 D, 3 C, 4 A, 5 G.
          expect(shape, text).toBe(['E', 'D', 'C', 'A', 'G'][position - 1]);
          const dots = await readNeck(page);
          const all = [...dots.full, ...dots.faded];
          expect(placesOf(all)).toEqual(
            placesOf(
              scaleDots(
                pitches.map(() => '-'),
                pitches,
              ),
            ),
          );
          const anchor = [lowest(position), lowest(position) + 12, lowest(position) + 24].find(
            (candidate) => split(all, candidate).full.join() === dots.full.join(),
          );
          expect(anchor, `an anchor for ${text}`).toBeDefined();
          const frets = dots.full.map((dot) => Number(dot.split(' ')[1]));
          expect([Math.min(...frets), Math.max(...frets)]).toEqual([first, last]);
          return { position, anchor: anchor! };
        };
        const unavailable = async (button: Locator) =>
          (await button.getAttribute('aria-disabled')) === 'true';

        // Position 1 first, at its lowest place that fits.
        const initial = await shown();
        expect(initial.position).toBe(1);
        while (!(await unavailable(lower(page)))) await lower(page).click();
        let previous = await shown();
        const found = [previous];
        while (!(await unavailable(higher(page)))) {
          await higher(page).click();
          const next = await shown();
          // Nothing skipped: the next position, anchored on the next note of the five.
          expect(next.position).toBe((previous.position % 5) + 1);
          expect(next.anchor - previous.anchor).toBe(
            (lowest(next.position) - lowest(previous.position) + 12) % 12,
          );
          found.push(next);
          previous = next;
        }
        expect(initial.anchor).toBe(found.find((box) => box.position === 1)!.anchor);

        // Nothing left out at either end: the box beyond has a note below the nut or past the
        // last fret, on the string that would play it.
        const offNeck = (anchor: number) =>
          OPEN_PITCHES.some((open, index) =>
            range(anchor - 1, anchor + (index === 2 ? 2 : 3)).some(
              (fret) => (fret < 0 || fret > FRETS) && pitches.includes((open + fret + 120) % 12),
            ),
          );
        const below = (found[0].position + 3) % 5;
        const gap = (lowest(found[0].position) - lowest(below + 1) + 12) % 12;
        expect(offNeck(found[0].anchor - gap), 'box below the first').toBe(true);
        const above = previous.position % 5;
        const rise = (lowest(above + 1) - lowest(previous.position) + 12) % 12;
        expect(offNeck(previous.anchor + rise), 'box above the last').toBe(true);
      });
    }
  });
}

test('issue 13 AC4 AC8 AC10: one position keeps the neck, labels, root and dot shapes, and comes back as left', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', AM);
  await labels(page).getByText('Degrees', { exact: true }).click();
  /** Every part of the neck and each dot's place, shape, paint and label; strength left out. */
  const drawing = () =>
    neck(page).evaluate((svg) => {
      const origin = svg.parentElement!.getBoundingClientRect();
      return Array.from(
        svg.parentElement!.querySelectorAll('svg, rect, circle, line, text'),
        (element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return [
            element.tagName,
            x - origin.x,
            y - origin.y,
            width,
            height,
            element.getAttribute('rx'),
            style.fill,
            style.stroke,
            style.strokeWidth,
            element.tagName === 'text' ? element.textContent : '',
          ].join(' ');
        },
      );
    });
  const place = () =>
    page.evaluate(() => {
      const { x, y, width, height } = document
        .querySelector('.fretboard-scroll')!
        .getBoundingClientRect();
      return { x: x + scrollX, y: y + scrollY, width, height };
    });
  for (const width of [1024, 360]) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await viewPart(page, 'Full neck').click();
      await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
      const before = { drawing: await drawing(), place: await place() };
      await viewPart(page, 'One position').click();
      await expect(status(page)).toHaveText('Position 1 (E shape), frets 5-8');
      await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
      expect({ drawing: await drawing(), place: await place() }).toEqual(before);
    });
  }
  await page.setViewportSize({ width: 1024, height: 900 });

  // Away from position 1, to the full neck and back.
  await higher(page).click();
  await higher(page).click();
  await expect(status(page)).toHaveText(amText(4));
  const kept = await readNeck(page);
  // Degrees are on, so the dots read "1 b3 4 5 b7".
  expect(kept).toEqual(split(scaleDots(['1', 'b3', '4', '5', 'b7'], NOTES[AM][1]), 10));
  await viewPart(page, 'Full neck').click();
  await expect(neck(page)).not.toHaveAccessibleName(/Position/);
  await expect(picker(page).locator('option:checked')).toHaveText(AM);
  await expect(page.getByRole('radio', { name: 'Degrees' })).toBeChecked();
  await expect(neck(page)).toHaveAccessibleName(/A Minor pentatonic degrees: 1, b3, 4, 5, b7/);
  await viewPart(page, 'One position').click();
  await expect(status(page)).toHaveText(amText(4));
  expect(await readNeck(page)).toEqual(kept);
  await expect(picker(page).locator('option:checked')).toHaveText(AM);
  await expect(page.getByRole('radio', { name: 'Degrees' })).toBeChecked();
});

/** Pictures until two in a row agree: Chromium now and then draws one edge pixel differently. */
async function stablePicture(page: Page) {
  let picture = await neck(page).screenshot();
  await expect(async () => {
    const previous = picture;
    picture = await neck(page).screenshot();
    expect((await changedPlaces(page, previous, picture)).length).toBe(0);
  }).toPass({ intervals: [0], timeout: 5000 });
  return picture;
}

/** The pixels differing by more than the 24 steps Chromium may vary a line's edge by. */
const changedPlaces = (page: Page, first: Buffer, second: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      const places: [number, number][] = [];
      for (let at = 0; at < a.data.length; at += 4) {
        if ([0, 1, 2].some((c) => Math.abs(a.data[at + c] - b.data[at + c]) > 24)) {
          places.push([(at / 4) % a.width, Math.floor(at / 4 / a.width)]);
        }
      }
      return places;
    },
    [first.toString('base64'), second.toString('base64')],
  );

/** Each dot's centre, shape and strength, from the picture's top left corner. */
const dotPlaces = (page: Page) =>
  neck(page).evaluate((svg) => {
    const origin = svg.getBoundingClientRect();
    return Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
      const shape = note.querySelector('rect, circle')!;
      const { left, top, width, height } = shape.getBoundingClientRect();
      return {
        x: left + width / 2 - origin.left,
        y: top + height / 2 - origin.top,
        root: shape.tagName === 'rect',
        faded: note.classList.contains('faded'),
      };
    });
  });

test('issue 13 AC8: the painted neck differs only in the outside dots, drawn at 35% strength', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await openTrack(page, testInfo, 'A', AM);
  await page.addStyleTag({ content: '* { transition: none !important }' });
  await neck(page).scrollIntoViewIfNeeded();
  const full = await stablePicture(page);
  await viewPart(page, 'One position').click();
  await expect(status(page)).toHaveText('Position 1 (E shape), frets 5-8');
  await neck(page).scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const boxed = await stablePicture(page);
  await neck(page).screenshot({ path: testInfo.outputPath('box-1024.png') });

  const dots = await dotPlaces(page);
  // By the fret rule, not by the class: the 12 of position 1 keep their strength.
  const read = await readNeck(page);
  expect(read).toEqual(split(allDots(AM), 5));
  const outside = read.faded.length;
  const changed = await changedPlaces(page, full, boxed);
  const within = (x: number, y: number, dot: { x: number; y: number }) =>
    Math.abs(x + 0.5 - dot.x) <= 12 && Math.abs(y + 0.5 - dot.y) <= 12;
  expect(changed.filter(([x, y]) => !dots.some((dot) => dot.faded && within(x, y, dot)))).toEqual(
    [],
  );
  expect(dots.filter((dot) => dot.faded)).toHaveLength(outside);
  for (const dot of dots.filter((candidate) => candidate.faded)) {
    expect(changed.some(([x, y]) => within(x, y, dot))).toBe(true);
  }

  // The colour 8 px above each dot's centre: clear of its label and of the string.
  const colours = await page.evaluate(
    async ({ png, dots }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      return dots.map((dot) => [
        ...context.getImageData(Math.floor(dot.x), Math.floor(dot.y - 8), 1, 1).data.slice(0, 3),
      ]);
    },
    { png: boxed.toString('base64'), dots },
  );
  // Note and root colours over the neck's #241c19.
  const behind = [36, 28, 25];
  dots.forEach((dot, index) => {
    const own = dot.root ? [242, 169, 59] : [244, 240, 234];
    const strength = dot.faded ? 0.35 : 1;
    own.forEach((channel, c) => {
      const expected = behind[c] + (channel - behind[c]) * strength;
      expect(Math.abs(colours[index][c] - expected), `dot ${index}`).toBeLessThanOrEqual(3);
    });
  });
});

test('issue 13 AC6: E minor pentatonic starts at the nut with its open notes, and again at fret 12', async ({
  page,
}, testInfo) => {
  await openBox(page, testInfo, 'E', 'E Minor pentatonic');
  await expectBox(page, 'E Minor pentatonic', 0, 'Position 1 (E shape), frets 0-3');
  await expectAvailable(lower(page), false);
  const open = (await readNeck(page)).full.filter((dot) => dot.split(' ')[1] === '0');
  expect(open).toEqual(['1 0 E root', '2 0 B', '3 0 G', '4 0 D', '5 0 A', '6 0 E root']);
  for (let press = 0; press < 5; press += 1) await higher(page).click();
  await expectBox(page, 'E Minor pentatonic', 12, 'Position 1 (E shape), frets 12-15');
});

test('issue 13 AC9: another scale, or a track opened, shows its position 1 at the lowest place that fits', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['one', 'A', 'minor'],
    ['two', 'E', 'minor'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await trackLink(page, 'one').click();
  await picker(page).selectOption({ label: AM });
  await viewPart(page, 'One position').click();
  await higher(page).click();
  await higher(page).click();
  await expect(status(page)).toHaveText(amText(4));

  await picker(page).selectOption({ label: 'A Blues' });
  await expect(viewRadio(page, 'One position')).toBeChecked();
  await expectBox(page, 'A Blues', 5, 'Position 1 (E shape), frets 4-8');
  // And back: the box chosen before is not remembered.
  await picker(page).selectOption({ label: AM });
  await expectAm(page, 2);

  // A box at 9 to 13, whose anchor the E natural minor track also has, as its position 5.
  await higher(page).click();
  await higher(page).click();
  await expect(status(page)).toHaveText(amText(4));
  await nav(page, 'Library').click();
  await trackLink(page, 'two').click();
  // E natural minor at the nut would need F# below it, so position 1 is at 11 to 15.
  await expectBox(page, 'E Natural minor (Aeolian)', 12, 'Position 1 (E shape), frets 11-15');
  await picker(page).selectOption({ label: 'E Minor pentatonic' });
  await expectBox(page, 'E Minor pentatonic', 0, 'Position 1 (E shape), frets 0-3');
});

test('issue 13 AC11: a first visit and a reload show the full neck', async ({ page }, testInfo) => {
  await openTrack(page, testInfo, 'A', AM);
  await expectFullNeck(page, AM);
  await viewPart(page, 'One position').click();
  await higher(page).click();
  await expectAm(page, 3);

  await page.reload();

  await expectFullNeck(page, 'A Natural minor (Aeolian)');
});

test('issue 13 AC12: one position stays on across leaving Practice and opening another track', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['one', 'A', 'minor'],
    ['two', 'E', 'minor'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await mark(page);
  await trackLink(page, 'one').click();
  await viewPart(page, 'One position').click();
  await higher(page).click();
  await expect(status(page)).toHaveText('Position 2 (D shape), frets 7-10');

  for (const elsewhere of ['Library', 'Review']) {
    await test.step(`through ${elsewhere}`, async () => {
      await nav(page, elsewhere).click();
      await nav(page, 'Practice').click();
      await expect(viewRadio(page, 'One position')).toBeChecked();
      await expectBox(page, 'A Natural minor (Aeolian)', 5, 'Position 1 (E shape), frets 4-8');
    });
  }
  await nav(page, 'Library').click();
  await trackLink(page, 'two').click();
  await expect(viewRadio(page, 'One position')).toBeChecked();
  await expectBox(page, 'E Natural minor (Aeolian)', 12, 'Position 1 (E shape), frets 11-15');
  expect(await readMark(page)).toBe('kept');
});

test('issue 13 AC13: no position controls on the full neck, and nothing of the view without a usable track', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['good', 'A', 'minor']]);
  folder.write('bare.mp3');
  folder.write('broken.mp3');
  folder.write('broken.json', '{ not json');
  const noControls = async () => {
    await expect(lower(page)).toHaveCount(0);
    await expect(higher(page)).toHaveCount(0);
    await expect(page.getByText(/Position \d/)).toHaveCount(0);
  };
  const noToggle = async () => {
    await noControls();
    await expect(view(page)).toHaveCount(0);
    await expect(page.getByText('One position', { exact: true })).toHaveCount(0);
  };
  await page.goto(practiceUrl(`${folder.name}/good.mp3`));
  await expect(view(page)).toBeVisible();
  await noControls();
  // Positive control, and box mode is what the unusable states are then met in.
  await viewPart(page, 'One position').click();
  await expect(higher(page)).toBeVisible();
  await expect(page.getByText(/Position \d/)).toBeVisible();
  await viewPart(page, 'Full neck').click();
  await noControls();
  await viewPart(page, 'One position').click();

  /** Without a reload, which would put the full neck back. */
  const visit = (url: string) =>
    page.evaluate((to) => {
      history.pushState(null, '', to);
      dispatchEvent(new PopStateEvent('popstate'));
    }, url);
  for (const [state, url, message] of [
    ['none selected', '/practice', /^No track is selected/],
    ['not found', practiceUrl(`${folder.name}/absent.mp3`), /could not be found/],
    ['missing sidecar', practiceUrl(`${folder.name}/bare.mp3`), /cannot be opened/],
    ['broken sidecar', practiceUrl(`${folder.name}/broken.mp3`), /cannot be opened/],
  ] as const) {
    await test.step(state, async () => {
      await visit(url);
      await expect(page.getByText(message)).toBeVisible();
      await noToggle();
    });
  }
  await test.step('loading, then failed, then usable', async () => {
    expectedErrors.push(/net::ERR_FAILED/);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/tracks*', async (route) => {
      await held;
      await route.abort('failed');
    });
    await nav(page, 'Review').click();
    await visit(practiceUrl(`${folder.name}/good.mp3`));
    await expect(status(page)).toHaveText('Loading the track...');
    await noToggle();
    release();
    await expect(page.getByRole('alert')).toHaveText('The track could not be loaded.');
    await noToggle();
    await page.unroute('**/api/tracks*');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(viewRadio(page, 'One position')).toBeChecked();
    await expect(higher(page)).toBeVisible();
  });
});

/**
 * Nothing of the box's frets, from the wire before the first to the wire of the last, is outside
 * the neck's scroll box. The open area starts at the edge of the drawing.
 */
async function expectWhollyInView(page: Page, first: number, last: number) {
  const { svg, box, nut, wires } = await measure(page);
  const ends = [nut, ...wires];
  const leftHanded = wires[0] < nut;
  const from = first === 0 ? (leftHanded ? svg.right : svg.left) : ends[first - 1];
  const to = ends[last];
  expect(Math.min(from, to), `frets ${first}-${last} left`).toBeGreaterThanOrEqual(box.left - 1);
  expect(Math.max(from, to), `frets ${first}-${last} right`).toBeLessThanOrEqual(box.right + 1);
}

/** Clicks a button that is already on screen, so that only the app can scroll anything. */
async function clickStill(page: Page, target: Locator) {
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test('issue 13 AC14: at 360 px the neck scrolls to the whole box shown, and the page does not', async ({
  page,
}, testInfo) => {
  // Short, so that the page itself could scroll.
  await page.setViewportSize({ width: 360, height: 520 });
  await openTrack(page, testInfo, 'C', 'C Blues');
  await viewPart(page, 'One position').scrollIntoViewIfNeeded();
  expect(await scrollLeft(page)).toBe(0);
  const pageY = () => page.evaluate(() => [scrollX, scrollY]);

  await test.step('shown: the first box is past the right edge', async () => {
    const before = await pageY();
    await clickStill(page, viewPart(page, 'One position'));
    await expect(status(page)).toHaveText('Position 1 (E shape), frets 7-11');
    await expectWhollyInView(page, 7, 11);
    expect(await scrollLeft(page)).toBeGreaterThan(0);
    expect(await pageY()).toEqual(before);
  });

  await higher(page).scrollIntoViewIfNeeded();
  let moved = 0;
  let stayed = 0;
  /** Each step shows the whole box, and scrolls only when some of it was out of view. */
  const walk = async (button: Locator) => {
    while ((await button.getAttribute('aria-disabled')) !== 'true') {
      const before = {
        page: await pageY(),
        neck: await measure(page),
        left: await scrollLeft(page),
      };
      const text = (await status(page).textContent())!;
      await clickStill(page, button);
      await expect(status(page)).not.toHaveText(text);
      const [, first, last] = /frets (\d+)-(\d+)/.exec((await status(page).textContent())!)!;
      await test.step(`frets ${first}-${last}`, async () => {
        await expectWhollyInView(page, Number(first), Number(last));
        const ends = [before.neck.nut, ...before.neck.wires];
        const wasIn =
          ends[Number(first) === 0 ? 0 : Number(first) - 1] >= before.neck.box.left &&
          ends[Number(last)] <= before.neck.box.right;
        const now = await scrollLeft(page);
        if (Number(first) > 0 && wasIn) {
          expect(now).toBe(before.left);
          stayed += 1;
        } else if (now !== before.left) moved += 1;
        expect(await pageY()).toEqual(before.page);
        expect(await pageOverflow(page)).toBe(0);
      });
    }
  };
  await walk(higher(page));
  await walk(lower(page));
  expect(moved).toBeGreaterThan(3);
  expect(stayed).toBeGreaterThan(0);

  await test.step('a label switch leaves a neck scrolled by hand where it is', async () => {
    await scrollBox(page).evaluate((box) => (box.scrollLeft = 300));
    await labels(page).getByText('Degrees', { exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Degrees' })).toBeChecked();
    expect(await scrollLeft(page)).toBe(300);
  });
  await test.step('another scale shows its position 1', async () => {
    await picker(page).selectOption({ label: 'C Natural minor (Aeolian)' });
    await expect(status(page)).toHaveText('Position 1 (E shape), frets 7-11');
    await expectWhollyInView(page, 7, 11);
  });
  await test.step('another scale whose box has the same frets is brought back too', async () => {
    await scrollBox(page).evaluate((box) => (box.scrollLeft = 300));
    const { wires, box } = await measure(page);
    expect(wires[5], 'fret 7 is out of view').toBeLessThan(box.left);
    await picker(page).selectOption({ label: 'C Blues' });
    await expect(status(page)).toHaveText('Position 1 (E shape), frets 7-11');
    await expectWhollyInView(page, 7, 11);
  });
  await test.step('shown again on return to Practice', async () => {
    await nav(page, 'Library').click();
    await nav(page, 'Practice').click();
    await expect(status(page)).toHaveText('Position 1 (E shape), frets 7-11');
    await expectWhollyInView(page, 7, 11);
  });
});

/** The outline a control, or the drawn part of a radio, shows. */
const outline = (target: Locator) =>
  target.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.outlineStyle === 'none'
      ? 'none'
      : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
  });

/** The ring is painted, not clipped away: amber on all four sides, outside the control. */
async function expectPaintedRing(page: Page, target: Locator) {
  expect(await outline(target)).toBe(RING);
  // The picture is of the window only, and the ring needs room around the control.
  await target.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const box = (await target.boundingBox())!;
  const picture = (await page.screenshot()).toString('base64');
  const painted = await page.evaluate(
    async ({ png, box }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const at = (x: number, y: number) =>
        context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3).join();
      const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      return [
        at(middle.x, box.y - 3.5),
        at(middle.x, box.y + box.height + 3.5),
        at(box.x - 3.5, middle.y),
        at(box.x + box.width + 3.5, middle.y),
      ];
    },
    { png: picture, box },
  );
  expect(painted).toEqual(Array(4).fill('255,193,99'));
}

for (const width of [1024, 360]) {
  test(`issue 13 AC15: at ${width} px the keyboard reaches and works the view toggle and both buttons, each outlined`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const folder = writeTracks(testInfo, [['song', 'A', 'minor']]);
    await page.goto(practiceUrl(`${folder.name}/song.mp3`));
    await audioReady(page);
    await picker(page).selectOption({ label: AM });
    await page.addStyleTag({ content: '* { transition: none !important }' });

    /** Tabs on until the target has focus. */
    const tabTo = async (target: Locator, key = 'Tab') => {
      for (let press = 0; press < 10; press += 1) {
        await page.keyboard.press(key);
        if (await target.evaluate((element) => element === document.activeElement)) break;
      }
      await expect(target).toBeFocused();
    };
    await picker(page).focus();
    await tabTo(viewRadio(page, 'Full neck'));
    await expectPaintedRing(page, viewPart(page, 'Full neck'));

    for (const [key, name] of [
      ['ArrowRight', 'One position'],
      ['ArrowLeft', 'Full neck'],
      ['ArrowDown', 'One position'],
      ['ArrowUp', 'Full neck'],
      ['ArrowRight', 'One position'],
    ] as const) {
      await page.keyboard.press(key);
      await expect(viewRadio(page, name)).toBeFocused();
      await expect(viewRadio(page, name)).toBeChecked();
      await expect(status(page)).toHaveText(name === 'Full neck' ? '' : amText(2));
      expect(await outline(viewPart(page, name))).toBe(RING);
    }

    await tabTo(lower(page));
    await expectPaintedRing(page, lower(page));
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText(amText(1));
    await page.keyboard.press('Space');
    await expect(status(page)).toHaveText(amText(0));
    // Now unavailable, and still focused and outlined.
    await expect(lower(page)).toBeFocused();
    await expectPaintedRing(page, lower(page));
    await page.keyboard.press('Tab');
    await expect(higher(page)).toBeFocused();
    await expectPaintedRing(page, higher(page));
    expect(await outline(lower(page))).toBe('none');
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText(amText(1));
    await page.keyboard.press('Space');
    await expect(status(page)).toHaveText(amText(2));
    await tabTo(viewRadio(page, 'One position'), 'Shift+Tab');
    await page.keyboard.press('ArrowLeft');
    await expect(viewRadio(page, 'Full neck')).toBeChecked();
  });
}

test('issue 13 AC16: a screen reader meets "View", both named buttons and one announcement per change', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', AM);
  const tree = async () => {
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    await cdp.detach();
    const shown = nodes.filter((node) => !node.ignored);
    const property = (node: (typeof nodes)[number], name: string) =>
      node.properties?.find((entry) => entry.name === name)?.value.value;
    const inside = (id: string): typeof nodes => {
      const node = nodes.find((candidate) => candidate.nodeId === id);
      return node ? [node, ...(node.childIds ?? []).flatMap(inside)] : [];
    };
    const group = shown.find(
      (node) => node.role?.value === 'radiogroup' && node.name?.value === 'View',
    )!;
    return {
      options: inside(group.nodeId)
        .filter((node) => !node.ignored && node.role?.value === 'radio')
        .map((node) => `${node.name?.value}: ${String(property(node, 'checked'))}`),
      buttons: shown
        .filter((node) => node.role?.value === 'button')
        .map((node) => String(node.name?.value)),
      live: shown.filter((node) => node.role?.value === 'status' || node.role?.value === 'alert')
        .length,
      neck: String(
        shown.find((node) => String(node.name?.value).startsWith('Guitar fretboard'))!.name!.value,
      ),
    };
  };
  const name = (text: string) =>
    `Guitar fretboard, 6 strings, 22 frets, right-handed, showing ${AM}: A, C, D, E, G; root A${text}`;
  expect(await tree()).toEqual({
    options: ['Full neck: true', 'One position: false'],
    buttons: ['Play', 'Stop'],
    live: 1,
    neck: name(''),
  });

  await startListening(page);
  const expectOnce = async (text: string) => {
    await expect(status(page)).toHaveText(text);
    await expect(neck(page)).toHaveAccessibleName(name(`. ${text}`));
    expect(await heard(page)).toEqual([text]);
  };
  await viewPart(page, 'One position').click();
  await expectOnce('Position 1 (E shape), frets 5-8');
  expect(await tree()).toEqual({
    options: ['Full neck: false', 'One position: true'],
    buttons: ['Play', 'Stop', 'Lower position', 'Higher position'],
    live: 1,
    neck: name('. Position 1 (E shape), frets 5-8'),
  });
  await higher(page).click();
  await expectOnce('Position 2 (D shape), frets 7-10');
  await lower(page).click();
  await expectOnce('Position 1 (E shape), frets 5-8');
  await clickFret(page, 14);
  await expectOnce('Position 4 (A shape), frets 12-15');
});

test('issue 13 AC20 AC21 AC22: clicking the neck shows the box nearest the fret, under a pointer', async ({
  page,
}, testInfo) => {
  await openBox(page, testInfo);
  await startTimer(page);
  await startListening(page);
  await expectAm(page, 2);
  expect(await pointerFrets(page)).toEqual(amClickable(2));

  const go = async (fret: number, index: number, between?: number) => {
    await test.step(`fret ${fret} to ${amText(index)}`, async () => {
      await heard(page);
      await neck(page).scrollIntoViewIfNeeded();
      await timed(
        page,
        () => clickFret(page, fret, between),
        () => expect(status(page)).toHaveText(amText(index)),
      );
      await expectAm(page, index);
      expect(await heard(page)).toEqual([amText(index)]);
    });
  };
  // The requirements' two, one through the lowest strings and one the highest.
  await go(14, 5, 5);
  await expect.poll(() => neck(page).evaluate((svg) => getComputedStyle(svg).cursor)).toBe('auto');
  await go(1, 0, 1);
  // Nearest middle, not always the lower box: 9-13 over 7-10, then 14-17 over 12-15.
  await go(10, 4);
  await go(15, 6);
  // A tie between 14-17 (position 5) and 17-20 from elsewhere goes to the lower.
  await go(1, 0);
  await go(17, 6);
  // 19-22 is nearer fret 20 than 17-20 is.
  await go(20, 8);
  // At the low end: fret 3 is nearer 2-5 than 0-3, and fret 2 nearer 0-3 than 2-5.
  await go(3, 1);
  await go(10, 4);
  await go(2, 0, 3);
  // The open area beyond the nut is fret 0.
  await go(6, 2);
  await go(0, 0);

  await test.step('within the current box, and on the fret numbers, nothing changes', async () => {
    await go(6, 2);
    expect(await pointerFrets(page)).toEqual(amClickable(2));
    await heard(page);
    for (const fret of [5, 6, 7, 8]) await clickFret(page, fret);
    const { x } = await fretPoint(page, 15);
    const numbers = (await page.locator('.fretboard-numbers').boundingBox())!;
    await page.mouse.click(x, numbers.y + numbers.height / 2);
    await expectAm(page, 2);
    expect(await heard(page)).toEqual([]);
  });

  await test.step('the cursor follows a change made without moving the pointer', async () => {
    const { x, y } = await fretPoint(page, 14);
    const cursor = () => neck(page).evaluate((svg) => getComputedStyle(svg).cursor);
    await page.mouse.move(x, y);
    await expect.poll(cursor).toBe('pointer');
    await page.mouse.down();
    await page.mouse.up();
    await expect(status(page)).toHaveText(amText(5));
    await expect.poll(cursor).toBe('auto');
  });
});

test('issue 13 AC21 AC22: on the full neck the pointer and clicks do nothing', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', AM);
  await startListening(page);

  expect(await pointerFrets(page)).toEqual([]);
  for (const fret of [14, 1, 10]) await clickFret(page, fret);

  await expectFullNeck(page, AM);
  expect(await heard(page)).toEqual([]);
  // None was remembered: one position still opens at position 1.
  await viewPart(page, 'One position').click();
  await expectAm(page, 2);
  // Positive control: the same click now acts.
  await clickFret(page, 14);
  await expectAm(page, 5);
});

test('issue 13 AC21 AC22: a fret in no box does nothing and shows no pointer', async ({
  page,
}, testInfo) => {
  // E natural minor has no whole box below fret 2.
  await openBox(page, testInfo, 'E', 'E Natural minor (Aeolian)');
  await expectBox(page, 'E Natural minor (Aeolian)', 12, 'Position 1 (E shape), frets 11-15');
  expect(await pointerFrets(page)).toEqual([...range(2, 10), ...range(16, 22)]);
  await clickFret(page, 0);
  await clickFret(page, 1);
  await expectBox(page, 'E Natural minor (Aeolian)', 12, 'Position 1 (E shape), frets 11-15');
  await clickFret(page, 2);
  await expect(status(page)).toHaveText('Position 2 (D shape), frets 2-5');
});

test('issue 13 AC20 AC22: a neck scrolled sideways takes clicks where they land', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await openBox(page, testInfo);
  await neck(page).scrollIntoViewIfNeeded();
  /** Scrolls until the fret's column is in the middle of the box. */
  const scrollTo = async (fret: number) => {
    const { x } = await fretPoint(page, fret);
    await scrollBox(page).evaluate((box, at) => {
      const rect = box.getBoundingClientRect();
      box.scrollLeft += at - (rect.left + rect.width / 2);
    }, x);
  };
  await scrollTo(14);
  expect(await scrollLeft(page)).toBeGreaterThan(100);
  const { x, y } = await fretPoint(page, 14);
  await page.mouse.move(x, y);
  const cursor = () => neck(page).evaluate((svg) => getComputedStyle(svg).cursor);
  await expect.poll(cursor).toBe('pointer');
  // Scrolled under a pointer that stays put: fret 14's place now holds a fret of position 1.
  const under = await fretPoint(page, 6);
  const here = await fretPoint(page, 14);
  await scrollBox(page).evaluate((box, by) => (box.scrollLeft -= by), here.x - under.x);
  await expect.poll(cursor).toBe('auto');
  await scrollTo(14);
  await expect.poll(cursor).toBe('pointer');
  const at = await fretPoint(page, 14);
  await page.mouse.click(at.x, at.y);
  await expectAm(page, 5);
});

/** Draws the box view of a fretboard the app has no control for. Dev server only. */
async function showBoxes(
  page: Page,
  props: {
    letter: 'A' | 'E';
    scaleId: string;
    fretCount: number;
    orientation: 'right-handed' | 'left-handed';
  },
) {
  await page.evaluate(async ({ letter, scaleId, fretCount, orientation }) => {
    const paths = [
      '/e2e/fretboardHarness.tsx',
      '/src/lib/boxes.ts',
      '/src/lib/theory/scale.ts',
    ] as const;
    const harness: typeof import('./fretboardHarness') = await import(/* @vite-ignore */ paths[0]);
    const boxes: typeof import('../src/lib/boxes') = await import(/* @vite-ignore */ paths[1]);
    const { SCALES }: typeof import('../src/lib/theory/scale') = await import(
      /* @vite-ignore */ paths[2]
    );
    const selection = {
      root: { letter, alter: 0 as const },
      scale: SCALES.find((scale) => scale.id === scaleId)!,
    };
    const set = boxes.positionBoxes(selection, fretCount)!;
    const show = (box: typeof set.initial) =>
      harness.showFretboard({
        selection,
        fretCount,
        orientation,
        box,
        boxAt: (fret) => boxes.boxAtFret(set.boxes, box, fret),
        onSelectBox: show,
      });
    // Stands in for the position buttons, which are the Practice view's.
    Object.assign(window, { showBox: (index: number) => show(set.boxes[index]) });
    show(set.initial);
  }, props);
  await expect(neck(page)).toBeVisible();
}

const showBox = (page: Page, index: number) =>
  page.evaluate(
    (at) => (window as unknown as { showBox: (index: number) => void }).showBox(at),
    index,
  );

async function openHarness(page: Page, testInfo: TestInfo) {
  test.skip(
    testInfo.project.name !== 'chromium-dev',
    'imports the harness from the dev server, which the built app does not serve',
  );
  await page.goto('/practice');
  await expect(page.getByText('No track is selected.')).toBeVisible();
}

const nameEnds = (page: Page, text: string) =>
  expect(neck(page)).toHaveAccessibleName(new RegExp(`root \\S+\\. ${literal(text)}$`));

test('issue 13 AC17 AC20 AC22: a left-handed box is mirrored, rises towards higher frets and takes clicks', async ({
  page,
}, testInfo) => {
  await openHarness(page, testInfo);
  await page.setViewportSize({ width: 1024, height: 900 });
  const am = { letter: 'A', scaleId: 'minor-pentatonic', fretCount: FRETS } as const;
  /** How far from the nut the full dots' centres lie, and on which side. */
  const fromNut = async () => {
    const { nut } = await measure(page);
    const xs = await neck(page)
      .locator('.fretboard-note:not(.faded) > :is(circle, rect)')
      .evaluateAll((shapes) =>
        shapes.map((shape) => {
          const { left, width } = shape.getBoundingClientRect();
          return left + width / 2;
        }),
      );
    return xs.map((x) => x - nut).sort((a, b) => a - b);
  };
  await showBoxes(page, { ...am, orientation: 'right-handed' });
  const right = await fromNut();
  await showBoxes(page, { ...am, orientation: 'left-handed' });
  await expect(neck(page)).toHaveAccessibleName(/left-handed.*Position 1 \(E shape\), frets 5-8$/);
  expect(await readNeck(page)).toEqual(split(allDots(AM), 5));
  const left = await fromNut();
  expect(left).toHaveLength(12);
  left.reverse().forEach((x, index) => expect(Math.abs(x + right[index])).toBeLessThanOrEqual(1));

  // The box above is drawn further to the left, away from the nut.
  await showBox(page, 3);
  await nameEnds(page, amText(3));
  expect(await readNeck(page)).toEqual(split(allDots(AM), 8));
  const above = await fromNut();
  expect(Math.max(...above)).toBeLessThan(0);
  expect(Math.min(...above)).toBeLessThan(Math.min(...right.map((x) => -x)));

  await showBox(page, 2);
  await nameEnds(page, amText(2));
  expect(await pointerFrets(page)).toEqual(amClickable(2));
  for (const [fret, index] of [
    [14, 5],
    [1, 0],
    [17, 6],
    [0, 0],
  ] as const) {
    await clickFret(page, fret);
    await nameEnds(page, amText(index));
    expect(await readNeck(page)).toEqual(split(allDots(AM), AM_BOXES[index][3]));
  }
});

test('issue 13 AC14 AC17: a left-handed neck at 360 px scrolls to the whole box, and the page does not', async ({
  page,
}, testInfo) => {
  await openHarness(page, testInfo);
  await page.setViewportSize({ width: 360, height: 300 });
  await showBoxes(page, {
    letter: 'A',
    scaleId: 'minor-pentatonic',
    fretCount: FRETS,
    orientation: 'left-handed',
  });
  // At the top of a page that can still scroll, so that a scroll of the page would show.
  await page.evaluate(() => scrollTo(0, 0));
  const room = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(room).toBeGreaterThan(100);
  const pageY = 0;
  const lefts = new Set<number>();

  // Up the neck, down again, and from one end to the other.
  for (const index of [2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0, 8, 0]) {
    await showBox(page, index);
    await nameEnds(page, amText(index));
    await expectWhollyInView(page, AM_BOXES[index][1], AM_BOXES[index][2]);
    lefts.add(Math.round(await scrollLeft(page)));
    expect(await page.evaluate(() => scrollY)).toBe(pageY);
    expect(await pageOverflow(page)).toBe(0);
  }
  expect(lefts.size).toBeGreaterThan(3);
});

test('issue 13 AC18: on a neck too short for any box, position 1 notes that exist are at full strength', async ({
  page,
}, testInfo) => {
  await openHarness(page, testInfo);
  await showBoxes(page, {
    letter: 'E',
    scaleId: 'major',
    fretCount: 4,
    orientation: 'right-handed',
  });

  const all = scaleDots(['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'], [4, 6, 8, 9, 11, 1, 3], 4);
  // E major position 1 is anchored on the open E: a-1 is off the neck, so 0 to 3 are left.
  expect(split(all, 0).faded.length).toBeGreaterThan(0);
  expect(await readNeck(page)).toEqual(split(all, 0));
  await nameEnds(page, 'Position 1 (E shape), frets 0-2');

  // A major: position 1 is anchored on fret 5, past the end, so only its fret 4 is on the neck.
  await showBoxes(page, {
    letter: 'A',
    scaleId: 'major',
    fretCount: 4,
    orientation: 'right-handed',
  });
  const major = scaleDots(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#'], [9, 11, 1, 2, 4, 6, 8], 4);
  await nameEnds(page, 'Position 1 (E shape), fret 4');
  expect(await readNeck(page)).toEqual(split(major, 5));
});

/** WCAG 2 contrast between the commonest colour in a picture of `clip` and its strongest other. */
async function paintedContrast(page: Page, target: Locator, insetX = 0, insetY = 0) {
  // The picture is of the window only. Nothing moves when the target is already in it.
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const clip = {
    x: box.x + insetX,
    y: box.y + insetY,
    width: box.width - 2 * insetX,
    height: box.height - 2 * insetY,
  };
  const data = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const counts = new Map<string, number>();
    for (let at = 0; at < pixels.length; at += 4) {
      const colour = pixels.slice(at, at + 3).join();
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
    }
    const background = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const behind = luminance(background.split(',').map(Number));
    return Math.max(
      ...[...counts.keys()].map((colour) => {
        const front = luminance(colour.split(',').map(Number));
        return (Math.max(front, behind) + 0.05) / (Math.min(front, behind) + 0.05);
      }),
    );
  }, data);
}

/** For each full-strength dot in view, the contrast of its label as painted against the dot. */
async function fullLabelContrasts(page: Page) {
  const dots = await neck(page).evaluate((svg) => {
    const view = svg.parentElement!.getBoundingClientRect();
    return Array.from(
      svg.querySelectorAll('.fretboard-note:not(.faded) > :is(circle, rect)'),
      (shape) => {
        const { left, right, top, width, height } = shape.getBoundingClientRect();
        return {
          x: left + width / 2,
          y: top + height / 2,
          inView: left >= view.left && right <= view.right,
        };
      },
    ).filter((dot) => dot.inView);
  });
  const before = await page.screenshot();
  const style = await page.addStyleTag({ content: '.fretboard-note text { visibility: hidden }' });
  const after = await page.screenshot();
  await style.evaluate((element) => (element as Element).remove());
  return page.evaluate(
    async ({ pictures, dots }) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      const luminance = (data: Uint8ClampedArray, at: number) => {
        const [r, g, bl] = [0, 1, 2].map((channel) => {
          const value = data[at + channel] / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      };
      return dots.map((dot) => {
        let ratio = 1;
        for (let y = Math.floor(dot.y) - 7; y <= dot.y + 7; y += 1) {
          for (let x = Math.floor(dot.x) - 8; x <= dot.x + 8; x += 1) {
            const at = (y * a.width + x) * 4;
            const [dark, light] = [luminance(a.data, at), luminance(b.data, at)].sort(
              (m, n) => m - n,
            );
            ratio = Math.max(ratio, (light + 0.05) / (dark + 0.05));
          }
        }
        return ratio;
      });
    },
    { pictures: [before.toString('base64'), after.toString('base64')], dots },
  );
}

test('issue 13 AC19: from 360 to 1920 px the controls fit and read, and changing box leaves the neck put', async ({
  page,
}, testInfo) => {
  test.slow();
  await openBox(page, testInfo, 'A', 'A Blues');
  await page.addStyleTag({ content: '* { transition: none !important }' });
  const place = () =>
    page.evaluate(() => {
      const box = document.querySelector('.fretboard-scroll')!.getBoundingClientRect();
      return { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height };
    });
  const caption = view(page).getByText('View', { exact: true });

  for (const width of WIDTHS) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await picker(page).selectOption({ label: 'A Minor pentatonic' });
      await picker(page).selectOption({ label: 'A Blues' });
      await higher(page).scrollIntoViewIfNeeded();
      expect(await pageOverflow(page)).toBe(0);

      const panel = (await page.locator('.panel').boundingBox())!;
      const parts = [
        caption,
        viewPart(page, 'Full neck'),
        viewPart(page, 'One position'),
        lower(page),
        status(page),
        higher(page),
      ];
      const boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (const part of parts) {
        const box = (await part.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(panel.x);
        expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
        // None of its text is cut off, and each is on one line.
        const { cut, lines } = await part.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element.firstChild!);
          return {
            cut: element.scrollWidth - element.clientWidth,
            lines: range.getClientRects().length,
          };
        });
        expect(cut).toBeLessThanOrEqual(0);
        expect(lines).toBe(1);
        boxes.push(box);
      }
      boxes.forEach((a, index) => {
        for (const b of boxes.slice(index + 1)) {
          const apart =
            a.x + a.width <= b.x + 0.5 ||
            b.x + b.width <= a.x + 0.5 ||
            a.y + a.height <= b.y + 0.5 ||
            b.y + b.height <= a.y + 0.5;
          expect(apart, `${JSON.stringify(a)} over ${JSON.stringify(b)}`).toBe(true);
        }
      });

      expect(await paintedContrast(page, caption)).toBeGreaterThanOrEqual(4.5);
      for (const current of ['Full neck', 'One position'] as const) {
        await viewPart(page, current).click();
        for (const hovered of [undefined, 'Full neck', 'One position'] as const) {
          if (hovered) await viewPart(page, hovered).hover();
          else await page.mouse.move(0, 0);
          for (const name of ['Full neck', 'One position'] as const) {
            const ratio = await paintedContrast(page, viewPart(page, name), 9, 4);
            const state = `${name}, ${current} current, ${hovered ?? 'nothing'} hovered`;
            expect(ratio, state).toBeGreaterThanOrEqual(4.5);
          }
        }
      }

      // The buttons and the text, available, unavailable and hovered.
      const read = async (state: string) => {
        for (const [name, target] of [
          ['Lower', lower(page)],
          ['text', status(page)],
          ['Higher', higher(page)],
        ] as const) {
          const inset = name === 'text' ? 0 : 9;
          const ratio = await paintedContrast(page, target, inset, name === 'text' ? 0 : 4);
          expect(ratio, `${name}, ${state}`).toBeGreaterThanOrEqual(4.5);
        }
      };
      await page.mouse.move(0, 0);
      await read('from position 1');
      await lower(page).hover();
      await read('Lower hovered');
      const before = await place();
      const texts = new Set<string>();
      for (const button of [lower(page), higher(page)]) {
        while ((await button.getAttribute('aria-disabled')) !== 'true') {
          await button.click();
          texts.add((await status(page).textContent())!);
          expect(await place()).toEqual(before);
        }
        await button.hover({ force: true });
        await read('at an end, hovered');
      }
      expect(texts.size).toBeGreaterThan(4);
      // And by a click on the neck.
      await page.mouse.move(0, 0);
      await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
      // Fret 3 of A blues is in the box at 2 to 6 alone.
      await clickFret(page, 3);
      await expect(status(page)).toHaveText('Position 5 (G shape), frets 2-6');
      expect(await place()).toEqual(before);

      const contrasts = await fullLabelContrasts(page);
      expect(contrasts.length).toBeGreaterThan(5);
      expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
      await page.screenshot({ path: testInfo.outputPath(`box-${width}.png`), fullPage: true });
    });
  }
});

for (const width of [1024, 360]) {
  test(`issue 13 AC23: at ${width} px each box names its shape and the buttons stay put`, async ({
    page,
  }, testInfo) => {
    await openBox(page, testInfo, 'A', AM);
    await page.setViewportSize({ width, height: 900 });
    await higher(page).scrollIntoViewIfNeeded();
    const places = () =>
      Promise.all(
        [lower(page), higher(page)].map((button) =>
          button.evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x: x + scrollX, y: y + scrollY, width, height };
          }),
        ),
      );
    while ((await lower(page).getAttribute('aria-disabled')) !== 'true') await lower(page).click();
    const before = await places();

    for (const text of [
      'Position 4 (A shape), frets 0-3',
      'Position 5 (G shape), frets 2-5',
      'Position 1 (E shape), frets 5-8',
      'Position 2 (D shape), frets 7-10',
      'Position 3 (C shape), frets 9-13',
      'Position 4 (A shape), frets 12-15',
      'Position 5 (G shape), frets 14-17',
      'Position 1 (E shape), frets 17-20',
      'Position 2 (D shape), frets 19-22',
    ]) {
      await expect(status(page)).toHaveText(text);
      await expect(neck(page)).toHaveAccessibleName(new RegExp(`${literal(text)}$`));
      expect(await places(), text).toEqual(before);
      // One line, inside the window.
      const lines = await status(page).evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element.firstChild!);
        return range.getClientRects().length;
      });
      expect(lines, text).toBe(1);
      expect(await pageOverflow(page)).toBe(0);
      // The last box is the highest: its button is unavailable.
      if (text !== 'Position 2 (D shape), frets 19-22') await higher(page).click();
    }
  });
}

test('issue 13 AC20 AC22: a fret column takes clicks to its edges, at any height and on a dot', async ({
  page,
}, testInfo) => {
  await openBox(page, testInfo);

  // Close to each wire of a column, not only its middle.
  for (const along of [0.1, 0.9]) {
    expect(await pointerFrets(page, along), `${along} along`).toEqual(amClickable(2));
  }

  /** From position 1 each time, so that the click has something to change. */
  const from = async (
    place: string,
    point: () => Promise<{ x: number; y: number }>,
    to: number,
  ) => {
    await test.step(place, async () => {
      await picker(page).selectOption({ label: 'A Blues' });
      await picker(page).selectOption({ label: AM });
      await expectAm(page, 2);
      await neck(page).scrollIntoViewIfNeeded();
      const { x, y } = await point();
      await page.mouse.click(x, y);
      await expectAm(page, to);
    });
  };
  const edge = (fret: number, side: 'top' | 'bottom') => async () => {
    const { x } = await fretPoint(page, fret);
    const { svg } = await measure(page);
    return { x, y: side === 'top' ? svg.top + 3 : svg.top + svg.height - 3 };
  };
  await from('above string 1', edge(14, 'top'), 5);
  await from('below string 6', edge(14, 'bottom'), 5);
  // String 3 at fret 14 is an A: a faded root dot.
  await from(
    'on a faded dot',
    async () => ({ x: (await fretPoint(page, 14)).x, y: (await measure(page)).strings[2] }),
    5,
  );
  await from('by the wire below fret 14', () => fretPoint(page, 14, 2, 0.05), 5);
  await from('by the wire above fret 14', () => fretPoint(page, 14, 2, 0.95), 5);
  await from('at the far edge of the open area', () => fretPoint(page, 0, 2, 0.05), 0);
});

test('issue 13 AC14 AC20: at 360 px a box chosen by a click is scrolled wholly into view', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await openBox(page, testInfo);
  await neck(page).scrollIntoViewIfNeeded();
  /** Scrolls by hand until the wire is at this side of the scroll box. */
  const putWire = async (wire: number, side: 'left' | 'right') => {
    const { nut, wires, box } = await measure(page);
    const at = [nut, ...wires][wire];
    await scrollBox(page).evaluate(
      (element, by) => (element.scrollLeft += by),
      side === 'left' ? at - box.left : at - box.right,
    );
  };
  /** Clicks a fret on show, whose box is partly out of view. */
  const click = async (fret: number, index: number) => {
    const { x, y } = await fretPoint(page, fret);
    const { box, nut, wires } = await measure(page);
    const ends = [nut, ...wires];
    const [, first, last] = AM_BOXES[index];
    expect(x).toBeGreaterThan(box.left);
    expect(x).toBeLessThan(box.right);
    expect(ends[first - 1] < box.left - 1 || ends[last] > box.right + 1).toBe(true);
    const pageY = await page.evaluate(() => scrollY);
    await page.mouse.click(x, y);
    await expectAm(page, index);
    await expectWhollyInView(page, first, last);
    expect(await page.evaluate(() => scrollY)).toBe(pageY);
    expect(await pageOverflow(page)).toBe(0);
  };
  // 12 to 15 runs past the right edge, and then past the left one.
  await putWire(13, 'right');
  await click(13, 5);
  await lower(page).click();
  await lower(page).click();
  await lower(page).click();
  await expectAm(page, 2);
  await neck(page).scrollIntoViewIfNeeded();
  await putWire(13, 'left');
  await click(14, 5);
});

test('issue 13 AC9 AC10 AC14: the box kept over the full neck comes back into view; a scale change there forgets it', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await openBox(page, testInfo);
  for (let press = 0; press < 3; press += 1) await higher(page).click();
  await expectAm(page, 5);
  await viewPart(page, 'Full neck').click();
  await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
  await viewPart(page, 'One position').click();
  await expectAm(page, 5);
  await expectWhollyInView(page, 12, 15);

  // Another scale chosen while the full neck shows, and the first one again.
  await viewPart(page, 'Full neck').click();
  await picker(page).selectOption({ label: 'A Blues' });
  await picker(page).selectOption({ label: AM });
  await viewPart(page, 'One position').click();
  await expectAm(page, 2);
});

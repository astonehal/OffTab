import { expect, test as base, type Page, type TestInfo } from '@playwright/test';
import type { ScaleSelection } from '../src/lib/fretboardNotes';
import { SCALES } from '../src/lib/theory/scale';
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

/** Semitones above C of each open string, string 1 (high E) first. */
const OPEN_PITCHES = [4, 11, 7, 2, 9, 4];
const PLAIN_NAME = 'Guitar fretboard, 6 strings, 22 frets, right-handed';
const WIDTHS = [1920, 1024, 800, 640, 480, 400, 360];
type Mode = 'names' | 'degrees';

/** Each scale's notes, degrees (AC2) and semitones above C, the root first. */
const SCALE_TABLE = {
  'C Major': ['C D E F G A B', '1 2 3 4 5 6 7', [0, 2, 4, 5, 7, 9, 11]],
  'C Blues': ['C Eb F Gb G Bb', '1 b3 4 b5 5 b7', [0, 3, 5, 6, 7, 10]],
  'C Lydian': ['C D E F# G A B', '1 2 3 #4 5 6 7', [0, 2, 4, 6, 7, 9, 11]],
  'C Phrygian': ['C Db Eb F G Ab Bb', '1 b2 b3 4 5 b6 b7', [0, 1, 3, 5, 7, 8, 10]],
  'Eb Major': ['Eb F G Ab Bb C D', '1 2 3 4 5 6 7', [3, 5, 7, 8, 10, 0, 2]],
  'A Natural minor (Aeolian)': ['A B C D E F G', '1 2 b3 4 5 b6 b7', [9, 11, 0, 2, 4, 5, 7]],
  'A Minor pentatonic': ['A C D E G', '1 b3 4 5 b7', [9, 0, 2, 4, 7]],
  'A Dorian': ['A B C D E F# G', '1 2 b3 4 5 6 b7', [9, 11, 0, 2, 4, 6, 7]],
} as const;
type ScaleName = keyof typeof SCALE_TABLE;

/** "string fret label", with " root" on a root dot; every place the notes are played. */
function expectedDots(scale: ScaleName, mode: Mode, fretCount = 22) {
  const [notes, degrees, pitches] = SCALE_TABLE[scale];
  const labels = (mode === 'names' ? notes : degrees).split(' ');
  const dots: string[] = [];
  OPEN_PITCHES.forEach((open, index) => {
    for (let fret = 0; fret <= fretCount; fret += 1) {
      const note = (pitches as readonly number[]).indexOf((open + fret) % 12);
      if (note >= 0) dots.push(`${index + 1} ${fret} ${labels[note]}${note === 0 ? ' root' : ''}`);
    }
  });
  return dots.sort();
}

function neckName(scale: ScaleName, mode: Mode) {
  const [notes, degrees] = SCALE_TABLE[scale];
  const root = notes.split(' ')[0];
  const listed = mode === 'names' ? notes : degrees;
  const heading = mode === 'names' ? scale : `${scale} degrees`;
  return `${PLAIN_NAME}, showing ${heading}: ${listed.split(' ').join(', ')}; root ${root}`;
}

const neck = (page: Page) => page.getByRole('img', { name: /^Guitar fretboard/ });
const scrollBox = (page: Page) => page.locator('.fretboard-scroll');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Scale' });
const chosen = (page: Page) => picker(page).locator('option:checked');
const toggle = (page: Page) => page.getByRole('radiogroup', { name: 'Labels' });
const radio = (page: Page, name: 'Note names' | 'Degrees') =>
  page.getByRole('radio', { name, exact: true });
/** The radios are 1 px and see-through: the player clicks the words. */
const part = (page: Page, name: 'Note names' | 'Degrees') =>
  toggle(page).getByText(name, { exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name });
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { marker: 'kept' }));
const readMark = (page: Page) => page.evaluate(() => (window as { marker?: string }).marker);
const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Each dot read from where it is drawn: its string by height and its fret by the wires. */
function readDots(page: Page) {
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
    return Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
      const shape = note.querySelector('rect, circle')!;
      const { x, y } = centre(shape);
      const string = strings.findIndex((candidate) => Math.abs(candidate - y) <= 1) + 1;
      const fret =
        (x - nut) * towards < 0 ? 0 : 1 + wires.filter((wire) => (x - wire) * towards > 0).length;
      const root = shape.tagName === 'rect' ? ' root' : '';
      return `${string} ${fret} ${note.querySelector('text')!.textContent}${root}`;
    }).sort();
  });
}

/** The neck shows exactly this scale in this mode, and the toggle says so. */
async function expectShown(page: Page, scale: ScaleName, mode: Mode) {
  await expect(chosen(page)).toHaveText(scale);
  await expect(radio(page, 'Note names')).toBeChecked({ checked: mode === 'names' });
  await expect(radio(page, 'Degrees')).toBeChecked({ checked: mode === 'degrees' });
  await expect(neck(page)).toHaveAccessibleName(neckName(scale, mode));
  expect(await readDots(page)).toEqual(expectedDots(scale, mode));
}

type TrackSpec = [name: string, tonic: string, mode: string];

function writeTracks(testInfo: TestInfo, tracks: TrackSpec[]) {
  const folder = trackFolder(testInfo);
  for (const [name, tonic, mode] of tracks) {
    folder.write(`${name}.mp3`);
    folder.write(`${name}.json`, sidecar(tonic, mode, 96));
  }
  return folder;
}

const trackLink = (page: Page, name: string) =>
  page.getByRole('link', { name: new RegExp(`\\b${name}\\.mp3`) });

/** Opens one track of the given key by clicking it in the Library. */
async function openTrack(page: Page, testInfo: TestInfo, tonic: string, mode: string) {
  const folder = writeTracks(testInfo, [['song', tonic, mode]]);
  await page.goto(libraryUrl(folder.name));
  await trackLink(page, 'song').click();
  await expect(neck(page)).toBeVisible();
  await audioReady(page);
  return folder;
}

/** Each dot's place, shape and paint, without its label. */
const dotShapes = (page: Page) =>
  neck(page).evaluate((svg) => {
    // Placed within the neck, as the page itself may scroll between readings.
    const origin = svg.getBoundingClientRect();
    return Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
      const shape = note.querySelector('rect, circle')!;
      const { x, y, width, height } = shape.getBoundingClientRect();
      const style = getComputedStyle(shape);
      return [
        shape.tagName,
        x - origin.x,
        y - origin.y,
        width,
        height,
        shape.getAttribute('rx'),
        style.fill,
        style.stroke,
        style.opacity,
        getComputedStyle(note.querySelector('text')!).fill,
      ].join(' ');
    });
  });

/** Pixels differing by more than the 24 steps Chromium may vary a line's edge by. */
const changedPixels = (page: Page, first: Buffer, second: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (a.length !== b.length) return Math.max(a.length, b.length);
      return a.filter((value, index) => Math.abs(value - b[index]) > 24).length;
    },
    [first.toString('base64'), second.toString('base64')],
  );

/**
 * A picture of the neck with its labels hidden: what is left is the neck and the dots. Pictures are
 * taken until two in a row agree: just after the neck changes, Chromium now and then draws one
 * pixel on a rounded corner differently, once. A change the app makes stays in every picture.
 */
async function unlabelledNeck(page: Page) {
  const style = await page.addStyleTag({
    content: '.fretboard-note text { visibility: hidden }',
  });
  let picture = await neck(page).screenshot();
  await expect(async () => {
    const previous = picture;
    picture = await neck(page).screenshot();
    expect(await changedPixels(page, previous, picture)).toBe(0);
  }).toPass({ intervals: [0], timeout: 5000 });
  await style.evaluate((element) => (element as Element).remove());
  return picture;
}

for (const { tonic, mode, scale } of [
  { tonic: 'C', mode: 'major', scale: 'C Major' },
  { tonic: 'C', mode: 'major', scale: 'C Blues' },
  { tonic: 'A', mode: 'minor', scale: 'A Minor pentatonic' },
] as const) {
  test(`issue 12 AC1: switching relabels the ${scale} dots within 100 ms and changes nothing else`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);
    await picker(page).selectOption({ label: scale });
    await expectShown(page, scale, 'names');
    await mark(page);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/|\.mp3|\.json/.test(request.url())) requests.push(request.url());
    });
    await expect(toggle(page).getByRole('button')).toHaveCount(0);
    // From the browser's own click until the last change to the neck, laid out. Arrow keys on a
    // radio click it too. Not to the next frame, which a loaded machine can hold back.
    await page.evaluate(() => {
      let started = 0;
      addEventListener('click', () => (started = performance.now()), true);
      const box = document.querySelector('.fretboard-scroll')!;
      new MutationObserver(() => {
        box.getBoundingClientRect();
        Object.assign(window, { took: performance.now() - started, from: started });
      }).observe(box, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
    });
    const shapes = await dotShapes(page);
    expect(shapes.length).toBeGreaterThan(0);
    const picture = await unlabelledNeck(page);

    for (const [name, shown] of [
      ['Degrees', 'degrees'],
      ['Note names', 'names'],
    ] as const) {
      await test.step(name, async () => {
        await page.evaluate(() => Object.assign(window, { took: undefined }));
        await part(page, name).click();
        await expectShown(page, scale, shown);
        const timing = await page.evaluate(() => {
          const { took, from } = window as { took?: number; from?: number };
          return { took, from };
        });
        expect(timing.from).toBeGreaterThan(0);
        expect(timing.took).toBeLessThanOrEqual(100);
        expect(await dotShapes(page)).toEqual(shapes);
        expect(await changedPixels(page, picture, await unlabelledNeck(page))).toBe(0);
      });
    }

    expect(requests).toEqual([]);
    expect(await readMark(page)).toBe('kept');
  });
}

for (const { tonic, mode, scales } of [
  { tonic: 'A', mode: 'minor', scales: ['A Minor pentatonic', 'A Dorian'] },
  { tonic: 'C', mode: 'major', scales: ['C Blues', 'C Lydian', 'C Major'] },
  { tonic: 'Eb', mode: 'major', scales: ['Eb Major'] },
] as const) {
  test(`issue 12 AC2: degrees on the ${tonic} ${mode} track count from the major scale, roots reading 1`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);
    await part(page, 'Degrees').click();

    for (const scale of scales) {
      await test.step(scale, async () => {
        await picker(page).selectOption({ label: scale });
        await expectShown(page, scale, 'degrees');
      });
    }
  });
}

/** Every scale the picker offers (Locrian is in no key's list), with its degrees from AC2. */
const DEGREES: Record<string, string> = {
  Major: '1 2 3 4 5 6 7',
  'Natural minor (Aeolian)': '1 2 b3 4 5 b6 b7',
  'Harmonic minor': '1 2 b3 4 5 b6 7',
  'Melodic minor': '1 2 b3 4 5 6 7',
  'Major pentatonic': '1 2 3 5 6',
  'Minor pentatonic': '1 b3 4 5 b7',
  Blues: '1 b3 4 b5 5 b7',
  Dorian: '1 2 b3 4 5 6 b7',
  Phrygian: '1 b2 b3 4 5 b6 b7',
  Lydian: '1 2 3 #4 5 6 7',
  Mixolydian: '1 2 3 4 5 6 b7',
};

/** Semitones above the root: the major scale's, moved by the degree's b or #. */
const semitones = (degree: string) =>
  [0, 2, 4, 5, 7, 9, 11][Number(degree.slice(-1)) - 1] +
  (degree.startsWith('b') ? -1 : degree.startsWith('#') ? 1 : 0);

// Roots whose note names need double sharps or flats, which degrees must never pick up.
for (const { tonic, mode, pitch, count } of [
  { tonic: 'D#', mode: 'minor', pitch: 3, count: 7 },
  { tonic: 'Gb', mode: 'major', pitch: 6, count: 6 },
] as const) {
  test(`issue 12 AC2: every scale offered on the ${tonic} ${mode} track reads its own degrees`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);
    await part(page, 'Degrees').click();
    const offered = await picker(page).locator('option').allTextContents();
    expect(offered).toHaveLength(count);

    for (const option of offered) {
      await test.step(option, async () => {
        await picker(page).selectOption({ label: option });
        const name = (await chosen(page).textContent())!;
        const scale = Object.keys(DEGREES).find((key) => name === `${tonic} ${key}`)!;
        const degrees = DEGREES[scale].split(' ');
        const expected: string[] = [];
        OPEN_PITCHES.forEach((open, index) => {
          for (let fret = 0; fret <= 22; fret += 1) {
            const above = (open + fret - pitch + 12) % 12;
            const degree = degrees.find((candidate) => semitones(candidate) === above);
            if (degree) {
              expected.push(`${index + 1} ${fret} ${degree}${degree === '1' ? ' root' : ''}`);
            }
          }
        });
        await expect(neck(page)).toHaveAccessibleName(
          `${PLAIN_NAME}, showing ${name} degrees: ${degrees.join(', ')}; root ${tonic}`,
        );
        expect(await readDots(page)).toEqual(expected.sort());
      });
    }
  });
}

test('issue 12 AC3: the chosen labels stay across other scales and tracks of other keys', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['one', 'C', 'major'],
    ['two', 'A', 'minor'],
    ['three', 'Eb', 'major'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await mark(page);
  await trackLink(page, 'one').click();

  for (const [name, mode] of [
    ['Degrees', 'degrees'],
    ['Note names', 'names'],
  ] as const) {
    await test.step(name, async () => {
      await part(page, name).click();
      await picker(page).selectOption({ label: 'C Blues' });
      await expectShown(page, 'C Blues', mode);
      for (const [track, scale] of [
        ['two', 'A Natural minor (Aeolian)'],
        ['three', 'Eb Major'],
        ['one', 'C Major'],
      ] as const) {
        await nav(page, 'Library').click();
        await trackLink(page, track).click();
        await expectShown(page, scale, mode);
      }
    });
  }
  expect(await readMark(page)).toBe('kept');
});

test('issue 12 AC5: a first visit and a reload show note names', async ({ page }, testInfo) => {
  await openTrack(page, testInfo, 'C', 'major');
  await expectShown(page, 'C Major', 'names');

  await part(page, 'Degrees').click();
  await expectShown(page, 'C Major', 'degrees');
  await page.reload();

  await expectShown(page, 'C Major', 'names');
});

test('issue 12 AC6: degrees stay on after leaving Practice and after states with no usable track', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['good', 'C', 'major'],
    ['other', 'A', 'minor'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await mark(page);
  // First a visit with no track yet, which history can return to.
  await nav(page, 'Practice').click();
  await expect(page.getByText(/^No track is selected/)).toBeVisible();
  await nav(page, 'Library').click();
  await trackLink(page, 'good').click();
  await part(page, 'Degrees').click();
  await expectShown(page, 'C Major', 'degrees');

  for (const view of ['Review', 'Library']) {
    await test.step(`through ${view}`, async () => {
      await nav(page, view).click();
      await expect(toggle(page)).toHaveCount(0);
      await nav(page, 'Practice').click();
      await expectShown(page, 'C Major', 'degrees');
    });
  }

  await test.step('through no track selected, by Back and Forward', async () => {
    // Back over the two visits above, two entries each, then over the track and the Library.
    for (let entry = 0; entry < 6; entry += 1) await page.goBack();
    await expect(page).toHaveURL(/\/practice$/);
    await expect(page.getByText(/^No track is selected/)).toBeVisible();
    await expect(toggle(page)).toHaveCount(0);
    await nav(page, 'Library').click();
    await trackLink(page, 'good').click();
    await expectShown(page, 'C Major', 'degrees');
  });

  /** Practice reads the folder on every visit, so a change on disk is met on the way back. */
  const revisit = async () => {
    await nav(page, 'Library').click();
    await nav(page, 'Practice').click();
  };
  for (const [state, spoil, message] of [
    ['a broken sidecar', () => folder.write('good.json', '{ not json'), /cannot be opened/],
    ['a missing sidecar', () => folder.remove('good.json'), /cannot be opened/],
    ['a track not found', () => folder.remove('good.mp3'), /could not be found/],
  ] as const) {
    await test.step(`through ${state}`, async () => {
      await nav(page, 'Library').click();
      spoil();
      await nav(page, 'Practice').click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(toggle(page)).toHaveCount(0);
      folder.write('good.mp3');
      folder.write('good.json', sidecar('C', 'major', 96));
      await revisit();
      await expectShown(page, 'C Major', 'degrees');
    });
  }

  await test.step('through loading and a failed load', async () => {
    expectedErrors.push(/net::ERR_FAILED/);
    await nav(page, 'Review').click();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/tracks*', async (route) => {
      await held;
      await route.abort('failed');
    });
    await nav(page, 'Practice').click();
    await expect(page.getByRole('status')).toHaveText('Loading the track...');
    await expect(toggle(page)).toHaveCount(0);
    release();
    await expect(page.getByRole('alert')).toHaveText('The track could not be loaded.');
    await expect(toggle(page)).toHaveCount(0);
    await page.unroute('**/api/tracks*');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expectShown(page, 'C Major', 'degrees');
  });

  await test.step('from an unusable track to another usable one', async () => {
    await nav(page, 'Library').click();
    folder.remove('good.json');
    await nav(page, 'Practice').click();
    await expect(page.getByText(/cannot be opened/)).toBeVisible();
    await nav(page, 'Library').click();
    await trackLink(page, 'other').click();
    await expectShown(page, 'A Natural minor (Aeolian)', 'degrees');
  });
  expect(await readMark(page)).toBe('kept');
});

/** WCAG 2 contrast between the commonest colour in a picture of `clip` and its strongest other. */
async function paintedContrast(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
) {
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
    const ratios = [...counts.keys()].map((colour) => {
      const front = luminance(colour.split(',').map(Number));
      return (Math.max(front, behind) + 0.05) / (Math.min(front, behind) + 0.05);
    });
    return { ratio: Math.max(...ratios), behind };
  }, data);
}

/** Inside a part's rounded ends, so that nothing around the part is sampled. */
async function partContrast(page: Page, name: 'Note names' | 'Degrees') {
  const box = (await part(page, name).boundingBox())!;
  return paintedContrast(page, {
    x: box.x + 9,
    y: box.y + 4,
    width: box.width - 18,
    height: box.height - 8,
  });
}

test('issue 12 AC7: a group "Labels" of two options, the current one marked by weight and fill', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'C', 'major');

  await expect(toggle(page).getByRole('radio')).toHaveCount(2);
  await expect(toggle(page).getByRole('radio').nth(0)).toHaveAccessibleName('Note names');
  await expect(toggle(page).getByRole('radio').nth(1)).toHaveAccessibleName('Degrees');
  await expect(toggle(page).getByText('Labels', { exact: true })).toBeVisible();

  const weight = (name: 'Note names' | 'Degrees') =>
    part(page, name).evaluate((span) => Number(getComputedStyle(span).fontWeight));
  for (const [current, other] of [
    ['Note names', 'Degrees'],
    ['Degrees', 'Note names'],
  ] as const) {
    await test.step(current, async () => {
      await part(page, current).click();
      // Not colour alone: the current option is heavier.
      await expect.poll(() => weight(current)).toBeGreaterThanOrEqual(700);
      expect(await weight(other)).toBeLessThanOrEqual(500);
    });
  }
});

test('issue 12 AC7: the toggle sits above the neck beside the picker, fits and reads from 360 to 1920 px', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'C#', 'minor');
  // The pill fades between colours; checks must see where it ends up.
  await page.addStyleTag({ content: '* { transition: none !important }' });
  const caption = toggle(page).getByText('Labels', { exact: true });

  for (const width of WIDTHS) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await toggle(page).scrollIntoViewIfNeeded();
      expect(await pageOverflow(page)).toBe(0);

      const panel = (await page.locator('.panel').boundingBox())!;
      const control = (await toggle(page).boundingBox())!;
      const select = (await picker(page).boundingBox())!;
      const words = (await caption.boundingBox())!;
      const neckBox = (await scrollBox(page).boundingBox())!;
      const names = (await part(page, 'Note names').boundingBox())!;
      const degrees = (await part(page, 'Degrees').boundingBox())!;
      for (const box of [control, words, names, degrees]) {
        expect(box.x).toBeGreaterThanOrEqual(panel.x);
        expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
        expect(box.y + box.height).toBeLessThanOrEqual(neckBox.y);
      }
      if (width >= 800) {
        // Beside the picker: level with it and to one side.
        expect(control.x).toBeGreaterThanOrEqual(select.x + select.width);
        expect(control.y).toBeLessThan(select.y + select.height);
        expect(control.y + control.height).toBeGreaterThan(select.y);
      } else {
        // Or below it, never over it.
        expect(control.x >= select.x + select.width || control.y >= select.y + select.height).toBe(
          true,
        );
      }
      // The two parts side by side, each on one line and none of its text cut off.
      expect(degrees.x).toBeGreaterThanOrEqual(names.x + names.width);
      expect(Math.abs(names.height - degrees.height)).toBeLessThanOrEqual(0.5);
      for (const name of ['Note names', 'Degrees'] as const) {
        const { lines, cut } = await part(page, name).evaluate((span) => {
          const range = document.createRange();
          range.selectNodeContents(span.firstChild!);
          return { lines: range.getClientRects().length, cut: span.scrollWidth - span.clientWidth };
        });
        expect(lines, `${name} on one line`).toBe(1);
        expect(cut).toBeLessThanOrEqual(0);
      }

      expect((await paintedContrast(page, words)).ratio).toBeGreaterThanOrEqual(4.5);
      for (const current of ['Note names', 'Degrees'] as const) {
        await part(page, current).click();
        await expect(radio(page, current)).toBeChecked();
        for (const hovered of [undefined, 'Note names', 'Degrees'] as const) {
          if (hovered) await part(page, hovered).hover();
          else await page.mouse.move(0, 0);
          for (const name of ['Note names', 'Degrees'] as const) {
            const seen = await partContrast(page, name);
            const state = `${name}, ${current} current, ${hovered ?? 'nothing'} hovered`;
            expect(seen.ratio, state).toBeGreaterThanOrEqual(4.5);
            // The current part is filled amber; the other stays dark.
            if (name === current) expect(seen.behind, state).toBeGreaterThan(0.4);
            else expect(seen.behind, state).toBeLessThan(0.05);
          }
        }
      }
      await page.screenshot({ path: testInfo.outputPath(`labels-${width}.png`) });
    });
  }
});

test('issue 12 AC8: no toggle without a usable track, only the message for the state', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['good', 'A', 'major']]);
  folder.write('bare.mp3');
  folder.write('broken.mp3');
  folder.write('broken.json', '{ not json');
  const expectNoToggle = async () => {
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.getByText('Degrees', { exact: true })).toHaveCount(0);
  };

  await page.goto('/practice');
  await expect(
    page.getByText('No track is selected. Choose one in the Library.', { exact: true }),
  ).toBeVisible();
  await expectNoToggle();

  for (const [file, message] of [
    ['absent.mp3', /could not be found/],
    ['bare.mp3', /cannot be opened/],
    ['broken.mp3', /cannot be opened/],
  ] as const) {
    await test.step(file, async () => {
      await page.goto(practiceUrl(`${folder.name}/${file}`));
      await expect(page.getByText(message)).toBeVisible();
      await expectNoToggle();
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
    await page.goto(practiceUrl(`${folder.name}/good.mp3`));
    await expect(page.getByRole('status')).toHaveText('Loading the track...');
    await expectNoToggle();

    release();
    await expect(page.getByRole('alert')).toHaveText('The track could not be loaded.');
    await expectNoToggle();

    await page.unroute('**/api/tracks*');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(toggle(page)).toBeVisible();
  });
});

const outline = (page: Page, name: 'Note names' | 'Degrees') =>
  part(page, name).evaluate((span) => {
    const style = getComputedStyle(span);
    return style.outlineStyle === 'none'
      ? 'none'
      : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
  });
// The app's amber focus ring, --accent-strong.
const RING = 'solid 3px rgb(255, 193, 99)';

test('issue 12 AC9: Tab reaches the toggle, arrows switch it and focus stays with a visible outline', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['song', 'C', 'major']]);
  await page.goto(practiceUrl(`${folder.name}/song.mp3`));
  await expect(toggle(page)).toBeVisible();
  await page.addStyleTag({ content: '* { transition: none !important }' });
  expect(await outline(page, 'Note names')).toBe('none');
  expect(await outline(page, 'Degrees')).toBe('none');

  for (let presses = 0; presses < 10; presses += 1) {
    await page.keyboard.press('Tab');
    if (await picker(page).evaluate((select) => select === document.activeElement)) break;
  }
  await expect(picker(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(radio(page, 'Note names')).toBeFocused();
  expect(await outline(page, 'Note names')).toBe(RING);
  expect(await outline(page, 'Degrees')).toBe('none');
  // Painted, not clipped away: amber on all four sides, 2 to 5 px outside the part.
  const box = (await part(page, 'Note names').boundingBox())!;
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
  await page.screenshot({ path: testInfo.outputPath('labels-focus.png') });

  for (const [key, name, other, mode] of [
    ['ArrowRight', 'Degrees', 'Note names', 'degrees'],
    ['ArrowLeft', 'Note names', 'Degrees', 'names'],
    ['ArrowDown', 'Degrees', 'Note names', 'degrees'],
    ['ArrowUp', 'Note names', 'Degrees', 'names'],
    // Past each end, round to the other.
    ['ArrowLeft', 'Degrees', 'Note names', 'degrees'],
    ['ArrowRight', 'Note names', 'Degrees', 'names'],
  ] as const) {
    await test.step(`${key} to ${name}`, async () => {
      await page.keyboard.press(key);
      await expect(radio(page, name)).toBeFocused();
      await expectShown(page, 'C Major', mode);
      expect(await outline(page, name)).toBe(RING);
      expect(await outline(page, other)).toBe('none');
    });
  }

  // The toggle is one stop: on to the neck's box, and back to whichever is chosen.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await expect(radio(page, 'Degrees')).not.toBeFocused();
  await expect(radio(page, 'Note names')).not.toBeFocused();
  expect(await outline(page, 'Degrees')).toBe('none');
  await page.keyboard.press('Shift+Tab');
  await expect(radio(page, 'Degrees')).toBeFocused();
  expect(await outline(page, 'Degrees')).toBe(RING);
  await page.keyboard.press('Shift+Tab');
  await expect(picker(page)).toBeFocused();
});

/** Chromium's own accessibility tree: each radio group's name with its radios and their state. */
async function readRadioTree(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const groups: { name: string; radios: string[] }[] = [];
  const walk = (id: string, radios: string[]) => {
    const node = nodes.find((candidate) => candidate.nodeId === id);
    if (!node) return;
    if (!node.ignored && node.role?.value === 'radio') {
      const checked = node.properties?.find((property) => property.name === 'checked');
      radios.push(`${node.name?.value}: ${String(checked?.value.value) === 'true'}`);
    }
    for (const child of node.childIds ?? []) walk(child, radios);
  };
  for (const node of nodes) {
    if (node.ignored || node.role?.value !== 'radiogroup') continue;
    const radios: string[] = [];
    walk(node.nodeId, radios);
    groups.push({ name: String(node.name?.value), radios });
  }
  const images = nodes
    .filter((node) => !node.ignored && node.role?.value === 'image')
    .map((node) => String(node.name?.value))
    .filter((name) => name.startsWith('Guitar fretboard'));
  return { groups, images };
}

for (const { tonic, mode, scale } of [
  { tonic: 'A', mode: 'minor', scale: 'A Minor pentatonic' },
  { tonic: 'C', mode: 'major', scale: 'C Major' },
] as const) {
  test(`issue 12 AC10: assistive technology meets "Labels", the checked option and the ${scale} neck`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);
    await picker(page).selectOption({ label: scale });

    for (const [name, shown] of [
      [undefined, 'names'],
      ['Degrees', 'degrees'],
      ['Note names', 'names'],
    ] as const) {
      await test.step(shown, async () => {
        if (name) await part(page, name).click();
        await expect
          .poll(() => readRadioTree(page))
          .toEqual({
            groups: [
              {
                name: 'Labels',
                radios: [`Note names: ${shown === 'names'}`, `Degrees: ${shown === 'degrees'}`],
              },
              { name: 'View', radios: ['Full neck: true', 'One position: false'] },
            ],
            images: [neckName(scale, shown)],
          });
        expect(await scrollBox(page).ariaSnapshot()).toBe(`- 'img "${neckName(scale, shown)}"'`);
      });
    }
  });
}

test('issue 12 AC11: switching leaves a scrolled neck where it was, by click and by keyboard', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await openTrack(page, testInfo, 'C', 'major');
  // In view beforehand, so that a click scrolls nothing itself.
  await toggle(page).scrollIntoViewIfNeeded();
  await radio(page, 'Note names').focus();
  const scrolled = await scrollBox(page).evaluate((box) => (box.scrollLeft = 200));
  expect(scrolled).toBe(200);
  const place = () =>
    page.evaluate(() => {
      const box = document.querySelector('.fretboard-scroll')!;
      const { top, height } = box.getBoundingClientRect();
      return { scrollLeft: box.scrollLeft, top, height, pageY: scrollY };
    });
  const before = await place();

  for (const [how, action, mode] of [
    ['click Degrees', () => part(page, 'Degrees').click(), 'degrees'],
    ['click Note names', () => part(page, 'Note names').click(), 'names'],
    ['ArrowRight', () => page.keyboard.press('ArrowRight'), 'degrees'],
    ['ArrowLeft', () => page.keyboard.press('ArrowLeft'), 'names'],
  ] as const) {
    await test.step(how, async () => {
      await action();
      await expect(neck(page)).toHaveAccessibleName(neckName('C Major', mode));
      expect(await place()).toEqual(before);
    });
  }
});

test('issue 12 AC11: neither part nor the neck moves when switching, from 360 to 1920 px', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'C', 'major');
  await page.addStyleTag({ content: '* { transition: none !important }' });
  const layout = async () =>
    Promise.all(
      [
        part(page, 'Note names'),
        part(page, 'Degrees'),
        toggle(page),
        picker(page),
        scrollBox(page),
      ].map((locator) => locator.boundingBox()),
    );

  for (const width of WIDTHS) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await toggle(page).scrollIntoViewIfNeeded();
      await part(page, 'Note names').click();
      const before = await layout();
      await part(page, 'Degrees').click();
      await expect(radio(page, 'Degrees')).toBeChecked();
      expect(await layout()).toEqual(before);
    });
  }
});

/** Draws a fretboard with other props, in the Practice view with no track. Dev server only. */
async function show(
  page: Page,
  props: {
    selection: ScaleSelection;
    fretCount: number;
    orientation: 'right-handed' | 'left-handed';
    labelMode: Mode;
  },
) {
  await page.evaluate(async (fretboardProps) => {
    const path = '/e2e/fretboardHarness.tsx';
    const harness: typeof import('./fretboardHarness') = await import(/* @vite-ignore */ path);
    harness.showFretboard(fretboardProps);
  }, props);
  // Rendering is not synchronous.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** Each label as laid out: its size, its letters' order, and any flip or stretch. */
const labelLayout = (page: Page) =>
  neck(page)
    .locator('.fretboard-note text')
    .evaluateAll((texts) =>
      (texts as SVGTextElement[]).map((text) => {
        const { a, b, c, d } = text.getScreenCTM()!;
        return {
          label: text.textContent!,
          size: parseFloat(getComputedStyle(text).fontSize),
          matrix: [a, b, c, d],
          starts: Array.from(
            { length: text.getNumberOfChars() },
            (_, index) => text.getStartPositionOfChar(index).x,
          ),
          length: text.getComputedTextLength(),
        };
      }),
    );

/**
 * The labels of the dots wholly in view, as painted: the pixels that change when the labels are
 * hidden. Gives each such dot's ink extent and its contrast, and any ink outside every dot.
 */
async function paintedLabels(page: Page) {
  const dots = await neck(page).evaluate((svg) => {
    const box = svg.parentElement!.getBoundingClientRect();
    return Array.from(svg.querySelectorAll('.fretboard-note'), (note, index) => {
      const shape = note.querySelector('rect, circle')!;
      const { left, right, top, width, height } = shape.getBoundingClientRect();
      return {
        index,
        x: left + width / 2,
        y: top + height / 2,
        square: shape.tagName === 'rect',
        size: [width, height],
        inView: left >= box.left && right <= box.right,
      };
    });
  });
  const clip = (await scrollBox(page).boundingBox())!;
  const before = await page.screenshot();
  const style = await page.addStyleTag({
    content: '.fretboard-note text { visibility: hidden }',
  });
  const after = await page.screenshot();
  await style.evaluate((element) => (element as Element).remove());
  return page.evaluate(
    async ({ pictures, clip, dots }) => {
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
        const [r, g, b] = [0, 1, 2].map((channel) => {
          const value = data[at + channel] / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ink = dots.map(() => ({
        left: Infinity,
        right: -Infinity,
        top: Infinity,
        bottom: -Infinity,
        ratio: 1,
      }));
      const outside: string[] = [];
      for (let y = Math.ceil(clip.y); y < Math.floor(clip.y + clip.height); y += 1) {
        for (let x = Math.ceil(clip.x); x < Math.floor(clip.x + clip.width); x += 1) {
          const at = (y * a.width + x) * 4;
          // The neck's line edges may differ this much between any two screenshots.
          if ([0, 1, 2].every((c) => Math.abs(a.data[at + c] - b.data[at + c]) <= 24)) continue;
          // The 11 px of a 22 px dot, and the 1 px allowed.
          const index = dots.findIndex((dot) => {
            const dx = Math.abs(x + 0.5 - dot.x);
            const dy = Math.abs(y + 0.5 - dot.y);
            return dot.square ? Math.max(dx, dy) <= 12 : Math.hypot(dx, dy) <= 12;
          });
          if (index < 0) {
            outside.push(`${x},${y}`);
            continue;
          }
          const found = ink[index];
          found.left = Math.min(found.left, x);
          found.right = Math.max(found.right, x + 1);
          found.top = Math.min(found.top, y);
          found.bottom = Math.max(found.bottom, y + 1);
          // The label's pixel against the dot's own, at the same place with the label hidden.
          const [dark, light] = [luminance(a.data, at), luminance(b.data, at)].sort(
            (m, n) => m - n,
          );
          found.ratio = Math.max(found.ratio, (light + 0.05) / (dark + 0.05));
        }
      }
      return {
        outside,
        labels: dots
          .filter((dot) => dot.inView)
          .map((dot) => ({
            index: dot.index,
            dot: dot.size,
            width: ink[dot.index].right - ink[dot.index].left,
            height: ink[dot.index].bottom - ink[dot.index].top,
            ratio: ink[dot.index].ratio,
          })),
      };
    },
    { pictures: [before.toString('base64'), after.toString('base64')], clip, dots },
  );
}

/** AC4 for every dot drawn, scrolling the neck's box until each has been looked at. */
async function expectLegibleLabels(page: Page) {
  const layout = await labelLayout(page);
  expect(layout.length).toBeGreaterThan(0);
  for (const { label, size, matrix, starts } of layout) {
    expect(size, label).toBeGreaterThanOrEqual(10);
    expect(matrix, `${label} unflipped and unscaled`).toEqual([1, 0, 0, 1]);
    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index], `${label} reads left to right`).toBeGreaterThan(starts[index - 1]);
    }
  }

  await neck(page).scrollIntoViewIfNeeded();
  const { step, end, direction } = await scrollBox(page).evaluate((box) => ({
    step: box.clientWidth - 40,
    end: box.scrollWidth - box.clientWidth,
    // A left-handed box is right-to-left, so it scrolls below zero.
    direction: box.classList.contains('left-handed') ? -1 : 1,
  }));
  const seen = new Set<number>();
  for (let offset = 0; offset < end + step; offset += step) {
    await scrollBox(page).evaluate(
      (box, to) => (box.scrollLeft = to),
      direction * Math.min(offset, end),
    );
    const painted = await paintedLabels(page);
    expect(painted.outside, 'label pixels outside every dot').toEqual([]);
    for (const { index, dot, width, height, ratio } of painted.labels) {
      const { label, length } = layout[index];
      for (const side of dot) expect(Math.abs(side - 22), `${label} dot`).toBeLessThanOrEqual(1);
      // Not clipped or covered: the ink is about as wide and tall as the text laid out.
      expect(width, `${label} painted whole`).toBeGreaterThanOrEqual(length - 3);
      expect(height, `${label} painted whole`).toBeGreaterThanOrEqual(6);
      expect(ratio, `${label} contrast`).toBeGreaterThanOrEqual(4.5);
      seen.add(index);
    }
  }
  expect(seen.size, 'every dot was looked at').toBe(layout.length);
  await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
}

// What a player can reach: 22 frets, right-handed. This one also runs against the built app.
test('issue 12 AC4: an opened track keeps both kinds of label legible from 360 to 1920 px', async ({
  page,
}, testInfo) => {
  test.slow();
  await openTrack(page, testInfo, 'D#', 'minor');
  await picker(page).selectOption({ label: 'D# Harmonic minor' });

  for (const width of [360, 1024, 1920]) {
    for (const [name, has] of [
      ['Note names', 'C##'],
      ['Degrees', 'b6'],
    ] as const) {
      await test.step(`${name} at ${width} px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await part(page, name).click();
        await expect(neck(page).locator('text', { hasText: has }).first()).toBeAttached();
        await expectLegibleLabels(page);
        await neck(page).screenshot({ path: testInfo.outputPath(`neck-${has}-${width}.png`) });
      });
    }
  }
});

/** The longest labels of each kind: between them every accidental, single and double. */
const HARD_SCALES = {
  degrees: [
    ['C', 0, 'blues'],
    ['C', 0, 'lydian'],
    ['C', 0, 'phrygian'],
  ],
  names: [
    ['D', 1, 'harmonic-minor'],
    ['G', -1, 'blues'],
  ],
} as const;

for (const orientation of ['right-handed', 'left-handed'] as const) {
  for (const fretCount of [1, 22, 36]) {
    for (const labelMode of ['degrees', 'names'] as const) {
      test(`issue 12 AC4: ${orientation} ${labelMode} stay legible in their dots at ${fretCount} frets`, async ({
        page,
      }, testInfo) => {
        test.skip(
          testInfo.project.name !== 'chromium-dev',
          'imports the harness from the dev server, which the built app does not serve',
        );
        test.slow();
        await page.goto('/practice');
        await expect(page.getByText('No track is selected.')).toBeVisible();

        for (const width of [360, 1024, 1920]) {
          for (const [letter, alter, id] of HARD_SCALES[labelMode]) {
            await test.step(`${letter} ${alter} ${id} at ${width} px`, async () => {
              await page.setViewportSize({ width, height: 900 });
              const scale = SCALES.find((candidate) => candidate.id === id)!;
              await show(page, {
                selection: { root: { letter, alter }, scale },
                fretCount,
                orientation,
                labelMode,
              });
              // C Blues and its like are in the table; the names are read for their accidentals.
              if (labelMode === 'degrees') {
                const table = `C ${scale.name}` as ScaleName;
                expect(await readDots(page)).toEqual(expectedDots(table, labelMode, fretCount));
              } else if (fretCount > 1) {
                const texts = await neck(page).locator('.fretboard-note text').allTextContents();
                expect(texts).toContain(id === 'blues' ? 'Bbb' : 'C##');
              }
              await expectLegibleLabels(page);
            });
          }
        }
      });
    }
  }
}

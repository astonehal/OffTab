import { expect, test as base, type Page, type TestInfo } from '@playwright/test';
import { libraryUrl, practiceUrl } from '../src/lib/trackPath';
import { sidecar, trackFolder } from './trackFixtures';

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

// Option lists written out from AC1 and AC8.
type Groups = [string, string[]][];
const C_MAJOR_GROUPS: Groups = [
  ['Diatonic', ['C Major', 'C Major pentatonic']],
  ['Idiomatic', ['C Minor pentatonic', 'C Blues', 'C Lydian', 'C Mixolydian']],
];
const A_MINOR_GROUPS: Groups = [
  ['Diatonic', ['A Natural minor (Aeolian)', 'A Minor pentatonic']],
  ['Idiomatic', ['A Harmonic minor', 'A Melodic minor', 'A Blues', 'A Dorian', 'A Phrygian']],
];
// A flat tonic, so that a name cannot lose its accidental.
const E_FLAT_MAJOR_GROUPS: Groups = [
  ['Diatonic', ['Eb Major', 'Eb Major pentatonic']],
  ['Idiomatic', ['Eb Minor pentatonic', 'Eb Blues', 'Eb Lydian', 'Eb Mixolydian']],
];
const names = (groups: Groups) => groups.flatMap(([, options]) => options);
const LONGEST = 'C# Natural minor (Aeolian)';

/** Semitones above C of each open string, string 1 (high E) first. */
const OPEN_PITCHES = [4, 11, 7, 2, 9, 4];

/** Scale spellings, the root first, each note against its semitones above C. */
const SPELLINGS: Record<string, Record<string, number>> = {
  'C Major': { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
  'C Blues': { C: 0, Eb: 3, F: 5, Gb: 6, G: 7, Bb: 10 },
  'C Minor pentatonic': { C: 0, Eb: 3, F: 5, G: 7, Bb: 10 },
  'C Lydian': { C: 0, D: 2, E: 4, 'F#': 6, G: 7, A: 9, B: 11 },
  'Eb Major': { Eb: 3, F: 5, G: 7, Ab: 8, Bb: 10, C: 0, D: 2 },
  'A Natural minor (Aeolian)': { A: 9, B: 11, C: 0, D: 2, E: 4, F: 5, G: 7 },
  'A Dorian': { A: 9, B: 11, C: 0, D: 2, E: 4, 'F#': 6, G: 7 },
  'A Harmonic minor': { A: 9, B: 11, C: 0, D: 2, E: 4, F: 5, 'G#': 8 },
  'A Major': { A: 9, B: 11, 'C#': 1, D: 2, E: 4, 'F#': 6, 'G#': 8 },
};

/** "string fret label", with " root" on a root dot; every place the notes are played. */
function expectedDots(scale: string) {
  const spelling = SPELLINGS[scale];
  const root = Object.keys(spelling)[0];
  const dots: string[] = [];
  OPEN_PITCHES.forEach((open, index) => {
    for (let fret = 0; fret <= 22; fret += 1) {
      const note = Object.keys(spelling).find((name) => spelling[name] === (open + fret) % 12);
      if (note) dots.push(`${index + 1} ${fret} ${note}${note === root ? ' root' : ''}`);
    }
  });
  return dots.sort();
}

const neckName = (scale: string) => {
  const notes = Object.keys(SPELLINGS[scale]);
  return `Guitar fretboard, 6 strings, 22 frets, right-handed, showing ${scale}: ${notes.join(', ')}; root ${notes[0]}`;
};

const neck = (page: Page) => page.getByRole('img', { name: /^Guitar fretboard/ });
const scrollBox = (page: Page) => page.locator('.fretboard-scroll');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Scale' });
const chosen = (page: Page) => picker(page).locator('option:checked');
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
    return Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
      const shape = note.querySelector('rect, circle')!;
      const { x, y } = centre(shape);
      const string = strings.findIndex((candidate) => Math.abs(candidate - y) <= 1) + 1;
      // Right-handed: open notes are left of the nut, and each wire passed is one more fret.
      const fret = x < nut ? 0 : 1 + wires.filter((wire) => wire < x).length;
      const root = shape.tagName === 'rect' ? ' root' : '';
      return `${string} ${fret} ${note.querySelector('text')!.textContent}${root}`;
    }).sort();
  });
}

/** The neck shows exactly this scale: its name, and its dots and no others. */
async function expectScale(page: Page, scale: string) {
  await expect(chosen(page)).toHaveText(scale);
  await expect(neck(page)).toHaveAccessibleName(neckName(scale));
  expect(await readDots(page)).toEqual(expectedDots(scale));
}

const readGroups = (page: Page) =>
  picker(page).evaluate((select) =>
    Array.from(select.children, (group) => [
      group.getAttribute('label'),
      Array.from(group.children, (option) => option.textContent),
    ]),
  );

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
  return folder;
}

for (const { tonic, mode, groups } of [
  { tonic: 'C', mode: 'major', groups: C_MAJOR_GROUPS },
  { tonic: 'A', mode: 'minor', groups: A_MINOR_GROUPS },
  { tonic: 'Eb', mode: 'major', groups: E_FLAT_MAJOR_GROUPS },
]) {
  test(`issue 11 AC1: a ${tonic} ${mode} track offers exactly its key's scales`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);

    await expect(picker(page).locator('option')).toHaveText(names(groups));
  });

  test(`issue 11 AC8: a ${tonic} ${mode} track's options are Diatonic then Idiomatic`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);

    expect(await readGroups(page)).toEqual(groups);
  });

  test(`issue 11 AC3: a ${tonic} ${mode} track opens with its default selected and shown`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);

    await expectScale(page, names(groups)[0]);
  });
}

for (const { tonic, mode, choices } of [
  { tonic: 'C', mode: 'major', choices: ['C Blues', 'C Minor pentatonic', 'C Lydian', 'C Major'] },
  {
    tonic: 'A',
    mode: 'minor',
    choices: ['A Dorian', 'A Harmonic minor', 'A Natural minor (Aeolian)'],
  },
]) {
  test(`issue 11 AC2: on a ${tonic} ${mode} track each choice redraws the neck within 100 ms`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);
    await mark(page);
    const listings: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/')) listings.push(request.url());
    });
    // From the browser's own input event until the neck is renamed, redrawn and laid out. Not to
    // the next frame: a headless browser sharing the machine with other workers can hold a frame
    // back for hundreds of milliseconds, whatever the app does.
    await page.evaluate(() => {
      let started = 0;
      addEventListener('input', () => (started = performance.now()), true);
      const box = document.querySelector('.fretboard-scroll')!;
      new MutationObserver(() => {
        box.getBoundingClientRect();
        Object.assign(window, { took: performance.now() - started, from: started });
      }).observe(box, { subtree: true, attributeFilter: ['aria-label'] });
    });

    for (const scale of choices) {
      await test.step(scale, async () => {
        await page.evaluate(() => Object.assign(window, { took: undefined }));
        await picker(page).selectOption({ label: scale });
        await expectScale(page, scale);
        const timing = await page
          .waitForFunction(() => {
            const { took, from } = window as { took?: number; from?: number };
            return took === undefined ? undefined : { took, from };
          })
          .then((handle) => handle.jsonValue());
        expect(timing!.from).toBeGreaterThan(0);
        expect(timing!.took).toBeLessThanOrEqual(100);
      });
    }

    expect(listings).toEqual([]);
    expect(await readMark(page)).toBe('kept');
  });
}

test('issue 11 AC4: with no track selected there is no picker, only the message and link', async ({
  page,
}) => {
  for (const address of ['/practice', '/practice?track=']) {
    await page.goto(address);

    await expect(
      page.getByText('No track is selected. Choose one in the Library.', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to the Library' })).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(page.locator('select')).toHaveCount(0);
  }
});

test('issue 11 AC5: no picker while loading or after a failure, and Try again brings it', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['song', 'A', 'major']]);
  expectedErrors.push(/net::ERR_FAILED/);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/tracks*', async (route) => {
    await held;
    await route.abort('failed');
  });
  await page.goto(practiceUrl(`${folder.name}/song.mp3`));

  await expect(page.getByRole('status')).toHaveText('Loading the track...');
  await expect(page.locator('select')).toHaveCount(0);

  release();
  await expect(page.getByRole('alert')).toHaveText('The track could not be loaded.');
  await expect(page.locator('select')).toHaveCount(0);

  await page.unroute('**/api/tracks*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expectScale(page, 'A Major');
});

test('issue 11 AC5: a missing track or a bad sidecar shows its message and no picker', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['good', 'A', 'major']]);
  folder.write('bare.mp3');
  folder.write('broken.mp3');
  folder.write('broken.json', '{ not json');

  for (const [file, message] of [
    ['absent.mp3', /could not be found/],
    ['bare.mp3', /cannot be opened/],
    ['broken.mp3', /cannot be opened/],
  ] as const) {
    await test.step(file, async () => {
      await page.goto(practiceUrl(`${folder.name}/${file}`));
      await expect(page.getByText(message)).toBeVisible();
      await expect(page.locator('select')).toHaveCount(0);
    });
  }
  // The same folder does give a picker for a usable track.
  await page.goto(practiceUrl(`${folder.name}/good.mp3`));
  await expect(picker(page)).toBeVisible();
});

test('issue 11 AC6: a track opened from the Library starts at its own default', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['one', 'A', 'major'],
    ['two', 'A', 'major'],
    ['three', 'C', 'major'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await mark(page);
  await trackLink(page, 'one').click();

  for (const [next, scale] of [
    ['two', 'A Major'],
    ['three', 'C Major'],
  ] as const) {
    await test.step(next, async () => {
      await picker(page).selectOption({ index: 3 });
      await expect(chosen(page)).not.toHaveText('A Major');
      // The top bar's Library link returns to the folder last shown.
      await nav(page, 'Library').click();
      await trackLink(page, next).click();
      await expectScale(page, scale);
    });
  }
  await expect(picker(page).locator('option')).toHaveText(names(C_MAJOR_GROUPS));
  expect(await readMark(page)).toBe('kept');
});

/** From now on, notes the track and the selected scale after every change to the page. */
const watchChoices = (page: Page) =>
  page.evaluate(() => {
    const seen: [string, string][] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const track = document.querySelector('h3')?.textContent;
      const choice = document.querySelector('select')?.selectedOptions[0]?.textContent;
      if (track && choice) seen.push([track, choice]);
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });

/** Every different scale that was selected while `track` was shown. */
const choicesShownFor = (page: Page, track: string) =>
  page.evaluate((name) => {
    const { seen } = window as unknown as { seen: [string, string][] };
    return [...new Set(seen.filter(([shown]) => shown === name).map(([, choice]) => choice))];
  }, track);

test('issue 11 AC6: Back and Forward never show the previous choice', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [
    ['one', 'A', 'major'],
    ['two', 'A', 'major'],
    ['three', 'C', 'major'],
  ]);
  await page.goto(libraryUrl(folder.name));
  await mark(page);
  await trackLink(page, 'one').click();
  await picker(page).selectOption({ label: 'A Blues' });

  // Back to the Library and Forward to the same track.
  await page.goBack();
  await expect(picker(page)).toHaveCount(0);
  await page.goForward();
  await expectScale(page, 'A Major');

  // On through the Library to the other track: the history is now one, Library, two.
  await nav(page, 'Library').click();
  await trackLink(page, 'two').click();
  await expectScale(page, 'A Major');

  // As the browser's Back menu does: straight from one Practice entry to another, same folder
  // and same key, so that the view stays mounted.
  for (const [steps, track] of [
    [-2, 'one'],
    [2, 'two'],
  ] as const) {
    await test.step(`history.go(${steps})`, async () => {
      await picker(page).selectOption({ label: 'A Blues' });
      await watchChoices(page);
      await page.evaluate((delta) => history.go(delta), steps);
      await expect(page.getByRole('heading', { level: 3 })).toHaveText(track);
      await expectScale(page, 'A Major');
      // Not even for a moment before a reset.
      expect(await choicesShownFor(page, track)).toEqual(['A Major']);
    });
  }

  // And between keys, where the list changes too.
  // One, Library, two becomes one, Library, three.
  await page.goBack();
  await trackLink(page, 'three').click();
  await picker(page).selectOption({ label: 'C Blues' });
  await page.evaluate(() => history.go(-2));
  await expect(page.getByRole('heading', { level: 3 })).toHaveText('one');
  await expect(picker(page).locator('option')).toHaveCount(6);
  await expectScale(page, 'A Major');
  expect(await readMark(page)).toBe('kept');
});

test('issue 11 AC7: the default returns after a reload, another site, or leaving Practice', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'C', 'major');

  await test.step('reload', async () => {
    await picker(page).selectOption({ label: 'C Blues' });
    await page.reload();
    await expectScale(page, 'C Major');
  });

  await test.step('Back from another page', async () => {
    await picker(page).selectOption({ label: 'C Blues' });
    await page.goto('data:text/html,elsewhere');
    await page.goBack();
    await expectScale(page, 'C Major');
  });

  await test.step('through Review and the Library', async () => {
    await picker(page).selectOption({ label: 'C Blues' });
    await nav(page, 'Review').click();
    await expect(picker(page)).toHaveCount(0);
    await page.goBack();
    await expectScale(page, 'C Major');
  });
});

test('issue 11 AC7: an edited sidecar key gives the new list and default', async ({
  page,
}, testInfo) => {
  const folder = await openTrack(page, testInfo, 'C', 'major');
  await picker(page).selectOption({ label: 'C Blues' });

  await test.step('leaving and opening again', async () => {
    folder.write('song.json', sidecar('A', 'minor', 96));
    await page.goBack();
    await trackLink(page, 'song').click();
    await expect(picker(page).locator('option')).toHaveText(names(A_MINOR_GROUPS));
    await expectScale(page, 'A Natural minor (Aeolian)');
  });

  await test.step('reload', async () => {
    await picker(page).selectOption({ label: 'A Dorian' });
    folder.write('song.json', sidecar('C', 'major', 96));
    await page.reload();
    await expect(picker(page).locator('option')).toHaveText(names(C_MAJOR_GROUPS));
    await expectScale(page, 'C Major');
  });
});

test('issue 11 AC9: the picker is reached and used with the keyboard alone', async ({
  page,
}, testInfo) => {
  const folder = writeTracks(testInfo, [['song', 'C', 'major']]);
  await page.goto(practiceUrl(`${folder.name}/song.mp3`));
  await expect(picker(page)).toBeVisible();

  const outline = () =>
    picker(page).evaluate((select) => {
      const style = getComputedStyle(select);
      return [style.outlineStyle, style.outlineWidth, style.outlineColor];
    });
  expect((await outline())[0]).toBe('none');
  for (let presses = 0; presses < 10; presses += 1) {
    await page.keyboard.press('Tab');
    if (await picker(page).evaluate((select) => select === document.activeElement)) break;
  }
  await expect(picker(page)).toBeFocused();
  // The app's amber focus ring, --accent-strong.
  expect(await outline()).toEqual(['solid', '3px', 'rgb(255, 193, 99)']);

  for (const [key, scale] of [
    ['ArrowDown', 'C Major pentatonic'],
    // Across the group boundary.
    ['ArrowDown', 'C Minor pentatonic'],
    ['ArrowDown', 'C Blues'],
    ['ArrowUp', 'C Minor pentatonic'],
    ['End', 'C Mixolydian'],
    ['Home', 'C Major'],
  ]) {
    await test.step(`${key} to ${scale}`, async () => {
      await page.keyboard.press(key);
      await expect(chosen(page)).toHaveText(scale);
      await expect(neck(page)).toHaveAccessibleName(new RegExp(`showing ${scale}:`));
      await expect(picker(page)).toBeFocused();
    });
  }

  for (const opener of ['Space', 'Enter', 'Alt+ArrowDown']) {
    await test.step(`open with ${opener}, arrow and Enter`, async () => {
      await page.keyboard.press('Home');
      await page.keyboard.press(opener);
      await expect.poll(() => picker(page).evaluate((s) => s.matches(':open'))).toBe(true);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect.poll(() => picker(page).evaluate((s) => s.matches(':open'))).toBe(false);
      await expectScale(page, 'C Blues');
      await expect(picker(page)).toBeFocused();
    });
  }
});

/** Chromium's own accessibility tree for the picker. */
async function readPickerTree(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const boxes = nodes.filter((node) => !node.ignored && node.role?.value === 'combobox');
  const groups: [string, string[]][] = [];
  const walk = (id: string, group?: string[]) => {
    const node = nodes.find((candidate) => candidate.nodeId === id)!;
    let inside = group;
    if (!node.ignored && node.role?.value === 'group') {
      inside = [];
      groups.push([String(node.name?.value), inside]);
    }
    if (!node.ignored && node.role?.value === 'option') inside?.push(String(node.name?.value));
    for (const child of node.childIds ?? []) walk(child, inside);
  };
  boxes.forEach((box) => walk(box.nodeId));
  return {
    boxes: boxes.map((box) => [box.name?.value, box.value?.value]),
    groups,
  };
}

test('issue 11 AC10: assistive technology meets "Scale", its value, its groups and the neck', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', 'minor');

  expect(await readPickerTree(page)).toEqual({
    boxes: [['Scale', 'A Natural minor (Aeolian)']],
    groups: A_MINOR_GROUPS,
  });

  await picker(page).selectOption({ label: 'A Harmonic minor' });

  await expect
    .poll(async () => (await readPickerTree(page)).boxes)
    .toEqual([['Scale', 'A Harmonic minor']]);
  await expect(neck(page)).toHaveAccessibleName(
    'Guitar fretboard, 6 strings, 22 frets, right-handed, showing A Harmonic minor: A, B, C, D, E, F, G#; root A',
  );
});

test('issue 11 AC11: changing scale leaves a scrolled neck where it was', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await openTrack(page, testInfo, 'C#', 'minor');
  await picker(page).focus();
  const scrolled = await scrollBox(page).evaluate((box) => (box.scrollLeft = 200));
  expect(scrolled).toBe(200);
  const place = () =>
    page.evaluate(() => {
      const box = document.querySelector('.fretboard-scroll')!;
      const { top, height } = box.getBoundingClientRect();
      return { scrollLeft: box.scrollLeft, top, height, pageY: scrollY };
    });
  const before = await place();

  // Keys, so that Playwright does not scroll anything itself. Both ends of the list.
  for (const key of ['ArrowDown', 'End', 'ArrowUp', 'Home']) {
    await test.step(key, async () => {
      const shown = await neck(page).getAttribute('aria-label');
      await page.keyboard.press(key);
      await expect(neck(page)).not.toHaveAttribute('aria-label', shown!);
      expect(await place()).toEqual(before);
    });
  }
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

test('issue 11 AC12: the labelled picker fits, whole and readable, from 360 to 1920 px', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'C#', 'minor');
  await expect(chosen(page)).toHaveText(LONGEST);
  const label = page.locator('label', { hasText: 'Scale' });

  for (const width of [1920, 1024, 800, 640, 480, 400, 360]) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(label).toBeVisible();
      await expect(label).toHaveText('Scale');
      await picker(page).scrollIntoViewIfNeeded();
      expect(await pageOverflow(page)).toBe(0);

      const panel = (await page.locator('.panel').boundingBox())!;
      const control = (await picker(page).boundingBox())!;
      const words = (await label.boundingBox())!;
      const box = (await scrollBox(page).boundingBox())!;
      for (const part of [control, words]) {
        expect(part.x).toBeGreaterThanOrEqual(panel.x);
        expect(part.x + part.width).toBeLessThanOrEqual(panel.x + panel.width);
        expect(part.y + part.height).toBeLessThanOrEqual(box.y);
      }
      // As wide as it would be with all the room it wants, so no name is cut off.
      const natural = await picker(page).evaluate((select) => {
        const copy = select.cloneNode(true) as HTMLSelectElement;
        copy.style.cssText = 'position: absolute; width: max-content; max-width: none';
        select.after(copy);
        const wanted = copy.getBoundingClientRect().width;
        copy.remove();
        return wanted;
      });
      expect(control.width).toBeGreaterThanOrEqual(natural - 0.5);

      // Inside the border, and short of the drop-down arrow.
      const text = await paintedContrast(page, {
        x: control.x + 4,
        y: control.y + 4,
        width: control.width - 34,
        height: control.height - 8,
      });
      expect(text.ratio).toBeGreaterThanOrEqual(4.5);
      const caption = await paintedContrast(page, words);
      expect(caption.ratio).toBeGreaterThanOrEqual(4.5);
      // Dark theme: both lie on a dark ground.
      expect(Math.max(text.behind, caption.behind)).toBeLessThan(0.05);
      await page.screenshot({ path: testInfo.outputPath(`picker-${width}.png`) });
    });
  }
});

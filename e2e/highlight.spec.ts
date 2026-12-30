import { expect, test as base, type Page, type TestInfo } from '@playwright/test';
import type { ScaleSelection } from '../src/lib/fretboardNotes';
import { findPositions } from '../src/lib/theory/fretboard';
import { formatNote } from '../src/lib/theory/note';
import { SCALES, scaleNotes } from '../src/lib/theory/scale';
import { libraryUrl } from '../src/lib/trackPath';
import { audioReady, sidecar, trackFolder } from './trackFixtures';

// Every test fails on console errors and uncaught page errors.
const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      context.on('weberror', (webError) => errors.push(webError.error().message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const WIDTHS = [1920, 1024, 800, 640, 360];
const PLAIN_NAME = 'Guitar fretboard, 6 strings, 22 frets, right-handed';

/** Semitones above C of each open string, string 1 (high E) first. */
const OPEN_PITCHES = [4, 11, 7, 2, 9, 4];

/** A note name against its semitones above C. */
type Spelling = Record<string, number>;
const C_MAJOR: Spelling = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const A_MAJOR: Spelling = { A: 9, B: 11, 'C#': 1, D: 2, E: 4, 'F#': 6, 'G#': 8 };
const A_MINOR_PENTATONIC: Spelling = { A: 9, C: 0, D: 2, E: 4, G: 7 };
const C_MINOR_PENTATONIC: Spelling = { C: 0, Eb: 3, F: 5, G: 7, Bb: 10 };
const D_SHARP_HARMONIC_MINOR: Spelling = {
  'D#': 3,
  'E#': 5,
  'F#': 6,
  'G#': 8,
  'A#': 10,
  B: 11,
  'C##': 2,
};
const G_FLAT_BLUES: Spelling = { Gb: 6, Bbb: 9, Cb: 11, Dbb: 0, Db: 1, Fb: 4 };

/** "string fret label", with " root" on a root dot; every place the notes are played. */
function expectedDots(spelling: Spelling, root: string, fretCount = 22) {
  const dots: string[] = [];
  OPEN_PITCHES.forEach((open, index) => {
    for (let fret = 0; fret <= fretCount; fret += 1) {
      const note = Object.keys(spelling).find((name) => spelling[name] === (open + fret) % 12);
      if (note) dots.push(`${index + 1} ${fret} ${note}${note === root ? ' root' : ''}`);
    }
  });
  return dots.sort();
}

const scale = (id: string) => SCALES.find((candidate) => candidate.id === id)!;
const select = (
  letter: ScaleSelection['root']['letter'],
  alter: ScaleSelection['root']['alter'],
  id: string,
): ScaleSelection => ({ root: { letter, alter }, scale: scale(id) });

const neck = (page: Page) => page.getByRole('img', { name: /^Guitar fretboard/ });
const scrollBox = (page: Page) => page.locator('.fretboard-scroll');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Scale' });
const chosen = (page: Page) => picker(page).locator('option:checked');
const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { marker: 'kept' }));
const readMark = (page: Page) => page.evaluate(() => (window as { marker?: string }).marker);

/** Opens a track of the given key by clicking it in the Library. */
async function openTrack(page: Page, testInfo: TestInfo, tonic: string, mode: string) {
  const folder = trackFolder(testInfo);
  const name = `${tonic}-${mode}`;
  folder.write(`${name}.mp3`);
  folder.write(`${name}.json`, sidecar(tonic, mode, 96));
  await page.goto(libraryUrl(folder.name));
  await page.getByRole('link', { name: new RegExp(`${name}\\.mp3`) }).click();
  await expect(neck(page)).toBeVisible();
  await audioReady(page);
}

const devOnly = (testInfo: TestInfo) =>
  test.skip(
    testInfo.project.name !== 'chromium-dev',
    'imports the harness from the dev server, which the built app does not serve',
  );

async function openHarness(page: Page) {
  await page.goto('/practice');
  await expect(page.getByText('No track is selected.')).toBeVisible();
}

async function show(
  page: Page,
  props: {
    selection?: ScaleSelection;
    fretCount?: number;
    orientation?: 'right-handed' | 'left-handed';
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

/** Where the neck and its dots are on the screen, in CSS pixels. */
function measure(page: Page) {
  return neck(page).evaluate((svg) => {
    const rect = (element: Element) => {
      const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
      return { left, right, top, bottom, width, height, x: left + width / 2, y: top + height / 2 };
    };
    const all = (selector: string) => Array.from(svg.querySelectorAll(selector), rect);
    const box = svg.parentElement!;
    return {
      svg: rect(svg),
      box: { ...rect(box), clientWidth: box.clientWidth, scrollWidth: box.scrollWidth },
      nut: rect(svg.querySelector('.fretboard-nut')!),
      wires: all('.fretboard-wire'),
      strings: all('.fretboard-string'),
      dots: Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
        const shape = note.querySelector('rect, circle')!;
        const text = note.querySelector('text')!;
        return {
          ...rect(shape),
          square: shape.tagName === 'rect',
          label: text.textContent!,
        };
      }),
    };
  });
}

type Measured = Awaited<ReturnType<typeof measure>>;

/**
 * Each dot as "string fret label[ root]", read from where it is drawn: its string by height, its
 * fret by the wires, and centred on both. A square is a root.
 */
function readDots({ nut, wires, strings, dots }: Measured) {
  const fromNut = (x: number) => Math.abs(x - nut.x);
  const positions = [nut.x, ...wires.map((wire) => wire.x)].sort((a, b) => fromNut(a) - fromNut(b));
  const towardsFrets = Math.sign(positions[positions.length - 1] - nut.x);
  const stringYs = strings.map((string) => string.y).sort((a, b) => a - b);
  return dots
    .map((dot) => {
      const string = stringYs.findIndex((y) => Math.abs(y - dot.y) <= 1) + 1;
      expect(string, `a string through ${dot.label}`).toBeGreaterThan(0);
      let fret = 0;
      if ((dot.x - nut.x) * towardsFrets > 0) {
        fret = positions.filter((x) => fromNut(x) < fromNut(dot.x)).length;
        const centre = (positions[fret - 1] + positions[fret]) / 2;
        expect(
          Math.abs(dot.x - centre),
          `${dot.label} centred in fret ${fret}`,
        ).toBeLessThanOrEqual(1);
      }
      return `${string} ${fret} ${dot.label}${dot.square ? ' root' : ''}`;
    })
    .sort();
}

/** AC8: 22 px across, and no two dots touching. */
function expectSizeAndNoOverlap({ dots }: Measured) {
  for (const dot of dots) {
    expect(Math.abs(dot.width - 22), dot.label).toBeLessThanOrEqual(1);
    expect(Math.abs(dot.height - 22), dot.label).toBeLessThanOrEqual(1);
  }
  // Gathered first: one expect per pair is too slow at 36 frets.
  const touching = dots.flatMap((a, index) =>
    dots
      .slice(index + 1)
      .filter((b) => a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top)
      .map((b) => `${a.label} at ${a.x},${a.y} and ${b.label} at ${b.x},${b.y}`),
  );
  expect(touching).toEqual([]);
}

/** AC6: open dots beyond the nut, clear of it and inside the drawing. */
function expectOpenDotsClear({ nut, svg, dots }: Measured, side: 'left' | 'right') {
  const open = dots.filter((dot) => (side === 'left' ? dot.x < nut.x : dot.x > nut.x));
  expect(open.length).toBeGreaterThan(0);
  for (const dot of open) {
    if (side === 'left') expect(dot.right).toBeLessThanOrEqual(nut.left);
    else expect(dot.left).toBeGreaterThanOrEqual(nut.right);
    expect(dot.left).toBeGreaterThanOrEqual(svg.left);
    expect(dot.right).toBeLessThanOrEqual(svg.right);
  }
}

/** AC7: at the start of its scroll, the box shows the nut and every open dot whole. */
function expectStartInView({ nut, box, dots }: Measured) {
  const open = dots.filter((dot) => Math.abs(dot.x - nut.x) < 30);
  expect(open.length).toBeGreaterThan(0);
  for (const part of [nut, ...open]) {
    expect(part.left).toBeGreaterThanOrEqual(box.left);
    expect(part.right).toBeLessThanOrEqual(box.right);
  }
}

/**
 * AC5: the ink of each label, found as the pixels that change when the labels are hidden, is all
 * inside its dot, and every dot has some.
 */
async function expectLabelsInside(page: Page) {
  await neck(page).scrollIntoViewIfNeeded();
  const { dots } = await measure(page);
  const before = await page.screenshot();
  const style = await page.addStyleTag({
    content: '.fretboard-note text { visibility: hidden }',
  });
  const after = await page.screenshot();
  await style.evaluate((element) => (element as Element).remove());
  const clip = (await neck(page).boundingBox())!;
  const result = await page.evaluate(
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
      const ink = dots.map(() => 0);
      const outside: string[] = [];
      for (let y = Math.ceil(clip.y); y < Math.floor(clip.y + clip.height); y += 1) {
        for (let x = Math.ceil(clip.x); x < Math.floor(clip.x + clip.width); x += 1) {
          const at = (y * a.width + x) * 4;
          // The neck's line edges may differ this much between any two screenshots.
          if ([0, 1, 2].every((c) => Math.abs(a.data[at + c] - b.data[at + c]) <= 24)) continue;
          const index = dots.findIndex((dot) => {
            const dx = Math.abs(x + 0.5 - dot.x);
            const dy = Math.abs(y + 0.5 - dot.y);
            return dot.square ? Math.max(dx, dy) <= 11 : Math.hypot(dx, dy) <= 11;
          });
          if (index < 0) outside.push(`${x},${y}`);
          else ink[index] += 1;
        }
      }
      return { ink, outside };
    },
    { pictures: [before.toString('base64'), after.toString('base64')], clip, dots },
  );
  expect(result.outside, 'label pixels outside every dot').toEqual([]);
  expect(Math.min(...result.ink)).toBeGreaterThanOrEqual(8);
}

/** AC5 and AC7: letters read left to right, the note's letter first, with no flip or stretch. */
async function expectLabelsReadNormally(page: Page) {
  const labels = await neck(page)
    .locator('.fretboard-note text')
    .evaluateAll((texts) =>
      (texts as SVGTextElement[]).map((text) => {
        const { a, b, c, d } = text.getScreenCTM()!;
        return {
          matrix: [a, b, c, d],
          starts: Array.from(
            { length: text.getNumberOfChars() },
            (_, index) => text.getStartPositionOfChar(index).x,
          ),
        };
      }),
    );
  expect(labels.length).toBeGreaterThan(0);
  for (const { matrix, starts } of labels) {
    expect(matrix).toEqual([1, 0, 0, 1]);
    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]).toBeGreaterThan(starts[index - 1]);
    }
  }
}

/** Chromium's accessibility tree: one image of this name, with nothing exposed inside it. */
async function expectOneImage(page: Page, name: string) {
  await expect(neck(page)).toHaveAccessibleName(name);
  expect(await scrollBox(page).ariaSnapshot()).toBe(`- 'img "${name}"'`);
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const images = nodes.filter((node) => String(node.name?.value).startsWith('Guitar fretboard'));
  expect(images.map((node) => [node.role?.value, node.name?.value])).toEqual([['image', name]]);
  const inside = [...(images[0].childIds ?? [])];
  const exposed: unknown[] = [];
  for (let id = inside.pop(); id !== undefined; id = inside.pop()) {
    const node = nodes.find((candidate) => candidate.nodeId === id);
    if (node && !node.ignored) exposed.push(node.role?.value);
    inside.push(...(node?.childIds ?? []));
  }
  expect(exposed).toEqual([]);
}

for (const { tonic, mode, scaleName, spelling, name } of [
  {
    tonic: 'C',
    mode: 'major',
    scaleName: 'C Major',
    spelling: C_MAJOR,
    name: `${PLAIN_NAME}, showing C Major: C, D, E, F, G, A, B; root C`,
  },
  {
    tonic: 'A',
    mode: 'minor',
    scaleName: 'A Natural minor (Aeolian)',
    // The same notes as C major, with A as the root.
    spelling: C_MAJOR,
    name: `${PLAIN_NAME}, showing A Natural minor (Aeolian): A, B, C, D, E, F, G; root A`,
  },
]) {
  test(`issue 10 AC1 AC2 AC5 AC6 AC8 AC13 AC14 AC15: an opened ${tonic} ${mode} track shows its default scale at every width`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: WIDTHS[0], height: 900 });
    await openTrack(page, testInfo, tonic, mode);

    await expect(chosen(page)).toHaveText(scaleName);
    await expectOneImage(page, name);

    for (const width of WIDTHS) {
      await test.step(`${width} px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await expect(async () => {
          const { svg, box } = await measure(page);
          expect(Math.abs(svg.width - Math.max(640, box.clientWidth))).toBeLessThanOrEqual(2);
        }).toPass();
        const drawn = await measure(page);
        expect(readDots(drawn)).toEqual(expectedDots(spelling, tonic));
        expectSizeAndNoOverlap(drawn);
        expectOpenDotsClear(drawn, 'left');
        expectStartInView(drawn);
        const control = (await picker(page).boundingBox())!;
        expect(control.y + control.height).toBeLessThanOrEqual(drawn.box.top);
        expect(await pageOverflow(page)).toBe(0);
        await page.screenshot({ path: testInfo.outputPath(`highlight-${width}.png`) });
      });
    }

    await page.setViewportSize({ width: 1024, height: 900 });
    await expectLabelsInside(page);
    await expectLabelsReadNormally(page);
  });
}

test('issue 10 AC14 AC15 AC3: opening a track with another key shows its scale, without a reload', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('one.mp3');
  folder.write('one.json', sidecar('A', 'major', 96));
  folder.write('two.mp3');
  folder.write('two.json', sidecar('C', 'major', 96));
  await page.goto(libraryUrl(folder.name));
  await mark(page);

  await page.getByRole('link', { name: /one\.mp3/ }).click();
  await expect(chosen(page)).toHaveText('A Major');
  expect(readDots(await measure(page))).toEqual(expectedDots(A_MAJOR, 'A'));

  await page.goBack();
  await page.getByRole('link', { name: /two\.mp3/ }).click();
  await expect(chosen(page)).toHaveText('C Major');
  await expect(picker(page)).toHaveCount(1);
  expect(readDots(await measure(page))).toEqual(expectedDots(C_MAJOR, 'C'));
  expect(await readMark(page)).toBe('kept');
});

test('issue 10 AC2 AC9: dots are painted over the neck with contrast, and roots are square', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo, 'A', 'major');
  await neck(page).scrollIntoViewIfNeeded();
  const drawn = await measure(page);
  // Later in the drawing is on top: the dots come after everything else on the neck.
  expect(
    await neck(page).evaluate((svg) => {
      const first = svg.querySelector('.fretboard-note')!;
      return Array.from(
        svg.querySelectorAll('.fretboard-string, .fretboard-wire, .fretboard-marker'),
      ).every((part) => part.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  ).toBe(true);
  const labelColours = await neck(page)
    .locator('.fretboard-note text')
    .evaluateAll((texts) => texts.map((text) => getComputedStyle(text).fill));
  const lettered = await page.screenshot();
  // Without the labels, so that the pixels sampled are the dot's own.
  await page.addStyleTag({ content: '.fretboard-note text { visibility: hidden }' });
  const picture = await page.screenshot();
  const bare = {
    x: (drawn.nut.x + Math.min(...drawn.wires.map((wire) => wire.x))) / 2,
    y: (drawn.strings[0].y + drawn.strings[1].y) / 2,
  };

  const samples = await page.evaluate(
    async ({ data, lettered, dots, bare, labelColours }) => {
      const load = async (png: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        context.drawImage(image, 0, 0);
        return (x: number, y: number) =>
          Array.from(context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3));
      };
      const pixel = await load(data);
      const labelled = await load(lettered);
      // WCAG 2 relative luminance and contrast ratio.
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrast = (a: number[], b: number[]) => {
        const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
        return (light + 0.05) / (dark + 0.05);
      };
      const far = (a: number[], b: number[]) => a.some((c, index) => Math.abs(c - b[index]) > 2);
      const neckColour = pixel(bare.x, bare.y);
      return dots.map((dot, index) => {
        const fill = pixel(dot.x, dot.y - 5);
        // The label as painted: its strongest pixel, in the middle of the dot.
        let painted = 1;
        for (let dx = -7; dx <= 7; dx += 1) {
          for (let dy = -5; dy <= 5; dy += 1) {
            painted = Math.max(painted, contrast(labelled(dot.x + dx, dot.y + dy), fill));
          }
        }
        return {
          label: dot.label,
          painted,
          square: dot.square,
          againstNeck: contrast(fill, neckColour),
          labelAgainstDot: contrast(labelColours[index].match(/\d+/g)!.map(Number), fill),
          // Where the string would run across the dot if it were painted on top.
          overString: [-8, 8].every((dx) => !far(pixel(dot.x + dx, dot.y), fill)),
          // Points near the corners: inside a rounded square, outside a circle.
          corners: [
            [-9, -9],
            [8, -9],
            [-9, 8],
            [8, 8],
          ].filter(([dx, dy]) => !far(pixel(dot.x + dx, dot.y + dy), fill)).length,
          fill: fill.join(),
        };
      });
    },
    {
      data: picture.toString('base64'),
      lettered: lettered.toString('base64'),
      dots: drawn.dots,
      bare,
      labelColours,
    },
  );

  for (const sample of samples) {
    expect(sample.againstNeck, sample.label).toBeGreaterThanOrEqual(3);
    expect(sample.labelAgainstDot, sample.label).toBeGreaterThanOrEqual(4.5);
    expect(sample.painted, sample.label).toBeGreaterThanOrEqual(4.5);
    expect(sample.overString, sample.label).toBe(true);
    expect(sample.square, sample.label).toBe(sample.label === 'A');
    expect(sample.corners, sample.label).toBe(sample.label === 'A' ? 4 : 0);
  }
  // AC2: the colour differs too.
  const fills = (root: boolean) =>
    new Set(samples.filter((sample) => sample.square === root).map((sample) => sample.fill));
  expect(fills(true).size).toBe(1);
  expect(fills(false).size).toBe(1);
  expect([...fills(true)]).not.toEqual([...fills(false)]);
});

test('issue 10 AC1 AC2: C major over 3 frets is exactly these 17 dots', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  await show(page, { selection: select('C', 0, 'major'), fretCount: 3 });

  expect(readDots(await measure(page))).toEqual(
    [
      ['6 0 E', '6 1 F', '6 3 G'],
      ['5 0 A', '5 2 B', '5 3 C root'],
      ['4 0 D', '4 2 E', '4 3 F'],
      ['3 0 G', '3 2 A'],
      ['2 0 B', '2 1 C root', '2 3 D'],
      ['1 0 E', '1 1 F', '1 3 G'],
    ]
      .flat()
      .sort(),
  );
});

test('issue 10 AC3 AC13: a change of root or scale replaces the dots and the name, without a reload', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  await mark(page);

  for (const [selection, spelling, root, name] of [
    [
      select('C', 0, 'major'),
      C_MAJOR,
      'C',
      `${PLAIN_NAME}, showing C Major: C, D, E, F, G, A, B; root C`,
    ],
    [
      select('A', 0, 'minor-pentatonic'),
      A_MINOR_PENTATONIC,
      'A',
      `${PLAIN_NAME}, showing A Minor pentatonic: A, C, D, E, G; root A`,
    ],
    [
      select('C', 0, 'minor-pentatonic'),
      C_MINOR_PENTATONIC,
      'C',
      `${PLAIN_NAME}, showing C Minor pentatonic: C, Eb, F, G, Bb; root C`,
    ],
  ] as const) {
    await test.step(name, async () => {
      await show(page, { selection });
      expect(readDots(await measure(page))).toEqual(expectedDots(spelling, root));
      await expectOneImage(page, name);
    });
  }
  expect(await readMark(page)).toBe('kept');
});

test('issue 10 AC5: D# harmonic minor and Gb blues are spelled as the scale spells them', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const [selection, spelling, root] of [
    [select('D', 1, 'harmonic-minor'), D_SHARP_HARMONIC_MINOR, 'D#'],
    [select('G', -1, 'blues'), G_FLAT_BLUES, 'Gb'],
  ] as const) {
    for (const orientation of ['right-handed', 'left-handed'] as const) {
      await test.step(`${root} ${orientation}`, async () => {
        await show(page, { selection, orientation });
        expect(readDots(await measure(page))).toEqual(expectedDots(spelling, root));
        await expectLabelsInside(page);
        await expectLabelsReadNormally(page);
      });
    }
  }
});

test('issue 10 AC6 AC11: without a scale there are no dots or message, and the nut does not move', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const orientation of ['right-handed', 'left-handed'] as const) {
    for (const width of [360, 1024]) {
      await test.step(`${orientation} ${width} px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await show(page, { orientation });
        const without = await measure(page);
        expect(without.dots).toEqual([]);
        // The one message is the Practice view's own, about there being no track.
        await expect(page.locator('.panel-body .message')).toHaveText([/^No track is selected/]);
        await expect(neck(page)).toHaveAccessibleName(
          `Guitar fretboard, 6 strings, 22 frets, ${orientation}`,
        );

        await show(page, { orientation, selection: select('A', 0, 'major') });
        const withScale = await measure(page);
        expect(withScale.dots.length).toBeGreaterThan(0);
        expect(Math.abs(withScale.nut.x - without.nut.x)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(withScale.svg.width - without.svg.width)).toBeLessThanOrEqual(0.5);
      });
    }
  }
});

test('issue 10 AC6 AC7: left-handed mirrors the dots, and both start with the open strings in view', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  const selection = select('A', 0, 'major');

  for (const width of [360, 1024]) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      // Fresh each time, so that each box is at the start of its scroll.
      await page.reload();
      await show(page, { selection });
      const right = await measure(page);
      expectStartInView(right);
      await page.reload();
      await show(page, { selection, orientation: 'left-handed' });
      const left = await measure(page);
      if (width === 360) expect(left.box.scrollWidth).toBeGreaterThan(left.box.clientWidth);
      expectStartInView(left);
      expectOpenDotsClear(left, 'right');
      expectSizeAndNoOverlap(left);
      expect(readDots(left)).toEqual(expectedDots(A_MAJOR, 'A'));
      await expectLabelsReadNormally(page);
      expect(await pageOverflow(page)).toBe(0);

      // Every dot is the mirror image of a right-handed one with the same label.
      const places = ({ svg, dots }: Measured, mirrored: boolean) =>
        dots
          .map((dot) => {
            const x = mirrored ? svg.right - dot.x : dot.x - svg.left;
            return `${Math.round(dot.y - svg.top)} ${x.toFixed(0)} ${dot.label}`;
          })
          .sort();
      expect(places(left, true)).toEqual(places(right, false));
      // String 1 (high E, open E at the top) stays at the top.
      const top = left.dots.filter((dot) => dot.y === Math.min(...left.dots.map((d) => d.y)));
      expect(readDots({ ...left, dots: top })).toContain('1 0 E');
      await page.screenshot({ path: testInfo.outputPath(`left-handed-${width}.png`) });
    });
  }
  await expectLabelsInside(page);
});

test('issue 10 AC8: every fret count keeps 22 px dots apart, on a neck that scrolls in its box', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  const selection = select('C', 0, 'major');

  const check = async (fretCount: number, width: number) => {
    await show(page, { selection, fretCount });
    const drawn = await measure(page);
    // From AC8: the larger of 640 px and 26 px times (fret count + 1).
    const least = Math.max(640, 26 * (fretCount + 1));
    expect(drawn.svg.width, `${fretCount} frets`).toBeGreaterThanOrEqual(least - 0.5);
    expect(Math.abs(drawn.svg.width - Math.max(least, drawn.box.clientWidth))).toBeLessThanOrEqual(
      2,
    );
    if (width === 360) {
      // The box itself scrolls to the end: a wider neck that is only cut off would not move.
      const scrolled = await scrollBox(page).evaluate((box) => {
        box.scrollLeft = box.scrollWidth;
        const end = box.scrollLeft;
        box.scrollLeft = 0;
        return end;
      });
      expect(Math.abs(scrolled - (drawn.svg.width - drawn.box.clientWidth))).toBeLessThanOrEqual(2);
    }
    expectSizeAndNoOverlap(drawn);
    expectOpenDotsClear(drawn, 'left');
    expect(await pageOverflow(page)).toBe(0);
    return drawn;
  };

  await page.setViewportSize({ width: 360, height: 900 });
  for (let fretCount = 1; fretCount <= 36; fretCount += 1) await check(fretCount, 360);
  for (const width of [640, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const fretCount of [1, 24, 36]) {
      expect(readDots(await check(fretCount, width))).toEqual(
        expectedDots(C_MAJOR, 'C', fretCount),
      );
    }
  }
});

test('issue 10 AC10: the root octave is ignored', async ({ page }, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  await show(page, {
    selection: { root: { letter: 'A', alter: 0, octave: 2 }, scale: scale('major') },
  });

  // Includes places below A2, such as the open low E, and far above it.
  expect(readDots(await measure(page))).toEqual(expectedDots(A_MAJOR, 'A'));
  await expect(neck(page)).toHaveAccessibleName(
    `${PLAIN_NAME}, showing A Major: A, B, C#, D, E, F#, G#; root A`,
  );
});

test('issue 10 AC12: a scale that cannot be spelled empties the neck and says why', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const [selection, message] of [
    [select('B', 2, 'major'), /^Cannot show B## Major: .*more than a double sharp or flat\.$/],
    [
      {
        root: { letter: 'C', alter: 0 },
        scale: { id: 'bad', name: 'Bad scale', intervals: ['P1', 'X9'], degrees: ['1', '2'] },
      },
      /^Cannot show C Bad scale: .*X9/,
    ],
  ] as const) {
    await test.step(String(message), async () => {
      // An earlier selection, whose dots must go.
      await show(page, { selection: select('C', 0, 'major') });
      await expect(neck(page).locator('.fretboard-note').first()).toBeVisible();
      await expect(page.getByText(/^Cannot show/)).toHaveCount(0);

      await show(page, { selection });
      await expect(page.getByText(message)).toBeVisible();
      await expect(neck(page)).toBeVisible();
      await expect(neck(page)).toHaveAccessibleName(PLAIN_NAME);
      await expect(neck(page).locator('.fretboard-note')).toHaveCount(0);
      expect((await measure(page)).wires).toHaveLength(22);
    });
  }
  // The rest of the view still works.
  await page.getByRole('link', { name: 'Go to the Library' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Library');
});

// Neither C major nor A minor has a sharp or flat tonic, which the view could lose.
for (const { tonic, mode, scaleName, spelling } of [
  {
    tonic: 'Bb',
    mode: 'minor',
    scaleName: 'Bb Natural minor (Aeolian)',
    spelling: { Bb: 10, C: 0, Db: 1, Eb: 3, F: 5, Gb: 6, Ab: 8 },
  },
  {
    tonic: 'F#',
    mode: 'major',
    scaleName: 'F# Major',
    spelling: { 'F#': 6, 'G#': 8, 'A#': 10, B: 11, 'C#': 1, 'D#': 3, 'E#': 5 },
  },
]) {
  test(`issue 10 AC14 AC15 AC5: an opened ${tonic} ${mode} track keeps the tonic's sharp or flat`, async ({
    page,
  }, testInfo) => {
    await openTrack(page, testInfo, tonic, mode);

    await expect(chosen(page)).toHaveText(scaleName);
    expect(readDots(await measure(page))).toEqual(expectedDots(spelling, tonic));
    await expect(neck(page)).toHaveAccessibleName(
      `${PLAIN_NAME}, showing ${scaleName}: ${Object.keys(spelling).join(', ')}; root ${tonic}`,
    );
  });
}

test('issue 10 AC4: every scale is drawn as the mapping engine finds it', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  const roots = [
    { letter: 'C', alter: 0 },
    { letter: 'F', alter: 1 },
    { letter: 'B', alter: -1 },
  ] as const;
  let compared = 0;

  for (const [index, candidate] of SCALES.entries()) {
    for (const [turn, root] of roots.entries()) {
      const fretCount = [22, 12, 36][(index + turn) % 3];
      const orientation = turn === 1 ? 'left-handed' : 'right-handed';
      await test.step(`${formatNote(root)} ${candidate.id}, ${fretCount} frets`, async () => {
        const notes = scaleNotes(root, candidate);
        if (!notes.ok) return;
        const positions = findPositions(notes.value, { frets: { first: 0, last: fretCount } });
        if (!positions.ok) throw new Error(positions.error.message);
        await show(page, { selection: { root, scale: candidate }, fretCount, orientation });
        const drawn = readDots(await measure(page)).map((dot) => dot.replace(' root', ''));
        expect(drawn.sort()).toEqual(
          positions.value
            .map((p) => `${p.string} ${p.fret} ${formatNote(notes.value[p.noteIndex])}`)
            .sort(),
        );
        compared += 1;
      });
    }
  }
  // Not passing by skipping: nearly every one of these can be spelled.
  expect(compared).toBeGreaterThanOrEqual(SCALES.length * 2);
});

test('issue 10 AC1 AC7 AC8: a 36 fret neck starts at its nut and keeps its dots while scrolled', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);
  const selection = select('D', 1, 'harmonic-minor');

  for (const orientation of ['right-handed', 'left-handed'] as const) {
    for (const width of [360, 800]) {
      await test.step(`${orientation} ${width} px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await page.reload();
        await show(page, { selection, orientation, fretCount: 36 });
        const start = await measure(page);
        expect(start.box.scrollWidth).toBeGreaterThan(start.box.clientWidth);
        expectStartInView(start);
        expectOpenDotsClear(start, orientation === 'left-handed' ? 'right' : 'left');

        // To the far end: a left-handed box is right-to-left, so it scrolls below zero.
        const scrolled = await scrollBox(page).evaluate((box) => {
          box.scrollLeft = box.classList.contains('left-handed')
            ? -box.scrollWidth
            : box.scrollWidth;
          return box.scrollLeft;
        });
        expect(Math.sign(scrolled)).toBe(orientation === 'left-handed' ? -1 : 1);
        const end = await measure(page);
        expect(readDots(end)).toEqual(expectedDots(D_SHARP_HARMONIC_MINOR, 'D#', 36));
        expectSizeAndNoOverlap(end);
        // The last wire has come into the box.
        const xs = end.wires.map((wire) => wire.x);
        const last = orientation === 'left-handed' ? Math.min(...xs) : Math.max(...xs);
        expect(last).toBeGreaterThanOrEqual(end.box.left);
        expect(last).toBeLessThanOrEqual(end.box.right);
        expect(await pageOverflow(page)).toBe(0);
      });
    }
  }
});

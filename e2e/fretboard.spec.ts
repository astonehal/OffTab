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

const NAME = 'Guitar fretboard, 6 strings, 22 frets, right-handed';
/** The name in the Practice view for the A major track these tests open (issue 10 AC13, AC14). */
const TRACK_NAME = `${NAME}, showing A Major: A, B, C#, D, E, F#, G#; root A`;
const WIDTHS = [1920, 1024, 800, 640, 360];
/** Dots by fret up to 22 (AC1); a double dot is listed twice. */
const DOTS_TO_22 = [3, 5, 7, 9, 12, 12, 15, 17, 19, 21];
const DOTS_TO_36 = [...DOTS_TO_22, 24, 24, 27, 29, 31, 33, 36, 36];

const neck = (page: Page) => page.getByRole('img', { name: /^Guitar fretboard/ });
// The box has no role of its own.
const scrollBox = (page: Page) => page.locator('.fretboard-scroll');
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { marker: 'kept' }));
const readMark = (page: Page) => page.evaluate(() => (window as { marker?: string }).marker);

async function openTrack(page: Page, testInfo: TestInfo) {
  const folder = trackFolder(testInfo);
  folder.write('blues.mp3');
  folder.write('blues.json', sidecar('A', 'major', 96));
  await page.goto(practiceUrl(`${folder.name}/blues.mp3`));
  await expect(neck(page)).toBeVisible();
  await audioReady(page);
}

/** Draws a fretboard with other props, in the Practice view with no track. Dev server only. */
async function showInHarness(
  page: Page,
  props: { fretCount?: number; orientation?: 'right-handed' | 'left-handed' },
) {
  await page.evaluate(async (fretboardProps) => {
    const path = '/e2e/fretboardHarness.tsx';
    const harness: typeof import('./fretboardHarness') = await import(/* @vite-ignore */ path);
    harness.showFretboard(fretboardProps);
  }, props);
}

async function openHarness(page: Page) {
  await page.goto('/practice');
  await expect(page.getByText('No track is selected.')).toBeVisible();
}

const devOnly = (testInfo: TestInfo) =>
  test.skip(
    testInfo.project.name !== 'chromium-dev',
    'imports the harness from the dev server, which the built app does not serve',
  );

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Where everything is drawn, in CSS pixels on the screen. */
function measure(page: Page) {
  return neck(page).evaluate((svg) => {
    const rect = (element: Element) => {
      const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
      return { left, right, top, bottom, width, height, x: left + width / 2, y: top + height / 2 };
    };
    const all = (selector: string) => Array.from(svg.querySelectorAll<SVGGElement>(selector));
    // The stroke as drawn: its width, times any scaling across the line.
    const line = (element: SVGGElement, across: 'a' | 'd') => ({
      ...rect(element),
      thickness:
        parseFloat(getComputedStyle(element).strokeWidth) * element.getScreenCTM()![across],
    });
    const box = svg.parentElement!;
    const panel = box.closest('.panel-body')!;
    const padding = getComputedStyle(panel);
    return {
      svg: rect(svg),
      box: {
        ...rect(box),
        clientWidth: box.clientWidth,
        scrollWidth: box.scrollWidth,
        clientHeight: box.clientHeight,
        scrollHeight: box.scrollHeight,
        scrollLeft: box.scrollLeft,
      },
      panel: rect(panel),
      available:
        panel.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight),
      strings: all('.fretboard-string').map((element) => line(element, 'd')),
      wires: all('.fretboard-wire').map((element) => line(element, 'a')),
      nut: rect(svg.querySelector('.fretboard-nut')!),
      dots: all('.fretboard-marker').map(rect),
    };
  });
}

type Measured = Awaited<ReturnType<typeof measure>>;

/** Nut to last wire, in fret order, whichever side the nut is on. */
function fretPositions({ nut, wires }: Measured) {
  const fromNut = wires
    .map((wire) => wire.x)
    .sort((a, b) => Math.abs(a - nut.x) - Math.abs(b - nut.x));
  return [nut.x, ...fromNut];
}

/**
 * AC1: the strings run level from the nut to the last wire, and the nut and wires stand upright
 * across all six of them.
 */
function expectFullLengthNeck(drawn: Measured) {
  const { nut, wires, strings } = drawn;
  const ends = fretPositions(drawn);
  const last = ends[ends.length - 1];
  for (const string of strings) {
    expect(string.height).toBe(0);
    expect(Math.abs(string.left - Math.min(nut.x, last))).toBeLessThanOrEqual(1);
    expect(Math.abs(string.right - Math.max(nut.x, last))).toBeLessThanOrEqual(1);
  }
  const ys = strings.map((string) => string.y);
  for (const upright of [nut, ...wires]) {
    expect(upright.top).toBeLessThan(Math.min(...ys));
    expect(upright.bottom).toBeGreaterThan(Math.max(...ys));
  }
  for (const wire of wires) expect(wire.width).toBe(0);
}

/** AC2: right-handed has the nut on the left of every wire, left-handed on the right. */
function expectNutSide({ nut, wires }: Measured, side: 'left' | 'right') {
  for (const wire of wires) {
    if (side === 'left') expect(wire.x).toBeGreaterThan(nut.x);
    else expect(wire.x).toBeLessThan(nut.x);
  }
}

/** AC9: from the top string down, each is thicker than the one above. */
function expectThickerDownwards({ strings }: Measured) {
  const downwards = [...strings].sort((a, b) => a.y - b.y).map((string) => string.thickness);
  for (let index = 1; index < downwards.length; index += 1) {
    expect(downwards[index]).toBeGreaterThan(downwards[index - 1]);
  }
}

/** AC3: equal fret spaces, and nothing outside the drawing or cut off by the boxes around it. */
function expectSoundGeometry(drawn: Measured) {
  const positions = fretPositions(drawn);
  const spaces = positions.slice(1).map((x, index) => Math.abs(x - positions[index]));
  expect(Math.max(...spaces) - Math.min(...spaces)).toBeLessThanOrEqual(1);

  const { svg, box, panel } = drawn;
  const parts = [
    drawn.nut,
    ...drawn.dots,
    ...drawn.strings.map((string) => ({
      ...string,
      top: string.top - string.thickness / 2,
      bottom: string.bottom + string.thickness / 2,
    })),
    ...drawn.wires.map((wire) => ({
      ...wire,
      left: wire.left - wire.thickness / 2,
      right: wire.right + wire.thickness / 2,
    })),
  ];
  for (const part of parts) {
    expect(part.left).toBeGreaterThanOrEqual(svg.left);
    expect(part.right).toBeLessThanOrEqual(svg.right);
    expect(part.top).toBeGreaterThanOrEqual(svg.top);
    expect(part.bottom).toBeLessThanOrEqual(svg.bottom);
  }
  // The box scrolls to all of the width and shows all of the height; the panel does not cut it.
  expect(box.scrollWidth).toBeGreaterThanOrEqual(Math.floor(svg.width));
  expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight);
  expect(box.clientHeight).toBeGreaterThanOrEqual(svg.height);
  expect(box.left).toBeGreaterThanOrEqual(panel.left);
  expect(box.right).toBeLessThanOrEqual(panel.right);
}

/** Frets of the dots, and each dot halfway along its fret and between the right strings. */
function dotFrets(drawn: Measured) {
  const positions = fretPositions(drawn);
  const fromNut = (x: number) => Math.abs(x - drawn.nut.x);
  const stringY = drawn.strings.map((string) => string.y).sort((a, b) => a - b);
  const between = (upper: number) => (stringY[upper - 1] + stringY[upper]) / 2;
  const frets = drawn.dots.map((dot) => {
    const fret = positions.filter((x) => fromNut(x) < fromNut(dot.x)).length;
    const centre = (positions[fret - 1] + positions[fret]) / 2;
    expect(Math.abs(dot.x - centre)).toBeLessThanOrEqual(1);
    const heights = fret % 12 === 0 ? [between(2), between(4)] : [between(3)];
    expect(Math.min(...heights.map((y) => Math.abs(dot.y - y)))).toBeLessThanOrEqual(1);
    return fret;
  });
  // Both heights of a double dot are used.
  for (const fret of frets.filter((dotFret) => dotFret % 12 === 0)) {
    const ys = drawn.dots.filter((_, index) => frets[index] === fret).map((dot) => dot.y);
    expect(new Set(ys.map(Math.round)).size).toBe(2);
  }
  return frets.sort((a, b) => a - b);
}

/** The nut is inside the part of the box that shows. */
async function expectNutInView(page: Page) {
  const { nut, box } = await measure(page);
  expect(nut.left).toBeGreaterThanOrEqual(box.left);
  expect(nut.right).toBeLessThanOrEqual(box.right);
}

/** Presses Tab until `target` has focus, as a keyboard user would. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  // The page's stops before the neck: the links, the player, the scale, labels and view.
  for (let press = 0; press < 15; press += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(target).toBeFocused();
}

const scrollLeft = (page: Page) => scrollBox(page).evaluate((box) => box.scrollLeft);

/**
 * How many pixels differ visibly between two screenshots. With a drop-down on the page, Chromium
 * may draw the edges of the neck's lines up to 18 steps of 255 differently from one screenshot to
 * the next, with nothing touched, so differences of 24 or less do not count.
 */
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

test('issue 9 AC1 AC2 AC3 AC9: the default neck is a right-handed SVG that keeps its shapes at every width, without a reload', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: WIDTHS[0], height: 900 });
  await openTrack(page, testInfo);
  await mark(page);
  expect(await neck(page).evaluate((element) => element.namespaceURI)).toBe(
    'http://www.w3.org/2000/svg',
  );
  const drawnWidths: number[] = [];
  let firstThicknesses: number[] | undefined;

  // And back to wide, so that widening is seen to be followed as well as narrowing.
  for (const width of [...WIDTHS, WIDTHS[0]]) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(async () => {
        const { svg, available } = await measure(page);
        expect(Math.abs(svg.width - Math.max(640, available))).toBeLessThanOrEqual(2);
      }).toPass();
      const drawn = await measure(page);
      drawnWidths.push(drawn.svg.width);

      expect(drawn.svg.width).toBeGreaterThanOrEqual(640);
      expect(Math.abs(drawn.svg.height - 200)).toBeLessThanOrEqual(1);
      expect(drawn.strings).toHaveLength(6);
      expect(drawn.wires).toHaveLength(22);
      expect(dotFrets(drawn)).toEqual(DOTS_TO_22);
      for (const dot of drawn.dots) {
        expect(Math.abs(dot.width - dot.height)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(dot.width - 12)).toBeLessThanOrEqual(0.5);
      }
      // Fixed pixel sizes, so each is the same at every width and at least 1.
      const strings = [...drawn.strings].sort((a, b) => a.y - b.y);
      for (const [index, expected] of [1, 1.5, 2, 2.5, 3, 3.5].entries()) {
        expect(Math.abs(strings[index].thickness - expected)).toBeLessThanOrEqual(0.5);
        expect(strings[index].thickness).toBeGreaterThanOrEqual(1);
      }
      for (const wire of drawn.wires) expect(Math.abs(wire.thickness - 2)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(drawn.nut.width - 8)).toBeLessThanOrEqual(0.5);
      // AC3: the same at every width, which the sizes above allow to vary by 1 px.
      const thicknesses = [
        ...[...strings, ...drawn.wires].map((part) => part.thickness),
        drawn.nut.width,
      ];
      firstThicknesses ??= thicknesses;
      for (const [index, thickness] of thicknesses.entries()) {
        expect(Math.abs(thickness - firstThicknesses[index])).toBeLessThanOrEqual(0.5);
      }
      expectThickerDownwards(drawn);
      expectNutSide(drawn, 'left');
      expectFullLengthNeck(drawn);
      expectSoundGeometry(drawn);
      expect(await pageOverflow(page)).toBe(0);
      await page.screenshot({ path: testInfo.outputPath(`fretboard-${width}.png`) });
    });
  }

  // The widths really differ, so the checks above saw the drawing change.
  expect(new Set(drawnWidths.map(Math.round)).size).toBeGreaterThanOrEqual(3);
  expect(await readMark(page)).toBe('kept');
});

/**
 * The computed styles that show on the scroll box and everything in it. Catches what the
 * screenshot tolerance lets through, such as a hover background in one of the app's own colours.
 */
const paintedStyles = (page: Page) =>
  scrollBox(page).evaluate((box) =>
    [box, ...box.querySelectorAll('*')].map((element) => {
      const style = getComputedStyle(element);
      return [
        'fill',
        'stroke',
        'stroke-width',
        'color',
        'background-color',
        'background-image',
        'border-color',
        'box-shadow',
        'outline',
        'opacity',
        'visibility',
        'display',
        'filter',
        'transform',
      ]
        .map((name) => `${name}: ${style.getPropertyValue(name)}`)
        .join('; ');
    }),
  );

test('issue 9 AC4: clicking and hovering change nothing, and there are no controls or names', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo);
  const address = page.url();
  await expect(scrollBox(page).locator('button, input, select, a, title, [title]')).toHaveCount(0);
  // The only text is what issue 10 adds, note labels and fret numbers: no names, no captions.
  const otherText = await scrollBox(page).evaluate((box) => {
    const copy = box.cloneNode(true) as Element;
    for (const notes of copy.querySelectorAll('.fretboard-notes, .fretboard-numbers'))
      notes.remove();
    return copy.textContent;
  });
  expect(otherText).toBe('');

  for (const width of [1024, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await neck(page).scrollIntoViewIfNeeded();
    const { box, dots, strings, nut } = await measure(page);
    const clip = {
      x: box.left - 6,
      y: box.top - 6,
      width: box.width + 12,
      height: box.height + 12,
    };
    // Taken until two in a row agree: Chromium now and then draws one pixel on a root dot's rounded
    // corner differently, once. A change the app makes stays in every picture.
    const shot = () => page.screenshot({ clip, animations: 'disabled' });
    const picture = async () => {
      let latest = await shot();
      await expect(async () => {
        const previous = latest;
        latest = await shot();
        expect(await changedPixels(page, previous, latest)).toBe(0);
      }).toPass({ intervals: [0], timeout: 5000 });
      return latest;
    };
    await page.mouse.move(0, 0);
    const before = await picture();
    const styles = await paintedStyles(page);
    const markup = await scrollBox(page).innerHTML();
    await neck(page).evaluate((svg) => {
      svg.addEventListener('click', () => svg.setAttribute('data-clicks', 'seen'), { once: true });
    });

    const points = [
      { x: dots[0].x, y: dots[0].y },
      { x: nut.x + 20, y: strings[0].y },
      { x: nut.x, y: nut.y },
    ];
    for (const point of points) {
      await page.mouse.move(point.x, point.y);
      expect(await changedPixels(page, before, await picture())).toBe(0);
      expect(await paintedStyles(page)).toEqual(styles);
      // Screenshots leave out the pointer, which must not suggest there is something to click.
      const cursor = await page.evaluate(
        ({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor,
        point,
      );
      expect(cursor).toBe('auto');
      await page.mouse.click(point.x, point.y);
      expect(await changedPixels(page, before, await picture())).toBe(0);
      expect(await paintedStyles(page)).toEqual(styles);
    }

    // Positive control: the clicks did reach the neck.
    await expect(neck(page)).toHaveAttribute('data-clicks', 'seen');
    await neck(page).evaluate((svg) => svg.removeAttribute('data-clicks'));
    expect(await scrollBox(page).innerHTML()).toBe(markup);
    expect(page.url()).toBe(address);
    // Positive control: the pictures do show a change to one dot.
    await neck(page).evaluate((svg) => {
      svg.querySelector<SVGElement>('.fretboard-marker')!.style.fill = 'red';
    });
    expect(await changedPixels(page, before, await picture())).toBeGreaterThan(0);
    await neck(page).evaluate((svg) => {
      svg.querySelector<SVGElement>('.fretboard-marker')!.style.fill = '';
    });
  }
});

test('issue 9 AC5: the fretboard is below the key and tempo of an opened track', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('blues.mp3');
  folder.write('blues.json', sidecar('A', 'major', 96));
  await page.goto(libraryUrl(folder.name));
  await page.getByRole('link', { name: /blues/ }).click();

  await expect(neck(page)).toHaveCount(1);
  await expect(neck(page)).toHaveAccessibleName(TRACK_NAME);
  for (const fact of ['A major', '96 BPM']) {
    const above = (await page.getByText(fact, { exact: true }).boundingBox())!;
    expect(above.y + above.height).toBeLessThanOrEqual((await neck(page).boundingBox())!.y);
  }
});

test('issue 9 AC5: no fretboard without an opened track', async ({
  page,
  expectedErrors,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('good.mp3');
  folder.write('good.json', sidecar('A', 'major', 96));
  folder.write('broken.mp3');
  folder.write('broken.json', '{}');
  folder.write('bare.mp3');

  await page.goto('/practice');
  await expect(page.getByText('No track is selected.')).toBeVisible();
  await expect(neck(page)).toHaveCount(0);

  await page.goto(practiceUrl(`${folder.name}/gone.mp3`));
  await expect(page.getByText(/could not be found/)).toBeVisible();
  await expect(neck(page)).toHaveCount(0);

  await page.goto(practiceUrl(`${folder.name}/broken.mp3`));
  await expect(page.getByText(/cannot be opened/)).toBeVisible();
  await expect(neck(page)).toHaveCount(0);

  // No sidecar at all.
  await page.goto(practiceUrl(`${folder.name}/bare.mp3`));
  await expect(page.getByText(/cannot be opened/)).toBeVisible();
  await expect(neck(page)).toHaveCount(0);

  // Loading, then a failed request.
  expectedErrors.push(/net::ERR_FAILED/);
  let fail = () => {};
  const held = new Promise<void>((resolve) => (fail = resolve));
  await page.route('**/api/tracks*', async (route) => {
    await held;
    await route.abort('failed');
  });
  await page.goto(practiceUrl(`${folder.name}/good.mp3`));
  await expect(page.getByRole('status')).toHaveText('Loading the track...');
  await expect(neck(page)).toHaveCount(0);
  fail();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(neck(page)).toHaveCount(0);

  // Positive control: the same address shows it once the request works.
  await page.unroute('**/api/tracks*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(neck(page)).toBeVisible();
});

test('issue 9 AC6: a narrow neck scrolls in its own box, from the nut, also by keyboard', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await openTrack(page, testInfo);

  const { box } = await measure(page);
  expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
  expect(box.scrollLeft).toBe(0);
  await expectNutInView(page);
  expect(await pageOverflow(page)).toBe(0);

  await tabTo(page, scrollBox(page));
  await expect(scrollBox(page)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scrollLeft(page)).toBeGreaterThan(0);
  expect(await pageOverflow(page)).toBe(0);
});

test('issue 9 AC6 AC2: a left-handed neck is mirrored and starts scrolled to its nut', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await page.setViewportSize({ width: 360, height: 900 });
  await openHarness(page);
  await showInHarness(page, { orientation: 'left-handed' });
  await expect(neck(page)).toHaveAccessibleName(
    'Guitar fretboard, 6 strings, 22 frets, left-handed',
  );

  const narrow = await measure(page);
  expect(narrow.box.scrollWidth).toBeGreaterThan(narrow.box.clientWidth);
  expect(narrow.wires).toHaveLength(22);
  expectNutSide(narrow, 'right');
  expectFullLengthNeck(narrow);
  expectThickerDownwards(narrow);
  expect(dotFrets(narrow)).toEqual(DOTS_TO_22);
  expectSoundGeometry(narrow);
  await expectNutInView(page);
  expect(await pageOverflow(page)).toBe(0);
  // String 1, the thinnest, stays at the top.
  const thicknesses = [...narrow.strings].sort((a, b) => a.y - b.y).map((s) => s.thickness);
  expect(thicknesses).toEqual([1, 1.5, 2, 2.5, 3, 3.5]);

  await tabTo(page, scrollBox(page));
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => scrollLeft(page)).toBeLessThan(0);

  // Wide, then narrow again without having scrolled: the nut is still in view.
  await page.reload();
  await page.setViewportSize({ width: 1024, height: 900 });
  await showInHarness(page, { orientation: 'left-handed' });
  await expect(neck(page)).toBeVisible();
  await expectNutInView(page);
  await page.setViewportSize({ width: 360, height: 900 });
  await expect.poll(async () => (await measure(page)).box.width).toBeLessThan(360);
  await expectNutInView(page);
});

test('issue 9 AC2 AC7: 1, 12, 24 and 36 frets draw that many wires, with dots up to the last', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const [fretCount, frets, dots] of [
    [1, '1 fret', []],
    [12, '12 frets', DOTS_TO_36.filter((fret) => fret <= 12)],
    [24, '24 frets', DOTS_TO_36.filter((fret) => fret <= 24)],
    [36, '36 frets', DOTS_TO_36],
  ] as const) {
    await test.step(frets, async () => {
      // Both props given, as AC2 has it.
      await showInHarness(page, { fretCount, orientation: 'right-handed' });
      await expect(neck(page)).toHaveAccessibleName(
        `Guitar fretboard, 6 strings, ${frets}, right-handed`,
      );
      for (const width of [640, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        const drawn = await measure(page);
        expect(drawn.wires).toHaveLength(fretCount);
        expect(dotFrets(drawn)).toEqual(dots);
        expectNutSide(drawn, 'left');
        expectFullLengthNeck(drawn);
        expectSoundGeometry(drawn);
      }
    });
  }
});

test('issue 9 AC8: a bad fret count shows a message, and the view still works', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const fretCount of [37, 0, -1, 1.5]) {
    await showInHarness(page, { fretCount });
    await expect(
      page.getByText(
        `Cannot draw a fretboard with ${fretCount} frets. Use a whole number from 1 to 36.`,
      ),
    ).toBeVisible();
    await expect(neck(page)).toHaveCount(0);
    await expect(scrollBox(page)).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Go to the Library' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Library');
});

test('issue 9 AC10: a screen reader meets one named image, which takes no focus', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo);

  // The snapshot is YAML, which quotes the whole entry because the name holds ": ".
  expect(await scrollBox(page).ariaSnapshot()).toBe(`- 'img "${TRACK_NAME}"'`);
  // Chromium's own accessibility tree: one image, with nothing exposed inside it.
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const images = nodes.filter((node) => String(node.name?.value).startsWith('Guitar fretboard'));
  expect(images.map((node) => [node.role?.value, node.name?.value])).toEqual([
    ['image', TRACK_NAME],
  ]);
  const inside = [...(images[0].childIds ?? [])];
  const exposed: unknown[] = [];
  for (let id = inside.pop(); id !== undefined; id = inside.pop()) {
    const node = nodes.find((candidate) => candidate.nodeId === id);
    if (node && !node.ignored) exposed.push(node.role?.value);
    inside.push(...(node?.childIds ?? []));
  }
  expect(exposed).toEqual([]);

  // Tab through the whole page, wide (nothing to scroll) and narrow (the box only).
  for (const [width, stopsOnBox] of [
    [1024, false],
    [360, true],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await expect(neck(page)).toBeVisible();
    // The player's three stops are there only once its audio is ready.
    await audioReady(page);
    const stops = new Set<string>();
    // Enough presses to pass the neck: with too few, "no stop on the box" would prove nothing.
    for (let press = 0; press < 15; press += 1) {
      await page.keyboard.press('Tab');
      stops.add(
        await page.evaluate(() => {
          const focused = document.activeElement!;
          if (focused.closest('svg.fretboard')) return 'image';
          return focused.classList.contains('fretboard-scroll') ? 'box' : focused.tagName;
        }),
      );
    }
    expect(stops.has('A')).toBe(true);
    expect(stops.has('image')).toBe(false);
    expect(stops.has('box')).toBe(stopsOnBox);
  }
});

test('issue 9 AC11: strings, wires, nut and dots stand out 3:1 from the neck', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo);

  const colours = await neck(page).evaluate((svg) => {
    const paint = (selector: string, property: 'fill' | 'stroke') =>
      Array.from(svg.querySelectorAll(selector), (element) => {
        const style = getComputedStyle(element);
        // Anything see-through would make the colour alone say too much.
        const opacity = [style.opacity, style[`${property}Opacity`]].map(Number);
        return { colour: style[property], opaque: opacity.every((value) => value === 1) };
      });
    return {
      neck: paint('.fretboard-neck', 'fill'),
      parts: {
        strings: paint('.fretboard-string', 'stroke'),
        wires: paint('.fretboard-wire', 'stroke'),
        nut: paint('.fretboard-nut', 'fill'),
        dots: paint('.fretboard-marker', 'fill'),
      },
    };
  });
  // WCAG 2 relative luminance and contrast ratio.
  const luminance = (colour: string) => {
    expect(colour).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    const [r, g, b] = colour.match(/\d+/g)!.map((channel) => {
      const value = Number(channel) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  expect(colours.neck).toHaveLength(1);
  const background = luminance(colours.neck[0].colour);
  for (const [part, painted] of Object.entries(colours.parts)) {
    expect(painted.length, part).toBeGreaterThan(0);
    for (const { colour, opaque } of painted) {
      const [dark, light] = [background, luminance(colour)].sort((a, b) => a - b);
      expect((light + 0.05) / (dark + 0.05), part).toBeGreaterThanOrEqual(3);
      expect(opaque, part).toBe(true);
    }
  }

  // The same as drawn, so that nothing that covers or fades a part goes unseen: across each part,
  // its best pixel against the bare neck.
  await neck(page).scrollIntoViewIfNeeded();
  const drawn = await measure(page);
  const picture = await page.screenshot();
  const positions = fretPositions(drawn);
  const clear = (positions[0] + positions[1]) / 2;
  const bare = { x: clear, y: (drawn.strings[0].y + drawn.strings[1].y) / 2 };
  // A note dot of issue 10 hides part of a string, so sample each string in the middle of a fret
  // where it has none.
  const notes = await neck(page).evaluate((svg) =>
    Array.from(svg.querySelectorAll('.fretboard-note'), (note) => {
      const { left, right, top, bottom } = note.getBoundingClientRect();
      return { left, right, top, bottom };
    }),
  );
  expect(notes.length).toBeGreaterThan(0);
  const uncovered = (y: number) => {
    const middles = positions.slice(1).map((x, index) => (x + positions[index]) / 2);
    const x = middles.find(
      (middle) =>
        !notes.some(
          (note) =>
            middle >= note.left && middle <= note.right && y >= note.top && y <= note.bottom,
        ),
    );
    expect(x).toBeDefined();
    return x!;
  };
  const across = [
    ...drawn.strings.map((s) => ({ part: 'string', x: uncovered(s.y), y: s.y, dx: 0, dy: 1 })),
    ...drawn.wires.map((w) => ({ part: 'wire', x: w.x, y: bare.y, dx: 1, dy: 0 })),
    { part: 'nut', x: drawn.nut.x, y: bare.y, dx: 1, dy: 0 },
    ...drawn.dots.map((d) => ({ part: 'dot', x: d.x, y: d.y, dx: 1, dy: 0 })),
  ];
  const ratios = await page.evaluate(
    async ({ data, bare, across }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const luminance = (x: number, y: number) => {
        const [r, g, b] = Array.from(
          context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3),
          (channel) => {
            const value = channel / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          },
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const background = luminance(bare.x, bare.y);
      return across.map(({ part, x, y, dx, dy }) => {
        const best = Math.max(...[-1, 0, 1].map((step) => luminance(x + step * dx, y + step * dy)));
        return { part, ratio: (best + 0.05) / (background + 0.05) };
      });
    },
    { data: picture.toString('base64'), bare, across },
  );
  for (const { part, ratio } of ratios) expect(ratio, part).toBeGreaterThanOrEqual(3);
});

/**
 * AC16: each number against the marker it names. Returns the numbers as drawn, left to right from
 * the nut, after checking each one's place.
 */
async function expectNumbersOverMarkers(page: Page) {
  const drawn = await measure(page);
  const numbers = await scrollBox(page).evaluate((box) =>
    Array.from(box.querySelectorAll('.fretboard-numbers text'), (text) => {
      const { left, right, top, bottom } = text.getBoundingClientRect();
      const svg = text.closest('svg')!.getBoundingClientRect();
      return {
        fret: Number(text.textContent),
        x: (left + right) / 2,
        left,
        right,
        top,
        bottom,
        svg: { left: svg.left, right: svg.right, top: svg.top, bottom: svg.bottom },
      };
    }),
  );
  const fromNut = [...numbers].sort(
    (a, b) => Math.abs(a.x - drawn.nut.x) - Math.abs(b.x - drawn.nut.x),
  );
  // The marker frets in order from the nut, a double dot counted once.
  const markerXs = drawn.dots
    .map((dot) => dot.x)
    .sort((a, b) => Math.abs(a - drawn.nut.x) - Math.abs(b - drawn.nut.x))
    .filter((x, index, all) => index === 0 || Math.abs(x - all[index - 1]) > 1);
  expect(fromNut).toHaveLength(markerXs.length);
  for (const [index, number] of fromNut.entries()) {
    expect(Math.abs(number.x - markerXs[index]), `fret ${number.fret}`).toBeLessThanOrEqual(1);
    // Above the neck, and not cut off by its own drawing or by the box.
    expect(number.bottom).toBeLessThanOrEqual(drawn.svg.top);
    expect(number.top).toBeGreaterThanOrEqual(number.svg.top);
    expect(number.bottom).toBeLessThanOrEqual(number.svg.bottom);
    expect(number.svg.top).toBeGreaterThanOrEqual(drawn.box.top);
    expect(number.left).toBeGreaterThanOrEqual(number.svg.left);
    expect(number.right).toBeLessThanOrEqual(number.svg.right);
    expect(Math.abs(number.svg.left - drawn.svg.left)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(number.svg.right - drawn.svg.right)).toBeLessThanOrEqual(0.5);
  }
  expect(drawn.box.scrollHeight).toBeLessThanOrEqual(drawn.box.clientHeight);
  return fromNut.map((number) => number.fret);
}

const NUMBERS_TO_22 = [3, 5, 7, 9, 12, 15, 17, 19, 21];

test('issue 10 AC16: each marked fret has its number above the neck, centred, also when scrolled', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo);

  for (const width of WIDTHS) {
    await test.step(`${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(async () => {
        const { svg, available } = await measure(page);
        expect(Math.abs(svg.width - Math.max(640, available))).toBeLessThanOrEqual(2);
      }).toPass();
      expect(await expectNumbersOverMarkers(page)).toEqual(NUMBERS_TO_22);
      await page.screenshot({ path: testInfo.outputPath(`fret-numbers-${width}.png`) });
    });
  }

  // At 360 px, the last width, the numbers move with the neck as it scrolls.
  await scrollBox(page).evaluate((box) => (box.scrollLeft = box.scrollWidth));
  expect(await scrollLeft(page)).toBeGreaterThan(0);
  expect(await expectNumbersOverMarkers(page)).toEqual(NUMBERS_TO_22);
});

test('issue 10 AC16: the numbers are painted with 4.5:1 contrast against the panel', async ({
  page,
}, testInfo) => {
  await openTrack(page, testInfo);
  const numbers = scrollBox(page).locator('.fretboard-numbers text');
  await expect(numbers).toHaveCount(9);
  await neck(page).scrollIntoViewIfNeeded();
  const boxes = await numbers.evaluateAll((texts) =>
    texts.map((text) => {
      const { left, top, width, height } = text.getBoundingClientRect();
      return { left, top, width, height };
    }),
  );
  const picture = await page.screenshot();
  // Each number's brightest pixel against the background just left of it, as drawn.
  const ratios = await page.evaluate(
    async ({ data, boxes }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      // WCAG 2 relative luminance.
      const luminances = (x: number, y: number, width: number, height: number) => {
        const pixels = context.getImageData(x, y, width, height).data;
        return Array.from({ length: width * height }, (_, index) => {
          const [r, g, b] = [0, 1, 2].map((channel) => {
            const value = pixels[index * 4 + channel] / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        });
      };
      return boxes.map(({ left, top, width, height }) => {
        const x = Math.floor(left);
        const y = Math.floor(top);
        const best = Math.max(...luminances(x, y, Math.ceil(width), Math.ceil(height)));
        const background = Math.max(...luminances(x - 6, y, 3, Math.ceil(height)));
        return (best + 0.05) / (background + 0.05);
      });
    },
    { data: picture.toString('base64'), boxes },
  );
  expect(ratios).toHaveLength(9);
  for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test('issue 10 AC16: left-handed and other fret counts keep each number over its fret', async ({
  page,
}, testInfo) => {
  devOnly(testInfo);
  await openHarness(page);

  for (const [fretCount, orientation, frets] of [
    [22, 'left-handed', NUMBERS_TO_22],
    [1, 'right-handed', []],
    [36, 'right-handed', [...NUMBERS_TO_22, 24, 27, 29, 31, 33, 36]],
    [36, 'left-handed', [...NUMBERS_TO_22, 24, 27, 29, 31, 33, 36]],
  ] as const) {
    await test.step(`${fretCount} frets ${orientation}`, async () => {
      await showInHarness(page, { fretCount, orientation });
      await expect(neck(page)).toHaveAccessibleName(new RegExp(`${orientation}$`));
      for (const width of [360, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await expectNumbersOverMarkers(page)).toEqual(frets);
      }
      // Still over their frets part way along and at the far end, at the narrowest width.
      await page.setViewportSize({ width: 360, height: 900 });
      for (const part of [0.5, 1]) {
        const scrolled = await scrollBox(page).evaluate((box, part) => {
          const towardsEnd = box.classList.contains('left-handed') ? -1 : 1;
          box.scrollLeft = towardsEnd * part * (box.scrollWidth - box.clientWidth);
          return box.scrollLeft;
        }, part);
        expect(Math.sign(scrolled)).toBe(orientation === 'left-handed' ? -1 : 1);
        expect(await expectNumbersOverMarkers(page)).toEqual(frets);
      }
      // Back to the start, for the next case.
      await scrollBox(page).evaluate((box) => (box.scrollLeft = 0));
      // Not mirrored by the box, which is right-to-left when left-handed.
      for (const text of await scrollBox(page).locator('.fretboard-numbers text').all()) {
        await expect(text).toHaveCSS('direction', 'ltr');
        expect(
          await text.evaluate((element) => (element as SVGTextElement).getScreenCTM()!.a),
        ).toBe(1);
      }
    });
  }
});

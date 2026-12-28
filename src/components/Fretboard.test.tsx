import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Fretboard } from './Fretboard';

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error');
});

afterEach(() => {
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

type Props = Parameters<typeof Fretboard>[0];
const show = (props: Props = {}) => render(<Fretboard {...props} />, { wrapper: StrictMode });

const percent = (element: Element, name: string) => {
  const value = element.getAttribute(name)!;
  expect(value).toMatch(/%$/);
  return parseFloat(value);
};
const number = (element: Element, name: string) => Number(element.getAttribute(name));

/** The parts, told apart by their shape: upright lines are wires, level lines are strings. */
function parts(container: HTMLElement) {
  const lines = [...container.querySelectorAll('svg line')];
  const nut = container.querySelector('svg rect[width="8"]')!;
  const wireLines = lines.filter((line) => line.getAttribute('x1') === line.getAttribute('x2'));
  return {
    nut,
    nutX: percent(nut, 'x'),
    wireLines,
    wires: wireLines.map((line) => percent(line, 'x1')),
    strings: lines
      .filter((line) => line.getAttribute('y1') === line.getAttribute('y2'))
      .sort((a, b) => number(a, 'y1') - number(b, 'y1')),
    dots: [...container.querySelectorAll('svg circle')].map((dot) => ({
      x: percent(dot, 'cx'),
      y: number(dot, 'cy'),
      r: number(dot, 'r'),
    })),
  };
}

/** The number of the fret space a dot is in, counted from the nut. */
function fretOf(x: number, { nutX, wires }: ReturnType<typeof parts>) {
  return wires.filter((wire) => Math.abs(wire - nutX) < Math.abs(x - nutX)).length + 1;
}

const dotFrets = (container: HTMLElement) => {
  const neck = parts(container);
  return neck.dots.map((dot) => fretOf(dot.x, neck));
};

test('issue 9 AC1: the default neck has a nut, 6 strings, 22 fret wires and its markers', () => {
  const { container } = show();
  const neck = parts(container);

  expect(neck.strings).toHaveLength(6);
  expect(neck.wires).toHaveLength(22);
  expect(dotFrets(container)).toEqual([3, 5, 7, 9, 12, 12, 15, 17, 19, 21]);
  expect(neck.dots.map((dot) => dot.y)).toEqual([100, 100, 100, 100, 68, 132, 100, 100, 100, 100]);
  for (const wire of neck.wireLines) {
    expect(number(neck.nut, 'width')).toBeGreaterThan(number(wire, 'stroke-width'));
  }
  // The strings run from the nut to the last wire.
  for (const string of neck.strings) {
    expect(percent(string, 'x1')).toBeCloseTo(neck.nutX, 6);
    expect(percent(string, 'x2')).toBeCloseTo(Math.max(...neck.wires), 6);
  }
});

test('issue 9 AC2: with nothing given the nut is on the left and frets rise to the right', () => {
  const neck = parts(show().container);

  expect(neck.wires).toHaveLength(22);
  expect(neck.nutX).toBeLessThan(Math.min(...neck.wires));
  expect(neck.wires).toEqual([...neck.wires].sort((a, b) => a - b));
});

test('issue 9 AC2: a fret count of 12 is drawn with no markers beyond fret 12', () => {
  const { container } = show({ fretCount: 12 });

  expect(parts(container).wires).toHaveLength(12);
  expect(dotFrets(container)).toEqual([3, 5, 7, 9, 12, 12]);
});

test('issue 9 AC2: left-handed puts the nut on the right and mirrors the frets and markers', () => {
  const right = parts(show({ orientation: 'right-handed' }).container);
  const left = parts(show({ orientation: 'left-handed' }).container);

  expect(left.wires).toHaveLength(22);
  expect(left.dots).toHaveLength(10);
  expect(left.nutX).toBeGreaterThan(Math.max(...left.wires));
  expect(left.nutX).toBeCloseTo(100 - right.nutX, 6);
  left.wires.forEach((wire, index) => expect(wire).toBeCloseTo(100 - right.wires[index], 6));
  left.dots.forEach((dot, index) => {
    expect(dot.x).toBeCloseTo(100 - right.dots[index].x, 6);
    expect(dot.y).toBe(right.dots[index].y);
  });
  expect(left.strings.map((string) => string.getAttribute('stroke-width'))).toEqual(
    right.strings.map((string) => string.getAttribute('stroke-width')),
  );
});

test('issue 9 AC3: it is a 200 px SVG placed by percentages, with one size of round dot', () => {
  const { container } = show();
  const svg = container.querySelector('svg')!;
  const neck = parts(container);

  expect(svg.getAttribute('height')).toBe('200');
  expect(svg.getAttribute('width')).toBe('100%');
  expect(svg.hasAttribute('viewBox')).toBe(false);
  expect(new Set(neck.dots.map((dot) => dot.r))).toEqual(new Set([6]));
  // The nut leaves 34 px of the narrowest neck, 640 px, for open strings (issue 10), and a margin
  // of 1% keeps the last wire inside the drawing.
  expect(neck.nutX).toBeCloseTo((34 / 640) * 100, 6);
  expect(Math.max(...neck.wires)).toBeCloseTo(99, 6);
});

test('issue 9 AC4: it shows no text and has no controls', () => {
  const { container } = show();

  expect(container.textContent).toBe('');
  expect(container.querySelector('button, input, select, textarea, a, [tabindex]')).toBeNull();
});

test('issue 9 AC4: clicking and hovering change nothing', () => {
  const { container } = show();
  const targets = [...container.querySelectorAll('*')];
  const act = () => {
    for (const target of targets) {
      fireEvent.pointerOver(target);
      fireEvent.mouseOver(target);
      fireEvent.click(target);
    }
  };
  const before = container.innerHTML;

  act();

  expect(container.innerHTML).toBe(before);
  // Positive control: the same events do reach the drawing, and a change would show.
  screen.getByRole('img').addEventListener('click', (event) => {
    (event.currentTarget as Element).setAttribute('data-clicked', '');
  });
  act();
  expect(container.innerHTML).not.toBe(before);
});

test.each<[number, number[]]>([
  [1, []],
  [24, [3, 5, 7, 9, 12, 12, 15, 17, 19, 21, 24, 24]],
  [36, [3, 5, 7, 9, 12, 12, 15, 17, 19, 21, 24, 24, 27, 29, 31, 33, 36, 36]],
])('issue 9 AC7: %i frets are drawn with markers only up to there', (fretCount, frets) => {
  const { container } = show({ fretCount });

  expect(parts(container).wires).toHaveLength(fretCount);
  expect(dotFrets(container)).toEqual(frets);
});

test.each([0, -1, 1.5, 37])(
  'issue 9 AC8: a fret count of %s shows a message instead of a neck',
  (fretCount) => {
    const { container } = render(
      <>
        <Fretboard fretCount={fretCount} />
        <button type="button">Still here</button>
      </>,
    );

    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.queryByText(new RegExp(`with ${fretCount} frets`))).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Still here' })).not.toBeNull();
  },
);

test('issue 9 AC9: each string is thicker than the one above it', () => {
  const widths = parts(show().container).strings.map((string) => number(string, 'stroke-width'));

  expect(widths).toHaveLength(6);
  expect(widths[0]).toBeGreaterThanOrEqual(1);
  for (let index = 1; index < widths.length; index++) {
    expect(widths[index]).toBeGreaterThan(widths[index - 1]);
  }
});

test.each<[Props, string]>([
  [{}, 'Guitar fretboard, 6 strings, 22 frets, right-handed'],
  [
    { fretCount: 12, orientation: 'left-handed' },
    'Guitar fretboard, 6 strings, 12 frets, left-handed',
  ],
  [{ fretCount: 1 }, 'Guitar fretboard, 6 strings, 1 fret, right-handed'],
])('issue 9 AC10: %o is one image named "%s"', (props, name) => {
  const { container } = show(props);

  expect(screen.getAllByRole('img')).toHaveLength(1);
  const image = screen.getByRole('img', { name });
  // An SVG title would show a tooltip on hover.
  expect(container.querySelector('title')).toBeNull();
  expect(image.hasAttribute('tabindex')).toBe(false);
  expect(image.querySelector('[role], [aria-label], [tabindex]')).toBeNull();
});

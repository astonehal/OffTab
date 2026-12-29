import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { positionBoxes } from '../lib/boxes';
import type { ScaleSelection } from '../lib/fretboardNotes';
import { parseNote } from '../lib/theory/note';
import { findScale } from '../lib/theory/scale';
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
    dots: [...container.querySelectorAll('svg circle[cx]')].map((dot) => ({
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
  const svg = container.querySelector('svg.fretboard')!;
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

test('issue 9 AC4: the neck shows no text and has no controls', () => {
  const { container } = show();

  // The fret numbers of issue 10 are above the neck, not in it.
  expect(screen.getByRole('img').textContent).toBe('');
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

function selectionOf(root: string, id: string): ScaleSelection {
  const note = parseNote(root);
  const scale = findScale(id);
  if (!note.ok || !scale.ok) throw new Error(`bad selection ${root} ${id}`);
  return { root: note.value, scale: scale.value };
}

const C_MAJOR = selectionOf('C', 'major');

/** Each note dot is a nested svg; its place is read back against the strings, nut and wires. */
function noteDots(container: HTMLElement) {
  const neck = parts(container);
  const lastWire = neck.wires.reduce((far, wire) =>
    Math.abs(wire - neck.nutX) > Math.abs(far - neck.nutX) ? wire : far,
  );
  return [...container.querySelectorAll('svg svg')].map((dot) => {
    const x = percent(dot, 'x');
    const open = Math.abs(x - lastWire) > Math.abs(neck.nutX - lastWire);
    const string = neck.strings.findIndex((line) => number(line, 'y1') === number(dot, 'y')) + 1;
    return {
      x,
      at: `${string}:${open ? 0 : fretOf(x, neck)}`,
      label: dot.textContent,
      root: dot.querySelector('rect') !== null,
      element: dot,
    };
  });
}

const written = (container: HTMLElement) =>
  noteDots(container)
    .map((dot) => `${dot.at} ${dot.label}${dot.root ? ' root' : ''}`)
    .sort();

const C_MAJOR_3 = [
  ...['6:0 E', '6:1 F', '6:3 G'],
  ...['5:0 A', '5:2 B', '5:3 C root'],
  ...['4:0 D', '4:2 E', '4:3 F'],
  ...['3:0 G', '3:2 A'],
  ...['2:0 B', '2:1 C root', '2:3 D'],
  ...['1:0 E', '1:1 F', '1:3 G'],
].sort();
const A_MINOR_PENTATONIC_3 = [
  ...['6:0 E', '6:3 G', '5:0 A root', '5:3 C', '4:0 D', '4:2 E'],
  ...['3:0 G', '3:2 A root', '2:1 C', '2:3 D', '1:0 E', '1:3 G'],
].sort();
const C_MINOR_PENTATONIC_3 = [
  ...['6:1 F', '6:3 G', '5:1 Bb', '5:3 C root', '4:1 Eb', '4:3 F'],
  ...['3:0 G', '3:3 Bb', '2:1 C root', '1:1 F', '1:3 G'],
].sort();

test.each(['right-handed', 'left-handed'] as const)(
  'issue 10 AC1: %s C major on 3 frets draws the 17 dots on their strings and frets',
  (orientation) => {
    const { container } = show({ fretCount: 3, orientation, selection: C_MAJOR });

    expect(written(container)).toEqual(C_MAJOR_3);
    // Halfway between the wires bounding the fret, counting the nut.
    const neck = parts(container);
    const ends = [neck.nutX, ...neck.wires].sort(
      (a, b) => Math.abs(a - neck.nutX) - Math.abs(b - neck.nutX),
    );
    for (const dot of noteDots(container)) {
      const fret = Number(dot.at.split(':')[1]);
      if (fret > 0) expect(dot.x).toBeCloseTo((ends[fret - 1] + ends[fret]) / 2, 6);
    }
  },
);

test('issue 10 AC2: root dots are 22 px rounded squares, the others 22 px circles', () => {
  const dots = noteDots(show({ fretCount: 3, selection: C_MAJOR }).container);
  const squares = dots.filter((dot) => dot.root);
  const circles = dots.filter((dot) => !dot.root);

  expect(squares.map((dot) => dot.at).sort()).toEqual(['2:1', '5:3']);
  expect(circles).toHaveLength(15);
  for (const { element } of squares) {
    const rect = element.querySelector('rect')!;
    expect(['x', 'y', 'width', 'height'].map((name) => number(rect, name))).toEqual([
      -11, -11, 22, 22,
    ]);
    expect(number(rect, 'rx')).toBeGreaterThan(0);
    expect(element.querySelector('circle')).toBeNull();
  }
  for (const { element } of circles) {
    expect(number(element.querySelector('circle')!, 'r')).toBe(11);
  }
});

test.each([
  ['A', A_MINOR_PENTATONIC_3],
  ['C', C_MINOR_PENTATONIC_3],
])('issue 10 AC3: changing C major to %s minor pentatonic leaves no old dot', (root, expected) => {
  const { container, rerender } = show({ fretCount: 3, selection: C_MAJOR });
  expect(written(container)).toEqual(C_MAJOR_3);

  rerender(<Fretboard fretCount={3} selection={selectionOf(root, 'minor-pentatonic')} />);

  expect(written(container)).toEqual(expected);
});

test('issue 10 AC5: labels are the scale spelling and are not mirrored', () => {
  const selection = selectionOf('D#', 'harmonic-minor');
  const { container } = show({ selection, orientation: 'left-handed' });
  const labels = new Set(noteDots(container).map((dot) => dot.label));

  expect(labels).toEqual(new Set(['D#', 'E#', 'F#', 'G#', 'A#', 'B', 'C##']));
  expect(container.querySelector('svg [transform] text, svg text[transform]')).toBeNull();
});

test.each(['right-handed', 'left-handed'] as const)(
  'issue 10 AC6: %s open dots are beyond the nut, which does not move when they appear',
  (orientation) => {
    const { container, rerender } = show({ orientation });
    const bare = parts(container).nutX;

    rerender(<Fretboard orientation={orientation} selection={C_MAJOR} />);
    const open = noteDots(container).filter((dot) => dot.at.endsWith(':0'));

    expect(parts(container).nutX).toBe(bare);
    expect(open).toHaveLength(6);
    for (const dot of open) {
      if (orientation === 'right-handed') expect(dot.x).toBeLessThan(bare);
      else expect(dot.x).toBeGreaterThan(bare);
    }
  },
);

test('issue 10 AC7: left-handed dots are mirrored, with string 1 still at the top', () => {
  const right = noteDots(show({ selection: C_MAJOR }).container);
  const left = noteDots(show({ selection: C_MAJOR, orientation: 'left-handed' }).container);

  // Both ends of the neck: the open string 6 and fret 17 of string 1 play C major.
  expect(right.map((dot) => dot.at)).toEqual(expect.arrayContaining(['6:0', '1:17']));
  expect(left.map((dot) => dot.at)).toEqual(right.map((dot) => dot.at));
  left.forEach((dot, index) => {
    expect(dot.x).toBeCloseTo(100 - right[index].x, 6);
    expect(dot.element.getAttribute('y')).toBe(right[index].element.getAttribute('y'));
  });
});

test.each([
  [1, '640px'],
  [22, '640px'],
  [24, '650px'],
  [36, '962px'],
])('issue 10 AC8: a neck of %i frets is at least %s wide', (fretCount, width) => {
  show({ fretCount, selection: C_MAJOR });

  expect(screen.getByRole('img').style.minWidth).toBe(width);
});

test('issue 10 AC9: the dots are drawn after the strings, wires, nut and markers', () => {
  const { container } = show({ selection: C_MAJOR });
  const first = container.querySelector('svg svg')!;
  const others = container.querySelectorAll('svg.fretboard > :is(line, rect, circle)');

  expect(first).not.toBeNull();
  expect(others.length).toBeGreaterThan(30);
  for (const other of others) {
    expect(other.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
});

test('issue 10 AC10: a root with an octave is highlighted across the whole neck', () => {
  const withOctave = written(show({ selection: selectionOf('A2', 'natural-minor') }).container);
  const without = written(show({ selection: selectionOf('A', 'natural-minor') }).container);

  expect(withOctave).toEqual(without);
  expect(withOctave).toContain('1:17 A root');
});

test('issue 10 AC11: with no root and scale there are no dots and no message', () => {
  const { container, rerender } = show();

  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(noteDots(container)).toEqual([]);
  expect(container.querySelector('.message')).toBeNull();
  expect(screen.getByRole('img').textContent).toBe('');
  // Positive control: a selection does add dots to the same neck.
  rerender(<Fretboard selection={C_MAJOR} />);
  expect(noteDots(container).length).toBeGreaterThan(0);
});

test.each<[string, ScaleSelection, string]>([
  [
    'B## major',
    selectionOf('B##', 'major'),
    'Cannot show B## Major: B## up M2 needs more than a double sharp or flat.',
  ],
  [
    'an unreadable interval',
    { ...C_MAJOR, scale: { ...C_MAJOR.scale, intervals: ['P1', 'X9'] } },
    'Cannot show C Major: "X9" is not an interval.',
  ],
])('issue 10 AC12: %s shows why, on a neck with no dots left', (_, selection, message) => {
  const { container, rerender } = show({ selection: C_MAJOR });
  expect(noteDots(container).length).toBeGreaterThan(0);

  rerender(
    <>
      <Fretboard selection={selection} />
      <button type="button">Still here</button>
    </>,
  );

  expect(screen.queryByText(message)).not.toBeNull();
  expect(noteDots(container)).toEqual([]);
  expect(parts(container).wires).toHaveLength(22);
  expect(
    screen.queryByRole('img', { name: 'Guitar fretboard, 6 strings, 22 frets, right-handed' }),
  ).not.toBeNull();
  expect(screen.queryByRole('button', { name: 'Still here' })).not.toBeNull();
});

test('issue 10 AC13: one image, named with the scale, and the name follows the selection', () => {
  const name = 'Guitar fretboard, 6 strings, 22 frets, right-handed, showing ';
  const { container, rerender } = show({ selection: selectionOf('A', 'minor-pentatonic') });

  expect(screen.getAllByRole('img')).toEqual([
    screen.getByRole('img', { name: `${name}A Minor pentatonic: A, C, D, E, G; root A` }),
  ]);
  // Every dot and label is inside something hidden from screen readers.
  for (const dot of container.querySelectorAll('svg svg')) {
    expect(dot.closest('[aria-hidden="true"]')).not.toBeNull();
  }
  expect(container.querySelectorAll('svg text').length).toBeGreaterThan(0);

  rerender(<Fretboard selection={C_MAJOR} />);

  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    `${name}C Major: C, D, E, F, G, A, B; root C`,
  );
});

const fretNumbers = (container: HTMLElement) =>
  [...container.querySelectorAll('svg.fretboard-numbers text')].map((text) => ({
    fret: text.textContent,
    x: percent(text, 'x'),
    element: text,
  }));

// On 12 frets the nut is at 34/640 (5.3125%) and the last wire at 99%, so fret n is centred at
// 5.3125 + (n - 0.5) * 93.6875 / 12 percent; left-handed is 100 less that.
test.each<['right-handed' | 'left-handed', number[]]>([
  ['right-handed', [24.8307, 40.4453, 56.0599, 71.6745, 95.0964]],
  ['left-handed', [75.1693, 59.5547, 43.9401, 28.3255, 4.9036]],
])(
  'issue 10 AC16: %s numbers 3, 5, 7, 9 and 12 are centred over their frets',
  (orientation, xs) => {
    const numbers = fretNumbers(show({ fretCount: 12, orientation }).container);

    expect(numbers.map((number) => number.fret)).toEqual(['3', '5', '7', '9', '12']);
    numbers.forEach((number, index) => {
      expect(number.x).toBeCloseTo(xs[index], 3);
      expect(number.element.getAttribute('text-anchor')).toBe('middle');
      expect(number.element.closest('[transform]')).toBeNull();
    });
  },
);

test.each<[number, string]>([
  [1, ''],
  [22, '3 5 7 9 12 15 17 19 21'],
  [36, '3 5 7 9 12 15 17 19 21 24 27 29 31 33 36'],
])('issue 10 AC16: %i frets are numbered "%s", with or without a scale', (fretCount, frets) => {
  const written = (container: HTMLElement) =>
    fretNumbers(container)
      .map((number) => number.fret)
      .join(' ');
  const { container, rerender } = show({ fretCount });
  expect(written(container)).toBe(frets);

  rerender(<Fretboard fretCount={fretCount} selection={C_MAJOR} />);

  expect(written(container)).toBe(frets);
});

test.each([
  [22, '640px'],
  [36, '962px'],
])(
  'issue 10 AC16: the numbers of %i frets are above the neck, in its scroll box, as wide as it',
  (fretCount, width) => {
    const { container } = show({ fretCount });
    const neck = screen.getByRole('img');
    const numbers = container.querySelector<SVGSVGElement>('svg.fretboard-numbers');

    expect(numbers).not.toBeNull();
    expect(numbers!.nextElementSibling).toBe(neck);
    expect(numbers!.parentElement!.classList).toContain('fretboard-scroll');
    expect(numbers!.getAttribute('width')).toBe('100%');
    expect(numbers!.style.minWidth).toBe(width);
    expect(numbers!.getAttribute('aria-hidden')).toBe('true');
    expect(neck.getAttribute('height')).toBe('200');
  },
);

const dotTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('svg.fretboard-note')].map((dot) => dot.textContent);

/** Everything about the dots but what they say. */
const dotShapes = (container: HTMLElement) =>
  [...container.querySelectorAll('svg.fretboard-note')].map((dot) => {
    const copy = dot.cloneNode(true) as Element;
    copy.querySelector('text')!.textContent = '';
    return copy.outerHTML;
  });

test('issue 12 AC1: degree mode changes what the C Major dots say and nothing else about them', () => {
  const { container, rerender } = show({ fretCount: 3, selection: C_MAJOR });
  const names = [
    'E',
    'F',
    'G',
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
  ];
  const degrees = [
    '3',
    '4',
    '5',
    '6',
    '7',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '1',
    '2',
    '3',
    '4',
    '5',
  ];
  expect(dotTexts(container)).toEqual(names);
  const shapes = dotShapes(container);

  rerender(<Fretboard fretCount={3} selection={C_MAJOR} labelMode="degrees" />);

  expect(dotTexts(container)).toEqual(degrees);
  expect(dotShapes(container)).toEqual(shapes);

  rerender(<Fretboard fretCount={3} selection={C_MAJOR} labelMode="names" />);
  expect(dotTexts(container)).toEqual(names);
});

test('issue 12 AC2: every root dot of A minor pentatonic reads 1', () => {
  const { container } = show({
    selection: selectionOf('A', 'minor-pentatonic'),
    labelMode: 'degrees',
  });
  const roots = [...container.querySelectorAll('svg.fretboard-note.root')];

  expect(roots.length).toBeGreaterThan(0);
  expect(new Set(roots.map((dot) => dot.textContent))).toEqual(new Set(['1']));
  expect(new Set(dotTexts(container))).toEqual(new Set(['1', 'b3', '4', '5', 'b7']));
});

test('issue 12 AC4: a left-handed neck writes #4 as a right-handed one does', () => {
  const { container } = show({
    selection: selectionOf('C', 'lydian'),
    labelMode: 'degrees',
    orientation: 'left-handed',
  });

  expect(dotTexts(container)).toContain('#4');
});

test('issue 12 AC10: the neck name lists what the dots show', () => {
  const selection = selectionOf('A', 'minor-pentatonic');
  const start = 'Guitar fretboard, 6 strings, 22 frets, right-handed, showing A Minor pentatonic';
  const { rerender } = show({ selection });
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    `${start}: A, C, D, E, G; root A`,
  );

  rerender(<Fretboard selection={selection} labelMode="degrees" />);

  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    `${start} degrees: 1, b3, 4, 5, b7; root A`,
  );
});

/** Each dot as "string:fret label", read from where it is drawn. */
function drawnDots(container: HTMLElement) {
  const neck = parts(container);
  return [...container.querySelectorAll('svg.fretboard-note')].map((dot) => {
    const x = percent(dot, 'x');
    // Left of the nut is the open string.
    const fret = x < neck.nutX ? 0 : fretOf(x, neck);
    const string = (number(dot, 'y') - 20) / 32 + 1;
    return {
      place: `${string}:${fret} ${dot.textContent}`,
      faded: dot.classList.contains('faded'),
    };
  });
}
const places = (dots: ReturnType<typeof drawnDots>, faded: boolean) =>
  dots.filter((dot) => dot.faded === faded).map((dot) => dot.place);

function initialBox(root: string, id: string, fretCount: number) {
  const set = positionBoxes(selectionOf(root, id), fretCount);
  if (!set) throw new Error(`${root} ${id} cannot be highlighted`);
  return set.initial;
}

test('issue 13 AC8: the dots outside the box are faded and otherwise unchanged', () => {
  const selection = selectionOf('A', 'minor-pentatonic');
  const { container, rerender } = show({ selection });
  const all = drawnDots(container);
  expect(places(all, true)).toEqual([]);

  rerender(<Fretboard selection={selection} box={initialBox('A', 'minor-pentatonic', 22)} />);
  const boxed = drawnDots(container);

  expect(places(boxed, false)).toEqual([
    ...['6:5 A', '6:8 C'],
    ...['5:5 D', '5:7 E'],
    ...['4:5 G', '4:7 A'],
    ...['3:5 C', '3:7 D'],
    ...['2:5 E', '2:8 G'],
    ...['1:5 A', '1:8 C'],
  ]);
  expect(boxed.map((dot) => dot.place)).toEqual(all.map((dot) => dot.place));
  expect(places(boxed, true)).toHaveLength(all.length - 12);
});

test('issue 13 AC16: the neck name ends with the position and frets of the box', () => {
  const selection = selectionOf('A', 'minor-pentatonic');
  show({ selection, box: initialBox('A', 'minor-pentatonic', 22) });

  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    'Guitar fretboard, 6 strings, 22 frets, right-handed, showing A Minor pentatonic: ' +
      'A, C, D, E, G; root A. Position 1 (E shape), frets 5-8',
  );
});

test('issue 13 AC18: a box with no dot on a very short neck leaves every dot faded', () => {
  const selection = selectionOf('A', 'minor-pentatonic');
  const { container } = show({
    selection,
    fretCount: 2,
    box: initialBox('A', 'minor-pentatonic', 2),
  });
  const dots = drawnDots(container);

  expect(dots.length).toBeGreaterThan(0);
  expect(places(dots, false)).toEqual([]);
  expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(
    /root A\. Position 1 \(E shape\)$/,
  );
});

const NECK_LEFT = 100;
const NECK_WIDTH = 1000;

const area = (left: number, width: number) => new DOMRect(left, 0, width, 200);

/**
 * jsdom has no layout: the neck and the scroll box around it are given a place. Returns the
 * places, to be moved by a test.
 */
function layOut(neck = area(NECK_LEFT, NECK_WIDTH), view = area(0, 2000)) {
  const places = { neck, view };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('fretboard')) return places.neck;
    if (this.classList.contains('fretboard-scroll')) return places.view;
    return area(0, 0);
  });
  return places;
}

/** The pointer x in the middle of a fret column, 0 being the open area, read from the drawing. */
function middleOf(container: HTMLElement, fret: number) {
  const { nutX, wires } = parts(container);
  const edges = [nutX, ...wires];
  const openEnd = nutX < 50 ? 0 : 100;
  const at = fret === 0 ? (openEnd + nutX) / 2 : (edges[fret - 1] + edges[fret]) / 2;
  return NECK_LEFT + (at / 100) * NECK_WIDTH;
}

const neckImage = () => screen.getByRole('img');
const move = (clientX: number) =>
  fireEvent(neckImage(), new MouseEvent('pointermove', { bubbles: true, clientX }));

test.each(['right-handed', 'left-handed'] as const)(
  'issue 13 AC20: a click on a %s neck asks for the box of the fret under it',
  (orientation) => {
    layOut();
    const other = initialBox('A', 'minor-pentatonic', 22);
    const boxAt = vi.fn((fret: number) => (fret === 14 || fret === 0 ? other : undefined));
    const onSelectBox = vi.fn();
    const { container } = show({ orientation, boxAt, onSelectBox });
    const click = (clientX: number) => fireEvent.click(neckImage(), { clientX });

    click(middleOf(container, 14));
    expect(boxAt).toHaveBeenLastCalledWith(14);
    expect(onSelectBox.mock.calls).toEqual([[other]]);

    click(middleOf(container, 0));
    expect(boxAt).toHaveBeenLastCalledWith(0);
    expect(onSelectBox).toHaveBeenCalledTimes(2);

    click(middleOf(container, 6));
    expect(boxAt).toHaveBeenLastCalledWith(6);
    expect(onSelectBox).toHaveBeenCalledTimes(2);

    // The margin after the last wire, and the fret numbers, are not the neck's frets.
    boxAt.mockClear();
    const margin = orientation === 'right-handed' ? 0.995 : 0.005;
    click(NECK_LEFT + margin * NECK_WIDTH);
    fireEvent.click(container.querySelector('.fretboard-numbers')!, {
      clientX: middleOf(container, 14),
    });
    expect(boxAt).not.toHaveBeenCalled();
  },
);

test('issue 13 AC22: the pointer shows only where a click would change the box', () => {
  const places = layOut();
  const other = initialBox('A', 'minor-pentatonic', 22);
  const only14 = (fret: number) => (fret === 14 ? other : undefined);
  const { container, rerender } = show({ boxAt: only14 });
  const cursor = () => neckImage().style.cursor;
  expect(cursor()).toBe('');

  move(middleOf(container, 14));
  expect(cursor()).toBe('pointer');
  move(middleOf(container, 6));
  expect(cursor()).toBe('');
  move(middleOf(container, 14));
  fireEvent.pointerLeave(neckImage());
  expect(cursor()).toBe('');

  // A change of box, with the pointer at rest.
  move(middleOf(container, 14));
  rerender(<Fretboard boxAt={() => undefined} />);
  expect(cursor()).toBe('');
  rerender(<Fretboard boxAt={only14} />);
  expect(cursor()).toBe('pointer');

  // The neck scrolls under a pointer at rest.
  places.neck = area(NECK_LEFT - 200, NECK_WIDTH);
  fireEvent.scroll(container.querySelector('.fretboard-scroll')!);
  expect(cursor()).toBe('');
  places.neck = area(NECK_LEFT, NECK_WIDTH);
  fireEvent.scroll(container.querySelector('.fretboard-scroll')!);
  expect(cursor()).toBe('pointer');

  // In full-neck mode there is nothing to click.
  rerender(<Fretboard />);
  expect(cursor()).toBe('');
});

/** jsdom has no scrolling either: records how far the neck's box is asked to move. */
function recordScrolls() {
  const moved: number[] = [];
  const scrollBy = (options: ScrollToOptions) => moved.push(options.left ?? 0);
  Object.defineProperty(HTMLElement.prototype, 'scrollBy', { configurable: true, value: scrollBy });
  onTestFinished(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollBy');
  });
  return moved;
}

const boxOf = (frets: { first: number; last: number }) => ({
  ...initialBox('A', 'minor-pentatonic', 22),
  anchorFret: frets.first + 1,
  frets,
});

test.each(['right-handed', 'left-handed'] as const)(
  'issue 13 AC14, AC17: a %s neck scrolls just far enough to show the whole box',
  (orientation) => {
    const moved = recordScrolls();
    const places = layOut(area(0, NECK_WIDTH), area(0, 2000));
    const selection = selectionOf('A', 'minor-pentatonic');
    const { container, rerender, unmount } = show({ selection, orientation });
    // The left and right edges of fret columns 5 to 8, in pixels of the neck.
    const { nutX, wires } = parts(container);
    const edges = [nutX, ...wires].map((x) => (x / 100) * NECK_WIDTH);
    const [from, to] = [edges[4], edges[8]].sort((a, b) => a - b);
    const box = boxOf({ first: 5, last: 8 });
    const boxed = (extra: Partial<Props> = {}) =>
      rerender(<Fretboard selection={selection} orientation={orientation} box={box} {...extra} />);
    const lastMove = () => moved[moved.length - 1];
    /** Shows the box afresh in a view from \`left\`, 300 px wide, with the neck moved by \`shift\`. */
    const showIn = (left: number, width = 300, shift = 0) => {
      rerender(<Fretboard selection={selection} orientation={orientation} />);
      moved.length = 0;
      places.view = area(left, width);
      places.neck = area(shift, NECK_WIDTH);
      boxed();
    };

    showIn(from - 20);
    expect(moved).toEqual([]);

    // Partly out to the right.
    showIn(to - 310);
    expect(moved.length).toBeGreaterThan(0);
    expect(lastMove()).toBeCloseTo(10, 6);

    // Partly out to the left.
    showIn(from + 30);
    expect(lastMove()).toBeCloseTo(-30, 6);

    // Measured where the neck is now, however far it has been scrolled.
    showIn(0, 300, -from - 40);
    expect(lastMove()).toBeCloseTo(-40, 6);

    // A window narrower than the box shows its left-hand end.
    showIn(from - 25, 50);
    expect(lastMove()).toBeCloseTo(25, 6);

    // Not again for the same box, whatever else changes.
    moved.length = 0;
    boxed({ labelMode: 'degrees' });
    move(middleOf(container, 14));
    expect(moved).toEqual([]);
    rerender(
      <Fretboard
        selection={selection}
        orientation={orientation}
        box={boxOf({ first: 17, last: 20 })}
      />,
    );
    expect(moved.length).toBeGreaterThan(0);
    unmount();
  },
);

import { describe, expect, test } from 'vitest';
import { boxAtFret, boxText, positionBoxes, type Box } from './boxes';
import { TONICS } from './theory/key';
import { formatNote, parseNote, pitchClass } from './theory/note';
import { findScale, SCALES, scaleNotes } from './theory/scale';

function selection(root: string, id: string) {
  const note = parseNote(root);
  const scale = findScale(id);
  if (!note.ok || !scale.ok) throw new Error(`${root} ${id}`);
  return { root: note.value, scale: scale.value };
}

function boxesOf(root: string, id: string, fretCount = 22) {
  const set = positionBoxes(selection(root, id), fretCount);
  if (!set) throw new Error(`${root} ${id} cannot be highlighted`);
  return set;
}

/** "1 5-8" is position 1 from fret 5 to fret 8. */
const summary = (box: Box) => `${box.position} ${box.frets?.first}-${box.frets?.last}`;
/** "6:5 A" is string 6, fret 5, spelled A. */
const spelled = (box: Box) =>
  box.dots.map((dot) => `${dot.string}:${dot.fret} ${formatNote(dot.note)}`);
/** The frets of each string from 6 down to 1. */
const byString = (box: Box) =>
  [6, 5, 4, 3, 2, 1].map((string) =>
    box.dots.filter((dot) => dot.string === string).map((dot) => dot.fret),
  );
const position = (root: string, id: string, frets: string) => {
  const found = boxesOf(root, id).boxes.find((box) => summary(box) === frets);
  if (!found) throw new Error(`no box ${frets}`);
  return found;
};

const A_MINOR_PENTATONIC = [
  ...['4 0-3', '5 2-5', '1 5-8', '2 7-10', '3 9-13'],
  ...['4 12-15', '5 14-17', '1 17-20', '2 19-22'],
];

test('issue 13 AC5: A minor pentatonic has exactly the nine boxes, rising up the neck', () => {
  expect(boxesOf('A', 'minor-pentatonic').boxes.map(summary)).toEqual(A_MINOR_PENTATONIC);
});

test('issue 13 AC3: A minor pentatonic position 1 has its 12 dots', () => {
  const { initial } = boxesOf('A', 'minor-pentatonic');

  expect(summary(initial)).toBe('1 5-8');
  expect(initial.anchorFret).toBe(5);
  expect(byString(initial)).toEqual([
    [5, 8],
    [5, 7],
    [5, 7],
    [5, 7],
    [5, 8],
    [5, 8],
  ]);
});

test('issue 13 AC3: A natural minor position 1 has its 17 dots at frets 4-8', () => {
  const { initial } = boxesOf('A', 'natural-minor');

  expect(summary(initial)).toBe('1 4-8');
  expect(initial.dots).toHaveLength(17);
  expect(byString(initial)).toEqual([
    [5, 7, 8],
    [5, 7, 8],
    [5, 7],
    [4, 5, 7],
    [5, 6, 8],
    [5, 7, 8],
  ]);
});

test('issue 13 AC3: A blues position 1 adds Eb at string 5 fret 6 and string 2 fret 4', () => {
  const { initial } = boxesOf('A', 'blues');

  expect(summary(initial)).toBe('1 4-8');
  expect(initial.dots).toHaveLength(14);
  expect(byString(initial)).toEqual([
    [5, 8],
    [5, 6, 7],
    [5, 7],
    [5, 7],
    [4, 5, 8],
    [5, 8],
  ]);
  expect(spelled(initial)).toEqual(expect.arrayContaining(['5:6 Eb', '2:4 Eb']));
});

test('issue 13 AC3: an anchor that is not a scale note, A harmonic minor position 5 on G', () => {
  const box = position('A', 'harmonic-minor', '5 2-6');

  expect(box.anchorFret).toBe(3);
  expect(spelled(box)).toEqual([
    ...['6:4 G#', '6:5 A'],
    ...['5:2 B', '5:3 C', '5:5 D'],
    ...['4:2 E', '4:3 F', '4:6 G#'],
    ...['3:2 A', '3:4 B', '3:5 C'],
    ...['2:3 D', '2:5 E', '2:6 F'],
    ...['1:4 G#', '1:5 A'],
  ]);
});

test('issue 13 AC3: Db natural minor keeps its double flat', () => {
  const { initial } = boxesOf('Db', 'natural-minor');

  expect(summary(initial)).toBe('1 8-12');
  expect(spelled(initial)).toEqual([
    ...['6:9 Db', '6:11 Eb', '6:12 Fb'],
    ...['5:9 Gb', '5:11 Ab', '5:12 Bbb'],
    ...['4:9 Cb', '4:11 Db'],
    ...['3:8 Eb', '3:9 Fb', '3:11 Gb'],
    ...['2:9 Ab', '2:10 Bbb', '2:12 Cb'],
    ...['1:9 Db', '1:11 Eb', '1:12 Fb'],
  ]);
});

test('issue 13 AC6: E minor pentatonic position 1 is frets 0-3 and again 12-15', () => {
  const { boxes, initial } = boxesOf('E', 'minor-pentatonic');

  expect(summary(initial)).toBe('1 0-3');
  expect(boxes.filter((box) => box.position === 1).map(summary)).toEqual(['1 0-3', '1 12-15']);
});

test('issue 13 AC5: E natural minor at the nut needs F# below it, so position 1 is at 11-15', () => {
  const { boxes, initial } = boxesOf('E', 'natural-minor');

  expect(summary(initial)).toBe('1 11-15');
  expect(boxes.filter((box) => box.position === 1).map(summary)).toEqual(['1 11-15']);
});

test('issue 13 AC5: every scale, tonic and fret count offers consecutive, complete boxes', () => {
  // E2 A2 D3 G3 B3 E4 as MIDI numbers, string 1 first.
  const open = [64, 59, 55, 50, 45, 40];
  const pitch = ({ string, fret }: { string: number; fret: number }) => open[string - 1] + fret;
  const problems: string[] = [];
  let checked = 0;
  for (const scale of SCALES) {
    for (const tonic of TONICS) {
      const root = selection(tonic, scale.id).root;
      const notes = scaleNotes(root, scale);
      if (!notes.ok) throw new Error(notes.error.message);
      const classes = new Set(notes.value.map(pitchClass));
      const longest = boxesOf(tonic, scale.id, 36).boxes;
      for (let fretCount = 1; fretCount <= 36; fretCount++) {
        const { boxes } = boxesOf(tonic, scale.id, fretCount);
        const where = `${tonic} ${scale.id} ${fretCount}`;
        checked += boxes.length;
        // Every box that fits wholly on this neck, and no other.
        const fits = longest.filter((box) => box.frets!.last <= fretCount);
        if (boxes.map(summary).join() !== fits.map(summary).join()) problems.push(`${where} fit`);
        boxes.forEach((box, index) => {
          const sounded = box.dots.map(pitch).sort((a, b) => a - b);
          const wanted: number[] = [];
          for (let midi = 39 + box.anchorFret; midi <= 67 + box.anchorFret; midi++) {
            if (classes.has(midi % 12)) wanted.push(midi);
          }
          if (sounded.join() !== wanted.join()) problems.push(`${where} lost ${summary(box)}`);
          const before = boxes[index - 1];
          if (!before) return;
          if (box.position !== (before.position % 5) + 1) problems.push(`${where} order`);
          if (box.anchorFret <= before.anchorFret) problems.push(`${where} rising`);
          if (summary(box).split(' ')[1] === summary(before).split(' ')[1]) {
            problems.push(`${where} repeated ${summary(box)}`);
          }
        });
      }
    }
  }
  expect(checked).toBeGreaterThan(10000);
  expect(problems).toEqual([]);
});

describe('issue 13 AC18: the initial box', () => {
  test('issue 13 AC18: without a whole position 1 it is the lowest whole box', () => {
    const { boxes, initial } = boxesOf('A', 'minor-pentatonic', 7);

    expect(boxes.map(summary)).toEqual(['4 0-3', '5 2-5']);
    expect(summary(initial)).toBe('4 0-3');
  });

  test('issue 13 AC18: without any whole box it is what exists of position 1', () => {
    const { boxes, initial } = boxesOf('E', 'minor-pentatonic', 2);

    expect(boxes).toEqual([]);
    expect(initial.position).toBe(1);
    expect(byString(initial)).toEqual([[0], [0, 2], [0, 2], [0, 2], [0], [0]]);
    expect(boxText(initial)).toBe('Position 1 (E shape), frets 0-2');
    expect(boxText(boxesOf('E', 'minor-pentatonic', 1).initial)).toBe(
      'Position 1 (E shape), fret 0',
    );
  });

  test('issue 13 AC18: a neck with no dot of position 1 has a box without frets', () => {
    const { boxes, initial } = boxesOf('A', 'minor-pentatonic', 2);

    expect(boxes).toEqual([]);
    expect(initial.position).toBe(1);
    expect(initial.dots).toEqual([]);
    expect(initial.frets).toBeUndefined();
    expect(boxText(initial)).toBe('Position 1 (E shape)');
  });
});

test('issue 13 AC3: a scale that cannot be spelled has no boxes', () => {
  // The major third of B## would need a triple sharp.
  expect(positionBoxes(selection('B##', 'major'), 22)).toBeUndefined();
});

test('issue 13 AC2: the text gives the position and its frets', () => {
  expect(boxText(boxesOf('A', 'minor-pentatonic').initial)).toBe('Position 1 (E shape), frets 5-8');
});

describe('clicking', () => {
  const clicked = (fret: number, current = '1 5-8') => {
    const { boxes } = boxesOf('A', 'minor-pentatonic');
    const found = boxAtFret(boxes, position('A', 'minor-pentatonic', current), fret);
    return found && summary(found);
  };

  test('issue 13 AC20: fret 14 gives position 4 and fret 1 gives position 4 at the nut', () => {
    expect(clicked(14)).toBe('4 12-15');
    expect(clicked(1)).toBe('4 0-3');
  });

  test('issue 13 AC21: the box with the nearest middle wins', () => {
    expect(clicked(10)).toBe('3 9-13');
    expect(clicked(3)).toBe('5 2-5');
  });

  test('issue 13 AC21: on a tie the lower box wins', () => {
    const made = (number: number, first: number, last: number): Box => ({
      position: number,
      anchorFret: first,
      dots: [],
      frets: { first, last },
    });

    const found = boxAtFret([made(1, 1, 5), made(2, 3, 7)], made(5, 20, 22), 4);

    expect(found?.position).toBe(1);
  });

  test('issue 13 AC21: a fret of the current box changes nothing, though others hold it', () => {
    expect(clicked(7)).toBeUndefined();
    expect(clicked(7, '3 9-13')).toBe('1 5-8');
  });

  test('issue 13 AC21: a fret in no box changes nothing', () => {
    const { boxes, initial } = boxesOf('A', 'minor-pentatonic', 7);

    expect(boxAtFret(boxes, initial, 6)).toBeUndefined();
    expect(boxAtFret(boxes, initial, 5)).toBeDefined();
  });
});

test('issue 13 AC23: the text names the shape letter of each position', () => {
  const texts = boxesOf('A', 'minor-pentatonic').boxes.slice(0, 5).map(boxText);

  expect(texts).toEqual([
    'Position 4 (A shape), frets 0-3',
    'Position 5 (G shape), frets 2-5',
    'Position 1 (E shape), frets 5-8',
    'Position 2 (D shape), frets 7-10',
    'Position 3 (C shape), frets 9-13',
  ]);
  expect(boxText(boxesOf('E', 'minor-pentatonic', 1).initial)).toBe('Position 1 (E shape), fret 0');
  expect(boxText(boxesOf('A', 'minor-pentatonic', 2).initial)).toBe('Position 1 (E shape)');
});

import { useLayoutEffect, useRef, useState } from 'react';
import { boxText, type Box } from '../lib/boxes';
import {
  highlightScale,
  noteLabels,
  type LabelMode,
  type NoteDot,
  type ScaleSelection,
} from '../lib/fretboardNotes';
import {
  DEFAULT_FRET_COUNT,
  DOT_SIZE,
  dotX,
  fretCentreX,
  fretAt,
  fretCountProblem,
  fretSpan,
  markerFrets,
  markers,
  minNeckWidth,
  NECK_HEIGHT,
  STRING_COUNT,
  stringWidth,
  stringY,
  wireX,
  type Orientation,
} from '../lib/fretboardLayout';
import { formatNote } from '../lib/theory/note';

const NUT_WIDTH = 8;
const NUT_TOP = 10;
const NUT_HEIGHT = NECK_HEIGHT - 2 * NUT_TOP;
const WIRE_WIDTH = 2;
const MARKER_RADIUS = 6;
const NUMBERS_HEIGHT = 20;

const DOT_RADIUS = DOT_SIZE / 2;
const DOT_CORNER = 4;

const percent = (fraction: number) => `${fraction * 100}%`;

/**
 * A root is a rounded square and any other note a circle. The nested svg places the dot by
 * percentage while its shape and label are sized in pixels.
 */
function Dot({ dot, x, label, faded }: { dot: NoteDot; x: string; label: string; faded: boolean }) {
  return (
    <svg
      className={`fretboard-note${dot.isRoot ? ' root' : ''}${faded ? ' faded' : ''}`}
      x={x}
      y={stringY(dot.string)}
      overflow="visible"
    >
      {dot.isRoot ? (
        <rect x={-DOT_RADIUS} y={-DOT_RADIUS} width={DOT_SIZE} height={DOT_SIZE} rx={DOT_CORNER} />
      ) : (
        <circle r={DOT_RADIUS} />
      )}
      <text textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </svg>
  );
}

/**
 * A static neck, with a dot wherever the selected scale is played. There is no viewBox: across it
 * everything is placed in percentages and sized in pixels, so a resize moves the parts apart
 * without distorting them.
 */
export function Fretboard({
  fretCount = DEFAULT_FRET_COUNT,
  orientation = 'right-handed',
  selection,
  labelMode = 'names',
  box,
  boxAt,
  onSelectBox,
}: {
  fretCount?: number;
  orientation?: Orientation;
  selection?: ScaleSelection;
  labelMode?: LabelMode;
  /** The one position shown at full strength; without it, the whole neck is. */
  box?: Box;
  /** The box a click on a fret would change to; without it, the neck is not clickable. */
  boxAt?: (fret: number) => Box | undefined;
  onSelectBox?: (box: Box) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const neckRef = useRef<SVGSVGElement>(null);
  // Where the pointer is across the window, so that a scroll can tell what has moved under it.
  const pointerX = useRef<number | undefined>(undefined);
  const [hovered, setHovered] = useState<number>();

  // Another box, or the same one on a turned or resized neck, is scrolled into view.
  const scaleId = selection?.scale.id;
  const anchorFret = box?.anchorFret;
  const first = box?.frets?.first;
  const last = box?.frets?.last;
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const drawing = neckRef.current;
    if (!scroller || !drawing || first === undefined || last === undefined) return;
    const { from, to } = fretSpan({ first, last }, fretCount, orientation);
    const neckRect = drawing.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const under = neckRect.left + from * neckRect.width - view.left;
    const over = neckRect.left + to * neckRect.width - view.right;
    // Never past the box's left end, when it is wider than the view. Only the neck's own box is
    // scrolled, so that the page stays where it is.
    const delta = under < 0 ? under : Math.max(0, Math.min(over, under));
    if (delta !== 0) scroller.scrollBy({ left: delta });
  }, [scaleId, anchorFret, first, last, fretCount, orientation]);

  const problem = fretCountProblem(fretCount);
  if (problem) return <p className="message">{problem}</p>;

  const frets = Array.from({ length: fretCount }, (_, index) => index + 1);
  const strings = Array.from({ length: STRING_COUNT }, (_, index) => index + 1);
  const at = (fret: number) => percent(wireX(fret, fretCount, orientation));
  const label = `Guitar fretboard, ${STRING_COUNT} strings, ${fretCount} ${
    fretCount === 1 ? 'fret' : 'frets'
  }, ${orientation}`;
  const highlight = selection && highlightScale(selection, fretCount);
  let name = label;
  // Read by the dots and by the neck's name, so that the two cannot differ.
  let noteTexts: readonly string[] = [];
  let spellingProblem: string | undefined;
  if (selection && highlight) {
    // Named without the octave, which highlighting ignores.
    const root = formatNote({ letter: selection.root.letter, alter: selection.root.alter });
    const scale = `${root} ${selection.scale.name}`;
    if (highlight.ok) {
      noteTexts = noteLabels(highlight.value.notes, selection.scale, labelMode);
      const listed = labelMode === 'degrees' ? `${scale} degrees` : scale;
      name = `${label}, showing ${listed}: ${noteTexts.join(', ')}; root ${root}`;
    } else {
      spellingProblem = `Cannot show ${scale}: ${highlight.error.message}.`;
    }
  }
  if (box) name = `${name}. ${boxText(box)}`;
  const inBox = box && new Set(box.dots.map((dot) => `${dot.string}-${dot.fret}`));

  const fretUnder = (clientX: number) => {
    const rect = neckRef.current!.getBoundingClientRect();
    return fretAt((clientX - rect.left) / rect.width, fretCount, orientation);
  };
  const point = (clientX: number | undefined) => {
    pointerX.current = clientX;
    setHovered(clientX === undefined ? undefined : fretUnder(clientX));
  };
  const clickable = hovered !== undefined && boxAt?.(hovered) !== undefined;

  const neck = (
    <div
      ref={scrollRef}
      onScroll={() => point(pointerX.current)}
      className={
        orientation === 'left-handed' ? 'fretboard-scroll left-handed' : 'fretboard-scroll'
      }
    >
      {/* Hidden: the neck is one image, and loose numbers would not say what they count. */}
      <svg
        className="fretboard-numbers"
        width="100%"
        height={NUMBERS_HEIGHT}
        aria-hidden="true"
        style={{ minWidth: minNeckWidth(fretCount) }}
      >
        {markerFrets(fretCount).map((fret) => (
          <text
            key={fret}
            x={percent(fretCentreX(fret, fretCount, orientation))}
            y={NUMBERS_HEIGHT / 2}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {fret}
          </text>
        ))}
      </svg>
      {/* A shortcut for the mouse: the position buttons reach every box. */}
      <svg
        ref={neckRef}
        onClick={(event) => {
          const fret = fretUnder(event.clientX);
          const chosen = fret === undefined ? undefined : boxAt?.(fret);
          if (chosen) onSelectBox?.(chosen);
        }}
        onPointerMove={(event) => point(event.clientX)}
        onPointerLeave={() => point(undefined)}
        className="fretboard"
        width="100%"
        height={NECK_HEIGHT}
        role="img"
        aria-label={name}
        style={{ minWidth: minNeckWidth(fretCount), cursor: clickable ? 'pointer' : undefined }}
      >
        <rect className="fretboard-neck" width="100%" height="100%" />
        {frets.map((fret) => (
          <line
            key={fret}
            className="fretboard-wire"
            x1={at(fret)}
            x2={at(fret)}
            y1={NUT_TOP}
            y2={NUT_TOP + NUT_HEIGHT}
            strokeWidth={WIRE_WIDTH}
          />
        ))}
        <rect
          className="fretboard-nut"
          x={at(0)}
          y={NUT_TOP}
          width={NUT_WIDTH}
          height={NUT_HEIGHT}
          transform={`translate(${-NUT_WIDTH / 2} 0)`}
        />
        {strings.map((string) => (
          <line
            key={string}
            className="fretboard-string"
            x1={at(0)}
            x2={at(fretCount)}
            y1={stringY(string)}
            y2={stringY(string)}
            strokeWidth={stringWidth(string)}
          />
        ))}
        {markers(fretCount).map(({ fret, y }) => (
          <circle
            key={`${fret}-${y}`}
            className="fretboard-marker"
            cx={percent(fretCentreX(fret, fretCount, orientation))}
            cy={y}
            r={MARKER_RADIUS}
          />
        ))}
        {highlight?.ok && (
          // Hidden, or each dot and label would be read out inside the image.
          <g className="fretboard-notes" aria-hidden="true">
            {highlight.value.dots.map((dot) => (
              <Dot
                key={`${dot.string}-${dot.fret}`}
                dot={dot}
                label={noteTexts[dot.noteIndex]}
                x={percent(dotX(dot.fret, fretCount, orientation))}
                faded={inBox !== undefined && !inBox.has(`${dot.string}-${dot.fret}`)}
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  );

  return (
    <>
      {spellingProblem && <p className="message">{spellingProblem}</p>}
      {neck}
    </>
  );
}

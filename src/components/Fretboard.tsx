import {
  DEFAULT_FRET_COUNT,
  fretCentreX,
  fretCountProblem,
  markers,
  NECK_HEIGHT,
  STRING_COUNT,
  stringWidth,
  stringY,
  wireX,
  type Orientation,
} from '../lib/fretboardLayout';

const NUT_WIDTH = 8;
const NUT_TOP = 10;
const NUT_HEIGHT = NECK_HEIGHT - 2 * NUT_TOP;
const WIRE_WIDTH = 2;
const MARKER_RADIUS = 6;

const percent = (fraction: number) => `${fraction * 100}%`;

/**
 * A static neck. There is no viewBox: across it everything is placed in percentages and sized in
 * pixels, so a resize moves the parts apart without distorting them.
 */
export function Fretboard({
  fretCount = DEFAULT_FRET_COUNT,
  orientation = 'right-handed',
}: {
  fretCount?: number;
  orientation?: Orientation;
}) {
  const problem = fretCountProblem(fretCount);
  if (problem) return <p className="message">{problem}</p>;

  const frets = Array.from({ length: fretCount }, (_, index) => index + 1);
  const strings = Array.from({ length: STRING_COUNT }, (_, index) => index + 1);
  const at = (fret: number) => percent(wireX(fret, fretCount, orientation));
  const label = `Guitar fretboard, ${STRING_COUNT} strings, ${fretCount} ${
    fretCount === 1 ? 'fret' : 'frets'
  }, ${orientation}`;

  return (
    <div
      className={
        orientation === 'left-handed' ? 'fretboard-scroll left-handed' : 'fretboard-scroll'
      }
    >
      <svg className="fretboard" width="100%" height={NECK_HEIGHT} role="img" aria-label={label}>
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
      </svg>
    </div>
  );
}

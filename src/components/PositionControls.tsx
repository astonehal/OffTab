import { boxText, type Box } from '../lib/boxes';

/** A step to the neighbouring box. Without one it stays focusable and does nothing. */
function Step({
  text,
  to,
  onSelect,
}: {
  text: string;
  to: Box | undefined;
  onSelect: (box: Box) => void;
}) {
  return (
    <button
      type="button"
      className="position-button"
      // Not `disabled`, which would drop keyboard focus at the end of the neck.
      aria-disabled={to ? undefined : true}
      onClick={() => to && onSelect(to)}
    >
      {text}
    </button>
  );
}

/**
 * The buttons and text of box mode. Always mounted, without a box too, so that the status region
 * exists before its text changes and the change is announced.
 */
export function PositionControls({
  box,
  lower,
  higher,
  onSelect,
}: {
  box?: Box;
  lower?: Box;
  higher?: Box;
  onSelect: (box: Box) => void;
}) {
  return (
    <div className={box ? 'position-controls shown' : 'position-controls'}>
      {box && <Step text="Lower position" to={lower} onSelect={onSelect} />}
      <p role="status" className="position-text">
        {box && boxText(box)}
      </p>
      {box && <Step text="Higher position" to={higher} onSelect={onSelect} />}
    </div>
  );
}

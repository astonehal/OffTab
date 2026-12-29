import { useId } from 'react';
import type { LabelMode } from '../lib/fretboardNotes';

const OPTIONS: { mode: LabelMode; text: string }[] = [
  { mode: 'names', text: 'Note names' },
  { mode: 'degrees', text: 'Degrees' },
];

/** What the dots say. Native radio buttons, drawn as a two-part pill. */
export function LabelToggle({
  value,
  onChange,
}: {
  value: LabelMode;
  onChange: (mode: LabelMode) => void;
}) {
  const id = useId();
  return (
    <div className="label-toggle" role="radiogroup" aria-labelledby={id}>
      <span id={id}>Labels</span>
      <span className="label-options">
        {OPTIONS.map(({ mode, text }) => (
          <label key={mode}>
            <input
              type="radio"
              name={id}
              checked={value === mode}
              onChange={() => onChange(mode)}
            />
            {/* The attribute lets the style keep room for the bold text. */}
            <span data-text={text}>{text}</span>
          </label>
        ))}
      </span>
    </div>
  );
}

import { useId } from 'react';
import type { KeyScale, ScaleMark } from '../lib/theory/key';
import { formatNote, type Note } from '../lib/theory/note';

const GROUPS: { mark: ScaleMark; label: string }[] = [
  { mark: 'diatonic', label: 'Diatonic' },
  { mark: 'idiomatic', label: 'Idiomatic' },
];

/** The scales on offer for a key, in the order given within each group. */
export function ScalePicker({
  root,
  scales,
  value,
  onChange,
}: {
  root: Note;
  scales: readonly KeyScale[];
  value: string; // ScaleDefinition.id
  onChange: (scaleId: string) => void;
}) {
  const id = useId();
  return (
    <div className="scale-picker">
      <label htmlFor={id}>Scale</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {GROUPS.map(({ mark, label }) => (
          <optgroup key={mark} label={label}>
            {scales
              .filter((entry) => entry.mark === mark)
              .map(({ scale }) => (
                <option key={scale.id} value={scale.id}>
                  {formatNote(root)} {scale.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

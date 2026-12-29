import type { LabelMode } from '../lib/fretboardNotes';
import { PillToggle } from './PillToggle';

const OPTIONS: readonly { value: LabelMode; text: string }[] = [
  { value: 'names', text: 'Note names' },
  { value: 'degrees', text: 'Degrees' },
];

/** What the dots say. */
export function LabelToggle({
  value,
  onChange,
}: {
  value: LabelMode;
  onChange: (mode: LabelMode) => void;
}) {
  return <PillToggle caption="Labels" options={OPTIONS} value={value} onChange={onChange} />;
}

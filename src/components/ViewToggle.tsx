import type { ViewMode } from '../lib/boxes';
import { PillToggle } from './PillToggle';

const OPTIONS: readonly { value: ViewMode; text: string }[] = [
  { value: 'full', text: 'Full neck' },
  { value: 'box', text: 'One position' },
];

/** Whether the whole neck shows or one position of it. */
export function ViewToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return <PillToggle caption="View" options={OPTIONS} value={value} onChange={onChange} />;
}

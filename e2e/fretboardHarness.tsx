// The app has no controls for handedness or fret count, so fretboard.spec.ts imports this from the
// dev server to draw other fretboards inside the app's own panel, with its own styles.
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Fretboard } from '../src/components/Fretboard';
import type { Orientation } from '../src/lib/fretboardLayout';

let root: Root | undefined;

export function showFretboard(props: { fretCount?: number; orientation?: Orientation }) {
  if (!root) {
    const host = document.createElement('div');
    // No box of its own, so the fretboard is laid out as a child of the panel, as in the app.
    host.style.display = 'contents';
    document.querySelector('.panel-body')!.append(host);
    root = createRoot(host);
  }
  root.render(
    <StrictMode>
      <Fretboard {...props} />
    </StrictMode>,
  );
}

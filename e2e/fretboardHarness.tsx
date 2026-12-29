// The app has no controls for handedness, fret count, root or scale, so fretboard.spec.ts and
// highlight.spec.ts import this from the dev server to draw other fretboards inside the app's own
// panel, with its own styles.
import { StrictMode, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Fretboard } from '../src/components/Fretboard';

let root: Root | undefined;

export function showFretboard(props: ComponentProps<typeof Fretboard>) {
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

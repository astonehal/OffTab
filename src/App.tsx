import { useEffect, useState, type ComponentType } from 'react';
import './app.css';
import { createPlayer } from './audio/player';
import { AppLayout } from './components/AppLayout';
import { LibraryView } from './components/LibraryView';
import { canonicalQuery, navigate, useLocation } from './components/navigation';
import { NotFoundView } from './components/NotFoundView';
import { PracticeView } from './components/PracticeView';
import { ReviewView } from './components/ReviewView';
import { useHeadingFocus } from './components/useHeadingFocus';
import type { ViewMode } from './lib/boxes';
import type { LabelMode } from './lib/fretboardNotes';
import { matchRoute, type Route } from './lib/routes';
import { libraryUrl, practiceUrl } from './lib/trackPath';

const VIEW_COMPONENTS: Record<Exclude<Route, 'practice'>, ComponentType> = {
  library: LibraryView,
  review: ReviewView,
  'not-found': NotFoundView,
};

/** What the nav links return to. Lost on reload. */
interface LastShown {
  folder: string;
  track: string | null;
}

/** Returns `last` itself when the address adds nothing to it. */
function remember(last: LastShown, route: Route, search: string): LastShown {
  const params = new URLSearchParams(search);
  const folder = route === 'library' ? (params.get('folder') ?? '') : last.folder;
  const track = route === 'practice' ? params.get('track') || last.track : last.track;
  return folder === last.folder && track === last.track ? last : { folder, track };
}

function OtherView({ route }: { route: Exclude<Route, 'practice'> }) {
  const View = VIEW_COMPONENTS[route];
  return <View />;
}

export function App() {
  const { pathname, search } = useLocation();
  const route = matchRoute(pathname);
  useHeadingFocus(`${route}?${canonicalQuery(search)}`);

  // The app's, so that playback goes on while Practice is not shown.
  const [player] = useState(() => createPlayer());
  const [last, setLast] = useState<LastShown>({ folder: '', track: null });
  // Held here so that it outlives the Practice view. A reload starts again at note names.
  const [labelMode, setLabelMode] = useState<LabelMode>('names');
  // The same for the view: a reload starts again on the full neck.
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  const next = remember(last, route, search);
  // Set during render, so that no frame shows the links from before.
  if (next !== last) setLast(next);

  useEffect(() => {
    if (pathname === '/') navigate('/library', { replace: true });
  }, [pathname]);

  const links = {
    library: libraryUrl(next.folder),
    practice: practiceUrl(next.track),
    review: '/review',
  };

  return (
    <AppLayout route={route} links={links}>
      {route === 'practice' ? (
        <PracticeView
          player={player}
          labelMode={labelMode}
          onLabelModeChange={setLabelMode}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      ) : (
        <OtherView route={route} />
      )}
    </AppLayout>
  );
}

import { useEffect, useState } from 'react';
import type { Player } from '../audio/player';
import type { Track } from '../data/trackLibrary';
import { boxAtFret, positionBoxes, type Box, type ViewMode } from '../lib/boxes';
import type { LabelMode } from '../lib/fretboardNotes';
import { DEFAULT_FRET_COUNT } from '../lib/fretboardLayout';
import { errorLines, formatKey, formatTempo } from '../lib/library';
import { scalesForKey, type KeyScales } from '../lib/theory/key';
import { libraryUrl, splitTrackPath } from '../lib/trackPath';
import { Fretboard } from './Fretboard';
import { PracticeIcon } from './icons';
import { LabelToggle } from './LabelToggle';
import { Link } from './Link';
import { useLocation } from './navigation';
import { PlayerControls } from './PlayerControls';
import { PositionControls } from './PositionControls';
import { ScalePicker } from './ScalePicker';
import { useTrackListing } from './useTrackListing';
import { ViewPanel } from './ViewPanel';
import { ViewToggle } from './ViewToggle';

/** The player and choices are the app's, so that they are kept while this view is not shown. */
interface ChoiceProps {
  player: Player;
  labelMode: LabelMode;
  onLabelModeChange: (mode: LabelMode) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export function PracticeView(props: ChoiceProps) {
  const { search } = useLocation();
  const path = new URLSearchParams(search).get('track');

  return (
    <ViewPanel title="Practice" icon={<PracticeIcon />}>
      {path ? (
        <SelectedTrack path={path} {...props} />
      ) : (
        <>
          <p className="message">No track is selected. Choose one in the Library.</p>
          <LibraryLink />
        </>
      )}
    </ViewPanel>
  );
}

function LibraryLink() {
  return (
    <Link to={libraryUrl('')} className="button">
      Go to the Library
    </Link>
  );
}

/** Lists the track's folder, so the sidecar is read again on every visit. */
function SelectedTrack({ path, ...choices }: { path: string } & ChoiceProps) {
  const { folder, fileName } = splitTrackPath(path);
  const { listing, retry } = useTrackListing(folder);
  const track =
    listing.status === 'ok'
      ? listing.tracks.find((candidate) => candidate.fileName === fileName)
      : undefined;

  // The audio to have: undefined while that is not known, null when the track cannot be shown.
  const wanted = listing.status === 'loading' ? undefined : track?.sidecar.ok ? track.path : null;
  const { player } = choices;
  // The listing's name for the track, which the address need not spell: "/song.mp3" is "song.mp3".
  const listed = folder === '' ? fileName : `${folder}/${fileName}`;
  // No cleanup: leaving Practice must not stop playback.
  useEffect(() => {
    if (wanted) player.load(wanted);
    // While the listing loads, only another track's audio is dropped.
    else if (wanted === null || player.getSnapshot().track !== listed) player.unload();
  }, [player, listed, wanted]);

  if (listing.status === 'loading') {
    return (
      <p role="status" className="message">
        Loading the track...
      </p>
    );
  }
  if (listing.status === 'error') {
    return (
      <>
        <p role="alert" className="message">
          The track could not be loaded.
        </p>
        <button
          type="button"
          className="button"
          onClick={(event) => {
            // The button goes away with the error, so focus moves to the view heading first.
            event.currentTarget.closest('section')?.querySelector('h2')?.focus();
            retry();
          }}
        >
          Try again
        </button>
        <LibraryLink />
      </>
    );
  }

  if (!track) {
    return (
      <>
        <p className="message">The track {path} could not be found.</p>
        <LibraryLink />
      </>
    );
  }
  return <TrackDetails track={track} {...choices} />;
}

function TrackDetails({ track, player, ...choices }: { track: Track } & ChoiceProps) {
  const { sidecar } = track;

  if (!sidecar.ok) {
    const { lines, more } = errorLines(sidecar.message);
    return (
      <>
        <p className="message">{track.path} cannot be opened.</p>
        <div className="track-problem">
          {lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
          {more > 0 && <p>and {more} more</p>}
        </div>
        <LibraryLink />
      </>
    );
  }

  const offered = scalesForKey(sidecar.metadata.key);

  return (
    <>
      <h3 className="track-name">{track.name}</h3>
      <dl className="track-facts">
        <div>
          <dt>Key</dt>
          <dd>{formatKey(sidecar.metadata.key)}</dd>
        </div>
        <div>
          <dt>Tempo</dt>
          <dd>{formatTempo(sidecar.metadata.tempo)}</dd>
        </div>
      </dl>
      <PlayerControls
        key={`player ${track.path}`}
        player={player}
        track={track.path}
        fileName={track.fileName}
      />
      {offered.ok ? (
        // Keyed by the track, so that another track never starts with this one's choice.
        <ScaleFretboard key={track.path} keyScales={offered.value} {...choices} />
      ) : (
        <Fretboard />
      )}
    </>
  );
}

/** The controls and their neck. The scale starts at the key's default, the first offered. */
function ScaleFretboard({
  keyScales: { root, scales },
  labelMode,
  onLabelModeChange,
  viewMode,
  onViewModeChange,
}: { keyScales: KeyScales } & Omit<ChoiceProps, 'player'>) {
  const [scaleId, setScaleId] = useState(scales[0].scale.id);
  // The chosen box, by its anchor; none is the scale's first. Kept while the full neck shows.
  const [anchor, setAnchor] = useState<number>();
  const scale = scales.find((entry) => entry.scale.id === scaleId)?.scale;
  const selection = scale && { root, scale };
  const set =
    viewMode === 'box' && selection ? positionBoxes(selection, DEFAULT_FRET_COUNT) : undefined;
  const box = set && (set.boxes.find((entry) => entry.anchorFret === anchor) ?? set.initial);
  // -1 when no box is whole, which leaves both neighbours undefined.
  const index = set && box ? set.boxes.indexOf(box) : -1;

  const select = (chosen: Box) => setAnchor(chosen.anchorFret);

  return (
    <>
      <div className="fretboard-controls">
        <ScalePicker
          root={root}
          scales={scales}
          value={scaleId}
          onChange={(id) => {
            setScaleId(id);
            setAnchor(undefined);
          }}
        />
        <LabelToggle value={labelMode} onChange={onLabelModeChange} />
        <ViewToggle value={viewMode} onChange={onViewModeChange} />
      </div>
      <Fretboard
        selection={selection}
        labelMode={labelMode}
        box={box}
        boxAt={set && box ? (fret) => boxAtFret(set.boxes, box, fret) : undefined}
        onSelectBox={select}
      />
      {/* Below the neck, so that the neck keeps its place when box mode starts. */}
      <PositionControls
        box={box}
        lower={index > 0 ? set?.boxes[index - 1] : undefined}
        higher={index >= 0 ? set?.boxes[index + 1] : undefined}
        onSelect={select}
      />
    </>
  );
}

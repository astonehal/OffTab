import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { Player } from '../audio/player';
import { formatTime } from '../lib/formatTime';

/** Often enough for the time and slider to move at least 4 times a second. */
const REFRESH_MS = 100;
/** What an arrow key on the slider moves by; Home and End are left to the browser. */
const ARROW_SECONDS: Partial<Record<string, number>> = {
  ArrowLeft: -5,
  ArrowDown: -5,
  ArrowRight: 5,
  ArrowUp: 5,
};

/** The player's buttons, time and seek slider for one track. */
export function PlayerControls({
  player,
  track,
  fileName,
}: {
  player: Player;
  track: string;
  fileName: string;
}) {
  const snapshot = useSyncExternalStore(player.subscribe, player.getSnapshot);
  // Until the player has this track, whatever it holds is not shown.
  const audio = snapshot.track === track ? snapshot.audio : 'loading';
  const ready = audio === 'ready';

  // Asked for, not subscribed to: the position moves between the player's notifications.
  const [position, setPosition] = useState(() => player.getPosition());
  useEffect(() => {
    const refresh = () => setPosition(player.getPosition());
    const unsubscribe = player.subscribe(refresh);
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [player]);

  // While the pointer is down on the slider, the draft stands in for the position: it drives the
  // thumb and the time, and the audio is sought once, on release, if the thumb was moved.
  const drag = useRef<{ to: number | null } | null>(null);
  const [draft, setDraft] = useState<number | null>(null);

  // A drag is given up on leaving, or when the slider is disabled or enabled again: the release
  // may never arrive.
  useEffect(
    () => () => {
      if (drag.current) player.letGo(null);
      drag.current = null;
    },
    [player, ready],
  );
  if (!ready && draft !== null) setDraft(null);

  const duration = ready ? snapshot.duration : 0;
  const shown = ready ? (draft ?? position) : 0;
  const playing = ready && snapshot.state === 'playing';

  function change(seconds: number) {
    if (!drag.current) return player.seek(seconds);
    drag.current.to = seconds;
    setDraft(seconds);
  }

  function release() {
    if (!drag.current) return;
    const { to } = drag.current;
    drag.current = null;
    setDraft(null);
    player.letGo(to);
  }

  function arrow(event: KeyboardEvent) {
    const step = ARROW_SECONDS[event.key];
    // With a modifier it is the browser's own shortcut, such as Alt+Left for Back.
    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (!drag.current) player.seek(player.getPosition() + step);
  }

  return (
    <div className="player">
      <div className="player-bar">
        <button
          type="button"
          className="player-button player-play"
          disabled={!ready}
          onClick={() => (playing ? player.pause() : player.play())}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="player-button" disabled={!ready} onClick={player.stop}>
          Stop
        </button>
        <input
          type="range"
          className="player-seek"
          aria-label="Seek"
          aria-valuetext={`${formatTime(shown)} of ${formatTime(duration)}`}
          min={0}
          max={duration}
          step="any"
          value={shown}
          disabled={!ready}
          onChange={(event) => change(Number(event.target.value))}
          onPointerDown={(event) => {
            // A disabled slider still gets this, and takes no capture to end the drag with.
            if (!ready || event.button !== 0) return;
            drag.current = { to: null };
            setDraft(shown);
            player.hold();
          }}
          onLostPointerCapture={release}
          onKeyDown={arrow}
        />
        {/* Plain text: a live region would read the running time out without end. */}
        <p className="player-time">{`${formatTime(shown)} / ${formatTime(duration)}`}</p>
      </div>
      {audio === 'loading' && (
        <p role="status" className="message">
          Loading the audio...
        </p>
      )}
      {audio === 'load-error' && (
        <>
          <p role="alert" className="message">
            The audio could not be loaded.
          </p>
          <button
            type="button"
            className="button"
            onClick={(event) => {
              // The button goes away with the error, so focus moves to the view heading first.
              event.currentTarget.closest('section')?.querySelector('h2')?.focus();
              player.load(track);
            }}
          >
            Try again
          </button>
        </>
      )}
      {audio === 'decode-error' && (
        <p role="alert" className="message">
          {fileName} cannot be played.
        </p>
      )}
    </div>
  );
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Player } from '../audio/player';
import { formatTime } from '../lib/formatTime';

/** Often enough for the time and slider to move at least 4 times a second. */
const REFRESH_MS = 100;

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

  const duration = ready ? snapshot.duration : 0;
  const shown = ready ? position : 0;
  const playing = ready && snapshot.state === 'playing';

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
          onChange={(event) => player.seek(Number(event.target.value))}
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

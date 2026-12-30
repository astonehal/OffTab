# OffTab

A guitar improvisation practice app: play along to backing tracks with an interactive fretboard,
record takes, and later get fit and "catchiness" feedback. It is at an early stage: the Library view
lists your backing tracks, the Practice view plays a track and shows its name, key and tempo, and the
Review view is still empty.

Below the key and tempo are the player controls: "Play" (which reads "Pause" while the track plays),
"Stop", a slider to seek with, and the current time and duration. A track opens stopped at 0:00,
also after a page reload, and at its end it stops and returns to 0:00. It keeps playing while you are
on the Library or Review view; return to Practice to pause it. Opening another track stops it.

With the keyboard, Tab reaches the buttons and the slider. On the slider, the Left or Down arrow goes
back 5 seconds, Right or Up goes forward 5 seconds, and Home and End go to the start and the end.
Dragging the slider moves the sound once, when you let go.

Below the player, the Practice view draws a fretboard that highlights a scale with the root
notes standing out, and numbers the frets that have position markers. A dropdown chooses among the
scales that suit the key, starting at Major for a major key and Natural minor for a minor key, and
the dots can show note names or scale degrees.

The "View" control switches between the full neck and one CAGED position: the other notes are faded,
and the "Lower position" and "Higher position" buttons, or a click on the neck, move to another
position. A position that would need a note below the open strings is not offered.

## Requirements

- [Node.js](https://nodejs.org/) 26.0.0 or newer, which includes npm
- A current desktop version of Chrome or Edge

## Install

From the repository root:

```sh
npm install
npx playwright install chromium
```

The second command downloads the browser used by the end-to-end tests. It is a large download and
is only needed once per Playwright version.

## Run

```sh
npm run dev
```

Open the local URL that is printed, normally <http://localhost:5173/>. Press Ctrl+C to stop.

## Add your backing tracks

Create a folder named `tracks` in the repository root and put your audio files in it: `.mp3`,
`.wav`, `.flac`, `.ogg`, `.opus`, `.m4a` or `.aac`. You can sort them into subfolders, which the
Library view lets you browse. After adding, changing or removing files, refresh the page.

- The folder is read by the app's own server, which also serves the audio files to the page. This
  works with `npm run dev` and with the preview server of a build (`npm run build`, then
  `npx vite preview`). Hosting `dist/` any other way shows no tracks.
- Shortcuts inside `tracks` (symlinks and junctions) are skipped, so nothing outside the folder is
  read. `tracks` itself may be a junction or symlink to your music folder.
- Files and folders whose names start with `.` are not shown.
- Nothing is sent anywhere else. Running a server with `--host` would let other devices on your
  network read the track list and the audio files.

## Commands

| Command                | What it does                                              |
| ---------------------- | --------------------------------------------------------- |
| `npm run dev`          | Starts the development server                             |
| `npm run build`        | Writes a production build to `dist/`                      |
| `npm run lint`         | Runs ESLint and checks formatting with Prettier           |
| `npm run format`       | Rewrites files to fix formatting                          |
| `npm run format:check` | Checks formatting without changing files                  |
| `npm run typecheck`    | Type checks the app and test code                         |
| `npm run test`         | Runs the unit and component tests once                    |
| `npm run test:e2e`     | Runs the browser tests against the dev server and a build |

## Backing track metadata

Each backing track has a JSON file beside it that states its key, tempo and, optionally, chord
changes. A track without a valid one is listed with the reason and cannot be opened. See
[the sidecar format](docs/sidecar-format.md).

## Audio files

This repository is public. Do not commit backing tracks or recorded takes; `.gitignore` excludes
`/tracks`, `/takes` and common audio formats.

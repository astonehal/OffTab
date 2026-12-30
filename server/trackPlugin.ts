import { open } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Connect, Logger, Plugin } from 'vite';
import { findAudioFile, readListing } from './trackLibrary.ts';

const LISTING = '/api/tracks';
const AUDIO = '/api/audio';
const DEFAULT_DIR = 'tracks';

// One for each of AUDIO_EXTENSIONS. An .opus file is Opus in an Ogg container.
const CONTENT_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
};

const PROTECTIVE_HEADERS = {
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

function isInside(dir: string, candidate: string): boolean {
  const relative = path.relative(dir, candidate);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

/** Sends the whole file. Range is ignored. */
async function sendAudio(
  rootDir: string,
  track: string,
  head: boolean,
  res: ServerResponse,
): Promise<void> {
  const file = await findAudioFile(rootDir, track);
  if (file === null) {
    res.writeHead(404, PROTECTIVE_HEADERS).end();
    return;
  }
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    res.writeHead(200, {
      ...PROTECTIVE_HEADERS,
      'Content-Type': CONTENT_TYPES[path.extname(file).toLowerCase()],
      'Content-Length': size,
    });
    if (head || size === 0) {
      res.end();
      return;
    }
    // No further than the length already sent, should the file grow.
    await pipeline(handle.createReadStream({ end: size - 1 }), res);
  } finally {
    // Does nothing if the stream has closed it.
    await handle.close();
  }
}

/**
 * Serves, in the dev and preview servers, one folder's listing at GET /api/tracks?folder=<path> and
 * one audio file of it at GET /api/audio?track=<path>. `dir` is relative to the project root; the
 * default is "tracks".
 */
export function trackLibrary(options: { dir?: string }): Plugin {
  let tracksDir = '';
  let label = '';

  function resolveDir(projectRoot: string) {
    return path.resolve(projectRoot, options.dir || DEFAULT_DIR);
  }

  function middleware(logger: Logger): Connect.NextHandleFunction {
    return (req: IncomingMessage, res: ServerResponse, next) => {
      // Split by hand: new URL() can throw on a path that starts with "//".
      const url = req.url ?? '';
      const query = url.indexOf('?');
      const endpoint = query < 0 ? url : url.slice(0, query);
      if (endpoint !== LISTING && endpoint !== AUDIO) {
        next();
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      const params = new URLSearchParams(query < 0 ? '' : url.slice(query + 1));
      if (endpoint === AUDIO) {
        const track = params.get('track') ?? '';
        sendAudio(tracksDir, track, req.method === 'HEAD', res).catch((error: unknown) => {
          const { code } = error as NodeJS.ErrnoException;
          // The browser gave up on the download: during it, or before it could start.
          if (code === 'ERR_STREAM_PREMATURE_CLOSE' || code === 'ERR_STREAM_UNABLE_TO_PIPE') return;
          if (!res.headersSent) {
            // ENOENT: the file went after it was found.
            res.writeHead(code === 'ENOENT' ? 404 : 500, PROTECTIVE_HEADERS).end();
            if (code === 'ENOENT') return;
          }
          logger.error(`Could not send an audio file: ${String(error)}`);
        });
        return;
      }
      function reply(status: number, body: unknown) {
        // Before the headers: a listing too long for one string throws, and can still get a 500.
        const text = JSON.stringify(body);
        res
          .writeHead(status, {
            ...PROTECTIVE_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
          })
          .end(text);
      }
      readListing(tracksDir, label, params.get('folder') ?? '')
        .then((listing) => reply(200, listing))
        .catch((error: unknown) => {
          logger.error(`Could not list the track folder: ${String(error)}`);
          reply(500, { status: 'error' });
        });
    };
  }

  return {
    name: 'offtab:track-library',
    config(userConfig) {
      const dir = resolveDir(path.resolve(userConfig.root ?? process.cwd()));
      return {
        server: {
          // Files added there are data: they must not reload the page or be held open.
          watch: { ignored: [(candidate: string) => isInside(dir, candidate)] },
        },
        // The default scan is every HTML file under the root, which would read the track folder.
        optimizeDeps: { entries: ['index.html'] },
      };
    },
    configResolved(config) {
      tracksDir = resolveDir(config.root);
      label = path.relative(config.root, tracksDir).replaceAll('\\', '/');
    },
    // Added in the hook itself, so it runs after Vite's host check and CORS but before the static
    // files and the SPA fallback.
    configureServer(server) {
      server.middlewares.use(middleware(server.config.logger));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(server.config.logger));
    },
  };
}

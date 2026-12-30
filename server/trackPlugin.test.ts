// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import http, { type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createServer, preview, type PreviewServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { findAudioFile, readListing } from './trackLibrary.ts';
import { trackLibrary } from './trackPlugin';

// Passes through, so that a test can hand the server a listing or a file that the disk would not.
vi.mock('./trackLibrary.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./trackLibrary.ts')>();
  return {
    readListing: vi.fn(actual.readListing),
    findAudioFile: vi.fn(actual.findAudioFile),
  };
});

// Passes through, so that a test can see whether the server closed what it opened.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, open: vi.fn(actual.open) };
});

// Every byte value, so that a text decoding on the way would show.
const BYTES = Buffer.from(Array.from({ length: 1024 }, (_, index) => index % 256));

let root: string;
let dev: ViteDevServer;
let built: PreviewServer;

function write(relative: string, content: string | Buffer = '') {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

beforeAll(async () => {
  root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'offtab-plugin-')));
  write('index.html', '<!doctype html><title>app</title>');
  write('dist/index.html', '<!doctype html><title>app</title>');
  write('src/main.js', '');
  write('secret.mp3', 'SECRET');
  write('tracks/a.mp3');
  write('tracks/sub/page.html', '<p>not part of the app</p>');
  write('tracks/sub/tsconfig.json', '{}');
  for (const extension of ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac']) {
    write(`tracks/sub/${extension}/tone.${extension}`, BYTES);
  }
  write('tracks/sub/upper/TONE.MP3', BYTES);
  write('tracks/sub/My Song + #1 & 50% é.mp3', BYTES);
  write('tracks/sub/empty.wav');
  write('tracks/sub/big.wav', Buffer.alloc(16 * 1024 * 1024));
  write('tracks/sub/.hidden.mp3', 'SECRET');
  write('tracks/sub/.cache/b.mp3', 'SECRET');
  write('tracks/sub/notes.txt', 'SECRET');
  write('outside/secret.mp3', 'SECRET');
  symlinkSync(path.join(root, 'outside'), path.join(root, 'tracks/sub/link'), 'junction');

  const shared = {
    root,
    configFile: false as const,
    logLevel: 'silent' as const,
    plugins: [trackLibrary({})],
    cacheDir: path.join(root, '.vite'),
  };
  dev = await createServer({ ...shared, server: { host: '127.0.0.1', port: 0 } });
  await dev.listen();
  built = await preview({ ...shared, preview: { host: '127.0.0.1', port: 0 } });
});

afterAll(async () => {
  await dev?.close();
  await built?.close();
  rmSync(root, { recursive: true, force: true });
});

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
  bytes: Buffer;
}

/** node:http sends the path and headers as written, which fetch does not. */
function send(
  server: http.Server | object,
  url: string,
  { method = 'GET', headers = {} }: { method?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const { port } = (server as http.Server).address() as AddressInfo;
  return new Promise((resolve, reject) => {
    http
      .request({ host: '127.0.0.1', port, path: url, method, headers, agent: false }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const bytes = Buffer.concat(chunks);
          const body = bytes.toString('utf8');
          resolve({ status: res.statusCode!, headers: res.headers, body, bytes });
        });
      })
      .on('error', reject)
      .end();
  });
}

describe.each([
  ['dev', () => dev.httpServer!],
  ['preview', () => built.httpServer],
])('the %s server', (_, server) => {
  test('issue 4 AC1: answers with the listing and the protective headers', async () => {
    const reply = await send(server(), '/api/tracks?folder=');

    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toContain('application/json');
    expect(reply.headers['cache-control']).toBe('no-store');
    expect(reply.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(reply.headers['x-content-type-options']).toBe('nosniff');
    expect(JSON.parse(reply.body)).toEqual({
      status: 'ok',
      root: 'tracks',
      folder: '',
      folders: ['sub'],
      files: [{ name: 'a.mp3', size: 0 }],
    });
    // No folder parameter is the root too.
    expect((await send(server(), '/api/tracks')).body).toBe(reply.body);
  });

  test.each([
    '..',
    '%2e%2e',
    '%2E%2E',
    '..%2F',
    '..%2Fsrc',
    'sub/../..',
    'sub%2F..%2F..',
    '..%5C',
    '%2e%2e%5csrc',
    '%252e%252e',
    '%2F',
    'C:%5C',
    'C%3A%2F',
    '%00',
  ])('issue 4 AC21: folder=%s gets no listing', async (folder) => {
    const reply = await send(server(), `/api/tracks?folder=${folder}`);

    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ status: 'not-found', root: 'tracks' });
  });

  test('issue 4 AC11: a listing that cannot be serialised is a 500, and serving goes on', async () => {
    // What JSON.stringify does for a listing over the engine's string limit.
    const tooLong = {
      toJSON() {
        throw new RangeError('Invalid string length');
      },
    };
    vi.mocked(readListing).mockResolvedValueOnce(tooLong as never);
    const unanswered = new Promise<{ status: string; body: string }>((resolve) =>
      setTimeout(() => resolve({ status: 'no reply', body: '' }), 2000),
    );

    const reply = await Promise.race([send(server(), '/api/tracks'), unanswered]);

    expect(reply.status).toBe(500);
    expect(JSON.parse(reply.body)).toEqual({ status: 'error' });
    expect((await send(server(), '/api/tracks')).status).toBe(200);
  });

  test('issue 4 AC21: the listing route serves no file', async () => {
    for (const url of ['/api/tracks/../secret.mp3', '/api/tracks/a.mp3']) {
      const reply = await send(server(), url);
      expect(reply.headers['cross-origin-resource-policy']).toBeUndefined();
      expect(reply.headers['content-type'] ?? '').not.toContain('application/json');
    }
  });

  test('issue 4 AC21: only GET and HEAD are answered', async () => {
    expect((await send(server(), '/api/tracks', { method: 'HEAD' })).status).toBe(200);
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const reply = await send(server(), '/api/tracks', { method });
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe('GET, HEAD');
    }
  });

  test('issue 4 AC21: a foreign Host header is refused', async () => {
    const reply = await send(server(), '/api/tracks', { headers: { host: 'evil.example' } });

    expect(reply.status).toBe(403);
    expect(reply.body).not.toContain('a.mp3');
  });

  test('issue 4 AC21: a foreign Origin is given no CORS permission', async () => {
    const allowed = async (origin: string) =>
      (await send(server(), '/api/tracks', { headers: { origin } })).headers[
        'access-control-allow-origin'
      ];

    expect(await allowed('https://evil.example')).toBeUndefined();
    // Positive control: the default still allows localhost.
    expect(await allowed('http://localhost:9999')).toBe('http://localhost:9999');
  });

  const audio = (track: string) => `/api/audio?${new URLSearchParams({ track })}`;

  /** The file handles opened since the mock was last cleared that are still open. */
  async function stillOpen() {
    const handles = await Promise.all(
      vi.mocked(fsPromises.open).mock.results.map((result) => result.value),
    );
    return handles.filter((handle) => handle.fd !== -1).length;
  }

  test.each([
    ['mp3', 'audio/mpeg'],
    ['wav', 'audio/wav'],
    ['flac', 'audio/flac'],
    ['ogg', 'audio/ogg'],
    ['opus', 'audio/ogg'],
    ['m4a', 'audio/mp4'],
    ['aac', 'audio/aac'],
  ])('issue 14 AC1: a .%s file is sent whole as %s', async (extension, type) => {
    const reply = await send(server(), audio(`sub/${extension}/tone.${extension}`));

    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe(type);
    expect(reply.headers['content-length']).toBe('1024');
    expect(reply.headers['cache-control']).toBe('no-store');
    expect(reply.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(reply.headers['x-content-type-options']).toBe('nosniff');
    expect(reply.bytes.equals(BYTES)).toBe(true);
  });

  test('issue 14 AC1: the extension of the type ignores case', async () => {
    const reply = await send(server(), audio('sub/upper/TONE.MP3'));

    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe('audio/mpeg');
  });

  test('issue 14 AC1: a name with spaces and reserved characters is found', async () => {
    const reply = await send(server(), audio('sub/My Song + #1 & 50% é.mp3'));

    expect(reply.status).toBe(200);
    expect(reply.bytes.equals(BYTES)).toBe(true);
  });

  test('issue 14 AC1: an empty file is sent as empty', async () => {
    const reply = await send(server(), audio('sub/empty.wav'));

    expect(reply.status).toBe(200);
    expect(reply.headers['content-length']).toBe('0');
    expect(reply.bytes).toHaveLength(0);
  });

  test('issue 14 AC1: a Range header is ignored', async () => {
    const reply = await send(server(), audio('sub/wav/tone.wav'), {
      headers: { range: 'bytes=0-3' },
    });

    expect(reply.status).toBe(200);
    expect(reply.bytes.equals(BYTES)).toBe(true);
  });

  test('issue 14 AC16: HEAD gets the headers and no content, and the file is closed', async () => {
    vi.mocked(fsPromises.open).mockClear();

    const reply = await send(server(), audio('sub/wav/tone.wav'), { method: 'HEAD' });

    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe('audio/wav');
    expect(reply.headers['content-length']).toBe('1024');
    expect(reply.bytes).toHaveLength(0);
    expect(fsPromises.open).toHaveBeenCalledTimes(1);
    await expect.poll(stillOpen).toBe(0);
  });

  test('issue 14 AC1: the file is closed after it is sent', async () => {
    vi.mocked(fsPromises.open).mockClear();

    await send(server(), audio('sub/wav/tone.wav'));

    expect(fsPromises.open).toHaveBeenCalledTimes(1);
    await expect.poll(stillOpen).toBe(0);
  });

  test('issue 14 AC1: an abandoned download closes the file, and serving goes on', async () => {
    vi.mocked(fsPromises.open).mockClear();
    const { port } = (server() as http.Server).address() as AddressInfo;

    await new Promise<void>((resolve, reject) => {
      const request = http.get(
        { host: '127.0.0.1', port, path: audio('sub/big.wav'), agent: false },
        (res) => {
          res.once('data', () => {
            request.destroy();
            resolve();
          });
        },
      );
      request.on('error', reject);
    });

    await expect.poll(stillOpen).toBe(0);
    expect(fsPromises.open).toHaveBeenCalledTimes(1);
    expect((await send(server(), audio('sub/wav/tone.wav'))).status).toBe(200);
  });

  /**
   * Asks for a file, gives up while the server is between opening and sending it, and lets the
   * server go on only once it has seen the client go. `after` is what `stat` then does.
   */
  async function abortBeforeSending(track: string, after: () => void = () => {}) {
    vi.mocked(fsPromises.open).mockClear();
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    let reached = () => {};
    const atStat = new Promise<void>((resolve) => (reached = resolve));
    let go = () => {};
    const gate = new Promise<void>((resolve) => (go = resolve));
    vi.mocked(fsPromises.open).mockImplementationOnce(async (...args) => {
      const handle = await actual.open(...args);
      const stat = handle.stat.bind(handle);
      handle.stat = (async () => {
        reached();
        await gate;
        after();
        return stat();
      }) as typeof handle.stat;
      return handle;
    });
    const listening = server() as http.Server;
    const gone = new Promise<void>((resolve) =>
      listening.prependOnceListener('request', (_, res) => res.once('close', () => resolve())),
    );
    const { port } = listening.address() as AddressInfo;
    const request = http.get({ host: '127.0.0.1', port, path: audio(track), agent: false });
    request.on('error', () => {});
    await atStat;
    request.destroy();
    await gone;
    go();
    await expect.poll(stillOpen).toBe(0);
  }

  /** What the server logs from now on, in either server. */
  function logged() {
    const messages: string[] = [];
    for (const logger of [dev.config.logger, built.config.logger]) {
      vi.spyOn(logger, 'error').mockImplementation((message) => void messages.push(message));
    }
    return messages;
  }

  test('issue 14 AC1: a download given up before sending starts is not an error', async () => {
    const messages = logged();
    try {
      await abortBeforeSending('sub/wav/tone.wav');
      // A turn for the rejection to be handled.
      expect((await send(server(), audio('sub/wav/tone.wav'))).status).toBe(200);

      expect(messages).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  test('issue 14 AC16: a real failure after the client has gone is still logged', async () => {
    const messages = logged();
    try {
      await abortBeforeSending('sub/wav/tone.wav', () => {
        throw Object.assign(new Error('EIO: read failed'), { code: 'EIO' });
      });

      await expect.poll(() => messages.length).toBe(1);
      expect(messages[0]).toContain('Could not send an audio file: Error: EIO: read failed');
    } finally {
      vi.restoreAllMocks();
    }
  });

  test.each([
    '',
    'track=',
    'track=..%2Fsecret.mp3',
    'track=%2e%2e%2fsecret.mp3',
    'track=sub%2F..%2F..%2Fsecret.mp3',
    'track=..%5Csecret.mp3',
    'track=%252e%252e%252fsecret.mp3',
    'track=sub%2Flink%2Fsecret.mp3',
    'track=sub%2F.hidden.mp3',
    'track=sub%2F.cache%2Fb.mp3',
    'track=sub%2Fnotes.txt',
    'track=sub%2Ftsconfig.json',
    'track=sub%2Fpage.html',
    'track=sub%2Fnope.mp3',
    'track=sub%2Fmp3',
    'track=C%3A%2Fa.mp3',
    'track=%00',
    'folder=sub',
  ])('issue 14 AC16: ?%s is a 404 with no file content', async (query) => {
    const reply = await send(server(), `/api/audio?${query}`);

    expect(reply.status).toBe(404);
    expect(reply.bytes).toHaveLength(0);
    expect((await send(server(), `/api/audio?${query}`, { method: 'HEAD' })).status).toBe(404);
  });

  test('issue 14 AC16: a file that has gone since it was found is a 404', async () => {
    vi.mocked(findAudioFile).mockResolvedValueOnce(path.join(root, 'tracks', 'gone.mp3'));

    expect((await send(server(), audio('gone.mp3'))).status).toBe(404);
  });

  test('issue 14 AC16: any other failure is a 500 that names no path', async () => {
    vi.mocked(findAudioFile).mockRejectedValueOnce(
      Object.assign(new Error(`EACCES: ${root}`), { code: 'EACCES' }),
    );

    const reply = await send(server(), audio('a.mp3'));

    expect(reply.status).toBe(500);
    expect(reply.bytes).toHaveLength(0);
    expect((await send(server(), audio('a.mp3'))).status).toBe(200);
  });

  test('issue 14 AC16: only GET and HEAD are accepted', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const reply = await send(server(), audio('sub/wav/tone.wav'), { method });
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe('GET, HEAD');
      expect(reply.bytes).toHaveLength(0);
    }
    // Positive control: GET of the same file has content.
    expect((await send(server(), audio('sub/wav/tone.wav'))).bytes).toHaveLength(1024);
  });

  test('issue 14 AC16: a foreign Host header gets no audio', async () => {
    const reply = await send(server(), audio('sub/wav/tone.wav'), {
      headers: { host: 'evil.example' },
    });

    expect(reply.status).toBe(403);
    expect(reply.bytes.includes(BYTES)).toBe(false);
  });
});

test('issue 4 AC8: the dev server does not watch the track folder', async () => {
  const watched = () =>
    Object.keys(dev.watcher.getWatched()).map((dir) =>
      path.relative(root, dir).replaceAll('\\', '/'),
    );

  // Positive control: the watcher has scanned the project.
  await expect.poll(watched).toContain('src');
  expect(watched().filter((dir) => dir === 'tracks' || dir.startsWith('tracks/'))).toEqual([]);
});

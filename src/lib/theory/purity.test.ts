import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';

// The tsconfig.json beside this file keeps the DOM out; it cannot keep React or other code out.
const files = import.meta.glob<string>('./**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const sources = Object.entries(files).filter(([path]) => !/\.test\.tsx?$/.test(path));

/** Everything a source pulls in: imports, re-exports, dynamic imports and reference comments. */
function specifiers(source: string): string[] {
  const found = ts.preProcessFile(source, true, true);
  return [
    ...found.importedFiles,
    ...found.referencedFiles,
    ...found.typeReferenceDirectives,
    ...found.libReferenceDirectives,
  ].map((reference) => reference.fileName);
}

/** Whether `specifier`, written in the source at `path`, names something inside this folder. */
function staysInside(path: string, specifier: string): boolean {
  if (!/^\.\.?(\/|$)/.test(specifier)) return false;
  // Resolved below a made-up root, so that climbing out of the folder shows in the result.
  const folder = new URL('file:///root/theory/');
  return new URL(specifier, new URL(path, folder)).pathname.startsWith(folder.pathname);
}

/** JSX imports React without saying so, and only a .tsx file can hold it. */
function canHoldJsx(path: string): boolean {
  return path.endsWith('.tsx');
}

describe('theory sources', () => {
  test('issue 5 AC15, issue 6 AC12, issue 7 AC14, issue 8 AC10: every theory source imports only its neighbours', () => {
    expect(sources.map(([path]) => path)).toEqual(
      expect.arrayContaining([
        './note.ts',
        './interval.ts',
        './transpose.ts',
        './scale.ts',
        './fretboard.ts',
        './key.ts',
      ]),
    );
    const imports = sources.flatMap(([path, source]) =>
      specifiers(source).map((specifier) => ({ path, specifier })),
    );
    // Proves that imports are being found at all.
    expect(imports).toContainEqual({ path: './transpose.ts', specifier: './note.ts' });
    expect(imports.filter(({ path, specifier }) => !staysInside(path, specifier))).toEqual([]);
  });

  test('issue 5 AC15: no theory source is a .tsx file', () => {
    expect(['./a.tsx', './sub/b.tsx', './note.ts'].map(canHoldJsx)).toEqual([true, true, false]);
    expect(sources.map(([path]) => path).filter(canHoldJsx)).toEqual([]);
  });

  test.each([
    ['./note.ts', './interval.ts', true],
    ['./sub/a.ts', './b.ts', true],
    ['./sub/a.ts', '../note.ts', true],
    ['./sub/deep/a.tsx', '../../note.ts', true],
    ['./note.ts', './sub/../interval.ts', true],
    ['./note.ts', './../../App', false],
    ['./note.ts', '../sidecar.ts', false],
    ['./sub/a.ts', '../../sidecar.ts', false],
    ['./sub/a.ts', './../../theory-other/a.ts', false],
    ['./note.ts', '..', false],
    ['./note.ts', 'react', false],
    ['./note.ts', '/src/App.tsx', false],
  ])('issue 5 AC15: in %s, the import %s is allowed: %s', (path, specifier, allowed) => {
    expect(staysInside(path, specifier)).toBe(allowed);
  });

  test('issue 5 AC15: the DOM-free compile takes .ts and .tsx sources at any depth', () => {
    const { config } = ts.readConfigFile('src/lib/theory/tsconfig.json', ts.sys.readFile);
    const folder = mkdtempSync(join(tmpdir(), 'theory-'));
    try {
      mkdirSync(join(folder, 'sub'));
      for (const name of ['a.ts', 'b.tsx', 'sub/c.ts', 'sub/d.tsx']) {
        writeFileSync(join(folder, name), '');
        writeFileSync(join(folder, name.replace('.ts', '.test.ts')), '');
      }
      const { include, exclude } = config;
      const { fileNames } = ts.parseJsonConfigFileContent({ include, exclude }, ts.sys, folder);
      const compiled = fileNames.map((name) => relative(folder, name).replaceAll('\\', '/'));
      expect(compiled.sort()).toEqual(['a.ts', 'b.tsx', 'sub/c.ts', 'sub/d.tsx']);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

import ts from 'typescript';
import { describe, expect, test } from 'vitest';

// The tsconfig.json beside this file keeps the DOM out; it cannot keep React or other code out.
const files = import.meta.glob<string>('./*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const sources = Object.entries(files).filter(([path]) => !path.endsWith('.test.ts'));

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

describe('theory sources', () => {
  test('issue 5 AC15: every theory source imports only its neighbours', () => {
    expect(sources.map(([path]) => path)).toEqual(
      expect.arrayContaining(['./note.ts', './interval.ts', './transpose.ts']),
    );
    const imports = sources.flatMap(([path, source]) =>
      specifiers(source).map((specifier) => ({ path, specifier })),
    );
    // Proves that imports are being found at all.
    expect(imports).toContainEqual({ path: './transpose.ts', specifier: './note.ts' });
    expect(imports.filter(({ specifier }) => !specifier.startsWith('./'))).toEqual([]);
  });
});

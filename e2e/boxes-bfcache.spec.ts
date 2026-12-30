import { expect, test as base } from '@playwright/test';
import { libraryUrl } from '../src/lib/trackPath';
import { audioReady, sidecar, trackFolder } from './trackFixtures';

// Every test fails on console errors and uncaught page errors.
const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      context.on('weberror', (webError) => errors.push(webError.error().message));
      await use();
      // The dev server's reload socket closes as the page is cached; the built app has none.
      expect(errors.filter((error) => !/^WebSocket .*Back-Forward Cache/.test(error))).toEqual([]);
    },
    { auto: true },
  ],
});

// Playwright turns the back/forward cache off, which real Chrome has on. It is a launch setting,
// so these cases have a file of their own.
test.use({ launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test('issue 13 AC11 AC12: Back from another site shows one position as left, and a reload the full neck', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('song.mp3');
  folder.write('song.json', sidecar('A', 'minor', 96));
  await page.goto(libraryUrl(folder.name));
  await page.getByRole('link', { name: /song\.mp3/ }).click();
  await audioReady(page);
  const neck = page.getByRole('img', { name: /^Guitar fretboard/ });
  const status = page.getByRole('status');
  const higher = page.getByRole('button', { name: 'Higher position' });
  const faded = neck.locator('.fretboard-note.faded');
  await page.getByRole('radiogroup', { name: 'View' }).getByText('One position').click();
  await higher.click();
  await expect(status).toHaveText('Position 2 (D shape), frets 7-10');
  const outside = await faded.count();
  expect(outside).toBeGreaterThan(0);
  await page.evaluate(() => Object.assign(window, { marker: 'kept' }));

  await page.goto('data:text/html,<p>another site</p>');
  await page.goBack({ waitUntil: 'commit' });

  await expect(neck).toBeVisible();
  // The mark survives only if Chrome restored the page rather than loading it again.
  expect(await page.evaluate(() => (window as { marker?: string }).marker)).toBe('kept');
  await expect(page.getByRole('radio', { name: 'One position' })).toBeChecked();
  await expect(status).toHaveText('Position 2 (D shape), frets 7-10');
  await expect(neck).toHaveAccessibleName(/Position 2 \(D shape\), frets 7-10$/);
  await expect(faded).toHaveCount(outside);
  // The restored page still works.
  await higher.click();
  await expect(status).toHaveText('Position 3 (C shape), frets 9-13');

  await page.reload();
  await audioReady(page);
  await expect(page.getByRole('radio', { name: 'Full neck' })).toBeChecked();
  await expect(status).toHaveText('');
  await expect(higher).toHaveCount(0);
  await expect(faded).toHaveCount(0);
});

import { expect, test as base } from '@playwright/test';
import { libraryUrl } from '../src/lib/trackPath';
import { sidecar, trackFolder } from './trackFixtures';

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

test('issue 12 AC5: Back from another site shows the neck and the toggle agreeing, as left', async ({
  page,
}, testInfo) => {
  const folder = trackFolder(testInfo);
  folder.write('song.mp3');
  folder.write('song.json', sidecar('C', 'major', 96));
  await page.goto(libraryUrl(folder.name));
  await page.getByRole('link', { name: /song\.mp3/ }).click();
  const neck = page.getByRole('img', { name: /^Guitar fretboard/ });
  await page.getByRole('radiogroup').getByText('Degrees', { exact: true }).click();
  await expect(neck).toHaveAccessibleName(/C Major degrees:/);
  await page.evaluate(() => Object.assign(window, { marker: 'kept' }));

  await page.goto('data:text/html,<p>another site</p>');
  await page.goBack({ waitUntil: 'commit' });

  await expect(neck).toBeVisible();
  // The mark survives only if Chrome restored the page rather than loading it again.
  expect(await page.evaluate(() => (window as { marker?: string }).marker)).toBe('kept');
  await expect(page.getByRole('radio', { name: 'Degrees' })).toBeChecked();
  await expect(neck).toHaveAccessibleName(/C Major degrees:/);

  // A reload after that still starts again at note names (AC5).
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Note names' })).toBeChecked();
  await expect(neck).toHaveAccessibleName(/showing C Major: C, D/);
});

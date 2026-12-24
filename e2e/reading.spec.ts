import { expect, test } from '@playwright/test';

const EXPECTED = [
  'https://doi.org/10.1109/sfcs.1982.38',
  'https://eprint.iacr.org/2004/175',
  'https://doi.org/10.1145/2382196.2382279',
  'https://doi.org/10.1007/978-3-540-70583-3_40',
  'https://eprint.iacr.org/2015/267',
  'https://doi.org/10.1109/csf.2019.00013',
  'https://doi.org/10.1007/978-3-662-46803-6_8',
  'https://doi.org/10.1145/2488608.2488678',
] as const;

test('Further reading is visible outside main with eight pinned sources and matching DOI text', async ({ page }) => {
  await page.goto('.');
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(page.locator('main #further-reading')).toHaveCount(0);
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(section.locator('li')).toHaveCount(8);
  expect(await section.locator('li > a').evaluateAll(
    (links) => links.map((link) => (link as HTMLAnchorElement).href),
  )).toEqual(EXPECTED);
  for (const link of await section.locator('a[href^="https://doi.org/"]').all()) {
    const href = await link.getAttribute('href');
    await expect(link).toHaveText(`doi:${href!.replace('https://doi.org/', '')}`);
  }
});

test('the old reading address still lands on Further reading, below the sticky top bar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#lecture-reading');
  await expect(page).toHaveURL(/#further-reading$/);
  await expect(page.locator('#further-reading')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => {
    const bar = document.querySelector('.cl-topbar')!.getBoundingClientRect().bottom;
    const top = document.querySelector('#further-reading')!.getBoundingClientRect().top;
    return top >= bar && top < window.innerHeight / 2;
  })).toBe(true);
});

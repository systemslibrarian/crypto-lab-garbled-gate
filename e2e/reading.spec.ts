import { expect, test } from '@playwright/test';

const EXPECTED = [
  'https://eprint.iacr.org/2004/175',
  'https://doi.org/10.1145/2382196.2382279',
  'https://doi.org/10.1007/978-3-540-70583-3_40',
  'https://eprint.iacr.org/2015/267',
  'https://doi.org/10.1007/978-3-662-46803-6_8',
] as const;

test('Further reading is visible outside main with five pinned primary sources and matching DOI text', async ({ page }) => {
  await page.goto('.');
  const section = page.locator('#lecture-reading');
  await expect(section).toBeVisible();
  await expect(page.locator('main #lecture-reading')).toHaveCount(0);
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(section.locator('li')).toHaveCount(5);
  expect(await section.locator('li > a').evaluateAll(
    (links) => links.map((link) => (link as HTMLAnchorElement).href),
  )).toEqual(EXPECTED);
  for (const link of await section.locator('a[href^="https://doi.org/"]').all()) {
    const href = await link.getAttribute('href');
    await expect(link).toHaveText(`doi:${href!.replace('https://doi.org/', '')}`);
  }
});

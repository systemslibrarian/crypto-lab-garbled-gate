import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SOLUTION = readFileSync(
  new URL('../python/solutions/label_equality.py', import.meta.url),
  'utf8',
);
const NEGATIVE = `def recover(oracle) -> bytes:
    oracle.info()
    return bytes([0])
`;
const WORDS = JSON.parse(readFileSync(new URL('../python/fixtures/messages.json', import.meta.url), 'utf8')) as {
  errors: Record<string, string>;
};
// The worked attack with its one idea removed: both evaluations, then always a = 0.
const GUESS_CONTROL = SOLUTION.replace('a = 0 if label_b0 == label_b1 else 1', 'a = 0');

async function runError(page: Page, source: string): Promise<void> {
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill('10');
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 240_000 });
}

async function runBatch(page: Page, source: string, trials: number): Promise<number> {
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', {
    timeout: 240_000,
  });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe('Python Garbled Gate label-reuse Challenge', () => {
  test.setTimeout(360_000);

  test('uses the shared panel, exact entry callout, legacy redirects and lazy runtime', async ({ page }) => {
    const pyodideRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) pyodideRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('.challenge-kind')).toHaveText('Recover');
    await expect(page.locator('.challenge-level')).toHaveText('Advanced');
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    await expect(page.locator('#student-code')).toHaveValue(/^def recover\(oracle\) -> bytes:/);
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);
    await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'garbled-gate-python-kit.zip');
    expect(pyodideRequests).toEqual([]);

    for (const anchor of ['student-adversary', 'attack-challenge', 'challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#student-code')).toBeVisible();
    }
    expect(pyodideRequests).toEqual([]);
  });

  test('recovers every fresh bit, rejects a no-query fixed control and preserves the result lifecycle', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./#challenge');
    expect(await runBatch(page, SOLUTION, 10)).toBe(10);
    const firstId = await page.locator('#student-state').getAttribute('data-run-id');

    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(page.locator('#student-state')).toHaveAttribute('data-run-id', firstId!);

    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
    const secondId = await page.locator('#student-state').getAttribute('data-run-id');
    expect(secondId).not.toBe(firstId);
    await expect(page.locator('#student-stat-explanation')).toContainText('1/2');

    await page.locator('#student-run').click();
    await page.locator('#student-run').dispatchEvent('click');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', {
      timeout: 240_000,
    });
    expect(await page.locator('#student-state').getAttribute('data-run-id')).not.toBe(secondId);

    await page.locator('#student-code').fill('def recover(oracle) -> bytes:\n    return bytes([0, 1])\n');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'retired');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', {
      timeout: 240_000,
    });
    await expect(page.locator('#student-state')).toContainText('exactly 1 byte');
  });

  test('a guess that ignores the labels wins only about half of the games', async ({ page }) => {
    expect(GUESS_CONTROL).not.toBe(SOLUTION);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./#challenge');
    // Binomial(20, 1/2): 0 or 20 wins happen with probability 2^-19 together.
    const wins = await runBatch(page, GUESS_CONTROL, 20);
    expect(wins).toBeGreaterThan(0);
    expect(wins).toBeLessThan(20);
  });

  test('misuse ends the batch with the words the student sees', async ({ page }) => {
    await page.goto('./#challenge');
    const cases: [string, string][] = [
      ['def recover(oracle) -> bytes:\n    oracle.evaluate(2)\n    return bytes([0])\n', WORDS.errors.evaluate_input!],
      ['def recover(oracle) -> bytes:\n    oracle.evaluate(True)\n    return bytes([0])\n', WORDS.errors.evaluate_input!],
      ['def recover(oracle) -> bytes:\n    oracle.evaluate(0)\n    oracle.evaluate(0)\n    return bytes([0])\n', WORDS.errors.duplicate!.replace('{bit}', '0')],
      ['def recover(oracle) -> bytes:\n    a = oracle.evaluate(0)\n    b = oracle.evaluate(1)\n    return int(a != b)\n', WORDS.errors.answer_type!],
      ['def recover(oracle) -> bytes:\n    oracle.info()\n    oracle.info()\n    return bytes([0])\n', WORDS.errors.shared_info_limit!],
      ['def recover(oracle) -> bytes:\n    oracle.evaluate(0)\n    oracle.evaluate(1)\n    return bytes([oracle._alice_bit])\n', "The oracle has no method '_alice_bit'"],
    ];
    for (const [source, words] of cases) {
      await runError(page, source);
      await expect(page.locator('#student-state')).toContainText(words);
      await expect(page.locator('#student-wins')).toHaveText('0');
    }
  });

  test('Challenge and Further reading have zero axe violations in the production build', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./#challenge');
    await expect(page.locator('#student-code')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

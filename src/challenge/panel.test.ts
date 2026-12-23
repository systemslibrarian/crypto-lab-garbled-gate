import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PYTHON_LABEL_EQUALITY, PYTHON_STARTER, reuseExercise } from '../student-challenge';
import { CHALLENGE_QUERY_LIMIT } from './reuse-recovery';

const read = (path: string): string => readFileSync(resolve(path), 'utf8');

describe('Challenge panel text', () => {
  it('shows the kit starter and worked solution', () => {
    expect(PYTHON_STARTER).toBe(read('python/starters/recover.py'));
    expect(PYTHON_LABEL_EQUALITY).toBe(read('python/solutions/label_equality.py'));
    expect(reuseExercise.python?.starter).toBe(PYTHON_STARTER);
    expect(reuseExercise.worked?.pythonSource).toBe(PYTHON_LABEL_EQUALITY);
    // The browser spec builds its guess control by removing this one line's idea.
    expect(PYTHON_LABEL_EQUALITY).toContain('a = 0 if label_b0 == label_b1 else 1');
    expect(PYTHON_STARTER).toContain('# TODO');
    expect(PYTHON_STARTER).not.toContain('==');
  });

  it('states the game numbers that the code uses', () => {
    expect(reuseExercise.card?.budget.startsWith(`${CHALLENGE_QUERY_LIMIT} calls to oracle.evaluate`)).toBe(true);
    expect(reuseExercise.metric.explanation).toContain('probability 1/2');
    expect(reuseExercise.card?.predict.trim().endsWith('?')).toBe(true);
  });

  it('cites two Further reading entries by DOI', () => {
    expect(reuseExercise.card?.links).toEqual([
      { href: 'https://doi.org/10.1145/2488608.2488678', label: 'Goldwasser et al. (2013), via its DOI' },
      { href: 'https://doi.org/10.1145/2382196.2382279', label: 'Bellare, Hoang and Rogaway (2012), via its DOI' },
    ]);
    expect(reuseExercise.card?.notes?.[0]).toContain('“offers no security if used on multiple inputs”');
  });
});

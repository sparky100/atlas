import { describe, expect, it } from 'vitest';
import { needsYouLinks } from './needsYouLinks';

const base = '/o/acme/m/main-model';

describe('needsYouLinks', () => {
  it('lists nothing when nothing is waiting', () => {
    expect(needsYouLinks({ projects: 0, decisions: 0, reviews: 0, total: 0 }, base)).toEqual([]);
  });

  it('says each waiting kind in singular and plural words and links to where it is dealt with', () => {
    const links = needsYouLinks({ projects: 1, decisions: 2, reviews: 1, total: 4 }, base);
    expect(links.map((l) => l.label)).toEqual([
      '1 project is waiting for you to accept it',
      '2 decisions are open and need a choice',
      '1 review is waiting',
    ]);
    expect(links.map((l) => l.to)).toEqual([`${base}/projects?who=needs_me`, `${base}/decisions`, `${base}/review`]);
  });

  it('leaves out kinds with nothing waiting', () => {
    const links = needsYouLinks({ projects: 0, decisions: 3, reviews: 0, total: 3 }, base);
    expect(links).toHaveLength(1);
    expect(links[0]?.label).toBe('3 decisions are open and need a choice');
  });
});

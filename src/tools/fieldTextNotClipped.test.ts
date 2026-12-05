import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Simon, 2026-12-05: Architect / Project manager selects showed clipped text. A box with a fixed
 *  `height: var(--row-height)` (28px in compact density) plus vertical padding leaves too little room for the text. */
function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

describe('fixed-height fields do not clip their text', () => {
  it('a class with a fixed row height and vertical padding also zeroes padding-block', () => {
    const offenders: string[] = [];
    for (const file of cssFiles('src/ui')) {
      const css = readFileSync(file, 'utf8');
      const padded = new Set<string>();
      const fixed = new Map<string, string>();
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selectors = (m[1] ?? '').split(',').map((s) => s.trim());
        const body = m[2] ?? '';
        for (const s of selectors) {
          if (/(?<![-\w])padding:\s*var\(--space-[1-9]\)/.test(body)) padded.add(s);
          if (/(?<![-\w])height:\s*var\(--row-height\)/.test(body)) fixed.set(s, body);
        }
      }
      for (const [s, body] of fixed) {
        const zeroed = /padding-block:\s*0/.test(body) || /(?<![-\w])padding:\s*0[\s;]/.test(body);
        if (padded.has(s) && !zeroed && /(^|[\s.])(input|select)$/.test(s)) offenders.push(`${file} ${s}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

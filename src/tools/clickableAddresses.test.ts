import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Simon, 2026-12-04: URLs must be easily clickable everywhere. Screens use ExternalLink and UrlField, never their own. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith('.tsx') && !name.endsWith('.test.tsx') ? [path] : [];
  });
}
const allowed = ['ExternalLink.tsx', 'UrlField.tsx'];

describe('web addresses are always clickable', () => {
  it('no screen writes its own new-tab link or bare address box', () => {
    const offenders = sourceFiles('src/ui')
      .filter((file) => !allowed.some((name) => file.endsWith(name)))
      .filter((file) => /target="_blank"|type="url"/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

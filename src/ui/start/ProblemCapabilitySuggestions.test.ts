import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MAX_SUGGESTIONS, ProblemCapabilitySuggestions } from './ProblemCapabilitySuggestions';
import type { ProblemCapabilities } from './useProblemCapabilities';

const match = (id: string, name: string, words: string[]) => ({ elementId: id, name, words, score: words.length });
const found = (matches: ReturnType<typeof match>[]): ProblemCapabilities => ({ matches, searched: true, unavailable: false });
const render = (matches: ReturnType<typeof match>[], selected: string[] = []) =>
  renderToStaticMarkup(createElement(ProblemCapabilitySuggestions, { found: found(matches), selectedIds: new Set(selected), onAdd: () => undefined }));

const four = [
  match('e1', 'Records Management', ['recorded']),
  match('e2', 'Financial Accounting & Reporting', ['reporting']),
  match('e3', 'Interruptions Incentive Reporting', ['reporting']),
  match('e4', 'Legal & Regulatory Compliance', ['legacy']),
];

describe('ProblemCapabilitySuggestions', () => {
  it('asks which capabilities the problem concerns and names each one as the chip', () => {
    const html = render(four);
    expect(html).toContain('Which capabilities does this concern?');
    expect(html).toContain('Records Management');
    expect(html).toContain('aria-label="Add Records Management"');
    expect(html).not.toContain('This may be about');
  });

  it(`shows at most ${String(MAX_SUGGESTIONS)} suggestions, strongest first`, () => {
    const html = render(four);
    expect(html).toContain('Financial Accounting &amp; Reporting');
    expect(html).not.toContain('Legal &amp; Regulatory Compliance');
  });

  it('keeps the matched words as the evidence on hover, not repeated as text', () => {
    const html = render(four);
    expect(html).toContain('title="Matched “recorded”"');
    expect(html).not.toContain('matches “recorded”');
  });

  it('drops one that is already attached', () => {
    const html = render(four, ['e1']);
    expect(html).not.toContain('Records Management');
    expect(html).toContain('Financial Accounting &amp; Reporting');
  });
});

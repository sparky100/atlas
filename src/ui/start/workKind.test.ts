import { describe, expect, it } from 'vitest';
import { parseProblemHandoff, problemHandoffHref, suggestWorkKind } from './workKind';

describe('suggestWorkKind', () => {
  it('suggests a decision for one question about one capability', () => {
    expect(suggestWorkKind('Customers wait two days for a connection quote. The business wants quotes the same day.', 1).kind).toBe('decision');
    expect(suggestWorkKind('Customers wait two days for a connection quote.', 0).kind).toBe('decision');
  });
  it('suggests a project when several capabilities or several pieces of work are named', () => {
    expect(suggestWorkKind('Quotes are slow', 2).kind).toBe('project');
    expect(suggestWorkKind('We need to migrate billing and metering in phases', 1).kind).toBe('project');
  });
  it('always gives a reason', () => {
    expect(suggestWorkKind('x', 0).reason.length).toBeGreaterThan(10);
  });
});

describe('problem handoff', () => {
  it('carries the problem and the capabilities to the other form, and reads them back', () => {
    const href = problemHandoffHref('/o/a/m/b', 'decision', 'Quotes take two days & cost us', [{ elementId: 'c1', name: 'Connection Quotations', elementType: 'capability' }]);
    const [path, query] = href.split('?');
    expect(path).toBe('/o/a/m/b/decisions');
    expect(parseProblemHandoff(new URLSearchParams(query))).toEqual({ title: '', statement: 'Quotes take two days & cost us', sourceFindingKey: '', linkedElements: [{ id: 'c1', name: 'Connection Quotations', type: 'capability' }] });
  });
  it('works with no capability yet, and is null with no problem', () => {
    const href = problemHandoffHref('/x', 'project', 'A problem', []);
    expect(parseProblemHandoff(new URLSearchParams(href.split('?')[1]))?.linkedElements).toEqual([]);
    expect(parseProblemHandoff(new URLSearchParams())).toBeNull();
  });
});

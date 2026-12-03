import { describe, expect, it } from 'vitest';
import { parseReportSpec } from '../../contracts/reportSpec';
import { addableStandardDashboards, BUILT_IN_DASHBOARD_KEYS, builtInDashboard, isBuiltInDashboardKey } from './builtInDashboards';

const ORG = '11111111-1111-4111-8111-111111111111';
const MODEL = '22222222-2222-4222-8222-222222222222';

describe('built-in dashboards', () => {
  it('builds the portfolio overview with one valid report per tile and stable ids', () => {
    const a = builtInDashboard('portfolio-overview', ORG, MODEL);
    const b = builtInDashboard('portfolio-overview', ORG, MODEL);
    expect(a).toEqual(b);
    expect(a?.dashboard.name).toBe('Application portfolio overview');
    expect(a?.tiles).toHaveLength(7);
    for (const r of a?.reports ?? []) expect(parseReportSpec(r.spec).ok, r.name).toBe(true);
    expect(new Set(a?.tiles.map((t) => t.report_id)).size).toBe(7);
  });

  it('shows no cost anywhere (A2)', () => {
    const a = builtInDashboard('portfolio-overview', ORG, MODEL);
    for (const r of a?.reports ?? []) {
      const parsed = parseReportSpec(r.spec);
      if (!parsed.ok) throw new Error(r.name);
      const named = [...parsed.spec.columns, ...parsed.spec.filters.map((f) => f.field), ...parsed.spec.sort.map((s) => s.field.replace('Rank', '')), parsed.spec.groupBy, parsed.spec.splitBy];
      expect(named, r.name).not.toContain('cost');
    }
  });

  it('only recognises its own keys, and leaves the others to be added as copies', () => {
    expect(isBuiltInDashboardKey('portfolio-overview')).toBe(true);
    expect(isBuiltInDashboardKey('rationalisation')).toBe(false);
    expect(isBuiltInDashboardKey(undefined)).toBe(false);
    expect(BUILT_IN_DASHBOARD_KEYS).toEqual(['portfolio-overview']);
    expect(addableStandardDashboards().map((d) => d.key)).toEqual(['rationalisation', 'ai-in-use']);
  });
});

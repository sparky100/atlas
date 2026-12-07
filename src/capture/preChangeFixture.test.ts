/**
 * The pre-change supplier fixture (`docs/demo/pre-change-supplier.import.json`)
 * is the baseline for the change-response P0 test: a supplier that has smart
 * metering and the four legacy settlement agents, and nothing named after the
 * reform. This test keeps it honest and keeps the reform's own words out of it,
 * so an analysis run against it cannot match on a label.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDENTITY_TRIGRAM_THRESHOLD, trigramSimilarity } from '../engine/trigram';
import { normaliseName } from './normalise';
import { parseImportJsonText } from './parseImportJson';

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = 'docs/demo/pre-change-supplier.import.json';
const MAP = 'content/capability-maps/retail_energy/1.json';

interface RawSystem { name: string; description?: string; capability?: string; platform?: string }
interface RawEntry { from?: string; to?: string; via?: string }
interface RawImport { systems: RawSystem[]; relationships: RawEntry[]; changes: RawEntry[] }

describe('pre-change supplier fixture', () => {
  const text = readFileSync(path.join(ROOT, FILE), 'utf8');
  const raw = JSON.parse(text) as RawImport;
  const capabilityNames = new Set((JSON.parse(readFileSync(path.join(ROOT, MAP), 'utf8')) as { items: { name: string }[] }).items.map((i) => i.name.toLowerCase()));

  it('parses with no row errors', () => {
    const parsed = parseImportJsonText(text, FILE);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(raw.systems.length);
    expect(parsed.relationshipRows).toHaveLength(raw.relationships.length);
    expect(parsed.changeRows).toHaveLength(0);
  });

  it('names only capabilities that already exist in the retail_energy map', () => {
    const missing = raw.systems.flatMap((s) => (s.capability ?? '').split('|').filter(Boolean).filter((c) => !capabilityNames.has(c.toLowerCase())).map((c) => `${s.name}: ${c}`));
    expect(missing).toEqual([]);
  });

  it('names no new capability: the fixture is the two legacy abilities only', () => {
    const named = new Set(raw.systems.flatMap((s) => (s.capability ?? '').split('|').filter(Boolean)));
    expect([...named].sort()).toEqual(['Smart Meter Communications (DCC)', 'Wholesale Settlement (BSC)']);
  });

  it('has no reference to the reform anywhere in the file', () => {
    expect(text.toLowerCase()).not.toContain('mhhs');
    expect(text.toLowerCase()).not.toContain('half-hourly settlement');
  });

  it('has resolvable endpoints and unique, distinguishable names', () => {
    const known = new Set(raw.systems.map((s) => (s.platform ? `${s.platform} · ${s.name}` : s.name).toLowerCase()));
    const bad = raw.relationships.flatMap((r) => [r.from, r.to, r.via].filter((x): x is string => !!x && !known.has(x.toLowerCase())));
    expect(bad).toEqual([]);

    const similar: string[] = [];
    raw.systems.forEach((a, i) => {
      raw.systems.slice(i + 1).forEach((b) => {
        if ((a.platform ?? '') !== (b.platform ?? '')) return;
        if (trigramSimilarity(normaliseName(a.name), normaliseName(b.name)) >= IDENTITY_TRIGRAM_THRESHOLD) similar.push(`${a.name} ~ ${b.name}`);
      });
    });
    expect(similar).toEqual([]);
  });

  it('gives every system a description of at least a short sentence', () => {
    expect(raw.systems.filter((s) => (s.description ?? '').trim().length < 40).map((s) => s.name)).toEqual([]);
  });
});

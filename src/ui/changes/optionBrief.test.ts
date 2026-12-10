import { describe, expect, it } from 'vitest';
import { buildOptionBrief } from './optionBrief';

const base = { optionTitle: 'Buy a billing product', optionSummary: 'Adopt a hosted billing product.', toWeigh: 'Faster, but a new supplier.', outcome: 'New customers are billed within a day.', elementNames: ['Customer billing', 'Legacy Billing'] };

describe('buildOptionBrief', () => {
  it('uses the option title as the change title and carries summary, to-weigh, outcome and names', () => {
    const r = buildOptionBrief(base);
    expect(r.title).toBe('Buy a billing product');
    expect(r.brief).toContain('Option: Buy a billing product');
    expect(r.brief).toContain('Adopt a hosted billing product.');
    expect(r.brief).toContain('To weigh: Faster, but a new supplier.');
    expect(r.brief).toContain('Outcome we want: New customers are billed within a day.');
    expect(r.brief).toContain('This decision concerns: Customer billing, Legacy Billing.');
    expect(r.truncated).toBe(false);
  });
  it('leaves out empty parts and repeated names', () => {
    const r = buildOptionBrief({ ...base, optionSummary: '', toWeigh: '  ', outcome: '', elementNames: ['A', 'A', ' '] });
    expect(r.brief).toBe('Option: Buy a billing product\n\nThis decision concerns: A.');
  });
  it('cuts the title to 100 characters and the brief to the limit, and says so', () => {
    const long = 'x'.repeat(5000);
    const r = buildOptionBrief({ ...base, optionTitle: 'T'.repeat(150), optionSummary: long }, 4000);
    expect(r.title).toHaveLength(100);
    expect(r.brief).toHaveLength(4000);
    expect(r.truncated).toBe(true);
  });
  it('never reads cost: only the fields it is given appear', () => {
    const r = buildOptionBrief(base);
    expect(r.brief.toLowerCase()).not.toContain('cost');
  });
});

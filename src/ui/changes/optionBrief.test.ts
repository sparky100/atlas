import { describe, expect, it } from 'vitest';
import { buildOptionBrief, optionHasDraftableEdits, optionNameLabel, type OptionBriefInput } from './optionBrief';

const base: OptionBriefInput = { approach: 'buy', optionTitle: 'Buy a billing product', optionSummary: 'Adopt a hosted billing product.', toWeigh: 'Faster, but a new supplier.', outcome: 'New customers are billed within a day.', capabilityNames: ['Customer billing'], systemNames: ['Legacy Billing'], newName: 'BillCo' };

describe('buildOptionBrief', () => {
  it('Buy: asks to add the named product, say what it supports and what it replaces, then gives the option as background', () => {
    const r = buildOptionBrief(base);
    expect(r.title).toBe('Buy a billing product');
    expect(r.brief.startsWith('Add a new system called BillCo.\nBillCo supports Customer billing.\nBillCo replaces Legacy Billing.')).toBe(true);
    expect(r.brief).toContain('Background (for context, not edits):\nOption: Buy a billing product');
    expect(r.brief).toContain('To weigh: Faster, but a new supplier.');
    expect(r.brief).toContain('Outcome we want: New customers are billed within a day.');
    expect(r.hint).toBeNull();
  });
  it('Buy: does not say replaces when the decision names no single system', () => {
    expect(buildOptionBrief({ ...base, systemNames: [] }).brief).not.toContain('replaces');
    expect(buildOptionBrief({ ...base, systemNames: ['A', 'B'] }).brief).not.toContain('replaces');
  });
  it('Build: adds the named new system', () => {
    const r = buildOptionBrief({ ...base, approach: 'build', newName: 'Bill Builder' });
    expect(r.brief).toContain('Add a new system called Bill Builder.');
    expect(r.brief).toContain('Bill Builder supports Customer billing.');
  });
  it('Use: only says the product supports the capability, and adds nothing new', () => {
    const r = buildOptionBrief({ ...base, approach: 'use', newName: 'Billing Platform' });
    expect(r.brief).toContain('Billing Platform supports Customer billing.');
    expect(r.brief).not.toContain('Add a new system');
  });
  it('Configure: each concerned system supports each concerned capability', () => {
    const r = buildOptionBrief({ ...base, approach: 'configure', newName: '', systemNames: ['Billing Platform', 'CRM'] });
    expect(r.brief.startsWith('Billing Platform supports Customer billing.\nCRM supports Customer billing.')).toBe(true);
  });
  it('Configure with no system or capability gives a hint and no instructions', () => {
    const r = buildOptionBrief({ ...base, approach: 'configure', systemNames: [], capabilityNames: [] });
    expect(r.hint).toContain('Say which system should support which capability');
    expect(r.brief.startsWith('Option: ')).toBe(true);
  });
  it('Buy without a name yet writes no instructions (the form waits for the name)', () => {
    expect(buildOptionBrief({ ...base, newName: ' ' }).brief.startsWith('Option: ')).toBe(true);
  });
  it('cuts the title to 100 characters and the brief to the limit, and says so', () => {
    const long = 'x'.repeat(5000);
    const r = buildOptionBrief({ ...base, optionTitle: 'T'.repeat(150), optionSummary: long }, 4000);
    expect(r.title).toHaveLength(100);
    expect(r.brief).toHaveLength(4000);
    expect(r.truncated).toBe(true);
  });
  it('never reads cost: only the fields it is given appear', () => {
    expect(buildOptionBrief(base).brief.toLowerCase()).not.toContain('cost');
  });
});

describe('option approach helpers', () => {
  it('Keep and No change have no edits to draft; every other option, including one with no kind yet, may', () => {
    expect(['use', 'configure', 'buy', 'build', null].every((a) => optionHasDraftableEdits(a as never))).toBe(true);
    expect(['keep', 'no_change'].some((a) => optionHasDraftableEdits(a as never))).toBe(false);
  });
  it('an option with no kind yet starts from its own text and asks the person to say what changes', () => {
    const r = buildOptionBrief({ ...base, approach: null, newName: '' });
    expect(r.brief.startsWith('Option: ')).toBe(true);
    expect(r.hint).toContain('Say which system should support which capability');
  });
  it('Buy and Use ask which product; Build asks for a name; Configure asks nothing', () => {
    expect(optionNameLabel('buy')).toBe('Which product?');
    expect(optionNameLabel('use')).toBe('Which product?');
    expect(optionNameLabel('build')).toBe('What will the new system be called?');
    expect(optionNameLabel('configure')).toBeNull();
  });
});

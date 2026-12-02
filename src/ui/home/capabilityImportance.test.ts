import { describe, expect, it } from 'vitest';
import { capabilityMetaLine, importanceLabel } from './capabilityImportance';

describe('importanceLabel', () => {
  it('names a real level and prompts when unset', () => {
    expect(importanceLabel('high')).toBe('High');
    expect(importanceLabel(null)).toBe('Importance not set');
  });
});

describe('capabilityMetaLine', () => {
  it('shows the missing owner on the same line as an unset importance', () => {
    expect(capabilityMetaLine({ importance: null, emphasised: true, isOwned: false })).toBe('Importance not set · No owner recorded');
  });

  it('shows the real level before the missing owner', () => {
    expect(capabilityMetaLine({ importance: 'medium', emphasised: true, isOwned: false })).toBe('Medium · No owner recorded');
  });

  it('drops the owner part once the capability has an owner', () => {
    expect(capabilityMetaLine({ importance: null, emphasised: true, isOwned: true })).toBe('Importance not set');
  });

  it('never nudges about the owner on a healthy tile', () => {
    expect(capabilityMetaLine({ importance: null, emphasised: false, isOwned: false })).toBe('');
    expect(capabilityMetaLine({ importance: 'low', emphasised: false, isOwned: false })).toBe('Low');
  });
});

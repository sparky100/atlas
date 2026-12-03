import { describe, expect, it } from 'vitest';
import {
  prefillFromCapabilityNoSupportersFinding,
  prefillFromCriticalExposedFinding,
  prefillFromCriticalSupportEndFinding,
  prefillFromOutgoingDisposition,
  prefillFromSystemAtEndOfLife,
  prefillFromSystemWithoutCapability,
  prefillFromWeakCapability,
  prefillFromWeakFitCapabilities,
  prefillFromWeakStage,
} from './decisions/decisionPrefill';
import { suggestDecisionTitle } from './decisions/optionSuggestions';
import { projectStartForElement } from './projects/projectPrefill';

// A capability or system name is a label, not a verb's object ("meet Connections"). Naming proposal, 2026-12-03.
const BAD = /\b(meet|decide the future of|fit under)\b/i;
const cap = { id: 'c1', name: 'Connection Quotations' };
const sys = { id: 's1', name: 'Smallworld GIS' };

describe('suggested titles read as plain English', () => {
  it('never put a capability or system name after a verb that does not fit a noun', () => {
    const titles = [
      ...[prefillFromCriticalSupportEndFinding(sys), prefillFromWeakCapability(cap, 'weak'), prefillFromSystemAtEndOfLife(sys, cap, false), prefillFromCriticalExposedFinding(sys), prefillFromCapabilityNoSupportersFinding(cap), prefillFromWeakStage(cap, 'weak'), prefillFromSystemWithoutCapability(sys), prefillFromOutgoingDisposition(sys, 'migrate'), prefillFromWeakFitCapabilities('Connections', [cap]), prefillFromWeakFitCapabilities('Connections', [cap, { id: 'c2', name: 'Metering' }])].flatMap((p) => [p.title, p.projectTitle ?? '']),
      suggestDecisionTitle([], ['Connection Quotations']),
      suggestDecisionTitle(['Smallworld GIS'], []),
      projectStartForElement({ ...cap, type: 'capability' }).title,
      projectStartForElement({ ...sys, type: 'system' }).title,
    ];
    for (const title of titles) expect(title).not.toMatch(BAD);
  });

  it('names the capability as a label', () => {
    expect(suggestDecisionTitle([], ['Connection Quotations'])).toBe('Options for Connection Quotations');
    expect(projectStartForElement({ ...cap, type: 'capability' }).title).toBe('Improve Connection Quotations');
    expect(projectStartForElement({ ...sys, type: 'system' }).title).toBe('Review Smallworld GIS');
    expect(prefillFromWeakFitCapabilities('Connections', [cap]).projectTitle).toBe('Improve Connection Quotations');
    expect(prefillFromWeakFitCapabilities('Connections', [cap, { id: 'c2', name: 'Metering' }]).projectTitle).toBe('Improve 2 capabilities in Connections');
  });
});

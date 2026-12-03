import { describe, expect, it } from 'vitest';
import { reviewerAvailability, secondOpinionTrialLine } from './reviewerAvailability';

const ready = { role: 'contributor' as const, status: 'proposed' as const, optionCount: 1, assistantEnabled: true, agentsEnabled: true, keySet: true, ownerNames: ['Simon'] };

describe('decision second opinion availability', () => {
  it('only offers an AI run when the decision has an option and every owner control is enabled', () => {
    expect(reviewerAvailability(ready).available).toBe(true);
    expect(reviewerAvailability({ ...ready, status: 'accepted' }).available).toBe(false);
    expect(reviewerAvailability({ ...ready, optionCount: 0 }).reason).toMatch(/Add an option/);
    expect(reviewerAvailability({ ...ready, role: 'viewer' }).reason).toMatch(/Simon/);
    expect(reviewerAvailability({ ...ready, assistantEnabled: false }).reason).toMatch(/Ask Atlas/);
    expect(reviewerAvailability({ ...ready, agentsEnabled: false }).reason).toMatch(/AI agents/);
  });

  it('offers a second opinion on the shared free trial with no key, and says why not once it is used up', () => {
    const noKey = { ...ready, keySet: false };
    expect(reviewerAvailability({ ...noKey, trial: { runsUsed: 3, tokensUsed: 1, runsLeft: 12 } }).available).toBe(true);
    expect(reviewerAvailability({ ...noKey, trial: { runsUsed: 15, tokensUsed: 1, runsLeft: 0 } }).reason).toMatch(/free trial is used up.*Simon/);
    expect(reviewerAvailability({ ...noKey, trial: null }).reason).toMatch(/AI key/);
    expect(secondOpinionTrialLine({ keySet: false, trial: { runsUsed: 5, tokensUsed: 0, runsLeft: 10 } })).toBe('Free trial: 66% left, shared by the Designer and second opinions.');
    expect(secondOpinionTrialLine({ keySet: true, trial: { runsUsed: 5, tokensUsed: 0, runsLeft: 10 } })).toBeNull();
  });

  it('directs an owner to settings and names an owner to a contributor', () => {
    expect(reviewerAvailability({ ...ready, role: 'owner', keySet: false }).canFix).toBe(true);
    expect(reviewerAvailability({ ...ready, keySet: false }).reason).toMatch(/Simon/);
  });
});

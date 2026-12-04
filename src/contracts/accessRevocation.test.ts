import { describe, expect, it } from 'vitest';
import { accessEventSentence, accessStateOf, isValidAccessReason, type PlatformAccessEvent } from './accessRevocation';

function ev(partial: Partial<PlatformAccessEvent>): PlatformAccessEvent {
  return {
    id: 'e',
    eventType: 'revoked',
    scope: 'platform',
    userId: 'u',
    orgId: null,
    orgName: null,
    userEmail: null,
    userName: null,
    previousRole: null,
    previousJoinedAt: null,
    reason: 'r',
    actorId: 'a',
    actorName: 'Simon',
    createdAt: '2026-12-01T00:00:00Z',
    ...partial,
  };
}

describe('isValidAccessReason', () => {
  it('refuses blank and over-long reasons', () => {
    expect(isValidAccessReason('   ')).toBe(false);
    expect(isValidAccessReason('x'.repeat(1001))).toBe(false);
    expect(isValidAccessReason('Contract ended')).toBe(true);
  });
});

describe('accessStateOf', () => {
  it('is clear when there are no events', () => {
    const s = accessStateOf([]);
    expect(s.signInStopped).toBeNull();
    expect(s.removedFrom.size).toBe(0);
  });
  it('a restore after a revoke clears the state, and a later revoke stands again', () => {
    const revoke = ev({ id: '1', createdAt: '2026-12-01T00:00:00Z' });
    const restore = ev({ id: '2', eventType: 'restored', createdAt: '2026-12-02T00:00:00Z' });
    expect(accessStateOf([revoke, restore]).signInStopped).toBeNull();
    const again = ev({ id: '3', createdAt: '2026-12-03T00:00:00Z' });
    expect(accessStateOf([again, restore, revoke]).signInStopped?.id).toBe('3');
  });
  it('tracks each organisation separately from the platform scope', () => {
    const a = ev({ id: 'a', scope: 'organisation', orgId: 'o1', orgName: 'North' });
    const b = ev({ id: 'b', scope: 'organisation', orgId: 'o2', orgName: 'Meridian' });
    const restoreA = ev({ id: 'c', scope: 'organisation', orgId: 'o1', eventType: 'restored', createdAt: '2026-12-02T00:00:00Z' });
    const s = accessStateOf([a, b, restoreA]);
    expect([...s.removedFrom.keys()]).toEqual(['o2']);
    expect(s.signInStopped).toBeNull();
  });
});

describe('accessEventSentence', () => {
  it('names the actor, the scope and the organisation', () => {
    expect(accessEventSentence(ev({}))).toBe('Simon stopped sign-in to Atlas.');
    expect(accessEventSentence(ev({ scope: 'organisation', orgId: 'o', orgName: 'North', eventType: 'restored', actorName: null }))).toBe('A platform admin restored access to North.');
  });
});

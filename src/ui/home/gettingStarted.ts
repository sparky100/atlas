import type { GettingStartedCounts } from '../../db/landscape';

export interface GettingStartedStep {
  id: 'capabilities' | 'system' | 'link' | 'assess' | 'invite';
  label: string;
  done: boolean;
}

/**
 * The checklist's steps, ticked from real model counts (nothing stored). The
 * fourth, "Invite a colleague", is only offered to an owner (`invites` is
 * the number of invites the organisation has sent, `null` when the caller
 * is not an owner or the count isn't known).
 */
export function gettingStartedSteps(counts: GettingStartedCounts, invites: number | null = null): GettingStartedStep[] {
  return [
    { id: 'capabilities', label: 'Add your capabilities', done: counts.capabilities > 0 },
    { id: 'system', label: 'Add an application', done: counts.systems > 0 },
    { id: 'link', label: 'Link an application to the capability it supports', done: counts.supportsEdges > 0 },
    { id: 'assess', label: 'Assess an application', done: counts.assessedSystems > 0 },
    ...(invites === null ? [] : [{ id: 'invite' as const, label: 'Invite a colleague', done: invites > 0 }]),
  ];
}

/** Shown while the model is empty enough that a step is still open. */
export function showGettingStarted(steps: readonly GettingStartedStep[]): boolean {
  return steps.some((s) => !s.done);
}

export const gettingStartedDismissKey = (modelId: string): string => `atlas:get-started-dismissed:${modelId}`;

export const firstVisitDismissKey = (modelId: string): string => `atlas:first-visit-dismissed:${modelId}`;

export interface FirstVisitLink {
  to: string;
  text: string;
}

/** What the card says on My work: what that page is for, not Overview's "Where to focus" (Simon, 2026-12-03). */
function myWorkVisitContent(role: string | null): { intro: string; links: FirstVisitLink[] } {
  const worked: FirstVisitLink = { to: 'work', text: 'See what is being worked on' };
  if (role === 'owner' || role === 'architect') {
    return {
      intro: 'This page is your worklist: what is waiting on you, your projects, decisions and changes, and what is missing or wrong in the model. Overview, at the top, is the briefing on where the business is weak.',
      links: [{ to: 'review', text: 'See what is waiting for review' }, { to: 'gaps', text: 'Fill in missing facts' }, worked],
    };
  }
  if (role === 'contributor') {
    return {
      intro: 'This page lists your own projects, decisions and changes. You can propose a change without touching the live model; an owner or architect approves it.',
      links: [{ to: 'changes', text: 'Start or open a change' }, worked],
    };
  }
  return {
    intro: 'My work is a worklist for the people who maintain the model, so it may be empty for you. Overview shows where the business is weak.',
    links: [{ to: 'capability-map', text: 'Browse the capability map' }, { to: 'landscape', text: 'See systems and how they connect' }],
  };
}

/** What the "First visit" card says for each role — what they can do here, not what the product is. */
export function firstVisitContent(role: string | null, view: 'overview' | 'my-work' | 'capability-map' = 'overview'): { intro: string; links: FirstVisitLink[] } {
  if (view === 'my-work') return myWorkVisitContent(role);
  const browse: FirstVisitLink[] = [
    { to: 'capability-map', text: 'Browse the capability map' },
    { to: 'landscape', text: 'See systems and how they connect' },
  ];
  if (role === 'owner' || role === 'architect') {
    return {
      intro: view === 'capability-map' ? 'This model already has data. Choose Problems, above the map, to see where capabilities are weak.' : 'This model already has data. Problems are listed under “Where to focus” below.',
      links: [...browse, { to: 'work', text: 'See what is being worked on' }],
    };
  }
  if (role === 'contributor') {
    return { intro: 'You can propose changes without touching the live model. Look around first.', links: [...browse, { to: 'changes', text: 'Start or open a change' }] };
  }
  return { intro: 'You can look around. Pick a capability to see which systems support it.', links: browse };
}

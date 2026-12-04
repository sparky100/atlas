/**
 * Wire contract for platform-admin access revocation
 * (`supabase/migrations/20261204090000_platform_access_revocation.sql`,
 * `supabase/functions/platform-admin-access`). Types and pure helpers only: no I/O.
 *
 * Two scopes: `organisation` (the person leaves one organisation) and `platform`
 * (sign-in is stopped). Both are recorded with a reason, and Restore is a new
 * event, never an edit. The state of a person is derived from their events.
 */
import type { UUID } from './delta';

export const ACCESS_REASON_MAX = 1000;
/** The optional short note to the person (never the reason). */
export const ACCESS_MESSAGE_MAX = 500;

export type AccessScope = 'organisation' | 'platform';
export type AccessEventType = 'revoked' | 'restored';

/** A row of `platform_access_events`, as the database stores it. */
export interface PlatformAccessEvent {
  id: UUID;
  eventType: AccessEventType;
  scope: AccessScope;
  userId: UUID;
  orgId: UUID | null;
  orgName: string | null;
  userEmail: string | null;
  userName: string | null;
  previousRole: string | null;
  previousJoinedAt: string | null;
  reason: string;
  actorId: UUID;
  actorName: string | null;
  createdAt: string;
}

/** True when the reason is something a person wrote: not blank, within the limit. */
export function isValidAccessReason(reason: string): boolean {
  const trimmed = reason.trim();
  return trimmed.length > 0 && trimmed.length <= ACCESS_REASON_MAX;
}

export interface BlockedOrganisation {
  orgId: UUID;
  orgName: string;
}

/** What a revoke would touch, shown on the confirmation step. */
export interface AccessImpact {
  /** Organisations where the person is the only owner, for the chosen scope. */
  blocked: BlockedOrganisation[];
  /** The same for the whole platform (every organisation they belong to). */
  blockedPlatform: BlockedOrganisation[];
  isPlatformAdmin: boolean;
  isSelf: boolean;
  changes: number;
  comments: number;
  approvals: number;
}

export type AccessAction =
  | { action: 'impact'; userId: UUID; orgId: UUID | null }
  | { action: 'revoke_org'; userId: UUID; orgId: UUID; reason: string; message?: string }
  | { action: 'restore_org'; userId: UUID; orgId: UUID; reason: string; message?: string }
  | { action: 'stop_sign_in'; userId: UUID; reason: string; message?: string }
  | { action: 'restore_sign_in'; userId: UUID; reason: string; message?: string };

export type AccessActionResult =
  | { status: 'ok'; emailed: boolean | null; impact?: AccessImpact }
  | { status: 'blocked'; blocked: BlockedOrganisation[] }
  | { status: 'noop'; message: string }
  | { status: 'error'; message: string };

/** The state of one person's access, derived from their events (newest wins per scope and organisation). */
export interface AccessState {
  /** The standing platform-scope revoke, or null when sign-in is not stopped. */
  signInStopped: PlatformAccessEvent | null;
  /** Standing organisation-scope revokes, by organisation id. */
  removedFrom: Map<UUID, PlatformAccessEvent>;
}

export function accessStateOf(events: readonly PlatformAccessEvent[]): AccessState {
  const newestFirst = [...events].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  let signInStopped: PlatformAccessEvent | null = null;
  let platformSeen = false;
  const removedFrom = new Map<UUID, PlatformAccessEvent>();
  const orgSeen = new Set<UUID>();
  for (const event of newestFirst) {
    if (event.scope === 'platform') {
      if (platformSeen) continue;
      platformSeen = true;
      if (event.eventType === 'revoked') signInStopped = event;
    } else if (event.orgId !== null) {
      if (orgSeen.has(event.orgId)) continue;
      orgSeen.add(event.orgId);
      if (event.eventType === 'revoked') removedFrom.set(event.orgId, event);
    }
  }
  return { signInStopped, removedFrom };
}

/** One plain sentence per event, for the person's history. */
export function accessEventSentence(event: PlatformAccessEvent): string {
  const who = event.actorName ?? 'A platform admin';
  const where = event.scope === 'platform' ? 'sign-in to Atlas' : `access to ${event.orgName ?? 'an organisation'}`;
  return event.eventType === 'revoked' ? `${who} stopped ${where}.` : `${who} restored ${where}.`;
}

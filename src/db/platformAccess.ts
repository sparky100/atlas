/**
 * Platform-admin access revocation: reads `platform_access_events` (RLS: platform admins, and an
 * organisation's owners for that organisation) and sends actions to the `platform-admin-access`
 * edge function, which re-checks the caller is a platform admin. Thin and typed; no rules here.
 */
import type { Client } from './client';
import type { UUID } from '../contracts/delta';
import type { AccessAction, AccessActionResult, AccessImpact, PlatformAccessEvent } from '../contracts/accessRevocation';

interface EventRow {
  id: string;
  event_type: 'revoked' | 'restored';
  scope: 'organisation' | 'platform';
  user_id: string;
  org_id: string | null;
  org_name: string | null;
  user_email: string | null;
  user_name: string | null;
  previous_role: string | null;
  previous_joined_at: string | null;
  reason: string;
  actor_id: string;
  actor_name: string | null;
  created_at: string;
}

export function mapAccessEvent(r: EventRow): PlatformAccessEvent {
  return {
    id: r.id,
    eventType: r.event_type,
    scope: r.scope,
    userId: r.user_id,
    orgId: r.org_id,
    orgName: r.org_name,
    userEmail: r.user_email,
    userName: r.user_name,
    previousRole: r.previous_role,
    previousJoinedAt: r.previous_joined_at,
    reason: r.reason,
    actorId: r.actor_id,
    actorName: r.actor_name,
    createdAt: r.created_at,
  };
}

export type AccessEventsResult = { status: 'ok'; events: PlatformAccessEvent[] } | { status: 'error'; message: string };

/** Everything a platform admin may see, newest first. */
export async function listAccessEvents(supabase: Client): Promise<AccessEventsResult> {
  const { data, error } = await supabase.from('platform_access_events').select('*').order('created_at', { ascending: false });
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', events: (data as unknown as EventRow[]).map(mapAccessEvent) };
}

/** An organisation's own events (owner only, by RLS). */
export async function listOrgAccessEvents(supabase: Client, orgId: UUID): Promise<AccessEventsResult> {
  const { data, error } = await supabase.from('platform_access_events').select('*').eq('org_id', orgId).order('created_at', { ascending: false });
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', events: (data as unknown as EventRow[]).map(mapAccessEvent) };
}

/** Sends one action to the edge function. A failure to reach it is an error, never a silent success. */
export async function runAccessAction(supabase: Client, request: AccessAction): Promise<AccessActionResult> {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- untyped client; see invites.ts.
  const { data, error } = await supabase.functions.invoke('platform-admin-access', { body: request });
  if (error) return { status: 'error', message: 'Could not reach the access service. Nothing was changed.' };
  const result = data as AccessActionResult | null;
  if (result === null || typeof result !== 'object' || !('status' in result)) {
    return { status: 'error', message: 'The access service gave no answer. Nothing was changed.' };
  }
  return result;
}

export type AccessImpactResult = { status: 'ok'; impact: AccessImpact } | { status: 'error'; message: string };

export async function getAccessImpact(supabase: Client, userId: UUID, orgId: UUID | null): Promise<AccessImpactResult> {
  const result = await runAccessAction(supabase, { action: 'impact', userId, orgId });
  if (result.status === 'ok' && result.impact) return { status: 'ok', impact: result.impact };
  return { status: 'error', message: result.status === 'error' ? result.message : 'Could not read what this would change.' };
}

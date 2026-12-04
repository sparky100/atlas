/**
 * Platform admin: revoke and restore a person's access
 * (proposals/revoke-access/PROPOSAL-platform-admin-revoke-access.md).
 *
 * The caller's own session proves who they are; this function then reads the caller's own
 * `platform_admins` row (its self-select policy) and refuses everyone else with 403 before the
 * service-role client is touched. The service-role key is only ever used here, server-side, and
 * is never returned or logged. Every database write goes through one of five service-role-only
 * `atlas.*` functions, which check the acting platform admin again.
 *
 * Order of work, so there is never an unrecorded or half-applied revoke:
 *   - organisation scope: one database call (record + remove the membership in one transaction);
 *   - stop sign-in: check, ban the account, record; if the record is refused the ban is lifted;
 *   - restore sign-in: lift the ban, record; if the record is refused the account is banned again.
 * The person is emailed afterwards (Resend). A failed email never undoes the action; the answer
 * says whether it was sent. The reason is never put in the email.
 *
 * Secrets: RESEND_API_KEY, RESEND_FROM_ADDRESS, ATLAS_APP_URL (optional, for the link). Without
 * them the action still works and `emailed` is false.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';
import { corsHeaders } from '../_shared/cors.ts';

type Json = Record<string, unknown>;

interface Request_ {
  action: 'impact' | 'revoke_org' | 'restore_org' | 'stop_sign_in' | 'restore_sign_in';
  userId?: string;
  orgId?: string | null;
  reason?: string;
  message?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAN_FOREVER = '876000h';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ status: 'error', message: 'Missing Authorization header.' }, 401);

    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anonKey || !serviceKey) return json({ status: 'error', message: 'The access service is missing its Supabase environment. Nothing was changed.' }, 500);

    // 1. Who is calling, and are they a platform admin? Done with the caller's own session.
    const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: who, error: whoError } = await asCaller.auth.getUser();
    if (whoError || !who.user) return json({ status: 'error', message: 'Not signed in.' }, 401);
    const actor = who.user.id;
    const { data: adminRow } = await asCaller.from('platform_admins').select('user_id').eq('user_id', actor).maybeSingle();
    if (!adminRow) return json({ status: 'error', message: 'Platform admins only.' }, 403);

    // 2. The request.
    const body = (await req.json().catch(() => null)) as Request_ | null;
    if (!body || typeof body.action !== 'string') return json({ status: 'error', message: 'Bad request.' }, 400);
    const userId = body.userId;
    if (typeof userId !== 'string' || !UUID.test(userId)) return json({ status: 'error', message: 'Bad request: a person is required.' }, 400);
    const orgId = typeof body.orgId === 'string' && UUID.test(body.orgId) ? body.orgId : null;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
    if (body.action !== 'impact' && (reason.length === 0 || reason.length > 1000)) {
      return json({ status: 'error', message: 'A reason is required (up to 1,000 characters).' }, 400);
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const atlas = admin.schema('atlas');

    switch (body.action) {
      case 'impact': {
        const { data, error } = await atlas.rpc('access_impact', { p_actor: actor, p_user: userId, p_org: orgId });
        if (error) return json({ status: 'error', message: friendly(error.message) }, 200);
        return json({ status: 'ok', emailed: null, impact: data }, 200);
      }

      case 'revoke_org': {
        if (!orgId) return json({ status: 'error', message: 'Bad request: an organisation is required.' }, 400);
        const { data, error } = await atlas.rpc('revoke_org_access', { p_actor: actor, p_user: userId, p_org: orgId, p_reason: reason });
        if (error) return json({ status: 'error', message: friendly(error.message) }, 200);
        const result = data as Json;
        if (result.status === 'blocked') return json({ status: 'blocked', blocked: result.blocked }, 200);
        const orgName = await orgNameOf(admin, orgId);
        const emailed = await notify(admin, userId, 'Your access to an organisation on Atlas has changed', `Your access to <strong>${esc(orgName)}</strong> on Atlas has been removed by the platform administrator.`, message);
        return json({ status: 'ok', emailed }, 200);
      }

      case 'restore_org': {
        if (!orgId) return json({ status: 'error', message: 'Bad request: an organisation is required.' }, 400);
        const { data, error } = await atlas.rpc('restore_org_access', { p_actor: actor, p_user: userId, p_org: orgId, p_reason: reason });
        if (error) return json({ status: 'error', message: friendly(error.message) }, 200);
        const result = data as Json;
        if (result.status !== 'ok') return json({ status: 'noop', message: result.status === 'organisation_gone' ? 'That organisation no longer exists.' : 'Their access to that organisation was not removed, so there is nothing to restore.' }, 200);
        const orgName = await orgNameOf(admin, orgId);
        const emailed = await notify(admin, userId, 'Your access to an organisation on Atlas is back', `Your access to <strong>${esc(orgName)}</strong> on Atlas has been restored, with the same role as before.`, message);
        return json({ status: 'ok', emailed }, 200);
      }

      case 'stop_sign_in': {
        // Refuse before banning anything: a sole owner, a platform admin or yourself.
        const pre = await atlas.rpc('access_impact', { p_actor: actor, p_user: userId, p_org: null });
        if (pre.error) return json({ status: 'error', message: friendly(pre.error.message) }, 200);
        const impact = pre.data as { blockedPlatform: unknown[]; isPlatformAdmin: boolean; isSelf: boolean };
        if (impact.isSelf) return json({ status: 'error', message: 'You cannot stop your own sign-in.' }, 200);
        if (impact.isPlatformAdmin) return json({ status: 'error', message: 'A platform admin cannot be stopped here.' }, 200);
        if (impact.blockedPlatform.length > 0) return json({ status: 'blocked', blocked: impact.blockedPlatform }, 200);

        const banned = await admin.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
        if (banned.error) return json({ status: 'error', message: 'Could not stop sign-in. Nothing was changed.' }, 200);

        const { data, error } = await atlas.rpc('record_sign_in_stop', { p_actor: actor, p_user: userId, p_reason: reason });
        const result = (data ?? {}) as Json;
        if (error || result.status !== 'ok') {
          // Not recorded: lift the ban we just set (unless it was already standing from an earlier, recorded stop).
          if (!error && result.status === 'already_stopped') return json({ status: 'noop', message: 'Sign-in is already stopped for this person.' }, 200);
          await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' });
          if (!error && result.status === 'blocked') return json({ status: 'blocked', blocked: result.blocked }, 200);
          return json({ status: 'error', message: error ? friendly(error.message) : 'The stop could not be recorded, so it was not applied.' }, 200);
        }
        const emailed = await notify(admin, userId, 'Your access to Atlas has been stopped', 'Your access to Atlas has been stopped by the platform administrator. You can no longer sign in.', message);
        return json({ status: 'ok', emailed }, 200);
      }

      case 'restore_sign_in': {
        const { data: last } = await admin.from('platform_access_events').select('event_type').eq('user_id', userId).eq('scope', 'platform').order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (!last || last.event_type !== 'revoked') return json({ status: 'noop', message: 'Sign-in is not stopped for this person.' }, 200);

        const lifted = await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' });
        if (lifted.error) return json({ status: 'error', message: 'Could not restore sign-in. Nothing was changed.' }, 200);
        const { data, error } = await atlas.rpc('record_sign_in_restore', { p_actor: actor, p_user: userId, p_reason: reason });
        if (error || (data as Json | null)?.status !== 'ok') {
          await admin.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
          return json({ status: 'error', message: error ? friendly(error.message) : 'The restore could not be recorded, so it was not applied.' }, 200);
        }
        const emailed = await notify(admin, userId, 'Your access to Atlas is back', 'Your access to Atlas has been restored. You can sign in again.', message);
        return json({ status: 'ok', emailed }, 200);
      }

      default:
        return json({ status: 'error', message: 'Unknown action.' }, 400);
    }
  } catch (e) {
    return json({ status: 'error', message: e instanceof Error ? e.message : 'Unknown error.' }, 500);
  }
});

function friendly(raw: string): string {
  if (raw.includes('not a member')) return 'That person is not a member of this organisation.';
  if (raw.includes('cannot revoke your own')) return 'You cannot revoke your own access.';
  if (raw.includes('reason is required')) return 'A reason is required.';
  return 'The change was refused and nothing was changed.';
}

async function orgNameOf(admin: ReturnType<typeof createClient>, orgId: string): Promise<string> {
  const { data } = await admin.from('organisations').select('name').eq('id', orgId).maybeSingle();
  return (data as { name?: string } | null)?.name ?? 'an organisation';
}

/** Best-effort email to the person. True only when the provider accepted it. Never includes the reason. */
async function notify(admin: ReturnType<typeof createClient>, userId: string, subject: string, sentence: string, note: string): Promise<boolean> {
  try {
    const key = Deno.env.get('RESEND_API_KEY');
    const from = Deno.env.get('RESEND_FROM_ADDRESS');
    if (!key || !from) return false;
    const { data } = await admin.auth.admin.getUserById(userId);
    const to = data.user?.email;
    if (!to) return false;
    const extra = note.length > 0 ? `<p>Message from the administrator: ${esc(note)}</p>` : '';
    const html = `<p>${sentence}</p>${extra}<p>If you think this is a mistake, contact your organisation's owner or the platform administrator.</p>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

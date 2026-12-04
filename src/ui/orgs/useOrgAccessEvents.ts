import { useEffect, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import type { PlatformAccessEvent } from '../../contracts/accessRevocation';
import { listOrgAccessEvents } from '../../db/platformAccess';
import { supabase } from '../supabaseClient';

/**
 * Owner only (the database refuses anyone else): the times a platform admin removed or restored
 * someone in this organisation, with the reason, so an owner is never left guessing why a member
 * disappeared. Failing to load shows nothing extra rather than blocking the page.
 */
export function useOrgAccessEvents(orgId: UUID | null): PlatformAccessEvent[] {
  const [events, setEvents] = useState<PlatformAccessEvent[]>([]);
  useEffect(() => {
    if (!orgId) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    void listOrgAccessEvents(supabase, orgId).then((result) => {
      if (!cancelled) setEvents(result.status === 'ok' ? result.events : []);
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);
  return events;
}

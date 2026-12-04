import { useCallback, useEffect, useState } from 'react';
import { listPlatformAdminOrganisations, listPlatformAdminPeople } from '../../db/platformAdminOverview';
import { listAccessEvents } from '../../db/platformAccess';
import type { PlatformAdminOrganisation, PlatformAdminPerson } from '../../contracts/platformAdmin';
import type { PlatformAccessEvent } from '../../contracts/accessRevocation';
import { supabase } from '../supabaseClient';

export type PlatformAdminOverviewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      organisations: PlatformAdminOrganisation[];
      people: PlatformAdminPerson[];
      /** Every access revoke and restore. `null` when the record could not be read (the panel then says so, and does not guess). */
      accessEvents: PlatformAccessEvent[] | null;
    };

/**
 * Loads the lists once, and again on `reload` (after an access change). The database refuses anyone
 * who is not a platform admin; this hook only shows what comes back.
 */
export function usePlatformAdminOverview(): { state: PlatformAdminOverviewState; reload: () => void } {
  const [state, setState] = useState<PlatformAdminOverviewState>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([listPlatformAdminOrganisations(supabase), listPlatformAdminPeople(supabase), listAccessEvents(supabase)]).then(([orgs, people, events]) => {
      if (cancelled) return;
      if (orgs.status === 'error') setState({ status: 'error', message: orgs.message });
      else if (people.status === 'error') setState({ status: 'error', message: people.message });
      else setState({ status: 'ready', organisations: orgs.rows, people: people.rows, accessEvents: events.status === 'ok' ? events.events : null });
    });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return { state, reload };
}

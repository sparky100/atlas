import { useEffect, useState } from 'react';
import type { DateChange } from '../../contracts/dateChange';
import { describeDateChange } from '../../contracts/dateChange';
import type { UUID } from '../../contracts/delta';
import { listDateChanges } from '../../db/dateChanges';
import { profileLabel } from '../comments/profileLabel';
import { Text } from '../components/Text/Text';
import { reportError } from '../errors/errorBannerStore';
import { useMembers } from '../orgs/useMembers';
import { supabase } from '../supabaseClient';

/**
 * Who moved a project's or a change's date, from what to what, and when. Read-only: the database
 * records every move itself. Shows nothing until a date has moved. `refreshKey` changes when the
 * dates do, so a fresh save appears without reloading the page.
 */
export function DateHistory({ orgId, subjectId, refreshKey }: { orgId: string; subjectId: UUID; refreshKey: string }) {
  const [moves, setMoves] = useState<DateChange[]>([]);
  const { members } = useMembers(orgId);
  useEffect(() => {
    let cancelled = false;
    listDateChanges(supabase, subjectId).then(
      (rows) => {
        if (!cancelled) setMoves(rows);
      },
      (e: unknown) => {
        reportError("Couldn't read the date history.", e);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [subjectId, refreshKey]);
  if (moves.length === 0) return null;
  const who = (id: string | null) => {
    if (id === null) return 'Someone';
    const member = members.find((m) => m.member.user_id === id);
    return member ? profileLabel(member.profile) : 'A former member';
  };
  return (
    <section aria-label="Date history" data-testid="date-history">
      <Text as="h3" size="md">Date history</Text>
      <ul>
        {moves.map((m) => (
          <li key={m.id}>
            <Text as="span" size="sm">{describeDateChange(m)}</Text>{' '}
            <Text as="span" size="xs" tone="muted">by {who(m.changedBy)} on {m.changedAt.slice(0, 10)}</Text>
          </li>
        ))}
      </ul>
    </section>
  );
}

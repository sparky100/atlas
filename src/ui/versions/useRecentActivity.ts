import { useEffect, useState } from 'react';
import type { Delta, UUID } from '../../contracts/delta';
import { fromDeltaRow } from '../../contracts/rows';
import { getMainBranch } from '../../db/branches';
import { getElementsByIds } from '../../db/elements';
import { listDeltasForCommits, listRecentCommits } from '../../db/modelHome';
import { listProfilesByIds } from '../../db/profiles';
import type { ProfileRow } from '../../db/types';
import { envelopeSubjects } from '../../engine/describeEnvelope';
import { reportError } from '../errors/errorBannerStore';
import type { RecentCommitRow } from '../home/useArchitectHomeInsights';
import { useAfterFirstPaint } from '../perf/useAfterFirstPaint';
import { supabase } from '../supabaseClient';

export type RecentActivityState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; commits: RecentCommitRow[] };

/**
 * The model's latest commits on main, with who made each and which elements it named: the History page's "What changed" list. The same read Home's Recent activity makes, without the health findings that load beside it there. Loads after first paint.
 */
export function useRecentActivity(modelId: UUID, userId: UUID | null): RecentActivityState {
  const [state, setState] = useState<RecentActivityState>({ status: 'loading' });
  const afterFirstPaint = useAfterFirstPaint();

  useEffect(() => {
    if (!modelId || !afterFirstPaint) return undefined;
    let cancelled = false;
    async function load(): Promise<void> {
      const main = await getMainBranch(supabase, modelId);
      if (!main) {
        if (!cancelled) setState({ status: 'error', message: 'This model has nothing in it yet.' });
        return;
      }
      const commits = await listRecentCommits(supabase, main.id, 30);
      const deltaRows = await listDeltasForCommits(supabase, commits.map((c) => c.id));
      const deltasByCommit = new Map<UUID, Delta[]>();
      for (const row of deltaRows) {
        const delta = fromDeltaRow(row);
        const existing = deltasByCommit.get(row.commit_id);
        if (existing) existing.push(delta);
        else deltasByCommit.set(row.commit_id, [delta]);
      }
      const subjectIdsByCommit = new Map<UUID, UUID[]>(commits.map((c) => [c.id, envelopeSubjects(deltasByCommit.get(c.id) ?? [])]));
      const allSubjectIds = [...new Set([...subjectIdsByCommit.values()].flat())];
      const [authorProfiles, subjectElements] = await Promise.all([
        listProfilesByIds(supabase, [...new Set(commits.map((c) => c.author_id))]),
        getElementsByIds(supabase, main.head_commit_id, allSubjectIds),
      ]);
      const profileById = new Map<UUID, ProfileRow>(authorProfiles.map((p) => [p.user_id, p]));
      const rows: RecentCommitRow[] = commits.map((commit) => {
        const profile = profileById.get(commit.author_id);
        const authorDisplay = profile?.display_name ?? profile?.handle ?? commit.author_id;
        const subjects = (subjectIdsByCommit.get(commit.id) ?? [])
          .map((elementId) => {
            const element = subjectElements.get(elementId);
            return element ? { elementId, name: element.name } : null;
          })
          .filter((s): s is { elementId: UUID; name: string } => s !== null);
        return { commit, authorDisplay, subjects, isOwn: commit.author_id === userId };
      });
      if (!cancelled) setState({ status: 'ready', commits: rows });
    }
    load().catch((e: unknown) => {
      reportError("Couldn't load what changed.", e);
      if (!cancelled) setState({ status: 'error', message: e instanceof Error ? e.message : 'Failed to load what changed' });
    });
    return () => {
      cancelled = true;
    };
  }, [modelId, userId, afterFirstPaint]);

  return state;
}

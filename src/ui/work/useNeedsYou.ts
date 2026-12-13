import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { listProjectsForModel } from '../../db/projects';
import type { MemberRole } from '../../db/types';
import { useReviewQueueCount } from '../reviews/useReviewQueueCount';
import { useProposedDecisionCount } from '../decisions/useProposedDecisionCount';
import { reportError } from '../errors/errorBannerStore';
import { useAfterPageData } from '../perf/useAfterPageData';
import { canAcceptProject, canApproveOrMergeRequest } from '../orgs/roleGates';
import { useMembers } from '../orgs/useMembers';
import { projectsWaitingForAcceptance } from '../projects/projectModel';
import { queryKeys } from '../query/keys';
import { supabase } from '../supabaseClient';

export interface NeedsYou {
  /** Proposed projects this person can accept (their own do not count while another owner or architect exists). */
  projects: number;
  /** Open decisions waiting for a choice, for an owner or architect. */
  decisions: number;
  /** Merge requests waiting for review, for someone who can approve them. */
  reviews: number;
  total: number;
}

/**
 * What is waiting on this person, in the same words Home uses for it: projects they can accept, decisions that need a choice (owner or architect), reviews they can approve. `null` until every count is known, so a screen shows "…" rather than a guessed zero. It reads the counts the navigation badges already keep, plus one light project read.
 */
export function useNeedsYou(modelId: UUID | null, orgId: UUID | null, userId: UUID | null, role: MemberRole | null): NeedsYou | null {
  const afterPageData = useAfterPageData();
  const decisionCount = useProposedDecisionCount(modelId);
  const reviewCount = useReviewQueueCount(modelId);
  const { members } = useMembers(orgId);
  const { data: projects } = useQuery({
    queryKey: queryKeys.projectsForNeedsYou(modelId),
    queryFn: async () => {
      if (!modelId) return [];
      try {
        return await listProjectsForModel(supabase, modelId);
      } catch (e) {
        reportError("Couldn't load the projects waiting for you.", e);
        throw e;
      }
    },
    enabled: modelId !== null && afterPageData,
    staleTime: 0,
  });
  if (decisionCount === null || reviewCount === null || projects === undefined) return null;
  const otherApproverExists = members.some((m) => (m.member.role === 'owner' || m.member.role === 'architect') && m.member.user_id !== userId);
  const waitingProjects = projectsWaitingForAcceptance(projects, canAcceptProject(role), userId, otherApproverExists);
  const decisions = role === 'owner' || role === 'architect' ? decisionCount : 0;
  const reviews = canApproveOrMergeRequest(role) ? reviewCount : 0;
  return { projects: waitingProjects, decisions, reviews, total: waitingProjects + decisions + reviews };
}

import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole, OrganisationRow } from '../../db/types';
import { profileLabel } from '../comments/profileLabel';
import { canOfferDesigner, designerUnavailableReason } from '../decisions/designerRequest';
import { useDesignerTrial } from '../decisions/useDesignerTrial';
import { buildHealthFindings } from '../home/buildHealthFindings';
import { HealthFindingsPanel } from '../home/HealthFindingsPanel';
import { useArchitectHomeInsights } from '../home/useArchitectHomeInsights';
import { useMembers } from '../orgs/useMembers';

/**
 * Portfolio's "Health" view: what is wrong with the applications and the model behind them (support ending, overlap, missing owners, links and labels, stale values, assurance), each with a way to start a project or a decision. It is today's My work "Health findings", shown on the Portfolio page (proposals/home-three-lenses, step 2). It reads the live model only, so the page offers it only on the live model.
 */
export function PortfolioHealthView({
  modelId,
  userId,
  role,
  organisation,
  orgSlug,
  modelSlug,
}: {
  modelId: UUID;
  userId: UUID | null;
  role: MemberRole | null;
  organisation: OrganisationRow | null;
  orgSlug: string;
  modelSlug: string;
}) {
  const insights = useArchitectHomeInsights(modelId, userId);
  const trialStatus = useDesignerTrial(organisation?.id ?? null);
  const { members } = useMembers(organisation?.id ?? null);
  const ownerNames = members.filter((m) => m.member.role === 'owner').map((m) => profileLabel(m.profile));
  const designerArgs = {
    role,
    assistantEnabled: organisation?.ai_assistant_enabled === true,
    agentsEnabled: organisation?.ai_agents_enabled === true,
    keySet: organisation?.ai_agent_key_set === true,
    ...(trialStatus ? { trial: trialStatus } : {}),
  };
  const designerOffered = canOfferDesigner(designerArgs);
  const designerWhyNot = designerUnavailableReason({ ...designerArgs, ownerNames });
  const findings = buildHealthFindings(insights.status === 'ready' ? insights.data : null, role, orgSlug, modelSlug);
  return (
    <HealthFindingsPanel
      insights={insights}
      role={role}
      orgSlug={orgSlug}
      modelSlug={modelSlug}
      findings={findings}
      showHealthFindings
      showAssurance
      designerOffered={designerOffered}
      designerWhyNot={designerWhyNot}
      hasOrganisation={organisation !== null}
      crossLink={<Link to={`/o/${orgSlug}/m/${modelSlug}/capability-map?layout=problems`}>Where capabilities are weak is on the capability map →</Link>}
    />
  );
}

import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole } from '../../db/types';
import { Loading } from '../components/Loading/Loading';
import { Text } from '../components/Text/Text';
import { WhereToFocus } from '../home/DirectorHome';
import { useDirectorHome } from '../home/useDirectorHome';

/**
 * The capability map's "Problems" view: the capabilities that are weak (support ending, nothing recorded, poor fit), each with a way to start a project. It is today's Home "Where to focus", shown where the capabilities are (proposals/home-three-lenses). It reads the live model only, so the page offers it only on the live model with no date picked.
 */
export function CapabilityProblemsView({
  modelId,
  orgId,
  role,
  orgSlug,
  modelSlug,
  mainCommitIdHint,
}: {
  modelId: UUID;
  orgId: UUID;
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  mainCommitIdHint: UUID | null;
}) {
  const state = useDirectorHome(modelId, orgId, mainCommitIdHint);
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <Text as="p">{state.message}</Text>;
  return <WhereToFocus data={state.data} modelId={modelId} role={role} orgSlug={orgSlug} modelSlug={modelSlug} mainCommitIdHint={mainCommitIdHint} showMapLink={false} crossLink={<Link to={`/o/${orgSlug}/m/${modelSlug}/portfolio?view=health`}>Missing owners, links, labels and stale values are on Portfolio, Health →</Link>} />;
}

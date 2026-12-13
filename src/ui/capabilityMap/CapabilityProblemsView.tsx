import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole } from '../../db/types';
import { Loading } from '../components/Loading/Loading';
import { Text } from '../components/Text/Text';
import { GoalsWithoutCapabilityNote } from '../goals/GoalsWithoutCapabilityNote';
import { WhereToFocus } from '../home/WhereToFocus';
import { PrincipleDeparturesNote } from '../principles/PrincipleDeparturesNote';
import { useProblemsState } from './problemsContext';

/**
 * The capability map's "Problems" view: the capabilities that are weak (support ending, nothing recorded, poor fit), each with a way to start a project. It is today's Home "Where to focus", shown where the capabilities are (proposals/home-three-lenses). It reads the live model only, so the page offers it only on the live model with no date picked. The data comes from `CapabilityProblemsProvider`, shared with the summary line.
 */
export function CapabilityProblemsView({
  modelId,
  role,
  orgSlug,
  modelSlug,
  mainCommitIdHint,
}: {
  modelId: UUID;
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  mainCommitIdHint: UUID | null;
}) {
  const state = useProblemsState();
  if (state === null || state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <Text as="p">{state.message}</Text>;
  const modelHref = `/o/${orgSlug}/m/${modelSlug}`;
  return (
    <>
      <GoalsWithoutCapabilityNote modelId={modelId} goalsHref={`${modelHref}/goals`} />
      <PrincipleDeparturesNote modelId={modelId} principlesHref={`${modelHref}/principles`} />
      <WhereToFocus data={state.data} modelId={modelId} role={role} orgSlug={orgSlug} modelSlug={modelSlug} mainCommitIdHint={mainCommitIdHint} showMapLink={false} crossLink={<Link to={`/o/${orgSlug}/m/${modelSlug}/portfolio?view=health`}>Missing owners, links, labels and stale values are on Portfolio, Health →</Link>} />
    </>
  );
}

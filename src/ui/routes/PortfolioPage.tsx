import { Loading } from '../components/Loading/Loading';
import { ModelEmptyState } from '../components/EmptyState/ModelEmptyState';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button } from '../components/Button/Button';
import { AddApplicationPanel } from '../portfolio/AddApplicationPanel';
import { MakeStartPageButton } from '../profile/MakeStartPageButton';
import { PortfolioHealthView } from '../portfolio/PortfolioHealthView';
import { AppHeader } from '../components/AppHeader/AppHeader';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { ModelNav } from '../components/ModelNav/ModelNav';
import navStyles from '../components/ModelNav/ModelNav.module.css';
import { PageIntro } from '../components/PageIntro/PageIntro';
import { Text } from '../components/Text/Text';
import { EditingBranchBanner } from '../branches/EditingBranchBanner/EditingBranchBanner';
import { ViewingBranchBanner } from '../branches/ViewingBranchBanner/ViewingBranchBanner';
import { hintedModelId, useMainBranch } from '../branches/useMainBranch';
import { useSelectedRef } from '../branches/useSelectedRef';
import { isViewingMode } from '../branches/viewingMode';
import { useModels } from '../models/useModels';
import { useOrganisationBySlug } from '../orgs/useOrganisationBySlug';
import { refLabelOf, refQueryParam } from '../../db/ref';
import { PhoneMoreMenu } from '../portfolio/PhoneMoreMenu';
import { PortfolioView } from '../portfolio/PortfolioView';
import { useIsNarrowViewport } from '../landscape/useIsNarrowViewport';
import { usePortfolio } from '../portfolio/usePortfolio';
import { useBranchLabel } from '../branches/useBranchLabel';
import { exportDate, stampRefLabel } from '../exports/viewExport';
import { useAuth } from '../auth/useAuth';
import { useMembership } from '../orgs/useMembership';
import styles from './PortfolioPage.module.css';

/**
 * The Portfolio view (task: "a sortable list of systems and platforms
 * showing run cost against fit, criticality, lifecycle and capabilities
 * served, with computed signals for the combinations that matter"). Same
 * model-level route chrome as `RoadmapPage.tsx`/`ValueStreamsPage.tsx`
 * (`AppHeader` → `ModelNav` → `main` with the editing/viewing branch banner
 * → `Breadcrumb` → content). Derived-only: no `views`/`view_layouts` row
 * (ADR-011 doesn't apply — this is a plain table, not a diagram), no
 * findings, not on Home this sprint — exactly the task's own stated scope.
 */
export function PortfolioPage() {
  const { orgSlug, modelSlug } = useParams<{ orgSlug: string; modelSlug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { ref } = useSelectedRef();
  const viewing = isViewingMode(searchParams);

  const { organisation, loading: orgLoading } = useOrganisationBySlug(orgSlug ?? '');
  const { models, loading: modelsLoading } = useModels(organisation?.id ?? null);
  const model = models.find((m) => m.slug === modelSlug);
  const { branch: mainBranch, loading: mainBranchLoading } = useMainBranch(model?.id ?? null);
  const { userId } = useAuth();
  const { role } = useMembership(organisation?.id ?? null, userId);

  // "Health" is what is wrong with the applications (today's My work findings). It reads the live model only, so it is offered on the live model and not on a version or a change.
  const canShowHealth = ref.kind === 'main' && !viewing;
  const healthView = searchParams.get('view') === 'health' && canShowHealth;
  const setHealthView = (on: boolean): void => {
    setSearchParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (on) updated.set('view', 'health');
        else updated.delete('view');
        return updated;
      },
      { replace: true },
    );
  };
  const { state } = usePortfolio(hintedModelId(model?.id, ref, mainBranchLoading) ?? '', ref, mainBranch?.head_commit_id ?? null);
  const { label: branchLabel } = useBranchLabel(ref);
  // On a phone the start-page button and the two links sit behind a "⋯" menu and the subtitle is dropped, so the list starts near the top.
  const narrow = useIsNarrowViewport(768);

  if (orgLoading || modelsLoading || !model) {
    return (
      <div>
        <AppHeader orgId={organisation?.id ?? null} />
        <div className={navStyles.body}>
          <ModelNav orgSlug={orgSlug ?? ''} modelSlug={modelSlug ?? ''} />
          <main className={styles.main}>
            <Loading />
          </main>
        </div>
      </div>
    );
  }

  const refParam = refQueryParam(ref, viewing);
  const elementHref = (elementId: string) => `/o/${orgSlug ?? ''}/m/${model.slug}/e/${elementId}?${refParam}`;

  return (
    <div>
      <AppHeader orgId={organisation?.id ?? null} />
      <div className={navStyles.body}>
        <ModelNav orgSlug={orgSlug ?? ''} modelSlug={modelSlug ?? ''} />
        <main className={styles.main}>
          {viewing ? <ViewingBranchBanner activeRef={ref} /> : <EditingBranchBanner activeRef={ref} modelId={model.id} orgSlug={orgSlug ?? ''} modelSlug={model.slug} showModeShortcuts={false} />}
          <Breadcrumb org={{ label: organisation?.name ?? '', href: `/o/${orgSlug ?? ''}` }} model={{ label: model.name, href: `/o/${orgSlug ?? ''}/m/${model.slug}` }} refLabel={refLabelOf(ref)} />
          <div className={styles.header}>
            <Text as="h1" size="2xl">
              Portfolio
            </Text>
            {narrow ? null : <MakeStartPageButton page="portfolio" />}
            {narrow && (
              <PhoneMoreMenu>
                <Link to={`/o/${orgSlug ?? ''}/m/${model.slug}/reports/dashboards/built-in/portfolio-overview`} data-testid="portfolio-dashboard-link">
                  <Text as="span" size="sm">
                    Application portfolio dashboard →
                  </Text>
                </Link>
                <Link to={`/o/${orgSlug ?? ''}/m/${model.slug}/elements`}>
                  <Text as="span" size="sm">
                    Browse all elements →
                  </Text>
                </Link>
                <MakeStartPageButton page="portfolio" />
              </PhoneMoreMenu>
            )}
          </div>
          {!viewing && (
            <AddApplicationPanel modelId={model.id} organisation={organisation} userId={userId} role={role} orgSlug={orgSlug ?? ''} modelSlug={model.slug} />
          )}
          {!narrow && (
            <>
          {/* Built in for everyone, whatever the role: no setup, no cost. */}
              <Link to={`/o/${orgSlug ?? ''}/m/${model.slug}/reports/dashboards/built-in/portfolio-overview`} data-testid="portfolio-dashboard-link">
                <Text as="span" size="sm">
                  Application portfolio dashboard →
                </Text>
              </Link>
              <Link to={`/o/${orgSlug ?? ''}/m/${model.slug}/elements`}>
                <Text as="span" size="sm">
                  Browse all elements →
                </Text>
              </Link>
            </>
          )}
          {!narrow && <PageIntro>{healthView ? 'What is wrong with your applications and the model behind them, each with a way to start a project or a decision.' : 'Your systems side by side, with their planned action and lifecycle.'}</PageIntro>}
          {canShowHealth && (
            <div className={styles.viewToggle} role="group" aria-label="Portfolio view">
              <Button variant={healthView ? 'ghost' : 'secondary'} aria-pressed={!healthView} onClick={() => { setHealthView(false); }}>
                Applications
              </Button>
              <Button variant={healthView ? 'secondary' : 'ghost'} aria-pressed={healthView} onClick={() => { setHealthView(true); }}>
                Health
              </Button>
            </div>
          )}
          {healthView && <PortfolioHealthView modelId={model.id} userId={userId} role={role} organisation={organisation} orgSlug={orgSlug ?? ''} modelSlug={model.slug} />}

          {!healthView && state.status === 'loading' && <Loading />}
          {!healthView && state.status === 'error' && <Text as="p">{state.message}</Text>}
          {!healthView && state.status === 'refNotFound' && <ModelEmptyState orgSlug={orgSlug ?? ''} modelSlug={modelSlug ?? ''} />}
          {!healthView && state.status === 'ready' && <PortfolioView data={state.data} elementHref={elementHref} savedReports={organisation ? { modelId: model.id, orgId: organisation.id, userId, role } : undefined} exportStamp={{ modelName: model.name, refLabel: stampRefLabel(ref, branchLabel), date: exportDate() }} />}
        </main>
      </div>
    </div>
  );
}

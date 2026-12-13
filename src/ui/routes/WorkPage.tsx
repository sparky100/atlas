import { Link, useParams } from 'react-router';
import { AppHeader } from '../components/AppHeader/AppHeader';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { Button } from '../components/Button/Button';
import { LinkButton } from '../components/Button/LinkButton';
import { Chip, type ChipTone } from '../components/Chip/Chip';
import { useIsNarrowViewport } from '../landscape/useIsNarrowViewport';
import { Loading } from '../components/Loading/Loading';
import { ModelNav } from '../components/ModelNav/ModelNav';
import navStyles from '../components/ModelNav/ModelNav.module.css';
import { PageIntro } from '../components/PageIntro/PageIntro';
import { Text } from '../components/Text/Text';
import { NeedsYouStrip } from '../work/NeedsYouStrip';
import { ReviewCardItems } from '../work/ReviewCardItems';
import { useAuth } from '../auth/useAuth';
import { useMembership } from '../orgs/useMembership';
import { EditingBranchBanner } from '../branches/EditingBranchBanner/EditingBranchBanner';
import { useBranchLabel } from '../branches/useBranchLabel';
import { useSelectedRef } from '../branches/useSelectedRef';
import { refLabelOf } from '../../db/ref';
import { useModels } from '../models/useModels';
import { useOrganisationBySlug } from '../orgs/useOrganisationBySlug';
import { useReviewQueueCount } from '../reviews/useReviewQueueCount';
import { WORK_COPY } from '../work/workCopy';
import { useWorkLists } from '../work/useWorkLists';
import type { WorkListItem } from '../work/workLists';
import styles from './ViewPage.module.css';
import layoutStyles from '../styles/layout.module.css';
import workStyles from './WorkPage.module.css';

/** The colour of a status chip on the Work overview; the word is always shown too. */
function workStatusTone(state: string): ChipTone {
  const lower = state.toLowerCase();
  if (lower === 'active' || lower === 'approved') return 'ok';
  if (lower === 'proposed' || lower === 'in review') return 'warn';
  return 'neutral';
}

/**
 * The Work overview (`/work`): what needs doing and what is being done, in one place. Explains the three kinds of work in a sentence each, offers one "Start something" choice between them, and shows how many items are waiting for review. Reached from the "Work" caption in the nav rail. Every card is a plain link to the page that already exists — nothing here writes anything.
 */
export function WorkPage() {
  const { orgSlug, modelSlug } = useParams<{ orgSlug: string; modelSlug: string }>();
  const { ref } = useSelectedRef();
  const { label: branchLabel } = useBranchLabel(ref);
  const { organisation, loading: orgLoading } = useOrganisationBySlug(orgSlug ?? '');
  const { models, loading: modelsLoading } = useModels(organisation?.id ?? null);
  const model = models.find((m) => m.slug === modelSlug);
  const waiting = useReviewQueueCount(model?.id ?? null);
  const lists = useWorkLists(model?.id ?? null);
  const narrow = useIsNarrowViewport(768);
  const { userId } = useAuth();
  const { role } = useMembership(organisation?.id ?? null, userId);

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

  const shown = narrow ? 3 : 5;
  const base = `/o/${orgSlug ?? ''}/m/${model.slug}`;
  const cards: { title: string; line: string; href: string; foot: string; extra?: string | undefined; items?: WorkListItem[] | undefined; itemBase?: string; emptyText?: string }[] = [
    { title: 'Waiting for review', line: WORK_COPY.review, href: `${base}/review`, foot: 'Open review', extra: waiting === null ? undefined : waiting === 0 ? 'Nothing waiting' : `${String(waiting)} waiting` },
    { title: 'Projects', line: WORK_COPY.project, href: `${base}/projects`, foot: 'See all projects', items: lists?.projects, itemBase: `${base}/projects`, emptyText: 'No open projects.' },
    { title: 'Decisions', line: WORK_COPY.decision, href: `${base}/decisions`, foot: 'See all decisions', items: lists?.decisions, itemBase: `${base}/decisions`, emptyText: 'No open decisions outside a project.' },
    { title: 'Changes', line: WORK_COPY.change, href: `${base}/changes`, foot: 'See all changes', items: lists?.changes, itemBase: `${base}/changes`, emptyText: 'No open changes outside a decision or project.' },
  ];

  return (
    <div>
      <AppHeader orgId={organisation?.id ?? null} />
      <div className={navStyles.body}>
        <ModelNav orgSlug={orgSlug ?? ''} modelSlug={modelSlug ?? ''} />
        <main className={[styles.main, layoutStyles.page].join(' ')}>
          <EditingBranchBanner activeRef={ref} modelId={model.id} orgSlug={orgSlug ?? ''} modelSlug={model.slug} showModeShortcuts={false} />
          <Breadcrumb org={{ label: organisation?.name ?? '', href: `/o/${orgSlug ?? ''}` }} model={{ label: model.name, href: `/o/${orgSlug ?? ''}/m/${model.slug}` }} refLabel={refLabelOf(ref, branchLabel)} />
          <div className={styles.header}>
            <Text as="h1" size="2xl">
              Work
            </Text>
          </div>
          <PageIntro>What needs doing, and what is being done.</PageIntro>
          <NeedsYouStrip modelId={model.id} orgId={organisation?.id ?? null} userId={userId} role={role} modelHref={base} />
          <section aria-label="Start something" className={workStyles.start}>
            <Text as="h2" size="lg">
              Start something
            </Text>
            <div className={workStyles.startButtons}>
              <Link to={`${base}/projects`}>
                <Button variant="secondary">Start a project</Button>
              </Link>
              <Link to={`${base}/decisions`}>
                <Button variant="secondary">Start a decision</Button>
              </Link>
              <Link to={`${base}/changes`}>
                <Button variant="primary">Make a change</Button>
              </Link>
            </div>
            <Text as="p" size="sm" tone="muted" className={layoutStyles.readable}>
              Not sure which? Say the problem in either form and Atlas suggests which fits. A project keeps several decisions and changes together. A decision compares options. Make a change if you already know the edit.
            </Text>
          </section>
          {narrow && (
            <nav aria-label="Work summary" className={workStyles.summary}>
              {cards.map((card) => (
                <a key={card.title} href={`#work-${card.title.toLowerCase().replace(/ /g, '-')}`} className={workStyles.summaryLink}>
                  <span>{card.title}</span>
                  {(card.items !== undefined || waiting !== null) && <span className={workStyles.count}>{String(card.items?.length ?? (waiting ?? 0))}</span>}
                </a>
              ))}
            </nav>
          )}
          <ul className={workStyles.cards}>
            {cards.map((card) => {
              const count = card.items?.length ?? (waiting ?? 0);
              return (
                <li key={card.title} id={`work-${card.title.toLowerCase().replace(/ /g, '-')}`} className={workStyles.card} data-testid={`work-card-${card.title.toLowerCase().replace(/ /g, '-')}`}>
                  <div className={workStyles.cardHead}>
                    <Text as="h2" size="md" className={workStyles.cardTitle}>
                      {card.title}
                      {(card.items !== undefined || waiting !== null) && <span className={workStyles.count}>{String(count)}</span>}
                    </Text>
                    <Text as="p" size="sm" tone="muted">
                      {card.line}
                    </Text>
                  </div>
                  <div className={workStyles.cardBody}>
                    {card.title === 'Waiting for review' ? (
                      <ReviewCardItems modelId={model.id} orgId={organisation?.id ?? null} base={base} emptyText="Nothing is waiting for review." limit={shown} />
                    ) : card.itemBase === undefined || card.items === undefined ? (
                      <div className={workStyles.empty}>{card.extra ?? 'Checking…'}</div>
                    ) : card.items.length === 0 ? (
                      <div className={workStyles.empty}>{card.emptyText}</div>
                    ) : (
                      card.items.slice(0, shown).map((item) => {
                        const [state = '', ...rest] = item.status.split(' · ');
                        return (
                          <div key={item.id} className={workStyles.item}>
                            <Link to={`${card.itemBase ?? ''}/${item.id}`}>{item.title}</Link>
                            <div className={workStyles.itemMeta}>
                              <Chip tone={workStatusTone(state)}>{state}</Chip>
                              {rest.length > 0 && (
                                <Text as="span" size="xs" tone="muted">
                                  {rest.join(' · ')}
                                </Text>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className={workStyles.cardFoot}>
                    <LinkButton to={card.href} variant="secondary">
                      {card.items !== undefined && card.items.length > shown ? `See all ${String(card.items.length)}` : card.foot}
                    </LinkButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </main>
      </div>
    </div>
  );
}

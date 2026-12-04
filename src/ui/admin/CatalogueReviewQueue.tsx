import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { ClaimWaitingForReview } from '../../contracts/catalogueAdmin';
import { listClaimsWaitingForReview } from '../../db/catalogueAdmin';
import { Loading } from '../components/Loading/Loading';
import { supabase } from '../supabaseClient';
import { CatalogueClaimChecks } from './CatalogueClaimChecks';
import { CatalogueClaimReviewList } from './CatalogueClaimReviewList';
import { CatalogueDuplicates } from './CatalogueDuplicates';
import { CataloguePlatformSuggestions } from './CataloguePlatformSuggestions';
import { CatalogueSourceLinks } from './CatalogueSourceLinks';
import { ReviewSection } from './ReviewSection';
import { useReviewSections } from './useReviewSections';
import styles from './CatalogueAdmin.module.css';
import { errorText } from './adminErrorText';

const SECTION_IDS = ['claims', 'look-at', 'links', 'duplicates', 'platforms'] as const;

/**
 * `/platform-admin/catalogue/review` — everything that needs a person to decide,
 * in five blocks that open and close the same way: every product claim drafted
 * and not yet reviewed (typed by a person, loaded from a file, or found by the
 * Researcher), the claims and links a check could not confirm, possible
 * duplicates and suggested platforms. Running the checks and the searches is on
 * Find and check. Anyone with admin rights can review. The server records who
 * and when; this screen only says which items.
 */
export function CatalogueReviewQueue() {
  const [claims, setClaims] = useState<ClaimWaitingForReview[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [claimChecksVersion, setClaimChecksVersion] = useState(0);
  const [duplicatesVersion, setDuplicatesVersion] = useState(0);
  const [suggestionsVersion, setSuggestionsVersion] = useState(0);
  const [duplicatesRecord, setDuplicatesRecord] = useState(false);
  const sections = useReviewSections(SECTION_IDS);
  const { setCount } = sections;
  const countClaimsToLookAt = useCallback((count: number) => { setCount('look-at', count); }, [setCount]);
  const countLinks = useCallback((count: number) => { setCount('links', count); }, [setCount]);
  const countDuplicates = useCallback((count: number, hasRecord: boolean) => { setCount('duplicates', count); setDuplicatesRecord(hasRecord); }, [setCount]);
  const countPlatforms = useCallback((count: number) => { setCount('platforms', count); }, [setCount]);

  const reload = useCallback(async () => {
    const result = await listClaimsWaitingForReview(supabase);
    setClaims(result.claims);
    setTotal(result.total);
  }, []);

  useEffect(() => {
    void listClaimsWaitingForReview(supabase)
      .then((result) => { setClaims(result.claims); setTotal(result.total); })
      .catch((cause: unknown) => { setError(errorText(cause)); })
      .finally(() => { setLoading(false); });
  }, []);

  useEffect(() => {
    if (!loading) setCount('claims', total);
  }, [loading, total, setCount]);

  if (loading) return <Loading />;

  const count = (id: string): number => sections.counts[id] ?? 0;
  const section = (id: string, title: string, hint: string, children: ReactNode, emptyText?: string, extra?: { keepOpenable?: boolean }) => (
    <ReviewSection id={id} title={title} hint={hint} count={sections.counts[id]} open={sections.isOpen(id)} onToggle={(open) => { sections.toggle(id, open); }} emptyText={extra?.keepOpenable === true ? undefined : emptyText}>
      {children}
    </ReviewSection>
  );

  return (
    <div className={styles.page} data-testid="catalogue-review-queue" data-ready={sections.ready ? 'true' : 'false'}>
      <ul className={styles.chips} data-testid="review-totals">
        <li><button type="button" className={styles.chipButton} data-testid="chip-claims" onClick={() => { sections.jumpTo('claims'); }}><strong>{count('claims')}</strong> claim{count('claims') === 1 ? '' : 's'} to review</button></li>
        <li><button type="button" className={styles.chipButton} data-testid="chip-look-at" onClick={() => { sections.jumpTo('look-at'); }}><strong>{count('look-at')}</strong> claim{count('look-at') === 1 ? '' : 's'} to look at</button></li>
        <li><button type="button" className={styles.chipButton} data-testid="chip-links" onClick={() => { sections.jumpTo('links'); }}><strong>{count('links')}</strong> source link{count('links') === 1 ? '' : 's'} to look at</button></li>
        <li><button type="button" className={styles.chipButton} data-testid="chip-duplicates" onClick={() => { sections.jumpTo('duplicates'); }}><strong>{count('duplicates')}</strong> possible duplicate{count('duplicates') === 1 ? '' : 's'}</button></li>
        <li><button type="button" className={styles.chipButton} data-testid="chip-platforms" onClick={() => { sections.jumpTo('platforms'); }}><strong>{count('platforms')}</strong> suggested platform{count('platforms') === 1 ? '' : 's'}</button></li>
      </ul>
      <div className={styles.sections}>
        {section('claims', 'Claims to review', 'Open the source, check the statement says what the vendor says, then mark it reviewed.', (
          <>
            {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
            <CatalogueClaimReviewList claims={claims} total={total} onChanged={reload} />
          </>
        ), 'Nothing is waiting for review. Every claim in the product library has been reviewed.')}
        {section('look-at', 'Claims to look at', 'The checker could not confirm these. Look at the source, then clear or fix each one.',
          <CatalogueClaimChecks key={claimChecksVersion} part="look-at" onCount={countClaimsToLookAt} />, 'Nothing to look at.')}
        {section('links', 'Source links to look at', 'Links that are moved, gone or could not be checked.',
          <CatalogueSourceLinks part="look-at" onCount={countLinks} onClaimsChecked={() => { setClaimChecksVersion((version) => version + 1); }} />, 'Nothing to look at.')}
        {section('duplicates', 'Possible duplicates', 'Two products that may be the same. A merge keeps both histories and can be undone.',
          <CatalogueDuplicates key={`duplicates-${String(duplicatesVersion)}`} onCount={countDuplicates} onChanged={() => { setSuggestionsVersion((version) => version + 1); void reload().catch(() => undefined); }} />, 'No products look like the same product under two names.', { keepOpenable: duplicatesRecord })}
        {section('platforms', 'Suggested platforms', 'Products that look like the parts of one platform. Nothing changes until you confirm.',
          <CataloguePlatformSuggestions key={`platforms-${String(suggestionsVersion)}`} onCount={countPlatforms} onChanged={() => { setDuplicatesVersion((version) => version + 1); void reload().catch(() => undefined); }} />, 'No products look like the parts of one platform.')}
      </div>
    </div>
  );
}

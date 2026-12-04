import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { CatalogueClaimChecks } from './CatalogueClaimChecks';
import { CatalogueCoverage } from './CatalogueCoverage';
import { CatalogueMonthlyCheck } from './CatalogueMonthlyCheck';
import { CatalogueSourceLinks } from './CatalogueSourceLinks';
import { ReviewSection } from './ReviewSection';
import { useReviewSections } from './useReviewSections';
import styles from './CatalogueAdmin.module.css';

const IDS = ['look-at', 'links'] as const;

/**
 * `/platform-admin/catalogue/checks` — upkeep of the Product library in one
 * place: what the checks flagged (claims and source links to look at), running
 * the link and claim checks, the monthly check, and coverage by sector. A
 * flagged item never unpublishes anything; a person decides. Adding products
 * is on Add products and the work queue is on Products.
 */
export function CatalogueChecks() {
  const [params] = useSearchParams();
  const wanted = params.get('open');
  const sections = useReviewSections(IDS);
  const { jumpTo, setCount } = sections;
  useEffect(() => { if (wanted !== null) jumpTo(wanted); }, [wanted, jumpTo]);
  const [runsVersion, setRunsVersion] = useState(0);
  const [claimChecksVersion, setClaimChecksVersion] = useState(0);
  const recordRun = useCallback(() => { setRunsVersion((version) => version + 1); setClaimChecksVersion((version) => version + 1); }, []);
  const countClaims = useCallback((count: number) => { setCount('look-at', count); }, [setCount]);
  const countLinks = useCallback((count: number) => { setCount('links', count); }, [setCount]);
  const count = (id: string): number => sections.counts[id] ?? 0;
  const block = (id: string, title: string, hint: string, children: ReactNode, extra?: { counted?: boolean; emptyText?: string }) => (
    <ReviewSection id={id} title={title} hint={hint} count={extra?.counted === true ? sections.counts[id] : undefined} open={sections.isOpen(id)} onToggle={(open) => { sections.toggle(id, open); }} emptyText={extra?.emptyText}>
      {children}
    </ReviewSection>
  );
  return (
    <div className={styles.page} data-testid="catalogue-checks" data-ready={sections.ready ? 'true' : 'false'}>
      <p data-testid="checks-summary">
        {count('look-at')} claim{count('look-at') === 1 ? '' : 's'} and {count('links')} source link{count('links') === 1 ? '' : 's'} to look at.
      </p>
      <div className={styles.sections}>
        {block('look-at', 'Claims to look at', 'The checker could not confirm these. Look at the source, then clear or fix each one.',
          <CatalogueClaimChecks key={`claims-${String(claimChecksVersion)}`} part="look-at" onCount={countClaims} />, { counted: true, emptyText: 'Nothing to look at.' })}
        {block('links', 'Source links to look at', 'Links that are moved, gone or could not be checked.',
          <CatalogueSourceLinks part="look-at" onCount={countLinks} onClaimsChecked={() => { setClaimChecksVersion((version) => version + 1); }} />, { counted: true, emptyText: 'Nothing to look at.' })}
        {block('run', 'Check source links and claims', 'Reads each cited page, then asks the AI whether the claim still stands. Anything it cannot confirm shows above.', (
          <>
            <CatalogueSourceLinks part="run" onRunRecorded={recordRun} />
            <CatalogueClaimChecks part="run" onRunRecorded={recordRun} />
          </>
        ))}
        {block('monthly', 'Monthly check', 'Re-checks every source link and claim once a month. Starts switched off.',
          <CatalogueMonthlyCheck refreshKey={runsVersion} />)}
        {block('coverage', 'Coverage by sector', 'Which capabilities of a set have a published product, which have only drafts, and which have none.',
          <CatalogueCoverage />)}
      </div>
    </div>
  );
}

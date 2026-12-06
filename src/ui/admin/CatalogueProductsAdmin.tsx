import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { CatalogueProductSummary, ClaimWaitingForReview } from '../../contracts/catalogueAdmin';
import { listCatalogueProducts, listClaimsWaitingForReview } from '../../db/catalogueAdmin';
import { LinkButton } from '../components/Button/LinkButton';
import { Loading } from '../components/Loading/Loading';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import { cameFromText, formatDay, publicationLabelText } from './catalogueShared';
import { CatalogueClaimReviewList } from './CatalogueClaimReviewList';
import { CatalogueDuplicates } from './CatalogueDuplicates';
import { CatalogueFindSupports } from './CatalogueFindSupports';
import { CataloguePlatformSuggestions } from './CataloguePlatformSuggestions';
import { CataloguePublishBatch } from './CataloguePublishBatch';
import { CatalogueSetAsideBatch, type SetAsideBatchResult } from './CatalogueSetAsideBatch';
import { componentGroupCounts, missingParts, productGroup, productStep, productType, type ProductGroup, type ProductStep } from '../../tools/catalogueProductGroups';
import styles from './CatalogueAdmin.module.css';

const PAGE = 25;

type StepId = 'tidy' | ProductStep;
type View = StepId | 'all';
type Status = 'all' | 'not_published' | 'published' | 'set_aside' | 'withdrawn';

const STEPS: { id: StepId; title: string; sub: string; hint: string; empty: string }[] = [
  { id: 'tidy', title: 'Tidy up', sub: 'duplicates, platforms', hint: 'Products that may be the same product under two names, and products that look like the parts of one platform. Decide what is one thing before linking or reviewing it. A merge keeps both histories and can be undone; nothing changes until you confirm.', empty: 'No products look like duplicates or the parts of one platform.' },
  { id: 'link', title: 'Link', sub: 'to a capability', hint: 'No capability link yet. A product needs at least one before it can be published (a platform’s links come from its components).', empty: 'Every product has a capability link.' },
  { id: 'review', title: 'Review', sub: 'claims', hint: 'Open the source, check the statement says what the vendor says, then mark it reviewed. Your name and today’s date are recorded. Nothing is ticked at first, because reviewing is a judgement.', empty: 'No claims are waiting for review.' },
  { id: 'publish', title: 'Publish', sub: 'ready', hint: 'Every claim reviewed and a capability link, or a platform with a published component. Publishing puts it in front of users.', empty: 'Nothing is ready to publish.' },
];

const STATUS_TEXT: Record<Status, string> = {
  all: 'Everything',
  not_published: 'Not published yet',
  published: 'Published',
  set_aside: 'Set aside',
  withdrawn: 'Withdrawn',
};

const STATUS_HINT: Record<Status, string> = {
  all: 'Every product in the library.',
  not_published: 'Drafts that are not set aside.',
  published: 'In front of users. Edits since are marked as unpublished changes.',
  set_aside: 'Drafts you decided not to publish. Kept out of review and the checks, never published, and not added again by searches. Bring one back at any time.',
  withdrawn: 'Taken away from users, with a reason. Saved citations still read the old revision.',
};

const TYPE_TEXT = { platform: 'Platform', component: 'Component', application: 'Application' } as const;

function statusOf(product: CatalogueProductSummary): Exclude<Status, 'all'> {
  const group: ProductGroup = productGroup(product);
  if (group === 'published' || group === 'withdrawn' || group === 'set_aside') return group;
  return 'not_published';
}

const plural = (count: number, word: string) => `${String(count)} ${word}${count === 1 ? '' : 's'}`;

/** What stops a product, or where it stands, in words, for the row. */
function standingText(product: CatalogueProductSummary, all: readonly CatalogueProductSummary[]): string {
  const group = productGroup(product);
  if (group === 'set_aside' && product.setAside !== null) return `Set aside ${formatDay(product.setAside.at)}${product.setAside.byName === null ? '' : ` by ${product.setAside.byName}`}: ${product.setAside.reason}`;
  const parts: string[] = [];
  if (group === 'published' || group === 'withdrawn') parts.push(publicationLabelText(product.publication));
  if (product.componentCount > 0) {
    const counts = componentGroupCounts(product.id, all);
    const words: [ProductGroup, string][] = [['published', 'published'], ['ready', 'ready'], ['needs_review', 'need review'], ['missing', 'missing something'], ['withdrawn', 'withdrawn']];
    parts.push(`components: ${words.filter(([key]) => (counts[key] ?? 0) > 0).map(([key, word]) => `${String(counts[key] ?? 0)} ${word}`).join(', ')}`);
  }
  parts.push(...missingParts(product));
  return parts.filter((part) => part !== '').join(' · ');
}

/** The one line that says what a row waits on, with the same words as the step bar. */
function nextTag(product: CatalogueProductSummary): string | null {
  const step = productStep(product);
  if (step === 'link') return 'Next: link';
  if (step === 'review') return product.claimCount === 0 && product.claimsWaitingForReview === 0 ? 'Next: add a claim' : 'Next: review';
  if (step === 'publish') return 'Next: publish';
  return null;
}

/** One product, the same on every step and in All products: name, type, vendor, description, links, claims, next step, where it came from. */
function ProductRow({ product, all, nameById }: { product: CatalogueProductSummary; all: readonly CatalogueProductSummary[]; nameById: ReadonlyMap<string, string> }) {
  const type = productType(product);
  const links = product.capabilityCount + product.sharedCapabilityCount;
  const next = nextTag(product);
  const standing = standingText(product, all);
  return (
    <Link to={`/platform-admin/catalogue/products/${product.id}`} className={styles.productRow} data-testid="product-row">
      <span className={styles.rowTop}>
        <strong>{product.product}</strong>
        <span className={styles.typeTag} data-testid={type === 'platform' ? 'platform-tag' : type === 'component' ? 'component-tag' : 'application-tag'}>
          {TYPE_TEXT[type]}
          {type === 'platform' && ` with ${plural(product.componentCount, 'component')}`}
          {type === 'component' && ` of ${nameById.get(product.partOfProductId ?? '') ?? 'a platform'}`}
        </span>
        {next !== null && <span className={styles.nextTag}>{next}</span>}
      </span>
      <small>{product.vendor} · {product.code}</small>
      {product.summary.trim() !== '' && <span className={styles.rowSummary}>{product.summary}</span>}
      <small>
        {type === 'platform' ? 'Links come from its components' : links === 0 ? 'No capability link yet' : `Supports ${String(links)} ${links === 1 ? 'capability' : 'capabilities'}`}
        {' · '}
        {product.claimsWaitingForReview > 0 ? `${plural(product.claimsWaitingForReview, 'claim')} to review of ${String(product.claimCount)}` : product.claimCount > 0 ? plural(product.claimCount, 'claim') : type === 'platform' ? 'no claims of its own' : 'no claim'}
      </small>
      {standing !== '' && <small>{standing}</small>}
      <small>{cameFromText(product.cameFrom)}</small>
    </Link>
  );
}

/**
 * `/platform-admin/catalogue` — the product library as a work queue. Three
 * steps (Link, Review, Publish) each count the products whose next step it is,
 * and All products shows everything with a status filter. A product's step is
 * worked out from what is true, never stored. Every row reads the same on every
 * step. Editing is on the product's own route; this page searches, filters,
 * and publishes or sets aside in bulk.
 */
export function CatalogueProductsAdmin() {
  const [products, setProducts] = useState<CatalogueProductSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = () => {
    void listCatalogueProducts(supabase)
      .then(setProducts)
      .catch((cause: unknown) => { setError(errorText(cause)); })
      .finally(() => { setLoading(false); });
  };
  useEffect(reload, []);

  // Tidy up counts come from the two lists inside it, which stay mounted (hidden) so the step bar knows what is left before it is opened.
  const [duplicateCount, setDuplicateCount] = useState<number | null>(null);
  const [platformCount, setPlatformCount] = useState<number | null>(null);
  const countDuplicates = useCallback((count: number) => { setDuplicateCount(count); }, []);
  const countPlatforms = useCallback((count: number) => { setPlatformCount(count); }, []);
  const [tidyVersion, setTidyVersion] = useState(0);
  const [claims, setClaims] = useState<ClaimWaitingForReview[]>([]);
  const [claimsTotal, setClaimsTotal] = useState(0);
  const reloadClaims = useCallback(async () => {
    const result = await listClaimsWaitingForReview(supabase);
    setClaims(result.claims);
    setClaimsTotal(result.total);
  }, []);
  useEffect(() => {
    void listClaimsWaitingForReview(supabase)
      .then((result) => { setClaims(result.claims); setClaimsTotal(result.total); })
      .catch((cause: unknown) => { setError(errorText(cause)); });
  }, []);
  const [vendor, setVendor] = useState('');
  // A link from Add products opens a step directly (?step=link).
  const [params] = useSearchParams();
  const wantedStep = params.get('step');
  const [picked, setPicked] = useState<View | null>(wantedStep === 'tidy' || wantedStep === 'link' || wantedStep === 'review' || wantedStep === 'publish' || wantedStep === 'all' ? wantedStep : null);
  const [status, setStatus] = useState<Status>('all');
  const [showAll, setShowAll] = useState(false);

  const term = search.trim().toLowerCase();
  // Search looks at name, vendor and code only, so a description that mentions a vendor does not match it.
  const matchesSearch = useCallback((product: CatalogueProductSummary) => term === '' || `${product.product} ${product.vendor} ${product.code}`.toLowerCase().includes(term), [term]);
  const filtered = useMemo(() => products.filter((product) => (vendor === '' || product.vendor === vendor) && matchesSearch(product)), [products, vendor, matchesSearch]);
  const filtersOn = term !== '' || vendor !== '';

  // The whole library's step counts choose the starting step and the "of N" line; the cards show what the filters leave.
  const libraryCounts = useMemo(() => {
    const out: Record<StepId, number> = { tidy: (duplicateCount ?? 0) + (platformCount ?? 0), link: 0, review: 0, publish: 0 };
    for (const product of products) { const step = productStep(product); if (step !== null) out[step] += 1; }
    return out;
  }, [products, duplicateCount, platformCount]);
  // Tidy up is about duplicates and platforms across the library, so the filters do not change it.
  const stepCounts = useMemo(() => {
    const out: Record<StepId, number> = { tidy: libraryCounts.tidy, link: 0, review: 0, publish: 0 };
    for (const product of filtered) { const step = productStep(product); if (step !== null) out[step] += 1; }
    return out;
  }, [filtered, libraryCounts]);
  const publishedCount = products.filter((product) => statusOf(product) === 'published').length;
  const tidyKnown = duplicateCount !== null && platformCount !== null;
  const firstWithWork = STEPS.find((candidate) => libraryCounts[candidate.id] > 0)?.id;
  // Typing never changes the step the person is on; a match in another step shows in that step's count.
  const view: View = picked ?? firstWithWork ?? 'all';
  // What "Set aside the filtered drafts" just did, kept here so it is still shown when that empties the list and the batch has nothing left to offer.
  const batchKey = `${view}|${vendor}|${term}`;
  const [batchResult, setBatchResult] = useState<{ key: string; value: SetAsideBatchResult } | null>(null);
  const ready = tidyKnown;
  const choose = (next: View) => { setPicked(next); setShowAll(false); };

  const rows = useMemo(() => view === 'all'
    ? filtered.filter((product) => status === 'all' || statusOf(product) === status)
    : view === 'tidy' ? [] : filtered.filter((product) => productStep(product) === view), [filtered, view, status]);
  const shown = showAll ? rows : rows.slice(0, PAGE);

  // Vendors offered are those in this step (after the search), with their counts, so every choice leads somewhere.
  const vendorOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      if (!matchesSearch(product)) continue;
      if (view === 'all' ? status !== 'all' && statusOf(product) !== status : productStep(product) !== view) continue;
      const name = product.vendor.trim();
      if (name !== '') counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    if (vendor !== '' && !counts.has(vendor)) counts.set(vendor, 0);
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  }, [products, matchesSearch, view, status, vendor]);
  const clearFilters = () => { setSearch(''); setVendor(''); setShowAll(false); };
  const filterWords = [vendor !== '' ? `vendor ${vendor}` : '', term !== '' ? `search “${search.trim()}”` : ''].filter((part) => part !== '').join(', ');
  // Where the matches are when this step has none, so an empty step never reads as "no such product".
  const elsewhere = filtersOn && rows.length === 0 ? STEPS.filter((candidate) => candidate.id !== 'tidy' && candidate.id !== view && stepCounts[candidate.id] > 0) : [];

  const nameById = useMemo(() => new Map(products.map((product) => [product.id, product.product])), [products]);
  // The review list shows the claims of the products on this step, so its count and the step bar agree.
  const reviewProductIds = useMemo(() => new Set(filtered.filter((product) => productStep(product) === 'review').map((product) => product.id)), [filtered]);
  const reviewClaims = useMemo(() => claims.filter((claim) => reviewProductIds.has(claim.productId)), [claims, reviewProductIds]);
  const needClaim = view === 'review' ? rows.filter((product) => product.claimCount === 0) : [];
  const step = STEPS.find((candidate) => candidate.id === view);
  const nextStepWithWork = step === undefined ? undefined : STEPS.slice(STEPS.indexOf(step) + 1).find((candidate) => stepCounts[candidate.id] > 0);

  return (
    <div className={styles.page} data-testid="catalogue-products-admin" data-ready={loading || !ready ? 'false' : 'true'}>
      {(loading || !ready) && <Loading />}
      <div hidden={loading || !ready} className={styles.page}>
      {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.controls}>
        <LinkButton to="/platform-admin/catalogue/add">Add products</LinkButton>
        <LinkButton variant="secondary" to="/platform-admin/catalogue/checks">Checks</LinkButton>
      </div>
      <p data-testid="library-totals">
        {plural(products.length, 'product')}. {String(publishedCount)} published.{' '}
        {String(stepCounts.link + stepCounts.review + stepCounts.publish)} waiting on a next step: link, review or publish.
      </p>
      <ol className={styles.steps} aria-label="Steps" data-testid="step-bar">
        {STEPS.map((candidate) => (
          <li key={candidate.id}>
            <button type="button" className={styles.stepButton} aria-pressed={view === candidate.id} data-testid={`step-${candidate.id}`} onClick={() => { choose(candidate.id); }}>
              <strong data-testid={`step-${candidate.id}-count`}>{String(stepCounts[candidate.id])}</strong>
              <span>{candidate.title}</span>
              <small>{filtersOn && candidate.id !== 'tidy' ? `of ${String(libraryCounts[candidate.id])}, filtered` : candidate.sub}</small>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={styles.stepButton} aria-pressed={view === 'all'} data-testid="step-all" onClick={() => { choose('all'); }}>
            <strong data-testid="step-all-count">{String(filtered.length)}</strong>
            <span>All products</span>
            <small>{filtersOn ? `of ${String(products.length)}, filtered` : `${String(publishedCount)} published`}</small>
          </button>
        </li>
      </ol>
      {products.length === 0 && <p>No products in the library yet.</p>}
            <section className={styles.panel} hidden={view !== 'tidy'} aria-label="Tidy up" data-testid="section-products-tidy">
        <h2 className={styles.panelTitle}>Tidy up <span className={styles.sectionCount} data-testid="section-products-tidy-count">{String(stepCounts.tidy)}</span></h2>
        <p className={styles.sectionHint}>{STEPS[0]?.hint}</p>
        <CatalogueDuplicates key={`duplicates-${String(tidyVersion)}`} onCount={countDuplicates} onChanged={() => { setTidyVersion((version) => version + 1); reload(); void reloadClaims().catch(() => undefined); }} />
        <CataloguePlatformSuggestions key={`platforms-${String(tidyVersion)}`} onCount={countPlatforms} onChanged={() => { setTidyVersion((version) => version + 1); reload(); void reloadClaims().catch(() => undefined); }} />
        {stepCounts.tidy === 0 && <p data-testid="step-empty-tidy">{STEPS[0]?.empty}</p>}
      </section>
      {view !== 'tidy' && (
        <section className={styles.panel} aria-label={step?.title ?? 'All products'} data-testid={`section-products-${view}`}>
          <h2 className={styles.panelTitle}>
            {step === undefined ? 'All products' : step.title}
            <span className={styles.sectionCount} data-testid={`section-products-${view}-count`}>{String(rows.length)}</span>
          </h2>
          <p className={styles.sectionHint}>{step === undefined ? STATUS_HINT[status] : step.hint}</p>
          <div className={styles.controls} role="search" aria-label="Filter this list" data-testid="list-filters">
            <label>Search <input value={search} onChange={(event) => { setSearch(event.target.value); setShowAll(false); }} placeholder="Name, vendor or code" /></label>
            <label>Vendor
              <select value={vendor} data-testid="vendor-filter" onChange={(event) => { setVendor(event.target.value); setShowAll(false); }}>
                <option value="">All vendors</option>
                {vendorOptions.map(([name, count]) => <option key={name} value={name}>{name} ({String(count)})</option>)}
              </select>
            </label>
            {filtersOn && <button type="button" onClick={clearFilters}>Clear filters</button>}
          </div>
          {filtersOn && <p data-testid="filter-result">Showing {String(rows.length)} of {String(step === undefined ? products.length : libraryCounts[step.id])} in {step === undefined ? 'All products' : step.title}. Filters: {filterWords}.</p>}
          {filtersOn && (rows.length > 0 || batchResult?.key === batchKey) && (
            <CatalogueSetAsideBatch key={batchKey} label="the filtered products" products={rows} result={batchResult?.key === batchKey ? batchResult.value : null} onResult={(value) => { setBatchResult(value === null ? null : { key: batchKey, value }); }} onDone={reload} />
          )}
          {step === undefined && (
            <ul className={styles.chips} aria-label="Show" data-testid="status-filter">
              {(Object.keys(STATUS_TEXT) as Status[]).map((key) => (
                <li key={key}><button type="button" className={styles.chipButton} aria-pressed={status === key} onClick={() => { setStatus(key); setShowAll(false); }}>{STATUS_TEXT[key]}</button></li>
              ))}
            </ul>
          )}
          {view === 'publish' && <CataloguePublishBatch ready={rows} onDone={reload} />}
          {view === 'review' && <CatalogueClaimReviewList claims={reviewClaims} total={claimsTotal > claims.length ? claimsTotal : reviewClaims.length} onChanged={async () => { reload(); await reloadClaims(); }} />}
          {view === 'link' && <CatalogueFindSupports candidates={rows.filter((product) => product.claimCount > 0 || product.summary.trim() !== '')} onChanged={() => { reload(); void listClaimsWaitingForReview(supabase).then((result) => { setClaims(result.claims); setClaimsTotal(result.total); }).catch(() => undefined); }} />}
          {view === 'review' && needClaim.length > 0 && (
            <>
              <h3 className={styles.panelTitle}>{plural(needClaim.length, 'product')} with no claim yet</h3>
              <p className={styles.sectionHint}>Open each one and add a claim with its source; there is nothing to review until it has one.</p>
            </>
          )}
          {rows.length === 0 && reviewClaims.length === 0 && (
            <p data-testid="step-empty">
              {filtersOn
                ? <>{step === undefined ? 'No products match these filters.' : `Nothing in ${step.title} matches these filters.`}{elsewhere.length > 0 && <> Matches are in: {elsewhere.map((candidate, index) => <span key={candidate.id}>{index > 0 && ' · '}<button type="button" className={styles.chipButton} onClick={() => { choose(candidate.id); }}>{candidate.title} ({String(stepCounts[candidate.id])})</button></span>)}.</>} <button type="button" className={styles.chipButton} onClick={clearFilters}>Clear filters</button></>
                : step === undefined ? 'No products match.' : step.empty}
              {!filtersOn && nextStepWithWork !== undefined && <> Next: <button type="button" className={styles.chipButton} onClick={() => { choose(nextStepWithWork.id); }}>{nextStepWithWork.title} ({String(stepCounts[nextStepWithWork.id])})</button></>}
            </p>
          )}
          {rows.length > 0 && (view !== 'review' || needClaim.length > 0) && (
            <div className={styles.productList}>
              {(view === 'review' ? needClaim.slice(0, shown.length) : shown).map((product) => <ProductRow key={product.id} product={product} all={products} nameById={nameById} />)}
            </div>
          )}
          {rows.length > shown.length && (
            <div className={styles.actions}>
              <span>Showing {String(shown.length)} of {String(rows.length)}.</span>
              <button type="button" onClick={() => { setShowAll(true); }}>Show all {String(rows.length)}</button>
            </div>
          )}
          {step !== undefined && nextStepWithWork !== undefined && rows.length > 0 && (
            <p className={styles.sectionHint}>After this: <button type="button" className={styles.chipButton} onClick={() => { choose(nextStepWithWork.id); }}>{nextStepWithWork.title} ({String(stepCounts[nextStepWithWork.id])})</button></p>
          )}
        </section>
      )}
      </div>
    </div>
  );
}

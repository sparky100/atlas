import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { CatalogueProductSummary, ClaimWaitingForReview } from '../../contracts/catalogueAdmin';
import { addPlatform, listCatalogueProducts, listClaimsWaitingForReview } from '../../db/catalogueAdmin';
import { LinkButton } from '../components/Button/LinkButton';
import { Loading } from '../components/Loading/Loading';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import { cameFromText, formatDay, publicationLabelText } from './catalogueShared';
import { CatalogueClaimReviewList } from './CatalogueClaimReviewList';
import { CatalogueDuplicates } from './CatalogueDuplicates';
import { CataloguePlatformSuggestions } from './CataloguePlatformSuggestions';
import { CataloguePublishBatch } from './CataloguePublishBatch';
import { CatalogueSetAsideBatch } from './CatalogueSetAsideBatch';
import { cameFromKey, componentGroupCounts, missingParts, productGroup, productStep, productType, type ProductGroup, type ProductStep } from '../../tools/catalogueProductGroups';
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

/** Products with no capability link, apart from platforms (their components carry the links), with the way to get suggestions for them. */
function NoLinkNote({ rows }: { rows: readonly CatalogueProductSummary[] }) {
  const unlinked = rows.filter((product) => product.claimCount > 0);
  if (unlinked.length === 0) return null;
  return (
    <p role="status" data-testid="no-link-note">
      {String(unlinked.length)} product{unlinked.length === 1 ? ' has' : 's have'} a claim but no capability link. <Link to="/platform-admin/catalogue/tools?open=set-products">Suggest links</Link> opens that tool. It reads each one’s claims and proposes capabilities, up to 30 products in one run. Nothing is linked until you accept it.
    </p>
  );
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
  const navigate = useNavigate();
  const [platformName, setPlatformName] = useState('');
  const [platformVendor, setPlatformVendor] = useState('');
  const [adding, setAdding] = useState(false);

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
  const [cameFrom, setCameFrom] = useState('');
  const [picked, setPicked] = useState<View | null>(null);
  const [status, setStatus] = useState<Status>('all');
  const [showAll, setShowAll] = useState(false);

  const sources = useMemo(() => {
    const out = new Map<string, { label: string; day: string; count: number }>();
    for (const product of products) {
      const key = cameFromKey(product.cameFrom);
      const current = out.get(key);
      out.set(key, { label: cameFromText(product.cameFrom), day: product.cameFrom.day, count: (current?.count ?? 0) + 1 });
    }
    return [...out].sort(([, a], [, b]) => (a.day === b.day ? a.label.localeCompare(b.label) : a.day < b.day ? 1 : -1));
  }, [products]);

  const term = search.trim().toLowerCase();
  const filtered = useMemo(() => products.filter((product) =>
    (cameFrom === '' || cameFromKey(product.cameFrom) === cameFrom)
    && (term === '' || `${product.product} ${product.vendor} ${product.code} ${product.summary}`.toLowerCase().includes(term))), [products, cameFrom, term]);

  // The step bar counts what is left in the whole library; the list below follows the search and the origin filter.
  const stepCounts = useMemo(() => {
    const out: Record<StepId, number> = { tidy: (duplicateCount ?? 0) + (platformCount ?? 0), link: 0, review: 0, publish: 0 };
    for (const product of products) { const step = productStep(product); if (step !== null) out[step] += 1; }
    return out;
  }, [products, duplicateCount, platformCount]);
  const publishedCount = products.filter((product) => statusOf(product) === 'published').length;
  const tidyKnown = duplicateCount !== null && platformCount !== null;
  const firstWithWork = STEPS.find((candidate) => stepCounts[candidate.id] > 0)?.id;
  // Searching with no step chosen looks across everything, so a platform (which is in no step) is still found.
  const view: View = picked ?? (term !== '' ? 'all' : firstWithWork ?? 'all');
  const ready = tidyKnown;
  const choose = (next: View) => { setPicked(next); setShowAll(false); };

  const rows = useMemo(() => view === 'all'
    ? filtered.filter((product) => status === 'all' || statusOf(product) === status)
    : view === 'tidy' ? [] : filtered.filter((product) => productStep(product) === view), [filtered, view, status]);
  const shown = showAll ? rows : rows.slice(0, PAGE);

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
        <label>Find a product <input value={search} onChange={(event) => { setSearch(event.target.value); setShowAll(false); }} placeholder="Name, vendor, code or description" /></label>
        <span>{String(filtered.length)} shown</span>
        <LinkButton variant="secondary" to="/platform-admin/catalogue/products/new">New product</LinkButton>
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
              <small>{candidate.sub}</small>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={styles.stepButton} aria-pressed={view === 'all'} data-testid="step-all" onClick={() => { choose('all'); }}>
            <strong data-testid="step-all-count">{String(products.length)}</strong>
            <span>All products</span>
            <small>{String(publishedCount)} published</small>
          </button>
        </li>
      </ol>
      <details className={styles.section} data-testid="add-platform">
        <summary>
          <span className={styles.sectionTitle}>Add a platform</span>
          <span className={styles.sectionHint}>Enter its name and vendor. It is added as a draft and the Researcher then searches for its components.</span>
        </summary>
        <form className={styles.sectionBody} onSubmit={(event) => {
          event.preventDefault();
          setAdding(true); setError('');
          void addPlatform(supabase, platformVendor, platformName)
            // A platform already in the library is opened, not copied (rule I1), and its search starts there.
            .then((result) => navigate(`/platform-admin/catalogue/products/${result.platformId}`, { state: { findComponents: true } }))
            .catch((cause: unknown) => { setError(errorText(cause)); })
            .finally(() => { setAdding(false); });
        }}>
          <label>Platform name <input value={platformName} onChange={(event) => { setPlatformName(event.target.value); }} placeholder="SAP S/4HANA Utilities" /></label>
          <label>Vendor <input value={platformVendor} onChange={(event) => { setPlatformVendor(event.target.value); }} placeholder="SAP" /></label>
          <button type="submit" disabled={adding || platformName.trim() === '' || platformVendor.trim() === ''}>{adding ? 'Adding…' : 'Add platform and find its components'}</button>
        </form>
      </details>
      {products.length === 0 && <p>No products in the library yet.</p>}
      {sources.length > 1 && (
        <div>
          <span id="came-from-label" className={styles.sectionHint}>Where it came from</span>
          <ul className={styles.chips} aria-labelledby="came-from-label" data-testid="came-from">
            <li><button type="button" className={styles.chipButton} aria-pressed={cameFrom === ''} onClick={() => { setCameFrom(''); }}>All ({String(products.length)})</button></li>
            {sources.map(([key, source]) => (
              <li key={key}><button type="button" className={styles.chipButton} aria-pressed={cameFrom === key} onClick={() => { setCameFrom(key); }}>{source.label} ({String(source.count)})</button></li>
            ))}
          </ul>
        </div>
      )}
      {cameFrom !== '' && (
        <CatalogueSetAsideBatch
          key={cameFrom} label={sources.find(([key]) => key === cameFrom)?.[1].label ?? 'this set'}
          products={products.filter((product) => cameFromKey(product.cameFrom) === cameFrom)} onDone={reload}
        />
      )}
      {products.length > 0 && filtered.length === 0 && <p>No products match.</p>}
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
          {step === undefined && (
            <ul className={styles.chips} aria-label="Show" data-testid="status-filter">
              {(Object.keys(STATUS_TEXT) as Status[]).map((key) => (
                <li key={key}><button type="button" className={styles.chipButton} aria-pressed={status === key} onClick={() => { setStatus(key); setShowAll(false); }}>{STATUS_TEXT[key]}</button></li>
              ))}
            </ul>
          )}
          {view === 'publish' && <CataloguePublishBatch ready={rows} onDone={reload} />}
          {view === 'review' && <CatalogueClaimReviewList claims={reviewClaims} total={claimsTotal > claims.length ? claimsTotal : reviewClaims.length} onChanged={async () => { reload(); await reloadClaims(); }} />}
          {view === 'link' && <NoLinkNote rows={rows} />}
          {view === 'review' && needClaim.length > 0 && (
            <>
              <h3 className={styles.panelTitle}>{plural(needClaim.length, 'product')} with no claim yet</h3>
              <p className={styles.sectionHint}>Open each one and add a claim with its source; there is nothing to review until it has one.</p>
            </>
          )}
          {rows.length === 0 && reviewClaims.length === 0 && (
            <p data-testid="step-empty">
              {step === undefined ? 'No products match.' : step.empty}
              {nextStepWithWork !== undefined && <> Next: <button type="button" className={styles.chipButton} onClick={() => { choose(nextStepWithWork.id); }}>{nextStepWithWork.title} ({String(stepCounts[nextStepWithWork.id])})</button></>}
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

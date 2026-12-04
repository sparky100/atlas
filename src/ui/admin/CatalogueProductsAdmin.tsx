import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { CatalogueProductSummary } from '../../contracts/catalogueAdmin';
import { addPlatform, listCatalogueProducts } from '../../db/catalogueAdmin';
import { LinkButton } from '../components/Button/LinkButton';
import { Loading } from '../components/Loading/Loading';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import { cameFromText, formatDay, publicationLabelText } from './catalogueShared';
import { CataloguePublishBatch } from './CataloguePublishBatch';
import { CatalogueSetAsideBatch } from './CatalogueSetAsideBatch';
import { ReviewSection } from './ReviewSection';
import { cameFromKey, componentGroupCounts, missingParts, PRODUCT_GROUPS, productGroup, type ProductGroup } from '../../tools/catalogueProductGroups';
import styles from './CatalogueAdmin.module.css';

const PAGE = 25;

const GROUP_TEXT: Record<ProductGroup, { title: string; hint: string; empty: string }> = {
  ready: { title: 'Ready to publish', hint: 'Every claim reviewed and a capability link, or a platform with a published component. Publishing puts it in front of users.', empty: 'Nothing is ready to publish.' },
  needs_review: { title: 'Needs review', hint: 'Claims waiting for a person to check them against their source.', empty: 'No claims are waiting for review.' },
  missing: { title: 'Missing something', hint: 'No claim, no capability link, or a platform none of whose components is published yet. Each row says what is missing.', empty: 'Nothing is missing a claim or a link.' },
  published: { title: 'Published', hint: 'In front of users. Edits since are marked as unpublished changes.', empty: 'Nothing is published yet.' },
  set_aside: { title: 'Set aside', hint: 'Drafts you decided not to publish. Kept out of review and the checks, never published, and not added again by searches. Bring one back at any time.', empty: 'Nothing is set aside.' },
  withdrawn: { title: 'Withdrawn', hint: 'Taken away from users, with a reason. Saved citations still read the old revision.', empty: 'Nothing has been withdrawn.' },
};

const plural = (count: number, word: string) => `${String(count)} ${word}${count === 1 ? '' : 's'}`;

/** One line under a product: what state it is in and, in words, what is missing. */
function rowText(product: CatalogueProductSummary, all: readonly CatalogueProductSummary[]): string {
  const group = productGroup(product);
  const links = product.capabilityCount + product.sharedCapabilityCount;
  if (group === 'set_aside' && product.setAside !== null) return `Set aside ${formatDay(product.setAside.at)}${product.setAside.byName === null ? '' : ` by ${product.setAside.byName}`}: ${product.setAside.reason}`;
  const parts: string[] = [];
  if (group === 'published' || group === 'withdrawn') parts.push(publicationLabelText(product.publication));
  if (product.claimsWaitingForReview > 0) parts.push(`${plural(product.claimsWaitingForReview, 'claim')} to review`);
  else if (product.claimCount > 0) parts.push(plural(product.claimCount, 'claim'));
  if (links > 0) parts.push(plural(links, 'link'));
  if (product.componentCount > 0) {
    const counts = componentGroupCounts(product.id, all);
    const words: [ProductGroup, string][] = [['published', 'published'], ['ready', 'ready'], ['needs_review', 'need review'], ['missing', 'missing something'], ['withdrawn', 'withdrawn']];
    parts.push(`components: ${words.filter(([key]) => (counts[key] ?? 0) > 0).map(([key, word]) => `${String(counts[key] ?? 0)} ${word}`).join(', ')}`);
  }
  parts.push(...missingParts(product));
  return parts.join(' · ');
}

/** Products with no capability link, apart from platforms (their components carry the links), with the way to get suggestions for them. */
function NoLinkNote({ rows }: { rows: readonly CatalogueProductSummary[] }) {
  const unlinked = rows.filter((product) => product.componentCount === 0 && product.capabilityCount + product.sharedCapabilityCount === 0 && product.claimCount > 0);
  if (unlinked.length === 0) return null;
  return (
    <p role="status" data-testid="no-link-note">
      {String(unlinked.length)} product{unlinked.length === 1 ? ' has' : 's have'} no capability link. <Link to="/platform-admin/catalogue/tools?open=set-products">Suggest links</Link> opens that tool. It reads each one’s claims and proposes capabilities, up to 30 products in one run. Nothing is linked until you accept it.
    </p>
  );
}

/**
 * `/platform-admin/catalogue` — the product library, grouped by what to do
 * next: publish, review, fill a gap, or nothing (published, withdrawn). A
 * filter picks the products that arrived one way on one day. Editing is on the
 * product's own route; this page only searches and links.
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

  const [cameFrom, setCameFrom] = useState('');
  const [opened, setOpened] = useState<Partial<Record<ProductGroup, boolean>>>({});
  const [showAll, setShowAll] = useState<Partial<Record<ProductGroup, boolean>>>({});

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
    && (term === '' || `${product.product} ${product.vendor} ${product.code}`.toLowerCase().includes(term))), [products, cameFrom, term]);
  const grouped = useMemo(() => {
    const out = new Map<ProductGroup, CatalogueProductSummary[]>(PRODUCT_GROUPS.map((group) => [group, []]));
    for (const product of filtered) out.get(productGroup(product))?.push(product);
    return out;
  }, [filtered]);
  const firstWithRows = PRODUCT_GROUPS.find((group) => (grouped.get(group)?.length ?? 0) > 0);
  const isOpen = (group: ProductGroup) => opened[group] ?? (term !== '' ? (grouped.get(group)?.length ?? 0) > 0 : group === firstWithRows);

  const nameById = useMemo(() => new Map(products.map((product) => [product.id, product.product])), [products]);
  const waiting = products.reduce((sum, product) => sum + product.claimsWaitingForReview, 0);

  if (loading) return <Loading />;

  return (
    <div className={styles.page} data-testid="catalogue-products-admin">
      {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.controls}>
        <label>Find a product <input value={search} onChange={(event) => { setSearch(event.target.value); }} placeholder="Name, vendor or code" /></label>
        <span>{String(filtered.length)} shown</span>
        <LinkButton variant="secondary" to="/platform-admin/catalogue/products/new">New product</LinkButton>
      </div>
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
      {waiting > 0 && (
        <p role="status">
          {String(waiting)} claim{waiting === 1 ? ' is' : 's are'} waiting for review. <Link to="/platform-admin/catalogue/review">Review them</Link>
        </p>
      )}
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
      <div className={styles.sections} aria-label="Products">
        {PRODUCT_GROUPS.map((group) => {
          const rows = grouped.get(group) ?? [];
          const shown = showAll[group] === true ? rows : rows.slice(0, PAGE);
          return (
            <ReviewSection
              key={group} id={`products-${group}`} title={GROUP_TEXT[group].title} hint={GROUP_TEXT[group].hint} count={rows.length}
              open={isOpen(group)} onToggle={(open) => { setOpened((current) => (current[group] === open ? current : { ...current, [group]: open })); }}
              emptyText={GROUP_TEXT[group].empty}
            >
              {group === 'ready' && <CataloguePublishBatch ready={rows} onDone={reload} />}
              {group === 'missing' && <NoLinkNote rows={rows} />}
              {rows.length > 0 && (
                <div className={styles.productList}>
                  {shown.map((product) => (
                    <Link key={product.id} to={`/platform-admin/catalogue/products/${product.id}`} className={styles.productRow}>
                      <span>
                        <strong>{product.product}</strong>{' '}
                        <small>{product.vendor} · {product.code}</small>
                        {product.componentCount > 0 && <small data-testid="platform-tag"> · platform with {String(product.componentCount)} component{product.componentCount === 1 ? '' : 's'}</small>}
                        {product.partOfProductId !== null && <small data-testid="component-tag"> · part of {nameById.get(product.partOfProductId) ?? 'a platform'}</small>}
                      </span>
                      <span>{rowText(product, products)}</span>
                    </Link>
                  ))}
                </div>
              )}
              {rows.length > shown.length && (
                <div className={styles.actions}>
                  <span>Showing {String(shown.length)} of {String(rows.length)}.</span>
                  <button type="button" onClick={() => { setShowAll((current) => ({ ...current, [group]: true })); }}>Show all {String(rows.length)}</button>
                </div>
              )}
            </ReviewSection>
          );
        })}
      </div>
    </div>
  );
}

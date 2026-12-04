import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { ClaimCheckRow, ClaimOrigin, ClaimWaitingForReview } from '../../contracts/catalogueAdmin';
import { claimCheckKey, claimCheckVerdictLabel } from '../../contracts/catalogueAdmin';
import { listClaimChecks, reviewProductClaims } from '../../db/catalogueAdmin';
import { aiResultOf, checkFor, filterClaims, selectionByProduct, type AiResult } from '../../tools/catalogueClaimReviewList';
import { webAddress } from '../../tools/webAddress';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import { claimDraftedText, formatDay } from './catalogueShared';
import styles from './CatalogueAdmin.module.css';
import { ExternalLink } from '../components/ExternalLink/ExternalLink';

const PAGE = 25;
const ORIGIN_LABEL: Record<ClaimOrigin, string> = { imported: 'loaded from a file', researcher: 'found by the Researcher', person: 'entered by a person' };

/** The site and page of an address, short enough to read and still say where it goes. */
function addressText(href: string): string {
  const url = new URL(href);
  return `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
}

function aiText(check: ClaimCheckRow | undefined): string {
  switch (aiResultOf(check)) {
    case 'not_checked': return 'AI check: not run on this claim yet.';
    case 'supported': return `AI check: ${claimCheckVerdictLabel('supported').toLowerCase()}, ${formatDay(check?.checkedAt ?? '')}.${check?.quote == null ? '' : ` The page says: “${check.quote}”.`}`;
    case 'could_not_confirm': return `AI check: ${claimCheckVerdictLabel(check?.verdict ?? 'cant_tell').toLowerCase()}, ${formatDay(check?.checkedAt ?? '')}.${check?.note == null ? '' : ` ${check.note}`}`;
  }
}

/**
 * Claims waiting for review as one flat list: each row shows the product, the full
 * statement, a clickable source, where it came from and what the AI check said,
 * so a person can check it and mark it reviewed without opening anything first.
 * Nothing is ticked at first, because reviewing is a judgement. The AI result is
 * only a filter: it never marks a claim reviewed. Each product is marked through
 * its guarded save, one by one, so a failure is named and the rest still go through.
 */
export function CatalogueClaimReviewList({ claims, total, onChanged }: { claims: readonly ClaimWaitingForReview[]; total: number; onChanged: () => Promise<void> }) {
  const [checks, setChecks] = useState<Map<string, ClaimCheckRow> | null>(null);
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<'' | ClaimOrigin>('');
  const [ai, setAi] = useState<'' | AiResult>('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<{ done: number; failed: { product: string; message: string }[] } | null>(null);

  // The AI results are extra information: if they cannot be read every claim shows as not checked.
  useEffect(() => {
    void listClaimChecks(supabase).then((rows) => { setChecks(new Map(rows.map((row) => [claimCheckKey(row), row]))); }, () => { setChecks(null); });
  }, []);

  const filtered = useMemo(() => filterClaims(claims, { query, origin, ai }, checks), [claims, query, origin, ai, checks]);
  const shown = filtered.slice(0, limit);
  const picked = filtered.filter((claim) => chosen.has(claim.claimId));
  const products = new Set(claims.map((claim) => claim.productId)).size;

  const toggle = (claimId: string, on: boolean) => {
    setChosen((current) => { const next = new Set(current); if (on) next.add(claimId); else next.delete(claimId); return next; });
  };

  const mark = async (ids: ReadonlySet<string>) => {
    setBusy(true); setResult(null); setConfirming(false);
    let done = 0;
    const failed: { product: string; message: string }[] = [];
    const groups = selectionByProduct(ids, claims);
    const all = groups.reduce((sum, group) => sum + group.claimIds.length, 0);
    try {
      for (const group of groups) {
        setProgress(`${String(done + failed.length + 1)} of ${String(all)}`);
        try { done += await reviewProductClaims(supabase, group.productId, group.claimIds); } catch (cause) { failed.push({ product: group.productName, message: errorText(cause) }); }
      }
    } finally {
      setBusy(false); setProgress('');
    }
    setResult({ done, failed });
    setChosen(new Set());
    await onChanged().catch(() => undefined);
  };

  return (
    <div data-testid="claim-review-list">
      {total > claims.length && <p role="status">Showing the first {String(claims.length)} of {String(total)} claims waiting. Review these and the rest will appear.</p>}
      {result !== null && (
        <div role="status" data-testid="review-result">
          <p>{result.done === 0 && result.failed.length === 0 ? 'Nothing changed: those claims were already reviewed or edited.' : `Marked ${String(result.done)} claim${result.done === 1 ? '' : 's'} as reviewed by you.`}</p>
          {result.failed.length > 0 && (
            <div role="alert" className={styles.error}>
              <p>These could not be marked:</p>
              <ul>{result.failed.map((row) => <li key={row.product}>{row.product}: {row.message}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      {claims.length > 0 && (
        <>
          <p data-testid="review-counts">
            {String(claims.length)} claim{claims.length === 1 ? '' : 's'} on {String(products)} product{products === 1 ? '' : 's'}:
            {' '}{(['imported', 'researcher', 'person'] as const)
              .map((key) => ({ key, count: claims.filter((claim) => claim.origin === key).length }))
              .filter((row) => row.count > 0).map((row) => `${String(row.count)} ${ORIGIN_LABEL[row.key]}`).join(', ')}.
          </p>
          <div className={styles.controls}>
            <label>Search products, vendors or statements
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }} />
            </label>
            <label>Where it came from
              <select value={origin} onChange={(event) => { setOrigin(event.target.value as '' | ClaimOrigin); setLimit(PAGE); }}>
                <option value="">All</option>
                {(['imported', 'researcher', 'person'] as const).map((key) => <option key={key} value={key}>{ORIGIN_LABEL[key]}</option>)}
              </select>
            </label>
            <label>AI check
              <select value={ai} onChange={(event) => { setAi(event.target.value as '' | AiResult); setLimit(PAGE); }}>
                <option value="">All</option>
                <option value="supported">Still supported</option>
                <option value="could_not_confirm">Could not confirm</option>
                <option value="not_checked">Not run</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <span>{String(filtered.length)} shown, {String(picked.length)} ticked.</span>
            <button type="button" onClick={() => { setChosen(new Set(filtered.map((claim) => claim.claimId))); }} disabled={busy || filtered.length === 0}>Tick all {String(filtered.length)} shown</button>
            <button type="button" onClick={() => { setChosen(new Set()); }} disabled={busy || chosen.size === 0}>Clear</button>
            <button type="button" onClick={() => { setConfirming(true); }} disabled={busy || picked.length === 0} data-testid="mark-selected">{busy ? `Marking ${progress}…` : `Mark ${String(picked.length)} selected as reviewed by me`}</button>
          </div>
          {confirming && (
            <div className={styles.panel} role="group" aria-label="Confirm review" data-testid="confirm-review">
              <p>You are confirming that you have checked these {String(picked.length)} claim{picked.length === 1 ? '' : 's'} against their sources. Your name and today’s date are recorded on each.</p>
              <div className={styles.actions}>
                <button type="button" onClick={() => { void mark(new Set(picked.map((claim) => claim.claimId))); }}>Mark {String(picked.length)} as reviewed</button>
                <button type="button" onClick={() => { setConfirming(false); }}>Cancel</button>
              </div>
            </div>
          )}
        </>
      )}
      <div className={styles.queue}>
        {shown.map((claim) => {
          const href = webAddress(claim.sourceUrl);
          return (
            <div key={claim.claimId} className={styles.queueProduct} data-testid="review-claim">
              <header>
                <h3><Link to={`/platform-admin/catalogue/products/${claim.productId}`}>{claim.productName}</Link> <small>{claim.vendor} · {claim.kind.replaceAll('_', ' ')}</small></h3>
              </header>
              <label className={styles.checkLine}>
                <input type="checkbox" checked={chosen.has(claim.claimId)} onChange={(event) => { toggle(claim.claimId, event.target.checked); }} disabled={busy} aria-label={`Select the claim: ${claim.statement.slice(0, 60)}`} />
                <span>{claim.statement}</span>
              </label>
              <small>
                Source: {href === null ? claim.sourceUrl : <ExternalLink href={href}>{addressText(href)} ↗</ExternalLink>} · dated {claim.sourceDate} · {claimDraftedText(claim.origin, claim.draftedByName, claim.draftedAt)}
              </small>
              <small data-testid="review-claim-ai">{aiText(checkFor(claim, checks))}</small>
              <div className={styles.actions}>
                <button type="button" onClick={() => { void mark(new Set([claim.claimId])); }} disabled={busy}>Mark reviewed by me</button>
              </div>
            </div>
          );
        })}
        {claims.length > 0 && filtered.length === 0 && <p>No claim matches those filters.</p>}
        {filtered.length > shown.length && (
          <div className={styles.actions}>
            <span>Showing {String(shown.length)} of {String(filtered.length)}.</span>
            <button type="button" onClick={() => { setLimit((current) => current + PAGE); }}>Show {String(Math.min(PAGE, filtered.length - shown.length))} more</button>
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import type { CatalogueProductSummary } from '../../contracts/catalogueAdmin';
import { setAsideCatalogueProduct } from '../../db/catalogueAdmin';
import { productGroup } from '../../tools/catalogueProductGroups';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import styles from './CatalogueAdmin.module.css';

/**
 * Set aside every draft that arrived one way on one day ("Imported 26 Nov"),
 * with one reason recorded on each. Untick any to keep. Published and
 * already-set-aside products are not offered: withdraw a published one from its
 * own page. Each is set aside one by one through the guarded save, so a failure
 * is named and the rest still go through; nothing is deleted.
 */
export interface SetAsideBatchResult { done: number; failed: { product: string; message: string }[] }

/**
 * `result` and `onResult` are held by the page, not here: once every draft has been set aside the list no longer has anything to offer, the page stops showing the batch, and the confirmation (and any failure) must still be there to read.
 */
export function CatalogueSetAsideBatch({ label, products, result, onResult, onDone }: { label: string; products: readonly CatalogueProductSummary[]; result: SetAsideBatchResult | null; onResult: (result: SetAsideBatchResult | null) => void; onDone: () => void }) {
  const drafts = useMemo(() => products.filter((product) => product.publication === 'not_published' && product.setAside === null && productGroup(product) !== 'set_aside'), [products]);
  const [open, setOpen] = useState(false);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const chosen = drafts.filter((product) => !kept.has(product.id));

  const run = async () => {
    setBusy(true); setError(''); onResult(null);
    let done = 0;
    const failed: { product: string; message: string }[] = [];
    try {
      for (const [index, product] of chosen.entries()) {
        setProgress(`${String(index + 1)} of ${String(chosen.length)}`);
        try {
          await setAsideCatalogueProduct(supabase, product.id, reason.trim());
          done += 1;
        } catch (cause) {
          failed.push({ product: product.product, message: errorText(cause) });
        }
      }
    } finally {
      setBusy(false); setProgress('');
    }
    onResult({ done, failed });
    setOpen(false); setReason('');
    onDone();
  };

  return (
    <section className={styles.panel} aria-label={`Set aside ${label}`} data-testid="set-aside-batch">
      <strong>{label.charAt(0).toUpperCase() + label.slice(1)}: {String(products.length)} product{products.length === 1 ? '' : 's'}, {String(drafts.length)} draft{drafts.length === 1 ? '' : 's'} that could be set aside</strong>
      {result !== null && (
        <div role="status" data-testid="set-aside-result">
          <p>Set aside {String(result.done)} draft{result.done === 1 ? '' : 's'}. They are in the Set aside block; bring any back from its page.</p>
          {result.failed.length > 0 && (
            <div role="alert" className={styles.error}>
              <p>These could not be set aside:</p>
              <ul>{result.failed.map((row) => <li key={row.product}>{row.product}: {row.message}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
      {!open && drafts.length > 0 && (
        <div className={styles.actions}>
          <button type="button" onClick={() => { setOpen(true); setKept(new Set()); onResult(null); }}>Set aside drafts from {label}…</button>
        </div>
      )}
      {open && (
        <div data-testid="set-aside-form">
          <p>Untick any you want to keep. Published products are not offered: withdraw those from their own page.</p>
          <ul className={styles.scroll}>
            {drafts.map((product) => (
              <li key={product.id}>
                <label>
                  <input
                    type="checkbox" checked={!kept.has(product.id)} disabled={busy}
                    onChange={(event) => { setKept((current) => { const next = new Set(current); if (event.target.checked) next.delete(product.id); else next.add(product.id); return next; }); }}
                  />
                  {' '}{product.product} <small>({product.vendor})</small>
                </label>
              </li>
            ))}
          </ul>
          <div className={styles.fields}>
            <label>
              Reason (recorded on each one)
              <input value={reason} maxLength={300} disabled={busy} onChange={(event) => { setReason(event.target.value); }} placeholder="Not needed for the electricity demo" />
            </label>
          </div>
          <p>A set-aside draft leaves the list and the review queue, is never published, and is not added again by searches. Your name and today’s date are recorded on each.</p>
          <div className={styles.actions}>
            <button type="button" onClick={() => { void run(); }} disabled={busy || reason.trim() === '' || chosen.length === 0}>{busy ? `Setting aside ${progress}…` : `Set aside ${String(chosen.length)} draft${chosen.length === 1 ? '' : 's'}`}</button>
            <button type="button" onClick={() => { setOpen(false); }} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

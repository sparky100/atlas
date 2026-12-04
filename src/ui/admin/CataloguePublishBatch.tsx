import { useState } from 'react';
import type { CatalogueProductSummary } from '../../contracts/catalogueAdmin';
import { publishCatalogueProduct } from '../../db/catalogueAdmin';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import styles from './CatalogueAdmin.module.css';

/**
 * Publish several products that are already "Ready to publish" in one go.
 * Everything is ticked at first; untick any to hold back. Each product is
 * published one by one through the same guarded save as the product page, so
 * every server check still applies, a refusal is named, and the rest go
 * through. The batch never marks a claim reviewed: only ready products are
 * offered. A person confirms first, because publishing puts products in front
 * of users and records who approved them.
 */
export function CataloguePublishBatch({ ready, onDone }: { ready: readonly CatalogueProductSummary[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<{ done: number; failed: { product: string; message: string }[] } | null>(null);
  const chosen = ready.filter((product) => !held.has(product.id));

  const run = async () => {
    setBusy(true); setResult(null);
    let done = 0;
    const failed: { product: string; message: string }[] = [];
    try {
      for (const [index, product] of chosen.entries()) {
        setProgress(`${String(index + 1)} of ${String(chosen.length)}`);
        try {
          await publishCatalogueProduct(supabase, product.id);
          done += 1;
        } catch (cause) {
          failed.push({ product: product.product, message: errorText(cause) });
        }
      }
    } finally {
      setBusy(false); setProgress('');
    }
    setResult({ done, failed });
    setOpen(false);
    onDone();
  };

  const resultBlock = result !== null && (
    <div role="status" data-testid="publish-batch-result">
      <p>Published {String(result.done)}. Approved by you today.</p>
      {result.failed.length > 0 && (
        <div role="alert" className={styles.error}>
          <p>{String(result.failed.length)} could not be published:</p>
          <ul>{result.failed.map((row) => <li key={row.product}>{row.product}: {row.message}</li>)}</ul>
        </div>
      )}
    </div>
  );

  if (ready.length === 0) return resultBlock || null;
  return (
    <div className={styles.panel} data-testid="publish-batch">
      {resultBlock}
      {!open && (
        <div className={styles.actions}>
          <button type="button" onClick={() => { setOpen(true); setHeld(new Set()); setResult(null); }}>Publish {String(ready.length)} ready product{ready.length === 1 ? '' : 's'}…</button>
        </div>
      )}
      {open && (
        <div data-testid="publish-batch-form">
          <p>Untick any you want to hold back.</p>
          <div className={styles.actions}>
            <button type="button" disabled={busy} onClick={() => { setHeld(new Set()); }}>Select all</button>
            <button type="button" disabled={busy} onClick={() => { setHeld(new Set(ready.map((product) => product.id))); }}>Select none</button>
          </div>
          <ul className={styles.scroll}>
            {ready.map((product) => (
              <li key={product.id}>
                <label>
                  <input
                    type="checkbox" checked={!held.has(product.id)} disabled={busy}
                    onChange={(event) => { setHeld((current) => { const next = new Set(current); if (event.target.checked) next.delete(product.id); else next.add(product.id); return next; }); }}
                  />
                  {' '}{product.product} <small>({product.vendor})</small>
                </label>
              </li>
            ))}
          </ul>
          <p>Publishing puts {String(chosen.length)} product{chosen.length === 1 ? '' : 's'} in front of users. Your name and today’s date are recorded as the approver on each.</p>
          <div className={styles.actions}>
            <button type="button" onClick={() => { void run(); }} disabled={busy || chosen.length === 0}>{busy ? `Publishing ${progress}…` : `Publish ${String(chosen.length)}`}</button>
            <button type="button" onClick={() => { setOpen(false); }} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

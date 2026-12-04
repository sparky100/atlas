import { useEffect, useMemo, useRef, useState } from 'react';
import {
  acceptGeneralLinks, acceptLinkProposals, finishCheckRun, listCapabilitySetItems, listCapabilitySets, listGeneralCapabilities,
  listLinkProposalInputs, listProductsWithNoLink, rejectLinkProposals, startCheckRun, suggestLinksForProduct,
} from '../../db/catalogueAdmin';
import { SUGGEST_MAX_PRODUCTS } from '../../tools/catalogueSuggestLinks';
import { buildPool, chunkPool, currentSectorSets, GENERAL_SECTOR, supportRequest, suggestionsToSupportProposals, wasTurnedDown, type SupportCapability, type SupportProposal } from '../../tools/catalogueSupports';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import styles from './CatalogueAdmin.module.css';

interface Plan { products: Awaited<ReturnType<typeof listProductsWithNoLink>>; chunks: SupportCapability[][]; poolSize: number; sets: number; rejected: Awaited<ReturnType<typeof listLinkProposalInputs>>['rejected'] }

/**
 * "Find what these support": for products with no capability link, the AI reads
 * each product's own summary and claims and compares them with every published
 * capability set at once (every sector's current set and the general
 * capabilities), proposing up to three capabilities per group of sets, each
 * labelled with its set and the words it relied on. Only the product's name,
 * vendor, summary and claim sentences, and the capabilities' names and
 * definitions, are sent. Nothing is linked until a person ticks and accepts;
 * a rejection needs a reason and is never proposed again. Marked as the
 * Researcher's (rule A1). A run can be stopped.
 */
export function CatalogueFindSupports({ candidates, onChanged, autoRun = false }: { candidates: readonly { id: string }[]; onChanged: () => void; autoRun?: boolean }) {
  const [planState, setPlan] = useState<Plan | null>(null);
  const plan = planState;
  const [preparing, setPreparing] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [proposals, setProposals] = useState<SupportProposal[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const stopRequested = useRef(false);
  // Read through a function so the compiler does not assume the flag stayed false while the run was awaiting the network.
  const stopped = () => stopRequested.current;

  const wanted = useMemo(() => new Set(candidates.map((product) => product.id)), [candidates]);

  /** Reads every published set, once, and says what a run would cover before anything is sent. */
  const buildPlan = async (): Promise<Plan | null> => {
    setPreparing(true); setError(''); setNotice(''); setSummary('');
    try {
      const [allSets, general, none, inputs] = await Promise.all([listCapabilitySets(supabase), listGeneralCapabilities(supabase), listProductsWithNoLink(supabase), listLinkProposalInputs(supabase)]);
      const sectorSets = currentSectorSets(allSets);
      const withItems = await Promise.all(sectorSets.map(async (set) => ({ set, items: await listCapabilitySetItems(supabase, set.id) })));
      const generalMapId = allSets.find((set) => set.status === 'published' && set.sector === GENERAL_SECTOR)?.id ?? null;
      const pool = buildPool({ sectorSets: withItems, general, generalMapId });
      const products = none.filter((product) => wanted.has(product.id)).slice(0, SUGGEST_MAX_PRODUCTS);
      if (pool.length === 0) throw new Error('There are no published capability sets to compare with.');
      if (products.length === 0) throw new Error('None of these products can be suggested for: each needs to be unlinked, not set aside and not a platform.');
      return { products, chunks: chunkPool(pool), poolSize: pool.length, sets: sectorSets.length + (generalMapId === null ? 0 : 1), rejected: inputs.rejected };
    } catch (cause) {
      setError(errorText(cause));
      return null;
    } finally {
      setPreparing(false);
    }
  };
  const prepare = async () => { setPlan(await buildPlan()); };

  const run = async (given?: Plan) => {
    const plan = given ?? planState;
    if (plan === null) return;
    stopRequested.current = false;
    setRunning(true); setError(''); setNotice(''); setSummary('');
    const runId = await startCheckRun(supabase, 'suggest_links').catch(() => null);
    const tokens = { input: 0, output: 0 };
    const found: SupportProposal[] = [];
    let withSuggestion = 0;
    let done = 0;
    let status = 'finished' as 'finished' | 'stopped' | 'failed';
    let note: string | null = null;
    try {
      for (const [index, product] of plan.products.entries()) {
        if (stopped()) { status = 'stopped'; break; }
        let any = false;
        for (const [at, chunk] of plan.chunks.entries()) {
          if (stopped()) { status = 'stopped'; break; }
          setProgress(`Product ${String(index + 1)} of ${String(plan.products.length)}: ${product.product}, group ${String(at + 1)} of ${String(plan.chunks.length)}… ${String(found.length)} suggested so far`);
          try {
            const result = await suggestLinksForProduct(supabase, supportRequest(product, chunk));
            tokens.input += result.inputTokens; tokens.output += result.outputTokens;
            for (const proposal of suggestionsToSupportProposals(product, chunk, result.suggestions)) {
              if (wasTurnedDown(product.id, proposal.capability, plan.rejected) || found.some((row) => row.key === proposal.key)) continue;
              found.push(proposal); any = true;
            }
          } catch (cause) {
            const message = errorText(cause);
            if (message.includes('no platform AI key')) { status = 'failed'; note = message; break; }
          }
        }
        if (status === 'failed') break;
        if (any) withSuggestion += 1;
        done += 1;
      }
      if (status === 'stopped') note = `Stopped after ${String(done)} of ${String(plan.products.length)} products.`;
      else note ??= `Read ${String(done)} product${done === 1 ? '' : 's'}.`;
      setProposals((current) => [...current, ...found.filter((row) => !current.some((existing) => existing.key === row.key))]);
      setSummary(`${note} ${String(found.length)} capabilit${found.length === 1 ? 'y' : 'ies'} suggested for ${String(withSuggestion)} product${withSuggestion === 1 ? '' : 's'}; the others had nothing in their own text that matched. Nothing is linked until you accept it.`);
      if (status === 'failed') setError(`${note} Suggestions made so far are listed below.`);
    } catch (cause) {
      status = 'failed'; note = errorText(cause);
      setError(`${note} Suggestions made so far are listed below.`);
    } finally {
      if (runId !== null) await finishCheckRun(supabase, runId, { status, linksChecked: 0, claimsChecked: 0, flagged: 0, searches: 0, productsFound: found.length, tokens, note }).catch(() => undefined);
      setRunning(false); setProgress(''); setPlan(null);
    }
  };

  // After the Researcher adds drafts the check starts by itself, once for this batch (the page remounts this for a new batch): the run still shows its progress and can be stopped.
  useEffect(() => {
    if (!autoRun) return undefined;
    const timer = window.setTimeout(() => { void buildPlan().then((built) => { if (built !== null) return run(built); return undefined; }); }, 0);
    return () => { window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- starts once when this batch is shown
  }, []);

  const chosen = proposals.filter((row) => picked.has(row.key));
  const toggle = (key: string, on: boolean) => { setPicked((current) => { const next = new Set(current); if (on) next.add(key); else next.delete(key); return next; }); };
  const groups = useMemo(() => {
    const byProduct = new Map<string, { product: string; vendor: string; rows: SupportProposal[] }>();
    for (const row of proposals) {
      const group = byProduct.get(row.proposal.productId) ?? { product: row.proposal.product, vendor: row.proposal.vendor, rows: [] };
      group.rows.push(row);
      byProduct.set(row.proposal.productId, group);
    }
    return [...byProduct.entries()];
  }, [proposals]);

  const accept = async () => {
    if (chosen.length === 0) return;
    setBusy(true); setError(''); setNotice('');
    const accepted = new Set<string>();
    const failed: { product: string; message: string }[] = [];
    try {
      const sector = chosen.filter((row) => row.capability.kind === 'sector');
      for (const mapId of new Set(sector.map((row) => row.capability.mapId))) {
        const rows = sector.filter((row) => row.capability.mapId === mapId);
        const result = await acceptLinkProposals(supabase, mapId, rows.map((row) => row.proposal));
        for (const row of rows) if (result.accepted.includes(`${row.proposal.productId}\u0000${row.proposal.code}`)) accepted.add(row.key);
        failed.push(...result.failed);
      }
      const general = chosen.filter((row) => row.capability.kind === 'general' && row.capability.capabilityId !== null);
      if (general.length > 0) {
        const result = await acceptGeneralLinks(supabase, general.map((row) => ({ productId: row.proposal.productId, product: row.proposal.product, capabilityId: row.capability.capabilityId ?? '', howItSupports: row.proposal.howItSupports })));
        for (const row of general) if (result.accepted.some((link) => link.productId === row.proposal.productId && link.capabilityId === row.capability.capabilityId)) accepted.add(row.key);
        failed.push(...result.failed);
      }
      setProposals((current) => current.filter((row) => !accepted.has(row.key)));
      setPicked(new Set());
      setNotice(`${String(accepted.size)} link${accepted.size === 1 ? '' : 's'} accepted and added to the products as edits. Published products show “published, with changes” until you republish them.${failed.length > 0 ? ` ${failed.map((row) => `${row.product}: ${row.message}`).join(' ')}` : ''}`);
      onChanged();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (chosen.length === 0) return;
    setBusy(true); setError(''); setNotice('');
    try {
      for (const mapId of new Set(chosen.map((row) => row.capability.mapId))) {
        await rejectLinkProposals(supabase, mapId, chosen.filter((row) => row.capability.mapId === mapId).map((row) => row.proposal), reason);
      }
      setProposals((current) => current.filter((row) => !chosen.some((gone) => gone.key === row.key)));
      setPicked(new Set()); setReason('');
      setNotice(`${String(chosen.length)} capabilit${chosen.length === 1 ? 'y' : 'ies'} rejected. They will not be proposed for those products again.`);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  // Stay on screen while there is something to say: the last accept or reject empties the list and its own result must not vanish with it.
  if (candidates.length === 0 && proposals.length === 0 && notice === '' && summary === '' && error === '') return null;
  const calls = plan === null ? 0 : plan.products.length * plan.chunks.length;
  return (
    <div data-testid="find-supports">
      {candidates.length > 0 && plan === null && !running && (
        <div className={styles.actions}>
          <button type="button" onClick={() => { void prepare(); }} disabled={preparing || busy} data-testid="find-supports-start">
            {preparing ? 'Reading the capability sets…' : `Find what ${String(Math.min(candidates.length, SUGGEST_MAX_PRODUCTS))} of these support`}
          </button>
          <small>The AI compares each product’s own text with every published capability set. Up to {String(SUGGEST_MAX_PRODUCTS)} products per run. Nothing is linked until you accept it.</small>
        </div>
      )}
      {plan !== null && !running && (
        <div className={styles.panel} role="group" aria-label="Confirm" data-testid="find-supports-confirm">
          <p>
            This reads {String(plan.products.length)} product{plan.products.length === 1 ? '' : 's'} against {String(plan.poolSize)} capabilities in {String(plan.sets)} set{plan.sets === 1 ? '' : 's'}: {String(calls)} AI call{calls === 1 ? '' : 's'}.
            Only each product’s name, vendor, summary and claim sentences, and the capabilities’ names and definitions, are sent. No web search, nothing about any organisation.
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={() => { void run(); }}>Start</button>
            <button type="button" onClick={() => { setPlan(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {running && (
        <div className={styles.actions} role="status" data-testid="find-supports-progress">
          <span>{progress}</span>
          <button type="button" onClick={() => { stopRequested.current = true; }}>Stop</button>
        </div>
      )}
      {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
      {summary !== '' && <p role="status" data-testid="find-supports-result">{summary}</p>}
      {notice !== '' && <p role="status">{notice}</p>}
      {proposals.length > 0 && (
        <div data-testid="find-supports-proposals">
          <p><small>Suggested by the Researcher (AI). Nothing is saved until you accept it.</small></p>
          <div className={styles.actions}>
            <span>{String(proposals.length)} suggested, {String(chosen.length)} ticked.</span>
            <button type="button" onClick={() => { setPicked(new Set(proposals.map((row) => row.key))); }} disabled={busy}>Tick all</button>
            <button type="button" onClick={() => { setPicked(new Set()); }} disabled={busy || picked.size === 0}>Clear</button>
            <button type="button" onClick={() => { void accept(); }} disabled={busy || chosen.length === 0}>Accept {String(chosen.length)} selected</button>
          </div>
          <div className={styles.actions}>
            <label>Why reject them (needed to reject)
              <input type="text" value={reason} onChange={(event) => { setReason(event.target.value); }} maxLength={300} disabled={busy} />
            </label>
            <button type="button" onClick={() => { void reject(); }} disabled={busy || chosen.length === 0 || reason.trim() === ''}>Reject {String(chosen.length)} selected</button>
          </div>
          <div className={styles.queue}>
            {groups.map(([productId, group]) => (
              <div key={productId} className={styles.queueProduct}>
                <header><h3>{group.product} <small>{group.vendor}</small></h3></header>
                {group.rows.map((row) => (
                  <label key={row.key} className={styles.checkLine}>
                    <input type="checkbox" checked={picked.has(row.key)} onChange={(event) => { toggle(row.key, event.target.checked); }} disabled={busy} aria-label={`${group.product} supports ${row.capability.name}`} />
                    <span>
                      <strong>{row.capability.name}</strong> <small>({row.capability.setLabel})</small>
                      <br /><small>{row.proposal.why}</small>
                    </span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

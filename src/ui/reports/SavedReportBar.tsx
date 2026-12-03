/**
 * ADR-027 (F14 step 4): "Saved reports" strip for a page that can be saved
 * as a report (Elements, Portfolio). Lists the reports for this page's
 * source, opens one into the page's own controls, and saves the page's
 * current filters and sort as a new private report (or an organisation one,
 * for an owner or architect). It stores a question, never rows (rule 2).
 *
 * The page owns the mapping between its state and a spec
 * (`elementsReport.ts`, `portfolioReport.ts`); this component only moves
 * specs to and from the database.
 */
import { useEffect, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { parseReportSpec, type ReportSource, type ReportSpec } from '../../contracts/reportSpec';
import { createSavedReport, listSavedReports, updateSavedReport } from '../../db/reports';
import type { MemberRole, SavedReportRow } from '../../db/types';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { reportError } from '../errors/errorBannerStore';
import { canCreateChangeBranch } from '../orgs/roleGates';
import { supabase } from '../supabaseClient';
import { canEditReport } from './reportAccess';
import { applyShape, shapeOfSpec, withoutShape } from './reportShape';
import styles from './SavedReportBar.module.css';

/** What the page shows about the view just chosen: its title, what it contains and what an empty answer means. */
export interface ViewInfo {
  key: string;
  name: string;
  description: string;
  whenEmpty: string;
}

/** A ready-made view (defined in code, nothing stored) offered as a button. */
export interface ReadyView extends ViewInfo {
  spec: ReportSpec;
}

export interface ReadyViewGroup {
  label: string;
  views: readonly ReadyView[];
}

export type CurrentSpec = { ok: true; spec: ReportSpec } | { ok: false; reason: string };

export interface SavedReportBarProps {
  source: ReportSource;
  modelId: UUID;
  orgId: UUID;
  userId: UUID | null;
  role: MemberRole | null;
  /** The page's current state as a report, or why it cannot be one. */
  current: CurrentSpec;
  /** Applies a saved spec to the page. Returns a plain reason if the page cannot show it, else `null`. */
  onOpen: (spec: ReportSpec, view?: ViewInfo) => string | null;
  /**
   * Buttons mode (the Portfolio page): ready-made views and the saved reports `offered` picks are shown as grouped
   * buttons that apply at once, with no separate Open. Omitted = the plain list and Open (Elements).
   */
  viewGroups?: readonly ReadyViewGroup[];
  /** Buttons mode: which saved reports to offer (and their specs). */
  offered?: (reports: readonly SavedReportRow[]) => { row: SavedReportRow; spec: ReportSpec }[];
  /** Buttons mode: the view the page is showing now (`ready:<key>` or `saved:<id>`); the page owns it so "Show all" can clear it. */
  activeKey?: string | null;
}

export function SavedReportBar({ source, modelId, orgId, userId, role, current, onOpen, viewGroups, offered, activeKey = null }: SavedReportBarProps) {
  const [reports, setReports] = useState<SavedReportRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  /** The report last opened into the page, so its filters can be saved back to it (keeping its chart settings). */
  const [openedId, setOpenedId] = useState<UUID | null>(null);
  const buttons = viewGroups !== undefined;

  const canSave = userId !== null && canCreateChangeBranch(role);
  const canShare = role === 'owner' || role === 'architect';

  useEffect(() => {
    if (!modelId) return undefined;
    let cancelled = false;
    listSavedReports(supabase, modelId)
      .then((all) => {
        if (!cancelled) setReports(all);
      })
      .catch((e: unknown) => {
        reportError("Couldn't load saved reports.", e);
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, reloadToken]);

  const ofThisPage = reports.filter((r) => {
    const parsed = parseReportSpec(r.spec);
    return !parsed.ok || parsed.spec.source === source;
  });

  function open(): void {
    const report = reports.find((r) => r.id === selectedId);
    if (!report) return;
    const parsed = parseReportSpec(report.spec);
    if (!parsed.ok) {
      setMessage(parsed.error);
      return;
    }
    // The page shows only the question (filters, columns, sort); a chart or row limit is set aside here and kept on "Save changes".
    const refused = onOpen(withoutShape(parsed.spec));
    setMessage(refused);
    setOpenedId(refused === null ? report.id : null);
  }

  const savedOffered = buttons && offered ? offered(reports) : [];

  /** Buttons mode: one click applies the view and says plainly if the page cannot show it. */
  function choose(spec: ReportSpec, info: ViewInfo): void {
    setMessage(onOpen(withoutShape(spec), info));
  }

  const currentOpenedId = buttons ? (activeKey?.startsWith('saved:') === true ? activeKey.slice('saved:'.length) : null) : openedId;
  const opened = reports.find((r) => r.id === currentOpenedId) ?? null;
  const openedSpec = opened === null ? null : parseReportSpec(opened.spec);
  const canUpdateOpened = opened !== null && openedSpec !== null && openedSpec.ok && canEditReport(opened, userId, role);

  async function saveChanges(): Promise<void> {
    if (!current.ok || opened === null || !openedSpec?.ok) return;
    const merged = applyShape(current.spec, shapeOfSpec(openedSpec.spec));
    if (!merged.ok) {
      setMessage(merged.reason);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await updateSavedReport(supabase, opened.id, { spec: merged.spec });
      setMessage(`Saved changes to “${opened.name}”.`);
      setReloadToken((t) => t + 1);
    } catch (e: unknown) {
      reportError("Couldn't save changes to the report.", e);
      setMessage(e instanceof Error ? e.message : "Couldn't save changes to the report.");
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    if (!current.ok || userId === null) return;
    setBusy(true);
    setMessage(null);
    try {
      const created = await createSavedReport(supabase, {
        id: crypto.randomUUID(),
        orgId,
        modelId,
        name: name.trim(),
        spec: current.spec,
        visibility: canShare && shared ? 'organisation' : 'private',
        createdBy: userId,
      });
      setSaving(false);
      setName('');
      setShared(false);
      setSelectedId(created.id);
      setMessage(`Saved “${created.name}”.`);
      setReloadToken((t) => t + 1);
    } catch (e: unknown) {
      reportError("Couldn't save the report.", e);
      setMessage(e instanceof Error ? e.message : "Couldn't save the report.");
    } finally {
      setBusy(false);
    }
  }

  if (!buttons && !canSave && ofThisPage.length === 0) return null;

  return (
    <div className={styles.bar}>
      {buttons && (
        <div className={styles.views}>
          {viewGroups.map((group) => (
            <div key={group.label} className={styles.group} role="group" aria-label={group.label}>
              <h3 className={styles.groupLabel}>{group.label}</h3>
              <div className={styles.chips}>
                {group.views.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    className={[styles.chip, activeKey === `ready:${v.key}` ? styles.chipOn : ''].filter(Boolean).join(' ')}
                    aria-pressed={activeKey === `ready:${v.key}`}
                    onClick={() => {
                      choose(v.spec, { key: `ready:${v.key}`, name: v.name, description: v.description, whenEmpty: v.whenEmpty });
                    }}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {savedOffered.length > 0 && (
            <div className={styles.group} role="group" aria-label="Saved by your team">
              <h3 className={styles.groupLabel}>Saved by your team</h3>
              <div className={styles.chips}>
                {savedOffered.map(({ row, spec }) => (
                  <button
                    key={row.id}
                    type="button"
                    className={[styles.chip, activeKey === `saved:${row.id}` ? styles.chipOn : ''].filter(Boolean).join(' ')}
                    aria-pressed={activeKey === `saved:${row.id}`}
                    title={row.visibility === 'organisation' ? 'Shared with everyone in your organisation' : 'Only you can see this report'}
                    onClick={() => {
                      choose(spec, { key: `saved:${row.id}`, name: row.name, description: row.description.trim() === '' ? 'A report saved by your team.' : row.description, whenEmpty: 'No application matches this report.' });
                    }}
                  >
                    {row.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {!buttons && ofThisPage.length > 0 && (
        <div className={styles.row}>
          <label className={styles.field}>
            <span>Saved reports</span>
            <select
              className={styles.select}
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setMessage(null);
              }}
            >
              <option value="">Choose a report…</option>
              {ofThisPage.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.visibility === 'organisation' ? ' (shared)' : ''}
                </option>
              ))}
            </select>
          </label>
          <Button disabled={selectedId === ''} onClick={open}>
            Open
          </Button>
          {canUpdateOpened && (
            <Button variant="primary" disabled={busy || !current.ok} onClick={() => void saveChanges()}>
              Save changes to “{opened.name}”
            </Button>
          )}
        </div>
      )}
      {canSave && !saving && (
        <Button
          variant="ghost"
          onClick={() => {
            setSaving(true);
            setMessage(null);
          }}
        >
          Save as report…
        </Button>
      )}
      {canSave && saving && (
        <form
          className={styles.row}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className={styles.field}>
            <span>Report name</span>
            <input
              className={styles.input}
              value={name}
              maxLength={120}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          </label>
          {canShare && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => {
                  setShared(e.target.checked);
                }}
              />
              <span>Share with the organisation</span>
            </label>
          )}
          <Button variant="primary" type="submit" disabled={busy || name.trim() === '' || !current.ok}>
            Save
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setSaving(false);
            }}
          >
            Cancel
          </Button>
          {!current.ok && (
            <Text as="p" size="sm" tone="muted">
              {current.reason}
            </Text>
          )}
        </form>
      )}
      {message !== null && (
        <div role="status">
          <Text as="p" size="sm" tone="muted">
            {message}
          </Text>
        </div>
      )}
    </div>
  );
}

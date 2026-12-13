import { useMemo, useState, type ReactNode } from 'react';
import type { UUID } from '../../contracts/delta';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { countAnnualRunCosts } from '../elements/annualRunCost';
import { useIsNarrowViewport } from '../landscape/useIsNarrowViewport';
import type { AnnualRunCost } from '../../contracts/delta';
import type { ChartFit } from './portfolioChartModel';
import { PortfolioCards } from './PortfolioCards';
import { PortfolioChart } from './PortfolioChart';
import { PortfolioQuadrant } from './PortfolioQuadrant';
import type { QuadrantItem } from './portfolioQuadrantModel';
import { ExportViewButtons } from '../components/ExportViewButtons/ExportViewButtons';
import { portfolioExportPlan, portfolioExportTable } from '../exports/portfolioExport';
import type { ExportStamp } from '../exports/viewExport';
import { DEFAULT_PORTFOLIO_FILTERS, filterPortfolioRows, type PortfolioFilters } from './portfolioFilter';
import { DEFAULT_PORTFOLIO_SORT_DIRECTION, DEFAULT_PORTFOLIO_SORT_KEY, sortPortfolioRows, type PortfolioSortKey } from './portfolioSort';
import { DEFAULT_PORTFOLIO_LIFECYCLE_STATES, portfolioLifecycleCounts, visiblePortfolioRows, type PortfolioLifecycleState } from './portfolioVisibility';
import { PortfolioTable } from './PortfolioTable';
import { PortfolioToolbar, type PortfolioViewMode } from './PortfolioToolbar';
import type { PortfolioData } from './usePortfolio';
import { SavedReportBar, type ReadyViewGroup, type ViewInfo } from '../reports/SavedReportBar';
import { PORTFOLIO_VIEW_GROUP_LABEL, offeredSavedReports, portfolioViewSpec, portfolioViewsFor } from './portfolioViews';
import { PortfolioViewStrip } from './PortfolioViewStrip';
import { DEFAULT_PORTFOLIO_REPORT_STATE, portfolioStateToSpec, specToPortfolioState } from '../reports/portfolioReport';
import type { MemberRole } from '../../db/types';
import styles from './PortfolioView.module.css';

export interface PortfolioViewProps {
  data: PortfolioData;
  elementHref: (elementId: UUID) => string;
  /** F13 step 1: the export stamp's model and state; the export is offered only when given. */
  exportStamp?: Omit<ExportStamp, 'viewLabel'> | undefined;
  /** F14: who is looking, so the saved-reports strip can offer Save. Omitted = no strip. */
  savedReports?: { modelId: UUID; orgId: UUID; userId: UUID | null; role: MemberRole | null } | undefined;
  /** The "+ Add application" button (and the panel it opens), shown at the end of the top row; omitted for someone who cannot add. */
  addSlot?: ReactNode;
}

/** Same breakpoint every other table/canvas → mobile-card swap in this app uses (`ElementBrowseTable.tsx`, `ValueStreamsPage.tsx`). */
const MOBILE_BREAKPOINT_PX = 768;

/**
 * The Portfolio view's own chrome: toolbar (sort/filter/containers toggle),
 * the "not entered" count banner (task item 3 — computed over whichever
 * rows the containers toggle currently makes visible, before the facet
 * filters below it narrow further, so the count reads as "this is the
 * picture you're browsing," not something that shifts with every filter
 * pick), and the table/cards swap. Owns every piece of UI-only state
 * itself (sort, filters, containers toggle, the one expanded row) — none
 * of it persisted, all of it client-side over `usePortfolio.ts`'s already-
 * loaded rows, the same shape `useElementBrowse.ts`'s own table owns its
 * sort/filter state.
 */
export function PortfolioView({ data, elementHref, exportStamp, savedReports, addSlot }: PortfolioViewProps) {
  const [includeContainers, setIncludeContainers] = useState(false);
  const [lifecycleStates, setLifecycleStates] = useState<readonly PortfolioLifecycleState[]>(DEFAULT_PORTFOLIO_LIFECYCLE_STATES);
  const [sortKey, setSortKey] = useState<PortfolioSortKey>(DEFAULT_PORTFOLIO_SORT_KEY);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(DEFAULT_PORTFOLIO_SORT_DIRECTION);
  const [filters, setFilters] = useState<PortfolioFilters>(DEFAULT_PORTFOLIO_FILTERS);
  const [expandedRowId, setExpandedRowId] = useState<UUID | null>(null);
  const [view, setView] = useState<PortfolioViewMode>('table');
  // Picked by clicking a chart box. View-only: the saved report keeps only the filters above it.
  const [fitPick, setFitPick] = useState<ChartFit | null>(null);
  const narrow = useIsNarrowViewport(MOBILE_BREAKPOINT_PX);
  // On a phone the ready-made views, filters and exports sit behind one "Views and filters" button, so the list starts near the top of the screen.
  const [controlsOpen, setControlsOpen] = useState(false);
  // The view chosen from the buttons above, and the page's state when it was applied, so a later hand change can be said out loud.
  const [active, setActive] = useState<{ info: ViewInfo; appliedAs: string } | null>(null);
  const viewGroups = useMemo<ReadyViewGroup[]>(() => {
    const groups = new Map<string, ReadyViewGroup['views'][number][]>();
    for (const v of portfolioViewsFor(data.rows)) {
      const label = PORTFOLIO_VIEW_GROUP_LABEL[v.group];
      groups.set(label, [...(groups.get(label) ?? []), { key: v.key, name: v.name, description: v.description, whenEmpty: v.whenEmpty, spec: portfolioViewSpec(v) }]);
    }
    return [...groups].map(([label, views]) => ({ label, views }));
  }, [data.rows]);

  // Find narrows the list itself by name as you type (Simon, 2026-12-13); it never searches the rest of the model or jumps to a page.
  const [findText, setFindText] = useState('');
  // Asking for the Module kind, or typing a name, is asking to see modules too, so the "Include containers (modules)" box does not also have to be ticked (it hid every module before).
  const showContainers = includeContainers || filters.kind === 'module' || findText.trim() !== '';
  const visibleRows = useMemo(() => visiblePortfolioRows(data.rows, showContainers, lifecycleStates), [data.rows, showContainers, lifecycleStates]);
  const lifecycleCounts = useMemo(() => portfolioLifecycleCounts(data.rows, showContainers), [data.rows, showContainers]);
  const notEntered = useMemo(() => countAnnualRunCosts(visibleRows.map((row) => row.cost)).notEntered, [visibleRows]);
  const filteredRows = useMemo(() => {
    const byFilters = filterPortfolioRows(visibleRows, filters);
    const needle = findText.trim().toLowerCase();
    return needle === '' ? byFilters : byFilters.filter((row) => row.name.toLowerCase().includes(needle));
  }, [visibleRows, filters, findText]);
  const rows = useMemo(() => sortPortfolioRows(fitPick ? filteredRows.filter((row) => (row.fit ?? 'unrated') === fitPick) : filteredRows, sortKey, sortDirection), [filteredRows, fitPick, sortKey, sortDirection]);

  const quadrantItems = useMemo<QuadrantItem[]>(
    () => filteredRows.map((row) => ({ id: row.element.element_id, name: row.name, fit: row.fit, lifecycle: row.lifecycleStatus, exposed: row.lifecycleExposed, cost: row.cost, disposition: row.disposition })),
    [filteredRows],
  );

  const stateKey = JSON.stringify({ includeContainers, lifecycleStates, filters, sortKey, sortDirection, fitPick });

  function showAll(): void {
    setIncludeContainers(DEFAULT_PORTFOLIO_REPORT_STATE.includeContainers);
    setLifecycleStates(DEFAULT_PORTFOLIO_REPORT_STATE.lifecycleStates);
    setFilters(DEFAULT_PORTFOLIO_REPORT_STATE.filters);
    setSortKey(DEFAULT_PORTFOLIO_REPORT_STATE.sortKey);
    setSortDirection(DEFAULT_PORTFOLIO_REPORT_STATE.sortDirection);
    setFitPick(null);
    setFindText('');
    setView('table');
    setActive(null);
  }

  function handlePickCell(cost: AnnualRunCost, fit: ChartFit): void {
    setFilters((current) => ({ ...current, cost }));
    setFitPick(fit);
    setView('table');
  }

  function handleSort(key: PortfolioSortKey): void {
    if (key === sortKey) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  }

  function handleToggleExpand(elementId: UUID): void {
    setExpandedRowId((current) => (current === elementId ? null : elementId));
  }

  const savedBar = (
    <>
      {savedReports && (
        <SavedReportBar
          source="portfolio"
          {...savedReports}
          current={portfolioStateToSpec({ includeContainers, lifecycleStates, filters, sortKey, sortDirection })}
          viewGroups={viewGroups}
          offered={offeredSavedReports}
          activeKey={active?.info.key ?? null}
          onOpen={(spec, info) => {
            const restored = specToPortfolioState(spec);
            if (!restored.ok) return restored.reason;
            setIncludeContainers(restored.state.includeContainers);
            setLifecycleStates(restored.state.lifecycleStates);
            setFilters(restored.state.filters);
            setSortKey(restored.state.sortKey);
            setSortDirection(restored.state.sortDirection);
            // A chosen view always lands on the table with no chart box picked, so what changed is what you can see.
            setFitPick(null);
            setView('table');
            if (info) {
              setActive({ info, appliedAs: JSON.stringify({ includeContainers: restored.state.includeContainers, lifecycleStates: restored.state.lifecycleStates, filters: restored.state.filters, sortKey: restored.state.sortKey, sortDirection: restored.state.sortDirection, fitPick: null }) });
            }
            if (narrow) setControlsOpen(false);
            return null;
          }}
        />
      )}
    </>
  );
  const viewStrip = (
    <>
      {active && (
        <PortfolioViewStrip
          name={active.info.name}
          description={active.info.description}
          whenEmpty={active.info.whenEmpty}
          shownCount={view !== 'table' ? filteredRows.length : rows.length}
          totalCount={visibleRows.length}
          changed={stateKey !== active.appliedAs}
          onShowAll={showAll}
        />
      )}
    </>
  );
  const toolbar = (
    <>
      <PortfolioToolbar
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={handleSort}
        filters={filters}
        onFiltersChange={setFilters}
        includeContainers={includeContainers}
        onIncludeContainersChange={setIncludeContainers}
        lifecycleStates={lifecycleStates}
        lifecycleCounts={lifecycleCounts}
        onLifecycleStatesChange={setLifecycleStates}
        view={view}
        onViewChange={setView}
        fitPick={fitPick}
        onFitPickChange={setFitPick}
        shownCount={view !== 'table' ? filteredRows.length : rows.length}
        totalCount={visibleRows.length}
        showAiFilter={viewGroups.some((g) => g.label === PORTFOLIO_VIEW_GROUP_LABEL.ai) || filters.ai !== 'all'}
      />
    </>
  );
  const exportBar = (
    <>
      {exportStamp && (
        <div className={styles.exportActions}>
          <ExportViewButtons
            what="portfolio"
            formats={['xlsx', 'pdf']}
            buildXlsx={async () => {
              const { portfolioTableToXlsxBlob } = await import('../exports/portfolioExportXlsx');
              return portfolioTableToXlsxBlob(portfolioExportTable(rows), { ...exportStamp, viewLabel: 'Portfolio' });
            }}
            build={() => {
              const plan = portfolioExportPlan(rows, exportStamp);
              return { plan, stamp: { ...exportStamp, viewLabel: 'Portfolio' } };
            }}
          />
        </div>
      )}
    </>
  );

  return (
    <div>
      <div className={styles.topRow}>
        <input
          type="search"
          className={styles.find}
          aria-label="Find an application"
          placeholder="Find an application…"
          value={findText}
          onChange={(e) => { setFindText(e.target.value); }}
        />
        <Button variant="secondary" aria-expanded={controlsOpen} aria-controls="portfolio-controls" onClick={() => { setControlsOpen((o) => !o); }}>
          Views and filters
        </Button>
        {addSlot}
      </div>
      <Text as="p" size="sm" tone="muted" className={styles.count}>
        {view !== 'table' ? filteredRows.length : rows.length} of {visibleRows.length} {visibleRows.length === 1 ? 'application' : 'applications'}
      </Text>
      {controlsOpen && (
        <div id="portfolio-controls" className={styles.phonePanel}>
          {savedBar}
          {toolbar}
          {exportBar}
        </div>
      )}
      {viewStrip}
      {notEntered > 0 && (
        <Text as="p" size="sm" tone="muted" className={styles.notEnteredBanner}>
          {notEntered} {notEntered === 1 ? 'row has' : 'rows have'} no run cost entered — excluded from every cost-based signal below, not treated as low.
        </Text>
      )}
      {view === 'grid' ? (
        <PortfolioChart rows={filteredRows} onPickCell={handlePickCell} onShowTable={() => { setView('table'); }} />
      ) : view === 'quadrant' ? (
        <PortfolioQuadrant items={quadrantItems} hrefFor={elementHref} onShowTable={() => { setView('table'); }} />
      ) : narrow ? (
        <PortfolioCards rows={rows} expandedRowId={expandedRowId} onToggleExpand={handleToggleExpand} elementHref={elementHref} />
      ) : (
        <PortfolioTable rows={rows} sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} expandedRowId={expandedRowId} onToggleExpand={handleToggleExpand} elementHref={elementHref} />
      )}
    </div>
  );
}

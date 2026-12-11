/**
 * ADR-028 §1: the work records beside the model: changes, decisions and
 * projects, and (ADR-035, ADR-034) goals and principles. Summaries only; the ids are named `changeId`, `decisionId`,
 * `projectId`, `goalId` and `principleId` (never `id`) because they are not elements and must not be
 * citable as elements. Comments and capture drafts are not exposed.
 */
import { z } from 'zod';
import type { BranchRow } from '../db/types';
import { OPEN_CHANGE_STATUSES } from '../db/branches';
import { NOT_DECIDED_LABEL, OPTION_APPROACH_LABELS } from '../contracts/optionApproach';
import { describeConnection } from '../engine/changeConnectedSystems';
import { splitImpactTiers } from '../engine/impactTiers';
import { clip, MAX_TOOL_ROWS, DEFAULT_TOOL_ROWS } from './limits';
import { defineTool, elementRef, failure, indexSnapshot, okResult, uuidInput } from './toolKit';

const OPEN = new Set<string>(OPEN_CHANGE_STATUSES);
const limitInput = z.number().int().min(1).max(MAX_TOOL_ROWS).default(DEFAULT_TOOL_ROWS);

function changeSummary(b: BranchRow) {
  return {
    changeId: b.id,
    title: clip(b.title ?? b.name, 200),
    status: b.status,
    intent: b.intent,
    targetDate: b.target_date,
    projectId: b.project_id,
    description: b.description === null ? null : clip(b.description, 300),
  };
}

export const listChanges = defineTool({
  name: 'list_changes',
  description: 'List changes: proposed edits to the model that have not yet gone live (draft, proposed, in review, approved), or all of them including merged and ended ones. Returns changeId, title, status, intent, target date and project. Use change_impact to see what one touches.',
  schema: z.strictObject({ scope: z.enum(['open', 'all']).default('open'), limit: limitInput }),
  run: async (ctx, input) => {
    const all = (await ctx.changes()).filter((b) => input.scope === 'all' || OPEN.has(b.status));
    const shown = all.slice(0, input.limit).map(changeSummary);
    return okResult(ctx, { changes: shown }, all.length, all.length > shown.length);
  },
});

export const changeImpact = defineTool({
  name: 'change_impact',
  description: 'What one change touches and who it affects: the elements it adds, edits or removes, the capabilities and value streams affected, and other open changes touching the same elements. Takes a changeId from list_changes. Reads the change against the live model without changing it. The capabilities come in the same three groups the app shows: directlyAffected (in the project scope, or edited by the change itself), alsoAffected (reached only because a changed system also supports them, never folded away) and possibleImpactThroughConnections (other systems linked by uses or flows to, not edited, only possibly affected). With no project there is no scope, so directlyAffected is the capabilities the change edits itself.',
  schema: z.strictObject({ changeId: uuidInput }),
  run: async (ctx, input) => {
    const change = (await ctx.changes()).find((b) => b.id === input.changeId);
    if (!change) return failure('No change with that changeId that you can see. Use list_changes.');
    const summary = await ctx.changeImpact(change);
    if (!summary) return okResult(ctx, { change: changeSummary(change), note: 'This change has not made any edits of its own yet.' });

    const touched = summary.subjects.map((s) =>
      s.subjectType === 'element' ? { id: s.subjectId, type: s.elementType, name: clip(s.name, 200) } : { relationship: s.relationshipType, name: clip(s.name, 200) },
    );
    const capabilityRow = (a: (typeof summary.affectedCapabilities)[number]) => ({
      id: a.capability.element_id,
      type: a.capability.element_type,
      name: clip(a.capability.name, 200),
      viaSystems: a.viaSystems.slice(0, 10).map((v) => ({ id: v.element_id, type: v.element_type, name: clip(v.name, 200) })),
      reasons: a.reasons.slice(0, 5),
    });
    const capabilities = summary.affectedCapabilities.map(capabilityRow);
    const tiers = splitImpactTiers(summary.affectedCapabilities, summary.projectScopeIds);
    const possible = summary.connectedSystems.map((c) => ({ id: c.system.id, name: clip(c.system.name, 200), relationship: c.relationshipType, why: clip(describeConnection(c), 200) }));
    const streams = summary.affectedValueStreams.map((v) => ({ id: v.stream.element_id, type: v.stream.element_type, name: clip(v.stream.name, 200), stages: v.stages.length }));
    const others = summary.otherOpenChanges.map((o) => ({ ...changeSummary(o.branch), sharedElements: o.sharedElementNames.slice(0, 10).map((n) => clip(n, 200)) }));

    const total = touched.length + capabilities.length + streams.length;
    const truncated = touched.length > MAX_TOOL_ROWS || capabilities.length > MAX_TOOL_ROWS || possible.length > MAX_TOOL_ROWS || streams.length > MAX_TOOL_ROWS || others.length > MAX_TOOL_ROWS;
    return okResult(
      ctx,
      {
        change: changeSummary(change),
        touched: touched.slice(0, MAX_TOOL_ROWS),
        affectedCapabilities: capabilities.slice(0, MAX_TOOL_ROWS),
        directlyAffected: tiers.direct.map(capabilityRow).slice(0, MAX_TOOL_ROWS),
        alsoAffected: tiers.alsoAffected.map(capabilityRow).slice(0, MAX_TOOL_ROWS),
        possibleImpactThroughConnections: possible.slice(0, MAX_TOOL_ROWS),
        affectedValueStreams: streams.slice(0, MAX_TOOL_ROWS),
        otherOpenChanges: others.slice(0, MAX_TOOL_ROWS),
        counts: { touched: touched.length, affectedCapabilities: capabilities.length, directlyAffected: tiers.direct.length, alsoAffected: tiers.alsoAffected.length, possibleImpactThroughConnections: possible.length, affectedValueStreams: streams.length, otherOpenChanges: others.length },
      },
      total,
      truncated,
    );
  },
});

export const listDecisions = defineTool({
  name: 'list_decisions',
  description: 'List decisions recorded about the model: title, status (proposed = still open, accepted, cancelled, superseded), when it is needed by, a short statement, the outcome wanted (what will be better, for whom, by when), the options with their kind and state, which option was chosen, what would make it be revisited, and the elements an open decision concerns. Options are candidates: they change nothing in the model until chosen and delivered. Ratings and cost are not included.',
  schema: z.strictObject({ status: z.enum(['proposed', 'accepted', 'cancelled', 'superseded']).optional(), limit: limitInput }),
  run: async (ctx, input) => {
    const all = (await ctx.decisions()).filter((d) => input.status === undefined || d.status === (input.status === 'cancelled' ? 'rejected' : input.status));
    const shownRows = all.slice(0, input.limit);
    const links = await ctx.openDecisionLinks();
    const index = indexSnapshot(await ctx.snapshot());
    const allOptions = await ctx.decisionOptions();
    const changes = await ctx.changes();
    const shown = shownRows.map((d) => ({
      decisionId: d.id,
      title: clip(d.title, 200),
      status: d.status === 'rejected' ? 'cancelled' : d.status,
      neededBy: d.needed_by,
      decidedAt: d.decided_at,
      projectId: d.project_id,
      statement: clip(d.statement, 300),
      outcome: clip(d.outcome, 300),
      chosenOptionId: d.chosen_option_id,
      reconsiderIf: d.review_by === null && d.reconsider_if === null ? null : { statements: d.reconsider_if === null ? null : clip(d.reconsider_if, 300), reviewBy: d.review_by },
      options: allOptions
        .filter((o) => o.decision_id === d.id)
        .slice(0, 10)
        .map((o) => ({
          optionId: o.id,
          title: clip(o.title, 200),
          summary: clip(o.summary, 300),
          kind: o.approach === null ? NOT_DECIDED_LABEL : OPTION_APPROACH_LABELS[o.approach],
          isStayAsWeAre: d.baseline_option_id === o.id,
          state: d.chosen_option_id === o.id ? 'chosen' : d.status === 'proposed' ? 'candidate' : 'not chosen',
          changeId: o.branch_id,
          changeStatus: changes.find((c) => c.id === o.branch_id)?.status ?? null,
          draftedBy: o.source === 'designer' ? 'the Designer' : null,
        })),
      concerns: links
        .filter((l) => l.decisionId === d.id)
        .slice(0, 10)
        .flatMap((l) => {
          const el = index.byId.get(l.elementId);
          return el ? [elementRef(index, el)] : [];
        }),
    }));
    return okResult(ctx, { decisions: shown }, all.length, all.length > shown.length);
  },
});

export const listProjects = defineTool({
  name: 'list_projects',
  description: 'List projects: title, purpose, the outcome wanted (what will be better, for whom, by when), status (proposed, active, on hold, closed, cancelled), start and target dates, project manager, the capabilities and systems in scope, and key stakeholders (whoever the model records as owning something in scope; worked out from ownership, never typed in).',
  schema: z.strictObject({ status: z.enum(['proposed', 'active', 'on_hold', 'closed', 'cancelled']).optional(), limit: limitInput }),
  run: async (ctx, input) => {
    const all = (await ctx.projects()).filter((p) => input.status === undefined || p.status === input.status);
    const scopeLinks = await ctx.projectScopeLinks();
    const index = indexSnapshot(await ctx.snapshot());
    const shown = all.slice(0, input.limit).map((p) => {
      const scope = scopeLinks.filter((l) => l.projectId === p.id).flatMap((l) => {
        const row = index.browseById.get(l.elementId);
        return row ? [row] : [];
      });
      const holds = new Map<string, { actor: ReturnType<typeof elementRef>; items: string[] }>();
      const unowned: string[] = [];
      for (const row of scope.slice(0, 20)) {
        const name = elementRef(index, row.element).name;
        if (row.owner === null) unowned.push(name);
        else {
          const entry = holds.get(row.owner.element_id) ?? { actor: elementRef(index, row.owner), items: [] };
          entry.items.push(name);
          holds.set(row.owner.element_id, entry);
        }
      }
      return {
      projectId: p.id,
      title: clip(p.title, 200),
      purpose: clip(p.purpose, 300),
      outcome: clip(p.outcome, 300),
      projectManager: p.project_manager_name === null ? null : clip(p.project_manager_name, 200),
      scope: scope.slice(0, 20).map((r) => elementRef(index, r.element)),
      keyStakeholders: { owners: [...holds.values()].map((h) => ({ ...h.actor, owns: h.items })), noOwnerRecordedFor: unowned },
      status: p.status,
      startDate: p.start_date,
      targetDate: p.target_date,
      };
    });
    return okResult(ctx, { projects: shown }, all.length, all.length > shown.length);
  },
});

export const listGoals = defineTool({
  name: 'list_goals',
  description: "List the organisation's goals that are relevant to this model: title, what success looks like, why now, and the capabilities that serve each goal. Use it to answer why a capability matters. Retired goals are left out unless asked for.",
  schema: z.strictObject({ status: z.enum(['active', 'retired']).default('active'), limit: limitInput }),
  run: async (ctx, input) => {
    const all = (await ctx.goals()).filter((g) => g.status === input.status);
    const shownRows = all.slice(0, input.limit);
    const links = await ctx.goalLinks();
    const index = indexSnapshot(await ctx.snapshot());
    const shown = shownRows.map((g) => ({
      goalId: g.id,
      title: clip(g.title, 200),
      status: g.status,
      statement: clip(g.statement, 300),
      whyNow: g.why_now === '' ? null : clip(g.why_now, 300),
      capabilities: links
        .filter((l) => l.goal_id === g.id)
        .slice(0, 25)
        .flatMap((l) => {
          const el = index.byId.get(l.capability_id);
          return el ? [elementRef(index, el)] : [];
        }),
    }));
    return okResult(ctx, { goals: shown }, all.length, all.length > shown.length);
  },
});

export const listPrinciples = defineTool({
  name: 'list_principles',
  description: 'List the principles the organisation has agreed decisions are checked against: title, the rule, why a team would accept it, and which decisions follow it and which depart from it (with the reason given for each departure). Retired principles are left out unless asked for.',
  schema: z.strictObject({ status: z.enum(['active', 'retired']).default('active'), limit: limitInput }),
  run: async (ctx, input) => {
    const all = (await ctx.principles()).filter((p) => p.status === input.status);
    const shownRows = all.slice(0, input.limit);
    const links = await ctx.principleLinks();
    const decisions = new Map((await ctx.decisions()).map((d) => [d.id, d]));
    const decisionRef = (id: string) => ({ decisionId: id, title: clip(decisions.get(id)?.title ?? '', 200) });
    const shown = shownRows.map((p) => {
      const mine = links.filter((l) => l.principle_id === p.id);
      const follows = mine.filter((l) => l.stance === 'follows');
      const departs = mine.filter((l) => l.stance === 'departs');
      return {
        principleId: p.id,
        title: clip(p.title, 200),
        status: p.status,
        rule: clip(p.statement, 300),
        why: p.why === '' ? null : clip(p.why, 300),
        followedBy: { total: follows.length, decisions: follows.slice(0, 10).map((l) => decisionRef(l.decision_id)) },
        departedFrom: { total: departs.length, decisions: departs.slice(0, 10).map((l) => ({ ...decisionRef(l.decision_id), reason: clip(l.reason, 300) })) },
      };
    });
    return okResult(ctx, { principles: shown }, all.length, all.length > shown.length);
  },
});

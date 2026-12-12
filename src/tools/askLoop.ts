/**
 * ADR-028 §3–§6: the question-and-lookup loop, pure. It owns the limits, the
 * wrapping of tool results as data, and the citation check; the model call
 * itself is an injected `AskModelClient`, so it is tested without a network
 * and the edge function supplies a client that goes through `llm-proxy`.
 */
import type { LlmProxyContentBlock, LlmProxyMessage, LlmProxyToolCall, LlmProxyToolDefinition, LlmProxyWebSearch } from '../contracts/llmProxy';
import { ASK_LIMIT_NOTICE, askSystemPrompt } from './askPrompt';
import { callTool, MODEL_TOOLS } from './index';
import type { ToolContext, ToolResult } from './types';

export const ASK_MAX_ROUNDS = 6;
export const ASK_MAX_TOKENS_PER_ROUND = 2000;
export const ASK_MAX_TOOL_CHARS = 60_000;
export const ASK_MAX_HISTORY_TURNS = 10;
export const ASK_MAX_CALLS_PER_ROUND = 4;
export const ASK_MAX_QUESTION_CHARS = 2000;

export interface AskModelRequest {
  system: string;
  messages: LlmProxyMessage[];
  tools: LlmProxyToolDefinition[];
  /** `'none'` on the closing round, so the model must write its answer. */
  toolChoice: 'auto' | 'none';
  maxTokens: number;
  /** D4: how many provider-side web searches this round may still use. Omitted when the budget is spent or the caller did not ask for search. */
  webSearch?: { maxUses: number };
}

export interface AskModelResponse {
  text: string;
  stopReason?: string;
  toolCalls?: LlmProxyToolCall[];
  /** D4: actual search usage and pages for this round, when the provider ran a search. */
  webSearch?: LlmProxyWebSearch;
  inputTokens: number;
  outputTokens: number;
}

export interface AskModelClient {
  complete: (request: AskModelRequest) => Promise<AskModelResponse>;
}

export interface AskTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type AskEvent = { type: 'tool_call'; name: string } | { type: 'tool_done'; name: string; ok: boolean };

/**
 * How long a round or one tool took. For logging and benchmarks only: it is
 * never shown to the person and never part of an answer. Kept out of
 * `AskResult` so the answer contract does not grow a field only operators read.
 */
export interface AskTiming {
  phase: 'round' | 'tool';
  /** The tool's name, for a tool timing. */
  name?: string;
  /** 1-based round number. */
  round: number;
  ms: number;
}

export interface AskToolUse {
  name: string;
  input: Record<string, unknown>;
  ok: boolean;
  /** What came back, for the person checking an answer: how many matched in all, whether the list was cut, or why it failed. */
  total: number | null;
  truncated: boolean;
  error?: string;
}

export type AskStatus = 'answered' | 'incomplete' | 'refused';

export interface AskResult {
  status: AskStatus;
  /** The written answer with unverified citations removed. Plain text/Markdown, never HTML. */
  answer: string;
  /** Element ids cited in the answer that a tool actually returned in this question, in first-cited order. */
  citations: string[];
  /** Display names for the cited ids, as the tools reported them, so a page can label a link without another lookup. */
  citationNames: Record<string, string>;
  /** The kind of each cited id that is a project, decision or change. An id not listed here is an element. */
  citationKinds: Record<string, RecordKind>;
  /** True when at least one citation survived. False is shown as "ungrounded". */
  grounded: boolean;
  /** How many cited ids no tool returned (removed from the answer). */
  unverifiedRemoved: number;
  toolUses: AskToolUse[];
  /** D4: actual provider-side web searches and the pages/citations returned across the run. Empty when search was not used. */
  webSearch: LlmProxyWebSearch;
  rounds: number;
  /** Which limit ended the lookups, when one did. */
  limit?: 'rounds' | 'budget';
  inputTokens: number;
  outputTokens: number;
}

/** Every `{ id, name }` pair anywhere in a tool's data: the label a citation to that id should show. */
function collectNames(value: unknown, into: Map<string, string>, depth = 0): void {
  if (depth > 8 || typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) collectNames(item, into, depth + 1);
    return;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.id === 'string' && typeof record.name === 'string' && !into.has(record.id)) into.set(record.id, record.name);
  for (const child of Object.values(record)) collectNames(child, into, depth + 1);
}

export type RecordKind = 'project' | 'decision' | 'change';

/**
 * Projects, decisions and changes a tool returned, by id, with the title to show. A record is the object that
 * carries its own id key (`decisionId`, `changeId`, `projectId`) and a title: an option's `changeId` or a
 * decision's `projectId` point at another record and are not it.
 */
function collectRecords(value: unknown, into: Map<string, { kind: RecordKind; name: string }>, depth = 0): void {
  if (depth > 10 || typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) collectRecords(item, into, depth + 1);
    return;
  }
  const record = value as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title : undefined;
  const own: [RecordKind, unknown][] = [['decision', record.decisionId], ['change', record.optionId === undefined ? record.changeId : undefined], ['project', record.decisionId === undefined && record.changeId === undefined ? record.projectId : undefined]];
  const found = own.find(([, id]) => typeof id === 'string');
  if (found && title !== undefined && !into.has((found[1] as string).toLowerCase())) into.set((found[1] as string).toLowerCase(), { kind: found[0], name: title });
  for (const child of Object.values(record)) collectRecords(child, into, depth + 1);
}

/** Keys whose ids are not elements (a change, decision, project or saved report): never citable as an element. */
const NON_ELEMENT_ID_KEYS = new Set(['changeId', 'decisionId', 'projectId', 'reportId']);

/** Every id in a tool's data that an element citation may point to: all ids except those under a non-element key. */
function collectIds(value: unknown, into: Set<string>, depth = 0): void {
  if (depth > 10) return;
  if (typeof value === 'string') {
    for (const id of value.match(UUID) ?? []) into.add(id);
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) collectIds(item, into, depth + 1);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (!NON_ELEMENT_ID_KEYS.has(key)) collectIds(child, into, depth + 1);
  }
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const CITATION = /\[\[(element|project|decision|change):([^\]\s]*)\]\]/g;

/** Wraps a tool result so the model sees it as labelled data; a closing tag inside the data cannot end the block early. */
export function wrapToolData(name: string, json: string): string {
  return `<tool-data tool="${name}">\n${json.replaceAll('</tool-data>', '<\\/tool-data>')}\n</tool-data>`;
}

/**
 * Splits an answer into verified and unverified citations; an unverified one is removed from the text. An id written
 * as plain text is never shown: a known one becomes a link and an unknown one is dropped.
 */
export function verifyCitations(
  answer: string,
  returnedIds: ReadonlySet<string>,
  records: ReadonlyMap<string, { kind: RecordKind; name: string }> = new Map(),
): { answer: string; citations: string[]; unverifiedRemoved: number } {
  const citations: string[] = [];
  let unverifiedRemoved = 0;
  const cite = (kind: string, id: string): string => {
    const lower = id.toLowerCase();
    const known = kind === 'element' ? returnedIds.has(lower) : records.get(lower)?.kind === kind;
    if (known) {
      if (!citations.includes(lower)) citations.push(lower);
      return `[[${kind}:${lower}]]`;
    }
    unverifiedRemoved += 1;
    return '';
  };
  const withCitations = answer.replace(CITATION, (_whole, kind: string, id: string) => cite(kind, id));
  // Plain-text ids sit outside the citations just checked; split on them so they are left alone.
  const cleaned = withCitations
    .split(/(\[\[(?:element|project|decision|change):[0-9a-f-]{36}\]\])/)
    .map((piece, i) => {
      if (i % 2 === 1) return piece;
      return piece.replace(UUID, (id) => {
        const lower = id.toLowerCase();
        const record = records.get(lower);
        if (record) return cite(record.kind, lower);
        if (returnedIds.has(lower)) return cite('element', lower);
        return '';
      });
    })
    .join('');
  return { answer: cleaned.replace(/[ \t]{2,}/g, ' ').trim(), citations, unverifiedRemoved };
}

function toolDefinitions(): LlmProxyToolDefinition[] {
  return MODEL_TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** The last `ASK_MAX_HISTORY_TURNS` turns, starting on a user turn so the conversation always opens correctly. */
export function trimHistory(history: readonly AskTurn[]): AskTurn[] {
  const recent = history.filter((t) => t.text.trim() !== '').slice(-ASK_MAX_HISTORY_TURNS);
  while (recent.length > 0 && recent[0]?.role !== 'user') recent.shift();
  return recent;
}

export interface RunAskInput {
  client: AskModelClient;
  ctx: ToolContext;
  history: readonly AskTurn[];
  question: string;
  /** Replaces Ask Atlas's own instructions (the Designer agent brings its own). Absent: Ask Atlas's. */
  system?: string | undefined;
  onEvent?: ((event: AskEvent) => void) | undefined;
  /** Optional timings for logs and benchmarks. Never shown to the person. */
  onTiming?: ((timing: AskTiming) => void) | undefined;
  /** D4: total provider-side web searches this run may use. Omitted means none. */
  webSearch?: { maxUses: number } | undefined;
  /** The per-round output budget. Defaults to `ASK_MAX_TOKENS_PER_ROUND`; the Designer's long structured answer needs more. */
  maxTokensPerRound?: number | undefined;
}

export async function runAsk(input: RunAskInput): Promise<AskResult> {
  const { client, ctx, onEvent, onTiming } = input;
  const system = input.system ?? askSystemPrompt(ctx.stamp.modelName, ctx.now().toISOString().slice(0, 10), { runCost: ctx.runCost ?? 'share' });
  const tools = toolDefinitions();
  const question = input.question.trim().slice(0, ASK_MAX_QUESTION_CHARS);

  const messages: LlmProxyMessage[] = [...trimHistory(input.history).map((t) => ({ role: t.role, content: t.text })), { role: 'user' as const, content: question }];
  const returnedIds = new Set<string>();
  const namesById = new Map<string, string>();
  const recordsById = new Map<string, { kind: RecordKind; name: string }>();
  const toolUses: AskToolUse[] = [];
  let budgetLeft = ASK_MAX_TOOL_CHARS;
  let rounds = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let limit: AskResult['limit'];
  let webSearchUsed = 0;
  const webSearchResults = new Map<string, LlmProxyWebSearch['results'][number]>();
  const webSearchCitations = new Map<string, LlmProxyWebSearch['citations'][number]>();

  const finish = (status: AskStatus, text: string): AskResult => {
    // The model and commit ids appear in every result's stamp but are not elements.
    const elementIds = new Set([...returnedIds].filter((id) => id !== ctx.stamp.modelId && id !== ctx.stamp.commitId));
    const checked = verifyCitations(text, elementIds, recordsById);
    return {
      status,
      answer: checked.answer,
      citations: checked.citations,
      citationNames: Object.fromEntries(checked.citations.flatMap((id) => {
          const name = recordsById.get(id)?.name ?? namesById.get(id);
          return name === undefined ? [] : [[id, name]];
        })),
      citationKinds: Object.fromEntries(checked.citations.flatMap((id) => {
          const record = recordsById.get(id);
          return record === undefined ? [] : [[id, record.kind]];
        })),
      grounded: checked.citations.length > 0,
      unverifiedRemoved: checked.unverifiedRemoved,
      toolUses,
      webSearch: { requests: webSearchUsed, results: [...webSearchResults.values()], citations: [...webSearchCitations.values()] },
      rounds,
      ...(limit ? { limit } : {}),
      inputTokens,
      outputTokens,
    };
  };

  for (;;) {
    const closing = limit !== undefined;
    const searchRemaining = (input.webSearch?.maxUses ?? 0) - webSearchUsed;
    const roundStartedAt = Date.now();
    const response = await client.complete({
      system, messages, tools, toolChoice: closing ? 'none' : 'auto', maxTokens: input.maxTokensPerRound ?? ASK_MAX_TOKENS_PER_ROUND,
      ...(!closing && searchRemaining > 0 ? { webSearch: { maxUses: searchRemaining } } : {}),
    });
    rounds += 1;
    onTiming?.({ phase: 'round', round: rounds, ms: Date.now() - roundStartedAt });
    inputTokens += response.inputTokens;
    outputTokens += response.outputTokens;
    if (response.webSearch) {
      webSearchUsed += response.webSearch.requests;
      for (const result of response.webSearch.results) webSearchResults.set(result.url, result);
      for (const citation of response.webSearch.citations) webSearchCitations.set(citation.url, citation);
    }

    if (response.stopReason === 'refusal') return finish('refused', '');
    // The proxy continues a paused server-tool turn itself; if it still pauses
    // after its own retries, the answer is not complete.
    if (response.stopReason === 'pause_turn') return finish('incomplete', response.text);
    const calls = response.toolCalls ?? [];
    if (calls.length === 0 || closing) {
      // `max_tokens` means the answer was cut off: return it, but say it is not complete.
      return finish(limit !== undefined || response.stopReason === 'max_tokens' ? 'incomplete' : 'answered', response.text);
    }

    const assistantBlocks: LlmProxyContentBlock[] = [...(response.text.trim() === '' ? [] : [{ type: 'text' as const, text: response.text }]), ...calls.map((c) => ({ type: 'tool_use' as const, id: c.id, name: c.name, input: c.input }))];
    messages.push({ role: 'assistant', content: assistantBlocks });

    const resultBlocks: LlmProxyContentBlock[] = [];
    const slots = calls.map((call, index) => {
      if (index >= ASK_MAX_CALLS_PER_ROUND) {
        return { call, skip: `Only ${String(ASK_MAX_CALLS_PER_ROUND)} lookups are run per round. Ask again in the next round if still needed.`, result: undefined as ToolResult | undefined };
      }
      if (budgetLeft <= 0) {
        limit = 'budget';
        return { call, skip: 'The result budget for this question is used up.', result: undefined as ToolResult | undefined };
      }
      return { call, skip: undefined, result: undefined as ToolResult | undefined };
    });
    // Announce every lookup in the round before starting any, so the page shows the work at once.
    for (const slot of slots) onEvent?.({ type: 'tool_call', name: slot.call.name });
    // Independent lookups in one round run together: the round waits on the slowest read, not their sum.
    // Results are still read and counted below in the model's own order, so the budget stays deterministic.
    await Promise.all(slots.filter((slot) => slot.skip === undefined).map(async (slot) => {
      const toolStartedAt = Date.now();
      try {
        slot.result = await callTool(ctx, slot.call.name, slot.call.input);
      } catch (e) {
        slot.result = { ok: false, error: e instanceof Error ? e.message : 'The lookup failed.' };
      }
      onTiming?.({ phase: 'tool', name: slot.call.name, round: rounds, ms: Date.now() - toolStartedAt });
    }));
    for (const slot of slots) {
      const { call } = slot;
      let ok = false;
      let total: number | null = null;
      let truncated = false;
      let error: string | undefined;
      let content: string;
      if (slot.skip !== undefined) {
        content = wrapToolData(call.name, JSON.stringify({ error: slot.skip }));
      } else if (slot.result === undefined) {
        content = wrapToolData(call.name, JSON.stringify({ error: 'The lookup did not run.' }));
      } else {
        const result = slot.result;
        ok = result.ok;
        if (result.ok) {
          total = result.total;
          truncated = result.truncated;
        } else error = result.error;
        const json = JSON.stringify(result.ok ? { stamp: result.stamp, total: result.total, truncated: result.truncated, data: result.data } : { error: result.error });
        if (json.length > budgetLeft) {
          limit = 'budget';
          ok = false;
          error = 'Too large to show; narrow the lookup.';
          content = wrapToolData(call.name, JSON.stringify({ error: 'This result would exceed the size budget for this question, so it was not shown. Narrow the lookup.' }));
        } else {
          budgetLeft -= json.length;
          if (result.ok) {
            collectIds(result.data, returnedIds);
            collectNames(result.data, namesById);
            collectRecords(result.data, recordsById);
          }
          content = wrapToolData(call.name, json);
        }
      }
      toolUses.push({ name: call.name, input: asRecord(call.input), ok, total, truncated, ...(error !== undefined ? { error } : {}) });
      onEvent?.({ type: 'tool_done', name: call.name, ok });
      resultBlocks.push({ type: 'tool_result', toolUseId: call.id, content, ...(ok ? {} : { isError: true }) });
    }
    if (limit === undefined && rounds >= ASK_MAX_ROUNDS) limit = 'rounds';
    // The notice rides in the same user turn as the results, so roles keep alternating.
    if (limit !== undefined) resultBlocks.push({ type: 'text', text: ASK_LIMIT_NOTICE });
    messages.push({ role: 'user', content: resultBlocks });
  }
}

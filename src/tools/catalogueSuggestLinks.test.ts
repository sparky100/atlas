import { describe, expect, it } from 'vitest';
import {
  buildSuggestRequest, parseSuggestAnswer, productsWithNoLink, suggestionToProposal, suggestLinksRequestSchema, suggestLinksUserMessage, SUGGEST_MAX_PER_PRODUCT,
  type ProductForSuggestion,
} from './catalogueSuggestLinks';

const product: ProductForSuggestion = {
  id: 'p1', product: 'Field Service', vendor: 'Acme',
  summary: 'Schedules field crews and dispatches jobs to mobile workers.',
  claims: ['The module lets planners assign work orders to crews on a map.'],
};
const items = [
  { code: '12.3', name: 'Field work scheduling', description: 'Plan and dispatch field crews.' },
  { code: '12.4', name: 'Outage management', description: null },
  { code: '2', name: 'Finance', description: 'General.' },
];
const request = buildSuggestRequest(product, items);
const answer = (suggestions: unknown) => JSON.stringify({ suggestions });

describe('buildSuggestRequest', () => {
  it('sends the product text and the set capabilities, leaving out general capabilities, and passes the request schema', () => {
    expect(request.capabilities.map((c) => c.code)).toEqual(['12.3', '12.4']);
    expect(request.capabilities[1]?.definition).toBe('');
    expect(suggestLinksRequestSchema.safeParse(request).success).toBe(true);
  });
  it('puts only library text into the message', () => {
    const message = suggestLinksUserMessage(request);
    expect(message).toContain('Schedules field crews');
    expect(message).toContain('12.3');
  });
});

describe('parseSuggestAnswer', () => {
  it('keeps a suggestion whose code is on the list and whose quote is in the product text', () => {
    const out = parseSuggestAnswer(answer([{ code: '12.3', howItSupports: 'Schedules crews.', quote: 'Schedules field crews and dispatches jobs' }]), request);
    expect(out?.suggestions).toEqual([{ code: '12.3', howItSupports: 'Schedules crews.', quote: 'Schedules field crews and dispatches jobs' }]);
    expect(out?.dropped).toBe(0);
  });
  it('drops a code not on the list, a quote not in the text, a short quote and a repeat', () => {
    const out = parseSuggestAnswer(answer([
      { code: '99', howItSupports: 'x', quote: 'Schedules field crews and dispatches jobs' },
      { code: '12.4', howItSupports: 'x', quote: 'Handles every outage in the whole network' },
      { code: '12.4', howItSupports: 'x', quote: 'crews' },
      { code: '12.3', howItSupports: 'ok', quote: 'assign work orders to crews on a map' },
      { code: '12.3', howItSupports: 'again', quote: 'assign work orders to crews on a map' },
    ]), request);
    expect(out?.suggestions.map((s) => s.code)).toEqual(['12.3']);
    expect(out?.dropped).toBe(4);
  });
  it('keeps at most three and returns null for an answer that cannot be read', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ code: i % 2 === 0 ? '12.3' : '12.4', howItSupports: 'x', quote: 'Schedules field crews and dispatches jobs' }));
    expect(parseSuggestAnswer(answer(many), request)?.suggestions.length).toBeLessThanOrEqual(SUGGEST_MAX_PER_PRODUCT);
    expect(parseSuggestAnswer('no json here', request)).toBeNull();
    expect(parseSuggestAnswer('{"other":1}', request)).toBeNull();
  });
});

describe('productsWithNoLink', () => {
  const row = (id: string, name: string, over: Partial<{ isPlatform: boolean; setAside: boolean }> = {}) => ({ id, product: name, vendor: 'V', summary: 's', claims: [], isPlatform: false, setAside: false, ...over });
  it('leaves out linked products, platforms and set-aside products, and sorts by name', () => {
    const out = productsWithNoLink([row('a', 'Zed'), row('b', 'Alpha'), row('c', 'Linked'), row('d', 'Suite', { isPlatform: true }), row('e', 'Aside', { setAside: true })], new Set(['c']));
    expect(out.map((p) => p.product)).toEqual(['Alpha', 'Zed']);
  });
});

describe('suggestionToProposal', () => {
  it('is marked as the Researcher’s and quotes what it relied on', () => {
    const proposal = suggestionToProposal(product, { code: '12.3', howItSupports: 'Schedules crews.', quote: 'Schedules field crews' }, { code: '12.3', name: 'Field work scheduling' });
    expect(proposal).toMatchObject({ productId: 'p1', code: '12.3', origin: 'researcher', howItSupports: 'Schedules crews.' });
    expect(proposal.why).toContain('Schedules field crews');
  });
});

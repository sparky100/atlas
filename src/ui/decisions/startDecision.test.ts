import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createDecision, createDecisionLink, addBaseline, addStartingPoints, addProductOption, reportError } = vi.hoisted(() => ({
  createDecision: vi.fn(),
  createDecisionLink: vi.fn(),
  addBaseline: vi.fn(),
  addStartingPoints: vi.fn(),
  addProductOption: vi.fn(),
  reportError: vi.fn(),
}));

vi.mock('../supabaseClient', () => ({ supabase: {} }));
vi.mock('../../db/decisions', () => ({ createDecision, createDecisionLink }));
vi.mock('./addBaseline', () => ({ addBaseline }));
vi.mock('./addStartingPoints', () => ({ addStartingPoints }));
vi.mock('./addProductOption', () => ({ addProductOption }));
vi.mock('../errors/errorBannerStore', () => ({ reportError }));

import { startDecision } from './startDecision';
import type { StorageLike } from './pendingOptions';

const memory = (): StorageLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

const base = { id: 'd1', orgId: 'o1', modelId: 'm1', userId: 'u1', title: ' Which? ', statement: ' need ', ownerId: 'u1', links: [{ linkedType: 'element' as const, linkedId: 'e1' }, { linkedType: 'element' as const, linkedId: 'e2' }] };

beforeEach(() => {
  vi.clearAllMocks();
  createDecision.mockResolvedValue({ id: 'd1', project_id: 'p1' });
  createDecisionLink.mockResolvedValue({});
  addBaseline.mockResolvedValue({});
  addStartingPoints.mockResolvedValue(undefined);
  addProductOption.mockResolvedValue({ sourceError: null });
});

describe('startDecision', () => {
  it('saves the same things whichever page started it: decision, every link, the baseline, ticked starting points', async () => {
    const points = [{ title: 'Extend', approach: 'extend', text: 't' }] as never;
    const { decision, problems } = await startDecision({ ...base, projectId: 'p1', startingPoints: points, storage: memory() });
    expect(decision.id).toBe('d1');
    expect(problems).toEqual([]);
    expect(createDecision).toHaveBeenCalledWith({}, expect.objectContaining({ title: 'Which?', statement: 'need', projectId: 'p1', createdBy: 'u1' }));
    expect(createDecisionLink).toHaveBeenCalledTimes(2);
    expect(addBaseline).toHaveBeenCalledWith(expect.objectContaining({ decisionId: 'd1', projectId: 'p1' }));
    expect(addStartingPoints).toHaveBeenCalledWith('d1', 'u1', points);
  });

  it('omits the project, finding and date when the start has none', async () => {
    await startDecision({ ...base, neededBy: '  ', storage: memory() });
    const sent = (createDecision.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(sent).not.toHaveProperty('projectId');
    expect(sent).not.toHaveProperty('sourceFindingKey');
    expect(sent).not.toHaveProperty('neededBy');
  });

  it('keeps the decision and reports each step that fails, without undoing the rest', async () => {
    createDecisionLink.mockRejectedValueOnce(new Error('link'));
    addBaseline.mockRejectedValueOnce(new Error('baseline'));
    const { decision, problems } = await startDecision({ ...base, storage: memory() });
    expect(decision.id).toBe('d1');
    expect(problems).toHaveLength(2);
    expect(createDecisionLink).toHaveBeenCalledTimes(2);
    expect(reportError).toHaveBeenCalledTimes(2);
  });

  it('holds kept Designer options for the decision page', async () => {
    const storage = memory();
    await startDecision({ ...base, designerOptions: [{ id: 'x', title: 'Opt' } as never], storage });
    expect([...storage.data.keys()].some((k) => k.includes('d1'))).toBe(true);
  });

  it('carries products and the followed option into a product decision, leaving the reporting to its caller', async () => {
    addProductOption.mockResolvedValueOnce({ sourceError: 'A source could not be saved.' });
    const product = { product: 'Product', vendor: 'Vendor', summary: '', sector: 'sector', version: 1, entryCode: 'code' };
    const { problems } = await startDecision({ ...base, followsOptionId: 'opt-1', products: [product], reportProblems: false, storage: memory() });
    expect(createDecision).toHaveBeenCalledWith({}, expect.objectContaining({ followsOptionId: 'opt-1' }));
    expect(addProductOption).toHaveBeenCalledWith(expect.objectContaining({ decisionId: 'd1', userId: 'u1', product }));
    expect(problems).toEqual(['A source could not be saved.']);
    expect(reportError).not.toHaveBeenCalled();
  });
});

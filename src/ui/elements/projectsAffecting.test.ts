import { describe, expect, it } from 'vitest';
import { projectsAffectingElement } from './projectsAffecting';

const p = (id: string, status = 'active') => ({ id, title: `Project ${id}`, status, start_date: null, target_date: null }) as never;
const branch = (projectId: string | null, over: Record<string, unknown> = {}) => ({ title: 'Move quotes', name: 'b', status: 'draft', intent: 'propose', project_id: projectId, ...over }) as never;

describe('projectsAffectingElement', () => {
  it('counts scope and open changes, scope reason first, once per project', () => {
    const rows = projectsAffectingElement('sys', [p('b'), p('a')], [{ projectId: 'a', elementId: 'sys' }, { projectId: 'a', elementId: 'other' }], [branch('a'), branch('b', { intent: 'explore' })]);
    expect(rows.map((r) => r.project.id)).toEqual(['a', 'b']);
    expect(rows[0]?.reasons).toEqual(["in the project's scope", 'change Move quotes (draft)']);
    expect(rows[1]?.reasons).toEqual(['option being compared: Move quotes']);
  });
  it('leaves out closed projects, changes in no project and other elements', () => {
    expect(projectsAffectingElement('sys', [p('c', 'closed')], [{ projectId: 'c', elementId: 'sys' }], [branch(null)])).toEqual([]);
  });
});

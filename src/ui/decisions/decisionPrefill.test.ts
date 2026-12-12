import { describe, expect, it } from 'vitest';
import {
  prefillFromPoorFitSystems,
  prefillFromSeveralSupporters,
  startDecisionFromElementHref,
  decisionPrefillToSearchParams,
  parseDecisionPrefillFromSearchParams,
  prefillFromCapabilityNoSupportersFinding,
  prefillFromCriticalExposedFinding,
  prefillFromCriticalSupportEndFinding,
  prefillFromWeakFitCapabilities,
  prefillFromSystemAtEndOfLife,
  prefillFromSystemWithoutCapability,
  prefillFromWeakCapability,
  prefillFromUnsupportedSystems,
  projectPrefillFromDecisionPrefill,
} from './decisionPrefill';

describe('decisionPrefill', () => {
  it('builds a critical-support-end prefill naming the system in both title and statement', () => {
    const prefill = prefillFromCriticalSupportEndFinding({ id: 'sys-1', name: 'SAP PM' });
    expect(prefill.title).toContain('SAP PM');
    expect(prefill.statement).toContain('SAP PM');
    expect(prefill.sourceFindingKey).toBe('critical-support-end');
    expect(prefill.projectTitle).toBe('Replace SAP PM');
    expect(prefill.projectStatement).toContain('Work out the replacement options');
    expect(prefill.linkedElements).toEqual([{ id: 'sys-1', name: 'SAP PM', type: 'system' }]);
  });

  it('builds a weak-capability prefill naming the capability and its own tone label', () => {
    const prefill = prefillFromWeakCapability({ id: 'cap-1', name: 'Finance' }, 'lifecycle exposure');
    expect(prefill.title).toContain('Finance');
    expect(prefill.statement).toContain('Finance');
    expect(prefill.statement).toContain('lifecycle exposure');
    expect(prefill.sourceFindingKey).toBe('weak-capability');
  });

  it('builds a replacement prefill from one unsupported system, linking it with the capability', () => {
    const prefill = prefillFromUnsupportedSystems({ id: 'cap-1', name: 'Metering' }, [{ id: 'sys-1', name: 'Northgate' }]);
    expect(prefill.title).toBe('Replace Northgate?');
    expect(prefill.statement).toBe('Northgate is no longer supported and supports Metering, with no replacement planned — a decision is needed on what replaces it.');
    expect(prefill.projectTitle).toBe('Replace Northgate');
    expect(prefill.sourceFindingKey).toBe('support-ended');
    expect(prefill.linkedElements).toEqual([
      { id: 'cap-1', name: 'Metering', type: 'capability' },
      { id: 'sys-1', name: 'Northgate', type: 'system' },
    ]);
  });

  it('names every unsupported system when there is more than one', () => {
    const prefill = prefillFromUnsupportedSystems({ id: 'cap-1', name: 'Metering' }, [{ id: 's1', name: 'Northgate' }, { id: 's2', name: 'DUoS' }]);
    expect(prefill.title).toBe('Replace the unsupported systems behind Metering?');
    expect(prefill.statement).toContain('Northgate and DUoS are no longer supported');
    expect(prefill.linkedElements).toHaveLength(3);
  });

  it('builds a critical-exposed prefill naming the system', () => {
    const prefill = prefillFromCriticalExposedFinding({ id: 'sys-2', name: 'Legacy Case System' });
    expect(prefill.title).toContain('Legacy Case System');
    expect(prefill.statement).toContain('Legacy Case System');
    expect(prefill.sourceFindingKey).toBe('critical-exposed');
    expect(prefill.linkedElements).toEqual([{ id: 'sys-2', name: 'Legacy Case System', type: 'system' }]);
  });

  it('builds a capability-no-supporters prefill naming the capability', () => {
    const prefill = prefillFromCapabilityNoSupportersFinding({ id: 'cap-2', name: 'Adult Social Care' });
    expect(prefill.title).toContain('Adult Social Care');
    expect(prefill.statement).toContain('Adult Social Care');
    expect(prefill.statement).toContain('no known supporting system');
    expect(prefill.sourceFindingKey).toBe('capability-no-supporters');
    expect(prefill.projectTitle).toBe('Find support for Adult Social Care');
    expect(prefill.projectStatement).toContain('No system is recorded as supporting Adult Social Care');
    expect(prefill.linkedElements).toEqual([{ id: 'cap-2', name: 'Adult Social Care', type: 'capability' }]);
  });

  it('turns a finding prefill into a project voice without changing its finding or scope', () => {
    const decision = prefillFromCapabilityNoSupportersFinding({ id: 'cap-2', name: 'Adult Social Care' });
    const project = projectPrefillFromDecisionPrefill(decision);
    expect(project.title).toBe('Find support for Adult Social Care');
    expect(project.statement).toBe(decision.projectStatement);
    expect(project.sourceFindingKey).toBe('capability-no-supporters');
    expect(project.linkedElements).toEqual(decision.linkedElements);
    expect(decision.title).toBe('Who supports Adult Social Care?');
  });

  describe('prefillFromWeakFitCapabilities (F6.1: fit visible to directors)', () => {
    it('names the single capability and the tile it lives under', () => {
      const prefill = prefillFromWeakFitCapabilities('Claims', [{ id: 'cap-1', name: 'Claims Intake' }]);
      expect(prefill.title).toContain('Claims');
      expect(prefill.statement).toContain('Claims Intake');
      expect(prefill.statement).toContain('Claims');
      expect(prefill.sourceFindingKey).toBe('poor-fit-director');
      expect(prefill.linkedElements).toEqual([{ id: 'cap-1', name: 'Claims Intake', type: 'capability' }]);
    });

    it('links every poor-fit capability, not just the level-1 tile, for a mixed subtree', () => {
      const capabilities = [
        { id: 'cap-1', name: 'Claims Intake' },
        { id: 'cap-2', name: 'Claims Triage' },
      ];
      const prefill = prefillFromWeakFitCapabilities('Claims', capabilities);
      expect(prefill.statement).toContain('2 capabilities');
      expect(prefill.statement).toContain('Claims Intake');
      expect(prefill.statement).toContain('Claims Triage');
      expect(prefill.linkedElements).toEqual(capabilities.map((c) => ({ ...c, type: 'capability' })));
    });
  });

  it('round-trips through URLSearchParams unchanged', () => {
    const prefill = prefillFromCriticalSupportEndFinding({ id: 'sys-1', name: 'SAP PM' });
    const params = decisionPrefillToSearchParams(prefill);
    const parsed = parseDecisionPrefillFromSearchParams(params);
    // The project-only fields are deliberately not carried in a decision link.
    expect(parsed).toEqual({ title: prefill.title, statement: prefill.statement, sourceFindingKey: prefill.sourceFindingKey, linkedElements: prefill.linkedElements });
  });

  it('round-trips a multi-element prefill (order preserved) through URLSearchParams', () => {
    const prefill = prefillFromWeakFitCapabilities('Claims', [
      { id: 'cap-1', name: 'Claims Intake' },
      { id: 'cap-2', name: 'Claims Triage' },
    ]);
    const params = decisionPrefillToSearchParams(prefill);
    const parsed = parseDecisionPrefillFromSearchParams(params);
    expect(parsed).toEqual({ title: prefill.title, statement: prefill.statement, sourceFindingKey: prefill.sourceFindingKey, linkedElements: prefill.linkedElements });
  });

  it('round-trips a title/statement containing "&" and other URL-hostile characters', () => {
    const prefill = prefillFromWeakCapability({ id: 'cap-1', name: 'Risk & Compliance' }, 'no known supporters');
    const params = decisionPrefillToSearchParams(prefill);
    const parsed = parseDecisionPrefillFromSearchParams(new URLSearchParams(params.toString()));
    expect(parsed).toEqual({ title: prefill.title, statement: prefill.statement, sourceFindingKey: prefill.sourceFindingKey, linkedElements: prefill.linkedElements });
  });

  it('returns null when any expected param is missing (a bare /decisions link, or a stripped param)', () => {
    expect(parseDecisionPrefillFromSearchParams(new URLSearchParams())).toBeNull();
    const partial = decisionPrefillToSearchParams(prefillFromCriticalSupportEndFinding({ id: 'sys-1', name: 'SAP PM' }));
    partial.delete('startElementId');
    expect(parseDecisionPrefillFromSearchParams(partial)).toBeNull();
  });

  it('returns null when the id and name lists come out different lengths (a hand-edited or truncated URL)', () => {
    const params = decisionPrefillToSearchParams(prefillFromCriticalSupportEndFinding({ id: 'sys-1', name: 'SAP PM' }));
    params.append('startElementId', 'sys-2');
    expect(parseDecisionPrefillFromSearchParams(params)).toBeNull();
  });
});

describe('prefillFromSystemAtEndOfLife', () => {
  it('is about the system and names the capability it supports', () => {
    const prefill = prefillFromSystemAtEndOfLife({ id: 'sys-1', name: 'DUoS Billing Engine' }, { id: 'cap-1', name: 'Customer & Metering' }, false);
    expect(prefill.title).toBe('Replace DUoS Billing Engine?');
    expect(prefill.statement).toContain('no replacement recorded');
    expect(prefill.linkedElements.map((e) => e.id)).toEqual(['sys-1', 'cap-1']);
  });
  it('says a replacement is planned when one is', () => {
    const prefill = prefillFromSystemAtEndOfLife({ id: 'sys-1', name: 'A' }, { id: 'cap-1', name: 'B' }, true);
    expect(prefill.statement).toContain('a replacement is planned');
  });
});

describe('startDecisionFromElementHref', () => {
  it('links the element, asks a question about it, and carries no finding key', () => {
    const href = startDecisionFromElementHref('/o/acme/m/main/decisions', { id: 'el-1', name: 'Legacy CRM' });
    const [path, query] = href.split('?');
    expect(path).toBe('/o/acme/m/main/decisions');
    expect(parseDecisionPrefillFromSearchParams(new URLSearchParams(query))).toEqual({ title: 'What should we do about Legacy CRM?', statement: '', sourceFindingKey: '', linkedElements: [{ id: 'el-1', name: 'Legacy CRM' }] });
  });
});

describe('prefillFromSystemWithoutCapability (A2)', () => {
  it('frames retirement as an option to investigate, not a conclusion', () => {
    const prefill = prefillFromSystemWithoutCapability({ id: 'sys-1', name: 'Quote Tool' });
    expect(prefill.sourceFindingKey).toBe('unlinked-systems');
    expect(prefill.title).toBe('Keep, link or retire Quote Tool?');
    expect(prefill.statement).toContain('no capability link recorded');
    expect(prefill.statement).toContain('No business use has been ruled in or out');
    expect(prefill.linkedElements).toEqual([{ id: 'sys-1', name: 'Quote Tool', type: 'system' }]);
  });
});

describe('prefillFromPoorFitSystems', () => {
  const cap = { id: 'c1', name: 'Health, Safety & Environment' };
  it('states the weakness and the reason, links the system and the capability', () => {
    const p = prefillFromPoorFitSystems(cap, [{ id: 's1', name: 'Legacy Spreadsheet', reason: 'Keyed by hand.' }]);
    expect(p.statement).toBe('Legacy Spreadsheet is rated a poor fit for Health, Safety & Environment. Reason: Keyed by hand.');
    expect(p.linkedElements.map((e) => [e.id, e.type])).toEqual([['s1', 'system'], ['c1', 'capability']]);
    expect(p.sourceFindingKey).toBe('poor-fit-system');
  });
  it('says plainly when no reason is recorded, and never puts the capability straight after a verb', () => {
    const p = prefillFromPoorFitSystems(cap, [{ id: 's1', name: 'Legacy Spreadsheet', reason: '' }]);
    expect(p.statement).toContain('No reason is recorded yet.');
    expect(p.title).toBe('What should we do about Legacy Spreadsheet?');
    expect(p.projectTitle).toBe('Fix the fit of Legacy Spreadsheet for Health, Safety & Environment');
  });
});

describe('prefillFromSeveralSupporters', () => {
  const p = prefillFromSeveralSupporters({ id: 'c1', name: 'Run surveys' }, [{ id: 's1', name: 'Survey A' }, { id: 's2', name: 'Survey B' }]);

  it('asks whether it is right to keep more than one, and never assumes one should go', () => {
    expect(p.statement).toBe('2 systems support Run surveys: Survey A, Survey B. Work out whether it is right to keep more than one, or whether to bring them together.');
    expect(p.projectStatement).toContain('keeping them as they are is a fair outcome');
    expect(p.title).not.toMatch(/retire|replace/i);
  });

  it('links every supporter and the capability, and names its finding', () => {
    expect(p.sourceFindingKey).toBe('several-supporters');
    expect(p.linkedElements.map((e) => e.id)).toEqual(['s1', 's2', 'c1']);
  });
});

import { describe, expect, it } from 'vitest';
import { capabilitiesForStartingPoints } from './startingPointCapabilities';

const edge = (type: string, from: string, to: string) => ({ relationship_type: type as 'supports', from_element_id: from, to_element_id: to });
const edges = [edge('supports', 'sys-1', 'cap-1'), edge('supports', 'sys-1', 'cap-2'), edge('enables', 'cap-3', 'stage-1'), edge('supports', 'sys-2', 'cap-1')];

describe('capabilitiesForStartingPoints', () => {
  it('keeps a linked capability as it is', () => {
    expect(capabilitiesForStartingPoints([{ id: 'cap-9', type: 'capability' }], edges)).toEqual(['cap-9']);
  });
  it('turns a system or module into the capabilities it supports', () => {
    expect(capabilitiesForStartingPoints([{ id: 'sys-1', type: 'system' }], edges)).toEqual(['cap-1', 'cap-2']);
    expect(capabilitiesForStartingPoints([{ id: 'sys-1', type: 'container' }], edges)).toEqual(['cap-1', 'cap-2']);
  });
  it('turns a value stream stage into the capabilities that enable it', () => {
    expect(capabilitiesForStartingPoints([{ id: 'stage-1', type: 'value_stream' }], edges)).toEqual(['cap-3']);
  });
  it('lists each capability once, in order of first appearance', () => {
    const got = capabilitiesForStartingPoints([{ id: 'cap-1', type: 'capability' }, { id: 'sys-1', type: 'system' }, { id: 'sys-2', type: 'system' }], edges);
    expect(got).toEqual(['cap-1', 'cap-2']);
  });
  it('gives nothing for a system with no capability link, or an actor', () => {
    expect(capabilitiesForStartingPoints([{ id: 'sys-9', type: 'system' }, { id: 'act-1', type: 'actor' }], edges)).toEqual([]);
  });
});

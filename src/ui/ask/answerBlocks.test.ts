import { describe, expect, it } from 'vitest';
import { answerBlocks } from './answerBlocks';

const ID = '00000000-0000-4000-8000-000000000010';

describe('answerBlocks', () => {
  it('splits paragraphs and bullet lines and pulls citations out of the text', () => {
    const blocks = answerBlocks(`Two systems matter.\n\n- CRM [[element:${ID}]] is critical\n- Nothing else`);
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'item', 'item']);
    expect(blocks[1]?.parts).toEqual([{ kind: 'text', text: 'CRM ' }, { kind: 'citation', of: 'element', id: ID }, { kind: 'text', text: ' is critical' }]);
  });

  it('keeps anything that looks like HTML or a link as plain text', () => {
    const [block] = answerBlocks('<img src=x onerror=alert(1)> [click](https://evil.test)');
    expect(block?.parts).toEqual([{ kind: 'text', text: '<img src=x onerror=alert(1)> [click](https://evil.test)' }]);
  });

  it('does not turn a malformed citation into a link', () => {
    const [block] = answerBlocks('See [[element:not-an-id]].');
    expect(block?.parts.every((p) => p.kind === 'text')).toBe(true);
  });

  it('returns nothing for an empty answer', () => {
    expect(answerBlocks('  ')).toEqual([]);
  });
});

describe('answerBlocks records', () => {
  it('pulls a project, decision or change citation out as its own kind', () => {
    const id = '00000000-0000-4000-8000-000000000020';
    const blocks = answerBlocks(`- [[project:${id}]] and [[decision:${id}]] and [[change:${id}]]`);
    expect(blocks[0]?.parts.flatMap((p) => (p.kind === 'citation' ? [p.of] : []))).toEqual(['project', 'decision', 'change']);
  });
});

describe('answerBlocks layout', () => {
  const A = '00000000-0000-4000-8000-0000000000a1';
  const B = '00000000-0000-4000-8000-0000000000a2';

  it('turns a whole bold line into a heading and bold text inside a line into bold parts, never showing the asterisks', () => {
    const blocks = answerBlocks('**Critical systems**\n\n- [[element:' + A + ']] is **critical**');
    expect(blocks[0]).toMatchObject({ kind: 'heading', parts: [{ kind: 'text', text: 'Critical systems' }] });
    expect(blocks[1]?.parts).toEqual([{ kind: 'citation', of: 'element', id: A }, { kind: 'text', text: ' is ' }, { kind: 'text', text: 'critical', bold: true }]);
  });

  it('leaves an unpaired ** as written', () => {
    expect(answerBlocks('a ** b')[0]?.parts).toEqual([{ kind: 'text', text: 'a ** b' }]);
  });

  it('nests indented bullets, and name-only bullets after a bullet that ends with a colon', () => {
    const indented = answerBlocks(`- 2 systems are unlinked:\n  - [[element:${A}]]\n  - [[element:${B}]]\n- Another`);
    expect(indented.map((b) => (b.kind === 'item' ? b.depth : null))).toEqual([0, 1, 1, 0]);
    const flat = answerBlocks(`- 2 systems are unlinked:\n- [[element:${A}]]\n- [[element:${B}]]\n- The capability [[element:${A}]] has no supporter.`);
    expect(flat.map((b) => (b.kind === 'item' ? b.depth : null))).toEqual([0, 1, 1, 0]);
  });
});

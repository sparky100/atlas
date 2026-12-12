/**
 * ADR-028 §5: turns the assistant's answer into blocks of plain text and
 * verified citations. The text is only ever rendered as text, never as HTML
 * or as a link the model wrote, so the only links on the page are the
 * links this builds from ids the server has already checked.
 */
export type AnswerPart = { kind: 'text'; text: string; bold?: true } | { kind: 'citation'; id: string; of: 'element' | 'project' | 'decision' | 'change' };
export interface AnswerBlock {
  /** `heading` is a short section label the model wrote as a whole bold line (or `## label`). `item` is a bullet; `depth` 1 is nested under the item above it. */
  kind: 'paragraph' | 'heading' | 'item';
  parts: AnswerPart[];
  depth?: 0 | 1;
}

const CITATION = /\[\[(element|project|decision|change):([0-9a-f-]{36})\]\]/g;

/** Splits a piece of text on its verified citations, keeping the bold flag on the text between them. */
function citedParts(text: string, bold: boolean): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION)) {
    const index = match.index;
    if (index > last) parts.push({ kind: 'text', text: text.slice(last, index), ...(bold ? { bold: true as const } : {}) });
    parts.push({ kind: 'citation', of: (match[1] ?? 'element') as 'element' | 'project' | 'decision' | 'change', id: match[2] ?? '' });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last), ...(bold ? { bold: true as const } : {}) });
  return parts;
}

/** `**bold**` becomes bold text (the markers are never shown); an unpaired `**` is left as written. Nothing else is interpreted: no HTML, no links. */
function partsOf(line: string): AnswerPart[] {
  const pieces = line.split('**');
  if (pieces.length < 3 || pieces.length % 2 === 0) return citedParts(line, false);
  return pieces.flatMap((piece, i) => (piece === '' ? [] : citedParts(piece, i % 2 === 1)));
}

/** A whole line that is one bold label, or `## label`: a section heading. A trailing colon is dropped. */
function headingText(line: string): string | null {
  const t = line.trim();
  const bold = /^\*\*([^*]+)\*\*:?$/.exec(t);
  const hash = /^#{1,4}\s+(.+)$/.exec(t);
  const text = (bold?.[1] ?? hash?.[1])?.trim().replace(/:$/, '');
  return text === undefined || text === '' ? null : text;
}

const JUST_A_CITATION = /^\s*\[\[(?:element|project|decision|change):[0-9a-f-]{36}\]\]\s*$/;

export function answerBlocks(answer: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  for (const paragraph of answer.split(/\n\s*\n/)) {
    const lines = paragraph.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '');
    let current: string[] = [];
    // After a bullet that ends with a colon, bullets that are only a name are that bullet's members.
    let introducing = false;
    const flush = () => {
      if (current.length > 0) blocks.push({ kind: 'paragraph', parts: partsOf(current.join(' ').trim()) });
      current = [];
    };
    for (const line of lines) {
      const heading = headingText(line);
      const item = /^(\s*)[-*]\s+(.*)$/.exec(line);
      if (heading !== null) {
        flush();
        introducing = false;
        blocks.push({ kind: 'heading', parts: citedParts(heading, false) });
      } else if (item) {
        flush();
        const body = item[2] ?? '';
        const indented = (item[1] ?? '').length >= 2;
        const member = indented || (introducing && JUST_A_CITATION.test(body));
        blocks.push({ kind: 'item', depth: member && blocks.some((b) => b.kind === 'item') ? 1 : 0, parts: partsOf(body) });
        if (!member) introducing = body.trimEnd().endsWith(':');
      } else {
        introducing = false;
        current.push(line.trim());
      }
    }
    flush();
  }
  return blocks;
}

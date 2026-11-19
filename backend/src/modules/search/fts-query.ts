/** FTS5 syntax characters that are replaced by spaces before tokenising (API.md §5.2). */
const SYNTAX = /["*:^()+\-{}[\],.;/\\'`~!?|&<>=]/g;
const OPERATORS = new Set(['and', 'or', 'not', 'near']);

/**
 * Turns user text into a safe FTS5 MATCH expression: lowercase tokens, operators dropped, every
 * token quoted, prefix `*` on the last one. `rtx 4070` → `"rtx" "4070"*`. Returns undefined when
 * nothing searchable remains.
 */
export function toFtsMatch(q: string): string | undefined {
  const tokens = q
    .normalize('NFKC')
    .toLowerCase()
    .replace(SYNTAX, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !OPERATORS.has(t))
    .slice(0, 12);
  if (tokens.length === 0) return undefined;
  return tokens.map((t, i) => (i === tokens.length - 1 ? `"${t}"*` : `"${t}"`)).join(' ');
}

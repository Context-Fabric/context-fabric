// Colours for the lines of a search template. A result has one node for each line
// that finds something (an atom of the template), in the same order, so a colour
// belongs to a position in the result: 1 is the first such line. They are kept as
// text, `1:blue,3:red`, in the URL.

export const COLOURS = ["blue", "orange", "green", "pink", "purple", "teal", "red", "lime"] as const;
export type Colour = (typeof COLOURS)[number];
export type Colours = Map<number, Colour>;

/** The colour as CSS; the values for light and dark are in styles.css. */
export const cssColour = (colour: Colour): string => `var(--line-${colour})`;

// The lines as the search engine reads them (libs/core/src/search/check/tokens.rs)
const OP = String.raw`[.#&|\[\]<>:=\-]+\S*`;
const NAME = String.raw`[A-Za-z0-9_.\-]+`;
const NOTHING = /^\s*(?:%|$)/;
const QUANTIFIER = /^\s*\/(where|have|without|with|or|-)\/\s*$/;
const ONLY_RELATION = new RegExp(String.raw`^\s*(${OP})\s*$`);
const RELATION = new RegExp(String.raw`^\s*${NAME}\s+${OP}\s+${NAME}\s*$`);
const ATOM = new RegExp(String.raw`^\s*(?:${OP}\s+)?[^ \t=#<>~*]+(?:\s|$)`);

/**
 * The lines of a template (from 0) that find a part of the result, in the order of
 * the result. Not among them: comments, relations between named lines, lines with
 * only features (they belong to the line above), and what is inside a quantifier.
 */
export function atomLines(template: string): number[] {
  const lines: number[] = [];
  let depth = 0;
  template.split("\n").forEach((line, i) => {
    if (NOTHING.test(line)) return;
    const quantifier = QUANTIFIER.exec(line)?.[1];
    if (quantifier) {
      if (quantifier === "-") depth = Math.max(0, depth - 1);
      else if (quantifier !== "have" && quantifier !== "or") depth += 1;
      return;
    }
    if (depth) return;
    const relation = ONLY_RELATION.exec(line)?.[1];
    if ((relation && relation !== ".") || RELATION.test(line) || !ATOM.test(line)) return;
    lines.push(i);
  });
  return lines;
}

export function parseColours(text: string | null | undefined): Colours {
  const colours: Colours = new Map();
  for (const item of (text ?? "").split(",")) {
    const [position, colour] = item.split(":");
    if (/^[1-9]\d*$/.test(position) && (COLOURS as readonly string[]).includes(colour)) {
      colours.set(Number(position), colour as Colour);
    }
  }
  return colours;
}

/** As text for the URL; null without colours. */
export function formatColours(colours: Colours): string | null {
  const items = [...colours].sort(([a], [b]) => a - b).map(([position, colour]) => `${position}:${colour}`);
  return items.length ? items.join(",") : null;
}

/** Give one line a colour, or (null) take it away. */
export function setColour(text: string | null, position: number, colour: Colour | null): string | null {
  const colours = parseColours(text);
  if (colour) colours.set(position, colour);
  else colours.delete(position);
  return formatColours(colours);
}

/** Give every line without a colour one of its own, as long as there are enough. */
export function colourAll(template: string, text: string | null): string | null {
  const colours = parseColours(text);
  atomLines(template).forEach((_, i) => {
    if (colours.has(i + 1)) return;
    const used = [...colours.values()];
    const times = (c: Colour) => used.filter((u) => u === c).length;
    colours.set(i + 1, COLOURS.reduce((best, c) => (times(c) < times(best) ? c : best)));
  });
  return formatColours(colours);
}

/**
 * The colours of the template `from` for the template it was edited into: lines
 * that stayed keep theirs, wherever they are now, and so does the one line that
 * was changed.
 */
export function carryColours(from: string, text: string | null, to: string): string | null {
  if (!text || from === to) return text;
  const colours = parseColours(text);
  const atoms = (template: string) => {
    const lines = template.split("\n");
    return atomLines(template).map((i) => lines[i].trim());
  };
  const a = atoms(from);
  const b = atoms(to);
  const carried: Colours = new Map();
  const keep = (i: number, j: number) => {
    const colour = colours.get(i + 1);
    if (colour) carried.set(j + 1, colour);
  };
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    keep(start, start);
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
    keep(endA, endB);
  }
  if (endA - start === 1 && endB - start === 1) keep(start, start);
  else {
    // the same line further on, else a line that was split off or joined to it
    // (`verse` typed before `clause` is `verseclause` until Enter)
    const part = (x: string, y: string) =>
      x.endsWith(y) || y.endsWith(x) || x.startsWith(y) || y.startsWith(x);
    let next = start;
    for (let i = start; i < endA; i++) {
      const rest = b.slice(next, endB);
      const same = rest.indexOf(a[i]);
      // a line without a colour doesn't take the place of one that has a colour
      const at = same >= 0 || !colours.has(i + 1) ? same : rest.map((line) => part(a[i], line)).lastIndexOf(true);
      if (at < 0) continue;
      keep(i, next + at);
      next += at + 1;
    }
  }
  return formatColours(carried);
}

/** Per node of a result its colour; for a node found by two lines, that of the first with a colour. */
export function hitColours(nodes: number[], colours: Colours): Map<number, string> | undefined {
  if (!colours.size) return undefined;
  const hits = new Map<number, string>();
  nodes.forEach((node, i) => {
    const colour = colours.get(i + 1);
    if (colour && !hits.has(node)) hits.set(node, cssColour(colour));
  });
  return hits;
}

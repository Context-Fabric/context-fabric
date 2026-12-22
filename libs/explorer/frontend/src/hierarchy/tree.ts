import type { HierarchyRow } from "../types";

// The tree of a chapter's clause atoms: which rows are folded away, and which
// lines and boxes run through each row that is shown. A row's place is its level
// (`tab`); folding goes by level, as the tree looks, not by mother.

/** Per row with something under it: the number of the last row under it. */
export function lastUnder(rows: HierarchyRow[]): Map<number, number> {
  const last = new Map<number, number>();
  const open: HierarchyRow[] = [];
  const close = (level: number, before: number) => {
    while (open.length && open[open.length - 1].tab >= level) {
      const row = open.pop()!;
      if (before > row.number) last.set(row.number, before);
    }
  };
  for (const row of rows) {
    close(row.tab, row.number - 1);
    open.push(row);
  }
  close(-1, rows.length);
  return last;
}

export interface Line {
  tab: number;
}

export interface Box {
  tab: number;
  speech: boolean;
  /** Whether its first or last shown row is this one. */
  starts: boolean;
  ends: boolean;
}

export interface ShownRow {
  row: HierarchyRow;
  lines: Line[];
  boxes: Box[];
  /** How many rows are under it, and whether they are folded away. */
  under: number;
  folded: boolean;
}

/** The rows to show, with the rows under those in `folded` left out. */
export function shownRows(rows: HierarchyRow[], folded: ReadonlySet<number>): ShownRow[] {
  const last = lastUnder(rows);
  const shown: HierarchyRow[] = [];
  let hiddenUntil = 0;
  for (const row of rows) {
    if (row.number <= hiddenUntil) continue;
    shown.push(row);
    if (folded.has(row.number)) hiddenUntil = last.get(row.number) ?? 0;
  }
  const barred = rows.filter((r) => r.bar);
  const boxed = rows.filter((r) => r.box);
  return shown.map((row, i) => {
    const next = shown[i + 1]?.number ?? Infinity;
    const levels = barred.filter((r) => r.bar![0] <= row.number && row.number <= r.bar![1]).map((r) => r.tab);
    return {
      row,
      lines: [...new Set(levels)].sort((a, b) => a - b).map((tab) => ({ tab })),
      boxes: boxed
        .filter((r) => r.number <= row.number && row.number <= r.box!)
        .map((r) => ({ tab: r.tab, speech: r.speech, starts: r.number === row.number, ends: next > r.box! })),
      under: (last.get(row.number) ?? row.number) - row.number,
      folded: folded.has(row.number) && last.has(row.number),
    };
  });
}

/** Without the rows that hide `number`, so that it is shown. */
export function unfoldTo(rows: HierarchyRow[], folded: ReadonlySet<number>, number: number): Set<number> {
  const last = lastUnder(rows);
  return new Set([...folded].filter((n) => !(n < number && number <= (last.get(n) ?? n))));
}

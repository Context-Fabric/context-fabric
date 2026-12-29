import type { CorpusCard } from "../types";

// Which open texts can be shown verse by verse next to each other: a user's own
// corpus may have other sections, or none (`notAligned` on its card says why).

/** The address that reads a corpus on its own, in Panes. */
export function panesUrl(corpus: string): string {
  return `/?${new URLSearchParams({ c0: corpus })}`;
}

/** The corpus whose chapters the rows of Parallel follow: the reference (the
 * BHSA), else the first text that lines up with others, else the first with
 * three levels of sections, else the first. */
export function leadOf(
  reference: string | null,
  candidates: string[],
  cards: Record<string, CorpusCard | undefined>,
): string | null {
  if (reference) return reference;
  return (
    candidates.find((n) => cards[n] && !cards[n]!.notAligned) ??
    candidates.find((n) => (cards[n]?.sectionTypes.length ?? 0) >= 3) ??
    candidates[0] ??
    null
  );
}

/** Whether differences leave a corpus out because of its script: only texts in
 * Hebrew script are compared. */
export function otherScript(card: Pick<CorpusCard, "script"> | undefined): string | null {
  return card?.script && card.script !== "Hebrew" ? card.script : null;
}

/** Why a pane doesn't follow a passage of another corpus. */
export function noCounterpart(corpus: string, ref: string, notAligned: string | null | undefined): string {
  return notAligned
    ? `${corpus} doesn't follow the other panes: ${notAligned}.`
    : `${corpus} has no counterpart of ${ref}.`;
}

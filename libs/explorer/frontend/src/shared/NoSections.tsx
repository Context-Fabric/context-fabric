import type { CorpusCard } from "../types";
import { navigate } from "../ui";
import { panesUrl } from "./alignment";

/** Reads a corpus that doesn't line up with other texts on its own, in Panes. */
export function PanesLink({ corpus, children }: { corpus: string; children: string }) {
  return (
    <button type="button" onClick={() => navigate(panesUrl(corpus))} className="text-woad hover:underline">
      {children}
    </button>
  );
}

/** For an interface that reads by chapter: why it can't show this corpus. */
export function NoSections({ card }: { card: CorpusCard }) {
  return (
    <div className="max-w-prose p-10">
      <p className="mb-2">
        {card.name} can't be shown here{card.notAligned ? `: ${card.notAligned}` : ""}.
      </p>
      <p>
        <PanesLink corpus={card.name}>Open it in Panes</PanesLink>
      </p>
    </div>
  );
}

import { describe, expect, it } from "vitest";
import type { CorpusCard } from "../types";
import { leadOf, noCounterpart, otherScript, panesUrl } from "./alignment";

const card = (sectionTypes: string[], notAligned: string | null, script: string | null = "Hebrew") =>
  ({ sectionTypes, notAligned, script }) as CorpusCard;
const cards = {
  letters: card(["volume", "letter"], "its sections are volume and letter, not book, chapter and verse", "Latin"),
  tablets: card(["tablet", "column", "line"], "its sections are …", "Latin"),
  kjv: card(["book", "chapter", "verse"], null, "Latin"),
};

describe("corpora that may not line up", () => {
  it("follows the reference, else a text that lines up", () => {
    expect(leadOf("bhsa", ["letters"], cards)).toBe("bhsa");
    expect(leadOf(null, ["letters", "tablets", "kjv"], cards)).toBe("kjv");
    expect(leadOf(null, ["letters", "tablets"], cards)).toBe("tablets");
    expect(leadOf(null, ["letters"], cards)).toBe("letters");
    expect(leadOf(null, [], cards)).toBeNull();
    // cards that aren't there yet
    expect(leadOf(null, ["kjv"], {})).toBe("kjv");
  });

  it("compares only texts in Hebrew script", () => {
    expect(otherScript(cards.kjv)).toBe("Latin");
    expect(otherScript(card([], null))).toBeNull();
    expect(otherScript(card([], null, null))).toBeNull();
    expect(otherScript(undefined)).toBeNull();
  });

  it("says why a pane doesn't follow", () => {
    expect(noCounterpart("kjv", "Genesis 60", null)).toBe("kjv has no counterpart of Genesis 60.");
    expect(noCounterpart("letters", "Genesis 1", cards.letters.notAligned)).toContain("volume and letter");
  });

  it("opens a corpus in Panes", () => {
    expect(panesUrl("my text")).toBe("/?c0=my+text");
  });
});

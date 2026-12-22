import { describe, expect, it } from "vitest";
import { showsPassage } from "../state";
import type { HierarchyRow } from "../types";
import { clauseType, functionName, instruction, motherTitle, textType, verb } from "./codes";
import { lastUnder, shownRows, unfoldTo } from "./tree";

const row = (number: number, tab: number, change: Partial<HierarchyRow> = {}): HierarchyRow => ({
  node: 100 + number,
  number,
  verse: 1,
  typ: "WayX",
  tab,
  code: 200,
  mother: null,
  motherLabel: "",
  relation: null,
  kind: "clause",
  textType: "N",
  paragraph: "1",
  instruction: "..",
  verb: "3sgM",
  bar: null,
  box: null,
  speech: false,
  phrases: [],
  ...change,
});

// 1 ┬ 2 ─ 3
//   └ 4 ─ 5
const rows = [row(1, 0), row(2, 2, { bar: [2, 3], box: 3, speech: true }), row(3, 3), row(4, 1), row(5, 2)];
const numbers = (folded: number[]) => shownRows(rows, new Set(folded)).map((s) => s.row.number);

describe("the tree", () => {
  it("knows what is under each row", () => {
    expect([...lastUnder(rows)].sort((a, b) => a[0] - b[0])).toEqual([[1, 5], [2, 3], [4, 5]]);
  });

  it("folds what is under a row away", () => {
    expect(numbers([])).toEqual([1, 2, 3, 4, 5]);
    expect(numbers([2])).toEqual([1, 2, 4, 5]);
    expect(numbers([1, 4])).toEqual([1]);
    // nothing under it
    expect(numbers([5])).toEqual([1, 2, 3, 4, 5]);
  });

  it("draws lines and boxes beside the rows they run along", () => {
    const shown = shownRows(rows, new Set());
    expect(shown.map((s) => s.lines.map((l) => l.tab))).toEqual([[], [2], [2], [], []]);
    expect(shown[1].boxes).toEqual([{ tab: 2, speech: true, starts: true, ends: false }]);
    expect(shown[2].boxes).toEqual([{ tab: 2, speech: true, starts: false, ends: true }]);
  });

  it("closes a box at its last shown row", () => {
    const shown = shownRows(rows, new Set([2]));
    expect(shown[1].boxes).toEqual([{ tab: 2, speech: true, starts: true, ends: true }]);
    expect(shown[1]).toMatchObject({ folded: true, under: 1 });
  });

  it("unfolds only what hides a row", () => {
    expect([...unfoldTo(rows, new Set([1, 2, 4]), 5)]).toEqual([2]);
    expect([...unfoldTo(rows, new Set([2, 4]), 2)]).toEqual([2, 4]);
  });
});

describe("the codes in words", () => {
  it("names clause types", () => {
    expect(clauseType("NmCl")).toBe("Nominal clause");
    expect(clauseType("WayX")).toBe("Wayyiqtol clause, with a subject");
    expect(clauseType("WXQt")).toBe("Clause with we- and the subject before the qatal");
    expect(clauseType("xYq0")).toBe("Clause with something before the yiqtol, without a subject after it");
    expect(clauseType("ZIm0")).toBe("Clause that begins with the imperative, without a subject after it");
  });

  it("explains every verbal clause type of the BHSA", () => {
    const types =
      "Way0 WayX xYq0 WQt0 xQt0 ZIm0 xQtX WxY0 ZYq0 ZQt0 xYqX WxQ0 XQtl XYqt WXQt WQtX WXYq WYq0 WIm0 ZQtX ZYqX " +
      "WxQX WxYX WYqX xIm0 WxI0 WXIm ZImX XImp WImX xImX NmCl InfC Ptcp Ellp Defc Voct AjCl CPen MSyn InfA XPos Reop";
    for (const t of types.split(" ")) expect(clauseType(t), t).not.toBe(t);
  });

  it("names the other codes", () => {
    expect(verb("3sgM")).toBe("third person singular masculine");
    expect(verb("-plF")).toBe("plural feminine");
    expect(verb("----")).toBe("");
    expect(textType("?NQ")).toBe("unknown › narrative › quotation");
    expect(instruction(".#")).toBe("new paragraph");
    expect(instruction("cq")).toBe("casus pendens, direct speech");
    expect(instruction("..")).toBe("");
    expect(functionName("Su")).toBe("Subject");
    expect(functionName("ap")).toBe("Apposition");
  });

  it("says how a clause atom is connected", () => {
    expect(motherTitle(row(2, 1, { kind: "relation", relation: "Attr", mother: 1, code: 12 }))).toBe(
      "Relation to its mother: attributive clause (clause atom 1; relation code 12)",
    );
    expect(motherTitle(row(1, 0, { kind: "root" }))).toContain("root");
  });
});

it("keeps the hierarchy's passage in step, as when reading", () => {
  expect(["read", "hierarchy", "search", "lexicon"].map((v) => showsPassage(v as never))).toEqual([true, true, false, false]);
});

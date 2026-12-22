import { describe, expect, it } from "vitest";
import cases from "../../../tests/data/atom-lines.json";
import {
  atomLines,
  carryColours,
  colourAll,
  COLOURS,
  formatColours,
  hitColours,
  parseColours,
  setColour,
} from "./colours";

describe("the lines that find a part of the result", () => {
  // tests/test_search_lines.py compares the same templates with real results
  it.each(cases)("$template", ({ template, lines }) => {
    expect(atomLines(template)).toEqual(lines);
  });
  it("reads Windows line ends", () => {
    expect(atomLines("clause\r\n/without/\r\n  word\r\n/-/\r\n  phrase\r\n")).toEqual([0, 4]);
  });
});

describe("colours in the URL", () => {
  it("are read and written, leaving out what is not a colour", () => {
    expect(formatColours(parseColours("3:red,1:blue"))).toBe("1:blue,3:red");
    expect(formatColours(parseColours("0:red,x:blue,2:url(x),,4"))).toBeNull();
    expect(parseColours(null).size).toBe(0);
  });
  it("are set and taken away per line", () => {
    expect(setColour(null, 2, "green")).toBe("2:green");
    expect(setColour("1:blue,2:green", 2, null)).toBe("1:blue");
    expect(setColour("1:blue", 1, null)).toBeNull();
  });
});

describe("colouring all lines", () => {
  it("gives each line its own colour and leaves the chosen ones", () => {
    expect(colourAll("clause\n  phrase\n    word", null)).toBe("1:blue,2:orange,3:green");
    expect(colourAll("clause\n  phrase\n    word", "2:blue")).toBe("1:orange,2:blue,3:green");
  });
  it("starts again when there are more lines than colours", () => {
    const nine = parseColours(colourAll(Array(COLOURS.length + 1).fill("word").join("\n"), null));
    expect(nine.get(COLOURS.length + 1)).toBe(COLOURS[0]);
  });
});

describe("colours when the template is edited", () => {
  const from = "clause\n  phrase\n    word sp=verb";
  const colours = "1:blue,3:red";
  it("stay with a line that is changed", () => {
    expect(carryColours(from, colours, "clause\n  phrase\n    word sp=ver")).toBe(colours);
  });
  it("move with their lines when one is added or removed", () => {
    expect(carryColours(from, colours, "verse\n  clause\n    phrase\n      word sp=verb")).toBe("2:blue,4:red");
    expect(carryColours(from, colours, "clause\n    word sp=verb")).toBe("1:blue,2:red");
    expect(carryColours(from, colours, "phrase")).toBeNull();
  });
  it("stay with a line when another is typed in front of it", () => {
    let [template, now]: [string, string | null] = [from, colours];
    for (const typed of ["v", "ve", "ver", "vers", "verse", "verse\n"]) {
      const next = typed + from;
      now = carryColours(template, now, next);
      template = next;
    }
    expect(now).toBe("2:blue,4:red");
    // and back again, by deleting the line break
    expect(carryColours(template, now, `verse${from}`)).toBe(colours);
  });
  it("do not go to another template", () => {
    expect(carryColours(from, colours, "book\n  verse\n    lex")).toBeNull();
    expect(carryColours(from, null, "word")).toBeNull();
  });
});

describe("colours of a result", () => {
  it("are those of the lines, the first one for a node found twice", () => {
    const hits = hitColours([10, 20, 10], parseColours("2:red,3:blue"));
    expect([...hits!]).toEqual([
      [20, "var(--line-red)"],
      [10, "var(--line-blue)"],
    ]);
    expect(hitColours([10], new Map())).toBeUndefined();
  });
});

import { useQuery } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { api } from "../api";
import { Cite, citePassage } from "../Cite";
import { displayRef, scriptClass } from "../display/Display";
import { Navigator, useStartRef } from "../read/ReadView";
import type { CorpusCard, HierarchyRow, ViewSettings } from "../types";
import { clauseType, functionName, instruction, motherTitle, textType, verb } from "./codes";
import { lastUnder, shownRows, unfoldTo, type ShownRow } from "./tree";

// A chapter as a tree of clause atoms, as in the ETCBC's CTT files (Coded Text
// Tabulated): a row per clause atom, indented by its level, with its codes. In
// Hebrew script everything is mirrored: the tree grows from the right.

interface Props {
  corpus: CorpusCard;
  passageRef: string | null;
  settings: ViewSettings;
  onOpen: (ref: string) => void;
  onInspect: (node: number) => void;
  onHover: (node: number | null, target?: Element) => void;
  compact?: boolean;
  note?: string | null;
}

type Script = "hebrew" | "translit";

interface Preferences {
  script: Script;
  codes: boolean;
  /** Codes beside other panes, where they leave little room for the text. */
  codesCompact: boolean;
}

const KEY = "cfabric-browser/hierarchy";

function loadPreferences(): Preferences {
  const standard: Preferences = { script: "hebrew", codes: true, codesCompact: false };
  try {
    return { ...standard, ...JSON.parse(window.localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return standard;
  }
}

const STEP = 1.25; // rem per level
const TEXT = 1.35; // rem from a row's level to its text, for the fold button

const at = (tab: number, extra = 0): string => `${tab * STEP + extra}rem`;

// the columns before the tree: heading, what it is, width
const COLUMNS = [
  ["Verb", "Person, number and gender of the predicate", "w-[3rem]"],
  ["Type", "Type of the clause atom", "w-[3rem]"],
  ["Mother", "The clause atom it depends on: its type, or the relation", "w-[5.4rem]"],
  ["Text", "Text type: N narrative, D discursive, Q quotation, ? unknown", "w-[4rem]"],
  ["Par.", "Paragraph number", "w-[7rem]"],
  ["No.", "Number of the clause atom in the chapter", "w-[2.2rem]"],
  ["Level", "Level in the tree, and subtypes", "w-[3rem]"],
] as const;

interface RowProps {
  shown: ShownRow;
  script: Script;
  scriptCls: string;
  codes: boolean;
  firstOfVerse: boolean;
  tone: "self" | "mother" | "daughter" | null;
  marked: boolean;
  onFold: (number: number) => void;
  onGo: (number: number) => void;
  onPoint: (number: number | null) => void;
  onInspect: (node: number) => void;
  onHover: Props["onHover"];
}

const TONES = {
  self: "bg-woad-soft",
  mother: "bg-gold-leaf",
  daughter: "bg-woad-soft/60",
};

const Row = memo(function Row({
  shown,
  script,
  scriptCls,
  codes,
  firstOfVerse,
  tone,
  marked,
  onFold,
  onGo,
  onPoint,
  onInspect,
  onHover,
}: RowProps) {
  const { row, lines, boxes, under, folded } = shown;
  const cell = "shrink-0 truncate";
  const subtypes = instruction(row.instruction);
  return (
    <li
      data-number={row.number}
      onMouseEnter={() => onPoint(row.number)}
      onMouseLeave={() => onPoint(null)}
      className={`flex items-stretch ${tone ? TONES[tone] : ""} ${marked ? "outline outline-1 -outline-offset-1 outline-gold" : ""}`}
    >
      <div className="flex shrink-0 items-baseline gap-2 py-0.5 pe-2 font-mono text-[12px] leading-[1.7rem] text-stone">
        <span dir="ltr" className={`w-[2rem] shrink-0 text-end tabular-nums ${firstOfVerse ? "font-semibold text-ink" : "opacity-50"}`}>
          {row.verse}
        </span>
        {codes ? (
          <>
            <span dir="ltr" className={`${cell} ${COLUMNS[0][2]}`} title={verb(row.verb) || "No verb"}>
              {row.verb === "----" ? "–" : row.verb}
            </span>
            <span dir="ltr" className={`${cell} ${COLUMNS[1][2]} text-ink`} title={clauseType(row.typ)}>
              {row.typ}
            </span>
            {row.mother !== null ? (
              <button
                type="button"
                dir="ltr"
                className={`${cell} ${COLUMNS[2][2]} text-start hover:text-woad hover:underline`}
                title={motherTitle(row)}
                onClick={() => onGo(row.mother!)}
              >
                {row.motherLabel}
              </button>
            ) : (
              <span dir="ltr" className={`${cell} ${COLUMNS[2][2]}`} title={motherTitle(row)}>
                {row.motherLabel}
              </span>
            )}
            <span dir="ltr" className={`${cell} ${COLUMNS[3][2]}`} title={`Text type: ${textType(row.textType)}`}>
              {row.textType}
            </span>
            <span dir="ltr" className={`${cell} ${COLUMNS[4][2]}`} title={`Paragraph ${row.paragraph}`}>
              {row.paragraph}
            </span>
            <span dir="ltr" className={`${cell} ${COLUMNS[5][2]} text-end tabular-nums`}>
              {row.number}
            </span>
            <span
              dir="ltr"
              className={`${cell} ${COLUMNS[6][2]} text-end tabular-nums`}
              title={`Level ${row.tab}${subtypes ? `: ${subtypes}` : ""}`}
            >
              {row.tab}
              {row.instruction}
            </span>
          </>
        ) : null}
      </div>
      <div className="relative flex-1" style={{ paddingInlineStart: at(row.tab, TEXT) }}>
        {boxes.map((b) => (
          <span
            key={b.tab}
            aria-hidden
            className={`absolute inset-y-0 end-0 border-s ${
              b.speech ? "border-woad bg-woad/5" : "border-dashed border-rule-strong"
            } ${b.starts ? "border-t" : ""} ${b.ends ? "border-b" : ""}`}
            style={{ insetInlineStart: at(b.tab) } as CSSProperties}
          />
        ))}
        {lines.map((l) => (
          <span
            key={l.tab}
            aria-hidden
            className="absolute inset-y-0 w-px bg-stone/50"
            style={{ insetInlineStart: at(l.tab, -0.3) } as CSSProperties}
          />
        ))}
        {under > 0 ? (
          <button
            type="button"
            className="absolute top-0.5 z-10 w-[1.1rem] text-center text-[11px] leading-[1.7rem] text-stone hover:text-woad"
            style={{ insetInlineStart: at(row.tab, 0.15) } as CSSProperties}
            aria-expanded={!folded}
            aria-label={folded ? `Unfold clause atom ${row.number}` : `Fold clause atom ${row.number}`}
            title={folded ? `Show the ${under} under it` : `Fold away the ${under} under it`}
            onClick={() => onFold(row.number)}
          >
            {folded ? "+" : "−"}
          </button>
        ) : null}
        <p className="relative m-0 min-w-[16rem] py-0.5 leading-[1.7rem]">
          {row.phrases.map((p, i) => (
            // without codes the text runs on: a prefix stays with its word
            <span key={i} className={codes ? "me-3 inline-block" : undefined}>
              {p.atoms.map((atom, j) => (
                <span key={j}>
                  {j > 0 ? <span className="px-1 text-stone">/ </span> : null}
                  {atom.map((w) => (
                    <span
                      key={w.node}
                      className={`plain-word ${script === "hebrew" ? scriptCls : "font-mono text-[13px]"}`}
                      style={{ lineHeight: "1.7rem" }}
                      onClick={() => onInspect(w.node)}
                      onMouseEnter={(e) => onHover(w.node, e.currentTarget)}
                      onMouseLeave={() => onHover(null)}
                    >
                      {script === "hebrew" ? w.text : w.translit}
                    </span>
                  ))}
                </span>
              ))}
              {codes
                ? p.tags.map((t, j) => (
                    <bdi key={j} dir="ltr" className="ms-0.5 font-mono text-[11px] text-gold-deep" title={functionName(t)}>
                      {t}
                    </bdi>
                  ))
                : null}
            </span>
          ))}
          {folded ? (
            <span dir="ltr" className="text-[12px] text-stone">
              +{under}
            </span>
          ) : null}
        </p>
      </div>
    </li>
  );
});

/** How a row is related to the one pointed at. */
function toneOf(row: HierarchyRow, pointed: HierarchyRow | null): RowProps["tone"] {
  if (!pointed) return null;
  if (row.number === pointed.number) return "self";
  if (row.number === pointed.mother) return "mother";
  return row.mother === pointed.number ? "daughter" : null;
}

const BUTTON = "rounded border border-rule-strong px-2.5 py-1 text-[13px] hover:bg-woad-soft";

export function HierarchyView({
  corpus,
  passageRef,
  settings,
  onOpen,
  onInspect,
  onHover,
  compact = false,
  note = null,
}: Props) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const prefer = (change: Partial<Preferences>) => {
    const next = { ...preferences, ...change };
    setPreferences(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // not kept
    }
  };
  const { script } = preferences;
  const codes = compact ? preferences.codesCompact : preferences.codes;
  const startRef = useStartRef(corpus, passageRef === null);
  const ref = passageRef ?? startRef;
  const chapter = useQuery({
    queryKey: ["hierarchy", corpus.name, ref, settings.fmt],
    queryFn: () => api.hierarchy(corpus.name, ref!, settings.fmt),
    enabled: ref !== null,
    placeholderData: (previous) => previous,
  });
  const data = chapter.data;
  const rows = useMemo(() => data?.rows ?? [], [data]);

  const [navOpen, setNavOpen] = useState(false);
  const [folded, setFolded] = useState<ReadonlySet<number>>(new Set());
  const [pointed, setPointed] = useState<number | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [goal, setGoal] = useState<number | null>(null);

  // another chapter starts unfolded, at the verse asked for
  useEffect(() => {
    setFolded(new Set());
    setPointed(null);
    setCopied(null);
    setGoal(data?.verse ? (data.rows.find((r) => r.verse === data.verse)?.number ?? null) : null);
  }, [data]);

  useEffect(() => {
    if (goal === null) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-number="${goal}"]`);
    const view = scroller.current;
    if (!row || !view) return;
    // up or down only: scrollIntoView could also move a wide tree sideways
    const offset = row.getBoundingClientRect().top - view.getBoundingClientRect().top;
    view.scrollBy({ top: offset - view.clientHeight / 2 });
  }, [goal, folded]);

  const shown = useMemo(() => shownRows(rows, folded), [rows, folded]);
  const foldable = useMemo(() => lastUnder(rows), [rows]);

  const onFold = useCallback((number: number) => {
    setGoal(null);
    setFolded((f) => {
      const next = new Set(f);
      if (!next.delete(number)) next.add(number);
      return next;
    });
  }, []);
  const onGo = useCallback(
    (number: number) => {
      setFolded((f) => unfoldTo(rows, f, number));
      setGoal(number);
    },
    [rows],
  );

  const copy = async () => {
    if (!data) return;
    try {
      const response = await fetch(api.hierarchyTextUrl(corpus.name, data.ref));
      if (!response.ok) throw new Error(response.statusText);
      await navigator.clipboard.writeText(await response.text());
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  const direction = script === "hebrew" ? corpus.display.direction : "ltr";
  const scriptCls = scriptClass(corpus.display, corpus.display.direction);
  const pointedRow = pointed === null ? null : (rows[pointed - 1] ?? null);
  const open = (r: string) => {
    setNavOpen(false);
    onOpen(r);
  };

  return (
    <div className={`grid h-full min-h-0 grid-cols-1 ${compact ? "" : "md:grid-cols-[16rem_1fr]"}`}>
      <aside
        className={`${navOpen ? "flex" : "hidden"} max-h-[60vh] min-h-0 border-b border-rule ${
          compact ? "" : "md:flex md:max-h-none md:border-b-0 md:border-e"
        }`}
      >
        <Navigator corpus={corpus} path={data?.path ?? []} onOpen={open} />
      </aside>
      <section className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-5 py-2.5">
          <button
            type="button"
            aria-expanded={navOpen}
            onClick={() => setNavOpen((o) => !o)}
            className={`rounded border border-rule-strong px-2.5 py-0.5 text-[13px] ${compact ? "" : "md:hidden"}`}
          >
            Passages
          </button>
          <h1 className="text-[20px] font-semibold">{displayRef(data?.ref ?? ref ?? corpus.title)}</h1>
          <div className="flex items-center gap-1 text-[13px]">
            {(["prev", "next"] as const).map((side) => (
              <button
                key={side}
                type="button"
                disabled={!data?.[side]}
                onClick={() => data?.[side] && onOpen(data[side].ref)}
                className="rounded px-2 py-0.5 hover:bg-woad-soft disabled:opacity-40"
                title={data?.[side] ? displayRef(data[side].ref) : undefined}
              >
                {side === "prev" ? "Previous" : "Next"}
              </button>
            ))}
          </div>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[13px]" title="The codes before the tree and after each phrase">
              <input
                type="checkbox"
                checked={codes}
                onChange={(e) => prefer(compact ? { codesCompact: e.target.checked } : { codes: e.target.checked })}
                className="accent-[var(--woad)]"
              />
              Codes
            </label>
            <button
              type="button"
              className={BUTTON}
              disabled={!foldable.size}
              onClick={() => {
                setGoal(null);
                // down to the clause atoms at the first two levels
                setFolded(folded.size ? new Set() : new Set([...foldable.keys()].filter((n) => rows[n - 1].tab > 0)));
              }}
            >
              {folded.size ? "Unfold all" : "Fold all"}
            </button>
            {data ? (
              <>
                <button type="button" className={BUTTON} onClick={copy} title="In the fixed-width layout of the ETCBC's CTT files">
                  {copied === "yes" ? "Copied" : copied === "failed" ? "Could not copy" : "Copy as CTT"}
                </button>
                <a
                  className={BUTTON}
                  href={api.hierarchyTextUrl(corpus.name, data.ref)}
                  download
                  title="In the fixed-width layout of the ETCBC's CTT files"
                >
                  Download CTT
                </a>
                <Cite text={(software, date) => citePassage(corpus, data.ref, software, date)} />
              </>
            ) : null}
            <div className="flex rounded border border-rule-strong text-[13px]" role="group" aria-label="Script">
              {(["hebrew", "translit"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={script === s}
                  onClick={() => prefer({ script: s })}
                  className="px-3 py-1 aria-pressed:bg-woad aria-pressed:text-vellum"
                >
                  {s === "hebrew" ? "Hebrew" : "Transliteration"}
                </button>
              ))}
            </div>
          </div>
        </header>
        {note ? <p className="px-5 pt-3 text-[13px] text-stone">{note}</p> : null}
        <div ref={scroller} dir={direction} className={`min-h-0 flex-1 overflow-auto ${chapter.isFetching ? "opacity-70" : ""}`}>
          {chapter.error ? (
            <p dir="ltr" className="p-5 text-madder">
              {String((chapter.error as Error).message)}
            </p>
          ) : !data ? (
            <p dir="ltr" className="p-5 text-stone">
              Loading…
            </p>
          ) : (
            <div className="w-full min-w-min px-3 pb-6">
              <div className="sticky top-0 z-20 flex gap-2 border-b border-rule bg-vellum py-1 font-mono text-[11px] text-stone">
                <span dir="ltr" className="w-[2rem] shrink-0 text-end">
                  V.
                </span>
                {codes
                  ? COLUMNS.map(([name, title, width], i) => (
                      <span key={name} dir="ltr" title={title} className={`${width} shrink-0 ${i > 4 ? "text-end" : ""}`}>
                        {name}
                      </span>
                    ))
                  : null}
              </div>
              <ol ref={list} className="m-0 list-none p-0">
                {shown.map((s, i) => (
                  <Row
                    key={s.row.node}
                    shown={s}
                    script={script}
                    scriptCls={scriptCls}
                    codes={codes}
                    firstOfVerse={shown[i - 1]?.row.verse !== s.row.verse}
                    tone={toneOf(s.row, pointedRow)}
                    marked={goal === s.row.number}
                    onFold={onFold}
                    onGo={onGo}
                    onPoint={setPointed}
                    onInspect={onInspect}
                    onHover={onHover}
                  />
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

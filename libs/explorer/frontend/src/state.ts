import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReadBy, ViewSettings } from "./types";
import { formatColours, parseColours } from "./search/colours";
import { useUrlState } from "./shared/urlState";

const searchOnly = () => window.location.search;

// Everything that identifies what you are looking at lives in the URL, so a view
// can be bookmarked and shared. Display preferences are kept per browser.

export type View = "read" | "search" | "lexicon" | "hierarchy";

/** Whether a view shows a passage, which synchronised reading keeps in step. */
export const showsPassage = (view: View): boolean => view === "read" || view === "hierarchy";

/** What one pane shows. A workspace has one or more panes side by side. */
export interface Pane {
  corpus: string | null;
  view: View;
  ref: string | null; // passage being read
  by: ReadBy; // by the corpus' own sections, or by biblical book (DSS)
  query: string; // search template
  search: string | null; // id of the current search
  result: number | null; // expanded result
  lex: number | null; // lexeme shown in the lexicon
  ask: string | null; // where the search came from, if a model proposed it (shared/asked.ts)
  colours: string | null; // of the template's lines, `1:blue,3:red` (search/colours.ts)
}

export interface Workspace {
  panes: Pane[];
  sync: boolean; // keep the passages of reading panes in step
  diff: boolean; // mark where the texts of reading panes differ
}

export const MAX_PANES = 4;

export function emptyPane(corpus: string | null = null): Pane {
  return { corpus, view: "read", ref: null, by: "sections", query: "", search: null, result: null, lex: null, ask: null, colours: null };
}

// URL keys per pane: c0, v0, ref0, ... ; links without an index are pane 0.
function parsePane(p: URLSearchParams, i: number): Pane | null {
  const key = (k: string) => p.get(`${k}${i}`) ?? (i === 0 ? p.get(k) : null);
  const corpus = key("c");
  const view = key("v");
  if (corpus === null && view === null && i > 0) return null;
  const result = key("r");
  const lex = key("lx");
  return {
    corpus,
    view: view === "search" || view === "lexicon" || view === "hierarchy" ? view : "read",
    ref: key("ref"),
    by: key("by") === "books" ? "books" : "sections",
    query: key("q") ?? "",
    search: key("s"),
    result: result === null ? null : Number(result),
    lex: lex === null ? null : Number(lex),
    ask: key("a"),
    colours: formatColours(parseColours(key("k"))),
  };
}

function parse(search: string = window.location.search): Workspace {
  const p = new URLSearchParams(search);
  const panes: Pane[] = [];
  for (let i = 0; i < MAX_PANES; i++) {
    const pane = parsePane(p, i);
    if (pane === null) break;
    panes.push(pane);
  }
  return { panes: panes.length ? panes : [emptyPane()], sync: p.get("sync") === "1", diff: p.get("diff") === "1" };
}

export function serialize(ws: Workspace): string {
  const p = new URLSearchParams();
  ws.panes.forEach((pane, i) => {
    if (pane.corpus) p.set(`c${i}`, pane.corpus);
    p.set(`v${i}`, pane.view);
    if (pane.ref) p.set(`ref${i}`, pane.ref);
    if (pane.by === "books") p.set(`by${i}`, "books");
    if (pane.query) p.set(`q${i}`, pane.query);
    if (pane.search) p.set(`s${i}`, pane.search);
    if (pane.result !== null) p.set(`r${i}`, String(pane.result));
    if (pane.lex !== null) p.set(`lx${i}`, String(pane.lex));
    if (pane.ask) p.set(`a${i}`, pane.ask);
    if (pane.colours) p.set(`k${i}`, pane.colours);
  });
  if (ws.sync) p.set("sync", "1");
  if (ws.diff) p.set("diff", "1");
  return `?${p.toString()}`;
}

export interface WorkspaceActions {
  updatePane: (index: number, change: Partial<Pane>, push?: boolean) => void;
  /** Change several panes at once (e.g. when passages are kept in step). */
  updatePanes: (changes: Map<number, Partial<Pane>>, push?: boolean) => void;
  addPane: (pane: Pane) => void;
  removePane: (index: number) => void;
  setSync: (sync: boolean) => void;
  setDiff: (diff: boolean) => void;
  /** Replace the whole workspace, e.g. with a saved one (given as a URL query string). */
  load: (search: string) => void;
}

export function useWorkspace(): [Workspace, WorkspaceActions] {
  const [ws, commit] = useUrlState(parse, serialize, searchOnly);

  const actions = useMemo<WorkspaceActions>(
    () => ({
      updatePane: (index, change, push = false) =>
        commit(
          (w) => ({ ...w, panes: w.panes.map((p, i) => (i === index ? { ...p, ...change } : p)) }),
          push,
        ),
      updatePanes: (changes, push = false) =>
        commit((w) => ({ ...w, panes: w.panes.map((p, i) => ({ ...p, ...changes.get(i) })) }), push),
      addPane: (pane) =>
        commit((w) => (w.panes.length >= MAX_PANES ? w : { ...w, panes: [...w.panes, pane] }), true),
      removePane: (index) =>
        commit((w) => (w.panes.length <= 1 ? w : { ...w, panes: w.panes.filter((_, i) => i !== index) }), true),
      setSync: (sync) => commit((w) => ({ ...w, sync }), false),
      setDiff: (diff) => commit((w) => ({ ...w, diff }), false),
      load: (search) => commit(() => parse(search), true),
    }),
    [commit],
  );

  return [ws, actions];
}

// per-browser preferences; storage may be unavailable (private windows)

const SETTINGS_KEY = "cfabric-browser/settings";

const DEFAULT_SETTINGS: ViewSettings = {
  fmt: null,
  hideTypes: true,
  standardFeatures: false,
  showNodes: false,
  showTypes: true,
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // not persisted; the setting still applies to this session
  }
}

export function useSettings(): [ViewSettings, (change: Partial<ViewSettings>) => void] {
  const [settings, setSettings] = useState<ViewSettings>(() => load(SETTINGS_KEY, DEFAULT_SETTINGS));
  const update = useCallback((change: Partial<ViewSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...change };
      save(SETTINGS_KEY, next);
      return next;
    });
  }, []);
  return [settings, update];
}

export type Theme = "light" | "dark";

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const stored = window.localStorage.getItem("cfabric-browser/theme");
      if (stored === "light" || stored === "dark") return stored;
    } catch {
      // fall through to the system preference
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem("cfabric-browser/theme", next);
      } catch {
        // not persisted
      }
      return next;
    });
  }, []);

  return [theme, toggle];
}

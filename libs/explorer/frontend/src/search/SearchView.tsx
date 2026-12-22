import { useQuery, useQueryClient } from "@tanstack/react-query";
import { decodeAsked, encodeAsked } from "../shared/asked";
import { AskedLine, ProposalCard } from "../shared/Proposals";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api";
import { Cite, citeSearch } from "../Cite";
import type { Pane } from "../state";
import type { CorpusCard, Problem, SearchStatus, ViewSettings } from "../types";
import { ColourButtons } from "./ColourMenu";
import { carryColours, parseColours, type Colours } from "./colours";
import { QueryEditor } from "./Editor";
import { Download } from "./Download";
import { ResultList } from "./ResultList";
import { Stats } from "./Stats";

const HISTORY_KEY = "cfabric-browser/history";
const HISTORY_SIZE = 20;

export function loadHistory(corpus: string): string[] {
  try {
    const all = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "{}");
    return Array.isArray(all[corpus]) ? all[corpus] : [];
  } catch {
    return [];
  }
}

export function remember(corpus: string, template: string): string[] {
  const list = [template, ...loadHistory(corpus).filter((t) => t !== template)].slice(0, HISTORY_SIZE);
  try {
    const all = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "{}");
    all[corpus] = list;
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(all));
  } catch {
    // history is a convenience; searching works without it
  }
  return list;
}

/** Follow a search's status with server-sent events. */
/** Whether the server no longer knows a search (it restarted, or the search expired). */
export function useSearchGone(id: string | null): boolean {
  const { error } = useQuery({
    queryKey: ["search", id],
    queryFn: () => api.status(id!),
    enabled: id !== null,
    retry: false,
    // asked again when shown: the server may have restarted, or the search expired
    staleTime: 0,
  });
  return error instanceof ApiError && error.status === 404;
}

export function useSearchStatus(id: string | null): SearchStatus | null {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: ["search", id],
    queryFn: () => api.status(id!),
    enabled: id !== null,
    retry: false,
    // a running search changes; its events may have stopped
    staleTime: 0,
  });

  useEffect(() => {
    if (!id || !data || (data.state !== "running" && data.state !== "queued")) return;
    const source = api.events(id);
    source.addEventListener("status", (event) => {
      const status: SearchStatus = JSON.parse((event as MessageEvent).data);
      client.setQueryData(["search", id], status);
      if (status.state !== "running" && status.state !== "queued") source.close();
    });
    source.onerror = () => source.close();
    return () => source.close();
    // reconnect only when the search changes, not on every status update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, data?.state === "running" || data?.state === "queued"]);

  return data ?? null;
}

/** The colours for the results of a search, whose template may have been edited since. */
export function useResultColours(template: string, colours: string | null, status: SearchStatus | null): Colours {
  const searched = status?.template ?? template;
  return useMemo(() => parseColours(carryColours(template, colours, searched)), [template, colours, searched]);
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export type Tab = "results" | "stats";

interface StatusProps {
  status: SearchStatus;
  onCancel: () => void;
  onDownload: () => void;
  corpus: CorpusCard;
  tab: Tab;
  /** Without it, the line offers no switch between results and statistics. */
  onTab?: (tab: Tab) => void;
  /** where the search came from, if a model proposed it, for the citation */
  ask?: string | null;
}

export function StatusLine({ status, onCancel, onDownload, corpus, tab, onTab, ask = null }: StatusProps) {
  const seconds = status.elapsed < 10 ? status.elapsed.toFixed(2) : status.elapsed.toFixed(1);
  const results = `${formatCount(status.count)} ${status.count === 1 ? "result" : "results"}`;
  let text: string;
  switch (status.state) {
    case "queued":
      text = "Waiting for a free search worker…";
      break;
    case "running":
      text = `Searching… ${results} so far`;
      break;
    case "done":
      text = status.truncated
        ? `First ${results} (stopped at the limit) in ${seconds}s`
        : `${results} in ${seconds}s`;
      break;
    case "timeout":
      text = `Stopped after ${status.timeout}s with ${results}. Narrow the template, or raise --timeout.`;
      break;
    case "cancelled":
      text = `Stopped with ${results}`;
      break;
    default:
      text = "The search failed";
  }
  const running = status.state === "running" || status.state === "queued";
  const finished = !running && status.state !== "failed";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-4 py-2.5 text-[14px]">
      <span role="status" className={status.state === "timeout" ? "text-madder" : ""}>
        {text}
      </span>
      {status.count > 0 && onTab ? (
        <div className="flex gap-0.5 text-[13px]" role="group" aria-label="Show">
          {(["results", "stats"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => onTab(t)}
              className="rounded px-2.5 py-0.5 hover:bg-woad-soft aria-pressed:bg-ink aria-pressed:text-vellum"
            >
              {t === "results" ? "Results" : "Statistics"}
            </button>
          ))}
        </div>
      ) : null}
      {running ? (
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-rule-strong px-2.5 py-0.5 text-[13px] hover:border-madder hover:text-madder"
        >
          Stop
        </button>
      ) : null}
      {finished && status.count > 0 ? (
        <div className="ms-auto">
          <Cite
            text={(software, date) =>
              citeSearch(corpus, status.template, status.count, status.truncated, software, date, decodeAsked(ask))
            }
          />
        </div>
      ) : null}
      {finished && status.count > 0 ? (
        <button
          type="button"
          onClick={onDownload}
          className="text-[13px] text-woad hover:underline"
          title="One row per result, as TSV or for Excel; choose extra feature columns"
        >
          Download…
        </button>
      ) : null}
    </div>
  );
}

export function Problems({ problems }: { problems: Problem[] }) {
  if (!problems.length) return null;
  return (
    <ul className="flex flex-col gap-1.5 rounded border border-madder/40 bg-madder-soft px-3 py-2 text-[13px]" role="alert">
      {problems.map((p, i) => (
        <li key={i}>
          {p.line ? <span className="font-mono text-[12px] text-madder">line {p.line} </span> : null}
          {p.message}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  corpus: CorpusCard;
  template: string;
  searchId: string | null;
  expanded: number | null;
  settings: ViewSettings;
  /** colours of the template's lines, `1:blue,3:red` */
  colours: string | null;
  onColours: (colours: string | null) => void;
  onTemplate: (template: string, colours: string | null) => void;
  onSearch: (id: string | null) => void;
  /** where the search came from, if a model proposed it (`shared/asked.ts`) */
  ask?: string | null;
  /** a proposal taken: its template, and where it came from */
  onProposal?: (template: string, ask: string | null) => void;
  onExpand: (index: number | null) => void;
  onOpenPassage: (ref: string) => void;
  /** Other open corpora, which "Search all corpora" also searches. */
  otherCorpora?: string[];
  onOpenPane?: (pane: Pane) => void;
  /** In a narrow pane the editor sits above the results. */
  compact?: boolean;
}

interface OtherSearch {
  corpus: string;
  id: string | null;
  problems: Problem[];
}

/** One corpus in the comparison: its live count, and a way to see the results. */
function OtherCount({
  other,
  template,
  colours,
  onOpenPane,
}: {
  other: OtherSearch;
  template: string;
  colours: string | null;
  onOpenPane?: (pane: Pane) => void;
}) {
  const status = useSearchStatus(other.id);
  let text: string;
  if (other.problems.length) text = other.problems[0].message;
  else if (!status) text = "Starting…";
  else if (status.state === "running" || status.state === "queued") text = `${formatCount(status.count)} so far`;
  else if (status.state === "done") text = `${formatCount(status.count)}${status.truncated ? "+" : ""}`;
  else if (status.state === "failed") text = status.problems[0]?.message ?? "Failed";
  else text = `stopped at ${formatCount(status.count)}`;
  const canShow = status && status.count > 0 && onOpenPane;
  return (
    <li className="flex items-baseline gap-3 py-1">
      <span className="w-24 shrink-0 truncate font-semibold">{other.corpus}</span>
      <span className={`min-w-0 flex-1 truncate tabular-nums ${other.problems.length ? "text-stone" : ""}`} title={text}>
        {text}
      </span>
      {canShow ? (
        <button
          type="button"
          onClick={() =>
            onOpenPane({
              corpus: other.corpus,
              view: "search",
              ref: null,
              by: "sections",
              query: template,
              search: status.id,
              result: null,
              lex: null,
              ask: null,
              colours,
            })
          }
          className="shrink-0 text-[13px] text-woad hover:underline"
        >
          Show
        </button>
      ) : null}
    </li>
  );
}

export function SearchView({
  corpus,
  template,
  searchId,
  expanded,
  settings,
  colours,
  onColours,
  onTemplate,
  onSearch,
  onExpand,
  onOpenPassage,
  otherCorpora = [],
  onOpenPane,
  compact = false,
  ask = null,
  onProposal,
}: Props) {
  const status = useSearchStatus(searchId);
  const gone = useSearchGone(searchId);
  const [others, setOthers] = useState<{ template: string; searches: OtherSearch[] } | null>(null);
  const [tab, setTab] = useState<Tab>("results");
  const [downloading, setDownloading] = useState(false);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [starting, setStarting] = useState(false);
  const [history, setHistory] = useState<string[]>(() => loadHistory(corpus.name));
  const { data: features } = useQuery({
    queryKey: ["features", corpus.name],
    queryFn: () => api.features(corpus.name),
  });

  // `given`: a template to run instead of the editor's (a proposal)
  const run = useCallback(async (given?: string) => {
    const query = typeof given === "string" ? given : template;
    if (!query.trim()) return;
    setStarting(true);
    setProblems([]);
    try {
      const started = await api.search(corpus.name, query);
      setHistory(remember(corpus.name, query));
      onSearch(started.id);
    } catch (e) {
      if (e instanceof ApiError && e.problems.length) setProblems(e.problems);
      else setProblems([{ kind: "error", line: null, message: String(e instanceof Error ? e.message : e) }]);
    } finally {
      setStarting(false);
    }
  }, [corpus.name, template, onSearch]);

  const runEverywhere = useCallback(async () => {
    if (!template.trim()) return;
    await run();
    const searches = await Promise.all(
      otherCorpora.map(async (name): Promise<OtherSearch> => {
        try {
          const started = await api.search(name, template);
          return { corpus: name, id: started.id, problems: [] };
        } catch (e) {
          const problems =
            e instanceof ApiError && e.problems.length
              ? e.problems
              : [{ kind: "error" as const, line: null, message: String(e instanceof Error ? e.message : e) }];
          return { corpus: name, id: null, problems };
        }
      }),
    );
    setOthers({ template, searches });
  }, [template, run, otherCorpora]);

  // a saved workspace or shared link may point at a search the server no longer
  // has (searches live in its memory): search again with the same template
  const [rerun, setRerun] = useState<string | null>(null);
  useEffect(() => {
    if (gone && searchId && rerun !== searchId && template.trim()) {
      setRerun(searchId);
      run();
    }
  }, [gone, searchId, rerun, template, run]);

  const shownProblems = problems.length ? problems : (status?.problems ?? []);
  const running = status?.state === "running" || status?.state === "queued";
  const resultColours = useResultColours(template, colours, status);

  return (
    <div
      className={`grid h-full min-h-0 grid-cols-1 ${
        compact ? "grid-rows-[minmax(0,auto)_minmax(0,1fr)]" : "md:grid-cols-[minmax(20rem,26rem)_1fr]"
      }`}
    >
      <aside
        className={`flex min-h-0 flex-col gap-3 overflow-y-auto border-rule p-4 ${
          compact ? "max-h-[45vh] border-b" : "md:border-e"
        }`}
      >
        {onProposal ? (
          <ProposalCard
            corpora={[corpus.name]}
            onRun={(p, asked) => {
              onProposal(p.template, encodeAsked(asked));
              void run(p.template);
            }}
            onEdit={(p, asked) => onProposal(p.template, encodeAsked(asked))}
          />
        ) : null}
        <h2 className="text-[13px] text-stone">Search template</h2>
        <AskedLine asked={decodeAsked(ask)} template={template} />
        <QueryEditor
          corpus={corpus.name}
          value={template}
          nodeTypes={corpus.nodeTypes.map((t) => t.type)}
          typeCounts={Object.fromEntries(corpus.nodeTypes.map((t) => [t.type, t.count]))}
          features={features?.features ?? []}
          onChange={(t) => onTemplate(t, carryColours(template, colours, t))}
          onRun={() => void run()}
          colours={colours}
          onColours={onColours}
        />
        <ColourButtons template={template} colours={colours} onColours={onColours} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void run()}
            disabled={starting || running || !template.trim()}
            className="rounded bg-woad px-4 py-1.5 text-[14px] font-semibold text-vellum disabled:opacity-50"
          >
            Search
          </button>
          {otherCorpora.length ? (
            <button
              type="button"
              onClick={runEverywhere}
              disabled={starting || running || !template.trim()}
              className="rounded border border-rule-strong px-3 py-1.5 text-[14px] hover:border-woad disabled:opacity-50"
              title={`Also search ${otherCorpora.join(", ")}`}
            >
              Search all corpora
            </button>
          ) : (
            <span className="text-[12px] text-stone">or Ctrl+Enter</span>
          )}
        </div>
        <Problems problems={shownProblems} />
        {others && others.template === template ? (
          <section>
            <h2 className="mb-1 text-[13px] text-stone">In the other corpora</h2>
            <ul className="flex flex-col text-[14px]">
              {others.searches.map((o) => (
                <OtherCount key={o.corpus} other={o} template={others.template} colours={colours} onOpenPane={onOpenPane} />
              ))}
            </ul>
          </section>
        ) : null}
        {history.length ? (
          <section className="mt-2">
            <h2 className="mb-1 text-[13px] text-stone">Recent searches</h2>
            <ul className="flex flex-col">
              {history.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    onClick={() => onTemplate(t, t === template ? colours : null)}
                    className="w-full truncate rounded px-1.5 py-1 text-left font-mono text-[12px] hover:bg-woad-soft"
                    title={t}
                  >
                    {t.trim().replace(/\n\s*/g, " / ")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
      <section className="flex min-h-0 flex-col">
        {downloading && status ? (
          <Download search={status} fmt={settings.fmt} onClose={() => setDownloading(false)} />
        ) : null}
        {status ? (
          <>
            <StatusLine
              status={status}
              onCancel={() => api.cancel(status.id)}
              onDownload={() => setDownloading(true)}
              corpus={corpus}
              tab={tab}
              onTab={setTab}
              ask={ask}
            />
            <div className="min-h-0 flex-1">
              {status.count > 0 && tab === "stats" ? (
                <Stats search={status} corpus={corpus} onOpenPassage={onOpenPassage} />
              ) : status.count > 0 ? (
                <ResultList
                  search={status}
                  colours={resultColours}
                  settings={settings}
                  expanded={expanded}
                  onExpand={onExpand}
                  onOpenPassage={onOpenPassage}
                />
              ) : status.state === "done" ? (
                <p className="p-6 text-stone">
                  Nothing matches this template. Check the feature values, or loosen a constraint.
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <Intro corpus={corpus} onTry={(t) => onTemplate(t, null)} />
        )}
      </section>
    </div>
  );
}

function Intro({ corpus, onTry }: { corpus: CorpusCard; onTry: (t: string) => void }) {
  const types = corpus.nodeTypes.filter((t) => !t.isSlot).map((t) => t.type);
  const slot = corpus.slotType;
  const container = corpus.display.condenseType ?? types[types.length - 1] ?? slot;
  const example = `${container}\n  ${slot}`;
  return (
    <div className="max-w-[38rem] p-8 text-[15px] leading-relaxed">
      <h1 className="mb-3 text-[22px] font-semibold">Search {corpus.title.split(" = ").pop()}</h1>
      <p className="mb-3">
        Write a search template: one object per line, with indentation for what lies inside what, and
        features to narrow it down. Templates are the same as in the Text-Fabric browser.
      </p>
      <p className="mb-3">
        Results can be downloaded as a spreadsheet. Features in the template become columns; write{" "}
        <code className="font-mono text-[13px]">sp*</code> to add a feature with any value.
      </p>
      <p className="mb-4 text-stone">
        Object types in this corpus: {types.concat(slot).join(", ")}.
      </p>
      <button
        type="button"
        onClick={() => onTry(example)}
        className="rounded border border-rule-strong px-3 py-1 font-mono text-[13px] hover:border-woad"
      >
        Try “{example.replace("\n  ", " / ")}”
      </button>
    </div>
  );
}

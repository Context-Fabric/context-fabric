import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import { panesUrl } from "./shared/alignment";
import type { OwnCorpus } from "./types";
import { navigate } from "./ui";

const BUTTON = "shrink-0 rounded border border-rule-strong px-3 py-1 text-[13px] hover:border-woad disabled:opacity-50";

/** Whether Parallel and the other interfaces that follow a verse can use it. */
const linesUp = (c: OwnCorpus) => c.check?.find((line) => line.what === "parallel")?.ok !== false;

/** The user's own corpora: a folder anywhere on this computer, opened and
 * checked, with what works and what doesn't in words. */
export function OwnCorpora({
  onOpen,
  onClose,
  inPanes,
}: {
  onOpen: (corpus: string) => void;
  onClose: () => void;
  /** In Panes every corpus can be shown; elsewhere one that doesn't line up opens in Panes. */
  inPanes: boolean;
}) {
  const client = useQueryClient();
  const [folder, setFolder] = useState("");
  // those opened here, whose check is shown
  const [started, setStarted] = useState<string[]>([]);
  const { data, error } = useQuery({
    queryKey: ["own"],
    queryFn: api.own,
    staleTime: 0, // jobs and files change
    retry: false,
    refetchInterval: (q) => (q.state.data?.corpora.some((c) => c.job?.state === "running") ? 500 : false),
  });
  const onStarted = (entry: OwnCorpus) => {
    // show the running job straight away, so that a finished job of before isn't taken for this one
    client.setQueryData(["own"], (old: { enabled: boolean; corpora: OwnCorpus[] } | undefined) =>
      old ? { ...old, corpora: [...old.corpora.filter((c) => c.name !== entry.name), entry] } : old,
    );
    setStarted((names) => [...names.filter((n) => n !== entry.name), entry.name]);
    void client.invalidateQueries({ queryKey: ["own"] });
  };
  const add = useMutation({
    mutationFn: (f: string) => api.addOwn(f),
    onSuccess: (entry) => {
      setFolder("");
      onStarted(entry);
    },
  });
  const open = useMutation({ mutationFn: (name: string) => api.openOwn(name), onSuccess: onStarted });
  const remove = useMutation({
    mutationFn: (name: string) => api.removeOwn(name),
    onSuccess: () => client.invalidateQueries({ queryKey: ["own"] }),
  });

  const corpora = data?.enabled ? data.corpora : [];
  const ready = corpora.filter((c) => c.open).map((c) => c.name).join(",");
  useEffect(() => {
    if (!ready) return;
    void client.invalidateQueries({ queryKey: ["corpora"] });
    void client.invalidateQueries({ queryKey: ["library"] });
  }, [ready, client]);

  if (error) {
    return (
      <section className="border-t border-rule pt-3">
        <h3 className="text-[15px] font-semibold">Your own corpora</h3>
        <p className="text-[13px] text-madder" role="alert">
          {String((error as Error).message)}
        </p>
      </section>
    );
  }
  if (!data?.enabled) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (folder.trim()) add.mutate(folder);
  };
  const show = (c: OwnCorpus) => {
    if (inPanes || linesUp(c)) return onOpen(c.name);
    onClose();
    navigate(panesUrl(c.name));
  };
  const problem = add.error ?? open.error ?? remove.error;

  return (
    <section className="flex flex-col gap-2 border-t border-rule pt-3">
      <h3 className="text-[15px] font-semibold">Your own corpora</h3>
      <p className="text-[13px] text-stone">
        A corpus in Text-Fabric format, from any folder on this computer. The files stay where they are.{" "}
        <a href="/guide/own-corpora.html" target="_blank" rel="noreferrer" className="text-woad hover:underline">
          How to prepare one
        </a>
      </p>
      <form onSubmit={submit} className="flex gap-2">
        <input
          type="text"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          placeholder="Folder of the corpus"
          aria-label="Folder of the corpus"
          spellCheck={false}
          className="min-w-0 flex-1 rounded border border-rule-strong bg-vellum px-2.5 py-1 text-[14px] placeholder:text-stone"
        />
        <button type="submit" disabled={add.isPending || !folder.trim()} className={BUTTON}>
          Open folder
        </button>
      </form>
      {problem ? (
        <p className="text-[13px] text-madder" role="alert">
          {String((problem as Error).message)}
        </p>
      ) : null}
      <ul className="flex flex-col">
        {corpora.map((c) => {
          const running = c.job?.state === "running";
          return (
            <li key={c.name} className="flex flex-col gap-1.5 border-b border-rule py-2 last:border-b-0">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-[12px] text-stone [overflow-wrap:anywhere]">{c.folder}</p>
                  {!c.present ? (
                    <p className="text-[13px] text-madder">There is no corpus in this folder any more.</p>
                  ) : null}
                  {c.job?.state === "failed" ? (
                    <p className="text-[13px] text-madder" role="alert">
                      {c.job.error}
                    </p>
                  ) : null}
                </div>
                {running ? (
                  <span className="shrink-0 text-[13px] text-stone" role="status">
                    Preparing…
                  </span>
                ) : (
                  <>
                    {c.open ? (
                      <button type="button" onClick={() => show(c)} className={BUTTON}>
                        {inPanes || linesUp(c) ? "Show" : "Show in Panes"}
                      </button>
                    ) : c.present ? (
                      <button
                        type="button"
                        disabled={open.isPending}
                        onClick={() => open.mutate(c.name)}
                        className={BUTTON}
                      >
                        {c.job?.state === "failed" ? "Try again" : "Open"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(c.name)}
                      title="Take it off this list; the files stay where they are"
                      className={BUTTON}
                    >
                      Remove from list
                    </button>
                  </>
                )}
              </div>
              {running ? (
                <p className="text-[13px] text-stone">The first time, a large corpus can take a few minutes.</p>
              ) : null}
              {!running && c.open && c.check && started.includes(c.name) ? (
                <ul className="flex flex-col gap-0.5 rounded bg-vellum px-3 py-2 text-[13px]" aria-label="What works">
                  {c.check.map((line) => (
                    <li key={line.what} className="flex gap-2">
                      <span className={line.ok ? "text-woad" : "text-stone"} aria-label={line.ok ? "Works" : "Doesn't work"}>
                        {line.ok ? "✓" : "–"}
                      </span>
                      <span className={line.ok ? "" : "text-stone"}>{line.text}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

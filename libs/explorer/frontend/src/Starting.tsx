import { Component, useEffect, useState, type ReactNode } from "react";
import { reportPage } from "./page";

// What the window shows when there is no interface (yet): never nothing.

function Reload() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="self-start rounded bg-woad px-3 py-1 font-semibold text-vellum"
    >
      Reload
    </button>
  );
}

/** Shown until the server has answered; after a while with a way out. */
export function Starting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="flex flex-col gap-3 p-10 text-stone">
      <p>Starting…</p>
      {slow ? (
        <>
          <p>This takes longer than usual.</p>
          <Reload />
        </>
      ) : null}
    </main>
  );
}

/** An error in the interface: a message instead of an empty page. */
export class Failure extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown) {
    reportPage("error", error instanceof Error ? (error.stack ?? error.message) : String(error));
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="flex max-w-[40rem] flex-col gap-3 p-10">
        <h1 className="text-[22px] font-semibold">Something went wrong</h1>
        <p>CACCHT Explorer could not show this page. Your notes and workspaces are safe.</p>
        <p className="text-[13px] text-stone">{error.message}</p>
        <Reload />
        <p>
          If it keeps happening, <a href="/" className="text-woad underline">go to the start page</a>.
        </p>
      </main>
    );
  }
}

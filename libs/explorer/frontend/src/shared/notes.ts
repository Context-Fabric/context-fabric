import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "../api";
import { queryClient } from "../queryClient";

// The user's own notes and bookmarks on verses. The server keeps them in a file
// on this computer (cfabric_browser/notes.py), so they don't depend on the
// address the program runs at. Only when the server can be reached by others
// are they kept in this web browser. They also go into exported workspaces;
// they are never sent anywhere else.

const KEY = "cfabric-browser/notes";
/** Where the notes of earlier versions stay after they moved to the file. */
const MOVED = "cfabric-browser/notes-moved";
const FORMAT = "cfabric-browser-notes";

export interface Note {
  text: string;
  /** A bookmark: the verse is starred. */
  starred: boolean;
  /** ISO date of the last change. */
  updated: string;
}

/** Per corpus, per verse reference (`Genesis 1:3`), its note. */
export type Notes = Record<string, Record<string, Note>>;

interface Kept {
  /** Whether the server keeps the notes; else this web browser does. */
  enabled: boolean;
  notes: Notes;
}

function loadLocal(): Notes {
  try {
    const raw = window.localStorage.getItem(KEY);
    const notes = raw ? JSON.parse(raw) : {};
    return notes && typeof notes === "object" ? notes : {};
  } catch {
    return {};
  }
}

function storeLocal(notes: Notes): Kept {
  window.localStorage.setItem(KEY, JSON.stringify(notes));
  return { enabled: false, notes };
}

/** All notes; those an earlier version kept in this web browser move to the server's file once. */
async function fetchNotes(): Promise<Kept> {
  const kept = await api.notes();
  const local = loadLocal();
  if (!kept.enabled) return { enabled: false, notes: local };
  if (Object.keys(local).length === 0) return kept;
  const all = await api.importNotes(local);
  try {
    // kept as a copy, but not moved again: a note deleted later stays deleted
    window.localStorage.setItem(MOVED, JSON.stringify(local));
    window.localStorage.removeItem(KEY);
  } catch {
    // moved again next time, which changes nothing: the newer note wins
  }
  return all;
}

const QUERY = {
  queryKey: ["notes"],
  queryFn: fetchNotes,
  staleTime: 0, // another window may have changed them
  refetchOnWindowFocus: true,
};

export async function allNotes(): Promise<Notes> {
  return (await queryClient.fetchQuery(QUERY)).notes;
}

// one change at a time, in the order they were made
let last: Promise<unknown> = Promise.resolve();

function change(work: (kept: Kept) => Promise<Kept> | Kept): Promise<void> {
  const next = last.then(async () => {
    const kept: Kept = queryClient.getQueryData<Kept>(QUERY.queryKey) ?? (await queryClient.fetchQuery<Kept>(QUERY));
    const result = await work(kept);
    await queryClient.cancelQueries({ queryKey: QUERY.queryKey });
    queryClient.setQueryData(QUERY.queryKey, result);
  });
  last = next.catch(() => {});
  return next;
}

/** Add imported notes; on the same verse, the newer note wins. */
export function mergeNotes(current: Notes, imported: Notes): Notes {
  const merged: Notes = { ...current };
  for (const [corpus, verses] of Object.entries(imported ?? {})) {
    if (!verses || typeof verses !== "object") continue;
    merged[corpus] = { ...merged[corpus] };
    for (const [ref, note] of Object.entries(verses)) {
      if (!note || typeof note.text !== "string") continue;
      const mine = merged[corpus][ref];
      if (!mine || (note.updated ?? "") > (mine.updated ?? "")) {
        merged[corpus][ref] = { text: note.text, starred: Boolean(note.starred), updated: note.updated ?? "" };
      }
    }
  }
  return merged;
}

export function importNotes(imported: Notes): Promise<void> {
  return change((kept) => (kept.enabled ? api.importNotes(imported) : storeLocal(mergeNotes(loadLocal(), imported))));
}

/** The file with all notes, as `notesFromFile` reads it. */
export function notesFile(notes: Notes): string {
  return JSON.stringify({ format: FORMAT, version: 1, saved: new Date().toISOString(), notes }, null, 2);
}

/** The notes in an exported file (of notes, or of a workspace), or null if it has none. */
export function notesFromFile(data: unknown): Notes | null {
  const notes = data && typeof data === "object" ? (data as { notes?: unknown }).notes : null;
  return notes && typeof notes === "object" && !Array.isArray(notes) ? (notes as Notes) : null;
}

export function countNotes(notes: Notes): number {
  return Object.values(notes).reduce((n, verses) => n + Object.keys(verses ?? {}).length, 0);
}

/** The notes of a corpus, and a way to change one; a note without text or star is removed. */
export function useNotes(corpus: string): {
  notes: Record<string, Note>;
  ready: boolean;
  error: Error | null;
  save: (ref: string, note: Omit<Note, "updated">) => Promise<void>;
} {
  const query = useQuery(QUERY);
  const save = useCallback(
    (ref: string, note: Omit<Note, "updated">) =>
      change((kept) => {
        if (kept.enabled) return api.setNote(corpus, ref, note);
        const all = loadLocal();
        const verses = { ...all[corpus] };
        if (note.text.trim() || note.starred) verses[ref] = { ...note, updated: new Date().toISOString() };
        else delete verses[ref];
        return storeLocal({ ...all, [corpus]: verses });
      }),
    [corpus],
  );
  return { notes: query.data?.notes[corpus] ?? {}, ready: query.data !== undefined, error: query.error, save };
}

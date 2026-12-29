"""The user's notes and bookmarks on verses, kept in a file of their own.

They used to be in the web storage of the browser (or of the program's
window), which belongs to one address: on another port the notes seemed gone.
Now they are in `~/.cfabric/annotations/notes.json`::

    {"format": "cfabric-browser-notes", "version": 1,
     "notes": {"bhsa": {"Genesis 1:3": {"text": ..., "starred": ..., "updated": ...}}}}

An export of all notes has the same form. A file that can't be read is never
overwritten: reading and saving fail with a message until it is repaired or
moved away.
"""

from __future__ import annotations

import datetime
import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any

NOTES = "~/.cfabric/annotations/notes.json"
FORMAT = "cfabric-browser-notes"
VERSION = 1

# corpus name -> verse reference -> note
Notes = dict[str, dict[str, dict[str, Any]]]


class NotesError(Exception):
    """The notes can't be read or saved."""


def _clean(note: Any) -> dict[str, Any] | None:
    """A note as we keep it, or None for something that isn't one."""
    if not isinstance(note, dict) or not isinstance(note.get("text"), str):
        return None
    return {
        "text": note["text"],
        "starred": bool(note.get("starred")),
        "updated": str(note.get("updated") or ""),
    }


def merge(current: Notes, imported: Any) -> Notes:
    """`current` with the imported notes; on the same verse, the newer note wins."""
    merged = {corpus: dict(verses) for (corpus, verses) in current.items()}
    if not isinstance(imported, dict):
        return merged
    for corpus, verses in imported.items():
        if not isinstance(verses, dict):
            continue
        for ref, raw in verses.items():
            note = _clean(raw)
            if note is None:
                continue
            mine = merged.get(corpus, {}).get(ref)
            if mine is None or note["updated"] > mine["updated"]:
                merged.setdefault(corpus, {})[ref] = note
    return merged


class NoteStore:
    """The notes in their file; each change is read, made and written under a lock."""

    def __init__(self, path: str | Path = NOTES) -> None:
        self.path = Path(path).expanduser()
        self._lock = threading.Lock()

    def _read(self) -> Notes:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}
        except (OSError, ValueError) as e:
            raise NotesError(f"Could not read your notes in {self.path}: {e}") from e
        if not isinstance(data, dict) or data.get("format") != FORMAT:
            raise NotesError(f"{self.path} is not a file with notes")
        if data.get("version") != VERSION:
            raise NotesError(f"{self.path} was written by a newer CACCHT Explorer")
        return merge({}, data.get("notes"))

    def _write(self, notes: Notes) -> None:
        data = {"format": FORMAT, "version": VERSION, "notes": notes}
        tmp = None
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            # written next to it and renamed: never half a file
            (fd, tmp) = tempfile.mkstemp(dir=self.path.parent, prefix=".notes-")
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(tmp, self.path)
        except OSError as e:
            if tmp is not None:
                Path(tmp).unlink(missing_ok=True)
            raise NotesError(f"Could not save your notes in {self.path}: {e}") from e

    def all(self) -> Notes:
        with self._lock:
            return self._read()

    def set(self, corpus: str, ref: str, text: str, starred: bool) -> Notes:
        """Keep a note; one without text or star is removed. Returns all notes."""
        with self._lock:
            notes = self._read()
            verses = notes.setdefault(corpus, {})
            if text.strip() or starred:
                now = datetime.datetime.now(datetime.UTC)
                verses[ref] = {
                    "text": text,
                    "starred": starred,
                    # as JavaScript's toISOString, which older notes have
                    "updated": now.isoformat(timespec="milliseconds")[:-6] + "Z",
                }
            else:
                verses.pop(ref, None)
            if not verses:
                del notes[corpus]
            self._write(notes)
            return notes

    def add(self, imported: Any) -> Notes:
        """Merge imported notes. Returns all notes."""
        with self._lock:
            notes = self._read()
            merged = merge(notes, imported)
            if merged != notes:
                self._write(merged)
            return merged

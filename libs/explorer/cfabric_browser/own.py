"""Corpora of the user's own, from a folder anywhere on this computer.

The library lists the corpora in the places Text-Fabric uses. Any other folder
with a corpus can be added here; the list is kept in `~/.cfabric/corpora.json`::

    {"format": "cfabric-browser-corpora", "version": 1,
     "corpora": [{"name": "kjv", "folder": "D:\\\\texts\\\\kjv"}]}

Only the list is ours: removing a corpus from it leaves its files alone. The
name stays with the folder, because notes and workspaces refer to it. A list
that can't be read is never overwritten.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

from cfabric_browser.check import check
from cfabric_browser.corpora import (
    CorpusService,
    CorpusSpec,
    _is_data_dir,
    _pick_version,
    corpus_id,
    discover,
)
from cfabric_browser.downloads import DOWNLOADS
from cfabric_browser.jobs import BackgroundJobs, Progress
from cfabric_browser.translations import TRANSLATIONS

OWN = "~/.cfabric/corpora.json"
FORMAT = "cfabric-browser-corpora"
VERSION = 1


class OwnError(Exception):
    """A folder that can't be opened; the message is meant for the user."""


def data_folder(folder: str) -> Path:
    """The data directory (with `otype.tf`) that a folder given by the user
    stands for: the directory itself, a repository with `tf/<version>`, its
    `tf` directory, or a folder with one corpus or several versions in it.

    Raises
    ------
    OwnError
        If there is no corpus in it.
    """
    # "Copy as path" in Windows puts quotes around it
    text = folder.strip().strip("\"'").strip()
    if not text:
        raise OwnError("Give the folder the corpus is in.")
    path = Path(text).expanduser()
    if not path.is_absolute():
        raise OwnError(f"Give the whole path of the folder, not only {text}.")
    try:
        if path.is_file():
            path = path.parent
        if not path.is_dir():
            raise OwnError(f"There is no folder {path}.")
        found = path if _is_data_dir(path) else _pick_version(path)
        if found is None and path.name == "tf":
            found = _pick_version(path.parent)
        if found is None:
            inside = [d for d in sorted(path.iterdir()) if d.is_dir()]
            data = [d for d in inside if _is_data_dir(d)]
            data += [d for d in map(_pick_version, inside) if d is not None]
            if len(data) > 1:
                names = ", ".join(str(d.relative_to(path)) for d in data[:5])
                raise OwnError(
                    f"There is more than one corpus in {path}: {names}."
                    " Give the folder of one of them."
                )
            found = data[0] if data else None
        if found is None:
            raise OwnError(
                f"There is no Text-Fabric corpus in {path}: no file otype.tf in it,"
                " nor in tf/ and a version below it."
            )
        if not (found / "oslots.tf").is_file():
            raise OwnError(
                f"The corpus in {found} is not complete: oslots.tf is missing."
            )
        return found.resolve()
    except OSError as e:
        raise OwnError(f"Could not read {path}: {e}") from e


def short_name(data: Path) -> str:
    """A name for a corpus from its folder: of the repository, or else of the
    directory. Without spaces and commas, which separate names in addresses."""
    folder = data
    if data.parent.name == "tf":
        folder = data.parent.parent
    elif re.fullmatch(r"v?\d[\w.]*", data.name) and data.parent.name:
        folder = data.parent  # kjv/1.0
    return re.sub(r"[^\w.-]+", "-", folder.name.lower()).strip("-.") or "corpus"


class OwnCorpora:
    """The user's own corpora: the list in its file, and opening them.

    Opening happens in the background, as the first time can take minutes. A
    corpus is loaded and checked on its own first, and only joins the others
    when that succeeds.
    """

    def __init__(self, service: CorpusService, path: str | Path = OWN) -> None:
        self.service = service
        self.path = Path(path).expanduser()
        self.jobs = BackgroundJobs(expected=(OwnError,))
        self._lock = threading.Lock()
        self._checks: dict[str, list[dict[str, Any]]] = {}

    def _read(self) -> list[dict[str, str]]:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return []
        except (OSError, ValueError) as e:
            raise OwnError(f"Could not read the list in {self.path}: {e}") from e
        if not isinstance(data, dict) or data.get("format") != FORMAT:
            raise OwnError(f"{self.path} is not a list of corpora")
        if data.get("version") != VERSION:
            raise OwnError(f"{self.path} was written by a newer CACCHT Explorer")
        return [
            {"name": str(c["name"]), "folder": str(c["folder"])}
            for c in data.get("corpora") or ()
            if isinstance(c, dict) and c.get("name") and c.get("folder")
        ]

    def _write(self, corpora: list[dict[str, str]]) -> None:
        data = {"format": FORMAT, "version": VERSION, "corpora": corpora}
        tmp = None
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            (fd, tmp) = tempfile.mkstemp(dir=self.path.parent, prefix=".corpora-")
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(tmp, self.path)
        except OSError as e:
            if tmp is not None:
                Path(tmp).unlink(missing_ok=True)
            raise OwnError(f"Could not save the list in {self.path}: {e}") from e

    def _open_as(self, data: Path) -> str | None:
        """The name under which this data is open, if it is."""
        return next((s.name for s in self.service.specs if s.path == data), None)

    def entry(self, corpus: dict[str, str]) -> dict[str, Any]:
        name = corpus["name"]
        job = self.jobs.status(name)  # first: see translation_entry
        folder = Path(corpus["folder"])
        return {
            **corpus,
            "present": _is_data_dir(folder),
            "open": self._open_as(folder) == name,
            "job": job,
            "check": self._checks.get(name),
        }

    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            corpora = self._read()
        return [self.entry(c) for c in corpora]

    def add(self, folder: str, reserved: Callable[[Path], Iterable[str]]) -> str:
        """Put a folder in the list, and return its name there. `reserved` gives
        the names that other corpora have or will have.

        Raises
        ------
        OwnError
            If there is no corpus in it, or the list can't be read or saved.
        """
        data = data_folder(folder)
        with self._lock:
            corpora = self._read()
            for c in corpora:
                if Path(c["folder"]) == data:
                    return c["name"]
            name = self._open_as(data)
            if name is None or any(c["name"] == name for c in corpora):
                taken = {n.lower() for n in reserved(data)}
                taken |= {c["name"].lower() for c in corpora}
                taken |= {s.name.lower() for s in self.service.specs}
                name = base = short_name(data)
                k = 2
                while name in taken:
                    name = f"{base}-{k}"
                    k += 1
            self._write([*corpora, {"name": name, "folder": str(data)}])
        return name

    def remove(self, name: str) -> bool:
        """Take a corpus off the list; its files stay. False if it isn't there."""
        with self._lock:
            corpora = self._read()
            kept = [c for c in corpora if c["name"] != name]
            if len(kept) == len(corpora):
                return False
            self._write(kept)
            return True

    def start(self, name: str, opened: Callable[[CorpusSpec], None]) -> dict[str, Any]:
        """Open a corpus of the list in the background and check it; `opened` is
        called once it is among the others.

        Raises
        ------
        KeyError
            If it isn't in the list.
        """
        with self._lock:
            corpus = next((c for c in self._read() if c["name"] == name), None)
        if corpus is None:
            raise KeyError(name)
        data = Path(corpus["folder"])

        def work(progress: Progress) -> None:
            if self.service.has(name):
                if self.service.spec(name).path != data:
                    raise OwnError(f"Another corpus is already open as {name}.")
                self._checks[name] = check(self.service, name)
                return
            data_folder(str(data))  # still there, and complete
            spec = CorpusSpec(name, data)
            trial = CorpusService([spec], overrides=self.service.overrides)
            try:
                api = trial.api(name)
                complete = _has_slots(api)
                trial.config(name)
            except Exception as e:
                raise OwnError(f"The corpus could not be loaded: {e}") from e
            if not complete:
                raise OwnError(
                    "The corpus is damaged: oslots.tf doesn't say which words"
                    " its nodes have."
                )
            found = check(trial, name)
            self.service.adopt(trial, name)
            opened(spec)
            self._checks[name] = found

        self.jobs.run(name, work, first_step="prepare")
        return self.entry(corpus)


def _has_slots(api) -> bool:
    """Whether the first node that isn't a slot has slots."""
    first = int(api.F.otype.maxSlot) + 1
    if first > int(api.F.otype.maxNode):
        return True
    return len(api.E.oslots.s(first)) > 0


def reserved_names(service: CorpusService, data: Path) -> list[str]:
    """The names of the corpora in the library, on this computer or offered,
    other than `data` itself."""
    own = (corpus_id(data) or "").lower()
    ids = [e["id"] for e in discover(service.roots, collapse=False)]
    ids += [d.id for d in DOWNLOADS.values()]
    ids += [t.corpus_id for t in TRANSLATIONS.values()]
    return [i.split("/")[-1].lower() for i in ids if i.lower() != own]

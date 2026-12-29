"""The user's notes on verses (`cfabric_browser.notes`)."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from cfabric_browser.notes import Notes, NotesError
from cfabric_browser.routes.common import Context


class NoteRequest(BaseModel):
    corpus: str
    ref: str
    text: str = ""
    starred: bool = False


class ImportRequest(BaseModel):
    notes: dict[str, Any]


def build(ctx: Context) -> APIRouter:
    router = APIRouter()
    store = ctx.notes

    def answer(work: Callable[[], Notes]) -> dict[str, Any]:
        try:
            return {"enabled": True, "notes": work()}
        except NotesError as e:
            raise HTTPException(500, str(e)) from None

    @router.get("/notes")
    def all_notes() -> dict[str, Any]:
        """All notes, per corpus and verse. Not `enabled` when the server is
        reachable from other machines: its users then keep their own notes in
        their web browsers."""
        if store is None:
            return {"enabled": False, "notes": {}}
        return answer(store.all)

    @router.put("/notes")
    def set_note(body: NoteRequest) -> dict[str, Any]:
        """Keep a note on a verse; one without text or star is removed."""
        if store is None:
            raise HTTPException(404, "Notes are not kept here")
        return answer(lambda: store.set(body.corpus, body.ref, body.text, body.starred))

    @router.post("/notes/import")
    def import_notes(body: ImportRequest) -> dict[str, Any]:
        """Add notes; on the same verse, the newer one wins."""
        if store is None:
            raise HTTPException(404, "Notes are not kept here")
        return answer(lambda: store.add(body.notes))

    return router

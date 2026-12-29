"""The user's own corpora, from folders on this computer (`cfabric_browser.own`).

Only on a server for this computer: these routes take and show paths.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from cfabric_browser.own import OwnCorpora, OwnError, reserved_names
from cfabric_browser.routes.common import Context


class FolderRequest(BaseModel):
    folder: str = Field(
        description="The folder the corpus is in: with its .tf files, or a"
        " repository with tf/<version>"
    )


def build(ctx: Context) -> APIRouter:
    router = APIRouter()
    service = ctx.service
    pool = ctx.pool

    def store() -> OwnCorpora:
        if ctx.own is None or not ctx.library:
            raise HTTPException(403, "Opening folders is switched off on this server")
        return ctx.own

    def start(own: OwnCorpora, name: str) -> dict[str, Any]:
        try:
            return own.start(
                name, lambda spec: pool.add_corpus(spec.name, str(spec.path))
            )
        except KeyError:
            raise HTTPException(404, f"Not in your list: {name}") from None
        except OwnError as e:
            raise HTTPException(409, str(e)) from None

    @router.get("/own")
    def list_own() -> dict[str, Any]:
        """The user's own corpora: `present` (the folder is there), `open`, the
        `job` that opens one, and what works with it (`check`)."""
        if ctx.own is None or not ctx.library:
            return {"enabled": False, "corpora": []}
        try:
            return {"enabled": True, "corpora": ctx.own.list()}
        except OwnError as e:
            raise HTTPException(409, str(e)) from None

    @router.post("/own", status_code=202)
    def add_own(request: FolderRequest) -> dict[str, Any]:
        """Add a folder to the list and open the corpus in it."""
        own = store()
        try:
            name = own.add(request.folder, lambda data: reserved_names(service, data))
        except OwnError as e:
            raise HTTPException(422, str(e)) from None
        return start(own, name)

    @router.post("/own/{name}", status_code=202)
    def open_own(name: str) -> dict[str, Any]:
        """Open a corpus of the list; `job` shows when it is ready."""
        return start(store(), name)

    @router.delete("/own/{name}")
    def remove_own(name: str) -> dict[str, Any]:
        """Take a corpus off the list. Its files stay, and an open one stays
        open until the program stops."""
        try:
            removed = store().remove(name)
        except OwnError as e:
            raise HTTPException(409, str(e)) from None
        if not removed:
            raise HTTPException(404, f"Not in your list: {name}")
        return {"name": name, "removed": True}

    return router

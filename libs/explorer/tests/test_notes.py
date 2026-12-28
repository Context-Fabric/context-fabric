"""The user's notes in their file, and the routes that serve them."""

import json

import pytest
from cfabric_browser.app import create_app
from cfabric_browser.corpora import CorpusService
from cfabric_browser.notes import NotesError, NoteStore
from cfabric_browser.workers import SearchPool
from fastapi.testclient import TestClient


def client(tmp_path, notes=None) -> TestClient:
    app = create_app(
        CorpusService([]),
        SearchPool([]),
        static_dir=tmp_path,
        manage_pool=False,
        notes=notes,
    )
    return TestClient(app)


def test_keep_change_and_remove(tmp_path):
    path = tmp_path / "annotations" / "notes.json"
    store = NoteStore(path)
    assert store.all() == {}
    assert not path.exists()  # reading makes no file
    store.set("bhsa", "Genesis 1:1", "ראשית", False)
    store.set("bhsa", "Genesis 1:2", "", True)
    # another program, such as a second window, reads the same notes
    notes = NoteStore(path).all()
    assert notes["bhsa"]["Genesis 1:1"]["text"] == "ראשית"
    assert notes["bhsa"]["Genesis 1:2"]["starred"] is True
    assert notes["bhsa"]["Genesis 1:1"]["updated"].endswith("Z")
    store.set("bhsa", "Genesis 1:1", " ", False)
    assert list(store.all()["bhsa"]) == ["Genesis 1:2"]
    store.set("bhsa", "Genesis 1:2", "", False)
    assert store.all() == {}
    assert [p.name for p in path.parent.iterdir()] == ["notes.json"]


def test_import_keeps_the_newer_note(tmp_path):
    store = NoteStore(tmp_path / "notes.json")

    def note(text, updated):
        return {"text": text, "starred": False, "updated": updated}

    store.add({"bhsa": {"Genesis 1:1": note("old", "2026-01-01T00:00:00.000Z")}})
    store.add(
        {
            "bhsa": {
                "Genesis 1:1": note("new", "2026-02-01T00:00:00.000Z"),
                "Genesis 1:2": {"no": "text"},
            },
            "sp": "nonsense",
        }
    )
    store.add({"bhsa": {"Genesis 1:1": note("older", "2025-01-01T00:00:00.000Z")}})
    assert store.all() == {
        "bhsa": {"Genesis 1:1": note("new", "2026-02-01T00:00:00.000Z")}
    }


@pytest.mark.parametrize(
    "content",
    ["{ broken", "[]", '{"format": "cfabric-browser-notes", "version": 2}'],
)
def test_a_file_it_cannot_read_is_never_overwritten(tmp_path, content):
    path = tmp_path / "notes.json"
    path.write_text(content, encoding="utf-8")
    with pytest.raises(NotesError):
        NoteStore(path).set("bhsa", "Genesis 1:1", "x", False)
    assert path.read_text(encoding="utf-8") == content
    r = client(tmp_path, NoteStore(path)).get("/api/notes")
    assert r.status_code == 500
    assert "notes.json" in r.json()["detail"]


def test_routes(tmp_path):
    c = client(tmp_path, NoteStore(tmp_path / "notes.json"))
    assert c.get("/api/notes").json() == {"enabled": True, "notes": {}}
    body = {"corpus": "bhsa", "ref": "Genesis 1:1", "text": "a", "starred": True}
    notes = c.put("/api/notes", json=body).json()["notes"]
    assert notes["bhsa"]["Genesis 1:1"]["starred"] is True
    exported = json.loads((tmp_path / "notes.json").read_text(encoding="utf-8"))
    r = c.post("/api/notes/import", json={"notes": exported["notes"]})
    assert r.json()["notes"] == notes


def test_not_kept_on_a_server_others_can_reach(tmp_path):
    c = client(tmp_path)
    assert c.get("/api/notes").json() == {"enabled": False, "notes": {}}
    assert c.put("/api/notes", json={"corpus": "a", "ref": "b"}).status_code == 404

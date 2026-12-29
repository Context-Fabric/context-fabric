"""Tests for the user's own corpora: finding them in a folder, the list, what
works with them (`check`), and what the interfaces are told."""

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

import pytest
from cfabric_browser.app import create_app
from cfabric_browser.books import canonical_book
from cfabric_browser.check import check, script_of, why_not_aligned
from cfabric_browser.corpora import CorpusService, CorpusSpec
from cfabric_browser.own import OwnCorpora, OwnError, data_folder, short_name
from cfabric_browser.workers import SearchPool
from fastapi.testclient import TestClient

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "display_corpus"
DATA = FIXTURE / "tf" / "1.0"
WORDS = {
    "Hebrew": "בראשית ברא אלהים את השמים ואת הארץ והארץ היתה תהו ובהו וחשך",
    "Greek": "ἐν ἀρχῇ ἐποίησεν ὁ θεὸς τὸν οὐρανὸν καὶ τὴν γῆν ἡ δὲ",
}


def make(folder: Path, book="Genesis", script=None, drop=(), otext=None) -> Path:
    """The fixture's corpus in `folder`, with another book name or text."""
    shutil.copytree(DATA, folder, ignore=shutil.ignore_patterns(".cf*", *drop))
    (folder / "book.tf").write_text(
        f"@node\n@valueType=str\n\n13\t{book}\n", encoding="utf-8"
    )
    if script:
        lines = "\n".join(WORDS[script].split())
        (folder / "g_word.tf").write_text(
            f"@node\n@valueType=str\n\n{lines}\n", encoding="utf-8"
        )
    if otext is not None:
        file = folder / "otext.tf"
        text = file.read_text(encoding="utf-8")
        for old, new in otext.items():
            assert old in text
            text = text.replace(old, new)
        file.write_text(text, encoding="utf-8")
    return folder


def service_of(**folders: Path) -> CorpusService:
    return CorpusService(
        [CorpusSpec(name, path) for (name, path) in folders.items()],
        roots=("/none",),
        overrides="/none",
    )


def by_what(found) -> dict:
    return {line["what"]: line for line in found}


class TestFolder:
    def test_the_folder_with_the_files(self, tmp_path):
        data = make(tmp_path / "kjv")
        assert data_folder(str(data)) == data.resolve()

    def test_quotes_spaces_and_a_file(self, tmp_path):
        data = make(tmp_path / "my texts" / "kjv")
        assert data_folder(f' "{data}" ') == data.resolve()
        assert data_folder(str(data / "otype.tf")) == data.resolve()

    def test_a_repository_its_tf_folder_and_a_version(self, tmp_path):
        make(tmp_path / "kjv" / "tf" / "0.9")
        newest = make(tmp_path / "kjv" / "tf" / "0.10").resolve()
        for folder in ("kjv", "kjv/tf"):
            assert data_folder(str(tmp_path / folder)) == newest

    def test_a_folder_with_one_corpus_in_it(self, tmp_path):
        data = make(tmp_path / "texts" / "kjv")
        assert data_folder(str(tmp_path / "texts")) == data.resolve()

    @pytest.mark.parametrize(
        "folder,message",
        [
            ("", "Give the folder"),
            ("texts/kjv", "whole path"),
            ("{tmp}/nowhere", "There is no folder"),
            ("{tmp}/empty", "no Text-Fabric corpus"),
            ("{tmp}/two", "more than one corpus"),
            ("{tmp}/part", "oslots.tf is missing"),
        ],
    )
    def test_says_what_is_wrong(self, tmp_path, folder, message):
        (tmp_path / "empty").mkdir()
        make(tmp_path / "two" / "a")
        make(tmp_path / "two" / "b")
        make(tmp_path / "part", drop=("oslots.tf",))
        with pytest.raises(OwnError, match=message):
            data_folder(folder.format(tmp=tmp_path))

    @pytest.mark.parametrize(
        "path,name",
        [
            ("/x/github/CenterBLC/LXX/tf/1935", "lxx"),
            ("/x/My King James, 1769", "my-king-james-1769"),
            ("/x/kjv/1.0", "kjv"),
            ("/x/kjv/v2", "kjv"),
        ],
    )
    def test_name(self, path, name):
        assert short_name(Path(path)) == name


class TestCheck:
    def test_scripts(self):
        assert script_of("בְּרֵאשִׁית 1") == "Hebrew"
        assert script_of("ἐν ἀρχῇ") == "Greek"
        assert script_of("In the beginning") == "Latin"
        assert script_of("ܒܪܫܝܬ") == "Syriac"
        assert script_of("12, ...") is None

    def test_hebrew_with_verses_does_everything(self, tmp_path):
        service = service_of(heb=make(tmp_path / "heb", script="Hebrew"))
        found = check(service, "heb")
        assert [line["what"] for line in found] == [
            "read",
            "search",
            "parallel",
            "differences",
        ]
        assert all(line["ok"] for line in found)
        assert "book, chapter and verse" in found[0]["text"]
        card = service.card("heb")
        assert card["notAligned"] is None and card["script"] == "Hebrew"

    def test_another_script_is_not_compared(self, tmp_path):
        service = service_of(gr=make(tmp_path / "gr", script="Greek"))
        found = by_what(check(service, "gr"))
        assert found["parallel"]["ok"]
        assert not found["differences"]["ok"]
        assert "Greek script" in found["differences"]["text"]

    def test_unknown_books(self, tmp_path):
        service = service_of(x=make(tmp_path / "x", book="Alpha Book"))
        assert "none of its book names" in why_not_aligned(service, "x")
        assert "Alpha Book" in by_what(check(service, "x"))["parallel"]["text"]

    def test_other_sections(self, tmp_path):
        text = (DATA / "otext.tf").read_text(encoding="utf-8")
        line = next(x for x in text.splitlines() if x.startswith("@sectionTypes"))
        feats = next(x for x in text.splitlines() if x.startswith("@sectionFeatures"))
        two = {
            line: "@sectionTypes=book,chapter",
            feats: "@sectionFeatures=book,chapter",
        }
        service = service_of(x=make(tmp_path / "x", otext=two))
        assert why_not_aligned(service, "x") == (
            "its sections are book and chapter, not book, chapter and verse"
        )
        assert by_what(check(service, "x"))["read"]["ok"]

    def test_without_sections(self, tmp_path):
        service = service_of(x=make(tmp_path / "x", drop=("otext.tf",)))
        found = by_what(check(service, "x"))
        assert not found["read"]["ok"] and not found["parallel"]["ok"]
        assert found["search"]["ok"]
        assert "no sections" in service.card("x")["notAligned"]

    def test_chapters_as_text(self, tmp_path):
        data = make(tmp_path / "x")
        file = data / "chapter.tf"
        text = file.read_text(encoding="utf-8")
        file.write_text(
            text.replace("@valueType=int", "@valueType=str"), encoding="utf-8"
        )
        assert "stored as text" in why_not_aligned(service_of(x=data), "x")

    def test_new_testament_books(self):
        for name in ("Matthew", "Matt", "Mt"):
            assert canonical_book(name) == "Matt"
        assert canonical_book("I_Corinthians") == "1Cor"
        assert canonical_book("Jude") == "Jude" and canonical_book("Judg") == "Judg"
        assert canonical_book("Phil") == "Phil" and canonical_book("Phlm") == "Phlm"
        assert canonical_book("John") == "John" and canonical_book("Jonah") == "Jonah"


def test_a_text_in_another_script_goes_under_as_a_whole(tmp_path):
    service = service_of(
        heb=make(tmp_path / "heb", script="Hebrew"),
        two=make(tmp_path / "two", script="Hebrew"),
        gr=make(tmp_path / "gr", script="Greek"),
    )
    app = create_app(service, SearchPool([]), manage_pool=False)
    with TestClient(app) as client:

        def under(other):
            url = "/api/corpora/heb/interlinear"
            answer = client.get(url, params={"ref": "Genesis 1:1", "under": other})
            return answer.json()["verses"][0]["under"]

        assert under("two")["words"]
        assert under("gr")["translation"] and "ἐν ἀρχῇ" in under("gr")["text"]


@pytest.fixture
def setup(tmp_path):
    service = service_of(heb=make(tmp_path / "heb", script="Hebrew"))
    own = OwnCorpora(service, tmp_path / "home" / "corpora.json")
    pool = SearchPool([("heb", str(tmp_path / "heb"))])
    app = create_app(service, pool, manage_pool=False, own=own)
    with TestClient(app) as client:
        yield client, own, pool, tmp_path


def opened(client, name) -> dict:
    """The corpus in the list, once its job has ended."""
    for _ in range(300):
        corpora = client.get("/api/own").json()["corpora"]
        entry = next(c for c in corpora if c["name"] == name)
        if entry["job"] and entry["job"]["state"] != "running":
            return entry
        time.sleep(0.02)
    raise AssertionError("still opening")


class TestList:
    def test_add_open_and_remove(self, setup):
        client, _, pool, tmp = setup
        data = make(tmp / "gr", script="Greek")
        answer = client.post("/api/own", json={"folder": str(data)})
        assert answer.status_code == 202 and answer.json()["name"] == "gr"
        entry = opened(client, "gr")
        assert entry["job"]["state"] == "done" and entry["open"] and entry["present"]
        assert by_what(entry["check"])["read"]["ok"]
        assert "gr" in [c["name"] for c in client.get("/api/corpora").json()["corpora"]]
        assert ("gr", str(data.resolve())) in pool.specs
        assert client.get("/api/corpora/gr").json()["script"] == "Greek"

        assert client.delete("/api/own/gr").json()["removed"]
        assert client.get("/api/own").json()["corpora"] == []
        assert (data / "otype.tf").is_file()  # the files stay
        assert client.delete("/api/own/gr").status_code == 404

    def test_kept_for_the_next_start(self, setup, tmp_path):
        client, own, _, tmp = setup
        client.post("/api/own", json={"folder": str(make(tmp / "gr"))})
        opened(client, "gr")
        again = OwnCorpora(service_of(), own.path)
        (entry,) = again.list()
        assert entry["name"] == "gr" and not entry["open"] and entry["present"]
        shutil.move(tmp / "gr", tmp / "elsewhere")
        assert not again.list()[0]["present"]

    def test_names(self, setup):
        client, _, _, tmp = setup

        def name(folder):
            return client.post("/api/own", json={"folder": str(folder)}).json()["name"]

        # taken by an open corpus, and by one that can be downloaded
        assert name(make(tmp / "other" / "heb")) == "heb-2"
        assert name(make(tmp / "other" / "bhsa")) == "bhsa-2"
        # the same folder again keeps its name; an open one its own
        assert name(tmp / "other" / "heb") == "heb-2"
        assert name(tmp / "heb") == "heb"

    def test_a_damaged_corpus_does_not_join(self, setup):
        client, _, pool, tmp = setup
        data = make(tmp / "bad")
        head = (DATA / "oslots.tf").read_text(encoding="utf-8").split("\n\n")[0]
        (data / "oslots.tf").write_text(head + "\n\n", encoding="utf-8")
        client.post("/api/own", json={"folder": str(data)})
        entry = opened(client, "bad")
        assert entry["job"]["state"] == "failed" and "damaged" in entry["job"]["error"]
        assert not entry["open"]
        assert len(client.get("/api/corpora").json()["corpora"]) == 1
        assert "bad" not in [n for (n, _) in pool.specs]
        # repaired, it opens
        shutil.copy(DATA / "oslots.tf", data / "oslots.tf")
        shutil.rmtree(data / ".cfr", ignore_errors=True)
        client.post("/api/own/bad")
        assert opened(client, "bad")["job"]["state"] == "done"

    def test_a_wrong_folder_is_not_listed(self, setup):
        client, _, _, tmp = setup
        answer = client.post("/api/own", json={"folder": str(tmp / "nowhere")})
        assert answer.status_code == 422 and "no folder" in answer.json()["detail"]
        assert client.get("/api/own").json()["corpora"] == []

    def test_an_unreadable_list_is_not_overwritten(self, setup):
        client, own, _, tmp = setup
        own.path.parent.mkdir()
        own.path.write_text("{broken", encoding="utf-8")
        answer = client.post("/api/own", json={"folder": str(make(tmp / "gr"))})
        assert answer.status_code == 422
        assert client.get("/api/own").status_code == 409
        assert own.path.read_text(encoding="utf-8") == "{broken"

    def test_a_newer_list_is_not_overwritten(self, setup):
        client, own, _, _ = setup
        own.path.parent.mkdir()
        text = json.dumps({"format": "cfabric-browser-corpora", "version": 2})
        own.path.write_text(text, encoding="utf-8")
        assert "newer" in client.get("/api/own").json()["detail"]

    def test_off_on_a_server_for_others(self, tmp_path):
        app = create_app(service_of(), SearchPool([]), manage_pool=False)
        with TestClient(app) as client:
            assert client.get("/api/own").json() == {"enabled": False, "corpora": []}
            answer = client.post("/api/own", json={"folder": str(tmp_path)})
            assert answer.status_code == 403


def test_the_guides_example(tmp_path):
    """The script in guide/own-corpora.md makes a corpus that lines up."""
    guide = Path(__file__).resolve().parents[1] / "guide" / "own-corpora.md"
    blocks = guide.read_text(encoding="utf-8").split("```\n")[1::2]
    (script,) = [b for b in blocks if b.startswith("import ")]
    (tmp_path / "make.py").write_text(script, encoding="utf-8")
    subprocess.run([sys.executable, "make.py"], cwd=tmp_path, check=True)
    data = data_folder(str(tmp_path / "kjv"))
    assert short_name(data) == "kjv"
    service = service_of(heb=make(tmp_path / "heb", script="Hebrew"), kjv=data)
    found = by_what(check(service, "kjv"))
    assert found["read"]["ok"] and found["parallel"]["ok"]
    assert found["parallel"]["text"].endswith("verse by verse.")
    assert "Latin script" in found["differences"]["text"]
    assert service.align("heb", "Genesis 1:1", "kjv")["ref"] == "Genesis 1:1"
    api = service.api("kjv")
    verse = api.T.nodeFromSection(("Genesis", 1, 3))
    assert api.T.text(verse).startswith("And God said, Let there be light: and")

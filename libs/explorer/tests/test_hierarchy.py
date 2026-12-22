"""Tests for the text hierarchy (the ETCBC's CTT display) of the BHSA.

The fixture is a miniature BHSA of one chapter with six clause atoms:

    1  W-  J>MR       and he said          level 0, narrative (N)
    2    JHJ >WR      let there be light   level 2, speech (NQ), daughter of 1
    3    W-JHJ        and it was           level 3, speech (NQ), daughter of 2
    4  W-  JHJ        and it was           level 1, daughter of 1
    5    BR>          created              level 3, before its mother, 6
    6    VWB          good                 level 2, daughter of 4

With CFABRIC_REAL_CORPORA=1, also Genesis 1 in the BHSA.
"""

import os
from pathlib import Path

import pytest
from cfabric_browser.app import create_app
from cfabric_browser.corpora import CorpusService, resolve_corpus
from cfabric_browser.hierarchy import BOOKS, chapter_rows
from cfabric_browser.workers import SearchPool
from fastapi.testclient import TestClient

# words 1-10, book 11, chapter 12, verses 13-14, clauses 15-20, clause atoms
# 21-26, phrases 27-35, phrase atoms 36-45 (the phrase 30 has two)
PHRASES = ["1", "2", "3", "4-5", "6", "7", "8", "9", "10"]
ATOMS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]
CLAUSES = ["1-2", "3-5", "6", "7-8", "9", "10"]


def numbered(start: int, values: list) -> str:
    return "".join(f"{start + i}\t{v}\n" for (i, v) in enumerate(values))


FILES = {
    "otype": "1-10\tword\n11\tbook\n12\tchapter\n13-14\tverse\n15-20\tclause\n"
    "21-26\tclause_atom\n27-35\tphrase\n36-45\tphrase_atom\n",
    "oslots": "11\t1-10\n12\t1-10\n13\t1-6\n14\t7-10\n"
    + numbered(15, CLAUSES)
    + numbered(21, CLAUSES)
    + numbered(27, PHRASES)
    + numbered(36, ATOMS),
    "g_cons": numbered(
        1, ["W", "J>MR", "JHJ", ">WR", "VWB", "JHJ", "W", "JHJ", "BR>", "VWB"]
    ),
    # a word without a trailer is written together with the next one
    "trailer": "".join(f"{w}\t \n" for w in (2, 3, 4, 5, 6, 8, 9, 10)),
    "sp": numbered(
        1,
        [
            "conj",
            "verb",
            "verb",
            "subs",
            "adjv",
            "verb",
            "conj",
            "verb",
            "verb",
            "adjv",
        ],
    ),
    "ps": numbered(1, ["NA", "p3", "p3", "NA", "NA", "p3", "NA", "p3", "p3", "NA"]),
    "nu": numbered(1, ["NA", "sg", "sg", "sg", "sg", "sg", "NA", "sg", "sg", "sg"]),
    "gn": numbered(1, ["NA", "m", "m", "m", "m", "m", "NA", "m", "m", "m"]),
    "book": "11\tGenesis\n",
    "chapter": "12\t1\n",
    "verse": "13\t1\n2\n",
    "txt": numbered(15, ["N", "NQ", "NQ", "N", "N", "N"]),
    "rela": numbered(15, ["NA", "NA", "Coor", "NA", "Subj", "NA"]) + "40\tAppo\n",
    "typ": numbered(21, ["Way0", "ZYqX", "WYq0", "WayX", "xQt0", "AjCl"]),
    "tab": numbered(21, [0, 2, 3, 1, 3, 2]),
    "code": numbered(21, [0, 999, 200, 477, 160, 402]),
    "pargr": numbered(21, ["1", "1.1", "1.1", "1.2", "1.2", "1.2"]),
    "instruction": numbered(21, [".N", ".q", "..", ".#", ".\\\\", ".."]),
    "function": numbered(
        27, ["Conj", "Pred", "Pred", "Subj", "Pred", "Conj", "Pred", "Pred", "PreC"]
    ),
    "mother": "22\t21\n23\t22\n24\t21\n25\t26\n26\t24\n",
}
EDGES = {"oslots", "mother"}
INTS = {"chapter", "verse", "tab", "code"}

# without the borders of the box around the speech
CTT = r"""
 GEN 01,01 3sgM Way0  <<  [R]  N       1       1  0.N   [W-<Cj>] [J>MR <Pr>]
 GEN 01,01 3sgM ZYqX  <<  [Q]  NQ      11      2  2.q        || [JHJ <Pr>] [>WR / VWB <ap><Su>]
 GEN 01,01 3sgM WYq0 [coordin] NQ      11      3  3..        ||     [JHJ <Pr>]
 GEN 01,02 3sgM WayX  << Way0  N       12      4  1.#       [W-<Cj>] [JHJ <Pr>]
 GEN 01,02 3sgM xQt0 [subject] N       12      5  3.\            |  [BR> <Pr>]
 GEN 01,02 -sgM AjCl  << WayX  N       12      6  2..           [VWB <PC>]
"""


def write_tf(data: Path) -> None:
    data.mkdir(parents=True)
    for name, body in FILES.items():
        kind = "@edge" if name in EDGES else "@node"
        vtype = "int" if name in INTS else "str"
        (data / f"{name}.tf").write_text(
            f"{kind}\n@valueType={vtype}\n\n{body}", encoding="utf-8"
        )
    (data / "otext.tf").write_text(
        "@config\n@fmt:text-orig-full={g_cons}{trailer}\n"
        "@sectionFeatures=book,chapter,verse\n@sectionTypes=book,chapter,verse\n",
        encoding="utf-8",
    )


@pytest.fixture(scope="module")
def client(tmp_path_factory, fixtures_dir):
    root = tmp_path_factory.mktemp("hierarchy")
    write_tf(root / "Hebrew" / "bible" / "tf" / "1.0")
    roots = (str(root),)
    specs = [
        resolve_corpus("Hebrew/bible", roots),
        resolve_corpus(f"plain={fixtures_dir / 'mini_corpus'}", roots),
    ]
    service = CorpusService(specs, roots=roots)
    app = create_app(service, SearchPool([]), manage_pool=False)
    with TestClient(app) as c:
        yield c


def get(client, ref: str) -> dict:
    response = client.get("/api/corpora/bible/hierarchy", params={"ref": ref})
    assert response.status_code == 200, response.text
    return response.json()


def test_only_a_corpus_with_a_hierarchy_offers_it(client):
    assert client.get("/api/corpora/bible").json()["hierarchy"] is True
    assert client.get("/api/corpora/plain").json()["hierarchy"] is False
    refused = client.get("/api/corpora/plain/hierarchy", params={"ref": "1"})
    assert refused.status_code == 404


def test_rows_are_the_clause_atoms_with_their_mothers(client):
    rows = get(client, "Genesis 1")["rows"]
    assert [r["tab"] for r in rows] == [0, 2, 3, 1, 3, 2]
    assert [r["mother"] for r in rows] == [None, 1, 2, 1, 6, 4]
    assert [r["motherLabel"] for r in rows] == [
        *("<<  [R]", "<<  [Q]", "[coordin]"),
        *("<< Way0", "[subject]", "<< WayX"),
    ]
    assert [r["verse"] for r in rows] == [1, 1, 1, 2, 2, 2]


def test_the_verb_and_the_adjective_of_an_adjective_clause(client):
    rows = get(client, "Genesis 1")["rows"]
    assert [r["verb"] for r in rows] == ["3sgM"] * 5 + ["-sgM"]


def test_bars_run_down_to_the_next_daughter_or_a_later_mother(client):
    rows = get(client, "Genesis 1")["rows"]
    assert {r["number"]: r["bar"] for r in rows if r["bar"]} == {2: [2, 3], 5: [5, 5]}


def test_a_change_of_text_type_opens_a_box(client):
    rows = get(client, "Genesis 1")["rows"]
    assert {r["number"]: r["box"] for r in rows if r["box"]} == {2: 3}
    assert rows[1]["speech"] and not rows[0]["speech"]


def test_phrases_have_their_atoms_words_and_labels(client):
    phrases = get(client, "Genesis 1")["rows"][1]["phrases"]
    assert [p["tags"] for p in phrases] == [["Pr"], ["ap", "Su"]]
    assert [[w["translit"] for w in a] for a in phrases[1]["atoms"]] == [
        [">WR "],
        ["VWB "],
    ]
    first = get(client, "Genesis 1")["rows"][0]["phrases"][0]["atoms"][0][0]
    assert first == {"node": 1, "text": "W", "translit": "W-"}


def test_a_verse_gives_its_chapter_and_a_book_its_first(client):
    assert get(client, "Genesis 1:2")["ref"] == "Genesis 1"
    assert get(client, "Genesis 1:2")["verse"] == 2
    assert get(client, "Genesis")["ref"] == "Genesis 1"
    missing = client.get("/api/corpora/bible/hierarchy", params={"ref": "Genesis 9"})
    assert missing.status_code == 404


def test_the_ctt_layout(client):
    response = client.get(
        "/api/corpora/bible/hierarchy.txt", params={"ref": "Genesis 1"}
    )
    assert 'filename="Genesis_1.ctt"' in response.headers["content-disposition"]
    lines = response.text.splitlines()
    assert [line for line in lines if "[" in line] == CTT.strip("\n").splitlines()
    # the borders of the speech, at its level, as long as the CTT draws them
    top, bottom = [line for line in lines if "[" not in line]
    assert top == f"{'':31}{'=' * 7}{'':23}|+".ljust(146, "=") + "\\"
    assert bottom == top[:-1] + "/"


BHSA = Path.home() / "text-fabric-data/github/ETCBC/bhsa/tf/2021"


@pytest.mark.skipif(
    os.environ.get("CFABRIC_REAL_CORPORA") != "1" or not BHSA.is_dir(),
    reason="needs the BHSA and CFABRIC_REAL_CORPORA=1",
)
def test_the_bhsa():
    from cfabric import Fabric

    api = Fabric(locations=str(BHSA), silent="deep").loadAll(silent="deep")
    assert {api.F.book.v(b) for b in api.F.otype.s("book")} == set(BOOKS)
    rows = chapter_rows(api, api.T.nodeFromSection(("Genesis", 1), lang="en"))
    assert len(rows) == 134
    assert (rows[5].typ, rows[5].tab, rows[5].kind) == ("ZYqX", 4, "speech")
    # everything after "God said" is in the narrative's box
    assert rows[4].box == 134

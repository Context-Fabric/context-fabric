"""A corpus answers the same when its compiled cache is reused by a later process.

Issues #15 and #33 (on the Python core, fixed in 0.5.9): a reused cache read an
explicit -1 as missing, `E.x.b` raised, the section structure was lost, and
values came back as numpy scalars. The first process here compiles the `.cfr`
cache from the `.tf` files; the second one maps that cache. Both must give
the same values, with the same types.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

OTEXT = (
    "@config\n@fmt:text-orig-full={word}\n"
    "@sectionFeatures=sentence_id,phrase_id\n@sectionTypes=sentence,phrase\n"
    "@structureFeatures=sentence_id,phrase_id\n@structureTypes=sentence,phrase\n"
)
REPEAT = "@node\n@valueType=int\n@description=-1 as a real value\n\n1\t-1\n2\t0\n3\t7\n"

PROBE = r'''
import json, sys
from cfabric import Fabric

api = Fabric(locations=sys.argv[1], silent="deep").loadAll(silent="deep")
F, E, T, S = api.F, api.E, api.T, api.S
NODES = range(1, 9)


def exact(value):
    """The value with the type of every part, so that 6 and np.uint32(6) differ."""
    if isinstance(value, dict):
        return ["dict", sorted([exact(k), exact(v)] for k, v in value.items())]
    if isinstance(value, (set, frozenset)):
        return ["set", sorted(exact(v) for v in value)]
    if isinstance(value, (list, tuple)):
        return [type(value).__name__, [exact(v) for v in value]]
    return [type(value).__name__, value]


probes = {
    "repeat.v": lambda: [F.repeat.v(n) for n in NODES],
    "repeat.items": lambda: sorted(F.repeat.items()),
    "repeat.freqList": lambda: F.repeat.freqList(),
    "repeat.s(-1)": lambda: list(F.repeat.s(-1)),
    "number.items": lambda: sorted(F.number.items()),
    "parent.f": lambda: [E.parent.f(n) for n in NODES],
    "parent.t": lambda: [E.parent.t(n) for n in NODES],
    "parent.b": lambda: [E.parent.b(n) for n in NODES],
    "distance.f": lambda: [E.distance.f(n) for n in NODES],
    "distance.t": lambda: [E.distance.t(n) for n in NODES],
    "distance.b": lambda: [E.distance.b(n) for n in NODES],
    "relation.b": lambda: [E.relation.b(n) for n in NODES],
    "parent.items": lambda: sorted(E.parent.items()),
    "top": lambda: T.top(),
    "structure": lambda: T.structure(),
    "heading": lambda: [T.headingFromNode(n) for n in (6, 7, 8)],
    "fromHeading": lambda: T.nodeFromHeading((("sentence", "S1"), ("phrase", 2))),
    "search repeat=-1": lambda: list(S.search("word repeat=-1")),
}
out = {}
for key, probe in probes.items():
    try:
        out[key] = exact(probe())
    except Exception as e:
        out[key] = ["ERROR", f"{type(e).__name__}: {e}"]
json.dump(out, sys.stdout)
'''


def answers(corpus: Path) -> dict:
    run = subprocess.run(
        [sys.executable, "-c", PROBE, str(corpus)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(run.stdout)


@pytest.fixture(scope="module")
def loads(tmp_path_factory):
    mini = Path(__file__).resolve().parents[1] / "fixtures" / "mini_corpus"
    corpus = tmp_path_factory.mktemp("roundtrip") / "corpus"
    shutil.copytree(mini, corpus, ignore=shutil.ignore_patterns(".cfm", ".cfr"))
    (corpus / "otext.tf").write_text(OTEXT, encoding="utf-8")
    (corpus / "repeat.tf").write_text(REPEAT, encoding="utf-8")
    distance = corpus / "distance.tf"
    text = distance.read_text(encoding="utf-8")
    assert "4\t5\t10\n" in text
    distance.write_text(text.replace("4\t5\t10\n", "4\t5\t-1\n"), encoding="utf-8")

    compiled = answers(corpus)
    caches = sorted((corpus / ".cfr").rglob("*.cfr"))
    assert caches, "the first load compiles a .cfr cache"
    stamps = [c.stat().st_mtime_ns for c in caches]
    reused = answers(corpus)
    assert [c.stat().st_mtime_ns for c in caches] == stamps, "the cache is reused"
    return compiled, reused


def test_reused_cache_answers_as_compiled(loads):
    compiled, reused = loads
    assert reused == compiled
    assert not [k for k, v in reused.items() if v[0] == "ERROR"]


def test_minus_one_is_a_value(loads):
    _, reused = loads
    assert reused["repeat.v"] == [
        "list",
        [["int", -1], ["int", 0], ["int", 7]] + [["NoneType", None]] * 5,
    ]
    assert ["tuple", [["int", 1], ["int", -1]]] in reused["repeat.items"][1]
    assert reused["repeat.s(-1)"] == ["list", [["int", 1]]]
    assert reused["search repeat=-1"] == ["list", [["tuple", [["int", 1]]]]]
    # the edge value -1 from 4 to 5
    assert ["tuple", [["int", 5], ["int", -1]]] in reused["distance.f"][1][3][1]


def test_structure_is_there(loads):
    _, reused = loads
    assert reused["top"] == ["tuple", [["int", 8]]]
    assert reused["structure"][0] == "tuple"

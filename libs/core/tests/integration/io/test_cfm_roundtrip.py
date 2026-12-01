"""A corpus loaded from its .cfm cache answers as when loaded from .tf.

The first load parses the .tf files and compiles the cache; a second Fabric
on the same directory loads from the cache. Issues #15 and #33: an explicit
-1 was read back as missing, `E.x.b` raised, the section structure was lost,
and cache loads returned numpy scalars where .tf loads give ints.
"""

import shutil
import tempfile
from pathlib import Path

import pytest
from cfabric.core import Fabric
from cfabric.core.config import CFM_VERSION

MINI = Path(__file__).parent.parent.parent / "fixtures" / "mini_corpus"

OTEXT = (
    "@config\n@fmt:text-orig-full={word}\n"
    "@sectionFeatures=sentence_id,phrase_id\n@sectionTypes=sentence,phrase\n"
    "@structureFeatures=sentence_id,phrase_id\n@structureTypes=sentence,phrase\n"
)
REPEAT = "@node\n@valueType=int\n@description=-1 as a real value\n\n1\t-1\n2\t0\n3\t7\n"
NODES = range(1, 9)


def probe(api):
    F, E, T = api.F, api.E, api.T
    return {
        "repeat.v": [F.repeat.v(n) for n in NODES],
        "repeat.items": sorted(F.repeat.items()),
        "repeat.freqList": F.repeat.freqList(),
        "number.items": sorted(F.number.items()),
        "parent.f": [E.parent.f(n) for n in NODES],
        "parent.t": [E.parent.t(n) for n in NODES],
        "parent.b": [E.parent.b(n) for n in NODES],
        "distance.f": [E.distance.f(n) for n in NODES],
        "distance.b": [E.distance.b(n) for n in NODES],
        "relation.b": [E.relation.b(n) for n in NODES],
        "parent.items": sorted(E.parent.items()),
        "top": T.top(),
        "structure": T.structure(),
        "heading": [T.headingFromNode(n) for n in (6, 7, 8)],
        "fromHeading": T.nodeFromHeading((("sentence", "S1"), ("phrase", 2))),
    }


def exact(value):
    """The value with the type of every part, so that 6 and np.uint32(6) differ."""
    if isinstance(value, dict):
        return {exact(k): exact(v) for k, v in value.items()}
    if isinstance(value, (set, frozenset)):
        # .tf loads give frozensets, cache loads sets: both are sets to the user
        return ("set", sorted(exact(v) for v in value))
    if isinstance(value, (list, tuple)):
        return (type(value).__name__, [exact(v) for v in value])
    return (type(value).__name__, value)


@pytest.fixture(scope="module")
def loads():
    # Windows can't remove memory-mapped files that are still open
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
        corpus = Path(tmpdir) / "corpus"
        shutil.copytree(MINI, corpus, ignore=shutil.ignore_patterns(".cfm"))
        (corpus / "otext.tf").write_text(OTEXT, encoding="utf-8")
        (corpus / "repeat.tf").write_text(REPEAT, encoding="utf-8")

        from_tf = Fabric(locations=str(corpus), silent="deep").loadAll(silent="deep")
        assert (corpus / ".cfm" / CFM_VERSION / "meta.json").exists()
        fabric = Fabric(locations=str(corpus), silent="deep")
        from_cfm = fabric.loadAll(silent="deep")
        assert getattr(fabric, "_loaded_from_cfm", False)

        yield probe(from_tf), probe(from_cfm)
        del from_tf, from_cfm, fabric


@pytest.mark.parametrize(
    "key",
    [
        "repeat.v",
        "repeat.items",
        "repeat.freqList",
        "number.items",
        "parent.f",
        "parent.t",
        "parent.b",
        "distance.f",
        "distance.b",
        "relation.b",
        "parent.items",
        "top",
        "structure",
        "heading",
        "fromHeading",
    ],
)
def test_cache_load_equals_tf_load(loads, key):
    from_tf, from_cfm = loads
    assert exact(from_cfm[key]) == exact(from_tf[key])


def test_minus_one_is_a_value(loads):
    _, from_cfm = loads
    assert from_cfm["repeat.v"][:4] == [-1, 0, 7, None]
    assert (1, -1) in from_cfm["repeat.items"]


def test_structure_is_there(loads):
    _, from_cfm = loads
    assert from_cfm["top"] == (8,)
    assert from_cfm["structure"] == ((8, ((6, ()), (7, ()))),)

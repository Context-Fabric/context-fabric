"""Which lines of a template find a part of the result. The same cases check the
interface's own reading of a template, for the colours of lines
(frontend/src/search/colours.test.ts)."""

import json
import os
from pathlib import Path

import pytest
from cfabric_browser.queries import template_atoms

CASES = json.loads(
    (Path(__file__).parent / "data" / "atom-lines.json").read_text(encoding="utf-8")
)
BHSA = Path.home() / "text-fabric-data/github/ETCBC/bhsa/tf/2021"


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["template"])
def test_as_many_atoms_as_lines(case):
    assert len(template_atoms(case["template"])) == len(case["lines"])


def test_the_features_of_a_line_that_follows_a_relation():
    atoms = template_atoms("w1 < w2\nw1:word sp=verb\n<: w2:word gloss*")
    assert atoms == [[("sp", True)], [("gloss", False)]]


@pytest.mark.skipif(
    os.environ.get("CFABRIC_REAL_CORPORA") != "1" or not BHSA.is_dir(),
    reason="needs the BHSA and CFABRIC_REAL_CORPORA=1",
)
def test_the_lines_are_the_parts_of_real_results():
    from cfabric import Fabric

    api = Fabric(locations=str(BHSA), silent="deep").loadAll(silent="deep")
    for case in CASES:
        first = next(iter(api.S.search(case["template"], limit=1)))
        types = [api.F.otype.v(int(n)) for n in first]
        assert types == case["types"], case["template"]

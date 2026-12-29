"""What works with a corpus, in plain words: for people who open their own.

Any Text-Fabric corpus can be searched. The rest depends on what it has:
reading needs sections (such as book, chapter and verse) and a text format;
lining it up with other texts needs book, chapter and verse, with book names we
know (`books.py`) and numbers for chapters and verses; differences are only
found between texts in Hebrew script (`compare.py`).
"""

from __future__ import annotations

import unicodedata
from collections import Counter
from typing import TYPE_CHECKING, Any

from cfabric_browser.books import canonical_book
from cfabric_browser.words import orig_format

if TYPE_CHECKING:
    from cfabric_browser.corpora import CorpusService

HEBREW = "Hebrew"
SAMPLE = 300  # slots looked at to find a corpus' script
NAMED = 5  # book names mentioned in a message


def script_of(text: str) -> str | None:
    """The script most letters of a text are in (`Hebrew`, `Greek`, `Latin`),
    or None for a text without letters."""
    counts: Counter[str] = Counter()
    for c in text:
        if c.isalpha():
            counts[unicodedata.name(c, "unknown").split()[0]] += 1
    return counts.most_common(1)[0][0].capitalize() if counts else None


def corpus_script(api, config) -> str | None:
    """The script of a corpus' text, from slots spread over all of it."""
    fmt = orig_format(config)
    last = int(api.F.otype.maxSlot)
    slots = range(1, last + 1, max(1, last // SAMPLE))
    return script_of(" ".join(str(api.T.text(s, fmt=fmt) or "") for s in slots))


def _listed(items: list[str]) -> str:
    """`a, b and c`."""
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


def _some(names: list[str]) -> str:
    more = len(names) - NAMED
    return ", ".join(names[:NAMED]) + (f" and {more} more" if more > 0 else "")


def book_names(api) -> list[str]:
    """The names of the sections at the top."""
    T = api.T
    if not T.sectionTypes:
        return []
    nodes = api.F.otype.s(T.sectionTypes[0])
    return [str(T.sectionFromNode(int(n), lang="en")[0]) for n in nodes]


def why_not_aligned(service: CorpusService, name: str) -> str | None:
    """Why a corpus can't be shown verse by verse next to other texts, or None
    if it can: the end of a sentence that begins with "it can't, because"."""
    if service.book_index(name) is not None:
        return None  # manuscripts with biblical books on their words (DSS)
    api = service.api(name)
    types = [str(t) for t in api.T.sectionTypes or ()]
    if not types:
        return "it has no sections, such as book, chapter and verse"
    known = service.books(name)
    if len(types) < 3 or not known:
        if types[:3] == ["book", "chapter", "verse"]:
            return (
                "none of its book names is known to the Explorer"
                f" ({_some(book_names(api))})"
            )
        return f"its sections are {_listed(types)}, not book, chapter and verse"
    verse = int(api.F.otype.s(types[2])[0])
    numbers = api.T.sectionFromNode(verse, lang="en")[1:3]
    if not all(isinstance(n, int) for n in numbers):
        return "its chapters and verses are stored as text, not as whole numbers"
    return None


def check(service: CorpusService, name: str) -> list[dict[str, Any]]:
    """What works with a loaded corpus: `ok` and a sentence (`text`) for each
    of `read`, `search`, `parallel` and `differences`."""
    api = service.api(name)
    types = [str(t) for t in api.T.sectionTypes or ()]
    script = service.script(name)
    why = why_not_aligned(service, name)

    if not types:
        read = "Reading by passage doesn't work: it has no sections."
    elif script is None:
        read = "Its passages can be opened, but no text was found to show."
    else:
        read = f"You can read it by {_listed(types)}."

    if why is not None:
        parallel = f"It can't be lined up with other texts: {why}."
    elif service.book_index(name) is not None:
        parallel = "It can be shown next to other texts, verse by verse."
    else:
        names = book_names(api)
        unknown = [n for n in names if canonical_book(n) is None]
        parallel = "It can be shown next to other texts, verse by verse"
        if unknown:
            parallel += (
                f", for {len(names) - len(unknown)} of its {len(names)} books."
                f" The names of the others are not known: {_some(unknown)}."
            )
        else:
            parallel += "."

    compared = script == HEBREW and why is None and service.translation(name) is None
    if compared:
        differences = "Differences with other Hebrew texts can be marked."
    elif script is not None and script != HEBREW:
        differences = (
            f"Differences are not marked: it is in {script} script, and only"
            " texts in Hebrew script are compared."
        )
    elif service.translation(name) is not None:
        differences = "Differences are not marked: it is a translation."
    else:
        differences = "Differences are not marked: that needs texts that line up."

    return [
        {"what": "read", "ok": bool(types) and script is not None, "text": read},
        {"what": "search", "ok": True, "text": "You can search it with templates."},
        {"what": "parallel", "ok": why is None, "text": parallel},
        {"what": "differences", "ok": compared, "text": differences},
    ]

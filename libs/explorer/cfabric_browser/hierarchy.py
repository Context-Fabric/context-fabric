"""The text hierarchy of the BHSA: a chapter as a tree of clause atoms.

This is what the ETCBC's CTT files (Coded Text Tabulated,
https://github.com/ETCBC/CTT) show: one line per clause atom, indented by its
level in the linguistic embedding, with codes for the verb, the clause type, the
mother, the text type and the paragraph. Everything is derived from the features
of the open corpus, not from those files.

How the CTT draws the tree, which `bars` and `boxes` follow:

- a clause atom whose mother has another daughter further on gets a bar at its
  left, which runs from below the mother down to that next daughter; one that
  comes before its mother gets a bar down to the mother; at level 0 there are
  no bars;
- a clause atom whose text type differs from its mother's opens a box, around
  itself and everything that depends on it.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from itertools import pairwise
from typing import Any

NEEDED = (
    *("tab", "typ", "code", "instruction", "pargr", "txt", "rela", "function"),
    *("sp", "ps", "nu", "gn", "g_cons", "trailer", "book", "verse"),
)

# phrase functions, as abbreviated in the CTT
FUNCTIONS = {
    "Adju": "Aj",
    "Cmpl": "Co",
    "Conj": "Cj",
    "EPPr": "Ep",
    "ExsS": "Xs",
    "Exst": "eX",
    "Frnt": "Fr",
    "Intj": "Ij",
    "IntS": "Is",
    "Loca": "Lo",
    "Modi": "Mo",
    "ModS": "Ms",
    "NCop": "NC",
    "NCoS": "Ns",
    "Nega": "Ng",
    "Objc": "Ob",
    "PrAd": "Pj",
    "PrcS": "PS",
    "PreC": "PC",
    "Pred": "Pr",
    "PreO": "PO",
    "PreS": "Ps",
    "PtcO": "po",
    "Ques": "Qu",
    "Rela": "Re",
    "Subj": "Su",
    "Supp": "sc",
    "Time": "Ti",
    "Unkn": "..",
    "Voct": "Vo",
}

# the CTT's names of the BHSA's books (by the feature `book`)
BOOKS = {
    "Genesis": "GEN",
    "Exodus": "EXO",
    "Leviticus": "LEV",
    "Numeri": "NUM",
    "Deuteronomium": "DEUT",
    "Josua": "JOZ",
    "Judices": "RICHT",
    "Samuel_I": "ISAM",
    "Samuel_II": "IISA",
    "Reges_I": "IKON",
    "Reges_II": "IIKON",
    "Jesaia": "JES",
    "Jeremia": "JER",
    "Ezechiel": "EZE",
    "Hosea": "HOS",
    "Joel": "JOE",
    "Amos": "AMOS",
    "Obadia": "OBAD",
    "Jona": "JONA",
    "Micha": "MICH",
    "Nahum": "NAH",
    "Habakuk": "HAB",
    "Zephania": "ZEP",
    "Haggai": "HAG",
    "Sacharia": "ZACH",
    "Maleachi": "MAL",
    "Psalmi": "PS",
    "Iob": "IOB",
    "Proverbia": "PRO",
    "Ruth": "RUTH",
    "Canticum": "CAN",
    "Ecclesiastes": "QOH",
    "Threni": "THR",
    "Esther": "EST",
    "Daniel": "DAN",
    "Esra": "ESR",
    "Nehemia": "NEH",
    "Chronica_I": "ICHR",
    "Chronica_II": "IICHR",
}

# relations between phrase atoms
ATOM_RELATIONS = {"Appo": "ap", "Link": "cj", "Para": "pa", "Sfxs": "ss", "Spec": "sp"}

# clause constituent relations, shown instead of the mother's type
CLAUSE_RELATIONS = {
    "Adju": "[adjunct]",
    "Attr": "[attrib.]",
    "Cmpl": "[complm.]",
    "Coor": "[coordin]",
    "Objc": "[object ]",
    "PrAd": "[pradjun]",
    "PreC": "[predic.]",
    "ReVo": "[ref.Voc]",
    "Resu": "[resumpt]",
    "RgRc": "[reg/rec]",
    "Spec": "[specif.]",
    "Subj": "[subject]",
}

# phrases that hold the predicate, in the order they are looked at; a predicate
# complement counts only in participle and adjective clauses
PREDICATES = ("Pred", "PreO", "PreS", "PtcO")
COMPLEMENTS = ("PreC", "PrcS")


@dataclass
class Phrase:
    """The part of a phrase that lies in one clause atom."""

    atoms: list[list[int]]  # the words of each phrase atom
    relations: list[str]  # relations between the atoms, e.g. Appo
    function: str | None  # None when the phrase began in an earlier clause atom


@dataclass
class Row:
    """One clause atom."""

    node: int
    number: int  # within the chapter, from 1
    verse: int
    verse_node: int
    typ: str
    tab: int
    code: int
    mother: int | None  # the number of its mother, when in this chapter
    mother_type: str | None
    relation: str | None  # clause constituent relation, e.g. Attr
    kind: str  # root, speech, relation or clause: what the mother column says
    text_type: str
    paragraph: str
    instruction: str
    verb: str  # person, number and gender of the predicate, `3sgM`
    phrases: list[Phrase] = field(default_factory=list)
    bar: tuple[int, int] | None = None  # the first and last clause atom beside it
    box: int = 0  # the last clause atom of the box it opens; 0: none

    @property
    def mother_label(self) -> str:
        """What the CTT's column for the mother shows."""
        if self.kind == "root":
            return " <<  [R] "
        if self.kind == "speech":
            return " <<  [Q] "
        if self.kind == "relation":
            return CLAUSE_RELATIONS.get(self.relation or "", "[       ]")
        arrow = "<<" if (self.mother or 0) < self.number else ">>"
        return f" {arrow} {self.mother_type or '':<4} "


def has_hierarchy(api: Any) -> bool:
    """Whether a corpus has clause atoms with the ETCBC's text hierarchy."""
    features = set(api.Fall())
    return (
        "clause_atom" in api.F.otype.all
        and all(f in features for f in NEEDED)
        and "mother" in set(api.Eall())
    )


def _known(value: Any) -> str | None:
    return None if value in (None, "", "NA", "unknown", "none", "absent") else value


def _png(api: Any, typ: str, phrases: list[tuple[int, list[int]]]) -> str:
    """Person, number and gender of the predicate; `----` when it has none."""
    F = api.F
    by_function: dict[str, list[int]] = {}
    for node, words in phrases:
        by_function.setdefault(F.function.v(node), []).extend(words)
    places = PREDICATES + (COMPLEMENTS if typ in ("Ptcp", "AjCl") else ())
    words = [w for f in places for w in by_function.get(f, ())]
    found = [w for w in words if F.sp.v(w) == "verb"][:1]
    if not found and typ == "AjCl":
        found = [w for w in words if F.sp.v(w) == "adjv"][:1]
    if not found:
        return "----"
    w = found[0]
    ps, nu, gn = (_known(f.v(w)) for f in (F.ps, F.nu, F.gn))
    if nu is None and gn is None:
        return "----"
    return f"{(ps or '-')[-1]}{nu or '--'}{(gn or '-').upper()}"


def chapter_rows(api: Any, chapter: int) -> list[Row]:
    """The clause atoms of a chapter, in order, with their place in the tree."""
    F, E, L = api.F, api.E, api.L
    atoms = [int(a) for a in L.d(chapter, otype="clause_atom")]
    numbers = {a: i for i, a in enumerate(atoms, 1)}
    rows = []
    for a, number in numbers.items():
        clause = int(L.u(a, otype="clause")[0])
        words = [int(w) for w in L.d(a, otype="word")]
        verse = int(L.u(words[0], otype="verse")[0])
        mothers = [int(m) for m in E.mother.f(a)]
        mother = mothers[0] if mothers else None
        instruction = F.instruction.v(a) or ".."
        relation = _known(F.rela.v(clause))
        if mother is None:
            kind = "root"
        elif instruction[1:] == "q":
            kind = "speech"
        elif relation and int(L.d(clause, otype="clause_atom")[0]) == a:
            kind = "relation"
        else:
            kind = "clause"
        parts: dict[int, Phrase] = {}
        spoken: list[tuple[int, list[int]]] = []
        for p in L.d(a, otype="phrase_atom"):
            p = int(p)
            phrase = int(L.u(p, otype="phrase")[0])
            atom_words = [int(w) for w in L.d(p, otype="word")]
            if phrase not in parts:
                begins = int(L.d(phrase, otype="phrase_atom")[0]) == p
                parts[phrase] = Phrase([], [], F.function.v(phrase) if begins else None)
            part = parts[phrase]
            part.atoms.append(atom_words)
            if r := _known(F.rela.v(p)):
                part.relations.append(r)
            spoken.append((phrase, atom_words))
        rows.append(
            Row(
                node=a,
                number=number,
                verse=int(F.verse.v(verse)),
                verse_node=verse,
                typ=F.typ.v(a) or "",
                tab=int(F.tab.v(a) or 0),
                code=int(F.code.v(a) or 0),
                mother=numbers.get(mother) if mother is not None else None,
                mother_type=F.typ.v(mother) if mother is not None else None,
                relation=relation,
                kind=kind,
                text_type=F.txt.v(clause) or "",
                paragraph=str(F.pargr.v(a) or ""),
                instruction=instruction,
                verb=_png(api, F.typ.v(a) or "", spoken),
                phrases=list(parts.values()),
            )
        )
    draw(rows)
    return rows


def draw(rows: list[Row]) -> None:
    """Fill in the bars and boxes of the rows of a chapter."""
    daughters: dict[int, list[int]] = {}
    for r in rows:
        if r.mother is not None and r.mother < r.number:
            daughters.setdefault(r.mother, []).append(r.number)
    for mother, numbers in daughters.items():
        for number, following in pairwise(numbers):
            if rows[number - 1].tab > 0:
                rows[number - 1].bar = (mother + 1, following - 1)
    for r in rows:
        if r.mother is not None and r.mother > r.number and r.tab > 0:
            r.bar = (r.number, r.mother - 1)
    # the last clause atom that depends on each, directly or not
    last = {r.number: r.number for r in rows}
    for r in reversed(rows):
        if r.mother is not None and r.mother < r.number:
            last[r.mother] = max(last[r.mother], last[r.number])
    for r in rows:
        if r.mother is not None and rows[r.mother - 1].text_type != r.text_type:
            r.box = last[r.number]


def _tags(phrase: Phrase) -> list[str]:
    """The labels after a phrase: how its atoms are related, and its function."""
    tags = [ATOM_RELATIONS.get(r, r) for r in reversed(phrase.relations)]
    if phrase.function:
        tags.append(FUNCTIONS.get(phrase.function, ".."))
    return tags


def row_dict(api: Any, row: Row, fmt: str | None = None) -> dict[str, Any]:
    """A row for the *Hierarchy* view, with its words in the text format `fmt`
    (`text`) and in transliteration (`translit`), each with what follows it."""
    T = api.T

    def word(w: int) -> dict[str, Any]:
        return {
            "node": w,
            "text": T.text(w, fmt=fmt),
            "translit": _words(api, [w]),
        }

    return {
        "node": row.node,
        "number": row.number,
        "verse": row.verse,
        "typ": row.typ,
        "tab": row.tab,
        "code": row.code,
        "mother": row.mother,
        "motherLabel": row.mother_label.strip(),
        "relation": row.relation if row.kind == "relation" else None,
        "kind": row.kind,
        "textType": row.text_type,
        "paragraph": row.paragraph,
        "instruction": row.instruction,
        "verb": row.verb,
        "bar": row.bar,
        "box": row.box or None,
        "speech": _speech(row.text_type),
        "phrases": [
            {
                "atoms": [[word(w) for w in atom] for atom in p.atoms],
                "tags": _tags(p),
            }
            for p in row.phrases
        ],
    }


# the fixed-width layout


def _words(api: Any, words: list[int]) -> str:
    """Words in the ETCBC's transliteration; a hyphen joins what is written
    together."""
    F = api.F
    text = ""
    for w in words:
        joined = not F.trailer.v(w)
        text += (F.g_cons.v(w) or "") + ("-" if joined else " ")
    return text


def _phrase(api: Any, phrase: Phrase) -> str:
    text = "/ ".join(_words(api, atom) for atom in phrase.atoms)
    label = "".join(f"<{t}>" for t in _tags(phrase))
    return f"[{text}{label}]" if label else f"[{text.rstrip()}]"


def _undotted(row: Row) -> str:
    return row.paragraph.replace(".", "")


def _speech(text_type: str) -> bool:
    return text_type[-1:] not in ("N", "D")


def ctt_lines(api: Any, rows: list[Row], book: str, chapter: int) -> list[str]:
    """A chapter in the layout of the ETCBC's CTT files."""
    if not rows:
        return []
    digits = 3 if book == "PS" else 2
    # names of two or three letters start one place further on; the PS has
    # numbers of three digits instead of a space
    name = book if len(book) == 5 else f"{book} " if len(book) == 4 else f" {book} "
    label = name.rstrip() if book == "PS" else name
    paragraphs = max(5, *(len(_undotted(r)) for r in rows))
    lines: list[str] = []
    boxes: list[Row] = []

    barred = [(r.tab, *r.bar) for r in rows if r.bar]

    def tree(row: Row) -> dict[int, str]:
        marks = {3 + 4 * t: "|" for (t, a, z) in barred if a <= row.number <= z}
        for b in boxes:
            if b.tab > 0:
                marks[4 + 4 * b.tab] = "|"
        return marks

    def put(marks: dict[int, str], upto: int) -> str:
        return "".join(marks.get(i, " ") for i in range(3, upto))

    def border(row: Row, box: Row, end: str) -> None:
        sign = "=" if _speech(box.text_type) else "-"
        column = 4 + 4 * box.tab
        marks = {k: v for k, v in tree(row).items() if k < column}
        lead = " " * 31 + sign * 7 + " " * (width - 38)
        text = lead + put(marks, column) + "+"
        # the deeper the text type, the shorter the line
        right = 147 + paragraphs - 3 * len(box.text_type)
        lines.append(text + sign * (right - len(text)) + end)

    width = 31 + 8 + paragraphs + 4 + 3 + 2
    for r in rows:
        if r.box:
            boxes.append(r)
            border(r, r, "\\")
        head = (
            f"{label}{chapter:0{digits}},{r.verse:0{digits}} {r.verb:<4} {r.typ:<4} "
            f"{r.mother_label} {r.text_type:<8}{_undotted(r):<{paragraphs}}"
            f"{r.number:>4}{r.tab:>3}{r.instruction}"
        )
        text = " ".join(_phrase(api, p) for p in r.phrases)
        lines.append(head + put(tree(r), 6 + 4 * r.tab) + text)
        ended = [b for b in boxes if b.box <= r.number]
        if ended:
            boxes = [b for b in boxes if b.box > r.number]
            # coinciding borders are drawn once
            if r is not rows[-1] and not rows[r.number].box:
                border(r, ended[0], "/")
    return lines

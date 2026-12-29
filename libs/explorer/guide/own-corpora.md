# Your own corpora

The Explorer opens any corpus in the format of [Text-Fabric](https://annotation.github.io/text-fabric/tf/about/fileformats.html), from any folder on your computer: one you made yourself, or one you downloaded. What you can do with it depends on what is in it, and the Explorer tells you when you open it.

## Opening a corpus

Open the library with *Texts → Add a text…* in Parallel, or *Open a corpus* in Panes, and go to *Your own corpora*.

1. Copy the path of the folder. On Windows, hold Shift, right-click the folder and choose *Copy as path*; on a Mac, right-click it, hold Option and choose *Copy … as Pathname*.
2. Paste it under *Folder of the corpus* and click *Open folder*. The program prepares the corpus, which can take a few minutes for a large one.
3. Read what works, and click *Show*.

The program says what works in four lines, for instance for a Greek New Testament:

- ✓ You can read it by book, chapter and verse.
- ✓ You can search it with templates.
- ✓ It can be shown next to other texts, verse by verse.
- – Differences are not marked: it is in Greek script, and only texts in Hebrew script are compared.

The corpus stays in the list, so next time you only click *Open*. *Remove from list* takes it off the list. The Explorer never changes or deletes the corpus itself; it only adds a folder `.cfr` next to its files, so that it opens quickly the next time. That folder may be deleted.

## What works with which corpus

| The corpus has | What you can do |
|---|---|
| Any words and features | Search it |
| Sections of any kind, such as volume, letter and paragraph | Read it in Panes, by those sections |
| Books, chapters and verses, with book names the Explorer knows | Read it next to the other texts, verse by verse |
| The same, in Hebrew script | Mark its differences with the other Hebrew texts |

A corpus that can't be lined up with other texts opens in Panes. *Sync passages* then leaves it where it is, and in Parallel its column says why it stays empty.

Verses are matched by their numbers. Where traditions number them differently (the Psalms in the Septuagint, Malachi 3 and 4), the verses next to each other are not always the same text.

## The folder

A corpus is a folder with files that end in `.tf`, one for each feature. Give the Explorer the folder those files are in, or the folder above it when it is laid out as Text-Fabric does:

```
kjv/
  app/
    config.yaml      (not required)
  tf/
    1.0/
      otype.tf       the types of the nodes: word, verse, chapter, book
      oslots.tf      which words belong to which verse, chapter and book
      otext.tf       the sections and how the text is written out
      book.tf        the features: the names of the books,
      chapter.tf       the numbers of the chapters
      verse.tf         and the verses,
      text.tf          and the words
      trailer.tf       with what follows them
```

With several versions under `tf`, the newest is opened, or the one that `app/config.yaml` names. The name of the corpus in the Explorer comes from its folder, here `kjv`.

`otype.tf` and `oslots.tf` are required. The sections and the text are described in `otext.tf`:

```
@config
@fmt:text-orig-full={text}{trailer}
@sectionFeatures=book,chapter,verse
@sectionTypes=book,chapter,verse
```

- `sectionTypes` are the types of nodes to read by, from large to small, and `sectionFeatures` the features with their names or numbers.
- To line up with other texts there must be three: book, chapter and verse. The features for chapter and verse must hold whole numbers (`@valueType=int`).
- `fmt:text-orig-full` says which features make up the text.

## Names of books

Books may be named in English (Genesis, 1 Samuel, Matthew), in the usual abbreviations (Gen, 1Sam, Matt), or with the number after the name (Samuel_1). Spaces, underscores and capitals make no difference. The Explorer knows the books of the Hebrew Bible, the Septuagint and the New Testament.

If some names are not known, the Explorer names them when you open the corpus. Those books can still be read, but they don't line up with other texts.

## Title and display

With a file `app/config.yaml` the corpus gets a title, a source to cite and labels of its own. All of it may be left out:

```
provenanceSpec:
  corpus: King James Version
  version: "1.0"
writing: eng
```

It is the same file as the one of a [Text-Fabric app](https://annotation.github.io/text-fabric/tf/advanced/settings.html). Without it, the corpus is shown under the name of its folder.

## An example: the King James Version

This Python script makes a small corpus from verses, here three of the King James Version. Install Context-Fabric first (`pip install context-fabric`), and put your own verses in `VERSES`.

```
import re
from pathlib import Path
from cfabric import Fabric

VERSES = [
    ("Genesis", 1, 1, "In the beginning God created the heaven and the earth."),
    ("Genesis", 1, 3, "And God said, Let there be light: and there was light."),
    ("John", 1, 1, "In the beginning was the Word, and the Word was with God, and the Word was God."),
]
FOLDER = Path("kjv/tf/1.0")

# the words are the slots, numbered from 1
text, trailer, verses, chapters, books = {}, {}, {}, {}, {}
for book, chapter, verse, line in VERSES:
    for word, rest in re.findall(r"([\w'-]+)(\W*)", line + " "):
        slot = len(text) + 1
        text[slot], trailer[slot] = word, rest
        verses.setdefault((book, chapter, verse), []).append(slot)
        chapters.setdefault((book, chapter), []).append(slot)
        books.setdefault((book,), []).append(slot)

# the other nodes come after them
otype = {slot: "word" for slot in text}
oslots = {}
features = {"text": text, "trailer": trailer, "book": {}, "chapter": {}, "verse": {}}
node = len(text)
for kind, sections in (("verse", verses), ("chapter", chapters), ("book", books)):
    for section, slots in sections.items():
        node += 1
        otype[node], oslots[node] = kind, set(slots)
        for name, value in zip(("book", "chapter", "verse"), section):
            features[name][node] = value

FOLDER.mkdir(parents=True, exist_ok=True)
Fabric(locations=str(FOLDER)).save(
    nodeFeatures={"otype": otype, **features},
    edgeFeatures={"oslots": oslots},
    metaData={
        "": {"title": "King James Version"},
        "otype": {"valueType": "str"},
        "oslots": {"valueType": "str"},
        "text": {"valueType": "str", "description": "the word"},
        "trailer": {"valueType": "str", "description": "what follows the word"},
        "book": {"valueType": "str", "description": "name of the book"},
        "chapter": {"valueType": "int", "description": "number of the chapter"},
        "verse": {"valueType": "int", "description": "number of the verse"},
        "otext": {
            "sectionTypes": "book,chapter,verse",
            "sectionFeatures": "book,chapter,verse",
            "fmt:text-orig-full": "{text}{trailer}",
        },
    },
    location=str(FOLDER),
    module="",
)
```

Then open the folder `kjv` in the library. In Parallel, Genesis 1 shows the King James next to the BHSA.

To add more, such as a lemma or a part of speech for each word, make another dictionary from slot to value and put it in `features`, with a line in `metaData`. You can then search for it: `word lemma=create`.

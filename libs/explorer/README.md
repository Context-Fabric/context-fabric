# CACCHT Explorer (cfabric-browser)

CACCHT Explorer is a graphical browser for [Context-Fabric](https://context-fabric.ai) corpora, the successor of the Text-Fabric browser. It runs on your own computer and works offline.

The package, its command and its module keep their technical names: `cfabric-browser` and `cfabric_browser`. The code is in `libs/explorer`.

It runs on Context-Fabric 0.6 (`context-fabric`), the Rust core, and uses only its public API.

> **Status: early release (0.1).** Reading, searching, comparing and inspecting work, also with several corpora side by side.

**Using the program** is explained in the user guide: [Guide to CACCHT Explorer](https://caccht.github.io/explorer/) on caccht.github.io, also built into the program at `/guide/` (written in `guide/`; see *The user guide* below). Most users have the standalone program from the [desktop releases](https://github.com/Context-Fabric/context-fabric/releases). This README is for installing it with pip, its options, the API and development; [context-fabric.ai](https://context-fabric.ai/docs/explorer) has an overview for programmers.

## Usage

It needs Python 3.13 or newer.

```bash
pip install "cfabric-browser[window]"
cfabric-browser bhsa
```

This also installs Context-Fabric (`context-fabric`) and its MCP tools (`cfabric-mcp`). `[window]` adds what `--window` needs (pywebview); without it the Explorer opens in your web browser.

This opens the browser at <http://localhost:8107/>. The command is also installed as `caccht-explorer`, under the app's name; both do the same. Give several corpora to compare them, e.g. `cfabric-browser bhsa CenterBLC/LXX ETCBC/peshitta`; others can be opened from the browser with *Open a corpus*. Without corpora (`cfabric-browser`), the browser starts empty and shows that list straight away. You can give a corpus in several ways:

| Argument | Meaning |
|---|---|
| `bhsa`, `ETCBC/dss` | A corpus that Text-Fabric has downloaded or cloned, in `~/text-fabric-data/github` or `~/github` |
| `~/github/ETCBC/bhsa` | A repository in Text-Fabric layout (`tf/<version>/`); the version in its app config is used, otherwise the newest |
| `path/to/tf/2021` | A data directory with `.tf` files (`otype.tf` required; `.cfr` cache is built automatically) |
| `DT-UCPH/sp@7.2.4`, `sp@latest` | A specific version, or the newest on this computer (by default the version named in the corpus' app config) |
| `hebrew=…` | Any of the above, shown under the name `hebrew` |

Options:
- `--port`: default 8107.
- `--workers`: how many searches can run at once (default 2).
- `--timeout`: time limit per search in seconds (default 60).
- `--max-results`: results kept per search (default 500,000).
- `--no-open`: don't open a web browser.
- `--window` (`--no-window`): show the browser in a window of its own instead of a web browser (needs pywebview: `pip install cfabric-browser[window]`). Closing the window stops the server. Without `--port` it uses the first free port from 8107, so several windows can run at once. The window keeps its settings, search history and saved workspaces in `~/.cfabric/window`.
- `--ui NAME`: the interface to start in until the user chooses one: `parallel` (the default), `panes`, `reader`, `interlinear` or `concordance`. Permanently, and to leave interfaces out of the menu, in `~/.cfabric/browser.yaml`:

  ```yaml
  ui:
    default: parallel
    hide: [concordance]
  ```

  (`ui: parallel` alone also works.) See *Interfaces*.
- `--no-library`: don't let users open other corpora found on this computer. Then at least one corpus must be given.
- `--only ORG/REPO`: limit the *Open a corpus* list to these corpora (repeatable), e.g. for a test with a few corpora; others can't be opened from the browser either. Permanently: `library: only:` in `~/.cfabric/browser.yaml`.
- `--hide ORG/REPO`: leave a corpus out of the *Open a corpus* list (repeatable). To do this permanently, list them in `~/.cfabric/browser.yaml`:

  ```yaml
  library:
    hide:
      - CLARIAH/descartes-tf
  ```

  The list also shows copies of one corpus (same title, such as a fork) only once, keeping the one with the newest data.

The server listens on `127.0.0.1` only. Pass `--host` to change that, and only when you know what you're doing.

## Downloading corpora

The BHSA (2021), the Samaritan Pentateuch (7.2.4) and the Dead Sea Scrolls (2.0.1) can be downloaded from the browser when they are not on this computer: *Open a corpus* lists them under *Can be downloaded*, with their size; *Download* gets one and opens it. From the command line:

```bash
cfabric-browser download               # the corpora that can be downloaded, and which are here
cfabric-browser download bhsa sp dss
```

- They come from the corpora's own releases on GitHub, the same files Text-Fabric downloads, and each is checked against its checksum.
- They go where Text-Fabric keeps its downloads (`~/text-fabric-data/github`), in its layout and with its `__checkout__.txt` files, so Text-Fabric uses them too. A data folder that is already there is never overwritten.
- About 68 MB for the three (365 MB on disk). Right after downloading, each is opened and prepared once, which takes a few minutes for the BHSA and the DSS; after that it opens in a few seconds.
- With `--ask-downloads` (as the standalone program starts), the browser first offers the missing ones on a screen of their own, with one *Download* button; *Not now* is remembered.

## Translations

Translations can be added as texts of their own, shown next to the Hebrew ones. The first is the **JPS 1917**, *The Holy Scriptures: A New Translation* of the Jewish Publication Society (1917). In *Open a corpus*, under *Translations*, *Add* downloads it from Sefaria's export (about 5 MB), prepares it in a few seconds and opens it; *Remove* deletes it again. From the command line:

```bash
cfabric-browser add            # the translations that can be added
cfabric-browser add jps1917
cfabric-browser remove jps1917
cfabric-browser add statenvertaling
```

- It is public domain in the United States, because it was published before 1931. Elsewhere that depends on the translators' dates; check the rules in your country.
- It becomes an ordinary corpus in `~/text-fabric-data/github/Context-Fabric/jps1917/tf/1917`, which Text-Fabric can also open: words (`text`, `trailer`, and `lower` for searching, as in `word lower=lord`), verses, chapters and books with the BHSA's English book names.
- Its verses follow the Hebrew numbering, as in the BHSA, so they line up verse by verse. In three places the 1917 print joins verses that the BHSA divides: the Ten Commandments in Exodus 20:13–16 and Deuteronomy 5:17–20, and Numbers 25:19 with 26:1. Those are divided as in the BHSA, and the feature `printed` on a verse keeps the print's number (for instance `20:14` on Exodus 20:17).
- A verse repeated in small type after the last verse of Malachi, Lamentations and Ecclesiastes, as read in the synagogue, is in the feature `note`.
- Building it checks the source: its title and licence, the number of chapters and verses per book, and that there is no markup other than those notes. When something differs, it stops and says where.
- The download is kept in `~/.cfabric/translations`, so adding it again needs no network. A translation that is open is removed when the browser starts again.

The second is the **Statenvertaling** (1637), in the text of the 1888 edition: the OSIS transcription by Isidore-Guild and jajpater (github.com/jajpater/statenvertaling, CC0), one file of 30 MB pinned by commit and checksum (`format="osis"` in `translations/catalog.py`). Its corpus is `Context-Fabric/statenvertaling/tf/1888`.

- Its verses are numbered as the BHSA's by their order in each book: both have 23,213 verses in the 39 books, and in 34 books the counts per book are equal, so only chapter boundaries differ (Malachi 3:19 is 4:1 in the Statenvertaling). Six places are divided or joined by hand (`Split`s and `Join`s: Numbers 26:1, 1 Samuel 20:42, 1 Chronicles 12:4, Nehemiah 7:67–68 and 7:73–8:1, Isaiah 63:19–64:1). `printed` keeps the Statenvertaling's number wherever it differs (971 verses).
- `tests/test_statenvertaling_alignment.py` (with `CFABRIC_REAL_CORPORA=1`, the source in `~/.cfabric/translations/statenvertaling` and the OSHB from the BDB build) compares each verse's Strong's numbers with the OSHB's lemmas of the verse with the same number: all 23,014 verses that have them match (Hosea has none in the source).
- Words: `added` (1 on the words in italics, `transChange` in the source), `strong` (Strong's numbers, such as `H7225`; verb-form codes above 8674 left out). Verses: `margin`, the translators' notes (*kanttekeningen*, 44,813 on 18,806 verses), each `catchword — note`, separated by ` | `. Any other markup in a verse stops the build.
- In the interfaces: added words in italics (`added` on render fragments, `witnesses.mark_added`), and *Kanttekeningen (n)* under a verse in Parallel and the Reader (`shared/Margin.tsx`; `margin` in `/parallel` cells, `margins` in `/passage`).

In the interfaces (JPS 1917 and Statenvertaling):
- *Parallel*, *Panes* and the Reader (also under *Parallels*): a text like the others, read from left to right. A note printed after a verse (JPS 1917) is shown dimmed after it, added words (Statenvertaling) appear in italics, *Kanttekeningen (n)* appear under a verse in Parallel and the Reader, and a verse divided differently in the print says so (`(20:13 in the print)`).
- *Interlinear*: a translation can't be paired word by word with the Hebrew, so under *Under* (heading *Translations*) it comes as a line under each verse. It is not offered as the text shown word by word.
- *Concordance*: search in English or Dutch, e.g. `word lower=lord`; sorting and collocations go by the word in lower case.
- *Differences*: translations are left out of the comparison.
- The card shown when hovering over a word stays away for translation words, which have no gloss or morphology; a search term made from one uses `lower`.
- *Cite* names the JPS 1917 edition and Sefaria's export, or the Statenvertaling (1637 / 1888 edition) and its OSIS transcription.

## Dictionaries

**BDB**, *A Hebrew and English Lexicon of the Old Testament* by Brown, Driver and Briggs (Oxford, 1906), can be added to the lexicon. A lexeme's page (BHSA) then has a tab *BDB* next to *Occurrences* with its entry:

- the text as Sefaria has it, its verses as links that open the passage, its references to other entries as links to them, and BDB's abbreviations explained when the mouse is on them;
- the neighbouring entries, the root family (the root and the words BDB derives from it, with links to their lexemes), Strong's and TWOT numbers, and a link to the entry on Sefaria;
- when a lexeme is linked to more than one entry, all of them, the main one first, and a note when the link is less sure.

Elsewhere:
- *Lexicon* list: *Find* also searches BDB's short definitions (*perish* finds אבד), each lexeme shows BDB's definition where it differs from the gloss, and the order *By root (BDB)* lists the lexemes under their root's letter in BDB's order, the words derived from a root indented under it.
- The card shown when hovering over a word and the inspector give BDB's entry of its lexeme; the inspector has *BDB entry*, which opens the lexicon at it. DSS words get it through the BHSA's lexeme, as they get their gloss.
- The Reader's *Lexicon* tab shows BDB's definitions; the Interlinear offers the line *BDB (its short definition)*.

The links from the BHSA's lexemes to the entries are made when the file is built: the words of each verse are aligned with the Open Scriptures Hebrew Bible, whose lemmas lead to BDB's entries, and checked against the verses BDB cites. The file is built once and published (about 5 MB, in `~/.cfabric/dictionaries/bdb`); in *Open a corpus*, under *Dictionaries*, *Add* downloads it and *Remove* deletes it. From the command line:

```bash
cfabric-browser add bdb            # download it
cfabric-browser add bdb FILE       # a file built on this computer
cfabric-browser remove bdb
python -m cfabric_browser.dictionaries.build OUT   # build it (walks Sefaria's API once, about 12,000 requests)
```

The file is licensed under CC BY-NC 4.0, like the BHSA, the SP and the DSS. The text of BDB (1906) is in the public domain (Sefaria's is from a scan in the National Library of Israel), and Open Scriptures' data in it (ids, short definitions, Strong's and TWOT numbers, from its CC BY 4.0 lexicon) remains available under CC BY 4.0. The links to the BHSA's lexemes derive from the BHSA (CC BY-NC 4.0).

## Corpora from any folder

*Your own corpora* in the library opens a corpus from a folder anywhere on this computer, also in the standalone program, whose library is otherwise limited with `--only`. The list is in `~/.cfabric/corpora.json`; `own.py` finds the data directory in the folder, gives the corpus a name that no corpus of the library has (it stays with the folder, as notes refer to it), and loads and checks it on its own before it joins the others. `check.py` says in words what works: reading needs sections, lining up needs book, chapter and verse with book names of `books.py`, and differences need Hebrew script. `notAligned` and `script` on corpus cards tell the interfaces. A server that other machines can reach (`--host`) doesn't offer it. For users: `guide/own-corpora.md`, whose example is run by `tests/test_own.py`.

## Interfaces

The browser has several interfaces, chosen in the menu at the right of the top bar (it shows the name of the one in use). Switching keeps the passage, the corpora, the search, the lexicon and the settings; what an interface cannot show is kept for the next one. The interface used last is remembered by the web browser (or the window); `--ui` only sets the one for a first start. *Choose which to offer…* in the menu leaves interfaces out of it, though never the one in use, nor both *Panes* and *Parallel*.

All five are built: *Panes*, *Parallel*, *Reader*, *Interlinear* and *Concordance*.

### Reader

*Reader* (`/read/bhsa/Genesis/1?v=3&panel=parallels`) shows one text in a quiet, wide column.

- **Reading:**
  - *Verses* gives a line per verse; *Running text* runs the verses on, with a new paragraph after each petuhah (פ) or setumah (ס) in the text.
  - Scrolling goes on into the next chapters, and the address follows the chapter at the top.
  - `‹ ›`, the arrow keys and the chapter name (for the books and chapters) work as in *Parallel*. The menu next to it chooses the text to read.
- **The panel:** clicking a verse marks it and opens the panel, on the right (on a phone, from the bottom). Clicking a word opens the panel at that word. Its tabs:
  - *Parallels*: the verse in the other texts, chosen with *Texts*; the DSS per scroll; *Show differences* marks them, in the text read as well.
  - *Words*: the words of the verse with gloss and morphology; click one for everything about it.
  - *Lexicon*: the verse's lexemes with gloss and frequency. *All* opens the lexicon in *Parallel*.
  - *Search*: a search for words like one of the verse's, opened in *Parallel*.
  - *Notes*: your own note and bookmark (★) on the verse, and a list of all your notes. They are kept in `~/.cfabric/annotations/notes.json` (on a server others can reach, in each user's web browser), never sent anywhere, and are included in exported workspaces; *Export all notes* and *Import notes* take them to a file and back.
- *Cite*, next to the chapter, cites the chapter, or the verse chosen.

### Panes

*Panes* (`/?c0=bhsa&ref0=Genesis+1&...`): up to four panes side by side, each with its own corpus, passage and view.

### Parallel

*Parallel* (`/Genesis/1?texts=bhsa,sp,dss`): a slim top bar with the chapter (`‹ ›` and ←/→ for the neighbours, the chapter name for a drawer with the books and their chapters), and a column per corpus. *Texts* turns open corpora on and off, orders the columns, and adds more from the corpora on this computer; `–` on a column removes it. The chapters follow the BHSA's numbering, also when the BHSA is not shown (it is opened in the background when it is on this computer); without it, the first column's. Each row is a verse: verses are matched by book (through the book concordance), chapter and verse number, there is a row for every verse number in any of the texts, and a text that lacks a verse has an empty cell. A corpus read by biblical book (DSS) shows in each cell the text of every scroll that has the verse, labelled with the scroll. A corpus without the chapter keeps a narrow column marked *not in this corpus*.

Hovering over a word shows the same card as in *Panes*; clicking it opens the word panel on the left, with the same contents as the inspector and, for a BHSA word, *Lexicon entry*. *Lexicon* in the top bar (when a corpus with a lexicon is open) shows the lexicon instead of the chapter; a verse in it opens its chapter with that verse marked (`&v=26`; the lexicon is `&lexicon=bhsa&lx=…`). Its *Search* goes to the search in *Panes* for now.

*Differences* in the top bar (`&diff=1`) marks the words where the texts differ from the first column, with the same rules and colours as *Show differences* in *Panes*; each column header says how many words differ, and hovering over a marked word says from what. With MT, SP and the DSS shown, a DSS cell lists, for each place in that verse where MT and SP differ and a scroll preserves the text, which scrolls side with which.

*Search* in the top bar searches one of the shown texts (`&search=1&sc=bhsa&q=…&s=…`), in either of two ways:

- *Template* (the default): the query editor of *Panes*, starting from the template the terms make, if there are any.
- *Search terms*: click a word, then *Add as search term* in the word panel (adding one switches to *Search terms*). A term finds words with the features you tick (its transliterated lexeme, or else its lexeme, to start with; also part of speech, stem, tense, person, gender, number, state). Choose whether all terms must be in one verse, sentence, clause or phrase, and, for corpora with books, which books (by the book feature's own values: the BHSA's `book` says `Jesaia` where the list says Isaiah). The search template this makes is shown below.

Results are rows: the passage, then the verse the result lies in, in the searched text with the result's innermost nodes highlighted, and the same verse in the other texts (the DSS: per scroll); 25 per page. *Statistics*, *Download…* and *Cite* are as in *Panes*; clicking a passage opens its chapter at that verse. A shared link to a search the server no longer has runs it again.

In *Parallel* and *Panes*, each line of a template that finds something has a dot to give it a colour (`&k=1:blue,3:red`, in Panes `k0=`; the number is the line's position in the result): words get a background, larger objects a line around them. *Colour the lines* colours all of them. Text-Fabric's `colorMap` did the same.

The top bar also has *Display* (for the BHSA *Vocalized* or *Unvocalized* text, and what is shown; shared with *Panes*), *Workspaces* (a saved workspace remembers its interface: loading a parallel one from *Panes* switches over, and the other way round), *Cite* next to the chapter (a citation per shown text), and light or dark colours. On a phone the texts of a verse are shown below each other, each with its name.


### Interlinear

*Interlinear* (`/interlinear/bhsa/Genesis/1?under=sp&struct=1`) opens with the BHSA, and shows each word as a small block with lines under it. The blocks run from right to left, so a verse reads as a sentence.

- **Lines** chooses the lines and their order. They are read by role, as on the hover card, so the SP and the DSS work too:
  - the word;
  - the transliteration of the lexeme (`BR>[`);
  - the lexeme;
  - the gloss;
  - the part of speech;
  - the morphology, in words;
  - and any feature of the corpus (*Add a feature*).
- **Under** shows another text word by word under the words, with its differences marked. The SP under the BHSA, for example: words are matched on their consonants, as in the comparison, so a different word division still lines up.
- **Structure** groups the words in phrases, underlined with their function (`Pred`, `Subj`, `Objc`, …), and in clauses with their type (`WayX`, `xQtX`, …).
- **Practise** hides a line; click a word's **?** to see it, or use *Show all* and *Hide again*.
- **Colour** colours the words by part of speech, or the verbs by stem, with a legend.
- Clicking a word opens the word panel on the right.
- *Cite*, next to the chapter, cites the chapter, or the verse chosen.

A transliteration of the word as it sounds is not available yet: the BHSA's `phono` is a module of its own.

### Concordance

*Concordance* (`/concordance/bhsa?q=…`) starts from a search: a template, or search terms made from words in the results (click a word, then *Add as search term*). The results come as lines (KWIC, key word in context): the hit in the middle and the words before and after it on either side, within the same book. Clicking a passage opens it in the *Reader*.

- **Sort by** the hit or a word before or after it (up to the third), by its form (consonants), lexeme or part of speech. Patterns show at once, such as what comes before HLK[.
- **Facets** on the left: book, part of speech, stem, tense, person, gender, number, state, language, each with counts. A click filters the lines, and the facets follow.
- **Above the lines:**
  - the number of lines and of hits per 10,000 words;
  - *Context* (3, 6 or 10 words);
  - *One per verse*;
  - *Sample* (a random 50 to 500; *another* draws again);
  - *Download lines*: a TSV table of passage, before, hit and after, in the order and with the filters shown, at most 20,000.
- **Collocations:** the lexemes (or forms, or parts of speech) within 1 to 5 words of the hits, with their count there, their frequency in the corpus and their logDice score. logDice measures how typical a word is near the hit (at most 14).
- **Statistics:** as in the other interfaces.

*Cite* in the line with the number of results cites the search. On a phone the facets fold away behind *Filters*.

## Queries

Queries use Text-Fabric's search template language, run by Context-Fabric's search engine. Queries written for the TF browser work unchanged and give the same results.

Problems in a template are reported per line. That includes problems inside quantifiers such as `/without/`, which the engine itself only logs, and then returns results as if the quantifier excluded nothing.

## Asking in your own words

You can ask your own AI app (with your own subscription) for a search in plain language, for instance *all cases of >LHJM/ in the BHSA*. The model writes a search template, checks it with a small trial search, and sends it to the browser. There it appears above the search form, in Panes, Parallel and the Concordance, with your request, the template, the model's explanation and the trial's count: *Run* runs it, *Edit* puts it in the editor first, *Dismiss* drops it. Nothing runs by itself, and the results always come from the browser's own search, never from the model's text. Where a search came from stays with it: in its link, the workspace and the citation ("Proposed by Claude, 16 October 2026, for: …", with *(edited)* when you changed the template).

The browser serves its tools over MCP; the app connects to it while the browser runs:

- **Claude Code:** `claude mcp add --transport http context-fabric http://127.0.0.1:8107/mcp` (8107 is the browser's usual port; with `--port`, use that one). Or, whatever the port: `claude mcp add context-fabric -- cfabric-browser mcp`.
- **Claude Desktop:** install the extension `CACCHT-Explorer.mcpb` (from the release, or `python packaging/mcpb/pack.py`) by opening it, or in *Settings → Extensions*. Or add to `claude_desktop_config.json`: `"mcpServers": {"context-fabric": {"command": "cfabric-browser", "args": ["mcp"]}}` (the standalone program works too: its path, with `mcp`).
- **Antigravity CLI** (Google's successor of Gemini CLI): in `~/.gemini/config/mcp_config.json`, `"mcpServers": {"context-fabric": {"command": "cfabric-browser", "args": ["mcp"]}}`.
- **The ChatGPT desktop app and Codex** (Codex's app, CLI and IDE extension; they share `~/.codex/config.toml`; in the ChatGPT app perhaps only when working with Codex): in the desktop app *Settings → MCP servers → Add server*, *Streamable HTTP*, `http://127.0.0.1:8107/mcp`; or `codex mcp add context-fabric --url http://127.0.0.1:8107/mcp`. To have it start the browser, in `config.toml` under `[mcp_servers.context-fabric]`: `command = "cfabric-browser"` and `args = ["mcp"]` (the form may have no field for arguments, and the Mac program's path has a space). The first tool call may wait for the corpora to open: `tool_timeout_sec = 300` there (the default is 60). ChatGPT on the web and on phones can't reach a program on your computer.

`cfabric-browser mcp` passes each message on to the running browser (found in `~/.cfabric/running.json`, which the browser writes when it starts) and starts one if none runs. The tools: `list_corpora`, `corpus_guide`, `describe_corpus`, `list_features`, `describe_feature`, `search_syntax_guide`, `check_template`, `try_search` (the count up to 10,000 within 20 s and a few examples, with hints when there are none) and `propose_search`. `/mcp` only answers on 127.0.0.1 and refuses requests from web pages, so other sites in your web browser can't use it.

What you ask goes to the AI company of your app; the corpora stay on your computer, apart from the few examples the model sees in its trial searches.

How well an app does is measured with the 30 requests of `tests/data/bhsa-questions.yaml`: `python scripts/ask_questions.py claude` (or `codex`) sends each to the app without its interactive screen (`claude -p`, `codex exec`, on your own subscription), connected to a running browser with the BHSA open (`--url`, default port 8107), runs each proposal in full and compares its count with the question's. It prints a summary (proposed, right count, trials per request) and writes the rows as JSON lines. `--only 1,5` asks a few, `--model` chooses the model. Not in CI.

## Words

Hovering over a word shows a card with its essentials: gloss, lexeme, transliteration, part of speech and morphology (stem, tense, person, gender, number, state, suffix), in words rather than codes, and, with *Show differences*, what it differs from. Each is read from the first feature of its role that has a value; values such as `NA` and `absent` are left out (`cfabric_browser/summary.py`). The DSS has its own analysis and the ETCBC's (features ending in `_etcbc`, as in the BHSA): the ETCBC's comes first (e.g. `sp_etcbc`, which tells prepositions and proper nouns apart), the DSS's own where the ETCBC has nothing. The DSS has no glosses: they come from the lexicon of another open corpus (the BHSA), by the word's ETCBC lexeme and language (`lex_etcbc`, `lang_etcbc`), marked `· bhsa`. Clicking a word opens the inspector with the same essentials, all other features (folded away; without empty values, and without the `g_` features unless asked for), its relations and what it lies in.

## Text hierarchy

*Hierarchy* in Panes (`v0=hierarchy`) shows a chapter as a tree of clause atoms, as the ETCBC's [CTT files](https://github.com/ETCBC/CTT) (Coded Text Tabulated) do, for a corpus with their features (`tab`, `typ`, `mother`, `code`, `instruction`, `pargr`, `txt`, `rela`, `function`): the BHSA. It is made from the open corpus, not from those files (`cfabric_browser/hierarchy.py`). Compared with them on the BHSA 2021, 94% of the lines are identical in the 892 of 929 chapters that have the same number of clause atoms; most other lines differ in the data.

## Lexicon

A corpus with lexeme nodes (`lex`) that have glosses, such as the BHSA, gets a third view besides *Read* and *Search*: *Lexicon*, after SHEBANQ's *Words* page.

- Lexemes per language (Hebrew, Aramaic) and first letter, in Hebrew alphabetical order (sin and shin as one letter), with their vocalised form, transliteration, gloss, part of speech and frequency.
- *Find* searches all letters at once, by Hebrew (with or without vowels), transliteration or gloss; lexemes can also be limited to a part of speech, and sorted by frequency.
- A lexeme shows every verse it occurs in, as running text with its words marked (a verse with several occurrences once, with `×2`), how often it occurs per book (choose a book to see only its verses), and links to search for it (`word lex=BR>[ language=Hebrew`) and to download its occurrences as TSV. Clicking a verse reads it; with *Sync passages*, the other panes follow.

The features used are, per role, the first one the corpus has: `lex`, `voc_lex_utf8` or `lex_utf8`, `gloss`, `sp`, `language`, `freq_lex` (otherwise the words are counted), `rank_lex` and `nametype` (`cfabric_browser/lexicon.py`).

## Display settings

How a corpus is displayed comes from its Text-Fabric app configuration (`<repo>/app/config.yaml`). To adjust it without editing downloaded files, put the settings that differ in `~/.cfabric/display/<org>/<repo>.yaml`, or, for one version only, `<repo>@<version>.yaml`. These files use the same format as the app configuration and are layered over it. For example, `~/.cfabric/display/DT-UCPH/sp@7.2.4.yaml`:

```yaml
typeDisplay:
  word:
    base: true
    featuresBare: gloss
  phrase:
    label: '{typ} {function}'
  phrase_atom:
    hidden: true
```

The browser comes with such files of its own, in `cfabric_browser/display_settings/`, for corpora whose app configuration lacks something it needs: for the SP, that words are the units to show, hover over and click (its slots are signs). Your own files in `~/.cfabric/display` are layered over those.

## API

All functions of the interface are available as a JSON API; interactive documentation is at `/docs` while the browser runs. Where they overlap, the endpoints mirror the tools of `cfabric-mcp`, so that people and language models use the same operations.

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Health and startup state: `ok`, `searchReady`, `version`, `coreVersion`, `ui`, `hiddenUis`, `askDownloads` |
| `GET /api/corpora`, `GET /api/corpora/{c}` | Corpora and everything needed to work with one (types, sections, display settings) |
| `GET /api/corpora/{c}/features[/{f}]` | Features, with values and counts |
| `GET /api/corpora/{c}/sections?ref=` | The section tree, one level at a time |
| `GET /api/corpora/{c}/passage?ref=Genesis 1:1` | Render trees of a passage, with its section path and the previous and next passages |
| `GET /api/corpora/{c}/hierarchy?ref=`, `…/hierarchy.txt?ref=` | A chapter as a tree of clause atoms (BHSA): per row its codes, phrases, level and mother, and the lines and boxes of the tree; `.txt` in the fixed-width layout of the ETCBC's CTT files |
| `GET /api/corpora/{c}/align?from=bhsa&ref=Genesis 1:1` | The corresponding passage in this corpus; `exact` is false when only the enclosing chapter exists |
| `GET /api/corpora/{c}/books` | For a corpus of manuscripts (DSS): the biblical books in it, with chapters, verses and scrolls |
| `GET /api/corpora/{c}/witnesses?ref=Genesis 1` | A chapter or verse in the book view: per verse, the text of each scroll that contains it |
| `GET /api/agreement?a=bhsa&aref=…&b=sp&bref=…&c=dss&cref=…` | At each place where `a` and `b` differ, which scrolls of `c` (book view) agree with `a`, with `b`, or with neither |
| `GET /api/compare?a=bhsa&aref=Genesis 1&b=sp&bref=Genesis 1` | Words that differ between two corresponding Hebrew passages, compared on their consonants verse by verse: `matres` (only matres lectionis) or `variant` |
| `GET /api/searches/{id}/parallel?offset=&limit=&texts=` | A page of results as parallel rows: each result's verse in the searched corpus, highlighted, and in `texts` |
| `GET /api/corpora/{c}/interlinear?ref=&features=&under=` | A passage word by word: per word its lines in words, the extra features, and its phrase and clause (with function and type); with `under`, another corpus' words aligned under them, with their differences |
| `GET /api/searches/{id}/kwic?offset=&limit=&left=&right=&sort=&filter=&per=&sample=&seed=&features=` | A page of the results as concordance lines: the hit and its context, sorted (`L1.text`, `hit.lex`, …), filtered by features of the hit (`vs:qal,book:Genesis`), one per verse, or sampled |
| `GET /api/searches/{id}/kwic/facets?feature=&filter=&per=` | How often each value of a feature of the hit occurs in the filtered results (`book`: in book order) |
| `GET /api/searches/{id}/collocations?feature=&window=&filter=&per=&min=&top=` | The values of a feature near the hits, with count, corpus frequency and logDice |
| `GET /api/parallel?lead=&ref=&texts=` | A chapter of `lead` (`Genesis 1`) in the corpora `texts`, as rows of verses with a cell per corpus (the DSS: per scroll), for the parallel interface |
| `GET /api/corpora/{c}/lexicon` | All lexemes of a corpus with a lexicon (BHSA), in alphabetical order per language; with BDB, `bdbShort`, `bdbOrder`, `bdbLetter`, `bdbRoot` per lexeme |
| `GET /api/corpora/{c}/lexicon/{n}` | One lexeme, with its number of verses, how often it occurs per book, and its entries in BDB (`bdb`, null when BDB hasn't been added) |
| `GET /api/corpora/{c}/lexicon/{n}/occurrences?offset=&limit=&book=` | A page of the verses it occurs in, as plain render trees with its words highlighted |
| `GET /api/corpora/{c}/lexicon/{n}/occurrences.tsv` | Every occurrence: section, word and verse text; `excel=true` for Excel |
| `GET /api/library`, `POST /api/corpora` | Corpora found on this computer; open one by its id (e.g. `ETCBC/dss`) |
| `GET /api/downloads[/{org}/{repo}]`, `POST`/`DELETE /api/downloads/{org}/{repo}` | Corpora that can be downloaded, whether they are here, and the progress of a download (`job`: download, unpack, prepare); start or cancel one |
| `GET /api/translations[/{t}]` | Translations that can be added, whether they are, and the progress of adding one (`job`) |
| `POST /api/translations/{t}`, `DELETE /api/translations/{t}` | Add a translation (download and build it, in the background), or remove it |
| `GET /api/own`, `POST /api/own`, `POST /api/own/{name}`, `DELETE /api/own/{name}` | The user's own corpora: list them, with what works with each (`check`); add a folder and open the corpus in it; open one of the list; take one off it (its files stay). Only on a server for this computer |
| `GET /api/notes`, `PUT /api/notes`, `POST /api/notes/import` | The user's notes on verses; keep or remove one; add notes from a file (the newer wins) |
| `GET /api/proposals`, `GET /api/proposals/events` | Searches proposed by a language model, newest first; server-sent events whenever they change |
| `POST /api/proposals`, `POST /api/proposals/{id}` | Propose a search; mark one `run` or `dismissed` |
| `POST /mcp` | The tools for a language model, as an MCP server (Streamable HTTP, stateless); only on 127.0.0.1, not from web pages |
| `GET /api/dictionaries[/{d}]` | Dictionaries that can be added (BDB), whether they are, and the progress of adding one; one of them with its metadata and abbreviations |
| `POST /api/dictionaries/{d}`, `DELETE /api/dictionaries/{d}` | Download a dictionary (in the background), or remove it |
| `GET /api/dictionaries/{d}/entries/{id}?corpus=` | An entry: its text, neighbours and root family, with the lexemes of `corpus` linked to them and its verses as references there |
| `GET /api/corpora/{c}/nodes/{n}[/info]` | Render tree of a node; all its features, edges and surroundings |
| `GET /api/corpora/{c}/nodes/{n}/summary` | The essentials of a word, as on the card shown when hovering over it; `bdb`: its entries in BDB, by its lexeme (in the BHSA, also for the DSS) |
| `POST /api/corpora/{c}/check` | Check a template without searching |
| `POST /api/corpora/{c}/search` | Start a search (`{"template": …, "limit": …, "timeout": …}`) |
| `GET /api/searches/{id}[/events]` | Status, or a live event stream of it |
| `GET /api/searches/{id}/results` | A page of results (optionally with plain renderings) |
| `GET /api/searches/{id}/results/{i}` | One result in its context, highlighted |
| `GET /api/searches/{id}/stats/features?position=` | Features with values on one part of the results; which the template mentions, and which it leaves open |
| `GET /api/searches/{id}/stats/values?position=&feature=` | How often each value occurs there (distinct nodes) |
| `GET /api/searches/{id}/stats/sections?level=` | Results per book (0), chapter (1), ... in text order |
| `GET /api/searches/{id}/export.tsv` | All results, one row per result; features in the template become columns (write `sp*` to add one without narrowing the search); `extra=3:lex,gloss` adds columns for the third node; `excel=true` for Excel |
| `DELETE /api/searches/{id}` | Stop a search |

Display options are query parameters: `mode` (`pretty`/`plain`), `fmt` (only `text-orig-full` and, where the corpus has it, `text-orig-plain`; another format gives the default), `full`, `hide_types`, `hidden_types`, `base_types`, `condense_type`, `extra_features`, `lang`.

## How it works

- Searches run in worker processes, so the interface stays responsive and searches can run in parallel. Because corpora are memory-mapped, the workers share most of their memory. A search that ignores its time limit or a stop request is ended by restarting its worker.
- Results stream in while the search runs. Once it has finished, they are put in canonical order.
- Displays are built by `cfabric_browser.display` (a port of Text-Fabric's displays without HTML) as structured render trees, which the interface draws. The corpus' Text-Fabric app configuration (`app/config.yaml`) is used as it is.

## Development

The interface is a Vite + React + TypeScript app in `frontend/`. It is built into `cfabric_browser/static/`, which is not in git; the release workflow builds it before packaging.

```bash
cd libs/explorer/frontend
npm install
npm run build        # type-check and build into cfabric_browser/static
npm run dev          # live-reloading interface on :5173, using a running cfabric-browser on :8107
```

Fonts are bundled from npm (`@fontsource`), so the browser needs no internet. For Hebrew, Ezra SIL or SBL Hebrew are used when installed on the computer, otherwise the bundled Noto Serif Hebrew.

Tests: `pytest tests/` in `libs/explorer` (they start real search workers on a small fixture corpus).

### The user guide

The guide for users is written in Markdown in `guide/`, one file per chapter (the order is `PAGES` in `frontend/scripts/guide.mjs`). `npm run build` makes it into pages in `cfabric_browser/static/guide/`, which the program serves at `/guide/`, so it works offline; *Guide to …* in the interface menu opens the page for the interface in use (`frontend/src/guide.ts`). `node scripts/guide.mjs --site DIR` also writes the pages for caccht.github.io into `DIR/explorer/`, in the style of that site's own pages. Links between chapters are written to the Markdown files (`words.md#bdb`); `npm test` checks that every link and every interface's page exist. The screenshots in `guide/images/` are made by `npm run screenshots -- http://127.0.0.1:8799` (`frontend/scripts/screenshots.mjs`, with playwright-core and the Chrome installed on the computer) from a running browser on the real corpora, started with a home folder that has only the corpora and BDB, so that they show what users see; the list of shots is `SHOTS` in that script, and `npm test` checks that the guide uses each of them. `npm test` also checks the guide's names of things in the program: every phrase in italics must be a text of the frontend, the guide's own pages or the server's messages (`…` stands for a value, `→` separates a menu from its item), unless it is in `NOT_LABELS` in `frontend/scripts/guide.test.mjs` (other programs' buttons, examples, glosses); so a renamed button fails the test until the guide follows. The plan: `../make_browser_context_fabric/documentation-plan.md` (outside the repository).

**Before each desktop release** (a `desktop-v*` tag):

1. **The guide.** For every change users notice, update its chapter in `guide/` (a new button, a changed default, a new corpus or text), and `npm test` (names in the program, links, pictures).
2. **The screenshots**, when the interface changed: start the browser on the real corpora with a home folder that holds only the corpora and BDB (a junction or link to `text-fabric-data`, and `.cfabric/dictionaries`), with `--only` for the corpora of `CORPORA` in `packaging/cfabric-browser.py`, then `npm run screenshots -- http://127.0.0.1:<port>`. Look at each picture before committing.
3. **The release notes** (`packaging/RELEASE_NOTES.md`): what is new since the last release at the top, the downloads and how to start; the rest belongs in the guide.
4. **caccht.github.io:** `node scripts/guide.mjs --site <clone of CACCHT/caccht.github.io>`, a pull request with the changed pages (and new chapters in its `sitemap.xml`), merged before the release, because the release notes link to it.
5. **The checks of `browser-desktop.yml`** on all four builds, then the tag.


### Standalone program

`packaging/cfabric-browser.spec` builds a program that runs without a Python installation (with PyInstaller; about 65 MB on Windows). It shows the browser in a window of its own (`--window`), without a console. Started without corpora, for example by double-clicking it, it offers the corpora on this computer, and first offers to download the BHSA, the SP and the DSS when they are missing (`--ask-downloads`). Build it in a separate virtual environment with normal, not editable, installs: PyInstaller does not find editable installs. On Windows, make that environment with a Python from python.org: PyInstaller cannot bundle the Microsoft Store Python.

```bash
cd libs/explorer
(cd frontend && npm run build)
python -m venv build/env
build/env/Scripts/python -m pip install ../core ".[build]"   # Linux/macOS: build/env/bin/python
build/env/Scripts/pyinstaller packaging/cfabric-browser.spec --noconfirm
dist/cfabric-browser/cfabric-browser bhsa
```

Its entry point is `packaging/cfabric-browser.py`, which adds `--window` (`--no-window` overrides it), `--ui parallel` (the parallel interface on a first start), `--ask-downloads` and `--only` for the corpora in its `CORPORA` list (BHSA, SP, DSS, the JPS 1917 and the Statenvertaling); empty that list to offer all corpora. As it has no console, it writes its output and errors to `~/.cfabric/logs/cfabric-browser.log`, and on Windows shows a message when it cannot start. If no window toolkit is available (on Linux, pywebview needs GTK or Qt), it opens a web browser instead.

The program icons in `packaging/icons/` are drawn from the Context-Fabric mark (`frontend/public/favicon.svg`) by `packaging/make_icons.py` (needs Pillow); run it again when the mark changes.

`packaging/smoke-test.sh` starts a built program as a server with a small corpus and checks that the interface is served and that a search runs; it needs only bash and curl. `packaging/translation-test.sh` and `packaging/download-test.sh` start it with an empty home folder and add the JPS 1917 or download the SP (both over the network). `packaging/own-test.sh` opens a corpus from a folder, as *Your own corpora* does, and checks that it is remembered at the next start. `packaging/window-test.sh` opens the window twice and checks that the interface runs in it (not on Linux in CI). The workflow `browser-desktop.yml` builds the program on Windows, macOS (Apple silicon and Intel, as `CACCHT Explorer.app`) and Linux, runs these tests on each build (on macOS inside the app), runs the Windows build once more on a runner where no Python can be reached, and keeps the builds as artifacts for 14 days. The builds are not signed, so Windows SmartScreen and macOS Gatekeeper warn about them. Like `cfabric_browser/__main__.py` (`python -m cfabric_browser`), it calls `multiprocessing.freeze_support()` so that search workers start correctly in the frozen program.

<p align="center">
  <img src="assets/fabric_tan_mark.svg" alt="Context-Fabric" width="120">
</p>

<h1 align="center">Context-Fabric</h1>

<p align="center">
  <strong>Production-ready corpus analysis for the age of AI</strong>
</p>

<p align="center">
  <a href="https://pypi.org/project/context-fabric/"><img src="https://img.shields.io/pypi/v/context-fabric?color=blue" alt="PyPI"></a>
  <a href="https://pypi.org/project/context-fabric/"><img src="https://img.shields.io/pypi/pyversions/context-fabric" alt="Python"></a>
  <a href="https://github.com/Context-Fabric/context-fabric/actions"><img src="https://img.shields.io/github/actions/workflow/status/Context-Fabric/context-fabric/ci.yml?branch=master" alt="CI"></a>
  <a href="https://github.com/Context-Fabric/context-fabric/blob/master/LICENSE"><img src="https://img.shields.io/github/license/Context-Fabric/context-fabric" alt="License"></a>
</p>

<p align="center">
  <img src="assets/demo-terminal.gif" alt="Context-Fabric MCP Server Demo" width="700">
</p>

<p align="center">
  <em>AI agents running advanced grammatical queries via the Model Context Protocol</em>
</p>

---

## Overview

Context-Fabric brings corpus analysis into the AI era. Built on the proven [Text-Fabric](https://github.com/annotation/text-fabric) data model, it introduces a memory-mapped architecture enabling parallel processing for production deployments—REST APIs, multi-worker services, and AI agent tools via MCP.

- **Built for Production** — A memory-mapped Rust binary cache (`.cfr`) enables true parallelization. Multiple workers share data instead of duplicating it.
- **AI-Native** — MCP server exposes corpus operations to Claude, GPT, and other LLM-powered tools.
- **Powerful Data Model** — Standoff annotation, graph traversal, pattern search, and arbitrary feature annotations.
- **Dramatic Efficiency** — on BHSA, warm loads take ~0.003 s vs 4.3 s (~1,400x faster) with ~24x less peak resident memory (262 MB vs 6.3 GB, ~96% less) than Text-Fabric, and 12× faster on the 12 perf_gate queries.

→ [Read the article in HIPHIL Novum](https://doi.org/10.7146/hn.171074) · [Technical paper (v0.5.0 / .cfm, Jan 2026)](docs/intro-to-cf/intro-to-cf.pdf)

---

## MCP Server for AI Agents

Context-Fabric includes **cfabric-mcp**, a Model Context Protocol server that exposes corpus operations to AI agents:

```bash
# Start the MCP server
cfabric-mcp --corpus /path/to/bhsa

# Or with SSE transport for remote clients
cfabric-mcp --corpus /path/to/bhsa --sse 8000
```

The server provides 11 tools for discovery, search, and data access—designed for iterative, token-efficient agent workflows (`search_csv` is stdio-only).

→ [MCP Server Documentation](libs/mcp/README.md)

---

## CACCHT Explorer

**CACCHT Explorer** is a program for reading, searching and comparing corpora side by side (BHSA, Samaritan Pentateuch, Dead Sea Scrolls, …), built on Context-Fabric. It runs on your own computer and works offline. It has five interfaces (Parallel, Panes, Reader, Interlinear, Concordance), a lexicon, optional BDB, the JPS 1917, and the Statenvertaling, and lets Claude or ChatGPT propose searches.

- **Standalone program** (no Python needed): for Windows, macOS and Linux, under [Releases](https://github.com/Context-Fabric/context-fabric/releases) (the release marked *Latest*).
- **With pip** (Python 3.13 or newer):

  ```bash
  pip install "cfabric-browser[window]"
  caccht-explorer download bhsa sp dss    # get the corpora, once
  caccht-explorer                         # start it
  ```

  Or with the core and the MCP server in one go: `pip install "context-fabric[explorer,mcp]"`. From context-fabric 0.6.0 on, the core is the Rust one, which searches several times faster.

→ [Guide to CACCHT Explorer](https://caccht.github.io/explorer/) · [Explorer README](libs/explorer/README.md) (options, API, development)

---

## Memory Efficiency

Text-Fabric loads entire corpora into memory—effective for single-user research, but each parallel worker duplicates that memory footprint. Context-Fabric keeps the corpus memory-mapped, so resident memory stays low and multiple workers share the same on-disk pages instead of duplicating the corpus in RAM.

On BHSA (1.4M nodes, 109 features), loading adds **8 MB** of resident memory versus Text-Fabric's **6.1 GB**, and peak memory after the gate workload is **262 MB** versus **6.3 GB** — about **24x less** (~96% less) in a single process, with the gap widening across parallel workers because the mmap'd pages are shared.

---

## Installation

Requires Python **3.13 or later** (no required runtime dependencies).

```bash
# Core library
pip install context-fabric

# With MCP server (installs stable cfabric-mcp>=0.1.9)
pip install "context-fabric[mcp]"

# Or install the 0.2.0rc1 prerelease directly
pip install --pre cfabric-mcp
```

Optional extras:

| Extra | Adds |
|---|---|
| `context-fabric[explorer]` | `cfabric-browser[window]` (CACCHT Explorer) |
| `context-fabric[mcp]` | `cfabric-mcp>=0.1.9` server for AI agents (or `pip install --pre cfabric-mcp` for `0.2.0rc1`) |
| `context-fabric[numpy]` | NumPy, for `F.<feature>.vs_array` |
| `context-fabric[download]` | `huggingface_hub`, for `cfabric.download` |
| `context-fabric[benchmarks]` | `cfabric-benchmarks` suite |

## Quick Start

```python
from cfabric import Fabric

# Load a corpus
CF = Fabric(locations='path/to/corpus')
api = CF.load('feature1 feature2')

# Navigate nodes and traverse structure
for node in api.N.walk():
    print(api.F.feature1.v(node))
    embedders = api.L.u(node)  # nodes containing this node
    embedded = api.L.d(node)   # nodes within this node
    break

# Search patterns
results = api.S.search('''
clause
  phrase function=Pred
    word sp=verb
''')
```

## Core API

| API | Purpose |
|-----|---------|
| **N** | Walk nodes in canonical order |
| **F** | Access node features |
| **E** | Access edge features |
| **L** | Navigate locality (up/down the hierarchy) |
| **T** | Retrieve text representations |
| **S** | Search with structural templates |
| **C** | Access precomputed data (levels, order, rank, levUp, levDown, ...) |

---

## Performance

Context-Fabric trades **one-time compilation cost** for **dramatic runtime efficiency**. Compile once, benefit forever.

Measured on BHSA (Hebrew Bible, 1.4M nodes, 109 features) against Text-Fabric 13.0.19 on the same machine (`cfabric_benchmarks.perf_gate`, 2026-10-14):

| Metric | Text-Fabric | Context-Fabric |
|--------|-------------|----------------|
| Load (compiled) | 4.3 s | 0.003 s |
| Memory added by loading | 6.1 GB | 8 MB |
| Peak memory after the gate workload | 6.3 GB | 262 MB |
| 12 gate queries, total | 2.36 s | 0.19 s |
| First load (compiles the cache) | ~38 s | ~30 s |
| Cache on disk | 138 MB | 614 MB |

The `First load` and `Cache on disk` figures above come from the `perf_gate` session; the separate [`RC1_BASELINES.md`](libs/benchmarks/baselines/RC1_BASELINES.md) cold-load measurement (cache deleted, OS file cache warm) is 35.3 s for Text-Fabric and 28.7 s for Context-Fabric.

Steady-state per-call latency is faster than Text-Fabric on most probes (e.g. `L.d` 0.153 µs vs 0.608 µs, `T.sectionFromNode` 0.51 µs vs 5.68 µs, `T.text` (verse) 1.64 µs vs 9.35 µs). `L.u` (0.144 µs vs 0.115 µs) and a full `N.walk()` (17 ms vs 11 ms) build fresh Python ints where Text-Fabric returns pre-built tuples. Full numbers and the per-call table are in the [core README](libs/core/README.md#performance), `libs/benchmarks/baselines/cf_0.6.0_record.json`, and `libs/benchmarks/baselines/bhsa_tf.json`.

Run benchmarks yourself:

```bash
pip install context-fabric[benchmarks]
python -m cfabric_benchmarks.perf_gate --engine cf --assert --strict
```

---

## Packages

| Package | Description |
|---------|-------------|
| [context-fabric](libs/core/) | Core graph engine |
| [cfabric-mcp](libs/mcp/) | MCP server for AI agents |
| [cfabric-browser](libs/explorer/) | CACCHT Explorer: reading, searching and comparing corpora |
| [cfabric-benchmarks](libs/benchmarks/) | Performance benchmarking suite |

## Links

- [Core Changelog](libs/core/CHANGELOG.md)
- [MCP Changelog](libs/mcp/CHANGELOG.md)
- [Explorer Changelog](libs/explorer/CHANGELOG.md)
- [Benchmarks Changelog](libs/benchmarks/CHANGELOG.md)
- [Testing Guide](TESTING.md)

## Citation

If you use Context-Fabric in your research, please cite:

> Kingham, Cody. 2026. ["Introducing Context-Fabric: Scalable Corpus Analysis for the Agentic Era."](https://doi.org/10.7146/hn.171074) *HIPHIL Novum* 11 (3): 26–46. https://doi.org/10.7146/hn.171074

An earlier technical paper: Kingham, Cody. ["Carrying Text-Fabric Forward: Context-Fabric and the Scalable Corpus Ecosystem."](https://github.com/Context-Fabric/context-fabric/blob/master/docs/intro-to-cf/intro-to-cf.pdf) January 2026.

## Authors

Context-Fabric by [Cody Kingham](https://github.com/codykingham), built on [Text-Fabric](https://github.com/annotation/text-fabric) by [Dirk Roorda](https://github.com/dirkroorda).

## License

MIT

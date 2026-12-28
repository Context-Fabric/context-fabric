# Context-Fabric Documentation Site

Next.js documentation and landing site for [Context-Fabric](https://context-fabric.ai).

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. The landing page lives in `src/app/page.tsx` and uses `Source Serif 4`, `Inter`, and `JetBrains Mono` loaded via `next/font/google` in `src/app/layout.tsx`.

## Build

```bash
npm run build   # runs `next build --webpack`
npm run start   # serves the production build
```

API reference pages under `/docs/api/[package]` read generated JSON specs from `../docs/api/` (e.g. `cfabric.json`, `cfabric_mcp.json`, `cfabric_benchmarks.json`).

## Linting

```bash
npm run lint
```

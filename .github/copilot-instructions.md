# SlowFrame Vectors

Open-source repository of rigged, token-themed vector graphics (SVGs) for SlowFrame Motion 3D and web animation engines, hosted on GitHub Pages at `https://its-ash.github.io/slowframe-vectors/`.

## Structure
- `vectors/<category>/<id>.svg` — Source rigged SVGs (`viewBox="0 0 512 512"`, semantic `<g id="...">` animatable parts, CSS custom property tokens `--sf-surface`, `--sf-primary`, `--sf-accent`, `--sf-accent2`, `--sf-ink`).
- `vectors/catalog.meta.json` — Human-readable names, descriptions, and search tags per vector ID.
- `scripts/build-index.mjs` — Validates SVGs, extracts animatable `<g id>` parts, generates `index.json` and `docs/index.json`, mirrors `docs/vectors/`, and writes `docs/.nojekyll`.
- `docs/` — Static GitHub Pages interactive showcase & CDN.

## Rules
- Every SVG must use `viewBox="0 0 512 512"`, contain zero `<script>` tags, zero `on*=` attributes, and zero `<foreignObject>` elements.
- Use named `<g id="...">` groups for every animatable sub-part so motion engines can animate parts independently.
- Run `npm run build` after adding or editing any SVG before committing and pushing to `main`.

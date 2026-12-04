# SlowFrame Vectors

Open-source library of **rigged, style-portable SVG vector graphics** built for [SlowFrame](https://github.com/its-ash/slowframe) Motion 3D and any web or video animation engine.

- **Live Landing Page & Inspector:** https://its-ash.github.io/slowframe-vectors/
- **Machine-Readable Index:** https://its-ash.github.io/slowframe-vectors/index.json

## Why Rigged Vectors?
Every vector in this library follows three rules:
1. **Normalized geometry**: `viewBox="0 0 512 512"` with crisp, clean vector paths.
2. **Named animatable layers**: Semantic `<g id="...">` groups (for example `#lid`, `#silicon-die`, `#gate-electrode`, `#channel-glow`, `#electrons`) so motion engines can open cutaways, pulse currents, and move rigs independently.
3. **Style-portable color tokens**: Semantic CSS custom properties (`--sf-surface`, `--sf-primary`, `--sf-accent`, `--sf-accent2`, `--sf-ink`) with built-in fallback values so one SVG adapts across all 39 SlowFrame animation styles.

## Usage
Fetch the index to check if a vector already exists before generating a new one:

```js
const index = await fetch('https://its-ash.github.io/slowframe-vectors/index.json').then((r) => r.json());
const match = index.vectors.find((v) => v.tags.includes('mosfet'));
const svg = await fetch(match.url).then((r) => r.text());
```

## Development
```sh
make run     # Build index + start local preview at http://127.0.0.1:4173
make start   # Validate SVGs + rebuild index.json and docs/
make deploy  # Rebuild, commit, and push to main (updates GitHub Pages)
```

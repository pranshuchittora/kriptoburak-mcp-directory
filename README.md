# MCP Servers Directory

Static directory for discovering and installing MCP servers.

## Development

```bash
npm install
npm run dev
```

Build production assets (catalog JSON + Astro + Pagefind):

```bash
npm run build
```

Optional catalog tweaks (hide entries, override titles) live in `config/overrides.json` and are applied by `npm run build:data`.

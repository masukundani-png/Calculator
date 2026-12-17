# Nexus Scientific Pro

Precision scientific calculator for the browser, with natural expression editing, exact fractions, history and variables.

**Status:** private project, not deployed.

## Features

- **Scientific calculator** with a decimal engine for precise arithmetic
- **Graphing** with graph analysis
- **Algebra and calculus** tools, including equation solvers
- **Complex numbers**
- **Statistics**
- **Financial** calculations
- **Unit conversion**
- **Programmer mode**
- **History** and **settings**
- **AI assistant** panel (uses the Gemini API through the server)

## Stack

React, TypeScript, Vite and an Express server (`server.ts`).

## Run locally

```bash
npm install
npm run dev
```

## Live demo

Published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`: https://masukundani-png.github.io/Calculator/

The Pages build is static, so it has no server: Google sign-in, cloud history and the AI assistant need `server.ts` and are unavailable there. History, saved items and variables are kept in the browser instead. One-time setup: Settings > Pages > Source: "GitHub Actions".

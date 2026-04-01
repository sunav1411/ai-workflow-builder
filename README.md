# NextFlow Studio

Krea-inspired workflow builder built with Next.js, TypeScript, Tailwind CSS, Zustand, and React Flow.

## What is included

- Pixel-polished workflow canvas with left node library and right execution history
- Six functional node types: text, upload image, upload video, LLM, crop image, extract frame
- Sample workflow preloaded for the required product marketing kit scenario
- DAG-safe type-checked connections with animated edges
- Full, selected, and single-node execution modes
- Inline LLM result rendering inside the LLM nodes
- Persistent workflow/history state in local storage
- JSON import/export
- Undo/redo
- Prisma/Postgres schema scaffold
- Environment template for Clerk, Trigger.dev, Transloadit, and Gemini

## Run locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Production checks

```bash
npm run lint
npm run build
```

## Notes

- The current build ships a polished frontend prototype and simulated execution engine so the product can be demoed end to end without API keys.
- Real Clerk authentication, Trigger.dev jobs, Transloadit uploads, Gemini requests, and Prisma persistence are scaffolded at the repo level but not yet wired to live services.

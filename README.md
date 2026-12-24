# Professor Cure

Professor Cure’s e-commerce website, built with Next.js 16, React, TypeScript, Tailwind CSS, Supabase, Drizzle, and Razorpay.

## Requirements

- Node.js 24
- pnpm 10.30.0

## Local development

```bash
# macOS/Linux: cp .env.example .env.local
# PowerShell: Copy-Item .env.example .env.local
pnpm install --frozen-lockfile
pnpm dev
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

Razorpay, Supabase credentials, and production hosting are intentionally not configured until their implementation phases.

# BAYYINAH | بَيّنة

BAYYINAH helps Arabic- and English-speaking individuals and teams analyze spreadsheets and documents, ask evidence-grounded questions, and export reports.

## Run & Operate

- Use the managed `artifacts/bayyinah: web` and `artifacts/api-server: API Server` workflows to run the application in Replit; they provide the required `PORT` and `BASE_PATH` values.
- `pnpm run typecheck` — typecheck all workspace packages.
- `pnpm --filter @workspace/api-server exec vitest run` — run API, analytics, and export tests.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate client hooks and schemas from the API contract.
- `pnpm --filter @workspace/db run push` — push database schema changes to the development database only.
- The API requires `DATABASE_URL`. OpenAI integration values are managed by Replit when the integration is enabled.

## Stack

- pnpm workspace, TypeScript, React, Vite, Tailwind CSS, TanStack Query, and Wouter.
- API: Express 5, Zod, and OpenAPI-generated request validation and client hooks.
- Database: PostgreSQL with Drizzle ORM.
- Data analysis: server-side TypeScript calculations for profiling, data quality, aggregations, outliers, correlation, regression, forecasting, and clustering.
- Exports: PDF, DOCX, and PPTX generators.

## Where things live

- `artifacts/bayyinah/src/` — bilingual web UI, routes, shared components, and theme.
- `artifacts/api-server/src/` — authentication, workspace access control, uploads, analysis, document intelligence, conversations, and reports.
- `lib/api-spec/openapi.yaml` — source of truth for the API contract.
- `lib/db/` — database schema and connection.
- `artifacts/api-server/src/lib/` — parsers, analytics, AI provider, and report exporters.
- `README.md` — setup, architecture, validation, and known limitations.

## Architecture decisions

- The API and data engine use TypeScript/Express instead of a separate Python service so Replit can build and host the web app and API in the existing workspace.
- OpenAPI is the source of truth for both server schemas and generated React Query client hooks.
- Statistical values are calculated by deterministic server-side code; the language model explains results and does not supply computed metrics.
- User sessions, parsed datasets, uploaded bytes, and generated reports are persisted in PostgreSQL. App Storage was not available for this account, so file bytes currently use Base64 database columns; see the production limitation in `README.md`.

## Product

- Personal and team workspaces with role-based access and isolated files.
- CSV/Excel analysis, PDF/DOCX text extraction, document summaries, and AI conversations in English or Arabic.
- Interactive charts, synthetic demo workspace, global search, activity history, and PDF/DOCX/PPTX exports.

## User preferences

- No additional project-specific preferences recorded.

## Gotchas

- The Vite config requires both `PORT` and `BASE_PATH`; run the managed web workflow or supply both variables to a manual build.
- The API and web app are separate managed artifacts; the API is routed under `/api`.
- PDF export uses standard PDF fonts and has limited Arabic shaping; DOCX and PPTX support Arabic text more fully.
- Email delivery, automatic email verification, API rate limiting, and direct App Storage uploads are not configured yet. Review the known limitations in `README.md` before scaling or publishing publicly.

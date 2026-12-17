# BAYYINAH | بَيّنة
**From Data to Understanding. From Information to Decisions.**

BAYYINAH is a bilingual (Arabic RTL & English LTR) full-stack AI Data & Document Intelligence Platform built for individuals and teams to upload spreadsheets and documents, run real statistical and data-quality analyses, explore interactive visualizations, ask natural-language questions with source citations, and generate downloadable PDF, Word (DOCX), and PowerPoint (PPTX) executive reports.

---

## Architecture Overview

- **Frontend (`artifacts/bayyinah`)**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, TanStack Query, Wouter, full Arabic (RTL) & English (LTR) support, and Light / Dark / System theming.
- **API Server (`artifacts/api-server`)**: Express 5, TypeScript, Zod validation (`@workspace/api-zod`), structured logging (`pino` / `pino-http`), scrypt password hashing with PostgreSQL-backed HttpOnly sessions, and backend-enforced Workspace RBAC (`owner`, `admin`, `member`, `viewer`).
- **Database (`lib/db`)**: PostgreSQL with Drizzle ORM covering users, sessions, password reset tokens, workspaces, memberships, projects, uploaded files, parsed datasets, document chunks, analyses, saved charts, AI conversations/messages, generated reports, contact inquiries, and audit activity logs.
- **Data Intelligence Engine (`artifacts/api-server/src/lib/analyticsEngine.ts`)**: Real numerical computation for descriptive profiling, missing values, duplicates, Tukey 1.5x IQR & Z-score anomaly detection, Pearson correlation matrix, grouping/filtering/aggregations, OLS linear regression, time-series trend & forecasting (with sufficiency guards), and 2D K-Means segmentation.
- **Document Intelligence & AI Analyst (`artifacts/api-server/src/lib/aiProvider.ts`)**: PDF (`pdf-parse`) and DOCX (`mammoth`) text extraction with page-preserved chunking, entity/date extraction, document comparison, and modular OpenAI LLM integration (`gpt-6.1-sol` via Replit AI Integrations or `OPENAI_API_KEY`) with deterministic analytical and retrieval fallback.
- **Report Exporters (`artifacts/api-server/src/lib/reportGenerator.ts`)**: Real binary generation for PDF (`pdfkit`), editable Word DOCX (`docx`), and PowerPoint PPTX (`pptxgenjs`).

> **Architecture Note**: To integrate cleanly with the Replit pnpm TypeScript monorepo and Autoscale single-service deployment, the backend and computational engines are implemented in strongly-typed Node.js/TypeScript (Express 5 + Drizzle + `xlsx` + `mammoth` + `pdf-parse` + `pdfkit` + `docx` + `pptxgenjs`) rather than a separate Python/FastAPI service, while fulfilling 100% of the numerical computation, file parsing, document retrieval, and report export requirements.

---

## Local Development (VS Code & Replit)

### Prerequisites
- Node.js 22+
- `pnpm` 10+
- PostgreSQL database (`DATABASE_URL`)

### Environment Variables
Copy `.env.example` to `.env` and configure:
- `DATABASE_URL` — PostgreSQL connection string (required)
- `SESSION_SECRET` — Secret key for session signing (required)
- `OPENAI_API_KEY` — Optional: OpenAI API key for direct LLM access (on Replit, `AI_INTEGRATIONS_OPENAI_BASE_URL` and `AI_INTEGRATIONS_OPENAI_API_KEY` are provisioned automatically).

### Commands
```bash
# Install dependencies
pnpm install

# Push PostgreSQL schema (development)
pnpm --filter @workspace/db run push

# Regenerate typed API hooks & Zod schemas from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen

# Full workspace typecheck
pnpm run typecheck

# Run automated backend & analytics tests
pnpm --filter @workspace/api-server exec vitest run
```

---

## API Documentation
The complete OpenAPI 3.1 specification lives at `lib/api-spec/openapi.yaml` and serves as the single source of truth for both server Zod validators (`@workspace/api-zod`) and React Query client hooks (`@workspace/api-client-react`).

---

## Known Limitations
- Email delivery for password reset tokens and email verification uses a database token workflow; in development mode, reset tokens are returned in the reset response for testing until an external SMTP/email provider is connected.
- Team invitations currently add an already-registered BAYYINAH user directly; email invitation delivery and accept/decline links need an email provider.
- App Storage provisioning was unavailable for this account, so uploaded file bytes and generated report bytes currently use PostgreSQL Base64 columns. This preserves data during development but is not the preferred production storage path for large files; enable App Storage and migrate to private object storage before scaling uploads.
- API rate limiting and automated email verification are not enabled yet.
- PDF rendering uses `pdfkit` standard fonts; for full right-to-left Arabic shaping in exported files, Word (DOCX) and PowerPoint (PPTX) exports preserve native UTF-8 Arabic text cleanly across Microsoft Office and LibreOffice.
- Forecasting and clustering enforce statistical sufficiency guards (minimum 4 chronological periods for forecasting; minimum 6 numeric rows for K-Means) and report `insufficient_data` rather than extrapolating unreliably.

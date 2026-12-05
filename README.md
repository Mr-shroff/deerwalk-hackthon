# Haq (हक) — Nepal Welfare Benefits Finder

**Ask 8 questions. Claim what you're owed.**

Haq is a bilingual (Nepali & English), accessible civic web application for Nepal that helps citizens discover every government welfare scheme they qualify for, see the total annual value in NPR, understand why they qualify in plain language, and download pre-filled one-page application PDFs with document checklists and nearest Ward/Municipality office details.

## Architecture Highlights
- **Deterministic Rules Engine (`src/shared/rulesEngine.ts`):** Pure TypeScript eligibility evaluation (`matchSchemes()`) with zero AI guesswork.
- **Database & User Accounts (`server/db.ts`):** Built-in SQLite (`data/haq.db`) + `data/profiles.json` sync storing user accounts (`/signup`, `/login`), hashed passwords (`scrypt`), saved family profiles, and applied scheme status.
- **Pre-Filled Printable PDFs (`server/pdf.ts`):** Generates 1-page pre-filled application worksheets and family summary PDFs via `pdfkit`.
- **Grounded Explanations & Q&A (`server/gemini.ts`):** Uses `@google/genai` (`gemini-4-hydrogen`) strictly grounded on `data/schemes.json`, automatically falling back to deterministic **Mock Mode** when `GEMINI_API_KEY` is blank or `MOCK_MODE=true`.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Run Unit Tests

```bash
npx --yes tsx --test tests/rulesEngine.test.ts
```

## Production Build

```bash
npm run build
npm start
```

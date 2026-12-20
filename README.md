# The Open Field

Open benchmark for the free models of Freebuff. Static site plus a Vercel app for CSV/JSON uploads.

## How upload and import work

- The page at `/` shows the scoreboard and an upload form (`#upload`).
- The form sends a CSV or JSON file to `POST /api/upload` (multipart field `file`). The browser sends no storage secrets.
- `lib/core.mjs` parses the file, validates every row against the schema and the known model/task list, and computes medians, aggregates, time and hours columns. Empty optional values stay `null` and are never filled in.
- The whole upload is checked first. If any row is invalid, the API returns HTTP 422 with row errors and changes nothing.
- If all rows are valid, `lib/store.mjs` stores the raw file, stores any `rawAnswer` values, merges the rows by `modelId + taskId + run`, bumps `revision`, and writes the dataset.
- Storage is a Vercel Blob store in production (`BLOB_READ_WRITE_TOKEN`, server only). Local runs and tests use `.local-data/`.
- `GET /api/benchmark` returns the current dataset. `GET /api/dataset.js` feeds the page, so the scoreboard reloads with the new data. `/benchmark.json` is rewritten to the API.
- Local CLI: `npm run bench:import -- <results.csv|results.json>` runs the same validation and merge and writes `site/benchmark.json` and `data/seed.json`.

Required fields: `modelId`, `taskId`, `run` (1-99), `date` (YYYY-MM-DD), `reviewer`, `score` (0-100).
Optional: `modelName`, `taskName`, `passedTests`, `timeToFirstTokenMs`, `timeToAnswerMs`, `hoursUsed`, `notes`, `answerFile`, `rawAnswer`.

## Commands

- `npm test` runs unit and end-to-end tests.
- `npm run dev` starts the local server (default port 3000).
- `npm run build` copies `site/` to `public/`, applies the static patches and writes `data/seed.json`.
- `npm run bench:import -- <file>` imports results locally.

## Deploy

Vercel project linked to `GekkeTovie/the-open-field`. Build command: `node scripts/build.mjs`; output: `public/`; functions in `api/`. If a static asset is missing from `site/`, the build fetches it from the published Freebuff Sites copy.

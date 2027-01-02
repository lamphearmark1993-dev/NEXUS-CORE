# NEXUS CORE

Your AI project control center. Chat with NEXUS about your projects and it plans and tracks their tasks. Installs on Android as an app.

## What's in it
- **AI chat** (Azure OpenAI) that knows every project and open task, and can add or update tasks itself
- **Photos**: attach a picture in chat and NEXUS understands it (gpt-4o-mini vision)
- **Documents**: upload PDFs, Word, Excel or scans (Azure Document Intelligence, free 500 pages/mo); NEXUS searches and reads them
- **Voice**: 🎤 talk to NEXUS and have replies read aloud (built into Chrome on Android)
- **Agent tab**: NEXUS sees and drives the Windows PC (live screen, AI or tap-to-click manual mode, voice, Stop, history replay). Setup in `docs/AGENT.md`
- **Model picker**: Azure OpenAI, Gemini, GitHub Models (DeepSeek from its catalog), DeepSeek API, Azure DeepSeek
- **Projects board**: tasks per project, check off, add by hand
- **Sign-in** with an owner access key (signed 30-day sessions, login rate limit)
- **Android app** via PWA: open it in Chrome → menu → *Add to Home screen* / *Install app*
- JSON file storage (PostgreSQL schema proposal in `db/schema.sql` for later)

## Run locally
```bash
cp .env.example .env   # fill in NEXUS_ACCESS_KEY (AI keys optional)
export $(grep -v '^#' .env | xargs)
npm run dev
```
Open http://localhost:3000

## Deploy to Azure (free with Azure for Students)
See `docs/DEPLOY_AZURE.md`.

## Tests
`npm test` runs the API tests (fake PC agent and mock model) and a headless-Chromium UI test (needs Python 3 with pillow + playwright).

## API
See `docs/API.md`.

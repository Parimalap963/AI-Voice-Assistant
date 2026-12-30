# JARVIS — Intelligent Multilingual Voice Assistant

> *"Intelligence with elegance. Assistance without boundaries."*

JARVIS is a full-stack AI digital concierge built with **Next.js App Router**, **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Sarvam AI**, and **Supabase (PostgreSQL, Auth & Row Level Security)**.

---

## Key Features

- **British Digital Concierge Persona**: Server-side system prompt (`src/lib/jarvis-prompt.ts`) enforcing a composed, witty, concise spoken style (1–3 sentences, under 50 words by default, no Markdown/URLs/symbols in speech).
- **Verified Sarvam AI Voice Pipeline** (non-deprecated endpoints from `docs.sarvam.ai`):
  - **STT**: `POST /speech-to-text` (`saaras:v4`)
  - **Chat LLM**: `POST /v2/chat/completions` (`sarvam-105b-conversations` with `x-session-affinity`)
  - **TTS**: `POST /text-to-speech` (`bulbul:v3`, selectable speakers)
- **Honest Multilingual Support (10 Languages)**:
  - **Verified Sarvam AI end-to-end (STT + Chat + TTS)**: English (`en-IN`), Hindi (`hi-IN`), Telugu (`te-IN`), Tamil (`ta-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`).
  - **Text mode + optional browser Speech Synthesis fallback**: Spanish (`es-ES`), French (`fr-FR`), German (`de-DE`), Japanese (`ja-JP`) — explicitly flagged because Sarvam `saaras:v4`, `sarvam-105b-conversations`, and `bulbul:v3` do not support these languages.
- **Complete Voice State Machine**: `IDLE`, `LISTENING`, `PROCESSING`, `THINKING`, `SPEAKING`, `ERROR` with live microphone & playback waveform visualization, pause/resume/stop controls, interruption handling, duplicate-request guards, and retry support.
- **Website-Aware Intelligence & Safe Action Engine**: Structured verified website context (`src/lib/website-context.ts`) and allowlisted action execution (`src/lib/actions.ts`) with native `<dialog>` confirmation modals for sensitive changes and deletions.
- **Supabase PostgreSQL + Auth + RLS**: Private per-user `profiles`, `conversations`, `messages`, and `user_preferences` tables with UUID PKs, foreign keys, indexes, and strict `auth.uid()` RLS policies (`supabase/schema.sql`). Raw microphone recordings are **never** stored permanently by default.

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion, Lucide React
- **AI & Voice**: Sarvam AI (`saaras:v4`, `sarvam-105b-conversations`, `bulbul:v3`)
- **Database & Auth**: Supabase PostgreSQL, `@supabase/ssr`, Row Level Security
- **Validation**: Zod v4
- **Deployment**: GitHub + Vercel Serverless Functions

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and supply your real credentials (never commit `.env.local`):

```env
SARVAM_API_KEY=your_sarvam_api_key_here

NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
SUPABASE_SECRET_KEY=sb_secret_your_key_here
```

Optional overrides:

```env
SARVAM_STT_MODEL=saaras:v4
SARVAM_CHAT_MODEL=sarvam-105b-conversations
SARVAM_TTS_MODEL=bulbul:v3
SARVAM_TTS_SPEAKER=shubh
JARVIS_MAX_HISTORY_MESSAGES=16
```

### 3. Configure Supabase Database

1. Create a Supabase project.
2. Open the **SQL Editor** and run the full contents of [`supabase/schema.sql`](./supabase/schema.sql).
3. Verify under **Authentication → Providers** that **Email** sign-in is enabled.
4. Confirm all four tables (`profiles`, `conversations`, `messages`, `user_preferences`) show **RLS enabled**.

> **Guest mode**: If Supabase environment variables are omitted locally, JARVIS still runs in transient guest session mode using in-browser context once `SARVAM_API_KEY` is provided.

### 4. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Quality Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## API Routes

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Non-secret configuration & model status |
| `/api/speech-to-text` | `POST` | Multipart audio upload → Sarvam `saaras:v4` transcript (10 MB max, MIME checked, rate limited) |
| `/api/chat` | `POST` | JARVIS system prompt + bounded history → Sarvam `sarvam-105b-conversations` + action proposal + Supabase persistence |
| `/api/text-to-speech` | `POST` | Sanitized reply + language validation → Sarvam `bulbul:v3` MP3 audio |
| `/api/conversations` | `GET`, `POST` | List/create authenticated user conversations (RLS enforced) |
| `/api/conversations/[id]` | `GET`, `PATCH`, `DELETE` | Load/rename/delete authenticated user conversation |
| `/api/profile` | `GET`, `PATCH` | Read/update authenticated user profile and preferences |

---

## Vercel Deployment

1. Push this repository to GitHub (confirm `.env.local` is ignored by `.gitignore`).
2. Import the repository in **Vercel**.
3. Add the environment variables (`SARVAM_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`) in **Project Settings → Environment Variables**.
4. Deploy. All API routes run on Node.js serverless runtime with `maxDuration = 30`.
5. In Supabase **Authentication → URL Configuration**, add your production Vercel URL to **Site URL** and **Redirect URLs**.

---

## Troubleshooting

- **Sarvam AI returns 401/403**: Double-check `SARVAM_API_KEY` in `.env.local` (and Vercel env vars) and restart the dev server.
- **Spanish / French / German / Japanese voice returns 422**: Expected behavior — Sarvam STT (`saaras:v4`) and TTS (`bulbul:v3`) only cover English + Indian languages. Use text input and optionally enable **Browser Speech Synthesis Fallback** in Settings.
- **Microphone denied**: Allow microphone access for `localhost:3000` (or HTTPS production origin) in browser site settings. Text input remains available as a fallback.
- **Conversations not persisting**: Confirm Supabase env vars are set, `supabase/schema.sql` has been executed, and you are signed in via the sidebar.
- **No audio auto-play**: Some browsers block autoplay prior to user interaction; click **Resume Audio** or the **Listen** button on any assistant message.
- **Rate limits**: Built-in sliding-window rate limiting is per serverless isolate. For distributed strict limits across regions, integrate Upstash Redis / Vercel KV.

---

## Architecture Note

JARVIS is intentionally implemented as a **turn-based voice assistant** (record → STT → LLM → TTS → playback) rather than full-duplex real-time streaming phone audio, matching the REST architecture configured here.

# Swara AI (V1)

Upload a chapter PDF and get a focused 5, 10, or 15-minute revision with key points, verified line-by-line explanations, audio narration, and chapter-grounded Q&A.

## Stack

- **Frontend**: React, Vite, TypeScript, Tailwind CSS, Framer Motion (`motion/react`), Lucide icons, `pdfjs-dist`
- **Backend**: Express + TypeScript (`server.ts`, port `3000`)
- **AI**: `@google/genai` (server-side only)
- **Auth & Database**: Supabase Auth + Postgres with Row Level Security (RLS)

## Environment Variables

Set these variables in your environment (never expose `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` to the browser):

| Variable | Where | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server only | Gemini API key for revision, TTS, and Q&A |
| `SUPABASE_URL` | Server & client | Your Supabase project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Server & client | Your Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Enforces per-user daily usage tracking safely on the server |

## Supabase Setup (SQL & RLS Policies)

Run this SQL in the Supabase SQL Editor to create the `stories` and `usage` tables with Row Level Security:

```sql
-- 1. Saved chapters table
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  language text not null check (language in ('Hinglish', 'English')),
  mode text not null check (mode in ('exam', 'story')),
  summary jsonb not null default '[]'::jsonb,
  line_by_line jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists stories_user_id_created_at_idx
  on public.stories (user_id, created_at desc);

alter table public.stories enable row level security;

drop policy if exists "Users can read own stories" on public.stories;
create policy "Users can read own stories"
  on public.stories for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own stories" on public.stories;
create policy "Users can insert own stories"
  on public.stories for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own stories" on public.stories;
create policy "Users can delete own stories"
  on public.stories for delete
  using (auth.uid() = user_id);

-- 2. Daily usage tracking table (2 free chapters/day per user)
create table if not exists public.usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, date)
);

alter table public.usage enable row level security;

drop policy if exists "Users can view own usage" on public.usage;
create policy "Users can view own usage"
  on public.usage for select
  using (auth.uid() = user_id);

-- Usage inserts/updates are enforced server-side via SUPABASE_SERVICE_ROLE_KEY.
```

### Optional: Google Sign-In

In Supabase Dashboard -> **Authentication -> Providers -> Google**, enable Google OAuth and add your app URL to **Authentication -> URL Configuration -> Redirect URLs**.

## Build & Run

```bash
npm install
npm run build
npm start
```

Development server:

```bash
npm run dev
```

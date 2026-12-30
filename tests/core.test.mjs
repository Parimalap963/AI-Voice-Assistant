import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("central language config covers all 10 required languages with explicit Sarvam flags", () => {
  const source = readFileSync(new URL("../src/lib/languages.ts", import.meta.url), "utf8");
  const requiredCodes = [
    "en-IN",
    "hi-IN",
    "te-IN",
    "ta-IN",
    "kn-IN",
    "ml-IN",
    "es-ES",
    "fr-FR",
    "de-DE",
    "ja-JP",
  ];
  for (const code of requiredCodes) {
    assert.ok(source.includes(`"${code}"`), `Missing language code ${code}`);
  }
  assert.match(source, /sarvamSttSupported:\s*false/, "Non-Sarvam languages must be flagged false");
  assert.match(source, /sarvamTtsSupported:\s*false/, "Non-Sarvam TTS languages must be flagged false");
});

test("Sarvam client uses verified non-deprecated endpoints and models", () => {
  const envSource = readFileSync(new URL("../src/lib/env.ts", import.meta.url), "utf8");
  const sarvamSource = readFileSync(new URL("../src/lib/sarvam.ts", import.meta.url), "utf8");

  assert.ok(envSource.includes("saaras:v4"), "Should default STT to saaras:v4");
  assert.ok(
    envSource.includes("sarvam-105b-conversations"),
    "Should default chat to sarvam-105b-conversations",
  );
  assert.ok(envSource.includes("bulbul:v3"), "Should default TTS to bulbul:v3");
  assert.ok(!envSource.includes("sarvam-m"), "Must not use deprecated sarvam-m");
  assert.ok(!envSource.includes("saarika:v2.5"), "Must not use deprecated saarika:v2.5");

  assert.ok(sarvamSource.includes("/speech-to-text"));
  assert.ok(sarvamSource.includes("/v2/chat/completions"));
  assert.ok(sarvamSource.includes("/text-to-speech"));
  assert.ok(sarvamSource.includes("api-subscription-key"));
});

test("Supabase schema enables RLS and defines all four required tables", () => {
  const sql = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const table of [
    "public.profiles",
    "public.conversations",
    "public.messages",
    "public.user_preferences",
  ]) {
    assert.ok(sql.includes(`create table if not exists ${table}`), `Missing table ${table}`);
    assert.ok(
      sql.includes(`alter table ${table} enable row level security`),
      `RLS not enabled on ${table}`,
    );
  }
  assert.ok(sql.includes("auth.uid()"), "RLS policies must enforce auth.uid()");
  assert.ok(sql.includes("gen_random_uuid()"), "UUID primary keys expected");
  assert.ok(
    sql.includes("grant select, insert, update, delete on public.conversations to authenticated"),
    "Authenticated role must have DML grants on conversations (still gated by RLS)",
  );
  assert.ok(
    sql.includes("grant select, insert, delete on public.messages to authenticated"),
    "Authenticated role must have DML grants on messages (still gated by RLS)",
  );
  assert.ok(
    sql.includes("add column if not exists updated_at"),
    "Schema must idempotently add missing updated_at column",
  );
  assert.ok(
    sql.includes("add column if not exists language"),
    "Schema must idempotently add missing language column",
  );
  assert.ok(sql.includes("notify pgrst, 'reload schema'"));
});

test("chat and conversation routes log Supabase errors and check message insert errors", () => {
  const chatSource = readFileSync(new URL("../src/app/api/chat/route.ts", import.meta.url), "utf8");
  const convSource = readFileSync(
    new URL("../src/app/api/conversations/route.ts", import.meta.url),
    "utf8",
  );
  const convByIdSource = readFileSync(
    new URL("../src/app/api/conversations/[id]/route.ts", import.meta.url),
    "utf8",
  );
  assert.ok(chatSource.includes("msgInsertErr"));
  assert.ok(chatSource.includes("persistenceWarning"));
  assert.ok(chatSource.includes("logSupabaseError"));
  assert.ok(convSource.includes("logSupabaseError"));
  assert.ok(convByIdSource.includes("logSupabaseError"));
});

test("action engine enforces confirmation on sensitive actions and route allowlisting", () => {
  const actionsSource = readFileSync(new URL("../src/lib/actions.ts", import.meta.url), "utf8");
  assert.ok(actionsSource.includes("ALLOWED_ROUTE_PATHS"));
  assert.ok(actionsSource.includes("alwaysRequireConfirmation: true"));
  assert.ok(actionsSource.includes("requiresConfirmation: true"));
  assert.ok(!actionsSource.includes("eval("));
  assert.ok(!actionsSource.includes("new Function"));
});

test("client components never reference server-only secret env vars", () => {
  const filesToCheck = [
    "../src/components/JarvisDashboard.tsx",
    "../src/components/AuthDialog.tsx",
    "../src/components/SettingsDialog.tsx",
    "../src/hooks/useVoiceEngine.ts",
    "../src/hooks/useJarvisSession.ts",
    "../src/lib/supabase/client.ts",
  ];

  for (const rel of filesToCheck) {
    const content = readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.ok(
      !content.includes("process.env.SARVAM_API_KEY"),
      `${rel} must not read process.env.SARVAM_API_KEY`,
    );
    assert.ok(
      !content.includes("process.env.SUPABASE_SECRET_KEY"),
      `${rel} must not read process.env.SUPABASE_SECRET_KEY`,
    );
  }
});

test("Sarvam STT strips codec parameters from MediaRecorder MIME types", () => {
  const sarvamSource = readFileSync(new URL("../src/lib/sarvam.ts", import.meta.url), "utf8");
  const voiceHookSource = readFileSync(
    new URL("../src/hooks/useVoiceEngine.ts", import.meta.url),
    "utf8",
  );
  assert.ok(sarvamSource.includes("normalizeSarvamAudioMime"));
  assert.ok(sarvamSource.includes('split(";")'));
  assert.ok(voiceHookSource.includes('rawType.split(";")'));
});

test("voice engine detaches audio event handlers before clearing src on teardown", () => {
  const voiceHookSource = readFileSync(
    new URL("../src/hooks/useVoiceEngine.ts", import.meta.url),
    "utf8",
  );
  assert.ok(voiceHookSource.includes("audio.onended = null;"));
  assert.ok(voiceHookSource.includes("audio.onerror = null;"));
  assert.ok(voiceHookSource.includes('audio.removeAttribute("src")'));
  assert.ok(voiceHookSource.includes("if (activeAudioRef.current !== audio) return;"));
  assert.ok(voiceHookSource.includes('ctx.state !== "running"'));
});

test("JARVIS system prompt supports general-purpose AI Q&A alongside website actions", () => {
  const prompt = readFileSync(new URL("../src/lib/jarvis-prompt.ts", import.meta.url), "utf8");
  assert.ok(prompt.includes("Intelligence with elegance. Assistance without boundaries."));
  assert.ok(prompt.includes("general-purpose intelligent AI voice assistant"));
  assert.ok(prompt.includes("Agentic AI"));
  assert.ok(prompt.includes("Never treat the website context below as the limit of your knowledge"));
  assert.ok(prompt.includes("1 to 3 concise sentences, generally under 50 words"));
  assert.ok(prompt.includes("Certainly. Right away. At your service."));
  assert.ok(prompt.includes("Never invent website features"));
});

import { NextResponse } from "next/server";
import { getMaxHistoryMessages, getSarvamConfig, getSupabasePublicConfig } from "@/lib/env";

export const runtime = "nodejs";

export async function GET() {
  const sarvam = getSarvamConfig();
  const supabase = getSupabasePublicConfig();

  return NextResponse.json({
    sarvamConfigured: sarvam.configured,
    supabaseConfigured: supabase.configured,
    sttModel: sarvam.sttModel,
    chatModel: sarvam.chatModel,
    ttsModel: sarvam.ttsModel,
    maxHistoryMessages: getMaxHistoryMessages(),
  });
}

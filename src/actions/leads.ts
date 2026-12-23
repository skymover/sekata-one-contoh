"use server";

import { z } from "zod";
import { extractLead, leadAiProvider, LeadAiError } from "@/lib/ai-lead";
import { requirePipelineUser } from "@/lib/auth";
import { AI_OFF_MESSAGE, MAX_CHAT, todayJakarta, type LeadDraft } from "@/lib/lead";

const chatSchema = z
  .string()
  .trim()
  .min(1, "Tempel chat-nya dulu.")
  .max(MAX_CHAT, `Chat terlalu panjang (maks ${MAX_CHAT.toLocaleString("id-ID")} karakter). Potong bagian yang penting saja.`);

/**
 * Ekstrak data calon klien dari chat WA yang ditempel sales.
 * Chat sengaja tidak disimpan (database maupun log); hanya dikirim ke AI lalu dibuang.
 */
export async function ekstrakLead(chat: unknown): Promise<{ lead?: LeadDraft; error?: string }> {
  const user = await requirePipelineUser();
  const parsed = chatSchema.safeParse(chat);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Chat tidak valid." };
  if (!leadAiProvider()) return { error: AI_OFF_MESSAGE };

  try {
    const lead = await extractLead(parsed.data, { today: todayJakarta(), salesName: user.full_name });
    return { lead };
  } catch (e) {
    if (e instanceof LeadAiError) return { error: e.message };
    console.error("[ekstrakLead] gagal", e instanceof Error ? e.name : typeof e);
    return { error: "AI gagal membaca chat. Coba lagi, atau isi form manual." };
  }
}

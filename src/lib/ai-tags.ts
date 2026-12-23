import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { DesignTag } from "./types";

const MODEL = process.env.AI_TAG_MODEL ?? "claude-opus-5-5";

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const TagResult = z.object({
  tags: z.array(z.string()),
  caption: z.string(),
});

/**
 * Minta Claude menyarankan tag jenis desain untuk satu foto instalasi.
 * Mengembalikan hanya slug yang ada di daftar tag.
 */
export async function suggestTags(
  image: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" },
  tags: DesignTag[],
): Promise<{ tags: string[]; caption: string }> {
  const client = new Anthropic();
  const tagList = tags.map((t) => `- ${t.slug}: ${t.label}`).join("\n");

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 1024,
    output_config: {
      effort: "low",
      format: betaZodOutputFormat(TagResult),
    },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system:
      "Kamu membantu perusahaan wallpaper & mural menandai foto hasil instalasi. " +
      "Pilih 1-3 tag jenis desain yang paling cocok HANYA dari daftar yang diberikan (pakai slug-nya). " +
      "Caption: satu kalimat singkat bahasa Indonesia yang mendeskripsikan desain dan ruangannya, tanpa menyebut nama klien.",
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: image.mediaType, data: image.data },
          },
          { type: "text", text: `Daftar tag:\n${tagList}` },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error(`AI tidak memberi tag (stop_reason: ${response.stop_reason})`);
  }

  const allowed = new Set(tags.map((t) => t.slug));
  return {
    tags: response.parsed_output.tags.filter((t) => allowed.has(t)).slice(0, 3),
    caption: response.parsed_output.caption.trim(),
  };
}

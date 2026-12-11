import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

export const assistantConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

export const anthropic = () => new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim() });

// On a safety decline the API re-runs the request on a fallback model.
const WITH_FALLBACK = ["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1"];
export const fallbackParams = () =>
  WITH_FALLBACK.includes(MODEL)
    ? { betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[], fallbacks: "default" as const }
    : {};

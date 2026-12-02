import { anthropic as aiSdkAnthropic } from "@ai-sdk/anthropic";
import { google as aiSdkGoogle, createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  anthropic as agentKitAnthropic,
  gemini as agentKitGemini,
} from "@inngest/agent-kit";

import { AI_MODELS, AiProvider, getModelOption } from "./ai-catalog";

export { AI_MODELS, DEFAULT_AI_MODEL_ID, getModelOption } from "./ai-catalog";
export type { AiModelOption, AiProvider } from "./ai-catalog";

export const getProviderApiKey = (provider: AiProvider): string | undefined => {
  if (provider === "google") {
    return (
      process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY
    );
  }
  return process.env.ANTHROPIC_API_KEY;
};

/**
 * Resolves a configured Vercel AI SDK LanguageModel, falling back across
 * available provider keys when the preferred key is unset.
 */
export const resolveAiSdkModel = (preferredModelId?: string) => {
  const preferred = getModelOption(preferredModelId);
  const preferredKey = getProviderApiKey(preferred.provider);

  const selected = preferredKey
    ? preferred
    : AI_MODELS.find((m) => Boolean(getProviderApiKey(m.provider)));

  if (!selected) {
    return null;
  }

  if (selected.provider === "google") {
    const apiKey = getProviderApiKey("google");
    if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return { option: selected, model: aiSdkGoogle(selected.id) };
    }
    const client = createGoogleGenerativeAI({ apiKey });
    return { option: selected, model: client(selected.id) };
  }

  return { option: selected, model: aiSdkAnthropic(selected.id) };
};

export const resolveAgentKitModel = (
  preferredModelId?: string,
  options?: { temperature?: number; maxTokens?: number },
) => {
  const preferred = getModelOption(preferredModelId);
  const preferredKey = getProviderApiKey(preferred.provider);

  const selected = preferredKey
    ? preferred
    : AI_MODELS.find((m) => Boolean(getProviderApiKey(m.provider))) ??
      preferred;

  const temperature = options?.temperature ?? 0.3;
  const maxTokens = options?.maxTokens ?? 8192;

  if (selected.provider === "google") {
    return {
      option: selected,
      model: agentKitGemini({
        model: selected.id,
        apiKey: getProviderApiKey("google"),
        defaultParameters: {
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        },
      }),
    };
  }

  return {
    option: selected,
    model: agentKitAnthropic({
      model: selected.id,
      apiKey: getProviderApiKey("anthropic"),
      defaultParameters: {
        temperature,
        max_tokens: maxTokens,
      },
    }),
  };
};

export const getInternalConvexKey = (): string | undefined => {
  return (
    process.env.SOLAR_BEAR_INTERNAL_KEY ??
    process.env.POLARIS_CONVEX_INTERNAL_KEY
  );
};

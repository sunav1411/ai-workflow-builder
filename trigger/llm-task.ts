import { GoogleGenerativeAI, type Part } from "@google/generative-ai";
import { task } from "@trigger.dev/sdk/v3";

import type { WorkflowMediaInput } from "../src/lib/workflow-api-types";
import { mediaInputToInlineData } from "./_shared";

export type LlmTaskPayload = {
  systemPrompt?: string;
  userMessage: string;
  images?: WorkflowMediaInput[];
};

export const llmTask = task({
  id: "llm-task",
  run: async (payload: LlmTaskPayload) => {
    const apiKey =
      process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "Missing required environment variable: GOOGLE_AI_API_KEY or GEMINI_API_KEY"
      );
    }

    const client = new GoogleGenerativeAI(apiKey);
    const model = client.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction: payload.systemPrompt || undefined,
    });

    const parts: Part[] = [{ text: payload.userMessage }];

    for (const image of payload.images ?? []) {
      parts.push({
        inlineData: await mediaInputToInlineData(image),
      });
    }

    const response = await model.generateContent(parts);

    return {
      output: response.response.text(),
    };
  },
});

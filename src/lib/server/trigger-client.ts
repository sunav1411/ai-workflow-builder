import { configure } from "@trigger.dev/sdk/v3";

let configured = false;

export function configureTriggerClient() {
  if (configured) {
    return;
  }

  const accessToken = process.env.TRIGGER_SECRET_KEY;
  if (!accessToken) {
    throw new Error("Missing TRIGGER_SECRET_KEY.");
  }

  configure({
    accessToken,
    baseURL: process.env.TRIGGER_API_URL || "https://api.trigger.dev",
  });

  configured = true;
}

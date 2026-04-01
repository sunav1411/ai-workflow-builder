import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { getRequestUserId } from "@/lib/server/request-auth";

const getRequiredEnv = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name];
    if (value) {
      return value;
    }
  }

  throw new Error(`Missing required environment variable. Tried: ${names.join(", ")}`);
};

function utcDateString(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/-/g, "/")
    .replace("T", " ")
    .replace(/\.\d+Z$/, "+00:00");
}

export const runtime = "nodejs";

export async function POST() {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const expires = utcDateString(Date.now() + 60 * 60 * 1000);
    const authKey = getRequiredEnv("TRANSLOADIT_KEY", "TRANSLOADIT_AUTH_KEY");
    const authSecret = getRequiredEnv(
      "TRANSLOADIT_SECRET",
      "TRANSLOADIT_AUTH_SECRET"
    );
    const templateId = getRequiredEnv(
      "TRANSLOADIT_TEMPLATE_ID",
      "NEXT_PUBLIC_TRANSLOADIT_TEMPLATE_ID"
    );

    const params = JSON.stringify({
      auth: { key: authKey, expires },
      template_id: templateId,
    });

    const signature = `sha384:${crypto
      .createHmac("sha384", authSecret)
      .update(Buffer.from(params, "utf-8"))
      .digest("hex")}`;

    return NextResponse.json({ params, signature });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to create Transloadit upload params.",
      },
      { status: 500 }
    );
  }
}

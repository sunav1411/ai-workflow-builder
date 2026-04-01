import { NextResponse } from "next/server";

import { getRequestUserId } from "@/lib/server/request-auth";
import { loadLatestWorkflowForUser } from "@/lib/server/workflow-persistence";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workflow = await loadLatestWorkflowForUser(userId);

    return NextResponse.json({ workflow });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load workflow.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

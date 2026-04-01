import { NextResponse } from "next/server";

import type { WorkflowSaveRequest } from "@/lib/workflow-api-types";
import { workflowSaveRequestSchema } from "@/lib/workflow-api-types";
import { getRequestUserId } from "@/lib/server/request-auth";
import { saveWorkflowForUser } from "@/lib/server/workflow-persistence";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const payload = workflowSaveRequestSchema.parse(body) as WorkflowSaveRequest;
    const workflow = await saveWorkflowForUser(userId, payload);

    return NextResponse.json({
      saved: Boolean(workflow),
      workflow,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to save workflow.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

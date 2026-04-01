import { NextResponse } from "next/server";

import type { WorkflowPersistRunRequest } from "@/lib/workflow-api-types";
import { workflowPersistRunRequestSchema } from "@/lib/workflow-api-types";
import { getRequestUserId } from "@/lib/server/request-auth";
import {
  createWorkflowRunForUser,
  listWorkflowRunsForUser,
} from "@/lib/server/workflow-persistence";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const runs = await listWorkflowRunsForUser(userId);

    return NextResponse.json({ runs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load workflow runs.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const payload = workflowPersistRunRequestSchema.parse(
      body
    ) as WorkflowPersistRunRequest;
    const run = await createWorkflowRunForUser(
      userId,
      payload.workflowId,
      payload.output
    );

    return NextResponse.json({ run });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to persist workflow run.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

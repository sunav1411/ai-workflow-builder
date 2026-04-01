import { runs } from "@trigger.dev/sdk/v3";
import { NextResponse } from "next/server";

import type { WorkflowStatusResponse } from "@/lib/workflow-api-types";
import { getRequestUserId } from "@/lib/server/request-auth";
import { configureTriggerClient } from "@/lib/server/trigger-client";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ runId: string }> }
) {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    configureTriggerClient();

    const { runId } = await context.params;
    const run = await runs.retrieve(runId);
    const ownerUserId =
      typeof run.metadata?.ownerUserId === "string"
        ? run.metadata.ownerUserId
        : undefined;

    if (ownerUserId && ownerUserId !== userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const response: WorkflowStatusResponse = {
      runId: run.id,
      status: run.status,
      isCompleted: run.isCompleted,
      isSuccess: run.isSuccess,
      isFailed: run.isFailed,
      progress: run.metadata?.workflow,
      output: run.output,
      error: run.error?.message,
    };

    return NextResponse.json(response);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to fetch workflow status.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

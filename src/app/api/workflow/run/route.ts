import { tasks } from "@trigger.dev/sdk/v3";
import { NextResponse } from "next/server";

import type { WorkflowRunRequest } from "@/lib/workflow-api-types";
import { workflowRunRequestSchema } from "@/lib/workflow-api-types";
import { getRequestUserId } from "@/lib/server/request-auth";
import { configureTriggerClient } from "@/lib/server/trigger-client";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const userId = await getRequestUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    configureTriggerClient();

    const body = await request.json();
    const payload = workflowRunRequestSchema.parse(body) as WorkflowRunRequest;
    const workflowMetadata = JSON.parse(
      JSON.stringify({
        workflowName: payload.workflowName,
        scope: payload.scope,
        nodeIds:
          payload.scope === "full"
            ? payload.nodes.map((node) => node.id)
            : payload.nodeIds ?? [],
        nodes: payload.nodes,
        runNodes: [],
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );

    const handle = await tasks.trigger("workflow-run-task", payload, {
      tags: ["workflow-run", `scope:${payload.scope}`, `user:${userId}`],
      metadata: {
        ownerUserId: userId,
        workflow: workflowMetadata,
      },
    });

    return NextResponse.json({
      runId: handle.id,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to start workflow run.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

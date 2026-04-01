import { Prisma } from "@prisma/client";

import type {
  WorkflowLoadResponse,
  WorkflowRunTaskOutput,
  WorkflowSaveRequest,
  WorkflowSnapshot,
} from "@/lib/workflow-api-types";
import type {
  RunScope,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRunNodeRecord,
  WorkflowRunRecord,
} from "@/lib/workflow-types";
import { getPrismaClient } from "@/lib/server/prisma";

const toJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const fromJson = <T>(value: unknown) => JSON.parse(JSON.stringify(value)) as T;

const toStoredScope = (scope: RunScope) =>
  scope === "selected" ? "partial" : scope;

const fromStoredScope = (scope: string): RunScope =>
  scope === "partial" ? "selected" : (scope as RunScope);

const getNodeTitle = (nodes: WorkflowNode[], nodeId: string) =>
  nodes.find((node) => node.id === nodeId)?.data.title ?? nodeId;

const mapNodeRun = (
  nodeRun: {
    nodeId: string;
    nodeType: string;
    status: string;
    inputs: unknown;
    outputs: unknown;
    duration: number;
    error: string | null;
  },
  workflowNodes: WorkflowNode[]
) => ({
  nodeId: nodeRun.nodeId,
  nodeTitle: getNodeTitle(workflowNodes, nodeRun.nodeId),
  kind: nodeRun.nodeType as WorkflowRunNodeRecord["kind"],
  status: nodeRun.status as WorkflowRunNodeRecord["status"],
  durationMs: nodeRun.duration,
  inputs: fromJson<string[]>(nodeRun.inputs),
  outputs: fromJson<string[]>(nodeRun.outputs),
  error: nodeRun.error ?? undefined,
});

const mapWorkflowRun = (run: {
  id: string;
  scope: string;
  status: string;
  duration: number;
  createdAt: Date;
  workflow: {
    nodes: unknown;
  };
  nodeRuns: Array<{
    nodeId: string;
    nodeType: string;
    status: string;
    inputs: unknown;
    outputs: unknown;
    duration: number;
    error: string | null;
  }>;
}): WorkflowRunRecord => ({
  id: run.id,
  createdAt: run.createdAt.toISOString(),
  status: run.status as WorkflowRunRecord["status"],
  durationMs: run.duration,
  scope: fromStoredScope(run.scope),
  nodeIds: run.nodeRuns.map((nodeRun) => nodeRun.nodeId),
  nodes: run.nodeRuns.map((nodeRun) =>
    mapNodeRun(nodeRun, fromJson<WorkflowNode[]>(run.workflow.nodes))
  ),
});

const mapWorkflow = (workflow: {
  id: string;
  name: string;
  nodes: unknown;
  edges: unknown;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowSnapshot => ({
  id: workflow.id,
  workflowName: workflow.name,
  nodes: fromJson<WorkflowNode[]>(workflow.nodes),
  edges: fromJson<WorkflowEdge[]>(workflow.edges),
  createdAt: workflow.createdAt.toISOString(),
  updatedAt: workflow.updatedAt.toISOString(),
});

async function resolveWorkflowForUser(
  userId: string,
  workflowId?: string
) {
  const prisma = getPrismaClient();
  if (!prisma) {
    return null;
  }

  if (workflowId) {
    const exact = await prisma.workflow.findFirst({
      where: {
        id: workflowId,
        userId,
      },
    });

    if (exact) {
      return exact;
    }
  }

  return prisma.workflow.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });
}

export async function saveWorkflowForUser(
  userId: string,
  payload: WorkflowSaveRequest
): Promise<WorkflowSnapshot | null> {
  const prisma = getPrismaClient();
  if (!prisma) {
    return null;
  }

  const existing = await resolveWorkflowForUser(userId, payload.workflowId);
  const data = {
    userId,
    name: payload.workflowName || "Untitled workflow",
    nodes: toJson(payload.nodes),
    edges: toJson(payload.edges),
  };

  const workflow = existing
    ? await prisma.workflow.update({
        where: { id: existing.id },
        data,
      })
    : await prisma.workflow.create({
        data,
      });

  return mapWorkflow(workflow);
}

export async function loadLatestWorkflowForUser(
  userId: string
): Promise<WorkflowLoadResponse["workflow"]> {
  const prisma = getPrismaClient();
  if (!prisma) {
    return null;
  }

  const workflow = await prisma.workflow.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });

  return workflow ? mapWorkflow(workflow) : null;
}

export async function listWorkflowRunsForUser(userId: string) {
  const prisma = getPrismaClient();
  if (!prisma) {
    return [] as WorkflowRunRecord[];
  }

  const runs = await prisma.workflowRun.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      workflow: true,
      nodeRuns: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return runs.map(mapWorkflowRun);
}

export async function createWorkflowRunForUser(
  userId: string,
  workflowId: string | undefined,
  output: WorkflowRunTaskOutput
) {
  const prisma = getPrismaClient();
  if (!prisma) {
    return output.historyEntry;
  }

  const workflow =
    (await saveWorkflowForUser(userId, {
      workflowId,
      workflowName: output.workflowName,
      nodes: output.graph.nodes,
      edges: output.graph.edges,
    })) ??
    (await loadLatestWorkflowForUser(userId));

  if (!workflow) {
    return output.historyEntry;
  }

  const createdRun = await prisma.workflowRun.create({
    data: {
      workflowId: workflow.id,
      userId,
      scope: toStoredScope(output.historyEntry.scope),
      status: output.historyEntry.status,
      duration: output.historyEntry.durationMs,
      nodeRuns: {
        create: output.historyEntry.nodes.map((node) => ({
          nodeId: node.nodeId,
          nodeType: node.kind,
          status: node.status,
          inputs: toJson(node.inputs),
          outputs: toJson(node.outputs),
          duration: node.durationMs,
          error: node.error,
        })),
      },
    },
    include: {
      workflow: true,
      nodeRuns: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return mapWorkflowRun(createdRun);
}

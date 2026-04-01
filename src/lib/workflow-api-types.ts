import { z } from "zod";

import type {
  ExecutionValue,
  RunScope,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRunNodeRecord,
  WorkflowRunRecord,
} from "@/lib/workflow-types";

export type WorkflowRunRequest = {
  workflowName: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  scope: RunScope;
  nodeIds?: string[];
};

export type WorkflowMediaInput = {
  url?: string;
  base64?: string;
  mimeType?: string;
  label?: string;
};

export type WorkflowRunProgress = {
  workflowName: string;
  scope: RunScope;
  nodeIds: string[];
  nodes: WorkflowNode[];
  runNodes: WorkflowRunNodeRecord[];
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
};

export type WorkflowRunTaskOutput = {
  workflowName: string;
  graph: {
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
  };
  historyEntry: WorkflowRunRecord;
  nodes: WorkflowNode[];
};

export type WorkflowStatusResponse = {
  runId: string;
  status: string;
  isCompleted: boolean;
  isSuccess: boolean;
  isFailed: boolean;
  progress?: WorkflowRunProgress;
  output?: WorkflowRunTaskOutput;
  error?: string;
};

export type WorkflowSnapshot = {
  id: string;
  workflowName: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
};

export type WorkflowLoadResponse = {
  workflow: WorkflowSnapshot | null;
};

export type WorkflowSaveRequest = {
  workflowId?: string;
  workflowName: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type WorkflowSaveResponse = {
  saved: boolean;
  workflow: WorkflowSnapshot | null;
};

export type WorkflowRunsResponse = {
  runs: WorkflowRunRecord[];
};

export type WorkflowPersistRunRequest = {
  workflowId?: string;
  output: WorkflowRunTaskOutput;
};

export type WorkflowOutputsByNode = Map<string, Map<string, ExecutionValue>>;

const positionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

const nodeSchema = z.object({
  id: z.string(),
  type: z.string().optional(),
  position: positionSchema,
  data: z.record(z.string(), z.any()),
});

const edgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string().optional().nullable(),
  targetHandle: z.string().optional().nullable(),
});

const workflowRunNodeRecordSchema = z.object({
  nodeId: z.string(),
  nodeTitle: z.string(),
  kind: z.string(),
  status: z.enum(["idle", "running", "success", "failed"]),
  durationMs: z.number().int().nonnegative(),
  inputs: z.array(z.string()),
  outputs: z.array(z.string()),
  error: z.string().optional(),
});

const workflowRunRecordSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  status: z.enum(["success", "failed", "partial"]),
  durationMs: z.number().int().nonnegative(),
  scope: z.enum(["full", "selected", "single"]),
  nodeIds: z.array(z.string()),
  nodes: z.array(workflowRunNodeRecordSchema),
});

export const workflowRunRequestSchema = z.object({
  workflowName: z.string().min(1),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
  scope: z.enum(["full", "selected", "single"]),
  nodeIds: z.array(z.string()).optional(),
});

export const workflowSaveRequestSchema = z.object({
  workflowId: z.string().optional(),
  workflowName: z.string().min(1),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
});

export const workflowPersistRunRequestSchema = z.object({
  workflowId: z.string().optional(),
  output: z.object({
    workflowName: z.string().min(1),
    graph: z.object({
      nodes: z.array(nodeSchema),
      edges: z.array(edgeSchema),
    }),
    historyEntry: workflowRunRecordSchema,
    nodes: z.array(nodeSchema),
  }),
});

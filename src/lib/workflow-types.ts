import type { Connection, Edge, Node } from "@xyflow/react";

export type NodeKind = "text" | "image" | "video" | "llm" | "crop" | "frame";

export type HandleValueType = "text" | "image" | "video";

export type NodeStatus = "idle" | "running" | "success" | "failed";

export type RunStatus = "success" | "failed" | "partial";

export type RunScope = "full" | "selected" | "single";

export type ExecutionTextValue = {
  type: "text";
  value: string;
};

export type ExecutionImageValue = {
  type: "image";
  url: string;
  label: string;
};

export type ExecutionVideoValue = {
  type: "video";
  url: string;
  label: string;
};

export type ExecutionValue =
  | ExecutionTextValue
  | ExecutionImageValue
  | ExecutionVideoValue;

export type HandleDefinition = {
  id: string;
  label: string;
  accepts?: HandleValueType[];
  type?: HandleValueType;
  required?: boolean;
  multiple?: boolean;
  placeholder?: string;
};

export type BaseNodeData = {
  kind: NodeKind;
  title: string;
  subtitle: string;
  accent: string;
  icon: string;
  status: NodeStatus;
  lastRunMs?: number;
  error?: string;
  outputSummary?: string;
};

export type TextNodeData = BaseNodeData & {
  kind: "text";
  text: string;
  placeholder: string;
};

export type ImageNodeData = BaseNodeData & {
  kind: "image";
  assetUrl: string;
  fileName: string;
};

export type VideoNodeData = BaseNodeData & {
  kind: "video";
  assetUrl: string;
  fileName: string;
};

export type LlmNodeData = BaseNodeData & {
  kind: "llm";
  model: string;
  systemPrompt: string;
  userMessage: string;
  result: string;
};

export type CropNodeData = BaseNodeData & {
  kind: "crop";
  imageUrl: string;
  xPercent: string;
  yPercent: string;
  widthPercent: string;
  heightPercent: string;
  outputUrl: string;
};

export type FrameNodeData = BaseNodeData & {
  kind: "frame";
  videoUrl: string;
  timestamp: string;
  outputUrl: string;
};

export type WorkflowNodeData =
  | TextNodeData
  | ImageNodeData
  | VideoNodeData
  | LlmNodeData
  | CropNodeData
  | FrameNodeData;

export type WorkflowNode = Node<WorkflowNodeData>;
export type WorkflowEdge = Edge;

export type WorkflowRunNodeRecord = {
  nodeId: string;
  nodeTitle: string;
  kind: NodeKind;
  status: NodeStatus;
  durationMs: number;
  inputs: string[];
  outputs: string[];
  error?: string;
};

export type WorkflowRunRecord = {
  id: string;
  createdAt: string;
  status: RunStatus;
  durationMs: number;
  scope: RunScope;
  nodeIds: string[];
  nodes: WorkflowRunNodeRecord[];
};

export type GraphSnapshot = {
  workflowName: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type WorkflowExport = {
  name: string;
  exportedAt: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type WorkflowDefinition = {
  kind: NodeKind;
  label: string;
  subtitle: string;
  icon: string;
  accent: string;
  inputs: HandleDefinition[];
  outputs: HandleDefinition[];
};

export type ConnectionFeedback =
  | { ok: true }
  | { ok: false; reason: string };

export type ExecutionContext = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  scopeNodeIds: Set<string>;
  outputsByHandle: Map<string, Map<string, ExecutionValue>>;
};

export type EdgeDraft = Connection & {
  source: string;
  target: string;
};

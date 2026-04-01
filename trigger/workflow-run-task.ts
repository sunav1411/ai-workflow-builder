import type { DeserializedJson } from "@trigger.dev/core";
import { metadata, task, tasks } from "@trigger.dev/sdk/v3";

import type {
  WorkflowMediaInput,
  WorkflowOutputsByNode,
  WorkflowRunProgress,
  WorkflowRunRequest,
  WorkflowRunTaskOutput,
} from "../src/lib/workflow-api-types";
import { createRunRecord, getTopologicalBatches } from "../src/lib/workflow-execution";
import type {
  ExecutionValue,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRunNodeRecord,
} from "../src/lib/workflow-types";

const getScopedNodeIds = (payload: WorkflowRunRequest) => {
  if (payload.scope === "full") {
    return payload.nodes.map((node) => node.id);
  }

  return payload.nodeIds?.length ? payload.nodeIds : payload.nodes.map((node) => node.id);
};

const getIncomingValues = (
  nodeId: string,
  handleId: string,
  edges: WorkflowEdge[],
  scopeNodeIds: Set<string>,
  outputsByHandle: WorkflowOutputsByNode
) =>
  edges
    .filter(
      (edge) =>
        edge.target === nodeId &&
        edge.targetHandle === handleId &&
        scopeNodeIds.has(edge.source)
    )
    .map((edge) => outputsByHandle.get(edge.source)?.get(edge.sourceHandle ?? ""))
    .filter(Boolean) as ExecutionValue[];

const getIncomingText = (
  nodeId: string,
  handleId: string,
  fallback: string,
  edges: WorkflowEdge[],
  scopeNodeIds: Set<string>,
  outputsByHandle: WorkflowOutputsByNode
) => {
  const [value] = getIncomingValues(
    nodeId,
    handleId,
    edges,
    scopeNodeIds,
    outputsByHandle
  );

  return value?.type === "text" ? value.value : fallback;
};

const getIncomingImages = (
  nodeId: string,
  handleId: string,
  edges: WorkflowEdge[],
  scopeNodeIds: Set<string>,
  outputsByHandle: WorkflowOutputsByNode
) =>
  getIncomingValues(nodeId, handleId, edges, scopeNodeIds, outputsByHandle).filter(
    (value): value is Extract<ExecutionValue, { type: "image" }> => value.type === "image"
  );

const getIncomingVideo = (
  nodeId: string,
  handleId: string,
  edges: WorkflowEdge[],
  scopeNodeIds: Set<string>,
  outputsByHandle: WorkflowOutputsByNode
) =>
  getIncomingValues(nodeId, handleId, edges, scopeNodeIds, outputsByHandle).find(
    (value): value is Extract<ExecutionValue, { type: "video" }> => value.type === "video"
  );

const parsePercentValue = (value: string, fallback: number) => {
  if (!value.trim()) {
    return fallback;
  }

  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) {
    throw new Error("Numeric node inputs must be valid numbers.");
  }

  return parsed;
};

const summarizeValue = (value: ExecutionValue) => {
  if (value.type === "text") {
    return value.value;
  }

  return value.label;
};

const getTaskErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Trigger task failed.";
};

const updateProgressMetadata = async (progress: WorkflowRunProgress) => {
  metadata.replace({
    workflow: JSON.parse(JSON.stringify(progress)) as DeserializedJson,
  });
  await metadata.flush();
};

const buildImageInputs = (
  values: Extract<ExecutionValue, { type: "image" }>[]
): WorkflowMediaInput[] =>
  values.map((value) => ({
    url: value.url,
    label: value.label,
  }));

const createRunNodeRecord = (
  node: WorkflowNode,
  status: "success" | "failed",
  durationMs: number,
  inputs: string[],
  outputs: string[],
  error?: string
): WorkflowRunNodeRecord => ({
  nodeId: node.id,
  nodeTitle: node.data.title,
  kind: node.data.kind,
  status,
  durationMs,
  inputs,
  outputs,
  error,
});

const resolveDirectNode = (
  node: WorkflowNode
): { outputs: Map<string, ExecutionValue> } => {
  switch (node.data.kind) {
    case "text":
      return {
        outputs: new Map<string, ExecutionValue>([
          [
            "output",
            {
              type: "text",
              value: node.data.text,
            },
          ],
        ]),
      };
    case "image":
      if (!node.data.assetUrl) {
        throw new Error("Upload an image before running this node.");
      }

      return {
        outputs: new Map<string, ExecutionValue>([
          [
            "output",
            {
              type: "image",
              url: node.data.assetUrl,
              label: node.data.fileName || "Uploaded image",
            },
          ],
        ]),
      };
    case "video":
      if (!node.data.assetUrl) {
        throw new Error("Upload a video before running this node.");
      }

      return {
        outputs: new Map<string, ExecutionValue>([
          [
            "output",
            {
              type: "video",
              url: node.data.assetUrl,
              label: node.data.fileName || "Uploaded video",
            },
          ],
        ]),
      };
    default:
      throw new Error(`Unsupported direct node kind: ${node.data.kind}`);
  }
};

export const workflowRunTask = task({
  id: "workflow-run-task",
  run: async (payload: WorkflowRunRequest): Promise<WorkflowRunTaskOutput> => {
    const targetIds = getScopedNodeIds(payload);
    const scopeNodeIds = new Set(targetIds);
    const batches = getTopologicalBatches(payload.nodes, payload.edges, targetIds);
    const executionNodes = structuredClone(payload.nodes);
    const outputsByHandle: WorkflowOutputsByNode = new Map();
    const runNodes: WorkflowRunNodeRecord[] = [];
    const startedAt = new Date().toISOString();
    const runStart = Date.now();

    for (const node of executionNodes) {
      if (scopeNodeIds.has(node.id)) {
        node.data.status = "idle";
        node.data.error = undefined;
        node.data.lastRunMs = undefined;
      }
    }

    await updateProgressMetadata({
      workflowName: payload.workflowName,
      scope: payload.scope,
      nodeIds: targetIds,
      nodes: executionNodes,
      runNodes,
      startedAt,
      updatedAt: startedAt,
    });

    for (const batch of batches) {
      for (const nodeId of batch) {
        const node = executionNodes.find((entry) => entry.id === nodeId);
        if (node) {
          node.data.status = "running";
          node.data.error = undefined;
        }
      }

      await updateProgressMetadata({
        workflowName: payload.workflowName,
        scope: payload.scope,
        nodeIds: targetIds,
        nodes: executionNodes,
        runNodes,
        startedAt,
        updatedAt: new Date().toISOString(),
      });

      await Promise.all(
        batch.map(async (nodeId) => {
          const node = executionNodes.find((entry) => entry.id === nodeId);
          if (!node) {
            return;
          }

          const nodeStart = Date.now();

          try {
            if (node.data.kind === "text" || node.data.kind === "image" || node.data.kind === "video") {
              const direct = resolveDirectNode(node);

              outputsByHandle.set(node.id, direct.outputs);
              const durationMs = Date.now() - nodeStart;
              node.data.status = "success";
              node.data.lastRunMs = durationMs;
              node.data.outputSummary = summarizeValue(
                direct.outputs.get("output") as ExecutionValue
              );

              runNodes.push(
                createRunNodeRecord(
                  node,
                  "success",
                  durationMs,
                  [],
                  [node.data.outputSummary],
                )
              );

              return;
            }

            if (node.data.kind === "llm") {
              const systemPrompt = getIncomingText(
                node.id,
                "system_prompt",
                node.data.systemPrompt,
                payload.edges,
                scopeNodeIds,
                outputsByHandle
              );
              const userMessage = getIncomingText(
                node.id,
                "user_message",
                node.data.userMessage,
                payload.edges,
                scopeNodeIds,
                outputsByHandle
              );
              const images = buildImageInputs(
                getIncomingImages(
                  node.id,
                  "images",
                  payload.edges,
                  scopeNodeIds,
                  outputsByHandle
                )
              );

              const result = await tasks.triggerAndWait("llm-task", {
                systemPrompt,
                userMessage,
                images,
              });

              if (!result.ok) {
                throw new Error(getTaskErrorMessage(result.error));
              }

              const output: ExecutionValue = {
                type: "text",
                value: result.output.output,
              };

              outputsByHandle.set(node.id, new Map([["output", output]]));
              const durationMs = Date.now() - nodeStart;
              node.data.status = "success";
              node.data.lastRunMs = durationMs;
              node.data.result = result.output.output;
              node.data.outputSummary = result.output.output;

              runNodes.push(
                createRunNodeRecord(
                  node,
                  "success",
                  durationMs,
                  [
                    `system_prompt: ${systemPrompt}`,
                    `user_message: ${userMessage}`,
                    ...images.map((image, index) => `images[${index}]: ${image.label ?? image.url ?? "image"}`),
                  ],
                  [result.output.output]
                )
              );

              return;
            }

            if (node.data.kind === "crop") {
              const incomingImage = getIncomingValues(
                node.id,
                "image_url",
                payload.edges,
                scopeNodeIds,
                outputsByHandle
              ).find((value) => value.type === "image");

              const imageUrl =
                incomingImage?.type === "image"
                  ? incomingImage.url
                  : node.data.imageUrl;

              if (!imageUrl) {
                throw new Error("Crop node requires an image input.");
              }

              const x_percent = parsePercentValue(
                getIncomingText(
                  node.id,
                  "x_percent",
                  node.data.xPercent,
                  payload.edges,
                  scopeNodeIds,
                  outputsByHandle
                ),
                0
              );
              const y_percent = parsePercentValue(
                getIncomingText(
                  node.id,
                  "y_percent",
                  node.data.yPercent,
                  payload.edges,
                  scopeNodeIds,
                  outputsByHandle
                ),
                0
              );
              const width_percent = parsePercentValue(
                getIncomingText(
                  node.id,
                  "width_percent",
                  node.data.widthPercent,
                  payload.edges,
                  scopeNodeIds,
                  outputsByHandle
                ),
                100
              );
              const height_percent = parsePercentValue(
                getIncomingText(
                  node.id,
                  "height_percent",
                  node.data.heightPercent,
                  payload.edges,
                  scopeNodeIds,
                  outputsByHandle
                ),
                100
              );

              const result = await tasks.triggerAndWait("crop-image-task", {
                imageUrl,
                x_percent,
                y_percent,
                width_percent,
                height_percent,
              });

              if (!result.ok) {
                throw new Error(getTaskErrorMessage(result.error));
              }

              const output: ExecutionValue = {
                type: "image",
                url: result.output.outputUrl,
                label: "Cropped image",
              };

              outputsByHandle.set(node.id, new Map([["output", output]]));
              const durationMs = Date.now() - nodeStart;
              node.data.status = "success";
              node.data.lastRunMs = durationMs;
              node.data.outputUrl = result.output.outputUrl;
              node.data.outputSummary = result.output.outputUrl;

              runNodes.push(
                createRunNodeRecord(
                  node,
                  "success",
                  durationMs,
                  [
                    `image_url: ${incomingImage?.label ?? imageUrl}`,
                    `x_percent: ${x_percent}`,
                    `y_percent: ${y_percent}`,
                    `width_percent: ${width_percent}`,
                    `height_percent: ${height_percent}`,
                  ],
                  [result.output.outputUrl]
                )
              );

              return;
            }

            if (node.data.kind === "frame") {
              const incomingVideo = getIncomingVideo(
                node.id,
                "video_url",
                payload.edges,
                scopeNodeIds,
                outputsByHandle
              );
              const videoUrl = incomingVideo?.url || node.data.videoUrl;
              const timestamp = getIncomingText(
                node.id,
                "timestamp",
                node.data.timestamp,
                payload.edges,
                scopeNodeIds,
                outputsByHandle
              );

              if (!videoUrl) {
                throw new Error("Extract Frame node requires a video input.");
              }

              const result = await tasks.triggerAndWait("extract-frame-task", {
                videoUrl,
                timestamp,
              });

              if (!result.ok) {
                throw new Error(getTaskErrorMessage(result.error));
              }

              const output: ExecutionValue = {
                type: "image",
                url: result.output.outputUrl,
                label: `Frame @ ${timestamp}`,
              };

              outputsByHandle.set(node.id, new Map([["output", output]]));
              const durationMs = Date.now() - nodeStart;
              node.data.status = "success";
              node.data.lastRunMs = durationMs;
              node.data.outputUrl = result.output.outputUrl;
              node.data.outputSummary = result.output.outputUrl;

              runNodes.push(
                createRunNodeRecord(
                  node,
                  "success",
                  durationMs,
                  [
                    `video_url: ${incomingVideo?.label ?? videoUrl}`,
                    `timestamp: ${timestamp}`,
                  ],
                  [result.output.outputUrl]
                )
              );
              return;
            }
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "Node execution failed.";
            const durationMs = Date.now() - nodeStart;
            node.data.status = "failed";
            node.data.error = message;
            node.data.lastRunMs = durationMs;

            runNodes.push(
              createRunNodeRecord(node, "failed", durationMs, [], [], message)
            );
          }
        })
      );

      await updateProgressMetadata({
        workflowName: payload.workflowName,
        scope: payload.scope,
        nodeIds: targetIds,
        nodes: executionNodes,
        runNodes,
        startedAt,
        updatedAt: new Date().toISOString(),
      });
    }

    const durationMs = Date.now() - runStart;
    const historyEntry = createRunRecord(
      payload.scope,
      targetIds,
      runNodes,
      durationMs
    );

    const finishedAt = new Date().toISOString();
    await updateProgressMetadata({
      workflowName: payload.workflowName,
      scope: payload.scope,
      nodeIds: targetIds,
      nodes: executionNodes,
      runNodes,
      startedAt,
      updatedAt: finishedAt,
      finishedAt,
    });

    return {
      workflowName: payload.workflowName,
      graph: {
        nodes: payload.nodes,
        edges: payload.edges,
      },
      historyEntry,
      nodes: executionNodes,
    };
  },
});

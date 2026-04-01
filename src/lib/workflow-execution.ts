import type {
  ExecutionContext,
  ExecutionImageValue,
  ExecutionTextValue,
  ExecutionValue,
  FrameNodeData,
  HandleValueType,
  RunScope,
  RunStatus,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRunNodeRecord,
  WorkflowRunRecord,
} from "@/lib/workflow-types";
import { createFramePreviewUrl, getWorkflowDefinition } from "@/lib/workflow-data";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getOutputsForNode = (
  outputsByHandle: ExecutionContext["outputsByHandle"],
  nodeId: string
) => outputsByHandle.get(nodeId) ?? new Map<string, ExecutionValue>();

const getIncomingEdges = (
  nodeId: string,
  edges: WorkflowEdge[],
  scopeNodeIds: Set<string>
) =>
  edges.filter(
    (edge) => edge.target === nodeId && scopeNodeIds.has(edge.source)
  );

const getIncomingValues = (
  nodeId: string,
  handleId: string,
  context: ExecutionContext
) => {
  const incoming = getIncomingEdges(nodeId, context.edges, context.scopeNodeIds).filter(
    (edge) => edge.targetHandle === handleId
  );

  return incoming
    .map((edge) => getOutputsForNode(context.outputsByHandle, edge.source).get(edge.sourceHandle ?? ""))
    .filter(Boolean) as ExecutionValue[];
};

const getIncomingText = (
  nodeId: string,
  handleId: string,
  fallback: string,
  context: ExecutionContext
) => {
  const [first] = getIncomingValues(nodeId, handleId, context);
  return first?.type === "text" ? first.value : fallback;
};

const getIncomingImages = (
  nodeId: string,
  handleId: string,
  context: ExecutionContext
) =>
  getIncomingValues(nodeId, handleId, context).filter(
    (value): value is ExecutionImageValue => value.type === "image"
  );

const getIncomingVideo = (nodeId: string, handleId: string, context: ExecutionContext) => {
  const [first] = getIncomingValues(nodeId, handleId, context);
  return first?.type === "video" ? first : undefined;
};

const parsePercent = (value: string, fallback: number) => {
  if (!value.trim()) {
    return fallback;
  }

  const number = Number.parseFloat(value);
  if (Number.isNaN(number) || number < 0 || number > 100) {
    throw new Error("Percent inputs must be between 0 and 100.");
  }

  return number;
};

const parseTimestamp = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return "0s";
  }

  if (trimmed.endsWith("%")) {
    const number = Number.parseFloat(trimmed.slice(0, -1));
    if (Number.isNaN(number) || number < 0 || number > 100) {
      throw new Error("Invalid timestamp parameter.");
    }

    return `${number}%`;
  }

  const number = Number.parseFloat(trimmed);
  if (Number.isNaN(number) || number < 0) {
    throw new Error("Invalid timestamp parameter.");
  }

  return `${number}s`;
};

const buildPromptResponse = (
  systemPrompt: string,
  userMessage: string,
  images: ExecutionImageValue[]
) => {
  const systemTone = systemPrompt
    .split(".")
    .find(Boolean)
    ?.replace("You are", "")
    .trim();

  const conciseMessage = userMessage.replace(/\s+/g, " ").trim();
  const imageSummary =
    images.length === 0
      ? "No linked visuals."
      : images.length === 1
        ? `Visual context: ${images[0].label}.`
        : `Visual context: ${images.map((image) => image.label).join(", ")}.`;

  if (conciseMessage.toLowerCase().includes("tweet")) {
    return `Quiet the noise, keep the detail. Our foldable wireless headphones pair all-day battery life with premium comfort and visuals sharp enough for every scroll. ${imageSummary}`;
  }

  return `${systemTone ? `${systemTone}. ` : ""}${conciseMessage} ${imageSummary}`.trim();
};

type ExecutionResult = {
  outputs: Map<string, ExecutionValue>;
  summary: string;
};

export const executeNode = async (
  node: WorkflowNode,
  context: ExecutionContext
): Promise<ExecutionResult> => {
  await wait(350 + Math.round(Math.random() * 450));

  switch (node.data.kind) {
    case "text": {
      const output: ExecutionTextValue = {
        type: "text",
        value: node.data.text.trim(),
      };

      return {
        outputs: new Map([["output", output]]),
        summary: output.value || "Empty text output",
      };
    }
    case "image": {
      if (!node.data.assetUrl) {
        throw new Error("Upload an image to continue.");
      }

      return {
        outputs: new Map([
          [
            "output",
            {
              type: "image",
              url: node.data.assetUrl,
              label: node.data.fileName || "Uploaded image",
            },
          ],
        ]),
        summary: node.data.fileName || "Uploaded image",
      };
    }
    case "video": {
      if (!node.data.assetUrl) {
        throw new Error("Upload a video to continue.");
      }

      return {
        outputs: new Map([
          [
            "output",
            {
              type: "video",
              url: node.data.assetUrl,
              label: node.data.fileName || "Uploaded video",
            },
          ],
        ]),
        summary: node.data.fileName || "Uploaded video",
      };
    }
    case "crop": {
      const incomingImage = getIncomingValues(node.id, "image_url", context).find(
        (value) => value.type === "image"
      );
      const imageUrl =
        incomingImage?.type === "image" ? incomingImage.url : node.data.imageUrl;

      if (!imageUrl) {
        throw new Error("Crop Image requires an image input.");
      }

      const x = parsePercent(
        getIncomingText(node.id, "x_percent", node.data.xPercent, context),
        0
      );
      const y = parsePercent(
        getIncomingText(node.id, "y_percent", node.data.yPercent, context),
        0
      );
      const width = parsePercent(
        getIncomingText(node.id, "width_percent", node.data.widthPercent, context),
        100
      );
      const height = parsePercent(
        getIncomingText(
          node.id,
          "height_percent",
          node.data.heightPercent,
          context
        ),
        100
      );

      return {
        outputs: new Map([
          [
            "output",
            {
              type: "image",
              url: imageUrl,
              label: `Cropped image (${x}%, ${y}%, ${width}%, ${height}%)`,
            },
          ],
        ]),
        summary: `Crop ${x}/${y}/${width}/${height}`,
      };
    }
    case "frame": {
      const incomingVideo = getIncomingVideo(node.id, "video_url", context);
      const videoUrl = incomingVideo?.url || node.data.videoUrl;
      if (!videoUrl) {
        throw new Error("Extract Frame requires a video input.");
      }

      const timestamp = parseTimestamp(
        getIncomingText(node.id, "timestamp", node.data.timestamp, context)
      );
      const preview = createFramePreviewUrl(
        incomingVideo?.label || node.data.title,
        timestamp
      );

      return {
        outputs: new Map([
          [
            "output",
            {
              type: "image",
              url: preview,
              label: `Frame @ ${timestamp}`,
            },
          ],
        ]),
        summary: `Frame @ ${timestamp}`,
      };
    }
    case "llm": {
      const systemPrompt = getIncomingText(
        node.id,
        "system_prompt",
        node.data.systemPrompt,
        context
      );
      const userMessage = getIncomingText(
        node.id,
        "user_message",
        node.data.userMessage,
        context
      );
      const images = getIncomingImages(node.id, "images", context);

      if (!userMessage.trim()) {
        throw new Error("LLM node requires a user message.");
      }

      const response = buildPromptResponse(systemPrompt, userMessage, images);

      return {
        outputs: new Map([
          [
            "output",
            {
              type: "text",
              value: response,
            },
          ],
        ]),
        summary: response,
      };
    }
  }
};

export const getTopologicalBatches = (
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  nodeIds: string[]
) => {
  const scopedNodeIds = new Set(nodeIds);
  const indegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();

  for (const nodeId of nodeIds) {
    indegree.set(nodeId, 0);
    outgoing.set(nodeId, []);
  }

  for (const edge of edges) {
    if (!scopedNodeIds.has(edge.source) || !scopedNodeIds.has(edge.target)) {
      continue;
    }

    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  }

  const queue = [...nodeIds.filter((nodeId) => (indegree.get(nodeId) ?? 0) === 0)];
  const visited = new Set<string>();
  const batches: string[][] = [];

  while (queue.length) {
    const currentBatch = [...queue];
    queue.length = 0;
    batches.push(currentBatch);

    for (const nodeId of currentBatch) {
      visited.add(nodeId);
      for (const target of outgoing.get(nodeId) ?? []) {
        indegree.set(target, (indegree.get(target) ?? 0) - 1);
        if ((indegree.get(target) ?? 0) === 0) {
          queue.push(target);
        }
      }
    }
  }

  if (visited.size !== nodeIds.length) {
    throw new Error("Workflow validation failed: circular dependency detected.");
  }

  return batches;
};

const describeInputValue = (value: ExecutionValue) => {
  if (value.type === "text") {
    return value.value;
  }

  return value.label;
};

export const createRunRecord = (
  scope: RunScope,
  nodeIds: string[],
  nodes: WorkflowRunNodeRecord[],
  durationMs: number
): WorkflowRunRecord => {
  const successCount = nodes.filter((node) => node.status === "success").length;
  const failedCount = nodes.filter((node) => node.status === "failed").length;

  let status: RunStatus = "success";

  if (successCount === 0 && failedCount > 0) {
    status = "failed";
  } else if (failedCount > 0) {
    status = "partial";
  }

  return {
    id: `run-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    status,
    durationMs,
    scope,
    nodeIds,
    nodes,
  };
};

export const getConnectionValueTypes = (node: WorkflowNode, handleId: string) =>
  (
    getWorkflowDefinition(node.data.kind).outputs.find(
      (output) => output.id === handleId
    )?.type ?? "text"
  ) as HandleValueType;

export const buildInputDescriptions = (
  node: WorkflowNode,
  context: ExecutionContext
) =>
  getWorkflowDefinition(node.data.kind).inputs.flatMap((input) =>
    getIncomingValues(node.id, input.id, context).map(
      (value) => `${input.label}: ${describeInputValue(value)}`
    )
  );

export const hydrateFrameNode = (
  node: WorkflowNode,
  output: ExecutionValue
): WorkflowNode => {
  if (node.data.kind !== "frame" || output.type !== "image") {
    return node;
  }

  const nextData: FrameNodeData = {
    ...node.data,
    outputUrl: output.url,
  };

  return {
    ...node,
    data: nextData,
  };
};

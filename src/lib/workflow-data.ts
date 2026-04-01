import { MarkerType } from "@xyflow/react";

import type {
  ConnectionFeedback,
  EdgeDraft,
  ExecutionValue,
  GraphSnapshot,
  HandleDefinition,
  NodeKind,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeData,
} from "@/lib/workflow-types";

const createSvgDataUrl = (title: string, subtitle: string, accent: string) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
      <defs>
        <linearGradient id="bg" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="${accent}" />
        </linearGradient>
      </defs>
      <rect width="720" height="480" rx="48" fill="url(#bg)" />
      <circle cx="582" cy="116" r="92" fill="rgba(255,255,255,0.08)" />
      <circle cx="146" cy="356" r="120" fill="rgba(255,255,255,0.05)" />
      <text x="64" y="190" fill="white" font-size="58" font-family="Segoe UI, Arial, sans-serif" font-weight="700">${title}</text>
      <text x="64" y="252" fill="#dbeafe" font-size="28" font-family="Segoe UI, Arial, sans-serif">${subtitle}</text>
    </svg>
  `;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const createFramePreview = (label: string, timestamp: string) =>
  createSvgDataUrl("Frame Extract", `${label} • ${timestamp}`, "#8b5cf6");

export const getWorkflowDefinition = (kind: NodeKind): WorkflowDefinition => {
  const definitions: Record<NodeKind, WorkflowDefinition> = {
    text: {
      kind: "text",
      label: "Text Node",
      subtitle: "Simple prompt or structured copy input",
      icon: "T",
      accent: "#f59e0b",
      inputs: [],
      outputs: [{ id: "output", label: "output", type: "text" }],
    },
    image: {
      kind: "image",
      label: "Upload Image",
      subtitle: "Transloadit-ready media source",
      icon: "I",
      accent: "#0ea5e9",
      inputs: [],
      outputs: [{ id: "output", label: "output", type: "image" }],
    },
    video: {
      kind: "video",
      label: "Upload Video",
      subtitle: "Video source for frame extraction",
      icon: "V",
      accent: "#14b8a6",
      inputs: [],
      outputs: [{ id: "output", label: "output", type: "video" }],
    },
    llm: {
      kind: "llm",
      label: "Run Any LLM",
      subtitle: "Gemini via Trigger.dev task",
      icon: "AI",
      accent: "#8b5cf6",
      inputs: [
        {
          id: "system_prompt",
          label: "system_prompt",
          accepts: ["text"],
          placeholder: "Optional system prompt",
        },
        {
          id: "user_message",
          label: "user_message",
          accepts: ["text"],
          required: true,
          placeholder: "Required user message",
        },
        {
          id: "images",
          label: "images",
          accepts: ["image"],
          multiple: true,
          placeholder: "Connected image inputs",
        },
      ],
      outputs: [{ id: "output", label: "output", type: "text" }],
    },
    crop: {
      kind: "crop",
      label: "Crop Image",
      subtitle: "FFmpeg crop via Trigger.dev",
      icon: "C",
      accent: "#22c55e",
      inputs: [
        {
          id: "image_url",
          label: "image_url",
          accepts: ["image"],
          required: true,
          placeholder: "Image URL",
        },
        {
          id: "x_percent",
          label: "x_percent",
          accepts: ["text"],
          placeholder: "0",
        },
        {
          id: "y_percent",
          label: "y_percent",
          accepts: ["text"],
          placeholder: "0",
        },
        {
          id: "width_percent",
          label: "width_percent",
          accepts: ["text"],
          placeholder: "100",
        },
        {
          id: "height_percent",
          label: "height_percent",
          accepts: ["text"],
          placeholder: "100",
        },
      ],
      outputs: [{ id: "output", label: "output", type: "image" }],
    },
    frame: {
      kind: "frame",
      label: "Extract Frame",
      subtitle: "FFmpeg frame extraction",
      icon: "F",
      accent: "#ef4444",
      inputs: [
        {
          id: "video_url",
          label: "video_url",
          accepts: ["video"],
          required: true,
          placeholder: "Video URL",
        },
        {
          id: "timestamp",
          label: "timestamp",
          accepts: ["text"],
          placeholder: "0 or 50%",
        },
      ],
      outputs: [{ id: "output", label: "output", type: "image" }],
    },
  };

  return definitions[kind];
};

export const workflowDefinitions = [
  getWorkflowDefinition("text"),
  getWorkflowDefinition("image"),
  getWorkflowDefinition("video"),
  getWorkflowDefinition("llm"),
  getWorkflowDefinition("crop"),
  getWorkflowDefinition("frame"),
];

export const createNodeData = (kind: NodeKind, index = 0): WorkflowNodeData => {
  const definition = getWorkflowDefinition(kind);

  const base = {
    kind,
    title:
      kind === "text"
        ? index === 0
          ? "System Prompt"
          : "Text Node"
        : definition.label,
    subtitle: definition.subtitle,
    accent: definition.accent,
    icon: definition.icon,
    status: "idle" as const,
    outputSummary: "",
  };

  switch (kind) {
    case "text":
      return {
        ...base,
        kind,
        text:
          index === 0
            ? "You are a professional marketing copywriter. Generate crisp, premium product messaging."
            : "",
        placeholder: "Write a prompt, note, or structured product detail.",
      };
    case "image":
      return {
        ...base,
        kind,
        title: "Upload Image",
        assetUrl: createSvgDataUrl(
          "Noise-Cancelling Headphones",
          "Wireless • 30-hour battery • Foldable",
          "#2563eb"
        ),
        fileName: "product-photo.png",
      };
    case "video":
      return {
        ...base,
        kind,
        title: "Upload Video",
        assetUrl: "mock://uploads/product-demo.mp4",
        fileName: "product-demo.mp4",
      };
    case "llm":
      return {
        ...base,
        kind,
        title: index === 0 ? "Product Description LLM" : "Campaign Summary LLM",
        model: "gemini-2.0-flash",
        systemPrompt:
          index === 0
            ? "You are a professional marketing copywriter. Generate compelling product descriptions."
            : "You are a social media manager. Create a tweet-length marketing post.",
        userMessage:
          index === 0
            ? "Product: Wireless Bluetooth Headphones. Features: active noise cancellation, 30-hour battery, foldable design."
            : "Create a tweet-length marketing post using the product description and visuals.",
        result: "",
      };
    case "crop":
      return {
        ...base,
        kind,
        title: "Crop Image",
        imageUrl: "",
        xPercent: "8",
        yPercent: "12",
        widthPercent: "84",
        heightPercent: "72",
        outputUrl: "",
      };
    case "frame":
      return {
        ...base,
        kind,
        title: "Extract Frame",
        videoUrl: "",
        timestamp: "50%",
        outputUrl: "",
      };
  }
};

export const createNode = (
  kind: NodeKind,
  position: { x: number; y: number },
  index = 0
): WorkflowNode => ({
  id: `${kind}-${crypto.randomUUID().slice(0, 8)}`,
  type: "workflow",
  position,
  data: createNodeData(kind, index),
});

export const createEdge = (draft: EdgeDraft): WorkflowEdge => ({
  id: `edge-${draft.source}-${draft.sourceHandle}-${draft.target}-${draft.targetHandle}`,
  source: draft.source,
  sourceHandle: draft.sourceHandle,
  target: draft.target,
  targetHandle: draft.targetHandle,
  type: "smoothstep",
  animated: true,
  markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
  style: { stroke: "#8b5cf6", strokeWidth: 2.25 },
});

const getHandleInput = (
  kind: NodeKind,
  handleId: string
): HandleDefinition | undefined =>
  getWorkflowDefinition(kind).inputs.find((input) => input.id === handleId);

const getHandleOutput = (
  kind: NodeKind,
  handleId: string
): HandleDefinition | undefined =>
  getWorkflowDefinition(kind).outputs.find((output) => output.id === handleId);

const wouldIntroduceCycle = (
  draft: EdgeDraft,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
) => {
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    adjacency.set(node.id, []);
  }

  for (const edge of [...edges, createEdge(draft)]) {
    const next = adjacency.get(edge.source);
    if (next) {
      next.push(edge.target);
    }
  }

  const visited = new Set<string>();
  const stack = [draft.target];

  while (stack.length) {
    const current = stack.pop();
    if (!current || visited.has(current)) {
      continue;
    }

    if (current === draft.source) {
      return true;
    }

    visited.add(current);

    for (const target of adjacency.get(current) ?? []) {
      stack.push(target);
    }
  }

  return false;
};

export const validateConnection = (
  draft: EdgeDraft,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): ConnectionFeedback => {
  if (!draft.sourceHandle || !draft.targetHandle) {
    return { ok: false, reason: "Both source and target handles are required." };
  }

  if (draft.source === draft.target) {
    return { ok: false, reason: "A node cannot connect to itself." };
  }

  const sourceNode = nodes.find((node) => node.id === draft.source);
  const targetNode = nodes.find((node) => node.id === draft.target);

  if (!sourceNode || !targetNode) {
    return { ok: false, reason: "Missing source or target node." };
  }

  const sourceHandle = getHandleOutput(sourceNode.data.kind, draft.sourceHandle);
  const targetHandle = getHandleInput(targetNode.data.kind, draft.targetHandle);

  if (!sourceHandle || !targetHandle) {
    return { ok: false, reason: "Unsupported handle pairing." };
  }

  if (!targetHandle.accepts?.includes(sourceHandle.type ?? "text")) {
    return {
      ok: false,
      reason: `${sourceNode.data.title} cannot connect to ${targetHandle.label}.`,
    };
  }

  if (!targetHandle.multiple) {
    const existing = edges.find(
      (edge) =>
        edge.target === draft.target && edge.targetHandle === draft.targetHandle
    );

    if (existing) {
      return {
        ok: false,
        reason: `${targetHandle.label} already has a connection.`,
      };
    }
  }

  if (wouldIntroduceCycle(draft, nodes, edges)) {
    return { ok: false, reason: "Workflows must remain a DAG." };
  }

  return { ok: true };
};

export const sanitizeNodesForPersistence = (nodes: WorkflowNode[]) =>
  nodes.map((node) => {
    if (node.data.kind === "image" && node.data.assetUrl.startsWith("blob:")) {
      return {
        ...node,
        data: { ...node.data, assetUrl: "", fileName: "" },
      };
    }

    if (node.data.kind === "video" && node.data.assetUrl.startsWith("blob:")) {
      return {
        ...node,
        data: { ...node.data, assetUrl: "", fileName: "" },
      };
    }

    return node;
  });

export const getInitialSnapshot = (): GraphSnapshot => {
  const textSystem = createNode("text", { x: 50, y: 50 }, 0);
  if (textSystem.data.kind === "text") {
    textSystem.data.title = "System Prompt";
    textSystem.data.text =
      "You are a professional marketing copywriter. Generate a compelling one-paragraph product description.";
  }

  const textProduct = createNode("text", { x: 50, y: 200 }, 1);
  if (textProduct.data.kind === "text") {
    textProduct.data.title = "Product Details";
    textProduct.data.text =
      "Product: Wireless Bluetooth Headphones. Features: Noise cancellation, 30-hour battery, foldable design.";
  }

  const imageNode = createNode("image", { x: 300, y: 120 });
  if (imageNode.data.kind === "image") {
    imageNode.data.title = "Product Photo";
    imageNode.data.assetUrl = "";
    imageNode.data.fileName = "";
  }

  const cropNode = createNode("crop", { x: 550, y: 120 });
  if (cropNode.data.kind === "crop") {
    cropNode.data.title = "Crop Image";
    cropNode.data.xPercent = "10";
    cropNode.data.yPercent = "10";
    cropNode.data.widthPercent = "80";
    cropNode.data.heightPercent = "80";
  }

  const llmDescribe = createNode("llm", { x: 800, y: 120 }, 0);
  if (llmDescribe.data.kind === "llm") {
    llmDescribe.data.title = "LLM Node #1";
    llmDescribe.data.systemPrompt = "";
    llmDescribe.data.userMessage = "";
  }

  const videoNode = createNode("video", { x: 300, y: 420 });
  if (videoNode.data.kind === "video") {
    videoNode.data.title = "Product Demo Video";
    videoNode.data.assetUrl = "";
    videoNode.data.fileName = "";
  }

  const frameNode = createNode("frame", { x: 550, y: 420 });
  if (frameNode.data.kind === "frame") {
    frameNode.data.title = "Extract Frame";
    frameNode.data.timestamp = "50%";
  }

  const textMarketing = createNode("text", { x: 800, y: 350 }, 2);
  if (textMarketing.data.kind === "text") {
    textMarketing.data.title = "Marketing Prompt";
    textMarketing.data.text =
      "You are a social media manager. Create a tweet-length marketing post based on the product image and video frame.";
  }

  const llmSummary = createNode("llm", { x: 1100, y: 250 }, 1);
  if (llmSummary.data.kind === "llm") {
    llmSummary.data.title = "LLM Node #2";
    llmSummary.data.systemPrompt = "";
    llmSummary.data.userMessage = "";
  }

  const edges = [
    createEdge({
      source: textSystem.id,
      sourceHandle: "output",
      target: llmDescribe.id,
      targetHandle: "system_prompt",
    }),
    createEdge({
      source: textProduct.id,
      sourceHandle: "output",
      target: llmDescribe.id,
      targetHandle: "user_message",
    }),
    createEdge({
      source: imageNode.id,
      sourceHandle: "output",
      target: cropNode.id,
      targetHandle: "image_url",
    }),
    createEdge({
      source: cropNode.id,
      sourceHandle: "output",
      target: llmDescribe.id,
      targetHandle: "images",
    }),
    createEdge({
      source: videoNode.id,
      sourceHandle: "output",
      target: frameNode.id,
      targetHandle: "video_url",
    }),
    createEdge({
      source: textMarketing.id,
      sourceHandle: "output",
      target: llmSummary.id,
      targetHandle: "system_prompt",
    }),
    createEdge({
      source: llmDescribe.id,
      sourceHandle: "output",
      target: llmSummary.id,
      targetHandle: "user_message",
    }),
    createEdge({
      source: cropNode.id,
      sourceHandle: "output",
      target: llmSummary.id,
      targetHandle: "images",
    }),
    createEdge({
      source: frameNode.id,
      sourceHandle: "output",
      target: llmSummary.id,
      targetHandle: "images",
    }),
  ];

  return {
    workflowName: "Product Marketing Kit Generator",
    nodes: [
      textSystem,
      textProduct,
      imageNode,
      cropNode,
      llmDescribe,
      videoNode,
      frameNode,
      textMarketing,
      llmSummary,
    ],
    edges,
  };
};

export const summariseExecutionValue = (value: ExecutionValue) => {
  if (value.type === "text") {
    return value.value;
  }

  return value.label;
};

export const createFramePreviewUrl = createFramePreview;

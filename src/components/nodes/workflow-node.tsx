"use client";

import type Uppy from "@uppy/core";
import DashboardModal from "@uppy/react/dashboard-modal";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useEffect, useState } from "react";
import {
  Bot,
  CircleAlert,
  Clock3,
  Crop,
  FileImage,
  FileText,
  Film,
  Play,
  Trash2,
  Upload,
  Video,
} from "lucide-react";

import { getWorkflowDefinition } from "@/lib/workflow-data";
import { createUploader } from "@/lib/uploader";
import { useWorkflowStore } from "@/lib/workflow-store";
import type { WorkflowNode } from "@/lib/workflow-types";

const iconMap = {
  text: FileText,
  image: FileImage,
  video: Video,
  llm: Bot,
  crop: Crop,
  frame: Film,
};

const statusClassNames = {
  idle: "border-[#2A2A2A] bg-[#161616] text-[#8A8A8A]",
  running: "border-violet-500/30 bg-violet-500/12 text-violet-300",
  success: "border-emerald-500/30 bg-emerald-500/12 text-emerald-300",
  failed: "border-rose-500/30 bg-rose-500/12 text-rose-300",
};

const fieldClassName =
  "w-full rounded-xl border border-[#2A2A2A] bg-[#111111] px-3 py-2 text-sm text-[#E5E5E5] outline-none transition focus:border-[#4A4A4A]";

const mutedFieldClassName =
  "w-full rounded-xl border border-[#2A2A2A] bg-[#0E0E0E] px-3 py-2 text-sm text-[#666666] outline-none";

const handleClassName =
  "!h-3.5 !w-3.5 !border-2 !border-[#1C1C1C] !bg-violet-500 shadow-[0_0_0_4px_rgba(139,92,246,0.16)]";

const readPreviewLabel = (value?: string) =>
  value && value.length > 54 ? `${value.slice(0, 54)}...` : value || "Not connected";

const inputWrapperClassName =
  "relative rounded-2xl border border-[#2A2A2A] bg-[#181818] p-3";

const uploaderFileTypes = {
  image: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4", "video/webm", "video/quicktime", ".mov"],
} as const;

function AssetUploadField({
  kind,
  onComplete,
  onError,
}: {
  kind: "image" | "video";
  onComplete: (payload: { fileName: string; url: string }) => void;
  onError: (message: string) => void;
}) {
  const [uppy, setUppy] = useState<Uppy | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    return () => {
      uppy?.destroy();
    };
  }, [uppy]);

  const closeUploader = () => {
    if (uppy) {
      uppy.cancelAll();
      uppy.destroy();
      setUppy(null);
    }

    setIsOpen(false);
    setIsUploading(false);
  };

  const openUploader = () => {
    if (uppy) {
      uppy.destroy();
    }

    const nextUploader = createUploader({
      allowedFileTypes: [...uploaderFileTypes[kind]],
      note: kind === "image" ? "JPG, PNG, or WebP" : "MP4, MOV, or WebM",
      onComplete: (payload) => {
        onComplete(payload);
        setIsUploading(false);
        setIsOpen(false);
        nextUploader.destroy();
        setUppy((current) => (current === nextUploader ? null : current));
      },
      onError: (message) => {
        onError(message);
        setIsUploading(false);
      },
    });

    nextUploader.on("upload", () => {
      setIsUploading(true);
    });

    setUppy(nextUploader);
    setIsOpen(true);
    setIsUploading(false);
  };

  return (
    <>
      <div className={inputWrapperClassName}>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
          <Upload className="h-3.5 w-3.5" />
          Upload {kind}
        </div>
        <button
          type="button"
          onClick={openUploader}
          disabled={isUploading}
          className="w-full rounded-2xl border border-dashed border-[#3A3A3A] bg-[#111111] px-4 py-5 text-left text-sm text-[#8A8A8A] transition hover:border-violet-500/40 hover:text-[#D4D4D4] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isUploading
            ? `Uploading ${kind}...`
            : `Choose a ${kind} file and upload it to Transloadit.`}
        </button>
      </div>
      {uppy ? (
        <DashboardModal
          uppy={uppy}
          open={isOpen}
          onRequestClose={closeUploader}
          closeAfterFinish
          proudlyDisplayPoweredByUppy={false}
          hideProgressDetails={false}
          note={kind === "image" ? "Accepted: JPG, PNG, WebP" : "Accepted: MP4, MOV, WebM"}
        />
      ) : null}
    </>
  );
}

export function WorkflowNode({ id, data, selected }: NodeProps<WorkflowNode>) {
  const liveNode = useWorkflowStore((state) =>
    state.nodes.find((node) => node.id === id)
  );
  const edges = useWorkflowStore((state) => state.edges);
  const updateNode = useWorkflowStore((state) => state.updateNode);
  const deleteNode = useWorkflowStore((state) => state.deleteNode);
  const runWorkflow = useWorkflowStore((state) => state.runWorkflow);
  const isExecuting = useWorkflowStore((state) => state.isExecuting);

  const node: WorkflowNode =
    liveNode ??
    ({
      id,
      type: "workflow",
      position: { x: 0, y: 0 },
      data,
    } as WorkflowNode);
  const definition = getWorkflowDefinition(node.data.kind);
  const connectedInputs = new Set(
    edges
      .filter((edge) => edge.target === id && edge.targetHandle)
      .map((edge) => edge.targetHandle as string)
  );
  const connectedOutputs = new Set(
    edges
      .filter((edge) => edge.source === id && edge.sourceHandle)
      .map((edge) => edge.sourceHandle as string)
  );
  const Icon = iconMap[node.data.kind];

  const mutateNode = (updater: (current: typeof node.data) => typeof node.data) => {
    updateNode(id, (current) => ({
      ...current,
      data: updater(current.data),
    }));
  };

  const previewAsset =
    node.data.kind === "image"
      ? node.data.assetUrl
      : node.data.kind === "crop"
        ? node.data.outputUrl || node.data.imageUrl
        : node.data.kind === "frame"
          ? node.data.outputUrl
          : "";

  return (
    <div
      className={[
        "workflow-node-wrapper relative w-[320px] rounded-xl border bg-[#1C1C1C] p-4 transition",
        selected ? "border-[#525252]" : "border-[#2A2A2A]",
        node.data.status === "running" ? "node-running" : "",
      ].join(" ")}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg"
            style={{ backgroundColor: node.data.accent }}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#E5E5E5]">{node.data.title}</div>
            <div className="mt-1 text-xs leading-5 text-[#8A8A8A]">{node.data.subtitle}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => deleteNode(id)}
          className="rounded-xl border border-[#2A2A2A] p-2 text-[#7A7A7A] transition hover:border-rose-500/40 hover:text-rose-300"
          aria-label={`Delete ${node.data.title}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span
          className={[
            "rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em]",
            statusClassNames[node.data.status],
          ].join(" ")}
        >
          {node.data.status}
        </span>
        {node.data.lastRunMs ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#121212] px-2.5 py-1 text-[11px] text-[#8A8A8A]">
            <Clock3 className="h-3.5 w-3.5" />
            {node.data.lastRunMs} ms
          </span>
        ) : null}
      </div>

      {node.data.kind === "text" ? (
        <div className={inputWrapperClassName}>
          <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
            Prompt body
          </label>
          <textarea
            value={node.data.text}
            onChange={(event) =>
              mutateNode((current) =>
                current.kind === "text"
                  ? { ...current, text: event.target.value }
                  : current
              )
            }
            placeholder={node.data.placeholder}
            className="min-h-32 w-full resize-none rounded-2xl border border-[#2A2A2A] bg-[#111111] px-3 py-3 text-sm leading-6 text-[#E5E5E5] outline-none transition focus:border-[#4A4A4A]"
          />
        </div>
      ) : null}

      {node.data.kind === "image" ? (
        <div className="space-y-3">
          <AssetUploadField
            kind="image"
            onComplete={({ fileName, url }) =>
              mutateNode((current) =>
                current.kind === "image"
                  ? {
                      ...current,
                      assetUrl: url,
                      fileName,
                      error: undefined,
                    }
                  : current
              )
            }
            onError={(message) =>
              mutateNode((current) =>
                current.kind === "image"
                  ? {
                      ...current,
                      error: message,
                    }
                  : current
              )
            }
          />
          <div className="overflow-hidden rounded-[22px] border border-[#2A2A2A] bg-[#111111]">
            {node.data.assetUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={node.data.assetUrl}
                alt={node.data.fileName || "Image preview"}
                className="h-40 w-full object-cover"
              />
            ) : (
              <div className="flex h-40 items-center justify-center text-sm text-[#666666]">
                No image uploaded
              </div>
            )}
          </div>
          <div className="text-xs text-[#7A7A7A]">{node.data.fileName || "No file selected"}</div>
        </div>
      ) : null}

      {node.data.kind === "video" ? (
        <div className="space-y-3">
          <AssetUploadField
            kind="video"
            onComplete={({ fileName, url }) =>
              mutateNode((current) =>
                current.kind === "video"
                  ? {
                      ...current,
                      assetUrl: url,
                      fileName,
                      error: undefined,
                    }
                  : current
              )
            }
            onError={(message) =>
              mutateNode((current) =>
                current.kind === "video"
                  ? {
                      ...current,
                      error: message,
                    }
                  : current
              )
            }
          />
          <div className="overflow-hidden rounded-[22px] border border-[#2A2A2A] bg-slate-950">
            {node.data.assetUrl && !node.data.assetUrl.startsWith("mock://") ? (
              <video
                src={node.data.assetUrl}
                className="h-40 w-full object-cover"
                controls
                muted
              />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_top,#1e293b,#020617_70%)] text-slate-200">
                <Play className="h-8 w-8" />
                <div className="text-sm">{node.data.fileName || "product-demo.mp4"}</div>
              </div>
            )}
          </div>
          <div className="text-xs text-[#7A7A7A]">{node.data.fileName || "No file selected"}</div>
        </div>
      ) : null}

      {node.data.kind === "llm" ? (
        <div className="space-y-3">
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              Model
            </label>
            <select
              value={node.data.model}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "llm"
                    ? { ...current, model: event.target.value }
                    : current
                )
              }
              className={fieldClassName}
            >
              <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
              <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
              <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
            </select>
          </div>
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              System prompt
            </label>
            <textarea
              value={node.data.systemPrompt}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "llm"
                    ? { ...current, systemPrompt: event.target.value }
                    : current
                )
              }
              disabled={connectedInputs.has("system_prompt")}
              className={
                connectedInputs.has("system_prompt")
                  ? mutedFieldClassName
                  : "min-h-24 w-full resize-none rounded-2xl border border-[#2A2A2A] bg-[#111111] px-3 py-3 text-sm leading-6 text-[#E5E5E5] outline-none transition focus:border-[#4A4A4A]"
              }
            />
          </div>
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              User message
            </label>
            <textarea
              value={node.data.userMessage}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "llm"
                    ? { ...current, userMessage: event.target.value }
                    : current
                )
              }
              disabled={connectedInputs.has("user_message")}
              className={
                connectedInputs.has("user_message")
                  ? mutedFieldClassName
                  : "min-h-24 w-full resize-none rounded-2xl border border-[#2A2A2A] bg-[#111111] px-3 py-3 text-sm leading-6 text-[#E5E5E5] outline-none transition focus:border-[#4A4A4A]"
              }
            />
          </div>
          <div className={inputWrapperClassName}>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              Images input
            </div>
            <div className="rounded-2xl border border-[#2A2A2A] bg-[#111111] px-3 py-2 text-sm text-[#8A8A8A]">
              {connectedInputs.has("images")
                ? "Connected visuals will be chained into the Gemini request."
                : "Connect one or more image outputs here."}
            </div>
          </div>
          <div className="rounded-[22px] border border-violet-500/30 bg-violet-500/10 p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300">
              Inline result
            </div>
            <div className="text-sm leading-6 text-[#D4D4D4]">
              {node.data.result || "Run the node to show the response directly in the card."}
            </div>
          </div>
        </div>
      ) : null}

      {node.data.kind === "crop" ? (
        <div className="space-y-3">
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              Image source
            </label>
            <input
              value={node.data.imageUrl}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "crop"
                    ? { ...current, imageUrl: event.target.value }
                    : current
                )
              }
              disabled={connectedInputs.has("image_url")}
              placeholder="Paste image URL or connect image node"
              className={connectedInputs.has("image_url") ? mutedFieldClassName : fieldClassName}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["x_percent", "X %", node.data.xPercent],
              ["y_percent", "Y %", node.data.yPercent],
              ["width_percent", "Width %", node.data.widthPercent],
              ["height_percent", "Height %", node.data.heightPercent],
            ].map(([key, label, value]) => (
              <div key={key} className={inputWrapperClassName}>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
                  {label}
                </label>
                <input
                  value={value}
                  onChange={(event) =>
                    mutateNode((current) =>
                      current.kind === "crop"
                        ? { ...current, [key]: event.target.value }
                        : current
                    )
                  }
                  disabled={connectedInputs.has(key)}
                  className={connectedInputs.has(key) ? mutedFieldClassName : fieldClassName}
                />
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-[22px] border border-[#2A2A2A] bg-[#111111]">
            {previewAsset ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewAsset}
                alt="Crop preview"
                className="h-36 w-full object-cover"
              />
            ) : (
              <div className="flex h-36 items-center justify-center text-sm text-[#666666]">
                Connect an image to preview the crop output.
              </div>
            )}
          </div>
        </div>
      ) : null}

      {node.data.kind === "frame" ? (
        <div className="space-y-3">
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              Video source
            </label>
            <input
              value={node.data.videoUrl}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "frame"
                    ? { ...current, videoUrl: event.target.value }
                    : current
                )
              }
              disabled={connectedInputs.has("video_url")}
              placeholder="Paste video URL or connect video node"
              className={connectedInputs.has("video_url") ? mutedFieldClassName : fieldClassName}
            />
          </div>
          <div className={inputWrapperClassName}>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A7A7A]">
              Timestamp
            </label>
            <input
              value={node.data.timestamp}
              onChange={(event) =>
                mutateNode((current) =>
                  current.kind === "frame"
                    ? { ...current, timestamp: event.target.value }
                    : current
                )
              }
              disabled={connectedInputs.has("timestamp")}
              placeholder="0, 4.5, or 50%"
              className={connectedInputs.has("timestamp") ? mutedFieldClassName : fieldClassName}
            />
          </div>
          <div className="overflow-hidden rounded-[22px] border border-[#2A2A2A] bg-[#111111]">
            {node.data.outputUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={node.data.outputUrl}
                alt="Frame preview"
                className="h-36 w-full object-cover"
              />
            ) : (
              <div className="flex h-36 items-center justify-center text-sm text-[#666666]">
                Extracted frame preview appears here after execution.
              </div>
            )}
          </div>
        </div>
      ) : null}

      {definition.inputs.length > 0 ? (
        <div className="mt-4 space-y-2">
          {definition.inputs.map((input) => (
            <div
              key={input.id}
              className="relative rounded-2xl border border-[#2A2A2A] bg-[#161616] px-3 py-2.5 text-xs text-[#8A8A8A]"
            >
              <Handle
                type="target"
                position={Position.Left}
                id={input.id}
                className={handleClassName}
                style={{ top: "50%", left: -8 }}
              />
              <div className="font-semibold text-[#D4D4D4]">{input.label}</div>
              <div className="mt-1">
                {connectedInputs.has(input.id)
                  ? "Connected input is controlling this field."
                  : input.placeholder || "Optional manual input"}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-4 space-y-2">
        {definition.outputs.map((output) => (
          <div
            key={output.id}
            className="relative rounded-2xl border border-[#2A2A2A] bg-[#161616] px-3 py-2.5 text-xs text-[#8A8A8A]"
          >
            <Handle
              type="source"
              position={Position.Right}
              id={output.id}
              className={handleClassName}
              style={{
                top: "50%",
                right: -8,
                backgroundColor: connectedOutputs.has(output.id) ? "#7c3aed" : "#94a3b8",
              }}
            />
            <div className="font-semibold text-[#D4D4D4]">{output.label}</div>
            <div className="mt-1">{readPreviewLabel(node.data.outputSummary)}</div>
          </div>
        ))}
      </div>

      {node.data.error ? (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{node.data.error}</span>
        </div>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="text-xs uppercase tracking-[0.2em] text-[#666666]">
          {node.data.kind}
        </div>
        <button
          type="button"
          onClick={() => void runWorkflow("single", [id])}
          disabled={isExecuting}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:bg-neutral-400"
        >
          <Play className="h-4 w-4" />
          Run node
        </button>
      </div>
    </div>
  );
}

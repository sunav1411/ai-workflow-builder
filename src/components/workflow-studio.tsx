"use client";

import { UserButton } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import { useEffect, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
  type OnSelectionChangeParams,
} from "@xyflow/react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Import,
  LayoutGrid,
  Play,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
} from "lucide-react";

import { WorkflowNode } from "@/components/nodes/workflow-node";
import { isClerkEnabledClient } from "@/lib/auth-mode";
import { workflowDefinitions } from "@/lib/workflow-data";
import { useWorkflowStore } from "@/lib/workflow-store";
import type { WorkflowRunRecord } from "@/lib/workflow-types";

const nodeTypes = {
  workflow: WorkflowNode,
};

const statusStyles = {
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  failed: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  partial: "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

const scopeLabel = {
  full: "Full workflow",
  selected: "Selected nodes",
  single: "Single node",
};

const ghostButtonClassName =
  "inline-flex h-8 items-center gap-2 rounded-md border border-transparent px-3 text-sm text-[#CFCFCF] transition hover:border-[#2A2A2A] hover:bg-[#181818] hover:text-white";

const clerkEnabled = isClerkEnabledClient();

export function WorkflowStudio() {
  const hydrated = useWorkflowStore((state) => state.hydrated);
  const remoteLoaded = useWorkflowStore((state) => state.remoteLoaded);
  const workflowName = useWorkflowStore((state) => state.workflowName);
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const history = useWorkflowStore((state) => state.history);
  const selectedNodeIds = useWorkflowStore((state) => state.selectedNodeIds);
  const isExecuting = useWorkflowStore((state) => state.isExecuting);
  const lastError = useWorkflowStore((state) => state.lastError);
  const leftCollapsed = useWorkflowStore((state) => state.leftCollapsed);
  const rightCollapsed = useWorkflowStore((state) => state.rightCollapsed);
  const past = useWorkflowStore((state) => state.past);
  const future = useWorkflowStore((state) => state.future);
  const markHydrated = useWorkflowStore((state) => state.markHydrated);
  const loadRemoteState = useWorkflowStore((state) => state.loadRemoteState);
  const saveRemoteWorkflow = useWorkflowStore((state) => state.saveRemoteWorkflow);
  const setWorkflowName = useWorkflowStore((state) => state.setWorkflowName);
  const onNodesChange = useWorkflowStore((state) => state.onNodesChange);
  const onEdgesChange = useWorkflowStore((state) => state.onEdgesChange);
  const setNodes = useWorkflowStore((state) => state.setNodes);
  const setEdges = useWorkflowStore((state) => state.setEdges);
  const captureSnapshot = useWorkflowStore((state) => state.captureSnapshot);
  const addNode = useWorkflowStore((state) => state.addNode);
  const connectEdge = useWorkflowStore((state) => state.connectEdge);
  const setSelection = useWorkflowStore((state) => state.setSelection);
  const runWorkflow = useWorkflowStore((state) => state.runWorkflow);
  const exportWorkflow = useWorkflowStore((state) => state.exportWorkflow);
  const importWorkflow = useWorkflowStore((state) => state.importWorkflow);
  const resetToSample = useWorkflowStore((state) => state.resetToSample);
  const clearError = useWorkflowStore((state) => state.clearError);
  const undo = useWorkflowStore((state) => state.undo);
  const redo = useWorkflowStore((state) => state.redo);
  const setLeftCollapsed = useWorkflowStore((state) => state.setLeftCollapsed);
  const setRightCollapsed = useWorkflowStore((state) => state.setRightCollapsed);

  const [search, setSearch] = useState("");
  const [expandedRunId, setExpandedRunId] = useState<string | undefined>();
  const importRef = useRef<HTMLInputElement | null>(null);
  const skipNextAutosaveRef = useRef(true);

  useEffect(() => {
    markHydrated();
  }, [markHydrated]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    void loadRemoteState();
  }, [hydrated, loadRemoteState]);

  useEffect(() => {
    if (!hydrated || !remoteLoaded || isExecuting) {
      return;
    }

    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    const timeout = window.setTimeout(() => {
      void saveRemoteWorkflow();
    }, 1500);

    return () => window.clearTimeout(timeout);
  }, [
    hydrated,
    remoteLoaded,
    isExecuting,
    workflowName,
    nodes,
    edges,
    saveRemoteWorkflow,
  ]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "y" ||
          (event.shiftKey && event.key.toLowerCase() === "z"))
      ) {
        event.preventDefault();
        redo();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [redo, undo]);

  const filteredDefinitions = workflowDefinitions.filter((definition) =>
    `${definition.label} ${definition.subtitle}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  const activeExpandedRunId = expandedRunId ?? history[0]?.id;

  const handleConnect = (connection: Connection) => {
    if (
      !connection.source ||
      !connection.sourceHandle ||
      !connection.target ||
      !connection.targetHandle
    ) {
      return;
    }

    connectEdge({
      source: connection.source,
      sourceHandle: connection.sourceHandle,
      target: connection.target,
      targetHandle: connection.targetHandle,
    });
  };

  const handleSelectionChange = ({ nodes: selectedNodes }: OnSelectionChangeParams) => {
    setSelection(selectedNodes.map((node) => node.id));
  };

  const handleNodesDelete = (deletedNodes: Node[]) => {
    if (deletedNodes.length === 0) {
      return;
    }

    captureSnapshot();
    const deletedIds = new Set(deletedNodes.map((node) => node.id));
    setNodes(nodes.filter((node) => !deletedIds.has(node.id)));
    setEdges(
      edges.filter(
        (edge) => !deletedIds.has(edge.source) && !deletedIds.has(edge.target)
      )
    );
  };

  const handleEdgesDelete = (deletedEdges: Edge[]) => {
    if (deletedEdges.length === 0) {
      return;
    }

    captureSnapshot();
    const deletedIds = new Set(deletedEdges.map((edge) => edge.id));
    setEdges(edges.filter((edge) => !deletedIds.has(edge.id)));
  };

  const downloadExport = () => {
    const payload = exportWorkflow();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "workflow.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed?.nodes) || !Array.isArray(parsed?.edges)) {
        throw new Error("Invalid workflow JSON.");
      }

      importWorkflow(parsed);
    } catch {
      clearError();
    }
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A0A] text-[#9A9A9A]">
        Loading studio...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#E5E5E5]">
      <input
        ref={importRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void handleImport(file);
          }

          event.currentTarget.value = "";
        }}
      />

      <header className="flex h-12 items-center justify-between border-b border-[#2A2A2A] bg-[#111111] px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C1C1C] text-[#F5F5F5]">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <input
            value={workflowName}
            onChange={(event) => setWorkflowName(event.target.value)}
            className="min-w-[220px] bg-transparent text-sm font-medium text-white outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={undo} disabled={past.length === 0} className={`${ghostButtonClassName} disabled:opacity-40`}>
            <Undo2 className="h-4 w-4" />
            Undo
          </button>
          <button type="button" onClick={redo} disabled={future.length === 0} className={`${ghostButtonClassName} disabled:opacity-40`}>
            <Redo2 className="h-4 w-4" />
            Redo
          </button>
          <button type="button" onClick={downloadExport} className={ghostButtonClassName}>
            <Download className="h-4 w-4" />
            Export
          </button>
          <button type="button" onClick={() => importRef.current?.click()} className={ghostButtonClassName}>
            <Import className="h-4 w-4" />
            Import
          </button>
          <button type="button" onClick={resetToSample} className={ghostButtonClassName}>
            <RotateCcw className="h-4 w-4" />
            Sample workflow
          </button>
          <button
            type="button"
            onClick={() => void runWorkflow("full")}
            disabled={isExecuting}
            className="inline-flex h-8 items-center gap-2 rounded-md bg-white px-3 text-sm font-medium text-black transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            <Play className="h-4 w-4" />
            Run workflow
          </button>
          {clerkEnabled ? (
            <div className="ml-1 flex h-8 items-center justify-center rounded-full border border-[#2A2A2A] bg-[#181818] px-1">
              <UserButton appearance={{ baseTheme: dark }} />
            </div>
          ) : (
            <div className="ml-1 inline-flex h-8 items-center rounded-full border border-[#2A2A2A] bg-[#181818] px-3 text-xs uppercase tracking-[0.2em] text-[#8A8A8A]">
              Local mode
            </div>
          )}
        </div>
      </header>

      {lastError ? (
        <div className="border-b border-[#2A2A2A] bg-[#180F12] px-4 py-2 text-sm text-rose-300">
          {lastError}
        </div>
      ) : null}

      <div className="grid min-h-[calc(100vh-48px)] xl:grid-cols-[240px_minmax(0,1fr)_320px]">
        {!leftCollapsed ? (
          <aside className="flex flex-col border-r border-[#2A2A2A] bg-[#111111]">
            <div className="flex items-center justify-between border-b border-[#2A2A2A] px-4 py-3">
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#707070]">Quick access</div>
                <div className="mt-1 text-sm font-medium text-white">Node types</div>
              </div>
              <button
                type="button"
                onClick={() => setLeftCollapsed(true)}
                className="rounded-md border border-[#2A2A2A] p-1.5 text-[#A3A3A3] hover:bg-[#181818]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#2A2A2A] p-4">
              <label className="flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-[#8A8A8A]">
                <Search className="h-4 w-4" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search"
                  className="w-full bg-transparent text-sm text-[#E5E5E5] outline-none placeholder:text-[#666666]"
                />
              </label>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <div className="space-y-2">
                {filteredDefinitions.map((definition) => (
                  <button
                    key={definition.kind}
                    type="button"
                    onClick={() => addNode(definition.kind)}
                    className="flex w-full items-start gap-3 rounded-xl border border-[#2A2A2A] bg-[#181818] p-3 text-left transition hover:border-[#3A3A3A] hover:bg-[#1F1F1F]"
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
                      style={{ backgroundColor: definition.accent }}
                    >
                      {definition.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{definition.label}</div>
                      <div className="mt-1 text-xs leading-5 text-[#8A8A8A]">{definition.subtitle}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#2A2A2A] p-3">
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={() => void runWorkflow("selected")}
                  disabled={isExecuting || selectedNodeIds.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-sm text-[#E5E5E5] transition hover:bg-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <LayoutGrid className="h-4 w-4" />
                  Run selected ({selectedNodeIds.length})
                </button>
                <button
                  type="button"
                  onClick={resetToSample}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2A] bg-transparent px-3 py-2 text-sm text-[#A3A3A3] transition hover:bg-[#181818] hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset sample
                </button>
              </div>
            </div>
          </aside>
        ) : (
          <button
            type="button"
            onClick={() => setLeftCollapsed(false)}
            className="hidden border-r border-[#2A2A2A] bg-[#111111] p-3 text-[#A3A3A3] xl:block"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <section className="flex min-h-[72vh] flex-col bg-[#0A0A0A]">
          <div className="flex items-center gap-2 border-b border-[#2A2A2A] bg-[#111111] px-4 py-2 text-xs text-[#8A8A8A]">
            <span>{nodes.length} nodes</span>
            <span className="text-[#333333]">•</span>
            <span>{edges.length} connections</span>
            <span className="text-[#333333]">•</span>
            <span>{history.length} recorded runs</span>
            <span className="text-[#333333]">•</span>
            <span>{selectedNodeIds.length > 0 ? `${selectedNodeIds.length} selected` : "No selection"}</span>
          </div>

          <div className="h-[calc(100vh-97px)] min-h-[620px]">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              minZoom={0.35}
              maxZoom={1.4}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={handleConnect}
              onNodeDragStart={captureSnapshot}
              onSelectionChange={handleSelectionChange}
              onNodesDelete={handleNodesDelete}
              onEdgesDelete={handleEdgesDelete}
              deleteKeyCode={["Backspace", "Delete"]}
              proOptions={{ hideAttribution: true }}
              defaultEdgeOptions={{
                type: "smoothstep",
                animated: true,
                style: { stroke: "#8B5CF6", strokeWidth: 2 },
              }}
            >
              <Background
                gap={22}
                size={1.8}
                color="rgba(255,255,255,0.12)"
                variant={BackgroundVariant.Dots}
              />
              <MiniMap
                pannable
                zoomable
                nodeColor="#3A3A3A"
                maskColor="rgba(10,10,10,0.74)"
                className="!rounded-xl !border !border-[#2A2A2A] !bg-[#111111] !shadow-none"
              />
              <Controls className="!rounded-xl !border !border-[#2A2A2A] !bg-[#111111] !shadow-none" />
            </ReactFlow>
          </div>
        </section>

        {!rightCollapsed ? (
          <aside className="flex flex-col border-l border-[#2A2A2A] bg-[#111111]">
            <div className="flex items-center justify-between border-b border-[#2A2A2A] px-4 py-3">
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#707070]">Workflow history</div>
                <div className="mt-1 text-sm font-medium text-white">Execution timeline</div>
              </div>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="rounded-md border border-[#2A2A2A] p-1.5 text-[#A3A3A3] hover:bg-[#181818]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {history.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#2A2A2A] bg-[#181818] p-5 text-sm leading-6 text-[#8A8A8A]">
                  Run the sample workflow to populate the right sidebar with node-level execution details.
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map((run) => (
                    <RunCard
                      key={run.id}
                      run={run}
                      expanded={activeExpandedRunId === run.id}
                      onToggle={() =>
                        setExpandedRunId((current) => (current === run.id ? undefined : run.id))
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </aside>
        ) : (
          <button
            type="button"
            onClick={() => setRightCollapsed(false)}
            className="hidden border-l border-[#2A2A2A] bg-[#111111] p-3 text-[#A3A3A3] xl:block"
          >
            <History className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}

function RunCard({
  run,
  expanded,
  onToggle,
}: {
  run: WorkflowRunRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="rounded-xl border border-[#2A2A2A] bg-[#181818]">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-4 text-left"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-white">{scopeLabel[run.scope]}</div>
            <div className="mt-1 text-xs leading-5 text-[#7A7A7A]">
              {new Date(run.createdAt).toLocaleString()} • {run.durationMs} ms
            </div>
          </div>
          <div
            className={[
              "rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em]",
              statusStyles[run.status],
            ].join(" ")}
          >
            {run.status}
          </div>
        </div>
      </button>

      {expanded ? (
        <div className="border-t border-[#2A2A2A] px-4 py-3">
          <div className="space-y-3">
            {run.nodes.map((node) => (
              <div key={`${run.id}-${node.nodeId}`} className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium text-white">{node.nodeTitle}</div>
                  <div className="text-xs text-[#7A7A7A]">{node.durationMs} ms</div>
                </div>
                <div className="mt-1 text-xs uppercase tracking-[0.2em] text-[#666666]">
                  {node.kind} • {node.status}
                </div>
                {node.inputs.length > 0 ? (
                  <div className="mt-3 space-y-1 text-sm text-[#B6B6B6]">
                    {node.inputs.map((input, index) => (
                      <div key={`${node.nodeId}-input-${index}`}>Input: {input}</div>
                    ))}
                  </div>
                ) : null}
                {node.outputs.length > 0 ? (
                  <div className="mt-3 space-y-1 text-sm text-[#B6B6B6]">
                    {node.outputs.map((output, index) => (
                      <div key={`${node.nodeId}-output-${index}`}>Output: {output}</div>
                    ))}
                  </div>
                ) : null}
                {node.error ? (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                    Error: {node.error}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

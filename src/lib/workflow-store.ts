"use client";

import { applyEdgeChanges, applyNodeChanges } from "@xyflow/react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  createEdge,
  createNode,
  getInitialSnapshot,
  sanitizeNodesForPersistence,
  validateConnection,
} from "@/lib/workflow-data";
import type {
  WorkflowLoadResponse,
  WorkflowRunTaskOutput,
  WorkflowRunsResponse,
  WorkflowSaveResponse,
  WorkflowStatusResponse,
} from "@/lib/workflow-api-types";
import type {
  GraphSnapshot,
  NodeKind,
  RunScope,
  WorkflowEdge,
  WorkflowExport,
  WorkflowNode,
  WorkflowRunRecord,
} from "@/lib/workflow-types";

type WorkflowState = {
  hydrated: boolean;
  remoteLoaded: boolean;
  workflowId?: string;
  workflowName: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  history: WorkflowRunRecord[];
  selectedNodeIds: string[];
  isExecuting: boolean;
  lastError?: string;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  past: GraphSnapshot[];
  future: GraphSnapshot[];
  markHydrated: () => void;
  loadRemoteState: () => Promise<void>;
  saveRemoteWorkflow: () => Promise<void>;
  setWorkflowName: (value: string) => void;
  setNodes: (nodes: WorkflowNode[]) => void;
  setEdges: (edges: WorkflowEdge[]) => void;
  onNodesChange: (changes: Parameters<typeof applyNodeChanges<WorkflowNode>>[0]) => void;
  onEdgesChange: (changes: Parameters<typeof applyEdgeChanges<WorkflowEdge>>[0]) => void;
  captureSnapshot: () => void;
  undo: () => void;
  redo: () => void;
  addNode: (kind: NodeKind) => void;
  updateNode: (nodeId: string, updater: (node: WorkflowNode) => WorkflowNode) => void;
  deleteNode: (nodeId: string) => void;
  connectEdge: (draft: {
    source: string;
    sourceHandle: string;
    target: string;
    targetHandle: string;
  }) => { ok: boolean; reason?: string };
  setSelection: (nodeIds: string[]) => void;
  runWorkflow: (scope: RunScope, nodeIds?: string[]) => Promise<void>;
  importWorkflow: (payload: WorkflowExport) => { ok: boolean; reason?: string };
  exportWorkflow: () => WorkflowExport;
  resetToSample: () => void;
  clearError: () => void;
  setLeftCollapsed: (value: boolean) => void;
  setRightCollapsed: (value: boolean) => void;
};

const initial = getInitialSnapshot();

const createSnapshot = (state: Pick<WorkflowState, "workflowName" | "nodes" | "edges">) => ({
  workflowName: state.workflowName,
  nodes: structuredClone(state.nodes),
  edges: structuredClone(state.edges),
});

const applySnapshot = (snapshot: GraphSnapshot) => ({
  workflowName: snapshot.workflowName,
  nodes: structuredClone(snapshot.nodes),
  edges: structuredClone(snapshot.edges),
});

const sameStringArray = (left: string[], right: string[]) =>
  left.length === right.length && left.every((value, index) => value === right[index]);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const readErrorMessage = async (response: Response, fallback: string) => {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
};

const persistRunRecord = async (
  workflowId: string | undefined,
  output: WorkflowRunTaskOutput
) => {
  const response = await fetch("/api/workflow/runs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      workflowId,
      output,
    }),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Unable to persist workflow run."));
  }

  const payload = (await response.json()) as { run: WorkflowRunRecord };
  return payload.run;
};

export const useWorkflowStore = create<WorkflowState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      remoteLoaded: false,
      workflowId: undefined,
      workflowName: initial.workflowName,
      nodes: initial.nodes,
      edges: initial.edges,
      history: [],
      selectedNodeIds: [],
      isExecuting: false,
      leftCollapsed: false,
      rightCollapsed: false,
      past: [],
      future: [],
      markHydrated: () => set({ hydrated: true }),
      loadRemoteState: async () => {
        try {
          const [workflowResponse, runsResponse] = await Promise.all([
            fetch("/api/workflow/load", { cache: "no-store" }),
            fetch("/api/workflow/runs", { cache: "no-store" }),
          ]);

          const workflowPayload = workflowResponse.ok
            ? ((await workflowResponse.json()) as WorkflowLoadResponse)
            : null;
          const runsPayload = runsResponse.ok
            ? ((await runsResponse.json()) as WorkflowRunsResponse)
            : null;

          set((state) => ({
            remoteLoaded: true,
            workflowId: workflowPayload?.workflow?.id ?? state.workflowId,
            workflowName: workflowPayload?.workflow?.workflowName ?? state.workflowName,
            nodes: workflowPayload?.workflow?.nodes ?? state.nodes,
            edges: workflowPayload?.workflow?.edges ?? state.edges,
            history: runsPayload?.runs ?? state.history,
            lastError:
              !workflowResponse.ok
                ? state.lastError ??
                  "Unable to load the latest workflow from the database."
                : !runsResponse.ok
                  ? state.lastError ?? "Unable to load workflow run history."
                  : undefined,
          }));
        } catch (error) {
          set({
            remoteLoaded: true,
            lastError:
              error instanceof Error ? error.message : "Unable to load workflow state.",
          });
        }
      },
      saveRemoteWorkflow: async () => {
        const state = get();

        try {
          const response = await fetch("/api/workflow/save", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              workflowId: state.workflowId,
              workflowName: state.workflowName,
              nodes: sanitizeNodesForPersistence(state.nodes),
              edges: state.edges,
            }),
          });

          if (!response.ok) {
            throw new Error(await readErrorMessage(response, "Unable to save workflow."));
          }

          const payload = (await response.json()) as WorkflowSaveResponse;
          if (payload.workflow?.id) {
            set({
              workflowId: payload.workflow.id,
              lastError: undefined,
            });
          }
        } catch (error) {
          set({
            lastError:
              error instanceof Error ? error.message : "Unable to save workflow.",
          });
        }
      },
      setWorkflowName: (value) => {
        get().captureSnapshot();
        set({ workflowName: value });
      },
      setNodes: (nodes) => set({ nodes }),
      setEdges: (edges) => set({ edges }),
      onNodesChange: (changes) =>
        set((state) => ({
          nodes: applyNodeChanges(changes, state.nodes),
        })),
      onEdgesChange: (changes) =>
        set((state) => ({
          edges: applyEdgeChanges(changes, state.edges),
        })),
      captureSnapshot: () =>
        set((state) => ({
          past: [...state.past.slice(-29), createSnapshot(state)],
          future: [],
        })),
      undo: () => {
        const { past, future } = get();
        const previous = past.at(-1);
        if (!previous) {
          return;
        }

        const current = createSnapshot(get());
        set({
          ...applySnapshot(previous),
          past: past.slice(0, -1),
          future: [current, ...future].slice(0, 30),
        });
      },
      redo: () => {
        const { future, past } = get();
        const next = future[0];
        if (!next) {
          return;
        }

        const current = createSnapshot(get());
        set({
          ...applySnapshot(next),
          past: [...past, current].slice(-30),
          future: future.slice(1),
        });
      },
      addNode: (kind) => {
        get().captureSnapshot();
        const nextNode = createNode(kind, {
          x: 180 + Math.random() * 240,
          y: 180 + Math.random() * 320,
        });
        set((state) => ({
          nodes: [...state.nodes, nextNode],
        }));
      },
      updateNode: (nodeId, updater) => {
        get().captureSnapshot();
        set((state) => ({
          nodes: state.nodes.map((node) => (node.id === nodeId ? updater(node) : node)),
        }));
      },
      deleteNode: (nodeId) => {
        get().captureSnapshot();
        set((state) => ({
          nodes: state.nodes.filter((node) => node.id !== nodeId),
          edges: state.edges.filter(
            (edge) => edge.source !== nodeId && edge.target !== nodeId
          ),
          selectedNodeIds: state.selectedNodeIds.filter((id) => id !== nodeId),
        }));
      },
      connectEdge: (draft) => {
        const { nodes, edges } = get();
        const feedback = validateConnection(draft, nodes, edges);
        if (!feedback.ok) {
          set({ lastError: feedback.reason });
          return { ok: false, reason: feedback.reason };
        }

        get().captureSnapshot();
        set((state) => ({
          edges: [...state.edges, createEdge(draft)],
          lastError: undefined,
        }));
        return { ok: true };
      },
      setSelection: (nodeIds) =>
        set((state) =>
          sameStringArray(state.selectedNodeIds, nodeIds)
            ? state
            : { selectedNodeIds: nodeIds }
        ),
      runWorkflow: async (scope, explicitNodeIds) => {
        const state = get();
        if (state.isExecuting) {
          return;
        }

        const targetIds =
          scope === "full"
            ? state.nodes.map((node) => node.id)
            : explicitNodeIds && explicitNodeIds.length > 0
              ? explicitNodeIds
              : state.selectedNodeIds;

        if (targetIds.length === 0) {
          set({ lastError: "Select at least one node to run." });
          return;
        }

        set({
          isExecuting: true,
          lastError: undefined,
          nodes: state.nodes.map((node) =>
            targetIds.includes(node.id)
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    status: "idle",
                    error: undefined,
                    lastRunMs: undefined,
                  },
                }
              : node
          ),
        });

        try {
          const response = await fetch("/api/workflow/run", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              workflowName: state.workflowName,
              nodes: state.nodes,
              edges: state.edges,
              scope,
              nodeIds: targetIds,
            }),
          });

          if (!response.ok) {
            throw new Error(await readErrorMessage(response, "Unable to start workflow run."));
          }

          const { runId } = (await response.json()) as { runId: string };

          while (true) {
            const statusResponse = await fetch(`/api/workflow/status/${runId}`, {
              cache: "no-store",
            });

            if (!statusResponse.ok) {
              throw new Error(
                await readErrorMessage(statusResponse, "Unable to fetch workflow status.")
              );
            }

            const status = (await statusResponse.json()) as WorkflowStatusResponse;

            if (status.progress?.nodes) {
              set({ nodes: status.progress.nodes });
            }

            if (status.isCompleted) {
              let savedRun: WorkflowRunRecord | undefined;

              if (status.output) {
                try {
                  savedRun = await persistRunRecord(get().workflowId, status.output);
                } catch {
                  savedRun = status.output.historyEntry;
                }
              }

              if (status.output?.nodes) {
                set((current) => ({
                  isExecuting: false,
                  nodes: status.output?.nodes ?? current.nodes,
                  history: savedRun
                    ? [savedRun, ...current.history.filter((run) => run.id !== savedRun.id)].slice(0, 24)
                    : current.history,
                  lastError: status.error,
                }));
              } else {
                set({
                  isExecuting: false,
                  lastError: status.error,
                });
              }

              break;
            }

            await wait(1200);
          }
        } catch (error) {
          set({
            isExecuting: false,
            lastError:
              error instanceof Error ? error.message : "Unable to run workflow.",
          });
        }
      },
      importWorkflow: (payload) => {
        if (!payload || !Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
          return { ok: false, reason: "Invalid workflow payload." };
        }

        get().captureSnapshot();
        set({
          workflowName: payload.name || "Imported workflow",
          nodes: payload.nodes,
          edges: payload.edges,
          history: [],
          lastError: undefined,
        });
        return { ok: true };
      },
      exportWorkflow: () => {
        const state = get();
        return {
          name: state.workflowName,
          exportedAt: new Date().toISOString(),
          nodes: state.nodes,
          edges: state.edges,
        };
      },
      resetToSample: () => {
        get().captureSnapshot();
        const snapshot = getInitialSnapshot();
        set({
          workflowName: snapshot.workflowName,
          nodes: snapshot.nodes,
          edges: snapshot.edges,
          history: [],
          selectedNodeIds: [],
          lastError: undefined,
        });
      },
      clearError: () => set({ lastError: undefined }),
      setLeftCollapsed: (value) => set({ leftCollapsed: value }),
      setRightCollapsed: (value) => set({ rightCollapsed: value }),
    }),
    {
      name: "nextflow-studio",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        workflowName: state.workflowName,
        nodes: sanitizeNodesForPersistence(state.nodes),
        edges: state.edges,
        history: state.history,
        leftCollapsed: state.leftCollapsed,
        rightCollapsed: state.rightCollapsed,
      }),
      onRehydrateStorage: () => (state) => {
        state?.markHydrated();
      },
    }
  )
);

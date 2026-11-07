import { useState, useCallback } from "react";
import { Workspace } from "../types";
import { deleteWorkspaceData } from "../lib/api";

const STORAGE_KEY = "pasta-workspaces";

function loadWorkspaces(): Workspace[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Workspace[]) : [];
  } catch {
    return [];
  }
}

function saveWorkspaces(workspaces: Workspace[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces));
}

export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(loadWorkspaces());
  const [isCreating, setIsCreating] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState("");

  const createWorkspace = useCallback((name: string) => {
    if (!name.trim()) return;
    const workspace: Workspace = {
      id: crypto.randomUUID(),
      name: name.trim(),
      path: "",
      createdAt: new Date().toISOString(),
      indexedCount: 0,
    };
    setWorkspaces((prev) => {
      const next = [workspace, ...prev];
      saveWorkspaces(next);
      return next;
    });
    setIsCreating(false);
    setNewWorkspaceName("");
  }, []);

  const addPath = useCallback((workspaceId: string, path: string) => {
    setWorkspaces((prev) => {
      const next = prev.map((w) =>
        w.id === workspaceId ? { ...w, path } : w
      );
      saveWorkspaces(next);
      return next;
    });
  }, []);

  /**
   * Record how many chunks a workspace actually holds.
   *
   * Indexing happens in the workspace view, which is a different component
   * from the list — without writing the count back to storage the list
   * would go on saying "not indexed yet" about a workspace that had been
   * indexed ten minutes ago.
   */
  const setIndexedCount = useCallback((workspaceId: string, count: number) => {
    setWorkspaces((prev) => {
      const next = prev.map((w) =>
        w.id === workspaceId ? { ...w, indexedCount: count } : w
      );
      saveWorkspaces(next);
      return next;
    });
  }, []);

  const deleteWorkspace = useCallback(async (workspaceId: string) => {
    await deleteWorkspaceData(workspaceId);
    try {
      localStorage.removeItem(`pasta:chat:${workspaceId}`);
    } catch {
      // The sidecar data is already removed; storage may be unavailable.
    }
    setWorkspaces((prev) => {
      const next = prev.filter((w) => w.id !== workspaceId);
      saveWorkspaces(next);
      return next;
    });
  }, []);

  const syncWithCloud = useCallback(async (token: string) => {
    const res = await fetch("http://localhost:8001/api/v1/workspaces/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        workspaces: workspaces.map((w) => ({
          id: w.id,
          name: w.name,
        })),
      }),
    });
    if (!res.ok) throw new Error(`Cloud sync error: ${res.status}`);
    return (await res.json()) as { synced: number; workspaces: any[] };
  }, [workspaces]);

  const loadFromCloud = useCallback(async (token: string) => {
    const res = await fetch("http://localhost:8001/api/v1/workspaces", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) throw new Error(`Cloud fetch error: ${res.status}`);
    const cloudList = (await res.json()) as Array<{
      id: string;
      name: string;
      created_at: string;
    }>;
    const mapped: Workspace[] = cloudList.map((cw) => ({
      id: cw.id,
      name: cw.name,
      path: "",
      createdAt: cw.created_at,
      indexedCount: 0,
    }));
    setWorkspaces(mapped);
    saveWorkspaces(mapped);
    return mapped;
  }, []);

  return {
    workspaces,
    isCreating,
    newWorkspaceName,
    setNewWorkspaceName,
    setIsCreating,
    createWorkspace,
    deleteWorkspace,
    addPath,
    setIndexedCount,
    syncWithCloud,
    loadFromCloud,
  };
}

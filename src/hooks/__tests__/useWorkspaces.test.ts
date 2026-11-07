import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useWorkspaces } from "../useWorkspaces";

const { deleteWorkspaceData } = vi.hoisted(() => ({ deleteWorkspaceData: vi.fn() }));
vi.mock("../../lib/api", () => ({ deleteWorkspaceData }));

const STORAGE_KEY = "pasta-workspaces";

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

beforeEach(() => {
  clearStorage();
  vi.useFakeTimers();
});

afterEach(() => {
  clearStorage();
  vi.useRealTimers();
});

describe("useWorkspaces", () => {
  it("starts with an empty list when nothing is stored", () => {
    const { result } = renderHook(() => useWorkspaces());
    expect(result.current.workspaces).toEqual([]);
  });

  it("creates a workspace and persists it to localStorage", () => {
    const { result } = renderHook(() => useWorkspaces());
    act(() => {
      result.current.createWorkspace("Acme Corp");
    });
    expect(result.current.workspaces).toHaveLength(1);
    expect(result.current.workspaces[0].name).toBe("Acme Corp");
    expect(result.current.workspaces[0].indexedCount).toBe(0);
    expect(result.current.workspaces[0].id).toBeDefined();
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe("Acme Corp");
  });

  it("rejects empty workspace names", () => {
    const { result } = renderHook(() => useWorkspaces());
    act(() => {
      result.current.createWorkspace("   ");
    });
    expect(result.current.workspaces).toHaveLength(0);
  });

  it("loads previously persisted workspaces", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: "existing-id",
          name: "Old Client",
          path: "C:/Clients/Old",
          createdAt: "2026-01-01T00:00:00.000Z",
          indexedCount: 5,
        },
      ]),
    );
    const { result } = renderHook(() => useWorkspaces());
    expect(result.current.workspaces).toHaveLength(1);
    expect(result.current.workspaces[0].name).toBe("Old Client");
    expect(result.current.workspaces[0].indexedCount).toBe(5);
  });

  it("addPath updates the path for a workspace", () => {
    const { result } = renderHook(() => useWorkspaces());
    act(() => {
      result.current.createWorkspace("Client A");
    });
    const id = result.current.workspaces[0].id;
    act(() => {
      result.current.addPath(id, "C:/Clients/A");
    });
    expect(result.current.workspaces[0].path).toBe("C:/Clients/A");
  });

  it("deleteWorkspace removes local sidecar data and chat history", async () => {
    const { result } = renderHook(() => useWorkspaces());
    act(() => {
      result.current.createWorkspace("To Delete");
    });
    expect(result.current.workspaces).toHaveLength(1);
    const id = result.current.workspaces[0].id;
    localStorage.setItem(`pasta:chat:${id}`, "conversation");
    deleteWorkspaceData.mockResolvedValue(undefined);
    await act(async () => {
      await result.current.deleteWorkspace(id);
    });
    expect(deleteWorkspaceData).toHaveBeenCalledWith(id);
    expect(localStorage.getItem(`pasta:chat:${id}`)).toBeNull();
    expect(result.current.workspaces).toHaveLength(0);
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(JSON.parse(raw!)).toEqual([]);
  });

  it("syncWithCloud sends workspaces to cloud api", async () => {
    const { result } = renderHook(() => useWorkspaces());
    act(() => {
      result.current.createWorkspace("Client Cloud");
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ synced: 1, workspaces: [] }),
    });
    global.fetch = mockFetch;

    let syncResult;
    await act(async () => {
      syncResult = await result.current.syncWithCloud("fake-token");
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8001/api/v1/workspaces/sync",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer fake-token",
        }),
      }),
    );
    expect(syncResult).toEqual({ synced: 1, workspaces: [] });
  });

  it("loadFromCloud fetches and persists workspaces from cloud", async () => {
    const { result } = renderHook(() => useWorkspaces());
    const mockCloudData = [
      {
        id: "cw-1",
        name: "Remote Client",
        local_path: "D:/Remote",
        created_at: "2026-05-01T00:00:00Z",
      },
    ];

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockCloudData,
    });
    global.fetch = mockFetch;

    await act(async () => {
      await result.current.loadFromCloud("fake-token");
    });

    expect(result.current.workspaces).toHaveLength(1);
    expect(result.current.workspaces[0].name).toBe("Remote Client");
    expect(result.current.workspaces[0].path).toBe("");
  });
});

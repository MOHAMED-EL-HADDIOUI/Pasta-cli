import { describe, it, expect, vi, beforeEach } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { chat, deleteWorkspaceData, indexWorkspace, previewManifest, startSidecar } from "../api";

describe("the Tauri command arguments", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("nests the index request under the command's payload argument", async () => {
    invoke.mockResolvedValue({ status: "ok", indexed: 0, files: [], skipped: 0, truncated: false });

    const req = { workspace_id: "ws-1", paths: ["C:/Clients/Acme/scope.md"] };
    await indexWorkspace(req);

    // The Rust command takes one struct argument, so the host looks for it
    // under that argument's name. Sent flat, the host answers "missing
    // required key payload" and nothing gets indexed.
    expect(invoke).toHaveBeenCalledWith("index_workspace", { payload: req });
  });

  it("nests the chat request under the command's payload argument", async () => {
    invoke.mockResolvedValue({ answer: "ok", citations: [] });

    const req = { workspace_id: "ws-1", message: "What is the budget?" };
    await chat(req);

    expect(invoke).toHaveBeenCalledWith("chat", { payload: req });
  });

  it("sends the manifest paths flat, because that command takes the list itself", async () => {
    invoke.mockResolvedValue({ files: [], skipped: 0, truncated: false });

    await previewManifest(["C:/Clients/Acme"]);

    expect(invoke).toHaveBeenCalledWith("preview_manifest", { paths: ["C:/Clients/Acme"] });
  });

  it("requests local workspace data deletion through the Rust host", async () => {
    invoke.mockResolvedValue(undefined);
    await deleteWorkspaceData("ws-1");
    expect(invoke).toHaveBeenCalledWith("delete_workspace", { workspaceId: "ws-1" });
  });

  it("starts the sidecar without arguments", async () => {
    invoke.mockResolvedValue({ port: 8000, token: "chat-token" });

    await startSidecar();

    expect(invoke).toHaveBeenCalledWith("start_sidecar", {});
  });
});

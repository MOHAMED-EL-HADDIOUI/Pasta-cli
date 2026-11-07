import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { WorkspaceDetail } from "../WorkspaceDetail";
import { Workspace } from "../../types";
import { chat, chatStream, healthCheck, startSidecar, previewManifest } from "../../lib/api";
import { open } from "@tauri-apps/plugin-dialog";
import { ThemeProvider } from "../../hooks/useTheme";

vi.mock("../../lib/api", () => ({
  startSidecar: vi.fn(),
  healthCheck: vi.fn(),
  indexWorkspace: vi.fn(),
  previewManifest: vi.fn(),
  chat: vi.fn(),
  chatStream: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

vi.mock("../../hooks/useWorkspaces", () => ({
  useWorkspaces: () => ({ addPath: vi.fn(), setIndexedCount: vi.fn() }),
}));

vi.mock("../../hooks/useToast", () => ({ toast: vi.fn() }));

const workspace: Workspace = {
  id: "ws-detail-1",
  name: "Acme Corp",
  path: "C:/Clients/Acme",
  createdAt: "2026-01-01T00:00:00.000Z",
  indexedCount: 3,
};

const storageKey = "pasta:chat:ws-detail-1";

/** The detail view carries the theme switch, so it needs the provider. */
function renderDetail() {
  return render(
    <ThemeProvider>
      <WorkspaceDetail workspace={workspace} onBack={vi.fn()} />
    </ThemeProvider>,
  );
}

async function renderAndWaitUntilReady() {
  renderDetail();
  await screen.findByText("Local RAG ready");
  return screen.getByLabelText("Ask about this client");
}

describe("WorkspaceDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // jsdom does not implement scrollIntoView.
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(startSidecar).mockResolvedValue({ port: 8000 });
    vi.mocked(healthCheck).mockResolvedValue({ status: "ok" });
  });

  it("restores a persisted conversation from localStorage on mount", async () => {
    localStorage.setItem(
      storageKey,
      JSON.stringify([
        {
          role: "user",
          content: "What is the budget?",
          timestamp: "2026-01-01T10:00:00.000Z",
        },
        {
          role: "assistant",
          content: "Budget is $5000.",
          timestamp: "2026-01-01T10:00:01.000Z",
          fallback: true,
          cited: false,
        },
      ]),
    );

    renderDetail();

    expect(await screen.findByText("What is the budget?")).toBeInTheDocument();
    expect(screen.getByText("Budget is $5000.")).toBeInTheDocument();
    // Fallback answers are labelled honestly.
    expect(
      screen.getByText("Offline excerpt — model unavailable"),
    ).toBeInTheDocument();
  });

  it("marks the chat region as an accessible log", async () => {
    renderDetail();
    const log = await screen.findByRole("log");
    expect(log).toHaveAttribute("aria-live", "off");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(log).toHaveAttribute("aria-label", "Conversation");
  });

  it("persists sent messages to localStorage", async () => {
    vi.mocked(chatStream).mockImplementation(
      async (_req, onToken, onCitations, onDone) => {
        onToken("Answer ");
        onToken("text");
        onCitations(
          [{ source: "C:\\Clients\\Acme\\scope.txt", snippet: "scope" }],
          { fallback: true, cited: false },
        );
        onDone();
        return () => {};
      },
    );

    const input = await renderAndWaitUntilReady();
    fireEvent.change(input, { target: { value: "Summarize the scope" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await screen.findByText("Answer text");

    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({ role: "user", content: "Summarize the scope" });
    expect(stored[1]).toMatchObject({ role: "assistant", content: "Answer text", fallback: true });
  });

  it("labels uncited retrieval results as retrieved passages", async () => {
    vi.mocked(chatStream).mockImplementation(
      async (_req, _onToken, onCitations, onDone) => {
        onCitations([{ source: "notes.txt", snippet: "hello" }], {
          fallback: true,
          cited: false,
        });
        onDone();
        return () => {};
      },
    );

    const input = await renderAndWaitUntilReady();
    fireEvent.change(input, { target: { value: "Anything here?" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByText("Retrieved passages")).toBeInTheDocument();
  });

  it("does not send while an IME composition is in progress", async () => {
    const input = await renderAndWaitUntilReady();
    fireEvent.change(input, { target: { value: "こんにちは" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });

    expect(chatStream).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled();
    // Message stays in the input for the user to finish composing.
    expect(input).toHaveValue("こんにちは");
  });

  it("shows the reviewed manifest before anything is indexed", async () => {
    vi.mocked(open).mockResolvedValue("C:/Clients/Acme");
    vi.mocked(previewManifest).mockResolvedValue({
      files: [
        { path: "C:/Clients/Acme/scope.md", name: "scope.md", size: 120 },
        { path: "C:/Clients/Acme/invoice.csv", name: "invoice.csv", size: 80 },
      ],
      skipped: 3,
      truncated: false,
    });

    renderDetail();
    await screen.findByText("Local RAG ready");

    fireEvent.click(screen.getByRole("button", { name: /choose folder/i }));

    expect(await screen.findByText("2 files will be indexed")).toBeInTheDocument();
    expect(screen.getByText("scope.md")).toBeInTheDocument();
    expect(screen.getByText("invoice.csv")).toBeInTheDocument();
    expect(screen.getByText(/3 files skipped/)).toBeInTheDocument();
  });

  it("sends on Enter when not composing", async () => {
    vi.mocked(chatStream).mockImplementation(
      async (_req, _onToken, _onCitations, onDone) => {
        onDone();
        return () => {};
      },
    );

    const input = await renderAndWaitUntilReady();
    fireEvent.change(input, { target: { value: "Hello" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(chatStream).toHaveBeenCalledTimes(1));
  });
});

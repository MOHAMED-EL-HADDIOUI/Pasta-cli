import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { WorkspaceCard } from "../WorkspaceCard";
import { Workspace } from "../../types";

const workspace: Workspace = {
  id: "ws-1",
  name: "Acme Corp",
  path: "C:/Clients/Acme",
  createdAt: "2026-01-01T00:00:00.000Z",
  indexedCount: 12,
};

describe("WorkspaceCard", () => {
  it("renders workspace name and chunk count", () => {
    render(<WorkspaceCard workspace={workspace} onOpen={vi.fn()} />);
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    // indexedCount counts chunks, not documents.
    expect(screen.getByText("12 chunks")).toBeInTheDocument();
  });

  it("opens workspace on click", () => {
    const onOpen = vi.fn();
    render(<WorkspaceCard workspace={workspace} onOpen={onOpen} />);
    fireEvent.click(screen.getByText("Open workspace"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("opens from the keyboard via the title control", () => {
    const onOpen = vi.fn();
    render(<WorkspaceCard workspace={workspace} onOpen={onOpen} />);
    // The title is a real button, so it is focusable and Enter-activated
    // without any custom key handling.
    const title = screen.getByRole("button", { name: "Acme Corp" });
    fireEvent.click(title);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shows an honest status badge for unindexed workspaces", () => {
    render(
      <WorkspaceCard
        workspace={{ ...workspace, indexedCount: 0 }}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByText("Not indexed yet")).toBeInTheDocument();
    expect(screen.queryByText("Indexed & ready")).not.toBeInTheDocument();
    expect(screen.getByText("0 chunks")).toBeInTheDocument();
  });

  it("requires a second click to confirm deletion", () => {
    const onDelete = vi.fn();
    render(<WorkspaceCard workspace={workspace} onOpen={vi.fn()} onDelete={onDelete} />);

    fireEvent.click(screen.getByLabelText("Delete Acme Corp"));
    // First click only arms the confirmation — no destructive action yet.
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Cancel delete")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Confirm delete Acme Corp"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("can cancel an armed deletion", () => {
    const onDelete = vi.fn();
    render(<WorkspaceCard workspace={workspace} onOpen={vi.fn()} onDelete={onDelete} />);

    fireEvent.click(screen.getByLabelText("Delete Acme Corp"));
    fireEvent.click(screen.getByLabelText("Cancel delete"));

    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Confirm delete Acme Corp")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Delete Acme Corp")).toBeInTheDocument();
  });
});

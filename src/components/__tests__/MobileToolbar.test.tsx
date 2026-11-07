import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MobileToolbar } from "../MobileToolbar";

describe("MobileToolbar", () => {
  const baseProps = {
    manifest: null,
    localPath: "C:/Clients/Acme",
    onLocalPathChange: vi.fn(),
    onSelectFolder: vi.fn(),
    onIndex: vi.fn(),
    indexing: false,
    indexedCount: 5,
    draft: "",
    onDraftChange: vi.fn(),
    draftType: "proposal" as const,
    onDraftTypeChange: vi.fn(),
    onDraft: vi.fn(),
    drafting: false,
  };

  it("renders mobile navigation tabs", () => {
    render(<MobileToolbar {...baseProps} />);
    expect(screen.getByText("Chat")).toBeInTheDocument();
    expect(screen.getByText("Index")).toBeInTheDocument();
    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("opens Index drawer when clicking Index tab", () => {
    render(<MobileToolbar {...baseProps} />);
    fireEvent.click(screen.getByText("Index"));

    expect(screen.getByText("Index Client Files")).toBeInTheDocument();
    expect(screen.getByText("Choose folder")).toBeInTheDocument();
    expect(screen.getByText("Index folder")).toBeInTheDocument();
  });

  it("traps focus in the drawer and restores it after Escape", () => {
    render(<MobileToolbar {...baseProps} />);
    const indexTab = screen.getByRole("button", { name: "Index" });
    indexTab.focus();
    fireEvent.click(indexTab);

    const dialog = screen.getByRole("dialog", { name: "Index client files" });
    const closeButton = screen.getByRole("button", { name: "Close drawer" });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(indexTab).toHaveFocus();
    expect(dialog).not.toBeInTheDocument();
  });

  it("shows the reviewed manifest inside the mobile drawer", () => {
    render(
      <MobileToolbar
        {...baseProps}
        manifest={{
          files: [{ path: "/client/contract.md", name: "contract.md", size: 42 }],
          skipped: 0,
          truncated: false,
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Index" }));
    expect(screen.getByText("Review 1 files before indexing")).toBeInTheDocument();
    expect(screen.getByText("contract.md")).toBeInTheDocument();
  });

  it("opens Draft drawer when clicking Draft tab", () => {
    render(<MobileToolbar {...baseProps} />);
    fireEvent.click(screen.getByText("Draft"));

    expect(screen.getByText("Draft Document")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Paste client notes/i)).toBeInTheDocument();
    expect(screen.getByText("Draft document")).toBeInTheDocument();
  });

  it("triggers onIndex when Index folder button is pressed", () => {
    const onIndex = vi.fn();
    render(<MobileToolbar {...baseProps} onIndex={onIndex} />);
    fireEvent.click(screen.getByText("Index"));
    fireEvent.click(screen.getByText("Index folder"));

    expect(onIndex).toHaveBeenCalledTimes(1);
  });
});

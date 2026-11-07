import { useNavigate, useParams } from "react-router-dom";
import { WorkspaceDetail } from "../components/WorkspaceDetail";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { NotFound } from "./NotFound";

/**
 * The workspace view. It is deliberately *not* inside the site shell: the
 * chat needs the full height of the window, and the shell's own header
 * would stack on top of the workspace header the view already has. The
 * brand in that header goes home and the back arrow returns to the list,
 * so the trail is never a dead end.
 */
export function WorkspaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { workspaces } = useWorkspaces();

  const workspace = id ? workspaces.find((w) => w.id === id) : undefined;

  if (!workspace) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--surface-app)] text-[var(--ink)]">
        <NotFound
          title="That workspace is not here"
          body="It may have been deleted, or the link may be pointing at a workspace that never existed on this machine."
          backTo="/workspaces"
          backLabel="Back to your workspaces"
        />
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--surface-app)] text-[var(--ink)]">
      <WorkspaceDetail
        workspace={workspace}
        onBack={() => navigate("/workspaces")}
        onHome={() => navigate("/")}
      />
    </div>
  );
}

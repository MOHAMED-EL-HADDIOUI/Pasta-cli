import { useNavigate } from "react-router-dom";
import { WorkspaceList } from "../components/WorkspaceList";
import { usePageMeta } from "../components/site/usePageMeta";

/**
 * The workspace list, inside the site shell. The list keeps its own heading
 * and its own "new workspace" action; the shell adds the navigation, the
 * footer and the page metadata around it.
 */
export function WorkspaceListPage() {
  const navigate = useNavigate();

  usePageMeta(
    "Workspaces",
    "Each client gets their own indexed workspace — files in, answers out, nothing off this machine.",
  );

  return (
    <WorkspaceList onOpen={(workspace) => navigate(`/workspaces/${workspace.id}`)} />
  );
}

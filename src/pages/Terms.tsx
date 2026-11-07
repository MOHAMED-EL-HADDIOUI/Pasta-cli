import { TERMS } from "../content/legal";
import { LegalDocumentView } from "../components/site/LegalDocumentView";

export function Terms() {
  return <LegalDocumentView document={TERMS} />;
}

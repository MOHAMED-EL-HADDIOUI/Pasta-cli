import { ToastContainer } from "./ui/Toast";
import { useToast } from "../hooks/useToast";

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { toasts, toast, dismiss } = useToast();

  // Expose toast globally for imperative use from non-component code.
  (window as unknown as { __pastaToast?: typeof toast }).__pastaToast = toast;

  return (
    <>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </>
  );
}

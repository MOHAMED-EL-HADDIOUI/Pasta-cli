import { useState, useCallback, useEffect } from "react";

export interface Toast {
  id: string;
  title?: string;
  description?: string;
  variant?: "default" | "destructive" | "success";
}

type ToastListener = (toasts: Toast[]) => void;

const listeners = new Set<ToastListener>();
let toasts: Toast[] = [];

function emit() {
  listeners.forEach((fn) => fn(toasts));
}

export function toast(props: Omit<Toast, "id">): string {
  const id = crypto.randomUUID();
  const item: Toast = { ...props, id };
  toasts = [...toasts, item];
  emit();
  const dismissAfter = props.variant === "destructive" ? 8000 : 4000;
  setTimeout(() => {
    dismiss(id);
  }, dismissAfter);
  return id;
}

export function dismiss(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function useToast() {
  const [local, setLocal] = useState<Toast[]>(toasts);

  useEffect(() => {
    const fn = (t: Toast[]) => setLocal(t);
    listeners.add(fn);
    emit();
    return () => {
      listeners.delete(fn);
    };
  }, []);

  const add = useCallback((props: Omit<Toast, "id">) => toast(props), []);
  const remove = useCallback((id: string) => dismiss(id), []);

  return { toasts: local, toast: add, dismiss: remove };
}

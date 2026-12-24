"use client";

import { useCallback, useRef, useState } from "react";
import { ConfirmDialog, ConfirmTone } from "@/components/ConfirmDialog";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
};

export type PromptOptions = ConfirmOptions & {
  inputLabel?: string;
  inputPlaceholder?: string;
  defaultValue?: string;
  required?: boolean;
  suggestions?: string[];
};

type Pending = ConfirmOptions & {
  mode: "confirm" | "prompt";
  inputLabel?: string;
  inputPlaceholder?: string;
  defaultValue?: string;
  required?: boolean;
  suggestions?: string[];
  resolve: (value: boolean | string | null) => void;
};

export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingRef = useRef<Pending | null>(null);

  const close = useCallback((value: boolean | string | null) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setBusy(false);
    setPending(null);
    current?.resolve(value);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      const next: Pending = {
        ...options,
        mode: "confirm",
        resolve: (v) => resolve(Boolean(v)),
      };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      const next: Pending = {
        ...options,
        mode: "prompt",
        resolve: (v) => resolve(typeof v === "string" ? v : null),
      };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const dialog = (
    <ConfirmDialog
      open={!!pending}
      title={pending?.title || ""}
      description={pending?.description}
      confirmLabel={pending?.confirmLabel}
      cancelLabel={pending?.cancelLabel}
      tone={pending?.tone}
      busy={busy}
      input={
        pending?.mode === "prompt"
          ? {
              label: pending.inputLabel,
              placeholder: pending.inputPlaceholder,
              defaultValue: pending.defaultValue,
              required: pending.required ?? true,
            }
          : undefined
      }
      suggestions={pending?.suggestions}
      onCancel={() => close(pending?.mode === "prompt" ? null : false)}
      onConfirm={(value) => {
        if (pending?.mode === "prompt") close(value ?? "");
        else close(true);
      }}
    />
  );

  return { confirm, prompt, dialog, setConfirmBusy: setBusy };
}

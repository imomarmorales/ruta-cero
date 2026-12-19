"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";

type DispatchResult = { ok: boolean; message: string };

export const dispatchField = "mt-1 min-h-[44px] w-full rounded-xl border border-bosque/20 bg-white px-3 py-2 text-base text-bosque";

export function useDispatchForm(
  action: (form: FormData) => Promise<DispatchResult>,
  onSaved?: (form: HTMLFormElement) => void,
) {
  const command = useRef<string>(undefined);
  const [result, setResult] = useState<DispatchResult>();
  const [busy, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    values.set("requestId", (command.current ??= crypto.randomUUID()));
    setResult(undefined);
    startTransition(async () => {
      try {
        const saved = await action(values);
        setResult(saved);
        if (saved.ok) {
          command.current = undefined;
          onSaved?.(form);
        }
      } catch {
        setResult({ ok: false, message: "No se pudo comprobar el guardado. Puedes reintentar." });
      }
    });
  }

  return { busy, submit, result };
}

export function DispatchNotice({ result }: { result?: DispatchResult }) {
  if (!result) return null;
  return <p role={result.ok ? "status" : "alert"}
    className={`rounded-lg px-3 py-2 text-sm font-medium ${result.ok ? "bg-esmeralda/10 text-bosque" : "bg-peligro/10 text-peligro"}`}>
    {result.message}
  </p>;
}

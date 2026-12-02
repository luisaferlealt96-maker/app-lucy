"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/** Mensaje de error temporal (se oculta solo a los 6 s). */
export function useAvisoError() {
  const [mensaje, setMensaje] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const mostrarError = useCallback((msg: string, detalle?: unknown) => {
    if (detalle) console.error(msg, detalle);
    setMensaje(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMensaje(null), 6000);
  }, []);

  return { mensaje, mostrarError };
}

export function AvisoError({ mensaje }: { mensaje: string | null }) {
  if (!mensaje) return null;
  return (
    <div
      role="alert"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] rounded-xl px-4 py-2.5 flex items-center gap-2 shadow-lg"
      style={{ background: "#FFF0F0" }}
    >
      <X size={14} color="#c62828" strokeWidth={2.5} className="shrink-0" />
      <p className="text-sm font-semibold" style={{ color: "#c62828" }}>{mensaje}</p>
    </div>
  );
}

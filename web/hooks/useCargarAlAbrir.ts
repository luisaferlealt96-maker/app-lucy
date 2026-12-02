"use client";

import { useEffect } from "react";

/**
 * Ejecuta `accion` una vez al abrir la pantalla (y otra vez si `accion` cambia).
 * Corre después de que la pantalla ya se pintó, y se cancela si la pantalla
 * se cierra antes, así no se guarda estado de una pantalla que ya no existe.
 * Sirve para cargar datos o para leer algo del navegador (sessionStorage).
 */
export function useCargarAlAbrir(accion: () => unknown) {
  useEffect(() => {
    let vivo = true;
    Promise.resolve().then(() => {
      if (vivo) void accion();
    });
    return () => {
      vivo = false;
    };
  }, [accion]);
}

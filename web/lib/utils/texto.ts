/**
 * Los nombres que vienen de las órdenes médicas suelen estar todo en MAYÚSCULAS.
 * Si más de la mitad de las letras son mayúsculas, lo pasa a "Frase normal" solo para mostrarlo.
 */
export function tituloLegible(texto?: string | null): string {
  const t = (texto ?? "").trim();
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
  if (letras.length < 8) return t;
  const mayus = letras.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, "").length;
  if (mayus / letras.length < 0.6) return t;
  const bajo = t.toLowerCase();
  return bajo.charAt(0).toUpperCase() + bajo.slice(1);
}

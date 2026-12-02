const pad = (n: number) => String(n).padStart(2, "0");

/** Fecha local "YYYY-MM-DD" (no UTC: evita que una cita de la noche salte al día siguiente). */
export function fechaLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Hora local "HH:MM". */
export function horaLocal(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Une fecha y hora para guardar `fecha_hora`.
 * - fecha + hora → ese momento
 * - solo fecha → conserva la hora que ya tenía la cita (o 09:00 si no tenía)
 * - sin fecha → conserva la fecha que ya tenía y cambia solo la hora; si no había, null
 */
export function combinarFechaHora(
  fecha: string,
  hora: string,
  actualIso?: string | null,
): string | null {
  const actual = actualIso ? new Date(actualIso) : null;
  const f = fecha || (actual ? fechaLocal(actual) : "");
  if (!f) return null;
  const h = hora || (actual ? horaLocal(actual) : "09:00");
  const d = new Date(`${f}T${h}`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatFechaHora(iso: string) {
  const d = new Date(iso);
  const fecha = d.toLocaleDateString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const hora = d.toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return { fecha: fecha.replace(".", ""), hora };
}

export function formatFechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function esFuturo(iso: string) {
  return new Date(iso) > new Date();
}

export function calcularEdad(fechaNacimiento: string) {
  const hoy = new Date();
  const nac = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad;
}

/** Compara textos ignorando mayúsculas, tildes y espacios (para no repetir "Oftalmologia" / "Oftalmología"). */
export function mismoTexto(a?: string | null, b?: string | null): boolean {
  const n = (t?: string | null) =>
    (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return !!a && !!b && n(a) === n(b);
}

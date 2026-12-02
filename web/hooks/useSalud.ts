"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { MiembroFamilia, Cita, Medicamento, Examen } from "@/lib/supabase/types";
import { fechaLocal } from "@/lib/utils/fecha";

/**
 * Carga datos al abrir la pantalla y permite recargarlos con `refresh`.
 * `cargar` solo trae los datos; `aplicar` los guarda en el estado (siempre después de esperar,
 * nunca de forma síncrona dentro del efecto).
 */
function useCarga<T>(cargar: () => Promise<T>, aplicar: (datos: T) => void): () => Promise<void> {
  const refresh = useCallback(async () => { aplicar(await cargar()); }, [cargar, aplicar]);
  useEffect(() => {
    let vivo = true;
    cargar().then(datos => { if (vivo) aplicar(datos); });
    return () => { vivo = false; };
  }, [cargar, aplicar]);
  return refresh;
}

export function calcularEdad(fechaNacimiento: string | null): number | null {
  if (!fechaNacimiento) return null;
  const hoy = new Date();
  const nac = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad;
}

export function useMiembros() {
  const [miembros, setMiembros] = useState<MiembroFamilia[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("miembros_familia")
      .select("*")
      .eq("activo", true)
      .order("created_at");
    return data ?? [];
  }, []);
  const aplicar = useCallback((data: MiembroFamilia[]) => { setMiembros(data); setLoading(false); }, []);

  const refresh = useCarga(cargar, aplicar);
  return { miembros, loading, refresh };
}

export function useCitasProximas(limit = 5) {
  const [citas, setCitas] = useState<Cita[]>([]);
  const [porAgendar, setPorAgendar] = useState(0);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from("citas")
        .select("*, paciente:paciente_id(*), acompanante:acompanante_id(*)")
        .gte("fecha_hora", new Date().toISOString())
        .eq("estado", "pendiente")
        .order("fecha_hora")
        .limit(limit),
      supabase.from("citas").select("id", { count: "exact", head: true }).eq("estado", "por_agendar"),
    ]);
    return { citas: (data ?? []) as Cita[], porAgendar: count ?? 0 };
  }, [limit]);
  const aplicar = useCallback((r: { citas: Cita[]; porAgendar: number }) => {
    setCitas(r.citas); setPorAgendar(r.porAgendar); setLoading(false);
  }, []);

  const refresh = useCarga(cargar, aplicar);
  return { citas, porAgendar, loading, refresh };
}

export function useCitasMiembro(miembroId: string) {
  const [citas, setCitas] = useState<Cita[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("citas")
      .select("*, paciente:paciente_id(*), acompanante:acompanante_id(*)")
      .eq("paciente_id", miembroId)
      .order("fecha_hora", { ascending: false });
    return (data ?? []) as Cita[];
  }, [miembroId]);
  const aplicar = useCallback((data: Cita[]) => { setCitas(data); setLoading(false); }, []);

  const refresh = useCarga(cargar, aplicar);
  return { citas, loading, refresh };
}

export function useMedicamentosMiembro(miembroId: string) {
  const [medicamentos, setMedicamentos] = useState<Medicamento[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("medicamentos")
      .select("*")
      .eq("paciente_id", miembroId)
      .order("activo", { ascending: false })
      .order("nombre");
    return (data ?? []) as Medicamento[];
  }, [miembroId]);
  const aplicar = useCallback((data: Medicamento[]) => { setMedicamentos(data); setLoading(false); }, []);

  const refresh = useCarga(cargar, aplicar);
  return { medicamentos, loading, refresh };
}

export function useAbuelaData() {
  const [abuelaId, setAbuelaId] = useState<string | null>(null);
  const [abuela, setAbuela] = useState<MiembroFamilia | null>(null);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [medicamentos, setMedicamentos] = useState<Medicamento[]>([]);
  const [examenes, setExamenes] = useState<Examen[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const { data: abuelaData } = await supabase
      .from("miembros_familia")
      .select("*")
      .eq("rol", "abuela")
      .single();
    if (!abuelaData) return null;

    const [{ data: c }, { data: m }, { data: e }] = await Promise.all([
      supabase
        .from("citas")
        .select("*, paciente:paciente_id(*), acompanante:acompanante_id(*)")
        .eq("paciente_id", abuelaData.id)
        .or("estado.eq.por_agendar,estado.eq.pendiente,estado.eq.completada")
        .order("fecha_hora", { ascending: true, nullsFirst: true })
        .limit(40),
      supabase
        .from("medicamentos")
        .select("*, entregas_medicamento(*)")
        .eq("paciente_id", abuelaData.id)
        .order("activo", { ascending: false })
        .order("nombre"),
      supabase
        .from("examenes")
        .select("*")
        .eq("paciente_id", abuelaData.id)
        .order("fecha_solicitud", { ascending: true, nullsFirst: true })
        .limit(50),
    ]);
    return {
      abuela: abuelaData as MiembroFamilia,
      citas: (c ?? []) as Cita[],
      medicamentos: (m ?? []) as Medicamento[],
      examenes: (e ?? []) as Examen[],
    };
  }, []);
  const aplicar = useCallback((r: Awaited<ReturnType<typeof cargar>>) => {
    if (r) {
      setAbuelaId(r.abuela.id);
      setAbuela(r.abuela);
      setCitas(r.citas);
      setMedicamentos(r.medicamentos);
      setExamenes(r.examenes);
    }
    setLoading(false);
  }, []);

  const refresh = useCarga(cargar, aplicar);

  const marcarEntregaReclamada = useCallback(async (entregaId: string) => {
    const supabase = createClient();
    const hoy = fechaLocal();
    await supabase
      .from("entregas_medicamento")
      .update({ estado: "reclamada", fecha_reclamada: hoy })
      .eq("id", entregaId);
    // Actualizar estado local sin refetch completo
    setMedicamentos(prev => prev.map(med => ({
      ...med,
      entregas_medicamento: med.entregas_medicamento?.map(e =>
        e.id === entregaId
          ? { ...e, estado: "reclamada" as const, fecha_reclamada: hoy }
          : e
      ),
    })));
  }, []);

  return { abuelaId, abuela, citas, medicamentos, examenes, loading, refresh, marcarEntregaReclamada };
}

export function useExamenesMiembro(miembroId: string) {
  const [examenes, setExamenes] = useState<Examen[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("examenes")
      .select("*")
      .eq("paciente_id", miembroId)
      .order("fecha_solicitud", { ascending: false });
    return (data ?? []) as Examen[];
  }, [miembroId]);
  const aplicar = useCallback((data: Examen[]) => { setExamenes(data); setLoading(false); }, []);

  const refresh = useCarga(cargar, aplicar);
  return { examenes, loading, refresh };
}

"use client";

import { AvisoError, useAvisoError } from "@/components/ui/aviso-error";
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft, FlaskConical, Check, Calendar, Clock, MapPin,
  ExternalLink, FileText, Upload, Shield, X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMiembros } from "@/hooks/useSalud";
import { createClient } from "@/lib/supabase/client";
import { uploadDocumentoMedico } from "@/lib/supabase/storage";
import type { TipoAutorizacion } from "@/lib/supabase/types";

const ESPECIALIDADES = [
  "Cardiología", "Neurología", "Odontología", "Oftalmología",
  "Ortopedia", "Dermatología", "Ginecología", "Urología",
  "Neumología", "Gastroenterología", "Endocrinología", "Medicina general", "Otra",
];

function vencimientoTexto(fechaOrden: string, vigenciaDias = 120) {
  const venc = new Date(fechaOrden + "T12:00:00");
  venc.setDate(venc.getDate() + vigenciaDias);
  const dias = Math.ceil((venc.getTime() - Date.now()) / 86400000);
  const fechaStr = venc.toLocaleDateString("es-CO", { day: "numeric", month: "long" });
  if (dias <= 0)  return { txt: "Esta orden ya venció", color: "#c62828" };
  if (dias <= 15) return { txt: `🔴 Vence en ${dias}d (${fechaStr}) — ¡urgente!`, color: "#c62828" };
  if (dias <= 30) return { txt: `⚠️ Vence en ${dias}d (${fechaStr})`, color: "#e65100" };
  return { txt: `Vence en ${dias}d (${fechaStr})`, color: "#2e7d32" };
}

const TIPO_AUTH_MAP: Record<string, TipoAutorizacion> = {
  laboratorio: "laboratorio",
  examen: "examen",
  procedimiento: "procedimiento",
};

type AuthForm = {
  fecha_orden: string;
  vigencia_dias: string;
  estado: "sin_gestionar" | "en_tramite";
  fecha_envio_eps: string;
  notas: string;
};

function NuevoExamenContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { miembros } = useMiembros();

  const [tieneFecha, setTieneFecha] = useState(true);
  const [form, setForm] = useState({
    paciente_id: params.get("paciente") ?? "",
    nombre: "",
    tipo: "examen" as "laboratorio" | "examen" | "procedimiento",
    especialidad: "",
    lugar: "",
    nombre_prestador: "",
    telefono_prestador: "",
    fecha_solicitud: "",
    hora: "",
    acompanante_id: "",
    notas: "",
    fecha_limite: "",
  });
  const [archivoOrden, setArchivoOrden] = useState<File | null>(null);
  const [otraEsp, setOtraEsp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const { mensaje: avisoError, mostrarError } = useAvisoError();

  // Autorización EPS
  const [necesitaAuth, setNecesitaAuth] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authForm, setAuthForm] = useState<AuthForm>({
    fecha_orden: "",
    vigencia_dias: "120",
    estado: "sin_gestionar",
    fecha_envio_eps: "",
    notas: "",
  });
  const [authConfirmada, setAuthConfirmada] = useState(false);

  // Si no vino paciente por URL, se asigna a Mamita Lucy apenas cargan los miembros
  if (!form.paciente_id && miembros.length > 0) {
    const abuela = miembros.find(m => m.rol === "abuela");
    if (abuela) setForm(f => ({ ...f, paciente_id: abuela.id }));
  }

  const set = (k: string, v: string | null) => setForm(f => ({ ...f, [k]: v ?? "" }));
  const setAuth = (k: keyof AuthForm, v: string) =>
    setAuthForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.paciente_id || !form.nombre) return;
    if (tieneFecha && !form.fecha_solicitud) return;
    setSaving(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const userId = user?.id ?? null;

    const { data: inserted, error: insertError } = await supabase.from("examenes").insert({
      paciente_id: form.paciente_id,
      nombre: form.nombre,
      tipo: form.tipo,
      especialidad: form.especialidad || null,
      lugar: form.lugar || null,
      nombre_prestador: form.nombre_prestador.trim() || null,
      telefono_prestador: form.telefono_prestador.trim() || null,
      fecha_solicitud: tieneFecha ? form.fecha_solicitud : null,
      hora: tieneFecha && form.hora ? form.hora : null,
      acompanante_id: form.acompanante_id || null,
      notas: form.notas || null,
      fecha_limite: tieneFecha ? null : (form.fecha_limite || null),
      estado: "pendiente",
      created_by: userId,
    }).select("id").single();

    if (insertError || !inserted?.id) {
      setSaving(false);
      mostrarError("No se pudo guardar el examen. Revisa tu conexión e inténtalo de nuevo.", insertError);
      return;
    }

    if (inserted?.id && archivoOrden) {
      const path = await uploadDocumentoMedico(archivoOrden, inserted.id, "orden");
      if (path) {
        await supabase.from("examenes").update({ archivo_orden_url: path }).eq("id", inserted.id);
      }
    }

    // Crear autorización vinculada si aplica
    if (inserted?.id && necesitaAuth && authConfirmada && authForm.fecha_orden) {
      await supabase.from("autorizaciones_eps").insert({
        paciente_id: form.paciente_id,
        descripcion: form.nombre,
        tipo: TIPO_AUTH_MAP[form.tipo] ?? "examen",
        fecha_orden: authForm.fecha_orden,
        vigencia_dias: parseInt(authForm.vigencia_dias) || 120,
        estado: authForm.estado,
        fecha_envio_eps: authForm.fecha_envio_eps || null,
        notas: authForm.notas || null,
        examen_id: inserted.id,
        created_by: userId,
      });
    }

    // Con fecha, hora y lugar: aviso de procedimiento nuevo. Sin fecha: aviso de "pendiente por agendar"
    if (inserted?.id && tieneFecha && form.lugar && form.hora) {
      supabase.functions.invoke("notificar-citas", {
        body: { tipo: "nueva_cita", examen_id: inserted.id },
      }).catch(() => {});
    } else if (inserted?.id && !tieneFecha) {
      supabase.functions.invoke("notificar-citas", {
        body: { tipo: "por_agendar", examen_id: inserted.id },
      }).catch(() => {});
    }

    setSaving(false);
    setDone(true);
    setTimeout(() => router.back(), 1200);
  };

  const confirmarAuth = () => {
    if (!authForm.fecha_orden) return;
    setAuthConfirmada(true);
    setShowAuthModal(false);
  };

  const valido = form.paciente_id && form.nombre && !!form.especialidad &&
    (tieneFecha ? !!form.fecha_solicitud && !!form.lugar : true);

  const TIPOS = [
    { value: "laboratorio",   label: "🧪 Laboratorio",        desc: "Sangre, orina, biopsias..." },
    { value: "examen",        label: "🔬 Examen diagnóstico",  desc: "Rayos X, eco, resonancia..." },
    { value: "procedimiento", label: "⚕️ Procedimiento",       desc: "Cirugías, infiltraciones..." },
  ];

  const venc = authForm.fecha_orden ? vencimientoTexto(authForm.fecha_orden, parseInt(authForm.vigencia_dias) || 120) : null;

  return (
    <div className="min-h-dvh bg-background pb-32 max-w-md md:max-w-xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-pillar-salud px-4 pt-12 pb-5"
      >
        <button onClick={() => router.back()} className="flex items-center gap-1.5 mb-4">
          <ArrowLeft size={18} color="#C0546A" strokeWidth={2.5} />
          <span className="text-sm font-semibold" style={{ color: "#C0546A" }}>Salud</span>
        </button>
        <div className="flex items-center gap-3">
          <FlaskConical size={20} color="#C0546A" strokeWidth={2.5} />
          <div>
            <h1 className="text-xl font-extrabold text-foreground">Nuevo examen / laboratorio</h1>
            <p className="text-xs font-medium" style={{ color: "#C0546A" }}>para Mamita Lucy 👵</p>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="px-4 pt-5 flex flex-col gap-4"
      >
        {/* Toggle ¿Tiene fecha? */}
        <div className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3">
          <p className="text-sm font-bold text-foreground">¿Ya tiene fecha programada?</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTieneFecha(true)}
              className="flex items-center justify-center gap-2 h-12 rounded-xl font-semibold text-sm transition-all"
              style={tieneFecha
                ? { background: "#F2C5CE", color: "#C0546A", border: "2px solid #C0546A" }
                : { background: "transparent", color: "var(--muted-foreground)", border: "1.5px solid var(--border)" }}
            >
              <Calendar size={15} strokeWidth={2.5} />
              Sí, ya la tengo
            </button>
            <button
              type="button"
              onClick={() => setTieneFecha(false)}
              className="flex items-center justify-center gap-2 h-12 rounded-xl font-semibold text-sm transition-all"
              style={!tieneFecha
                ? { background: "#FFF3E0", color: "#e65100", border: "2px solid #e65100" }
                : { background: "transparent", color: "var(--muted-foreground)", border: "1.5px solid var(--border)" }}
            >
              <Clock size={15} strokeWidth={2.5} />
              Pendiente por agendar
            </button>
          </div>
          {!tieneFecha && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-xs leading-relaxed rounded-xl px-3 py-2.5"
              style={{ background: "#FFF3E0", color: "#e65100" }}
            >
              El examen quedará registrado como <strong>pendiente por agendar</strong>. Puedes agregar la fecha cuando la tengas.
            </motion.p>
          )}
        </div>

        {/* Tipo */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Tipo</label>
          <div className="grid grid-cols-1 gap-2">
            {TIPOS.map(t => (
              <button
                key={t.value}
                onClick={() => set("tipo", t.value)}
                className={`rounded-xl p-3 text-left border-2 transition-all ${
                  form.tipo === t.value ? "border-primary bg-accent" : "border-border bg-card"
                }`}
              >
                <p className="text-sm font-bold text-foreground">{t.label}</p>
                <p className="text-xs text-muted-foreground">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Nombre */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Nombre del examen / procedimiento</label>
          <Input
            placeholder="Ej: Hemograma, Ecografía abdominal, Radiografía de rodilla"
            value={form.nombre}
            onChange={e => set("nombre", e.target.value)}
            className="rounded-xl border-border bg-card h-12"
          />
        </div>

        {/* Especialidad */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Especialidad</label>
          <Select
            value={otraEsp ? "Otra" : (form.especialidad ?? "")}
            onValueChange={v => {
              if (v === "Otra") { setOtraEsp(true); set("especialidad", ""); }
              else { setOtraEsp(false); set("especialidad", v); }
            }}
          >
            <SelectTrigger className="rounded-xl border-border bg-card h-12">
              <SelectValue placeholder="Especialidad médica" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Sin especialidad</SelectItem>
              {ESPECIALIDADES.map(e => (
                <SelectItem key={e} value={e}>{e}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AnimatePresence>
            {otraEsp && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <Input
                  autoFocus
                  placeholder="Ej: Reumatología, Genética, Hematología…"
                  value={form.especialidad}
                  onChange={e => set("especialidad", e.target.value)}
                  className="rounded-xl border-border bg-card h-12 mt-1"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Prestador: con quién se agenda (visible con o sin fecha) */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">¿Con quién se agenda? (opcional)</label>
          <Input
            placeholder="Prestador: Ej: Laboratorio Cafam"
            value={form.nombre_prestador}
            onChange={e => set("nombre_prestador", e.target.value)}
            className="rounded-xl border-border bg-card h-12"
          />
          <Input
            type="tel"
            placeholder="Teléfono para agendar"
            value={form.telefono_prestador}
            onChange={e => set("telefono_prestador", e.target.value)}
            className="rounded-xl border-border bg-card h-11 text-sm"
          />
        </div>
        {/* Plazo para pedir el examen (solo si aún no tiene fecha) */}
        {!tieneFecha && (
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-foreground uppercase tracking-wide">Plazo para agendarlo (opcional)</label>
            <p className="text-xs text-muted-foreground -mt-0.5">Hasta qué día hay tiempo de pedir la cita (por ejemplo, cuando vence la orden).</p>
            <DatePicker
              value={form.fecha_limite}
              onChange={val => set("fecha_limite", val)}
              className="rounded-xl border-border bg-card"
            />
          </div>
        )}

        {/* Fecha + Ubicación (solo si tiene fecha programada) */}
        <AnimatePresence>
          {tieneFecha && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-4 overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wide">Fecha</label>
                  <DatePicker
                    value={form.fecha_solicitud}
                    onChange={val => set("fecha_solicitud", val)}
                    className="rounded-xl border-border bg-card"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wide">Hora</label>
                  <Input
                    type="time"
                    value={form.hora}
                    onChange={e => set("hora", e.target.value)}
                    className="rounded-xl border-border bg-card h-12"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-foreground uppercase tracking-wide">Ubicación</label>
                <div className="relative">
                  <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Ej: Clínica del Country, laboratorio piso 2"
                    value={form.lugar}
                    onChange={e => set("lugar", e.target.value)}
                    className="rounded-xl border-border bg-card h-12 pl-9 pr-28"
                  />
                  {form.lugar && (
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(form.lugar)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg"
                      style={{ background: "#E8F5E9", color: "#2e7d32" }}
                    >
                      <ExternalLink size={11} />
                      Ver en Maps
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Orden médica */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Orden médica en PDF (opcional)</label>
          <label className="flex items-center gap-3 rounded-xl border-2 border-dashed border-border bg-card px-4 py-3.5 cursor-pointer hover:border-primary transition-colors"
            style={archivoOrden ? { borderColor: "#9B8EC4", background: "#F5F3FF" } : {}}>
            <input type="file" accept=".pdf,application/pdf" className="hidden"
              onChange={e => setArchivoOrden(e.target.files?.[0] ?? null)} />
            {archivoOrden ? (
              <>
                <FileText size={18} color="#9B8EC4" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: "#9B8EC4" }}>{archivoOrden.name}</p>
                  <p className="text-xs text-muted-foreground">{(archivoOrden.size / 1024).toFixed(0)} KB · PDF</p>
                </div>
                <button type="button" onClick={e => { e.preventDefault(); setArchivoOrden(null); }}
                  className="text-xs text-muted-foreground hover:text-foreground underline">Quitar</button>
              </>
            ) : (
              <>
                <Upload size={18} className="text-muted-foreground" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Subir orden médica</p>
                  <p className="text-xs text-muted-foreground">Solo PDF · máx. 10 MB</p>
                </div>
              </>
            )}
          </label>
        </div>

        {/* Acompañante */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Acompañante (opcional)</label>
          <Select
            value={form.acompanante_id || "none"}
            onValueChange={v => set("acompanante_id", v === "none" ? "" : v)}
          >
            <SelectTrigger className="rounded-xl border-border bg-card h-12">
              {(() => {
                const acompanantes = miembros.filter(m => m.rol !== "abuela");
                const m = form.acompanante_id ? acompanantes.find(x => x.id === form.acompanante_id) : null;
                return (
                  <span className={`flex-1 text-left text-sm truncate${m ? "" : " text-muted-foreground"}`}>
                    {m ? `${m.emoji ?? ""} ${m.nombre}`.trim() : "Sin acompañante asignado"}
                  </span>
                );
              })()}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin acompañante</SelectItem>
              {miembros.filter(m => m.rol !== "abuela").map(m => (
                <SelectItem key={m.id} value={m.id}>{m.emoji} {m.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Notas */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-foreground uppercase tracking-wide">Notas (opcional)</label>
          <Textarea
            placeholder={tieneFecha
              ? "Instrucciones, preparación, observaciones..."
              : "Por qué falta agendarlo, qué se necesita antes, instrucciones..."}
            value={form.notas}
            onChange={e => set("notas", e.target.value)}
            className="rounded-xl border-border bg-card resize-none"
            rows={3}
          />
        </div>

        {/* ── Autorización EPS ── */}
        <div
          className="rounded-2xl border-2 bg-card p-4 flex flex-col gap-3"
          style={{ borderColor: necesitaAuth ? "#C0546A" : "var(--border)" }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield size={16} color="#C0546A" strokeWidth={2.5} />
              <p className="text-sm font-bold text-foreground">¿Necesita autorización de la EPS?</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setNecesitaAuth(false); setAuthConfirmada(false); }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                style={!necesitaAuth
                  ? { background: "#F2C5CE", color: "#C0546A" }
                  : { background: "transparent", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}
              >
                No
              </button>
              <button
                type="button"
                onClick={() => { setNecesitaAuth(true); setShowAuthModal(true); }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                style={necesitaAuth
                  ? { background: "#C0546A", color: "#fff" }
                  : { background: "transparent", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}
              >
                Sí
              </button>
            </div>
          </div>

          <AnimatePresence>
            {necesitaAuth && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                {authConfirmada ? (
                  <div className="flex items-center justify-between rounded-xl px-3 py-2.5"
                    style={{ background: "#E8F5E9" }}>
                    <div className="flex items-center gap-2">
                      <Check size={14} color="#2e7d32" strokeWidth={2.5} />
                      <p className="text-xs font-semibold" style={{ color: "#2e7d32" }}>
                        Autorización lista — se crea junto con el examen
                      </p>
                    </div>
                    <button type="button" onClick={() => setShowAuthModal(true)}
                      className="text-xs font-bold underline ml-2 shrink-0" style={{ color: "#2e7d32" }}>
                      Editar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-left transition-all active:scale-[0.98]"
                    style={{ background: "#FDF2F4", color: "#C0546A", border: "1.5px dashed #C0546A" }}
                  >
                    Tocar aquí para completar los datos de la autorización →
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Botón guardar */}
        <AvisoError mensaje={avisoError} />
        <button
          onClick={handleSave}
          disabled={!valido || saving || done}
          className="w-full h-14 rounded-2xl font-bold text-base transition-all active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2"
          style={{
            background: done ? "#22c55e" : tieneFecha ? "#9B8EC4" : "#e65100",
            color: "#fff",
          }}
        >
          {done ? (
            <><Check size={20} strokeWidth={2.5} /> Guardado</>
          ) : saving ? "Guardando..." : tieneFecha ? (
            <><FlaskConical size={18} /> Guardar examen</>
          ) : (
            <><Clock size={18} /> Guardar como pendiente</>
          )}
        </button>
      </motion.div>

      {/* ── Modal autorización EPS (bottom sheet) ── */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onClick={e => { if (e.target === e.currentTarget) setShowAuthModal(false); }}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="w-full max-w-md md:max-w-xl mx-auto bg-background rounded-t-3xl md:rounded-3xl px-4 pt-4 pb-10 md:pb-6 flex flex-col gap-4"
              style={{ maxHeight: "90dvh", overflowY: "auto" }}
            >
              {/* Handle */}
              <div className="w-10 h-1 rounded-full bg-border mx-auto mb-1" />

              {/* Cabecera */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield size={18} color="#C0546A" strokeWidth={2.5} />
                  <h2 className="text-base font-extrabold text-foreground">Datos de la autorización</h2>
                </div>
                <button type="button" onClick={() => setShowAuthModal(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: "var(--secondary)" }}>
                  <X size={16} className="text-muted-foreground" />
                </button>
              </div>

              {/* Qué se autoriza */}
              {form.nombre && (
                <div className="rounded-xl px-3 py-2.5 flex items-center gap-2"
                  style={{ background: "#F5F3FF" }}>
                  <Shield size={13} color="#9B8EC4" />
                  <p className="text-xs font-semibold" style={{ color: "#9B8EC4" }}>
                    Para: {form.nombre}
                  </p>
                </div>
              )}

              {/* Fecha de la orden */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-foreground uppercase tracking-wide">Fecha de la orden médica</label>
                <p className="text-xs text-muted-foreground -mt-0.5">El día que el médico escribió la orden.</p>
                <DatePicker
                  value={authForm.fecha_orden}
                  onChange={val => setAuth("fecha_orden", val)}
                  className="rounded-xl border-border bg-card"
                />
                {venc && (
                  <p className="text-xs font-semibold" style={{ color: venc.color }}>{venc.txt}</p>
                )}
              </div>

              {/* Vigencia */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-foreground">Vigencia de la orden (días)</label>
                <p className="text-xs text-muted-foreground -mt-0.5">Cuántos días tiene de validez según la orden. Lo más común es 120 días.</p>
                <Input
                  type="number"
                  min="1"
                  max="365"
                  value={authForm.vigencia_dias}
                  onChange={e => setAuth("vigencia_dias", e.target.value)}
                  className="rounded-xl border-border bg-card h-12"
                />
              </div>

              {/* Estado */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wide text-foreground">¿En qué punto está?</label>
                {[
                  { value: "sin_gestionar", label: "Tengo la orden pero aún no la envié a la EPS" },
                  { value: "en_tramite",    label: "Ya la envié al módulo de autorizaciones de la EPS" },
                ].map(opt => (
                  <button key={opt.value} type="button"
                    onClick={() => setAuth("estado", opt.value)}
                    className="text-left rounded-xl border-2 px-3 py-2.5 text-sm transition-all"
                    style={authForm.estado === opt.value
                      ? { borderColor: "#C0546A", background: "#FDF2F4", color: "#C0546A", fontWeight: 600 }
                      : { borderColor: "var(--border)", color: "var(--foreground)" }}>
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className={`overflow-hidden transition-all duration-300 -mx-1 px-1 ${authForm.estado === "en_tramite" ? "max-h-28 opacity-100" : "max-h-0 opacity-0 pointer-events-none"}`}>
                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="text-xs font-bold uppercase tracking-wide text-foreground">Fecha en que la enviaste</label>
                  <DatePicker
                    value={authForm.fecha_envio_eps}
                    onChange={val => setAuth("fecha_envio_eps", val)}
                    className="rounded-xl border-border bg-card"
                  />
                </div>
              </div>

              {/* Notas */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-foreground">Notas (opcional)</label>
                <textarea
                  placeholder="Número de radicado, médico que firmó, observaciones..."
                  value={authForm.notas}
                  onChange={e => setAuth("notas", e.target.value)}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm resize-none outline-none focus:ring-2 focus:ring-ring"
                  rows={3}
                />
              </div>

              <button
                type="button"
                onClick={confirmarAuth}
                disabled={!authForm.fecha_orden}
                className="w-full h-13 rounded-2xl font-bold text-sm text-white transition-all active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ background: "#C0546A" }}
              >
                <Shield size={16} />
                Listo, agregar autorización
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function NuevoExamenPage() {
  return (
    <Suspense>
      <NuevoExamenContent />
    </Suspense>
  );
}

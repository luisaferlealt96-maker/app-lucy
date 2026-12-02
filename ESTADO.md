# ESTADO — App Familiar Lucy

**Última actualización:** 2026-10-24
**Fase actual:** Pilar de Salud COMPLETO — app en uso
**Lo siguiente:** Cuando se retome, Finanzas o Administrativo (sin prioridad definida aún)

---

## La App

**Nombre:** App Familiar Lucy
**Tipo:** App personal de uso familiar — sin venta, sin Hotmart
**Usuarios:** Luisa (admin), Mamá, 3 tíos, Abuela Rosa (75 años, vista especial)
**Promesa:** "Todo lo importante de la familia en un solo lugar — salud, plata y casa — para que nadie olvide nada."

---

## Decisión de alcance

Finanzas y Administrativo están pausados indefinidamente. Solo Salud está activo.
Los ítems de navegación de Finanzas y Administrativo fueron ocultados del sidebar y bottom nav hasta que se construyan.

---

## Constitución del Producto

**Primera victoria:** Abuela Rosa abre la app, ve su próxima cita médica, y el día antes le llega un recordatorio.

**3 pilares (solo Salud activo):**
1. **Salud** ✅ — citas + medicamentos + exámenes/procedimientos + autorizaciones EPS
2. **Finanzas** ⏸ — pausado
3. **Administrativo** ⏸ — pausado

**Roles:**
- Admin (Luisa): ve y controla todo, gestiona miembros desde Configuración
- Familia (mamá + 3 tíos): ven todo y colaboran
- Abuela: pantalla especial `/abuela`, solo SUS citas y medicamentos, letra grande

---

## Decisiones Técnicas

- **Framework:** Next.js 16 App Router (`proxy.ts` en vez de `middleware.ts`)
- **Base de datos:** Supabase PostgreSQL con RLS
- **Auth:** Supabase Auth, email/password — cuentas familiares
- **Recordatorios:** WhatsApp via Meta API (Edge Function `notificar-citas`)
- **Deploy:** Vercel
- **Stack:** Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui + Motion + Lucide + Supabase
- **Abuela:** route group `(abuela)` → URL `/abuela`

---

## Dirección de Arte

| Token | Valor |
|---|---|
| Modo | Claro (light-first) |
| Tipografía | Nunito |
| Fondo | `#FAFAF8` |
| Marca | `#9B8EC4` (lavanda) |
| Salud | `#F2C5CE` / `#C0546A` (rosa) |
| Texto | `#2A2826` |

---

## Lo que está construido y funciona

### Pilar de Salud (`/salud`)
- Kanban de citas: Por agendar → Próximas → Completadas (drag & drop)
- Kanban de exámenes: Sin fecha → Programados → Realizado
- Tabs: Citas · Medicamentos · Procedimientos · Autorizaciones EPS
- Vistas: Columnas y Calendario
- Badge de autorización EPS en tarjeta kanban cuando está aprobada

### Detalle de Cita (`/salud/cita/[id]`)
- Info completa + orden médica (PDF)
- Nota de voz (audio)
- Nota post-cita editable
- Número de autorización EPS vinculada
- Editar datos · Eliminar · Enviar recordatorio WhatsApp

### Detalle de Examen/Procedimiento (`/salud/examen/[id]`)
- Orden médica + resultado (PDFs)
- Cambio de estado (Pendiente / Realizado)
- `fecha_realizacion` guarda cuándo se realizó → dispara recordatorio de resultado a los 5 días
- Número de autorización EPS vinculada
- Editar · Eliminar

### Detalle de Medicamento (`/salud/medicamento/[id]`)
- Fórmula médica (PDF)
- Entregas con fechas y marcar como reclamadas
- Horarios de toma en chips
- Editar · Eliminar

### Detalle de Autorización EPS (`/salud/autorizacion/[id]`)
- Estado: sin gestionar / en trámite / autorizada
- Número de autorización destacado cuando existe
- Barra de vigencia según `vigencia_dias` de cada orden (editable, por defecto 120)
- Editar · Eliminar

### Plazos (`fecha_limite`)
- Citas, exámenes/procedimientos y medicamentos tienen plazo opcional (migración 003)
- Se captura al crear (citas/exámenes solo si están por agendar) y al editar
- Badge verde (>30d) / naranja (≤30d) / rojo (≤7d o vencido) en tarjetas y detalle; helper en `lib/utils/limite.ts`

### Personas de apoyo (`miembros_familia.apoyos`, migración 004)
- Configuración → editar miembro → "Quién le ayuda a estar pendiente"
- Edge Function: si el miembro es acompañante o creó la orden, sus apoyos reciben también los avisos (recordatorio de cita, reporte post-cita, autorizaciones, resultados)

### Creación
- Nueva cita (`/salud/nueva-cita`)
- Nuevo medicamento (`/salud/nuevo-medicamento`)
- Nuevo examen (`/salud/nuevo-examen`) — ubicación obligatoria solo cuando hay fecha

### Notificaciones automáticas (Edge Function)
- Recordatorio 24h antes de cita → WhatsApp a todos los miembros activos
- Alerta de autorización por vencer (< 30 días) y en trámite > 5 días hábiles
- Recordatorio de resultado de examen a los 5 días desde `fecha_realizacion`

### Vista Abuela (`/abuela`)
- Solo citas y medicamentos de Abuela Rosa
- Letra grande (24-32px), interfaz simplificada

### Configuración (`/configuracion`)
- Mi perfil: emoji, nombre, WhatsApp, rol, activo/inactivo
- Lista de todos los miembros con edición
- Agregar nuevo miembro
- El sidebar muestra el emoji y nombre real del usuario logueado

---

## Estructura clave del proyecto

```
web/
├── proxy.ts                          ← Auth guard (Next.js 16)
├── app/
│   ├── (app)/
│   │   ├── inicio/page.tsx           ✅
│   │   ├── salud/
│   │   │   ├── page.tsx              ✅ Kanban completo
│   │   │   ├── cita/[id]/page.tsx    ✅
│   │   │   ├── examen/[id]/page.tsx  ✅
│   │   │   ├── medicamento/[id]/     ✅
│   │   │   ├── autorizacion/[id]/    ✅
│   │   │   ├── nueva-cita/           ✅
│   │   │   ├── nuevo-examen/         ✅
│   │   │   └── nuevo-medicamento/    ✅
│   │   └── configuracion/page.tsx    ✅
│   └── (abuela)/
│       ├── abuela/page.tsx           ✅
│       └── mis-citas/page.tsx        ✅
├── components/app/
│   ├── Sidebar.tsx                   ✅ (Finanzas/Admin ocultos)
│   └── BottomNav.tsx                 ✅ (Finanzas/Admin ocultos)
└── supabase/functions/
    └── notificar-citas/index.ts      ✅ Desplegada
```

---

## Revisión UX/UI (2026-12-02)

Hecho: fecha/hora de cita se guardan por separado y en hora local; avisos de error al guardar; kanban pide fecha/confirmación al arrastrar; editor único "Fecha y hora"; login con mejor contraste y botones táctiles; textos mínimos de 12px; confirmación propia al eliminar autorización; lint limpio salvo lo de abajo.

Pendiente de esa revisión:
- [x] 0 errores de lint: las cargas de datos usan `hooks/useCargarAlAbrir.ts` y `useCarga` en `hooks/useSalud.ts` (sin silenciar reglas); falta verificar en la app en vivo
- [ ] ~800 colores hex escritos directo en componentes → pasar a tokens CSS
- [ ] Dividir páginas enormes (`salud/page.tsx` 2240 líneas, `cita/[id]` ~1250)
- [x] Avisos de error en escrituras de exámenes, medicamentos, autorizaciones, perfil y kanban (componente `aviso-error.tsx`); quedan sin revisar notificaciones y notas de seguimiento
- [x] Revisión visual a 375px con sesión real hecha en la app en vivo (2026-12-02); etiquetas de estado, exámenes agrupados y autorizaciones corregidos

## Pendientes conocidos

- [x] Migraciones 003 y 004 aplicadas en Supabase; Edge Function `notificar-citas` redesplegada (2026-10-24)
- [ ] Probar en real que un apoyo recibe el WhatsApp
- [ ] `telefono` en `miembros_familia` — columna agregada manualmente vía SQL (no está en migración)
- [ ] Columnas de salud de la paciente (`tipo_sangre`, `peso`, `altura`, `alergias`, `condiciones`): no estaban en ninguna migración; se creó `008_datos_salud_paciente.sql` — falta correrla en el SQL Editor de Supabase de la app (ver README)
- [ ] Supabase MCP apunta al proyecto incorrecto (Calmazen) — migraciones y Edge Functions se hacen via CLI o dashboard
- [ ] Finanzas y Administrativo: sin construir, sin prioridad definida

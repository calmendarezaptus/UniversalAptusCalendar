// Registro unificado del calendario consolidado: tiempos, gastos y honorarios fijos de
// ReportesSandbox (GET /tiempos, /gastos, /cargos-fijos) en una sola forma.
export type Kind = 'tiempo' | 'gasto' | 'cargo'
export const KINDS: Kind[] = ['tiempo', 'gasto', 'cargo']

export const KIND_LABEL: Record<Kind, string> = { tiempo: 'Tiempo', gasto: 'Gasto', cargo: 'Honorario fijo' }
export const KIND_PLURAL: Record<Kind, string> = { tiempo: 'Tiempos', gasto: 'Gastos', cargo: 'Honorarios fijos' }

export interface Registro {
  key: string            // `${kind}-${id}`: los IDs se repiten entre tipos
  kind: Kind
  id: number
  fecha: string
  titulo: string         // tarea, categoría o concepto
  detalle: string        // descripción, o el tipo de cobro en honorarios
  monto: number          // en tiempos: importe = horas × tarifa
  moneda: string
  horas: number | null   // solo tiempos
  facturable: boolean
  abogado_id: number | null
  abogado_nombre: string | null
  abogado_foto_url?: string
  cliente_id: string | null
  cliente_nombre: string | null
  proyecto_id: number
  proyecto_nombre: string
  status: string
  liberado: number
  prebill_id: number | null
  facturado: number
  periodo: string | null // solo igualas
  cobrado?: number | null // lo cobrado de su factura; ausente si el servidor aún no lo manda (lib/totales.ts)
}

export const STATUS_LABEL: Record<string, string> = {
  capturado: 'Capturado',
  liberado: 'Liberado',
  en_prebill: 'En Prebill',
  facturado: 'Facturado',
  no_facturable: 'No facturable',
}

type Row = Record<string, any>
export interface ProyectoRef { id: number | string; cliente_id: string | number; cliente_nombre?: string; nombre_completo?: string; nombre?: string; tipo_cobro?: string }

const base = (kind: Kind, r: Row) => ({
  key: `${kind}-${r.id}`, kind, id: Number(r.id), fecha: String(r.fecha || ''),
  moneda: r.moneda || 'MXN', proyecto_id: Number(r.proyecto_id), proyecto_nombre: r.proyecto_nombre || '',
  cliente_id: r.cliente_id == null ? null : String(r.cliente_id), cliente_nombre: r.cliente_nombre ?? null,
  status: String(r.status || ''), liberado: Number(r.liberado || 0), prebill_id: r.prebill_id ?? null, facturado: Number(r.facturado || 0),
  ...(r && 'cobrado' in r ? { cobrado: r.cobrado == null || r.cobrado === '' || !(Number(r.cobrado) >= 0) ? null : Number(r.cobrado) } : {}),
})

export function fromTiempo(r: Row): Registro {
  return {
    ...base('tiempo', r), titulo: r.tarea || 'Tiempo', detalle: r.descripcion || '',
    monto: Number(r.importe ?? (Number(r.horas || 0) * Number(r.tarifa_aplicada || 0))), horas: Number(r.horas || 0),
    facturable: Number(r.facturable) === 1, abogado_id: r.abogado_id ?? null, abogado_nombre: r.abogado_nombre ?? null, periodo: null,
  }
}

export function fromGasto(r: Row): Registro {
  return {
    ...base('gasto', r), titulo: r.categoria_nombre || 'Gasto sin categoría', detalle: r.descripcion || '',
    monto: Number(r.monto || 0), horas: null, facturable: Number(r.facturable) === 1,
    abogado_id: r.abogado_id ?? null, abogado_nombre: r.abogado_nombre ?? null, periodo: null,
  }
}

export function fromCargo(r: Row): Registro {
  return {
    ...base('cargo', r), titulo: r.concepto || 'Cargo fijo',
    detalle: r.periodo ? `Iguala ${r.periodo}` : r.proyecto_tipo_cobro === 'iguala' ? 'Iguala' : 'Cuota fija',
    monto: Number(r.monto || 0), horas: null, facturable: true, abogado_id: null, abogado_nombre: null, periodo: r.periodo ?? null,
  }
}

// La API de cargos fijos no trae el cliente: se completa con el catálogo de proyectos.
export function withClients(registros: Registro[], proyectos: ProyectoRef[]): Registro[] {
  if (!proyectos.length) return registros
  const byId = new Map(proyectos.map(p => [String(p.id), p]))
  return registros.map(r => {
    if (r.cliente_id && r.cliente_nombre) return r
    const p = byId.get(String(r.proyecto_id))
    if (!p) return r
    return { ...r, cliente_id: String(p.cliente_id), cliente_nombre: p.cliente_nombre || r.cliente_nombre, proyecto_nombre: r.proyecto_nombre || p.nombre_completo || p.nombre || '' }
  })
}

export function isFacturado(r?: Partial<Registro> | null): boolean {
  if (!r) return false
  return r.status === 'facturado' || r.facturado === 1
}

// Mismo candado que la API (409) en los tres tipos: facturado o dentro de una Prebill.
export function lockReason(r: Pick<Registro, 'kind' | 'facturado' | 'prebill_id' | 'status'>): string | null {
  const what = r.kind === 'tiempo' ? 'Este tiempo' : r.kind === 'gasto' ? 'Este gasto' : 'Este cargo'
  if (r.facturado === 1 || r.status === 'facturado') return `${what} ya está facturado y no puede modificarse.`
  if (r.prebill_id != null || r.status === 'en_prebill') return `${what} está en la Prebill #${r.prebill_id}. Quítalo de la Prebill antes de modificarlo.`
  return null
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'facturado': return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'en_prebill': return 'bg-violet-50 text-violet-700 border-violet-200'
    case 'liberado': return 'bg-sky-50 text-sky-700 border-sky-200'
    case 'no_facturable': return 'bg-amber-50 text-amber-700 border-amber-200'
    default: return 'bg-slate-100 text-slate-600 border-slate-200'
  }
}

// Totales por moneda: número de registros y monto.
export function totalsByCurrency(rows: Registro[]): Record<string, { count: number; monto: number }> {
  return rows.reduce((acc, r) => {
    if (!acc[r.moneda]) acc[r.moneda] = { count: 0, monto: 0 }
    acc[r.moneda].count += 1
    acc[r.moneda].monto += r.monto || 0
    return acc
  }, {} as Record<string, { count: number; monto: number }>)
}

// Totales por tipo y moneda (pie de la lista): horas en tiempos, monto en todos.
export function totalsByKind(rows: Registro[]) {
  const out: Array<{ kind: Kind; moneda: string; count: number; monto: number; horas: number }> = []
  for (const kind of KINDS) {
    const byCurrency = new Map<string, { count: number; monto: number; horas: number }>()
    for (const r of rows.filter(x => x.kind === kind)) {
      const t = byCurrency.get(r.moneda) || { count: 0, monto: 0, horas: 0 }
      t.count += 1; t.monto += r.monto || 0; t.horas += r.horas || 0
      byCurrency.set(r.moneda, t)
    }
    for (const [moneda, t] of byCurrency) out.push({ kind, moneda, ...t })
  }
  return out
}

export const formatMoney = (val: number) => `$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val)}`
export const formatHours = (val: number) => `${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val)} h`

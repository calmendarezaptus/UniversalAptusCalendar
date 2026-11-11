import type { Kind, Registro } from '../types'
import { fromCargo, fromGasto, fromTiempo } from '../types'

// Función del proyecto Consolidado (OverviewForAptusFinancials): aptus_overview_services.
// Solo lee de ReportesSandbox; editar abre la captura de cada área. Desarrollo usa el proxy de Vite.
const FALLBACK_API = 'https://overviewforaptusfinancials-730085095.development.catalystserverless.com/server/aptus_overview_services'
export const API_BASE = import.meta.env.DEV
  ? '/api'
  : (import.meta.env.VITE_API_BASE_URL || FALLBACK_API).replace(/\/$/, '')

// Captura de cada área y el parámetro con el que abre un registro en modo edición.
export const ENTRY: Record<Kind, { url: string; param: string }> = {
  tiempo: { url: import.meta.env.VITE_TIME_ENTRY_URL || 'https://universal-aptus-timeentry.onslate.com/', param: 'tiempo_id' },
  gasto: { url: import.meta.env.VITE_EXPENSE_ENTRY_URL || 'https://universal-aptus-expenseentry.onslate.com/', param: 'gasto_id' },
  cargo: { url: import.meta.env.VITE_FIXED_FEE_ENTRY_URL || 'https://universal-aptus-fixedfeeentry.onslate.com/', param: 'cargo_id' },
}

export function entryUrl(orgId: string, kind: Kind, id?: number | null): string {
  const origin = new URL(window.location.href)
  origin.search = ''
  origin.searchParams.set('organization_id', orgId)
  const target = new URL(ENTRY[kind].url)
  target.searchParams.set('organization_id', orgId)
  if (id != null) target.searchParams.set(ENTRY[kind].param, String(id))
  target.searchParams.set('origin', origin.toString())
  target.searchParams.set('_t', Date.now().toString())
  return target.toString()
}

async function list(orgId: string, resource: string): Promise<any[]> {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(orgId)}/${resource}`)
  if (!response.ok) throw new Error(`Error en la respuesta del servidor (${resource})`)
  const data = await response.json().catch(() => null)
  if (!Array.isArray(data)) throw new Error(`El listado de ${resource} tiene un formato inesperado.`)
  return data
}

// Carga los tres tipos en paralelo. Si uno falla, los otros se muestran y se avisa cuál faltó.
export async function fetchRegistros(orgId: string): Promise<{ registros: Registro[]; errors: Kind[] }> {
  const [tiempos, gastos, cargos] = await Promise.allSettled([list(orgId, 'tiempos'), list(orgId, 'gastos'), list(orgId, 'cargos-fijos')])
  const errors: Kind[] = []
  const registros: Registro[] = []
  if (tiempos.status === 'fulfilled') registros.push(...tiempos.value.map(fromTiempo)); else errors.push('tiempo')
  if (gastos.status === 'fulfilled') registros.push(...gastos.value.map(fromGasto)); else errors.push('gasto')
  if (cargos.status === 'fulfilled') registros.push(...cargos.value.map(fromCargo)); else errors.push('cargo')
  return { registros, errors }
}

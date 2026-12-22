import { Clock, FileCheck, Landmark, Receipt } from 'lucide-react'
import type { Kind, Registro } from '../types'
import { isFacturado, KIND_LABEL } from '../types'
import { monedaBase } from '../lib/monedas'

// Un color por tipo de registro (igual que el tema de cada área: Tiempos índigo, Gastos turquesa,
// Honorarios fijos ámbar), para distinguirlos de un vistazo en la vista consolidada.
export const KIND_STYLE: Record<Kind, { card: string; dot: string; chip: string; chipOn: string; Icon: typeof Clock }> = {
  tiempo: { card: 'bg-indigo-50/90 text-indigo-800 border-indigo-200/80 hover:border-indigo-300', dot: 'bg-indigo-500', chip: 'bg-indigo-50 text-indigo-700 border-indigo-200', chipOn: 'bg-indigo-500 text-white border-indigo-400', Icon: Clock },
  gasto: { card: 'bg-teal-50/90 text-teal-800 border-teal-200/80 hover:border-teal-300', dot: 'bg-teal-500', chip: 'bg-teal-50 text-teal-700 border-teal-200', chipOn: 'bg-teal-500 text-white border-teal-400', Icon: Receipt },
  cargo: { card: 'bg-amber-50/90 text-amber-800 border-amber-200/80 hover:border-amber-300', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 border-amber-200', chipOn: 'bg-amber-500 text-white border-amber-400', Icon: Landmark },
}

export function cardColors(r: Registro) {
  return { isBilled: isFacturado(r), colorClass: KIND_STYLE[r.kind].card, dotClass: KIND_STYLE[r.kind].dot }
}

export function RecordAvatar({ r, size = 'w-6 h-6', icon = 'h-3 w-3' }: { r: Registro; size?: string; icon?: string }) {
  if (r.abogado_foto_url) {
    return <img src={r.abogado_foto_url} alt="" title={r.abogado_nombre || undefined} className={`${size} rounded-full object-cover shrink-0 border border-black/5 shadow-sm`} />
  }
  const { Icon } = KIND_STYLE[r.kind]
  return (
    <div className={`${size} rounded-full bg-black/10 flex items-center justify-center shrink-0 shadow-sm`} title={r.abogado_nombre || KIND_LABEL[r.kind]}>
      <Icon className={`${icon} opacity-70`} />
    </div>
  )
}

export function KindBadge({ kind, size = 'sm' }: { kind: Kind; size?: 'sm' | 'md' }) {
  const { chip, Icon } = KIND_STYLE[kind]
  return (
    <span className={`inline-flex items-center gap-1 border font-semibold leading-none shrink-0 ${chip} ${size === 'sm' ? 'text-[9px] rounded px-1 py-0.5' : 'text-xs rounded-full px-2 py-0.5'}`}>
      <Icon className={size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      <span>{KIND_LABEL[kind]}</span>
    </span>
  )
}

export function BilledBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <span title="Relacionado a una factura"
      className={size === 'sm'
        ? 'inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-700 bg-emerald-100/90 border border-emerald-300/60 rounded px-1 py-0.5 leading-none shrink-0'
        : 'inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 border border-emerald-300/60 rounded-md px-2 py-0.5 leading-none'}>
      <FileCheck className={size === 'sm' ? 'h-2.5 w-2.5 text-emerald-600' : 'h-3 w-3 text-emerald-600'} />
      <span>Facturado</span>
    </span>
  )
}

export const recordAmount = (r: Registro) => r.kind === 'tiempo' && r.horas != null
  ? `${r.horas.toFixed(2)} h · $${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(r.monto)} ${r.moneda}`
  : `$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(r.monto)} ${r.moneda}`

// Colores por moneda para los totales del día (iguales a los del calendario de tiempos).
export const getCurrencyColor = (currency: string, isCount: boolean) => {
  const c = currency.toUpperCase()
  if (c === 'USD') return isCount ? 'bg-emerald-700 border-emerald-600' : 'bg-emerald-600 border-emerald-500'
  if (c === 'EUR') return isCount ? 'bg-violet-700 border-violet-600' : 'bg-violet-600 border-violet-500'
  if (c === monedaBase()) return isCount ? 'bg-brand-700 border-brand-600' : 'bg-brand-600 border-brand-500'
  return isCount ? 'bg-amber-700 border-amber-600' : 'bg-amber-600 border-amber-500'
}

export const getSoftCurrencyColor = (currency: string, isCount: boolean) => {
  const c = currency.toUpperCase()
  if (c === 'USD') return isCount ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-emerald-50 text-emerald-600 border-emerald-100'
  if (c === 'EUR') return isCount ? 'bg-violet-100 text-violet-700 border-violet-200' : 'bg-violet-50 text-violet-600 border-violet-100'
  if (c === monedaBase()) return isCount ? 'bg-brand-100 text-brand-700 border-brand-200' : 'bg-brand-50 text-brand-600 border-brand-100'
  return isCount ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-amber-50 text-amber-600 border-amber-100'
}

// Barra oscura de totales (mes/semana/día), igual a la del calendario de tiempos.
export function TotalsBar({ totals }: { totals: Record<string, { count: number; monto: number }> }) {
  const entries = Object.entries(totals)
  if (!entries.length) return null
  return (
    <div className="flex items-center gap-4 bg-slate-800 px-4 py-2 rounded-xl shadow-md border border-slate-700 overflow-x-auto custom-scrollbar">
      {entries.map(([currency, t], idx) => (
        <div key={currency} className="flex items-center gap-4 shrink-0">
          {idx > 0 && <div className="w-px h-8 bg-slate-600 mx-2 shrink-0"></div>}
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">Registros ({currency})</span>
            <span className="text-base font-black text-white leading-tight">{t.count}</span>
          </div>
          <div className="w-px h-6 bg-slate-600/50"></div>
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-brand-200 font-bold uppercase tracking-wider">Monto ({currency})</span>
            <span className="text-base font-black text-white leading-tight">{`$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(t.monto)}`}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

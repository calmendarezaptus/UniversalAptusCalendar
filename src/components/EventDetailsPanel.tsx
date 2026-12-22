import { folio } from '../lib/totales'
import { useEffect, type ReactNode } from 'react'
import { X, DollarSign, FileText, Calendar, User, Briefcase, Tag, CheckCircle2, Activity, Edit2, FileCheck, Clock, Building2, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Registro } from '../types'
import { KIND_LABEL, STATUS_LABEL, formatHours, isFacturado } from '../types'
import { KindBadge } from './RecordBits'
import { monedaBase } from '../lib/monedas'

interface EventDetailsPanelProps {
  event: Registro
  onClose?: () => void
  onEdit?: (event: Registro) => void
}

// Detalle de solo lectura: editar abre la captura del área (borrar se hace en el calendario de cada área).
export function EventDetailsPanel({ event, onClose, onEdit }: EventDetailsPanelProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && onClose) onClose() }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [onClose])

  const formatCurrency = (value: number) => `${new Intl.NumberFormat('es-MX', { style: 'currency', currency: event.moneda || monedaBase(), minimumFractionDigits: 2 }).format(value)} ${event.moneda}`
  const formatDate = (dateStr: string) => {
    if (!dateStr) return ''
    const [year, month, day] = dateStr.split('-')
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day)).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })
  }
  const row = (icon: ReactNode, label: string, value: ReactNode) => (
    <div className="flex">
      <div className="w-8 flex justify-center text-slate-400 shrink-0">{icon}</div>
      <div className="w-28 text-slate-500">{label}</div>
      <div className="font-medium text-slate-800 min-w-0">{value}</div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-end bg-slate-900/40 backdrop-blur-sm p-4 transition-all animate-in fade-in duration-200" onClick={onClose}>
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-2xl flex flex-col h-full max-h-[calc(100vh-6rem)] overflow-y-auto animate-in slide-in-from-right-8 duration-300 ring-1 ring-slate-900/5"
        onClick={(e) => e.stopPropagation()}>
        <div className="p-4 flex items-center justify-between">
          <KindBadge kind={event.kind} size="md" />
          <div className="flex items-center gap-1">
            {onEdit && (
              <Button variant="ghost" size="sm" className="h-8 text-slate-600 rounded-full hover:bg-slate-200 text-xs gap-1.5" onClick={() => onEdit(event)}>
                <Edit2 className="h-4 w-4" /> Editar en su captura
              </Button>
            )}
            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500 rounded-full hover:bg-slate-200" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        <div className="px-6 pb-6 flex flex-col gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400" data-folio>Folio {folio(event.id, event.kind)}</p>
            <h3 className="text-xl font-bold text-slate-800 mb-1">{event.cliente_nombre || 'Sin cliente'}</h3>
            <p className="text-sm text-slate-500">{event.proyecto_nombre || 'Sin proyecto'}</p>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-4 flex flex-col gap-3 border border-slate-100">
            {event.kind === 'tiempo' && event.horas != null && (
              <div className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2 text-slate-600"><Clock className="h-4 w-4 text-blue-600" /><span>Horas:</span></div>
                <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{formatHours(event.horas)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-sm">
              <div className="flex items-center gap-2 text-slate-600"><DollarSign className="h-4 w-4 text-purple-600" /><span>{event.kind === 'tiempo' ? 'Importe:' : 'Monto:'}</span></div>
              <span className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">{formatCurrency(event.monto || 0)}</span>
            </div>
            {event.kind !== 'cargo' && (
              <div className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2 text-slate-600"><Receipt className="h-4 w-4 text-green-600" /><span>Cobro al cliente:</span></div>
                <span className={`font-semibold px-2 py-0.5 rounded ${event.facturable ? 'text-green-700 bg-green-100' : 'text-slate-700 bg-slate-200'}`}>{event.facturable ? 'Facturable' : 'No facturable'}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-sm">
              <div className="flex items-center gap-2 text-slate-600"><CheckCircle2 className={`h-4 w-4 ${event.liberado ? 'text-green-500' : 'text-slate-400'}`} /><span>Liberado:</span></div>
              <span className={`font-semibold px-2 py-0.5 rounded ${event.liberado ? 'text-green-700 bg-green-100' : 'text-slate-700 bg-slate-200'}`}>{event.liberado ? 'Sí' : 'No'}</span>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-2 font-bold text-slate-800"><FileText className="h-4 w-4" /><span>{event.titulo}</span></div>
            <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 text-sm text-slate-600 leading-relaxed max-h-32 overflow-y-auto">{event.detalle || 'Sin descripción'}</div>
          </div>

          <div className="flex flex-col gap-3 text-sm">
            {row(<Tag className="h-4 w-4" />, 'Tipo', KIND_LABEL[event.kind])}
            {row(<Calendar className="h-4 w-4" />, 'Fecha', formatDate(event.fecha))}
            {row(<Building2 className="h-4 w-4" />, 'Cliente', event.cliente_nombre || '-')}
            {row(<Briefcase className="h-4 w-4" />, 'Proyecto', event.proyecto_nombre || '-')}
            {event.abogado_nombre && row(<User className="h-4 w-4" />, 'Abogado', (
              <span className="flex items-center gap-2">
                {event.abogado_foto_url
                  ? <img src={event.abogado_foto_url} alt="" className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200" />
                  : <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[10px] font-bold shrink-0 border border-brand-200">{event.abogado_nombre.charAt(0).toUpperCase()}</span>}
                <span>{event.abogado_nombre}</span>
              </span>
            ))}
            {row(<Activity className="h-4 w-4" />, 'Status', `${STATUS_LABEL[event.status] || event.status}${event.prebill_id ? ` · Prebill #${event.prebill_id}` : ''}`)}
            {row(<Tag className="h-4 w-4" />, 'Facturado', isFacturado(event) ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <FileCheck className="h-3 w-3 text-emerald-600" />Sí (Facturado)
              </span>
            ) : (
              <span className="inline-flex items-center text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">No</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

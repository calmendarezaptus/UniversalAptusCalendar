import { useState, useEffect, useMemo } from 'react'
import { CalendarHeader } from './components/CalendarHeader'
import { MonthGrid } from './components/MonthGrid'
import { WeekGrid } from './components/WeekGrid'
import { DayGrid } from './components/DayGrid'
import { RecordList } from './components/RecordList'
import { EventDetailsPanel } from './components/EventDetailsPanel'
import { Modal } from './components/ui/Modal'
import { SettingsModal } from './components/SettingsModal'
import type { Kind, Registro } from './types'
import { KINDS, KIND_PLURAL, lockReason, withClients } from './types'
import type { Cliente } from './hooks/useClientes'
import type { Proyecto } from './hooks/useProyectos'
import type { Abogado } from './hooks/useAbogados'
import { useAbogados } from './hooks/useAbogados'
import { useProyectos } from './hooks/useProyectos'
import { entryUrl, fetchRegistros } from './lib/api'
import { ordenMonedas, useMonedas } from '@/lib/monedas'
import { BarraTotales } from './components/BarraTotales'
import { calcularTotales, coincideFolio, enPeriodo } from './lib/totales'

type ViewType = 'month' | 'week' | 'day'
type DisplayMode = 'list' | 'calendar'

function readStored<T>(key: string, fallback: T): T {
  try { const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) as T : fallback } catch { return fallback }
}
function writeStored(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* sin almacenamiento */ }
}

function App() {
  const [orgId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('organization_id'))
  // Moneda base del despacho: colores y valores por omisión (DOP en Ríos Legal; MXN si no llega).
  const monedasDespacho = useMonedas(orgId)
  // Filtro por folio (id del registro): búsqueda exacta, aplica al listado y al calendario.
  const [folio, setFolio] = useState('')
  // Lo que el listado deja ver con sus propios filtros (para los totales).
  const [visiblesLista, setVisiblesLista] = useState<Registro[] | null>(null)
  const [registros, setRegistros] = useState<Registro[]>([])
  const [selectedEvent, setSelectedEvent] = useState<Registro | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalTitle, setModalTitle] = useState('Error de Organización')
  const [modalMessage, setModalMessage] = useState('')
  const [modalType, setModalType] = useState<'error' | 'warning' | 'info'>('error')
  const [isLoading, setIsLoading] = useState(false)

  const showModal = (title: string, message: string, type: 'error' | 'warning' | 'info') => {
    setModalTitle(title); setModalMessage(message); setModalType(type); setIsModalOpen(true)
  }

  // Filtros globales guardados por organización (claves propias del calendario consolidado)
  const key = (name: string) => orgId ? `aptus_unified_selected_${name}_${orgId}` : `aptus_unified_selected_${name}`
  const [selectedClients, setSelectedClients] = useState<Cliente[]>(() => readStored(key('clients'), []))
  const [selectedProjects, setSelectedProjects] = useState<Proyecto[]>(() => readStored(key('projects'), []))
  const [selectedLawyers, setSelectedLawyers] = useState<Abogado[]>(() => readStored(key('lawyers'), []))
  const [kinds, setKinds] = useState<Kind[]>(() => {
    const saved = readStored<Kind[]>(key('kinds'), KINDS)
    const valid = saved.filter(k => KINDS.includes(k))
    return valid.length ? valid : KINDS
  })

  const { abogados } = useAbogados(orgId)
  const { proyectos } = useProyectos(orgId)

  useEffect(() => writeStored(key('clients'), selectedClients), [selectedClients]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => writeStored(key('projects'), selectedProjects), [selectedProjects]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => writeStored(key('lawyers'), selectedLawyers), [selectedLawyers]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => writeStored(key('kinds'), kinds), [kinds]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedClients.length === 0 && selectedProjects.length > 0) setSelectedProjects([])
  }, [selectedClients]) // eslint-disable-line react-hooks/exhaustive-deps

  const globalFilteredEvents = useMemo(() => {
    let filtered = withClients(registros, proyectos).filter(r => kinds.includes(r.kind))
    if (folio.trim()) filtered = filtered.filter(r => coincideFolio(folio, r.id, r.kind))
    if (selectedClients.length > 0) {
      const clientIds = new Set(selectedClients.map(c => String(c.cliente_id || c.id)))
      filtered = filtered.filter(r => r.cliente_id != null && clientIds.has(String(r.cliente_id)))
    }
    if (selectedProjects.length > 0) {
      const projectIds = new Set(selectedProjects.map(p => p.id?.toString()))
      filtered = filtered.filter(r => projectIds.has(String(r.proyecto_id)))
    }
    // El filtro de abogado aplica a tiempos y gastos; los honorarios fijos no tienen abogado y se ocultan.
    if (selectedLawyers.length > 0) {
      const lawyerIds = new Set(selectedLawyers.map(l => l.id?.toString()))
      filtered = filtered.filter(r => r.abogado_id != null && lawyerIds.has(String(r.abogado_id)))
    }
    if (abogados.length > 0) {
      const byId = new Map(abogados.map(l => [String(l.id), l]))
      filtered = filtered.map(r => {
        const lawyer = r.abogado_id != null ? byId.get(String(r.abogado_id)) : undefined
        if (!lawyer) return r
        return { ...r, abogado_nombre: lawyer.zoho_user_nombre || lawyer.nombre || r.abogado_nombre, abogado_foto_url: lawyer.foto_url || undefined }
      })
    }
    return filtered
  }, [registros, proyectos, kinds, selectedClients, selectedProjects, selectedLawyers, abogados, folio])

  const [currentDate, setCurrentDate] = useState<Date>(() => {
    const saved = readStored<string | null>('aptus_unified_current_date', null)
    const parsed = saved ? new Date(saved) : null
    return parsed && !isNaN(parsed.getTime()) ? parsed : new Date()
  })
  const [view, setView] = useState<ViewType>(() => readStored('aptus_unified_calendar_view', 'month'))
  const [displayMode, setDisplayMode] = useState<DisplayMode>(() => readStored('aptus_unified_display_mode', 'list'))
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [theme, setTheme] = useState(() => readStored('aptus_unified_theme', 'violet'))

  useEffect(() => writeStored('aptus_unified_current_date', currentDate.toISOString()), [currentDate])
  useEffect(() => writeStored('aptus_unified_calendar_view', view), [view])
  useEffect(() => writeStored('aptus_unified_display_mode', displayMode), [displayMode])
  useEffect(() => {
    writeStored('aptus_unified_theme', theme)
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!orgId) {
      showModal('Error de Organización', 'No se pudo obtener datos de la organización actual (falta organization_id en la URL).', 'error')
      return
    }
    setIsLoading(true)
    fetchRegistros(orgId)
      .then(({ registros, errors }) => {
        setRegistros(registros)
        if (errors.length) showModal('Datos incompletos', `No se pudieron cargar: ${errors.map(k => KIND_PLURAL[k].toLowerCase()).join(', ')}. Se muestra lo demás.`, 'warning')
      })
      .catch(() => showModal('Error al cargar datos', 'Ocurrió un error al intentar obtener los registros de la organización.', 'error'))
      .finally(() => setIsLoading(false))
  }, [orgId])

  const move = (delta: number) => setCurrentDate(prev => {
    const next = new Date(prev)
    if (view === 'month') next.setMonth(next.getMonth() + delta)
    else if (view === 'week') next.setDate(next.getDate() + 7 * delta)
    else next.setDate(next.getDate() + delta)
    return next
  })

  const handleAdd = (kind: Kind) => {
    if (orgId) window.location.href = entryUrl(orgId, kind)
  }

  const handleEditEvent = (r: Registro) => {
    if (!orgId) return
    const locked = lockReason(r)
    if (locked) { showModal('Registro no editable', locked, 'warning'); return }
    window.location.href = entryUrl(orgId, r.kind, r.id)
  }

  // Totales de lo que se ve: en el listado, lo que dejan sus filtros; en el calendario, el periodo de la vista.
  const filasTotales = displayMode === 'list' ? (visiblesLista ?? globalFilteredEvents) : globalFilteredEvents.filter(r => enPeriodo(r.fecha, currentDate, view))
  const totales = calcularTotales(filasTotales.map(r => ({ moneda: r.moneda || monedasDespacho.base, importe: r.monto || 0, horas: r.horas, facturable: r.facturable, facturado: r.facturado === 1 || r.status === 'facturado', cobrado: r.cobrado ?? null })), { conCobrado: registros.some(r => r.cobrado !== undefined), orden: ordenMonedas(monedasDespacho) })
  const alcance = displayMode === 'list' ? 'del listado' : view === 'month' ? `de ${currentDate.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}` : view === 'week' ? 'de la semana' : 'del día'

  return (
    <div className="h-screen w-full flex items-center justify-center bg-slate-200/60 p-2 sm:p-4 font-sans overflow-hidden">
      <div className="w-full h-full max-w-[1900px] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col relative border border-slate-200/60">
        <CalendarHeader
          currentDate={currentDate} view={view} orgId={orgId}
          displayMode={displayMode} setDisplayMode={setDisplayMode} onViewChange={setView}
          onPrev={() => move(-1)} onNext={() => move(1)} onToday={() => setCurrentDate(new Date())}
          onOpenSettings={() => setIsSettingsOpen(true)} onAdd={handleAdd}
          kinds={kinds} onKindsChange={setKinds}
          selectedClients={selectedClients} onClientSelect={setSelectedClients}
          selectedProjects={selectedProjects} onProjectSelect={setSelectedProjects}
          selectedLawyers={selectedLawyers} onLawyerSelect={setSelectedLawyers}
        />

        <BarraTotales totales={totales} conHoras={filasTotales.some(r => r.kind === 'tiempo')} folio={folio} onFolio={setFolio} ejemploFolio="T-123" alcance={alcance} />

        <div className="flex-1 flex overflow-auto bg-slate-50 relative custom-scrollbar">
          {isLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/50 backdrop-blur-sm">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-600"></div>
            </div>
          )}

          {displayMode === 'list' ? (
            <RecordList onVisibles={setVisiblesLista} events={globalFilteredEvents} orgId={orgId} onEventClick={setSelectedEvent} onEdit={handleEditEvent} />
          ) : (
            <>
              {view === 'month' && <MonthGrid events={globalFilteredEvents} currentDate={currentDate} onEventClick={setSelectedEvent} onEdit={handleEditEvent} />}
              {view === 'week' && <WeekGrid events={globalFilteredEvents} currentDate={currentDate} onEventClick={setSelectedEvent} onEdit={handleEditEvent} />}
              {view === 'day' && <DayGrid events={globalFilteredEvents} currentDate={currentDate} onEventClick={setSelectedEvent} onEdit={handleEditEvent} />}
            </>
          )}

          {selectedEvent && <EventDetailsPanel event={selectedEvent} onClose={() => setSelectedEvent(null)} onEdit={handleEditEvent} />}

          {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} currentTheme={theme} setTheme={setTheme} />}
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={modalTitle} message={modalMessage} type={modalType} />
    </div>
  )
}

export default App

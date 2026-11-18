import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, List, Calendar, Settings, Plus } from 'lucide-react'
import type { Kind } from '../types'
import { KINDS, KIND_LABEL, KIND_PLURAL } from '../types'
import { KIND_STYLE } from './RecordBits'
import { Button } from '@/components/ui/button'
import { ClientLookup } from './ui/ClientLookup'
import { ProjectLookup } from './ui/ProjectLookup'
import { LawyerLookup } from './ui/LawyerLookup'
import logoAptus from '../assets/aptus_square_icon.png'
import { MenuButton } from '@/components/MenuButton'

type ViewType = 'month' | 'week' | 'day'
type DisplayMode = 'list' | 'calendar'

interface CalendarHeaderProps {
  currentDate?: Date
  view?: ViewType
  orgId?: string | null
  displayMode?: DisplayMode
  setDisplayMode?: (mode: DisplayMode) => void
  onViewChange?: (view: ViewType) => void
  onPrev?: () => void
  onNext?: () => void
  onToday?: () => void
  onOpenSettings?: () => void
  onAdd?: (kind: Kind) => void
  kinds?: Kind[]
  onKindsChange?: (kinds: Kind[]) => void
  selectedClients?: any[]
  onClientSelect?: (clients: any[]) => void
  selectedProjects?: any[]
  onProjectSelect?: (projects: any[]) => void
  selectedLawyers?: any[]
  onLawyerSelect?: (lawyers: any[]) => void
}

export function CalendarHeader({
  currentDate: _currentDate = new Date(),
  view = 'month',
  orgId = null,
  displayMode = 'calendar',
  setDisplayMode,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onOpenSettings,
  onAdd,
  kinds = KINDS,
  onKindsChange,
  selectedClients = [],
  onClientSelect,
  selectedProjects = [],
  onProjectSelect,
  selectedLawyers = [],
  onLawyerSelect
}: CalendarHeaderProps) {
  const [addOpen, setAddOpen] = useState(false)
  const addRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!addOpen) return
    const close = (e: MouseEvent) => { if (addRef.current && !addRef.current.contains(e.target as Node)) setAddOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [addOpen])
  // Al menos un tipo queda activo.
  const toggleKind = (kind: Kind) => {
    if (!onKindsChange) return
    const next = kinds.includes(kind) ? kinds.filter(k => k !== kind) : KINDS.filter(k => k === kind || kinds.includes(k))
    if (next.length) onKindsChange(next)
  }
  return (
    <div className="flex flex-wrap items-center justify-between px-4 py-3 bg-gradient-to-r from-slate-900 via-brand-900 to-fuchsia-900 text-white gap-x-4 gap-y-2 relative z-20">
      {/* Left side filters */}
      <div className="flex flex-wrap items-center gap-3 min-w-0">

        {/* App Logo */}
        <div className="flex items-center justify-center shrink-0 mr-4">
          <img src={logoAptus} alt="Aptus Logo" className="h-8 w-8 object-contain" />
        </div>
        <MenuButton dark />

        {/* View Toggle (List vs Calendar) */}
        <div className="flex bg-white/10 rounded-md p-0.5 mr-2">
          <button
            onClick={() => setDisplayMode && setDisplayMode('list')}
            className={`px-3 py-1 flex items-center gap-1.5 text-xs font-bold rounded shadow-sm transition-colors ${displayMode === 'list' ? 'bg-white text-brand-900' : 'text-white hover:bg-white/20 font-medium'}`}
            title="Vista de Lista"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setDisplayMode && setDisplayMode('calendar')}
            className={`px-3 py-1 flex items-center gap-1.5 text-xs font-bold rounded shadow-sm transition-colors ${displayMode === 'calendar' ? 'bg-white text-brand-900' : 'text-white hover:bg-white/20 font-medium'}`}
            title="Vista de Calendario"
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>

        {displayMode === 'calendar' && (
          <div className="flex bg-white/10 rounded-md p-0.5">
            <button
              onClick={() => onViewChange && onViewChange('month')}
              className={`px-3 py-1 text-xs font-bold rounded shadow-sm transition-colors ${view === 'month' ? 'bg-white text-brand-900' : 'text-white hover:bg-white/20 font-medium'}`}>
              MES
            </button>
            <button
              onClick={() => onViewChange && onViewChange('week')}
              className={`px-3 py-1 text-xs font-bold rounded shadow-sm transition-colors ${view === 'week' ? 'bg-white text-brand-900' : 'text-white hover:bg-white/20 font-medium'}`}>
              SEMANA
            </button>
            <button
              onClick={() => onViewChange && onViewChange('day')}
              className={`px-3 py-1 text-xs font-bold rounded shadow-sm transition-colors ${view === 'day' ? 'bg-white text-brand-900' : 'text-white hover:bg-white/20 font-medium'}`}>
              DÍA
            </button>
          </div>
        )}

        <div className="flex items-center gap-1 bg-white/10 rounded-md p-0.5" role="group" aria-label="Tipos de registro">
          {KINDS.map(kind => {
            const on = kinds.includes(kind)
            const { Icon } = KIND_STYLE[kind]
            return (
              <button key={kind} type="button" onClick={() => toggleKind(kind)} aria-pressed={on} title={`${on ? 'Ocultar' : 'Mostrar'} ${KIND_PLURAL[kind].toLowerCase()}`}
                className={`px-2.5 py-1 flex items-center gap-1.5 text-xs font-bold rounded border transition-colors ${on ? KIND_STYLE[kind].chipOn : 'border-transparent text-white/60 hover:bg-white/15 line-through'}`}>
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">{KIND_PLURAL[kind]}</span>
              </button>
            )
          })}
        </div>

        <ClientLookup
          orgId={orgId}
          selectedClients={selectedClients}
          onSelect={onClientSelect}
        />

        <ProjectLookup
          orgId={orgId}
          selectedProjects={selectedProjects}
          onSelect={onProjectSelect}
          selectedClients={selectedClients}
          disabled={selectedClients.length === 0}
        />

        <div className="flex items-center gap-2 ml-4">
          <span className="text-sm font-semibold">Abogado</span>
          <LawyerLookup
            orgId={orgId}
            selectedLawyers={selectedLawyers}
            onSelect={onLawyerSelect}
          />
        </div>
      </div>

      {/* Right side pagination */}
      <div className="flex items-center gap-3 shrink-0">
        {displayMode === 'calendar' && (
          <div className="flex items-center">
            <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20 rounded-r-none border border-white/20" onClick={onPrev} title="Anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" className="h-8 px-4 text-white hover:bg-white/20 rounded-none border-y border-white/20 font-medium" onClick={onToday} title="Hoy">
              HOY
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20 rounded-l-none border border-white/20" onClick={onNext} title="Siguiente">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Agregar: abre la captura del área elegida */}
        <div className="relative" ref={addRef}>
          <Button
            onClick={() => setAddOpen(open => !open)}
            variant="outline"
            className="border-2 border-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-300 hover:text-white font-semibold flex items-center gap-1.5 px-3.5 h-8 text-xs rounded-lg transition-all active:scale-95 shadow-sm"
            title="Agregar"
          >
            <Plus className="h-4 w-4 text-emerald-400" />
            <span>Agregar</span>
          </Button>
          {addOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50 text-slate-700">
              {KINDS.map(kind => {
                const { Icon } = KIND_STYLE[kind]
                return (
                  <button key={kind} type="button" onClick={() => { setAddOpen(false); onAdd?.(kind) }}
                    className="w-full text-left px-3.5 py-2 text-sm hover:bg-slate-50 flex items-center gap-2.5">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center ${KIND_STYLE[kind].chip} border`}><Icon className="h-3.5 w-3.5" /></span>
                    {KIND_LABEL[kind]}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="h-8 w-px bg-white/20 mx-1"></div>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-white hover:bg-white/20 shrink-0 rounded-full" onClick={onOpenSettings} title="Configuraciones">
          <Settings className="h-5 w-5" />
        </Button>
      </div>
    </div>
  )
}

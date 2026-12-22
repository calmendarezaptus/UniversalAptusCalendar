import React, { useState, useMemo, useEffect } from 'react'
import type { Registro } from '../types'
import { folio } from '../lib/totales'
import { KIND_LABEL, KIND_PLURAL, STATUS_LABEL, formatHours, formatMoney, statusBadgeClass, totalsByKind } from '../types'
import { ArrowUp, ArrowDown, Calendar, Search, Filter, X, LayoutGrid, ChevronDown, ChevronRight, Download, FileText, FileCheck, MoreVertical, Edit2 } from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { KindBadge } from './RecordBits'

type SortDirection = 'asc' | 'desc'
type SortKey = 'kind' | 'fecha' | 'titulo' | 'abogado_nombre' | 'cliente_nombre' | 'proyecto_nombre' | 'horas' | 'moneda' | 'monto' | 'status'
type GroupKey = 'kind' | 'fecha' | 'abogado_nombre' | 'cliente_nombre' | 'proyecto_nombre' | 'status' | 'moneda'
type SortConfig = { key: SortKey | null; direction: SortDirection }

interface RecordListProps {
  events: Registro[]
  orgId?: string | null
  onEventClick?: (event: Registro) => void
  onVisibles?: (rows: Registro[]) => void // lo que se ve con los filtros del listado (para los totales)
  onEdit?: (event: Registro) => void
}

// Colores de la marca Violeta para el PDF (brand-600 / brand-50 / brand-900).
const PDF_HEAD: [number, number, number] = [124, 58, 237]
const PDF_GROUP_BG: [number, number, number] = [245, 243, 255]
const PDF_GROUP_TEXT: [number, number, number] = [76, 29, 149]
const COLS = 12 // acciones + 11 columnas

const statusText = (r: Registro) => STATUS_LABEL[r.status] || r.status
const GROUP_LABEL: Record<GroupKey, string> = { kind: 'Tipo', fecha: 'Fecha', abogado_nombre: 'Abogado', cliente_nombre: 'Cliente', proyecto_nombre: 'Proyecto', status: 'Estado', moneda: 'Moneda' }

function useStored<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try { const saved = localStorage.getItem(key); return saved ? JSON.parse(saved) as T : initial } catch { return initial }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* sin almacenamiento */ } }, [key, value])
  return [value, setValue]
}

export function RecordList({ events, orgId, onEventClick, onVisibles, onEdit }: RecordListProps) {
  const id = orgId || new URLSearchParams(window.location.search).get('organization_id')
  const storageKey = (suffix: string) => id ? `aptus_unified_list_${suffix}_${id}` : `aptus_unified_list_${suffix}`

  const [sortConfig, setSortConfig] = useStored<SortConfig>(storageKey('sort'), { key: 'fecha', direction: 'desc' })
  const [dateRange, setDateRange] = useStored<{ start: string; end: string }>(storageKey('daterange'), { start: '', end: '' })
  const [textFilter, setTextFilter] = useStored<string>(storageKey('text'), '')
  const [statusFilter, setStatusFilter] = useStored<string>(storageKey('status'), 'all')
  const [groupBy, setGroupBy] = useStored<GroupKey | null>(storageKey('groupby'), null)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const [contextMenu, setContextMenu] = useState<{ isOpen: boolean; x: number; y: number; event: Registro | null }>({ isOpen: false, x: 0, y: 0, event: null })

  useEffect(() => {
    if (!contextMenu.isOpen) return
    const closeMenu = () => setContextMenu(prev => ({ ...prev, isOpen: false }))
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu() }
    window.addEventListener('click', closeMenu)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', closeMenu, true)
    window.addEventListener('resize', closeMenu)
    return () => {
      window.removeEventListener('click', closeMenu)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', closeMenu, true)
      window.removeEventListener('resize', closeMenu)
    }
  }, [contextMenu.isOpen])

  const openMenuAt = (x: number, y: number, evt: Registro) => {
    setContextMenu({ isOpen: true, x: Math.max(10, Math.min(x, window.innerWidth - 170)), y: Math.max(10, Math.min(y, window.innerHeight - 60)), event: evt })
  }

  const handleSort = (key: SortKey) => setSortConfig(prev => prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' })
  const toggleGroup = (groupKey: string) => setCollapsedGroups(prev => { const next = new Set(prev); if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey); return next })

  const groupLabel = (r: Registro, key: GroupKey): string => {
    if (key === 'kind') return KIND_PLURAL[r.kind]
    if (key === 'status') return statusText(r)
    if (key === 'abogado_nombre') return r.abogado_nombre || 'Sin abogado'
    if (key === 'cliente_nombre') return r.cliente_nombre || 'Sin cliente'
    return String(r[key] ?? 'Desconocido')
  }

  const { processedEvents, groupedEvents } = useMemo(() => {
    const text = textFilter.toLowerCase()
    let result = events.filter(r => {
      if (dateRange.start && r.fecha < dateRange.start) return false
      if (dateRange.end && r.fecha > dateRange.end) return false
      if (text && !`${r.titulo} ${r.detalle}`.toLowerCase().includes(text)) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      return true
    })
    if (sortConfig.key) {
      const key = sortConfig.key
      const dir = sortConfig.direction === 'asc' ? 1 : -1
      result = [...result].sort((a, b) => {
        const va = a[key], vb = b[key]
        if (va === vb) return 0
        if (va === null || va === undefined) return -dir
        if (vb === null || vb === undefined) return dir
        const x = typeof va === 'string' ? va.toLowerCase() : va
        const y = typeof vb === 'string' ? vb.toLowerCase() : vb
        return x < y ? -dir : x > y ? dir : 0
      })
    }
    let grouped: Record<string, { items: Registro[]; totals: Record<string, number> }> | null = null
    if (groupBy) {
      grouped = result.reduce((acc, r) => {
        const name = groupLabel(r, groupBy)
        if (!acc[name]) acc[name] = { items: [], totals: {} }
        acc[name].items.push(r)
        acc[name].totals[r.moneda] = (acc[name].totals[r.moneda] || 0) + (r.monto || 0)
        return acc
      }, {} as Record<string, { items: Registro[]; totals: Record<string, number> }>)
    }
    return { processedEvents: result, groupedEvents: grouped }
  }, [events, sortConfig, dateRange, textFilter, statusFilter, groupBy]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onVisibles?.(processedEvents) }, [processedEvents]) // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => totalsByKind(processedEvents), [processedEvents])
  const groupMoney = (t: Record<string, number>) => Object.entries(t).map(([c, v]) => `${formatMoney(v)} ${c}`).join(' · ')

  const renderSortIcon = (key: SortKey) => sortConfig.key !== key ? null
    : sortConfig.direction === 'asc' ? <ArrowUp className="h-3 w-3 ml-1 text-brand-600" /> : <ArrowDown className="h-3 w-3 ml-1 text-brand-600" />

  const renderGroupOption = (key: GroupKey) => (
    <div className="mt-4 pt-3 border-t border-slate-100">
      <Button variant="secondary" size="sm" className="w-full text-xs flex items-center justify-center gap-2" onClick={() => setGroupBy(key)}>
        <LayoutGrid className="h-3 w-3" />
        Agrupar por esta columna
      </Button>
    </div>
  )

  const renderTh = ({ label, sortKey, groupKey, filterPopover, filterActive = false, align = 'left' }: {
    label: string; sortKey?: SortKey; groupKey?: GroupKey; filterPopover?: React.ReactNode; filterActive?: boolean; align?: 'left' | 'right' | 'center'
  }) => {
    const popover = filterPopover ?? (groupKey ? <div className="space-y-2"><h4 className="font-medium text-sm">Opciones de {label}</h4>{renderGroupOption(groupKey)}</div> : null)
    const active = filterActive || (groupKey && groupBy === groupKey)
    return (
      <th className={`px-4 py-3 font-semibold ${align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'}`}>
        <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'}`}>
          <div className={`flex items-center select-none ${sortKey ? 'cursor-pointer hover:text-brand-600 transition-colors' : ''} ${sortKey && sortConfig.key === sortKey ? 'text-brand-700' : ''}`}
            onClick={() => sortKey && handleSort(sortKey)}>
            {label}
            {sortKey && renderSortIcon(sortKey)}
          </div>
          {popover && (
            <Popover>
              <PopoverTrigger className="p-1 rounded-sm hover:bg-slate-200 transition-colors ml-1 focus:outline-none flex items-center justify-center">
                <LayoutGrid className={`h-3 w-3 ${active ? 'text-brand-600' : 'text-slate-400'}`} />
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3 shadow-xl bg-white border border-slate-200 rounded-xl z-50" align="start">{popover}</PopoverContent>
            </Popover>
          )}
        </div>
      </th>
    )
  }

  const renderRow = (r: Registro, isSubRow = false) => {
    const billed = r.status === 'facturado' || r.facturado === 1
    return (
      <tr key={r.key} onClick={() => onEventClick && onEventClick(r)}
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openMenuAt(e.clientX, e.clientY, r) }}
        className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${isSubRow ? 'bg-slate-50/30' : 'bg-white'} ${billed ? 'border-l-[3px] border-l-emerald-500' : 'border-l-[3px] border-l-transparent'}`}>
        <td className="w-10 px-2 py-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <button type="button" title="Opciones" onClick={(e) => { e.preventDefault(); e.stopPropagation(); const rect = e.currentTarget.getBoundingClientRect(); openMenuAt(rect.right + 4, rect.bottom + 4, r) }}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus:outline-none">
            <MoreVertical className="h-4 w-4" />
          </button>
        </td>
        <td className={`px-4 py-3 whitespace-nowrap ${isSubRow ? 'pl-6 border-l-[3px] border-l-brand-200' : ''}`}><KindBadge kind={r.kind} size="md" /></td>
        <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-medium">{r.fecha}<div className="text-[10px] font-semibold text-slate-400" data-folio>{folio(r.id, r.kind)}</div></td>
        <td className="px-4 py-3 text-slate-800 font-medium truncate max-w-[200px]" title={r.titulo}>{r.titulo}</td>
        <td className="px-4 py-3 text-slate-600 truncate max-w-[220px]" title={r.detalle}>{r.detalle}</td>
        <td className="px-4 py-3 whitespace-nowrap text-slate-800">
          {r.abogado_nombre ? (
            <div className="flex items-center gap-2">
              {r.abogado_foto_url
                ? <img src={r.abogado_foto_url} alt="" className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200" />
                : <div className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[10px] font-bold shrink-0 border border-brand-200">{r.abogado_nombre.charAt(0).toUpperCase()}</div>}
              <span>{r.abogado_nombre}</span>
            </div>
          ) : <span className="text-slate-400">—</span>}
        </td>
        <td className="px-4 py-3 text-slate-600 truncate max-w-[150px]" title={r.cliente_nombre || ''}>{r.cliente_nombre || <span className="text-slate-400">—</span>}</td>
        <td className="px-4 py-3 text-slate-600 truncate max-w-[180px]" title={r.proyecto_nombre}>{r.proyecto_nombre}</td>
        <td className="px-4 py-3 whitespace-nowrap text-right text-slate-600">{r.horas != null ? r.horas.toFixed(2) : <span className="text-slate-400">—</span>}</td>
        <td className="px-4 py-3 whitespace-nowrap text-center text-slate-600 font-medium text-xs">{r.moneda}</td>
        <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-slate-700">{formatMoney(r.monto || 0)}</td>
        <td className="px-4 py-3 whitespace-nowrap text-center">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border ${statusBadgeClass(r.status)}`}>
            {billed && <FileCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
            <span>{statusText(r)}</span>
          </span>
        </td>
      </tr>
    )
  }

  const HEADERS = ['Tipo', 'Fecha', 'Concepto', 'Detalle', 'Abogado', 'Cliente', 'Proyecto', 'Horas', 'Moneda', 'Monto', 'Estado']
  const rowValues = (r: Registro) => [KIND_LABEL[r.kind], r.fecha, r.titulo, r.detalle, r.abogado_nombre || '', r.cliente_nombre || '', r.proyecto_nombre, r.horas != null ? r.horas.toFixed(2) : '', r.moneda]
  const totalLabel = (t: { kind: Registro['kind']; moneda: string; count: number; horas: number }) => `${KIND_PLURAL[t.kind]} (${t.moneda}) · ${t.count}${t.kind === 'tiempo' ? ` · ${formatHours(t.horas)}` : ''}`

  const exportToCSV = () => {
    let csv = 'data:text/csv;charset=utf-8,﻿'
    const esc = (val: string | number | undefined | null) => `"${String(val ?? '').replace(/"/g, '""')}"`
    csv += HEADERS.join(',') + '\r\n'
    const pushRow = (r: Registro) => { csv += [...rowValues(r), r.monto || 0, statusText(r)].map(esc).join(',') + '\r\n' }
    if (groupBy && groupedEvents) {
      Object.entries(groupedEvents).forEach(([name, g]) => {
        csv += [`[GRUPO] ${GROUP_LABEL[groupBy]}: ${name}`, '', '', '', '', '', '', '', '', groupMoney(g.totals), ''].map(esc).join(',') + '\r\n'
        g.items.forEach(pushRow)
      })
    } else processedEvents.forEach(pushRow)
    if (processedEvents.length) {
      csv += '\r\n'
      totals.forEach(t => { csv += [`TOTAL ${totalLabel(t)}`, '', '', '', '', '', '', '', t.moneda, t.monto.toFixed(2), ''].map(esc).join(',') + '\r\n' })
    }
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csv))
    link.setAttribute('download', `reporte_consolidado_${new Date().getTime()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportToPDF = () => {
    const doc = new jsPDF('landscape')
    const body: any[] = []
    const pushRow = (r: Registro) => body.push([...rowValues(r), formatMoney(r.monto || 0), statusText(r)])
    if (groupBy && groupedEvents) {
      Object.entries(groupedEvents).forEach(([name, g]) => {
        body.push([
          { content: `[GRUPO] ${GROUP_LABEL[groupBy]}: ${name}`, colSpan: 9, styles: { fillColor: PDF_GROUP_BG, fontStyle: 'bold', textColor: PDF_GROUP_TEXT } },
          { content: groupMoney(g.totals), colSpan: 2, styles: { fillColor: PDF_GROUP_BG, fontStyle: 'bold', halign: 'right', textColor: PDF_GROUP_TEXT } },
        ])
        g.items.forEach(pushRow)
      })
    } else processedEvents.forEach(pushRow)
    const foot: any[] = totals.map(t => [
      { content: `TOTAL ${totalLabel(t)}:`, colSpan: 8, styles: { halign: 'right', fontStyle: 'bold', textColor: PDF_GROUP_TEXT } },
      { content: t.moneda, styles: { halign: 'center', fontStyle: 'bold', textColor: [71, 85, 105] } },
      { content: formatMoney(t.monto), styles: { halign: 'right', fontStyle: 'bold', textColor: PDF_GROUP_TEXT } },
      { content: '', styles: {} },
    ])
    autoTable(doc, {
      head: [HEADERS], body, foot: foot.length ? foot : undefined, showFoot: 'lastPage',
      headStyles: { fillColor: PDF_HEAD },
      footStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontStyle: 'bold', fontSize: 8.5 },
      styles: { fontSize: 7.5 }, theme: 'grid',
    })
    doc.save(`reporte_consolidado_${new Date().getTime()}.pdf`)
  }

  const chip = (key: string, text: string, onRemove: () => void) => (
    <span key={key} className="flex items-center gap-1 bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full text-xs font-medium border border-brand-100 shadow-sm">
      {text}
      <button onClick={onRemove} className="hover:bg-brand-200 rounded-full p-0.5 ml-1 transition-colors"><X className="h-3 w-3" /></button>
    </span>
  )
  const activeFilters = (dateRange.start ? 1 : 0) + (dateRange.end ? 1 : 0) + (textFilter ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)
  const clearAll = () => { setDateRange({ start: '', end: '' }); setTextFilter(''); setStatusFilter('all'); setGroupBy(null) }

  return (
    <div className="flex-1 flex flex-col bg-slate-50/50 p-2 sm:p-4 min-w-[900px] h-full overflow-hidden">
      <div className="flex justify-end gap-2 mb-2">
        <Button variant="outline" size="sm" onClick={exportToCSV} className="h-8 text-xs bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-sm">
          <Download className="h-3.5 w-3.5 mr-1.5 text-slate-500" /> Exportar CSV
        </Button>
        <Button variant="outline" size="sm" onClick={exportToPDF} className="h-8 text-xs bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-sm">
          <FileText className="h-3.5 w-3.5 mr-1.5 text-slate-500" /> Exportar PDF
        </Button>
      </div>

      {(activeFilters > 0 || groupBy) && (
        <div className="mb-3 flex items-center justify-between text-sm text-slate-600 bg-white/80 p-2 rounded-lg border border-slate-200/60 shadow-sm backdrop-blur-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-4 w-4 text-brand-500 shrink-0" />
            <span className="font-medium mr-2 shrink-0">({processedEvents.length}) resultados:</span>
            {groupBy && (
              <span className="flex items-center gap-1 bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full text-xs font-medium border border-amber-200 shadow-sm">
                <LayoutGrid className="h-3 w-3 mr-0.5" />
                Agrupado por: {GROUP_LABEL[groupBy]}
                <button onClick={() => setGroupBy(null)} className="hover:bg-amber-200 rounded-full p-0.5 ml-1 transition-colors"><X className="h-3 w-3" /></button>
              </span>
            )}
            {(dateRange.start || dateRange.end) && chip('fechas', `Fechas: ${dateRange.start || '...'} a ${dateRange.end || '...'}`, () => setDateRange({ start: '', end: '' }))}
            {textFilter && chip('texto', `Texto: ${textFilter}`, () => setTextFilter(''))}
            {statusFilter !== 'all' && chip('status', `Estado: ${STATUS_LABEL[statusFilter] || statusFilter}`, () => setStatusFilter('all'))}
          </div>
          <Button variant="ghost" size="sm" className="h-7 text-xs hover:text-red-600 hover:bg-red-50 shrink-0 ml-4" onClick={clearAll}>Limpiar todo</Button>
        </div>
      )}

      <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200/60 overflow-hidden flex flex-col relative">
        <div className="overflow-auto flex-1 custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50/95 backdrop-blur z-10 shadow-sm border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-2 py-3 text-center"><span className="sr-only">Acciones</span></th>
                {renderTh({ label: 'Tipo', sortKey: 'kind', groupKey: 'kind' })}
                {renderTh({
                  label: 'Fecha', sortKey: 'fecha', groupKey: 'fecha', filterActive: !!(dateRange.start || dateRange.end),
                  filterPopover: (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />Filtrar por rango de fecha</h4>
                      <div className="grid gap-2 text-sm">
                        <div><label className="text-xs text-slate-500 block mb-1">Desde</label><Input type="date" value={dateRange.start} onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))} className="h-8" /></div>
                        <div><label className="text-xs text-slate-500 block mb-1">Hasta</label><Input type="date" value={dateRange.end} onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))} className="h-8" /></div>
                      </div>
                      {renderGroupOption('fecha')}
                    </div>
                  ),
                })}
                {renderTh({
                  label: 'Concepto', sortKey: 'titulo', filterActive: !!textFilter,
                  filterPopover: (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm flex items-center gap-1.5"><Search className="h-3.5 w-3.5" />Buscar en concepto y detalle</h4>
                      <div className="flex gap-2">
                        <Input placeholder="Palabras clave..." value={textFilter} onChange={e => setTextFilter(e.target.value)} className="h-8" autoFocus />
                        {textFilter && <Button variant="ghost" size="icon" onClick={() => setTextFilter('')} className="h-8 w-8 shrink-0 hover:bg-red-50 hover:text-red-600"><X className="h-4 w-4" /></Button>}
                      </div>
                    </div>
                  ),
                })}
                <th className="px-4 py-3 font-semibold text-left">Detalle</th>
                {renderTh({ label: 'Abogado', sortKey: 'abogado_nombre', groupKey: 'abogado_nombre' })}
                {renderTh({ label: 'Cliente', sortKey: 'cliente_nombre', groupKey: 'cliente_nombre' })}
                {renderTh({ label: 'Proyecto', sortKey: 'proyecto_nombre', groupKey: 'proyecto_nombre' })}
                {renderTh({ label: 'Horas', sortKey: 'horas', align: 'right' })}
                {renderTh({ label: 'Moneda', sortKey: 'moneda', groupKey: 'moneda', align: 'center' })}
                {renderTh({ label: 'Monto', sortKey: 'monto', align: 'right' })}
                {renderTh({
                  label: 'Estado', sortKey: 'status', groupKey: 'status', align: 'center', filterActive: statusFilter !== 'all',
                  filterPopover: (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm">Estado del registro</h4>
                      <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val || 'all')}>
                        <SelectTrigger className="h-8"><SelectValue placeholder="Todos" /></SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 shadow-lg z-50">
                          <SelectItem value="all">Todos</SelectItem>
                          {Object.entries(STATUS_LABEL).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      {renderGroupOption('status')}
                    </div>
                  ),
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 bg-white text-sm">
              {processedEvents.length === 0 ? (
                <tr><td colSpan={COLS} className="px-4 py-8 text-center text-slate-500">No se encontraron registros que coincidan con los filtros.</td></tr>
              ) : groupBy && groupedEvents ? (
                Object.entries(groupedEvents).map(([name, g]) => {
                  const collapsed = collapsedGroups.has(name)
                  return (
                    <React.Fragment key={`group-${name}`}>
                      <tr className="bg-brand-50/60 border-y border-brand-100 cursor-pointer hover:bg-brand-100/60 transition-colors" onClick={() => toggleGroup(name)}>
                        <td colSpan={COLS - 3} className="px-4 py-3 font-semibold text-brand-900">
                          <div className="flex items-center gap-2">
                            {collapsed ? <ChevronRight className="h-4 w-4 text-brand-500" /> : <ChevronDown className="h-4 w-4 text-brand-500" />}
                            {name}
                            <span className="text-xs text-brand-500 font-normal ml-1">({g.items.length} {g.items.length === 1 ? 'registro' : 'registros'})</span>
                          </div>
                        </td>
                        <td colSpan={2} className="px-4 py-3 text-right font-bold text-brand-900 whitespace-nowrap">{groupMoney(g.totals)}</td>
                        <td className="px-4 py-3"></td>
                      </tr>
                      {!collapsed && g.items.map(r => renderRow(r, true))}
                    </React.Fragment>
                  )
                })
              ) : processedEvents.map(r => renderRow(r))}
            </tbody>

            {processedEvents.length > 0 && (
              <tfoot className="sticky bottom-0 bg-slate-50/95 backdrop-blur border-t-2 border-brand-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
                {totals.map(t => (
                  <tr key={`${t.kind}-${t.moneda}`} className="border-b border-slate-200/50 last:border-0">
                    <td colSpan={COLS - 3} className="px-4 py-2.5 text-right font-bold text-slate-600 uppercase tracking-wider text-xs">
                      <span className="inline-flex items-center gap-2 justify-end">
                        <KindBadge kind={t.kind} />
                        <span className="text-brand-700">{t.count} {t.count === 1 ? 'registro' : 'registros'}{t.kind === 'tiempo' ? ` · ${formatHours(t.horas)}` : ''}</span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-bold text-slate-500 text-xs">{t.moneda}</td>
                    <td className="px-4 py-2.5 text-right font-black text-brand-700 text-[15px]">{formatMoney(t.monto)}</td>
                    <td></td>
                  </tr>
                ))}
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {contextMenu.isOpen && contextMenu.event && (
        <div className="fixed z-50 min-w-[170px] bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 animate-in fade-in zoom-in-95 duration-100 text-xs font-medium"
          style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(e) => e.stopPropagation()}>
          <button type="button" className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 hover:text-brand-600 flex items-center gap-2.5 transition-colors"
            onClick={() => { const evt = contextMenu.event!; setContextMenu(prev => ({ ...prev, isOpen: false })); if (onEdit) onEdit(evt) }}>
            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
            <span>Editar en su captura</span>
          </button>
        </div>
      )}
    </div>
  )
}

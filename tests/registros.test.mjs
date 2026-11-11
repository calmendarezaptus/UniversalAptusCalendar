import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const toModule = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const typesUrl = toModule(read('../src/types.ts'))
const types = await import(typesUrl)
const api = await import(toModule(read('../src/lib/api.ts')
  .replace("from '../types'", `from '${typesUrl}'`).replace("from '../types'", `from '${typesUrl}'`)
  .replace('import.meta.env.DEV', 'true').replace('import.meta.env.VITE_API_BASE_URL', 'undefined')
  .replace('import.meta.env.VITE_TIME_ENTRY_URL', 'undefined').replace('import.meta.env.VITE_EXPENSE_ENTRY_URL', 'undefined').replace('import.meta.env.VITE_FIXED_FEE_ENTRY_URL', 'undefined')))

const tiempo = { id: 78, fecha: '2026-10-12', horas: 1.5, importe: 1200, tarifa_aplicada: 800, moneda: 'MXN', tarea: 'Corporativo', descripcion: 'Acta', facturable: 1, abogado_id: 6, abogado_nombre: 'Ana', proyecto_id: 8, proyecto_nombre: 'Avolar', cliente_id: 2, cliente_nombre: 'Avolar SA', status: 'en_prebill', prebill_id: 7, facturado: 0, liberado: 1 }
const gasto = { id: 31, fecha: '2026-11-09', monto: 2500, moneda: 'MXN', categoria_nombre: 'Mensajería', descripcion: 'Envío', facturable: 1, abogado_id: null, proyecto_id: 1, proyecto_nombre: 'Asunto', cliente_id: 2, cliente_nombre: 'Avolar SA', status: 'capturado', prebill_id: null, facturado: 0, liberado: 0 }
const cargo = { id: 13, fecha: '2026-10-01', monto: 25000, moneda: 'MXN', concepto: 'Iguala 2026-10', periodo: '2026-10', proyecto_id: 25, proyecto_nombre: 'Iguala corporativa', proyecto_tipo_cobro: 'iguala', status: 'facturado', prebill_id: 7, facturado: 1, liberado: 1 }

test('normaliza los tres tipos con llave única por tipo', () => {
  const t = types.fromTiempo(tiempo), g = types.fromGasto(gasto), c = types.fromCargo(cargo)
  assert.deepEqual([t.key, g.key, c.key], ['tiempo-78', 'gasto-31', 'cargo-13'])
  assert.equal(t.monto, 1200); assert.equal(t.horas, 1.5); assert.equal(t.titulo, 'Corporativo')
  assert.equal(g.titulo, 'Mensajería'); assert.equal(g.horas, null)
  assert.equal(c.titulo, 'Iguala 2026-10'); assert.equal(c.detalle, 'Iguala 2026-10'); assert.equal(c.abogado_id, null)
  assert.equal(types.fromTiempo({ ...tiempo, importe: undefined }).monto, 1200)
})

test('el cliente de los cargos fijos sale del catálogo de proyectos', () => {
  const [c] = types.withClients([types.fromCargo(cargo)], [{ id: 25, cliente_id: 2, cliente_nombre: 'Cliente de Prueba' }])
  assert.equal(c.cliente_id, '2'); assert.equal(c.cliente_nombre, 'Cliente de Prueba')
})

test('carga los tres listados; si uno falla se muestran los otros y se avisa', async () => {
  const urls = []
  globalThis.fetch = async url => {
    urls.push(url)
    if (url.endsWith('/gastos')) return { ok: false, status: 502, json: async () => ({ error: 'x' }) }
    return { ok: true, status: 200, json: async () => (url.endsWith('/tiempos') ? [tiempo] : [cargo]) }
  }
  const { registros, errors } = await api.fetchRegistros('636939444')
  assert.deepEqual(urls.sort(), ['/api/636939444/cargos-fijos', '/api/636939444/gastos', '/api/636939444/tiempos'])
  assert.deepEqual(registros.map(r => r.key), ['tiempo-78', 'cargo-13'])
  assert.deepEqual(errors, ['gasto'])
})

test('editar abre la captura de cada área con su parámetro', () => {
  globalThis.window = { location: { href: 'https://universal-aptus-calendar.onslate.com/?organization_id=1' } }
  const t = new URL(api.entryUrl('636939444', 'tiempo', 78))
  const g = new URL(api.entryUrl('636939444', 'gasto', 31))
  const c = new URL(api.entryUrl('636939444', 'cargo', 13))
  assert.equal(t.origin, 'https://universal-aptus-timeentry.onslate.com'); assert.equal(t.searchParams.get('tiempo_id'), '78')
  assert.equal(g.origin, 'https://universal-aptus-expenseentry.onslate.com'); assert.equal(g.searchParams.get('gasto_id'), '31')
  assert.equal(c.origin, 'https://universal-aptus-fixedfeeentry.onslate.com'); assert.equal(c.searchParams.get('cargo_id'), '13')
  assert.equal(t.searchParams.get('origin'), 'https://universal-aptus-calendar.onslate.com/?organization_id=636939444')
})

test('candado y totales por tipo y moneda', () => {
  assert.match(types.lockReason(types.fromTiempo(tiempo)), /tiempo.*Prebill #7/)
  assert.match(types.lockReason(types.fromCargo(cargo)), /cargo ya está facturado/)
  assert.equal(types.lockReason(types.fromGasto(gasto)), null)
  const rows = [types.fromTiempo(tiempo), types.fromTiempo({ ...tiempo, id: 79, horas: 2, importe: 1600 }), types.fromGasto(gasto), types.fromCargo(cargo)]
  assert.deepEqual(types.totalsByKind(rows), [
    { kind: 'tiempo', moneda: 'MXN', count: 2, monto: 2800, horas: 3.5 },
    { kind: 'gasto', moneda: 'MXN', count: 1, monto: 2500, horas: 0 },
    { kind: 'cargo', moneda: 'MXN', count: 1, monto: 25000, horas: 0 },
  ])
})

# Calendario Consolidado (Unified Calendar)

Lista y calendario (mes, semana, día) de **tiempos, gastos y honorarios fijos** en una sola
pantalla. Mismo stack, componentes y diseño que los calendarios de cada área: React + Vite +
TypeScript, Tailwind CSS v3, shadcn/ui (`base-nova`, Base UI), lucide, jsPDF y fuente Geist. Tema
por omisión **Violeta**; cada tipo de registro conserva el color de su área (Tiempos índigo, Gastos
turquesa, Honorarios fijos ámbar).

## Qué hace

- **Filtro por tipo** en el encabezado (tiempos / gastos / honorarios fijos; al menos uno activo),
  además de cliente, proyecto y abogado. El filtro de abogado oculta los honorarios fijos (no tienen abogado).
- **Lista** con columnas Tipo, Fecha, Concepto, Detalle, Abogado, Cliente, Proyecto, Horas, Moneda,
  Monto y Estado; orden, filtros (fechas, texto, estado), agrupación y totales **por tipo y moneda**
  (con horas en tiempos). Exportación a CSV y PDF.
- **Calendario** de mes, semana y día con totales por día.
- **Editar** abre la captura del área (`tiempo_id`, `gasto_id` o `cargo_id`) con `origin` para
  regresar aquí; **Agregar** permite elegir el área. Aquí **no se borra**: se hace en el calendario
  de cada área. La función de este proyecto solo lee.
- Si uno de los tres listados falla, se muestran los otros y se avisa cuál faltó.

En tiempos, el monto es el **importe** (horas × tarifa). La API de cargos fijos no trae el cliente:
se completa con el catálogo de proyectos.

## Llamadas al backend (función `aptus_overview_services`)

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/{org}/tiempos`, `/{org}/gastos`, `/{org}/cargos-fijos` | Registros |
| GET | `/{org}/clientes`, `/{org}/proyectos`, `/{org}/abogados` | Filtros, cliente de los cargos y fotos (caché 6 h) |

## Variables de entorno (opcionales)

| Variable | Por omisión |
|---|---|
| `VITE_API_BASE_URL` | `https://overviewforaptusfinancials-730085095.development.catalystserverless.com/server/aptus_overview_services` |
| `VITE_TIME_ENTRY_URL` | `https://universal-aptus-timeentry.onslate.com/` |
| `VITE_EXPENSE_ENTRY_URL` | `https://universal-aptus-expenseentry.onslate.com/` |
| `VITE_FIXED_FEE_ENTRY_URL` | `https://universal-aptus-fixedfeeentry.onslate.com/` |

## Comandos

```bash
npm install
npm run dev      # servidor de desarrollo (proxy /api)
npm test         # pruebas de src/types y src/lib (node:test)
npm run build    # compilación para la Slate (dist/)
```

## Proyecto

Forma parte del proyecto de Catalyst **Consolidado**. Configuración, despliegue y pendientes:
`04-consolidado/PROYECTO.md` en el repositorio de trabajo `AptusWidgets`.

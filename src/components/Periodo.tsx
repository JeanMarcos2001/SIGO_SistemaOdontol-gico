import { etiquetaPeriodo, periodoDe, type Periodo, type Preset } from '../lib/periodo'
import { Campo } from './ui'
import { inputCls } from '../lib/utils'

const PRESETS: { id: Preset; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: 'trimestre', label: 'Este trimestre' },
  { id: 'custom', label: 'Personalizado' },
]

export function FiltroPeriodo({ valor, onCambio }: { valor: Periodo; onCambio: (p: Periodo) => void }) {
  const invalido = valor.desde > valor.hasta
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-white p-0.5 text-sm" role="group" aria-label="Periodo del reporte">
        {PRESETS.map((o) => (
          <button key={o.id} type="button" aria-pressed={valor.preset === o.id} onClick={() => onCambio(periodoDe(o.id, valor))}
            className={`rounded-md px-3 py-1.5 font-medium transition ${valor.preset === o.id ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {o.label}
          </button>
        ))}
      </div>
      {valor.preset === 'custom' && (
        <>
          <Campo label="Desde"><input type="date" className={inputCls(invalido ? 'x' : undefined)} value={valor.desde} onChange={(e) => onCambio({ ...valor, desde: e.target.value })} /></Campo>
          <Campo label="Hasta"><input type="date" className={inputCls(invalido ? 'x' : undefined)} value={valor.hasta} onChange={(e) => onCambio({ ...valor, hasta: e.target.value })} /></Campo>
        </>
      )}
      <span className="pb-2 text-sm text-slate-500">{invalido ? <b className="text-red-600">La fecha inicial es posterior a la final.</b> : etiquetaPeriodo(valor)}</span>
    </div>
  )
}

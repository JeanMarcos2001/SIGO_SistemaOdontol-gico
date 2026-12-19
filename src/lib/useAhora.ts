import { useSyncExternalStore } from 'react'

/** Reloj compartido: avisa a los componentes suscritos una vez por minuto para refrescar lo que depende de la hora */
let marca = Date.now()
const oyentes = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

const suscribir = (f: () => void) => {
  if (oyentes.size === 0) {
    marca = Date.now()
    timer = setInterval(() => { marca = Date.now(); oyentes.forEach((o) => o()) }, 60_000)
  }
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
    if (oyentes.size === 0) clearInterval(timer)
  }
}

/** Instante actual (ms) que se actualiza cada minuto */
export const useAhora = () => useSyncExternalStore(suscribir, () => marca)

/** Fecha de hoy 'YYYY-MM-DD' que se actualiza sola */
export const useHoyISO = () => {
  const d = new Date(useAhora())
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

import { useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { Pagina } from '../types'

/** Cada pantalla tiene su propia ruta: /dashboard, /citas, /clinica... */
export const rutaDe = (p: Pagina, pacienteId?: string | null) =>
  pacienteId ? `/${p}?paciente=${encodeURIComponent(pacienteId)}` : `/${p}`

export const paginaDeRuta = (pathname: string) => pathname.split('/')[1] as Pagina

export const useIrA = () => {
  const navigate = useNavigate()
  return useCallback((p: Pagina, pacienteId?: string | null) => navigate(rutaDe(p, pacienteId)), [navigate])
}

/** Paciente seleccionado al llegar desde otra pantalla (?paciente=ID) */
export const usePacienteCtx = () => useSearchParams()[0].get('paciente')

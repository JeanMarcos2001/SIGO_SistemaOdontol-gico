import { useStore } from '../storeContext'
import { useAhora } from './useAhora'
import { dateTimeISO, mensajeRecordatorio } from './utils'
import type { Cita, Odontologo, Paciente, RecordatorioEnviado } from '../types'

export interface ItemRecordatorio {
  cita: Cita
  paciente: Paciente
  odontologo: Odontologo
  mensaje: string
  enviados: RecordatorioEnviado[]
}

/** HU28: recordatorios automáticos de citas programadas en las próximas `horas` */
export function useRecordatorios(horas: number): ItemRecordatorio[] {
  const { usuario, citas, pacientes, odontologos, recordatorios } = useStore()
  const ahoraMs = useAhora()
  const ahora = dateTimeISO(new Date(ahoraMs))
  const limite = dateTimeISO(new Date(ahoraMs + horas * 36e5))
  return citas
    .filter((c) => c.estado === 'Programada' && c.inicio > ahora && c.inicio <= limite)
    .filter((c) => {
      if (usuario?.rol === 'paciente') return c.pacienteId === usuario.pacienteId
      if (usuario?.rol === 'odontologo') return c.odontologoId === usuario.odontologoId
      return true
    })
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .flatMap((cita) => {
      const paciente = pacientes.find((p) => p.id === cita.pacienteId)
      const odontologo = odontologos.find((o) => o.id === cita.odontologoId)
      if (!paciente || !odontologo) return []
      return [{
        cita, paciente, odontologo,
        mensaje: mensajeRecordatorio(paciente.nombres.split(' ')[0], cita, odontologo.nombre, odontologo.especialidad),
        enviados: recordatorios.filter((r) => r.citaId === cita.id),
      }]
    })
}

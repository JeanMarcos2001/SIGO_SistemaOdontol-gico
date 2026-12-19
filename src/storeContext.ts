import { createContext, useContext } from 'react'
import type {
  Antecedentes, Atencion, Cita, EstadoDiente, EstadoTratamiento, Horario, Odontograma, Odontologo, Pagina,
  Pago, Paciente, RecordatorioEnviado, Rol, Servicio, Tratamiento, Usuario,
} from './types'

export const PERMISOS: Record<Rol, Pagina[]> = {
  admin: ['dashboard', 'pacientes', 'personal', 'citas', 'clinica', 'finanzas', 'admin'],
  recepcion: ['pacientes', 'personal', 'citas'],
  odontologo: ['citas', 'clinica'],
  finanzas: ['finanzas'],
  paciente: ['portal'],
}

export const ROL_LABEL: Record<Rol, string> = {
  admin: 'Administrador',
  recepcion: 'Recepcionista',
  odontologo: 'Odontólogo',
  finanzas: 'Finanzas / Caja',
  paciente: 'Paciente',
}

export interface SlotAgenda { hora: string; estado: 'libre' | 'ocupado' | 'pasado'; cita?: Cita }

export interface Toast { id: number; msg: string; tipo: 'ok' | 'error' | 'info' }

export type NuevoPaciente = Omit<Paciente, 'id'>

export interface Store {
  // sesión y navegación
  usuario: Usuario | null
  cargando: boolean
  entrar: (email: string, clave: string) => Promise<string | null>
  logout: () => void
  // datos
  usuarios: Usuario[]
  pacientes: Paciente[]
  odontologos: Odontologo[]
  horarios: Horario[]
  citas: Cita[]
  atenciones: Atencion[]
  tratamientos: Tratamiento[]
  pagos: Pago[]
  servicios: Servicio[]
  odontogramas: Record<string, Odontograma>
  // acciones
  docExiste: (tipo: string, doc: string, ignorarId?: string) => boolean
  guardarPaciente: (p: NuevoPaciente, id?: string) => Paciente
  guardarAntecedentes: (pacienteId: string, a: Antecedentes) => void
  guardarOdontologo: (o: Omit<Odontologo, 'id'>, id?: string) => string | null
  agregarHorario: (h: Omit<Horario, 'id'>) => string | null
  quitarHorario: (id: string) => string | null
  slotsDisponibles: (odontologoId: string, fecha: string, ignorarCitaId?: string) => string[]
  crearCita: (c: Omit<Cita, 'id' | 'estado' | 'duracion'>) => string | null
  reprogramarCita: (id: string, odontologoId: string, fecha: string, hora: string) => string | null
  cancelarCita: (id: string) => 'Cancelada' | 'Perdida'
  registrarAsistencia: (id: string, estado: 'Asistió' | 'No asistió' | 'Programada') => string | null
  agendaDia: (odontologoId: string, fecha: string, ignorarCitaId?: string) => SlotAgenda[]
  conflictoCita: (odontologoId: string, fecha: string, hora: string, ignorarCitaId?: string) => Cita | undefined
  conflictoPaciente: (pacienteId: string, fecha: string, hora: string, ignorarCitaId?: string) => Cita | undefined
  bloqueoReprogramacion: (cita: Cita) => string | null
  recordatorios: RecordatorioEnviado[]
  enviarRecordatorio: (citaId: string, canal?: 'WhatsApp' | 'Correo') => void
  guardarAtencion: (a: Omit<Atencion, 'id'>) => void
  agregarTratamiento: (t: Omit<Tratamiento, 'id'>) => string | null
  cambiarEstadoTratamiento: (id: string, e: EstadoTratamiento) => void
  marcarDiente: (pacienteId: string, pieza: string, estado: EstadoDiente) => void
  saldoTratamiento: (id: string) => number
  registrarPago: (p: Omit<Pago, 'id' | 'serie' | 'correlativo'>) => Pago
  actualizarUsuario: (id: string, cambios: Partial<Usuario>) => void
  guardarServicio: (s: Omit<Servicio, 'id'>, id?: string) => void
  // avisos
  toasts: Toast[]
  aviso: (msg: string, tipo?: Toast['tipo']) => void
}

export const Ctx = createContext<Store | null>(null)

export const useStore = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fuera de StoreProvider')
  return s
}

export const paginaInicial = (rol: Rol): Pagina => PERMISOS[rol][0]

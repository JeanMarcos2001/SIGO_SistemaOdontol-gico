import { supabase } from '../lib/supabase'
import { dateTimeISO } from '../lib/utils'
import type {
  Atencion, Cita, Horario, Odontograma, Odontologo, Paciente, Pago, RecordatorioEnviado, Servicio, Tratamiento, Usuario,
} from '../types'

/** Fila tal como la devuelve Supabase (columnas en snake_case) */
type Fila = Record<string, any>

const hm = (t: string) => t.slice(0, 5)
const inicioLocal = (t: string) => t.slice(0, 16)

/** Filas de la base de datos → tipos de la aplicación */
export const desdeDb = {
  usuario: (r: Fila): Usuario => ({
    id: r.id, nombre: r.nombre, email: r.email, rol: r.rol, activo: r.activo,
    odontologoId: r.odontologo_id ?? undefined, pacienteId: r.paciente_id ?? undefined,
  }),
  paciente: (r: Fila): Paciente => ({
    id: r.id, tipoDoc: r.tipo_doc, doc: r.doc, nombres: r.nombres, apellidos: r.apellidos, nacimiento: r.nacimiento,
    telefono: r.telefono, email: r.email, direccion: r.direccion,
    emergenciaNombre: r.emergencia_nombre, emergenciaTel: r.emergencia_tel,
    antecedentes: { alergias: r.alergias, enfermedades: r.enfermedades, medicacion: r.medicacion },
  }),
  odontologo: (r: Fila): Odontologo => ({
    id: r.id, nombre: r.nombre, cmp: r.cmp, especialidad: r.especialidad, telefono: r.telefono, activo: r.activo,
  }),
  horario: (r: Fila): Horario => ({ id: r.id, odontologoId: r.odontologo_id, dia: r.dia, inicio: hm(r.inicio), fin: hm(r.fin) }),
  cita: (r: Fila): Cita => ({
    id: r.id, pacienteId: r.paciente_id, odontologoId: r.odontologo_id, inicio: inicioLocal(r.inicio),
    duracion: r.duracion, estado: r.estado, motivo: r.motivo,
  }),
  recordatorio: (r: Fila): RecordatorioEnviado => ({
    id: r.id, citaId: r.cita_id, enviado: dateTimeISO(new Date(r.enviado)), canal: r.canal,
  }),
  atencion: (r: Fila): Atencion => ({
    id: r.id, citaId: r.cita_id ?? undefined, pacienteId: r.paciente_id, odontologoId: r.odontologo_id, fecha: r.fecha,
    motivo: r.motivo, cie10: r.cie10, diagnostico: r.diagnostico, observaciones: r.observaciones, receta: r.receta,
  }),
  tratamiento: (r: Fila): Tratamiento => ({
    id: r.id, pacienteId: r.paciente_id, odontologoId: r.odontologo_id, servicioId: r.servicio_id,
    descripcion: r.descripcion, pieza: r.pieza, fecha: r.fecha, costo: Number(r.costo), estado: r.estado,
  }),
  servicio: (r: Fila): Servicio => ({ id: r.id, nombre: r.nombre, tarifa: Number(r.tarifa) }),
  pago: (r: Fila): Pago => ({
    id: r.id, pacienteId: r.paciente_id, tratamientoId: r.tratamiento_id, concepto: r.concepto, monto: Number(r.monto),
    metodo: r.metodo, fecha: r.fecha, serie: r.serie, correlativo: r.correlativo,
  }),
}

/** Tipos de la aplicación → filas de la base de datos */
export const haciaDb = {
  paciente: (p: Paciente) => ({
    id: p.id, tipo_doc: p.tipoDoc, doc: p.doc.trim(), nombres: p.nombres, apellidos: p.apellidos, nacimiento: p.nacimiento,
    telefono: p.telefono, email: p.email, direccion: p.direccion,
    emergencia_nombre: p.emergenciaNombre, emergencia_tel: p.emergenciaTel,
    alergias: p.antecedentes.alergias, enfermedades: p.antecedentes.enfermedades, medicacion: p.antecedentes.medicacion,
  }),
  odontologo: (o: Odontologo) => ({
    id: o.id, nombre: o.nombre, cmp: o.cmp, especialidad: o.especialidad, telefono: o.telefono, activo: o.activo,
  }),
  horario: (h: Horario) => ({ id: h.id, odontologo_id: h.odontologoId, dia: h.dia, inicio: h.inicio, fin: h.fin }),
  cita: (c: Cita) => ({
    id: c.id, paciente_id: c.pacienteId, odontologo_id: c.odontologoId, inicio: c.inicio,
    duracion: c.duracion, estado: c.estado, motivo: c.motivo,
  }),
  atencion: (a: Atencion) => ({
    id: a.id, cita_id: a.citaId ?? null, paciente_id: a.pacienteId, odontologo_id: a.odontologoId, fecha: a.fecha,
    motivo: a.motivo, cie10: a.cie10, diagnostico: a.diagnostico, observaciones: a.observaciones, receta: a.receta,
  }),
  tratamiento: (t: Tratamiento) => ({
    id: t.id, paciente_id: t.pacienteId, odontologo_id: t.odontologoId, servicio_id: t.servicioId,
    descripcion: t.descripcion, pieza: t.pieza, fecha: t.fecha, costo: t.costo, estado: t.estado,
  }),
  servicio: (s: Servicio) => ({ id: s.id, nombre: s.nombre, tarifa: s.tarifa }),
  pago: (p: Pago) => ({
    id: p.id, paciente_id: p.pacienteId, tratamiento_id: p.tratamientoId, concepto: p.concepto, monto: p.monto,
    metodo: p.metodo, fecha: p.fecha, serie: p.serie, correlativo: p.correlativo,
  }),
}

const traer = async (tabla: string) => {
  const { data, error } = await supabase.from(tabla).select()
  if (error) throw new Error(`${tabla}: ${error.message}`)
  return data as Fila[]
}

/** Horas ocupadas por otros: quien reserva no ve las citas ajenas, solo qué bloques ya no están libres */
const ocupacionAjena = async (propias: Set<string>): Promise<Cita[]> => {
  const desde = dateTimeISO(new Date()).slice(0, 10)
  const { data, error } = await supabase.rpc('ocupacion_agenda', { p_desde: desde })
  if (error) throw new Error(`ocupacion_agenda: ${error.message}`)
  return (data as Fila[])
    .filter((f) => !propias.has(f.id))
    .map((f) => ({
      id: f.id, pacienteId: '', odontologoId: f.odontologo_id, inicio: inicioLocal(f.inicio),
      duracion: (Date.parse(f.fin) - Date.parse(f.inicio)) / 60000, estado: 'Programada' as const, motivo: '',
    }))
}

export async function cargarTodo() {
  const [perfiles, pacientes, odontologos, horarios, citas, recordatorios, atenciones, tratamientos, servicios, dientes, pagos] =
    await Promise.all(
      ['perfiles', 'pacientes', 'odontologos', 'horarios', 'citas', 'recordatorios', 'atenciones', 'tratamientos', 'servicios', 'odontograma_dientes', 'pagos'].map(traer),
    )
  const odontogramas: Record<string, Odontograma> = {}
  dientes.forEach((d) => { (odontogramas[d.paciente_id] ??= {})[d.pieza] = d.estado })
  const misCitas = citas.map(desdeDb.cita)
  const esPaciente = perfiles.length === 1 && perfiles[0].rol === 'paciente'
  const ajenas = esPaciente ? await ocupacionAjena(new Set(misCitas.map((c) => c.id))) : []
  return {
    usuarios: perfiles.map(desdeDb.usuario),
    pacientes: pacientes.map(desdeDb.paciente),
    odontologos: odontologos.map(desdeDb.odontologo),
    horarios: horarios.map(desdeDb.horario),
    citas: [...misCitas, ...ajenas],
    recordatorios: recordatorios.map(desdeDb.recordatorio),
    atenciones: atenciones.map(desdeDb.atencion),
    tratamientos: tratamientos.map(desdeDb.tratamiento),
    servicios: servicios.map(desdeDb.servicio),
    pagos: pagos.map(desdeDb.pago),
    odontogramas,
  }
}

export type Datos = Awaited<ReturnType<typeof cargarTodo>>

export const SIN_DATOS: Datos = {
  usuarios: [], pacientes: [], odontologos: [], horarios: [], citas: [], recordatorios: [],
  atenciones: [], tratamientos: [], servicios: [], pagos: [], odontogramas: {},
}

import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import {
  ATENCIONES, HORARIOS, ODONTOGRAMAS, ODONTOLOGOS, PACIENTES, PAGOS, SERVICIOS, TRATAMIENTOS, crearCitas,
} from '../src/data/mock.ts'

const db = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!)
const { error: e0 } = await db.auth.signInWithPassword({ email: 'admin@saludbucal.pe', password: 'demo123' })
if (e0) throw e0

const ids = new Map<string, string>()
const id = (viejo: string) => { if (!ids.has(viejo)) ids.set(viejo, randomUUID()); return ids.get(viejo)! }

async function insertar(tabla: string, filas: object[]) {
  for (let i = 0; i < filas.length; i += 100) {
    const { error } = await db.from(tabla).insert(filas.slice(i, i + 100))
    if (error) throw new Error(`${tabla}: ${error.message}`)
  }
  console.log(tabla, filas.length)
}

await insertar('servicios', SERVICIOS.map((s) => ({ id: id(s.id), nombre: s.nombre, tarifa: s.tarifa })))
await insertar('odontologos', ODONTOLOGOS.map((o) => ({ id: id(o.id), nombre: o.nombre, cmp: o.cmp, especialidad: o.especialidad, telefono: o.telefono, activo: o.activo })))
await insertar('pacientes', PACIENTES.map((p) => ({
  id: id(p.id), tipo_doc: p.tipoDoc, doc: p.doc, nombres: p.nombres, apellidos: p.apellidos, nacimiento: p.nacimiento,
  telefono: p.telefono, email: p.email, direccion: p.direccion, emergencia_nombre: p.emergenciaNombre, emergencia_tel: p.emergenciaTel,
  alergias: p.antecedentes.alergias, enfermedades: p.antecedentes.enfermedades, medicacion: p.antecedentes.medicacion,
})))
await insertar('horarios', HORARIOS.map((h) => ({ id: id(h.id), odontologo_id: id(h.odontologoId), dia: h.dia, inicio: h.inicio, fin: h.fin })))
await insertar('citas', crearCitas().map((c) => ({
  id: id(c.id), paciente_id: id(c.pacienteId), odontologo_id: id(c.odontologoId), inicio: c.inicio, duracion: c.duracion, estado: c.estado, motivo: c.motivo,
})))
await insertar('tratamientos', TRATAMIENTOS().map((t) => ({
  id: id(t.id), paciente_id: id(t.pacienteId), odontologo_id: id(t.odontologoId), servicio_id: id(t.servicioId),
  descripcion: t.descripcion, pieza: t.pieza, fecha: t.fecha, costo: t.costo, estado: t.estado,
})))
await insertar('atenciones', ATENCIONES().map((a) => ({
  id: id(a.id), cita_id: a.citaId ? id(a.citaId) : null, paciente_id: id(a.pacienteId), odontologo_id: id(a.odontologoId),
  fecha: a.fecha, motivo: a.motivo, cie10: a.cie10, diagnostico: a.diagnostico, observaciones: a.observaciones, receta: a.receta,
})))
await insertar('pagos', PAGOS().map((p) => ({
  id: id(p.id), paciente_id: id(p.pacienteId), tratamiento_id: id(p.tratamientoId), concepto: p.concepto, monto: p.monto,
  metodo: p.metodo, fecha: p.fecha, serie: p.serie, correlativo: p.correlativo,
})))
await insertar('odontograma_dientes', Object.entries(ODONTOGRAMAS()).flatMap(([pac, dientes]) =>
  Object.entries(dientes).map(([pieza, estado]) => ({ paciente_id: id(pac), pieza, estado }))))

console.log('Mapa de ids para perfiles:', JSON.stringify({ o1: id('o1'), o2: id('o2'), p1: id('p1') }))

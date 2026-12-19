import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  Antecedentes, Atencion, Cita, EstadoDiente, EstadoTratamiento, Horario, Odontograma, Odontologo, Paciente,
  Pago, RecordatorioEnviado, Servicio, Tratamiento, Usuario,
} from './types'
import { Ctx, type NuevoPaciente, type Store, type SlotAgenda, type Toast } from './storeContext'
import { SIN_DATOS, cargarTodo, haciaDb, type Datos } from './data/repositorio'
import { supabase } from './lib/supabase'
import { DIAS, HORAS_ANTICIPACION, aMin, dateTimeISO, deMin, horasHasta, ocupaHorario, parseFecha, seSolapan } from './lib/utils'

let seq = 0
const nuevoId = () => crypto.randomUUID()

export function StoreProvider({ children }: { children: ReactNode }) {
  /** undefined: aún se verifica la sesión · null: sin sesión */
  const [authId, setAuthId] = useState<string | null | undefined>(undefined)
  /** Id del usuario cuyos datos ya se cargaron */
  const [cargadoPara, setCargadoPara] = useState<string | null>(null)
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [odontologos, setOdontologos] = useState<Odontologo[]>([])
  const [horarios, setHorarios] = useState<Horario[]>([])
  const [citas, setCitas] = useState<Cita[]>([])
  const [atenciones, setAtenciones] = useState<Atencion[]>([])
  const [tratamientos, setTratamientos] = useState<Tratamiento[]>([])
  const [pagos, setPagos] = useState<Pago[]>([])
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [odontogramas, setOdontogramas] = useState<Record<string, Odontograma>>({})
  const [recordatorios, setRecordatorios] = useState<RecordatorioEnviado[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  /** Las escrituras a Supabase se encadenan para que lleguen en el mismo orden en que se hicieron */
  const cola = useRef<Promise<unknown>>(Promise.resolve())

  const usuario = useMemo(() => usuarios.find((u) => u.id === authId && u.activo) ?? null, [usuarios, authId])
  const cargando = authId === undefined || (authId !== null && cargadoPara !== authId)

  const aviso = useCallback((msg: string, tipo: Toast['tipo'] = 'ok') => {
    const id = ++seq
    setToasts((t) => [...t, { id, msg, tipo }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  const aplicar = useCallback((d: Datos) => {
    setUsuarios(d.usuarios); setPacientes(d.pacientes); setOdontologos(d.odontologos); setHorarios(d.horarios)
    setCitas(d.citas); setRecordatorios(d.recordatorios); setAtenciones(d.atenciones); setTratamientos(d.tratamientos)
    setServicios(d.servicios); setPagos(d.pagos); setOdontogramas(d.odontogramas)
  }, [])

  const recargar = useCallback(async () => {
    try {
      aplicar(await cargarTodo())
    } catch (e) {
      aviso(`No se pudieron actualizar los datos: ${e instanceof Error ? e.message : 'error de conexión'}`, 'error')
    }
  }, [aplicar, aviso])

  /** Envía un cambio a Supabase; si falla avisa y vuelve a leer los datos reales */
  const persistir = useCallback((op: () => PromiseLike<{ error: { message: string } | null }>) => {
    cola.current = cola.current.then(async () => {
      try {
        const { error } = await op()
        if (error) throw new Error(error.message)
      } catch (e) {
        aviso(`No se pudo guardar: ${e instanceof Error ? e.message : 'error de conexión'}`, 'error')
        await recargar()
      }
    })
  }, [aviso, recargar])

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => {
      setAuthId(sesion?.user.id ?? null)
      if (!sesion) aplicar(SIN_DATOS)
    })
    return () => data.subscription.unsubscribe()
  }, [aplicar])

  useEffect(() => {
    if (authId === undefined) return
    if (authId === null) return
    let vigente = true
    const rechazar = (msg: string) => { aviso(msg, 'error'); void supabase.auth.signOut() }
    cargarTodo()
      .then((d) => {
        if (!vigente) return
        aplicar(d)
        if (d.usuarios.some((u) => u.id === authId && u.activo)) setCargadoPara(authId)
        else rechazar('Tu usuario está inactivo o no tiene un perfil asignado. Contacta al administrador.')
      })
      .catch((e) => vigente && rechazar(`No se pudieron cargar los datos: ${e instanceof Error ? e.message : 'error de conexión'}`))
    return () => { vigente = false }
  }, [authId, aplicar, aviso])

  const entrar = useCallback(async (email: string, clave: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave })
    return error ? 'Correo o contraseña incorrectos.' : null
  }, [])

  const logout = useCallback(() => { void supabase.auth.signOut() }, [])

  const docExiste = useCallback(
    (tipo: string, doc: string, ignorarId?: string) =>
      pacientes.some((p) => p.id !== ignorarId && p.tipoDoc === tipo && p.doc.toLowerCase() === doc.trim().toLowerCase()),
    [pacientes],
  )

  const guardarPaciente = useCallback((data: NuevoPaciente, id?: string) => {
    if (id) {
      const actual = pacientes.find((p) => p.id === id)!
      const upd = { ...actual, ...data, id }
      setPacientes((ps) => ps.map((p) => (p.id === id ? upd : p)))
      persistir(() => supabase.from('pacientes').upsert(haciaDb.paciente(upd)))
      return upd
    }
    const nuevo = { ...data, id: nuevoId() }
    setPacientes((ps) => [...ps, nuevo])
    persistir(() => supabase.from('pacientes').insert(haciaDb.paciente(nuevo)))
    return nuevo
  }, [pacientes, persistir])

  const guardarAntecedentes = useCallback((pacienteId: string, a: Antecedentes) => {
    setPacientes((ps) => ps.map((p) => (p.id === pacienteId ? { ...p, antecedentes: a } : p)))
    persistir(() => supabase.from('pacientes').update({ alergias: a.alergias, enfermedades: a.enfermedades, medicacion: a.medicacion }).eq('id', pacienteId))
  }, [persistir])

  /** Citas programadas que todavía no ocurren para un odontólogo */
  const citasPendientes = useCallback((odontologoId: string) => {
    const ahora = dateTimeISO(new Date())
    return citas.filter((c) => c.odontologoId === odontologoId && c.estado === 'Programada' && c.inicio > ahora)
  }, [citas])

  const guardarOdontologo = useCallback((o: Omit<Odontologo, 'id'>, id?: string) => {
    if (id) {
      const desactiva = !o.activo && odontologos.find((x) => x.id === id)?.activo
      const n = desactiva ? citasPendientes(id).length : 0
      if (n > 0) return `No se puede desactivar: tiene ${n} cita(s) programada(s). Reprográmalas o cancélalas primero.`
      const upd = { ...odontologos.find((x) => x.id === id)!, ...o }
      setOdontologos((os) => os.map((x) => (x.id === id ? upd : x)))
      persistir(() => supabase.from('odontologos').upsert(haciaDb.odontologo(upd)))
    } else {
      const nuevo = { ...o, id: nuevoId() }
      setOdontologos((os) => [...os, nuevo])
      persistir(() => supabase.from('odontologos').insert(haciaDb.odontologo(nuevo)))
    }
    return null
  }, [odontologos, citasPendientes, persistir])

  const agregarHorario = useCallback((h: Omit<Horario, 'id'>) => {
    const ini = aMin(h.inicio)
    const fin = aMin(h.fin)
    if (Number.isNaN(ini) || Number.isNaN(fin)) return 'Ingresa una hora de inicio y fin válidas.'
    if (ini >= fin) return 'La hora de inicio debe ser menor a la hora de fin.'
    const choque = horarios.find(
      (x) => x.odontologoId === h.odontologoId && x.dia === h.dia && ini < aMin(x.fin) && aMin(x.inicio) < fin,
    )
    if (choque) return `Conflicto: se cruza con el turno ${choque.inicio}–${choque.fin} ya asignado ese día.`
    const nuevo = { ...h, id: nuevoId() }
    setHorarios((hs) => [...hs, nuevo])
    persistir(() => supabase.from('horarios').insert(haciaDb.horario(nuevo)))
    return null
  }, [horarios, persistir])

  const quitarHorario = useCallback((id: string) => {
    const h = horarios.find((x) => x.id === id)
    if (!h) return null
    const n = citasPendientes(h.odontologoId).filter(
      (c) => parseFecha(c.inicio.slice(0, 10)).getDay() === h.dia
        && seSolapan(c.inicio.slice(11, 16), c.duracion, h.inicio, aMin(h.fin) - aMin(h.inicio)),
    ).length
    if (n > 0) return `No se puede quitar el turno del ${DIAS[h.dia].toLowerCase()} ${h.inicio}–${h.fin}: tiene ${n} cita(s) programada(s). Reprográmalas o cancélalas primero.`
    setHorarios((hs) => hs.filter((x) => x.id !== id))
    persistir(() => supabase.from('horarios').delete().eq('id', id))
    return null
  }, [horarios, citasPendientes, persistir])

  /** HU26: cita del odontólogo que se superpone con el bloque (compara intervalos, no solo la hora de inicio) */
  const conflictoCita = useCallback((odontologoId: string, fecha: string, hora: string, ignorarCitaId?: string) =>
    citas.find((c) => c.id !== ignorarCitaId && c.odontologoId === odontologoId && c.inicio.slice(0, 10) === fecha
      && ocupaHorario(c) && seSolapan(c.inicio.slice(11, 16), c.duracion, hora, 30)),
  [citas])

  /** Cita vigente o atendida del mismo paciente que se superpone, con cualquier odontólogo */
  const conflictoPaciente = useCallback((pacienteId: string, fecha: string, hora: string, ignorarCitaId?: string) =>
    citas.find((c) => c.id !== ignorarCitaId && c.pacienteId === pacienteId && c.inicio.slice(0, 10) === fecha
      && (c.estado === 'Programada' || c.estado === 'Asistió') && seSolapan(c.inicio.slice(11, 16), c.duracion, hora, 30)),
  [citas])

  const slotsDisponibles = useCallback((odontologoId: string, fecha: string, ignorarCitaId?: string) => {
    const o = odontologos.find((x) => x.id === odontologoId)
    if (!o || !o.activo || !fecha) return []
    const dia = parseFecha(fecha).getDay()
    const ahora = dateTimeISO(new Date())
    const res: string[] = []
    horarios
      .filter((h) => h.odontologoId === odontologoId && h.dia === dia)
      .sort((a, b) => aMin(a.inicio) - aMin(b.inicio))
      .forEach((h) => {
        for (let t = aMin(h.inicio); t + 30 <= aMin(h.fin); t += 30) {
          const hm = deMin(t)
          if (!conflictoCita(odontologoId, fecha, hm, ignorarCitaId) && `${fecha}T${hm}` > ahora) res.push(hm)
        }
      })
    return res
  }, [odontologos, horarios, conflictoCita])

  /** Todos los bloques del día del odontólogo, marcando libres / ocupados / pasados */
  const agendaDia = useCallback((odontologoId: string, fecha: string, ignorarCitaId?: string): SlotAgenda[] => {
    const o = odontologos.find((x) => x.id === odontologoId)
    if (!o || !o.activo || !fecha) return []
    const dia = parseFecha(fecha).getDay()
    const ahora = dateTimeISO(new Date())
    const res: SlotAgenda[] = []
    horarios
      .filter((h) => h.odontologoId === odontologoId && h.dia === dia)
      .sort((a, b) => aMin(a.inicio) - aMin(b.inicio))
      .forEach((h) => {
        for (let t = aMin(h.inicio); t + 30 <= aMin(h.fin); t += 30) {
          const hora = deMin(t)
          const cita = conflictoCita(odontologoId, fecha, hora, ignorarCitaId)
          res.push({ hora, cita, estado: cita ? 'ocupado' : `${fecha}T${hora}` <= ahora ? 'pasado' : 'libre' })
        }
      })
    return res
  }, [odontologos, horarios, conflictoCita])

  const crearCita = useCallback((c: Omit<Cita, 'id' | 'estado' | 'duracion'>) => {
    const fecha = c.inicio.slice(0, 10)
    const hm = c.inicio.slice(11, 16)
    if (conflictoCita(c.odontologoId, fecha, hm)) return 'Conflicto de horario: el odontólogo ya tiene una cita en ese bloque.'
    if (conflictoPaciente(c.pacienteId, fecha, hm)) return 'Conflicto de horario: el paciente ya tiene otra cita a esa hora.'
    if (!slotsDisponibles(c.odontologoId, fecha).includes(hm)) return 'Ese horario no está disponible. Elige otro bloque.'
    const nueva: Cita = { ...c, id: nuevoId(), estado: 'Programada', duracion: 30 }
    setCitas((cs) => [...cs, nueva])
    persistir(() => supabase.from('citas').insert(haciaDb.cita(nueva)))
    return null
  }, [slotsDisponibles, conflictoCita, conflictoPaciente, persistir])

  /** HU05 / HU11: el paciente respeta el plazo de anticipación; nadie reprograma una cita que ya pasó */
  const bloqueoReprogramacion = useCallback((c: Cita) => {
    if (c.estado !== 'Programada') return 'Solo se pueden reprogramar citas programadas.'
    const horas = horasHasta(c.inicio)
    if (horas <= 0) return 'La hora de la cita ya pasó: no se puede reprogramar.'
    if (usuario?.rol === 'paciente' && horas < HORAS_ANTICIPACION) return `Solo puedes reprogramar con al menos ${HORAS_ANTICIPACION} horas de anticipación.`
    return null
  }, [usuario])

  const reprogramarCita = useCallback((id: string, odontologoId: string, fecha: string, hora: string) => {
    const actual = citas.find((c) => c.id === id)
    if (!actual) return 'La cita no existe.'
    const bloqueo = bloqueoReprogramacion(actual)
    if (bloqueo) return bloqueo
    if (conflictoCita(odontologoId, fecha, hora, id)) return 'Conflicto de horario: el odontólogo ya tiene una cita en ese bloque.'
    if (conflictoPaciente(actual.pacienteId, fecha, hora, id)) return 'Conflicto de horario: el paciente ya tiene otra cita a esa hora.'
    if (!slotsDisponibles(odontologoId, fecha, id).includes(hora)) return 'El odontólogo no tiene disponibilidad en ese horario.'
    const inicio = `${fecha}T${hora}`
    setCitas((cs) => cs.map((c) => (c.id === id ? { ...c, odontologoId, inicio, estado: 'Programada' } : c)))
    persistir(() => supabase.from('citas').update({ odontologo_id: odontologoId, inicio, estado: 'Programada' }).eq('id', id))
    return null
  }, [citas, slotsDisponibles, conflictoCita, conflictoPaciente, bloqueoReprogramacion, persistir])

  const cancelarCita = useCallback((id: string) => {
    const c = citas.find((x) => x.id === id)!
    const estado = horasHasta(c.inicio) >= HORAS_ANTICIPACION ? 'Cancelada' : 'Perdida'
    setCitas((cs) => cs.map((x) => (x.id === id ? { ...x, estado } : x)))
    persistir(() => supabase.from('citas').update({ estado }).eq('id', id))
    return estado
  }, [citas, persistir])

  /** HU27: asistencia (también permite revertir a Programada) */
  const registrarAsistencia = useCallback((id: string, estado: 'Asistió' | 'No asistió' | 'Programada') => {
    const cita = citas.find((c) => c.id === id)
    if (!cita) return 'La cita no existe.'
    if (estado !== 'Programada' && horasHasta(cita.inicio) > 0) return 'Aún no llega la hora de la cita: no se puede registrar la asistencia.'
    setCitas((cs) => cs.map((c) => (c.id === id ? { ...c, estado } : c)))
    persistir(() => supabase.from('citas').update({ estado }).eq('id', id))
    return null
  }, [citas, persistir])

  /** HU28: envío manual de recordatorio desde Recepción */
  const enviarRecordatorio = useCallback((citaId: string, canal: 'WhatsApp' | 'Correo' = 'WhatsApp') => {
    const id = nuevoId()
    setRecordatorios((rs) => [...rs, { id, citaId, enviado: dateTimeISO(new Date()), canal }])
    persistir(() => supabase.from('recordatorios').insert({ id, cita_id: citaId, canal }))
  }, [persistir])

  const guardarAtencion = useCallback((a: Omit<Atencion, 'id'>) => {
    const nueva = { ...a, id: nuevoId() }
    setAtenciones((as) => [...as, nueva])
    persistir(() => supabase.from('atenciones').insert(haciaDb.atencion(nueva)))
  }, [persistir])

  /** HU15: el paciente debe tener una atención registrada */
  const agregarTratamiento = useCallback((t: Omit<Tratamiento, 'id'>) => {
    if (!atenciones.some((a) => a.pacienteId === t.pacienteId)) return 'El paciente necesita una atención registrada antes de indicarle un tratamiento.'
    const nuevo = { ...t, id: nuevoId() }
    setTratamientos((ts) => [...ts, nuevo])
    persistir(() => supabase.from('tratamientos').insert(haciaDb.tratamiento(nuevo)))
    return null
  }, [atenciones, persistir])

  const cambiarEstadoTratamiento = useCallback((id: string, estado: EstadoTratamiento) => {
    setTratamientos((ts) => ts.map((t) => (t.id === id ? { ...t, estado } : t)))
    persistir(() => supabase.from('tratamientos').update({ estado }).eq('id', id))
  }, [persistir])

  const marcarDiente = useCallback((pacienteId: string, pieza: string, estado: EstadoDiente) => {
    setOdontogramas((o) => ({ ...o, [pacienteId]: { ...(o[pacienteId] ?? {}), [pieza]: estado } }))
    persistir(() => estado === 'Sano'
      ? supabase.from('odontograma_dientes').delete().eq('paciente_id', pacienteId).eq('pieza', pieza)
      : supabase.from('odontograma_dientes').upsert({ paciente_id: pacienteId, pieza, estado }))
  }, [persistir])

  const saldoTratamiento = useCallback((id: string) => {
    const t = tratamientos.find((x) => x.id === id)
    if (!t) return 0
    const pagado = pagos.filter((p) => p.tratamientoId === id).reduce((s, p) => s + p.monto, 0)
    return Math.round((t.costo - pagado) * 100) / 100
  }, [tratamientos, pagos])

  const registrarPago = useCallback((p: Omit<Pago, 'id' | 'serie' | 'correlativo'>) => {
    const correlativo = Math.max(0, ...pagos.map((x) => x.correlativo)) + 1
    const nuevo: Pago = { ...p, id: nuevoId(), serie: 'B001', correlativo }
    setPagos((ps) => [...ps, nuevo])
    persistir(() => supabase.from('pagos').insert(haciaDb.pago(nuevo)))
    return nuevo
  }, [pagos, persistir])

  const actualizarUsuario = useCallback((id: string, cambios: Partial<Usuario>) => {
    setUsuarios((us) => us.map((u) => (u.id === id ? { ...u, ...cambios } : u)))
    persistir(() => supabase.from('perfiles').update({ rol: cambios.rol, activo: cambios.activo, nombre: cambios.nombre }).eq('id', id))
  }, [persistir])

  const guardarServicio = useCallback((s: Omit<Servicio, 'id'>, id?: string) => {
    const servicio = { ...s, id: id ?? nuevoId() }
    setServicios((ss) => (id ? ss.map((x) => (x.id === id ? servicio : x)) : [...ss, servicio]))
    persistir(() => supabase.from('servicios').upsert(haciaDb.servicio(servicio)))
  }, [persistir])

  const value: Store = useMemo(() => ({
    usuario, cargando, entrar, logout,
    usuarios, pacientes, odontologos, horarios, citas, atenciones, tratamientos, pagos, servicios, odontogramas,
    docExiste, guardarPaciente, guardarAntecedentes, guardarOdontologo, agregarHorario, quitarHorario,
    slotsDisponibles, crearCita, reprogramarCita, cancelarCita, registrarAsistencia, agendaDia, conflictoCita, conflictoPaciente, bloqueoReprogramacion, recordatorios, enviarRecordatorio, guardarAtencion,
    agregarTratamiento, cambiarEstadoTratamiento, marcarDiente, saldoTratamiento, registrarPago,
    actualizarUsuario, guardarServicio, toasts, aviso,
  }), [
    usuario, cargando, entrar, logout,
    usuarios, pacientes, odontologos, horarios, citas, atenciones, tratamientos, pagos, servicios, odontogramas,
    docExiste, guardarPaciente, guardarAntecedentes, guardarOdontologo, agregarHorario, quitarHorario,
    slotsDisponibles, crearCita, reprogramarCita, cancelarCita, registrarAsistencia, agendaDia, conflictoCita, conflictoPaciente, bloqueoReprogramacion, recordatorios, enviarRecordatorio, guardarAtencion,
    agregarTratamiento, cambiarEstadoTratamiento, marcarDiente, saldoTratamiento, registrarPago,
    actualizarUsuario, guardarServicio, toasts, aviso,
  ])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

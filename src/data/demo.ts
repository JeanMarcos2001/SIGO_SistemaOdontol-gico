import type { Rol } from '../types'

/** Cuentas de demostración (existen en Supabase Auth con esta misma clave) */
export const CLAVE_DEMO = 'demo123'

export const CUENTAS_DEMO: { email: string; nombre: string; rol: Rol }[] = [
  { email: 'admin@saludbucal.pe', nombre: 'Marcela Vidal', rol: 'admin' },
  { email: 'recepcion@saludbucal.pe', nombre: 'Karen Salas', rol: 'recepcion' },
  { email: 'cmendoza@saludbucal.pe', nombre: 'Dr. Carlos Mendoza', rol: 'odontologo' },
  { email: 'vrojas@saludbucal.pe', nombre: 'Dra. Valeria Rojas', rol: 'odontologo' },
  { email: 'caja@saludbucal.pe', nombre: 'Pedro Aguilar', rol: 'finanzas' },
  { email: 'rquispe@correo.pe', nombre: 'Rosa Quispe', rol: 'paciente' },
]

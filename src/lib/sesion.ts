const CLAVE = 'sigo.sesion'

/** Mantiene el usuario activo al recargar la página (se reemplazará por Supabase Auth) */
export const sesion = {
  leer: () => sessionStorage.getItem(CLAVE),
  guardar: (usuarioId: string) => sessionStorage.setItem(CLAVE, usuarioId),
  borrar: () => sessionStorage.removeItem(CLAVE),
}

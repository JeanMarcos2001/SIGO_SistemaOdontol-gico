import type { ReactElement } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { StoreProvider } from './store'
import { PERMISOS, paginaInicial, useStore } from './storeContext'
import { rutaDe } from './lib/rutas'
import { Layout } from './components/Layout'
import { Cargando, Toasts } from './components/ui'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Pacientes } from './pages/Pacientes'
import { Personal } from './pages/Personal'
import { Citas } from './pages/Citas'
import { Clinica } from './pages/Clinica'
import { Finanzas } from './pages/Finanzas'
import { Admin } from './pages/Admin'
import { Portal } from './pages/Portal'
import type { Pagina } from './types'

const PANTALLAS: Record<Pagina, ReactElement> = {
  dashboard: <Dashboard />,
  pacientes: <Pacientes />,
  personal: <Personal />,
  citas: <Citas />,
  clinica: <Clinica />,
  finanzas: <Finanzas />,
  admin: <Admin />,
  portal: <Portal />,
}

/** Exige sesión iniciada; si no hay, envía a /login recordando a dónde quería ir */
function RutaPrivada() {
  const { usuario, cargando } = useStore()
  const ubicacion = useLocation()
  if (cargando) return <Cargando />
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname + ubicacion.search }} />
  return <Layout><Outlet /></Layout>
}

/** Solo deja ver la pantalla si el rol tiene permiso; si no, va a su pantalla inicial */
function RutaConPermiso({ pagina }: { pagina: Pagina }) {
  const { usuario } = useStore()
  if (!usuario) return null
  if (!PERMISOS[usuario.rol].includes(pagina)) return <Navigate to={rutaDe(paginaInicial(usuario.rol))} replace />
  return PANTALLAS[pagina]
}

/** /login y / : con sesión van a la pantalla pedida (o la inicial del rol) */
function RutaLogin() {
  const { usuario, cargando } = useStore()
  const desde = (useLocation().state as { desde?: string } | null)?.desde
  if (cargando) return <Cargando />
  if (!usuario) return <Login />
  return <Navigate to={desde ?? rutaDe(paginaInicial(usuario.rol))} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Routes>
          <Route path="/login" element={<RutaLogin />} />
          <Route element={<RutaPrivada />}>
            {(Object.keys(PANTALLAS) as Pagina[]).map((p) => (
              <Route key={p} path={p} element={<RutaConPermiso pagina={p} />} />
            ))}
          </Route>
          <Route path="*" element={<RutaLogin />} />
        </Routes>
        <Toasts />
      </StoreProvider>
    </BrowserRouter>
  )
}

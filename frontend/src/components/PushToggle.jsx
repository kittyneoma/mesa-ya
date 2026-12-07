import { useAuth } from '../context/AuthContext'
import usePush from '../hooks/usePush'

// boton para activar o desactivar las notificaciones push (solo con sesion iniciada)
export default function PushToggle() {
  const { user } = useAuth()
  const { soportado, activo, cargando, activar, desactivar } = usePush(Boolean(user))

  // navegadores sin soporte (por ejemplo Safari en iPhone sin instalar la app): no se muestra
  if (!user || !soportado) return null

  const alternar = async () => {
    const error = activo ? await desactivar() : await activar()
    if (error) alert(error)
  }

  return (
    <button
      onClick={alternar}
      disabled={cargando}
      className="navbar-link"
      title={activo ? 'Desactivar notificaciones' : 'Recibir avisos de tus reservas'}
      style={{ background: 'none', border: 'none', cursor: 'pointer' }}
    >
      {cargando ? '...' : activo ? '🔔 Avisos activos' : '🔕 Activar avisos'}
    </button>
  )
}
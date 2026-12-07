import { Link, useLocation } from 'react-router-dom'

// boton flotante que lleva al asistente de ia desde cualquier pagina
export default function AssistantFab() {
  const { pathname } = useLocation()
  if (pathname === '/assistant') return null

  return (
    <Link
      to="/assistant"
      aria-label="Abrir el asistente de reservas con IA"
      style={{
        position: 'fixed', right: 20, bottom: 20, zIndex: 50,
        background: 'var(--navbar-link-hover, #FBB13C)', color: '#222',
        padding: '12px 18px', borderRadius: 999, fontWeight: 700,
        boxShadow: '0 6px 18px rgba(0,0,0,0.25)', textDecoration: 'none',
      }}
    >
      💬 Asistente IA
    </Link>
  )
}
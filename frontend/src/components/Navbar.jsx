import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import PushToggle from './PushToggle'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)

  const cerrarMenu = () => setMenuAbierto(false)

  useEffect(() => {
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') cerrarMenu()
    }

    window.addEventListener('keydown', cerrarConEscape)
    return () => window.removeEventListener('keydown', cerrarConEscape)
  }, [])

  const salir = () => {
    cerrarMenu()
    logout()
    navigate('/')
  }

  return (
    <>
      <nav className="navbar">
        <Link to="/" className="navbar-brand">
          <span style={{ fontSize: '1.8rem' }}>🍽️</span>
          MesaYa
        </Link>

        <div className="navbar-user">
          {user ? (
            <>
              <span className="navbar-greeting">
                Hola, {user.firstName}
              </span>

              <button
                className="menu-button"
                onClick={() => setMenuAbierto(true)}
                aria-label="Abrir menú"
                aria-expanded={menuAbierto}
              >
                <span></span>
                <span></span>
                <span></span>
              </button>
            </>
          ) : (
            <div className="navbar-links">
              <Link to="/login" className="navbar-link">
                Iniciar sesión
              </Link>
              <Link to="/register">
                <button className="btn-primary"
                  style={{ padding: '8px 18px', fontSize: '0.85rem' }}>
                  Registrarse
                </button>
              </Link>
            </div>
          )}
        </div>
      </nav>

      {user && menuAbierto && (
        <div className="menu-overlay" onClick={cerrarMenu}>
          <aside
            className="menu-sidebar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="menu-sidebar-header">
              <div>
                <h2>Menú</h2>
                <p>Hola, {user.firstName}</p>
              </div>

              <button
                className="menu-close"
                onClick={cerrarMenu}
                aria-label="Cerrar menú"
              >
                ✕
              </button>
            </div>

            <div className="menu-sidebar-links">
              <Link to="/restaurants" onClick={cerrarMenu}>
                <span>🍽️</span> Restaurantes
              </Link>

              {user.role === 'restaurant_owner' && (
                <Link to="/owner/dashboard" onClick={cerrarMenu}>
                  <span>🏪</span> Mi Restaurante
                </Link>
              )}

              <Link to="/my-reservations" onClick={cerrarMenu}>
                <span>📅</span> Mis reservas
              </Link>

              <Link to="/assistant" onClick={cerrarMenu}>
                <span>✨</span> Asistente IA
              </Link>
            </div>

            <div className="menu-sidebar-footer">
              <div className="menu-push">
                <PushToggle />
              </div>

              <button className="menu-logout" onClick={salir}>
                <span>↪</span> Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
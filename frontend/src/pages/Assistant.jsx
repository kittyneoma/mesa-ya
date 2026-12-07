import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'

const PRICE_LABELS = { 1: '$', 2: '$$', 3: '$$$', 4: '$$$$' }
const EJEMPLOS = [
  'Mesa para 4 el sábado a las 2 de la tarde, comida mexicana',
  'Algo económico de sushi para 2 personas mañana a las 8',
  'Un lugar en Monterrey para cenar con 6 personas el viernes',
]

// describe en texto lo que entendio el asistente
const entendi = (i) => [
  i.cuisine && `cocina ${i.cuisine}`,
  i.city && `en ${i.city}`,
  i.priceRange && `precio ${PRICE_LABELS[i.priceRange]}`,
  i.partySize && `${i.partySize} persona${i.partySize > 1 ? 's' : ''}`,
  i.date && `el ${i.date}`,
  i.time && `a las ${i.time}`,
].filter(Boolean)

export default function Assistant() {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState(null)
  const navigate = useNavigate()
  const { user } = useAuth()

  const buscar = async (e, frase) => {
    e?.preventDefault()
    const consulta = (frase ?? text).trim()
    if (!consulta) return
    setText('')
    setLoading(true)
    setError('')
    setData(null)
    try {
      const res = await axios.post('/api/assistant/search', { text: consulta })
      setData(res.data)
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo consultar al asistente')
    } finally {
      setLoading(false)
    }
  }

  const chips = data ? entendi(data.interpretation) : []

  return (
    <div className="page-wrapper">
      <Navbar />

      <div className="list-banner">
        <h1 className="list-banner-title">Asistente de reservas</h1>
        <p className="list-banner-subtitle">Cuéntame qué buscas y yo encuentro mesa</p>
        {!user && <p className="list-banner-subtitle">Puedes buscar sin cuenta; para reservar necesitarás iniciar sesión.</p>}        <form onSubmit={buscar}>
          <input
            type="text" value={text} maxLength={300}
            onChange={e => setText(e.target.value)}
            placeholder="Ej. mesa para 4 el sábado a las 2, comida mexicana"
            className="search-input"
          />
          <button type="submit" className="btn-primary btn-ai-search" disabled={loading}>
            {loading ? 'Buscando...' : 'Buscar'}
          </button>
        </form>
      </div>

      <div className="container section-sm">
        {!data && !loading && !error && (
          <div>
            <p className="empty-text">Prueba con alguno de estos ejemplos:</p>
            {EJEMPLOS.map(ej => (
              <p key={ej}>
                <button type="button" className="btn-secondary" style={{ margin: '4px 0' }}
                  onClick={() => { setText(ej); buscar(null, ej) }}>
                  {ej}
                </button>
              </p>
            ))}
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        {data && (
          <>
            <p className="empty-text">
              {chips.length ? `Entendí: ${chips.join(' · ')}` : 'No detecté filtros específicos, te muestro opciones.'}
            </p>
            {data.message && <p className="empty-text">{data.message}</p>}

            <div className="restaurants-grid">
              {data.results.map(r => (
                <div key={r.id} className="restaurant-card" onClick={() => navigate(`/restaurants/${r.id}`)}>
                  <div className="restaurant-card-body">
                    <div className="card-row-between">
                      <h3 className="restaurant-card-title">{r.name}</h3>
                      <span className="restaurant-card-price">{PRICE_LABELS[r.price_range] || '$'}</span>
                    </div>
                    <div className="restaurant-card-meta">
                      <span>🍴 {r.cuisine_type}</span>
                      <span>📍 {r.city}</span>
                    </div>
                    {r.available === true && <p>✅ Hay {r.availableTables} mesa{r.availableTables > 1 ? 's' : ''} disponible{r.availableTables > 1 ? 's' : ''} a esa hora</p>}
                    {r.available === false && <p>❌ Sin mesas a esa hora</p>}
                    <button className="btn-primary btn-mt">Ver y Reservar</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <footer className="footer">© 2026 MesaYa</footer>
    </div>
  )
}
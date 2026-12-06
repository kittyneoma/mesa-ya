const Restaurant = require('../models/Restaurant');
const Reservation = require('../models/Reservation');
const {
  AssistantError, extractFilters, matchesFilters, isOpen, addMinutes, MAX_TEXT_LENGTH,
} = require('../services/assistantService');
const { registrarUso } = require('../services/usageCap');

const DURACION_MIN = 90; // duracion supuesta de una reserva
const MAX_RESULTADOS = 5;

// POST /api/assistant/search  { text: "mesa para 4 el sabado a las 2, comida mexicana" }
const search = async (req, res) => {
  try {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ error: 'Escribe lo que buscas' });
    if (text.length > MAX_TEXT_LENGTH)
      return res.status(400).json({ error: `El mensaje es demasiado largo (máximo ${MAX_TEXT_LENGTH} caracteres)` });

    // tope diario global / protege el costo de la ia aunque el asistente sea publico
    if (!registrarUso())
      return res.status(429).json({ error: 'El asistente alcanzó su límite diario. Intenta de nuevo mañana.' });

    // solo se envia el texto a la ia / nunca datos del usuario
    const filters = await extractFilters(text);

    const todos = await Restaurant.findAll();
    const coincidencias = todos.filter((r) => matchesFilters(r, filters)).slice(0, MAX_RESULTADOS);

    const puedeVerificar = filters.date && filters.time && filters.partySize;
    const endTime = puedeVerificar ? addMinutes(filters.time, DURACION_MIN) : null;

    const results = [];
    for (const r of coincidencias) {
      let available = null;
      let availableTables = null;
      if (puedeVerificar) {
        if (!isOpen(r, filters.date, filters.time, endTime)) {
          available = false;
          availableTables = 0;
        } else {
          const mesas = await Reservation.getAvailableTables(r.id, filters.date, filters.time, endTime, filters.partySize);
          availableTables = mesas.length;
          available = mesas.length > 0;
        }
      }
      results.push({
        id: r.id, name: r.name, cuisine_type: r.cuisine_type, city: r.city,
        price_range: r.price_range, address: r.address, available, availableTables,
      });
    }

    res.json({
      interpretation: { ...filters, endTime },
      count: results.length,
      results,
      message: results.length === 0 ? 'No se encontraron restaurantes con esas caracteristicas.' : null,
    });
  } catch (err) {
    if (err instanceof AssistantError) return res.status(err.status).json({ error: err.message });
    console.error(err.message);
    res.status(500).json({ error: 'Error del servidor' });
  }
};

module.exports = { search };
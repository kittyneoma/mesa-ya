const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();

// oculta el encabezado X-Powered-By
app.disable('x-powered-by');
app.use(helmet());

// detras de un proxy define TRUST_PROXY=1 para que el limite
// de peticiones use la IP real del cliente y no la del proxy
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

// encabezados de seguridad HTTP

// CORS restringido: solo los origenes permitidos en la variable ALLOWED_ORIGINS
// CORS restringido: solo permite los orígenes definidos en ALLOWED_ORIGINS
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.warn(`Origen bloqueado por CORS: ${origin}`);
    return callback(new Error('Origen no permitido por CORS'));
  },
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// limita el tamano del cuerpo para evitar abusos
app.use(express.json({ limit: '10kb' }));

// limite general de peticiones por IP
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

// limite estricto en login y registro
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Intenta de nuevo en 15 minutos.' },
});

// limite para el asistente de ia / cada llamada tiene costo
app.use('/api/assistant', rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Has usado demasiado el asistente. Intenta más tarde.' },
}));
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// registro basico de peticiones para monitoreo
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
    }
  });
  next();
});

// health check (Docker y monitoreo)
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// rutas
app.use('/api/auth',         require('./routes/authRoutes'));
app.use('/api/restaurants',  require('./routes/restaurantRoutes'));
app.use('/api/tables',       require('./routes/tableRoutes'));
app.use('/api/menu',         require('./routes/menuRoutes'));
app.use('/api/reservations', require('./routes/reservationRoutes'));
app.use('/api/assistant',    require('./routes/assistantRoutes'));
app.use('/api/push',         require('./routes/pushRoutes'));

// manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// manejo central de errores (no filtra detalles internos al cliente)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (process.env.NODE_ENV !== 'test') console.error(err.message);
  if (err.message === 'Origen no permitido por CORS') return res.status(403).json({ error: 'Origen no permitido' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Solicitud inválida' });
  res.status(500).json({ error: 'Error del servidor' });
});

module.exports = app;
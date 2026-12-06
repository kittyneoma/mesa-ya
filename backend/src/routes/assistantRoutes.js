const express = require('express');
const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const router = express.Router();
const { search } = require('../controllers/assistantController');

// el asistente es publico / si hay un token valido se identifica al usuario, si no, se trata como visitante
// un token invalido no bloquea / simplemente cuenta como visitante
const optionalAuth = (req, res, next) => {
  const header = req.headers['authorization'];
  const token = header && header.split(' ')[1];
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      // se ignora - sigue como visitante
    }
  }
  next();
};

// limite por ip y por hora / mas estricto para visitantes que para usuarios con sesion
const limite = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: (req) => (req.user
    ? Number(process.env.ASSISTANT_USER_LIMIT) || 30
    : Number(process.env.ASSISTANT_ANON_LIMIT) || 8),
  // contadores separados / los visitantes no comparten cupo con los usuarios con sesion
  keyGenerator: (req) => `${req.user ? 'usuario' : 'visitante'}:${ipKeyGenerator(req.ip)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Has usado demasiado el asistente. Intenta más tarde o inicia sesión para tener más usos.' },
});

router.post('/search', optionalAuth, limite, search);

module.exports = router;
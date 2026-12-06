const express = require('express');
const router = express.Router();
const { search } = require('../controllers/assistantController');
const auth = require('../middlewares/authMiddleware');

// requiere sesion / protege el uso de la api de ia para que no se use sin autenticacion
router.post('/search', auth, search);

module.exports = router;
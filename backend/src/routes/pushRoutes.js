const express = require('express');
const router = express.Router();
const { getPublicKey, subscribe, unsubscribe } = require('../controllers/pushController');
const auth = require('../middlewares/authMiddleware');

router.get('/public-key', getPublicKey);
router.post('/subscribe', auth, subscribe);
router.delete('/subscribe', auth, unsubscribe);

module.exports = router;
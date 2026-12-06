require('dotenv').config();
const app = require('./app');
require('./config/database.js'); // conexion a BD

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\nServidor corriendo en http://localhost:${PORT}\n`);
});
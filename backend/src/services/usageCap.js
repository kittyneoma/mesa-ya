// tope diario de llamadas a la ia / para proteger mi credito
// aunque el asistente sea publico se guarda en memoria / se reinicia si el servidor se reinicia

let uso = { dia: null, total: 0 };

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Monterrey' });
const limiteDiario = () => Number(process.env.ASSISTANT_DAILY_LIMIT) || 300;

// devuelve true si aun hay cupo hoy y lo consume
const registrarUso = () => {
  const dia = hoy();
  if (uso.dia !== dia) uso = { dia, total: 0 };
  if (uso.total >= limiteDiario()) return false;
  uso.total += 1;
  return true;
};

const reiniciarUso = () => { uso = { dia: null, total: 0 }; };

module.exports = { registrarUso, reiniciarUso };
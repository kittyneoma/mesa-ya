// pruebas de seguridad de la configuracion HTTP
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.NODE_ENV = 'test';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../src/models/User');
jest.mock('../src/models/MenuItem');

const request = require('supertest');
const app = require('../src/app');
const MenuItem = require('../src/models/MenuItem');

describe('Encabezados y configuración', () => {
  test('el health check responde OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('OK');
  });

  test('helmet agrega encabezados de seguridad y se oculta X-Powered-By', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  test('CORS rechaza orígenes no permitidos', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://sitio-malicioso.com');
    expect(res.status).toBe(403);
  });

  test('CORS permite el origen del frontend', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
  });

  test('rechaza cuerpos JSON demasiado grandes', async () => {
    const grande = { email: 'a'.repeat(20000) };
    const res = await request(app).post('/api/auth/login').send(grande);
    expect(res.status).toBe(413);
  });

  test('una ruta inexistente responde 404', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
  });
});

describe('Regresión de errores funcionales', () => {
  test('el menú devuelve el conteo correcto de platillos', async () => {
    MenuItem.findByRestaurant.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    const res = await request(app).get('/api/menu/restaurant/1');
    expect(res.body.count).toBe(3);
  });
});
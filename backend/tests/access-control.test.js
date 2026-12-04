// pruebas de control de acceso (OWASP A01: Broken Access Control)
process.env.JWT_SECRET = 'secreto-de-pruebas';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../src/models/Table');
jest.mock('../src/models/MenuItem');
jest.mock('../src/models/Restaurant');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Table = require('../src/models/Table');
const MenuItem = require('../src/models/MenuItem');
const Restaurant = require('../src/models/Restaurant');

const tokenFor = (id) => jwt.sign({ id, email: `u${id}@correo.com`, role: 'customer' }, process.env.JWT_SECRET);

describe('Control de acceso en mesas', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    Table.findById.mockResolvedValue({ id: 7, restaurant_id: 1, capacity: 4 });
    Table.update.mockResolvedValue({ id: 7 });
    Table.delete.mockResolvedValue();
  });

  test('un usuario que NO es dueño no puede modificar una mesa ajena', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).put('/api/tables/7').set('Authorization', `Bearer ${tokenFor(99)}`).send({ capacity: 2 });
    expect(res.status).toBe(403);
    expect(Table.update).not.toHaveBeenCalled();
  });

  test('un usuario que NO es dueño no puede eliminar una mesa ajena', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).delete('/api/tables/7').set('Authorization', `Bearer ${tokenFor(99)}`);
    expect(res.status).toBe(403);
    expect(Table.delete).not.toHaveBeenCalled();
  });

  test('el dueño del restaurante sí puede modificar su mesa', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    const res = await request(app).put('/api/tables/7').set('Authorization', `Bearer ${tokenFor(2)}`).send({ capacity: 2 });
    expect(res.status).toBe(200);
    expect(Table.update).toHaveBeenCalled();
  });

  test('una mesa inexistente responde 404', async () => {
    Table.findById.mockResolvedValue(undefined);
    const res = await request(app).delete('/api/tables/999').set('Authorization', `Bearer ${tokenFor(2)}`);
    expect(res.status).toBe(404);
  });
});

describe('Control de acceso en menú', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    MenuItem.findById.mockResolvedValue({ id: 5, restaurant_id: 1 });
    MenuItem.update.mockResolvedValue({ id: 5 });
    MenuItem.delete.mockResolvedValue();
  });

  test('un usuario que NO es dueño no puede modificar un platillo ajeno', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).put('/api/menu/5').set('Authorization', `Bearer ${tokenFor(99)}`).send({ price: 1 });
    expect(res.status).toBe(403);
    expect(MenuItem.update).not.toHaveBeenCalled();
  });

  test('un usuario que NO es dueño no puede eliminar un platillo ajeno', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).delete('/api/menu/5').set('Authorization', `Bearer ${tokenFor(99)}`);
    expect(res.status).toBe(403);
    expect(MenuItem.delete).not.toHaveBeenCalled();
  });
});

describe('Rutas protegidas exigen token', () => {
  test('sin token responde 401', async () => {
    const res = await request(app).delete('/api/tables/7');
    expect(res.status).toBe(401);
  });
});
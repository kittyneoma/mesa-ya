// pruebas funcionales de restaurantes, mesas y menu
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.NODE_ENV = 'test';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../src/models/Restaurant');
jest.mock('../src/models/Table');
jest.mock('../src/models/MenuItem');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Restaurant = require('../src/models/Restaurant');
const Table = require('../src/models/Table');
const MenuItem = require('../src/models/MenuItem');

const auth = (id = 2) => ({ Authorization: `Bearer ${jwt.sign({ id, role: 'restaurant_owner' }, process.env.JWT_SECRET)}` });

beforeEach(() => jest.resetAllMocks());

describe('Restaurantes: consulta pública', () => {
  test('lista los restaurantes', async () => {
    Restaurant.findAll.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const res = await request(app).get('/api/restaurants');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
  });

  test('devuelve un restaurante por id', async () => {
    Restaurant.findById.mockResolvedValue({ id: 1, name: 'Frida Chilaquiles' });
    const res = await request(app).get('/api/restaurants/1');
    expect(res.status).toBe(200);
    expect(res.body.restaurant.name).toBe('Frida Chilaquiles');
  });

  test('responde 404 si el restaurante no existe', async () => {
    Restaurant.findById.mockResolvedValue(undefined);
    const res = await request(app).get('/api/restaurants/999');
    expect(res.status).toBe(404);
  });

  test('un fallo de la base de datos responde 500 sin detalles internos', async () => {
    Restaurant.findAll.mockRejectedValue(new Error('conexion rechazada'));
    const res = await request(app).get('/api/restaurants');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/conexion/);
  });

  test('mis restaurantes exige token y usa el usuario autenticado', async () => {
    expect((await request(app).get('/api/restaurants/my/restaurants')).status).toBe(401);
    Restaurant.findByUserId.mockResolvedValue([{ id: 1 }]);
    const res = await request(app).get('/api/restaurants/my/restaurants').set(auth(2));
    expect(res.status).toBe(200);
    expect(Restaurant.findByUserId).toHaveBeenCalledWith(2);
  });
});

describe('Restaurantes: escritura protegida', () => {
  const datos = { name: 'Nuevo', address: 'Calle 1', city: 'Monterrey', cuisineType: 'Mexicana', phone: '8112345678' };

  test('crear exige token', async () => {
    expect((await request(app).post('/api/restaurants').send(datos)).status).toBe(401);
  });

  test('crear rechaza datos incompletos', async () => {
    const res = await request(app).post('/api/restaurants').set(auth()).send({ name: 'Solo nombre' });
    expect(res.status).toBe(400);
  });

  test('crear asocia el restaurante al usuario autenticado', async () => {
    Restaurant.create.mockResolvedValue({ id: 5 });
    const res = await request(app).post('/api/restaurants').set(auth(2)).send(datos);
    expect(res.status).toBe(201);
    expect(Restaurant.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 2 }));
  });

  test('solo el dueño puede actualizar su restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).put('/api/restaurants/1').set(auth(99)).send({ name: 'x' });
    expect(res.status).toBe(403);
    expect(Restaurant.update).not.toHaveBeenCalled();
  });

  test('el dueño actualiza su restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    Restaurant.update.mockResolvedValue({ id: 1, name: 'x' });
    const res = await request(app).put('/api/restaurants/1').set(auth(2)).send({ name: 'x' });
    expect(res.status).toBe(200);
  });

  test('solo el dueño puede activar o desactivar el restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).patch('/api/restaurants/1/status').set(auth(99)).send({ isActive: false });
    expect(res.status).toBe(403);
  });

  test('el dueño cambia el estado del restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    Restaurant.toggleStatus.mockResolvedValue({ id: 1, is_active: false });
    const res = await request(app).patch('/api/restaurants/1/status').set(auth(2)).send({ isActive: false });
    expect(res.status).toBe(200);
  });

  test('solo el dueño puede eliminar su restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).delete('/api/restaurants/1').set(auth(99));
    expect(res.status).toBe(403);
    expect(Restaurant.delete).not.toHaveBeenCalled();
  });

  test('el dueño elimina su restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    Restaurant.delete.mockResolvedValue();
    const res = await request(app).delete('/api/restaurants/1').set(auth(2));
    expect(res.status).toBe(200);
  });
});

describe('Mesas', () => {
  test('lista las mesas de un restaurante', async () => {
    Table.findByRestaurant.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const res = await request(app).get('/api/tables/restaurant/1');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
  });

  test('solo el dueño puede crear mesas', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).post('/api/tables').set(auth(99)).send({ restaurantId: 1, tableNumber: 'M9', capacity: 4 });
    expect(res.status).toBe(403);
    expect(Table.create).not.toHaveBeenCalled();
  });

  test('el dueño crea una mesa', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    Table.create.mockResolvedValue({ id: 9 });
    const res = await request(app).post('/api/tables').set(auth(2)).send({ restaurantId: 1, tableNumber: 'M9', capacity: 4 });
    expect(res.status).toBe(201);
  });

  test('el dueño elimina su mesa', async () => {
    Table.findById.mockResolvedValue({ id: 7, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(true);
    Table.delete.mockResolvedValue();
    const res = await request(app).delete('/api/tables/7').set(auth(2));
    expect(res.status).toBe(200);
  });
});

describe('Menú', () => {
  test('lista las categorías del menú', async () => {
    MenuItem.findCategories.mockResolvedValue(['Bebida', 'Postre']);
    const res = await request(app).get('/api/menu/restaurant/1/categories');
    expect(res.status).toBe(200);
    expect(res.body.categories).toEqual(['Bebida', 'Postre']);
  });

  test('solo el dueño puede crear platillos', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).post('/api/menu').set(auth(99)).send({ restaurantId: 1, name: 'Taco', category: 'Platillo Fuerte', price: 50 });
    expect(res.status).toBe(403);
    expect(MenuItem.create).not.toHaveBeenCalled();
  });

  test('el dueño crea un platillo', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    MenuItem.create.mockResolvedValue({ id: 20 });
    const res = await request(app).post('/api/menu').set(auth(2)).send({ restaurantId: 1, name: 'Taco', category: 'Platillo Fuerte', price: 50 });
    expect(res.status).toBe(201);
  });

  test('el dueño actualiza y elimina sus platillos', async () => {
    MenuItem.findById.mockResolvedValue({ id: 5, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(true);
    MenuItem.update.mockResolvedValue({ id: 5 });
    MenuItem.delete.mockResolvedValue();
    expect((await request(app).put('/api/menu/5').set(auth(2)).send({ price: 60 })).status).toBe(200);
    expect((await request(app).delete('/api/menu/5').set(auth(2))).status).toBe(200);
  });
});
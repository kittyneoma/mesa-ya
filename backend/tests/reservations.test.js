// pruebas funcionales de reservaciones / reglas de negocio y control de acceso
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.NODE_ENV = 'test';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../src/models/Reservation');
jest.mock('../src/models/Restaurant');
jest.mock('../src/models/Table');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Reservation = require('../src/models/Reservation');
const Restaurant = require('../src/models/Restaurant');
const Table = require('../src/models/Table');

const tokenFor = (id) => jwt.sign({ id, email: `u${id}@correo.com`, role: 'customer' }, process.env.JWT_SECRET);
const auth = (id = 1) => ({ Authorization: `Bearer ${tokenFor(id)}` });

const abierto = { open: '08:00', close: '16:00', closed: false };
const horario = Object.fromEntries(
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [d, abierto])
);
const restaurante = { id: 1, user_id: 2, is_active: true, operating_hours: horario };
const valida = { restaurantId: 1, reservationDate: '2030-06-15', reservationTime: '10:00', endTime: '11:30', partySize: 4 };

beforeEach(() => jest.resetAllMocks());

describe('POST /api/reservations', () => {
  const crear = (body, id = 1) => request(app).post('/api/reservations').set(auth(id)).send(body);

  test('exige estar autenticado', async () => {
    const res = await request(app).post('/api/reservations').send(valida);
    expect(res.status).toBe(401);
  });

  test('rechaza datos incompletos', async () => {
    const res = await crear({ restaurantId: 1 });
    expect(res.status).toBe(400);
  });

  test('rechaza una hora de fin menor o igual a la de inicio', async () => {
    const res = await crear({ ...valida, endTime: '10:00' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/hora de fin/i);
  });

  test('rechaza reservar en el pasado', async () => {
    const res = await crear({ ...valida, reservationDate: '2020-01-01' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/pasado/i);
  });

  test('responde 404 si el restaurante no existe', async () => {
    Restaurant.findById.mockResolvedValue(undefined);
    const res = await crear(valida);
    expect(res.status).toBe(404);
  });

  test('rechaza un restaurante inactivo', async () => {
    Restaurant.findById.mockResolvedValue({ ...restaurante, is_active: false });
    const res = await crear(valida);
    expect(res.status).toBe(400);
  });

  test('rechaza un día en que el restaurante está cerrado', async () => {
    Restaurant.findById.mockResolvedValue({ ...restaurante, operating_hours: {} });
    const res = await crear(valida);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/cerrado/i);
  });

  test('rechaza un horario fuera del horario de operación', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    const res = await crear({ ...valida, reservationTime: '06:00', endTime: '07:00' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/entre 08:00 y 16:00/);
  });

  test('rechaza una mesa ocupada en ese horario (evita dobles reservas)', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Table.findById.mockResolvedValue({ id: 2, capacity: 4 });
    Reservation.checkAvailability.mockResolvedValue(false);
    const res = await crear({ ...valida, tableId: 2 });
    expect(res.status).toBe(400);
    expect(Reservation.create).not.toHaveBeenCalled();
  });

  test('rechaza una mesa sin capacidad suficiente', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Reservation.checkAvailability.mockResolvedValue(true);
    Table.findById.mockResolvedValue({ id: 2, capacity: 2 });
    const res = await crear({ ...valida, tableId: 2 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/capacidad/i);
  });

  test('responde 404 si la mesa elegida no existe', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Reservation.checkAvailability.mockResolvedValue(true);
    Table.findById.mockResolvedValue(undefined);
    const res = await crear({ ...valida, tableId: 999 });
    expect(res.status).toBe(404);
  });

  test('rechaza cuando no hay mesas disponibles', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Reservation.getAvailableTables.mockResolvedValue([]);
    const res = await crear(valida);
    expect(res.status).toBe(400);
  });

  test('asigna automáticamente una mesa disponible y crea la reserva', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Reservation.getAvailableTables.mockResolvedValue([{ id: 3 }]);
    Reservation.create.mockResolvedValue({ id: 10, table_id: 3 });
    const res = await crear(valida);
    expect(res.status).toBe(201);
    expect(Reservation.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 1, tableId: 3 }));
  });

  test('crea la reserva en la mesa elegida si está libre y tiene capacidad', async () => {
    Restaurant.findById.mockResolvedValue(restaurante);
    Reservation.checkAvailability.mockResolvedValue(true);
    Table.findById.mockResolvedValue({ id: 2, capacity: 4 });
    Reservation.create.mockResolvedValue({ id: 11, table_id: 2 });
    const res = await crear({ ...valida, tableId: 2 });
    expect(res.status).toBe(201);
  });

  test('un error interno responde 500 sin revelar detalles', async () => {
    const silencio = jest.spyOn(console, 'error').mockImplementation(() => {});
    Restaurant.findById.mockRejectedValue(new Error('fallo de base de datos'));
    const res = await crear(valida);
    silencio.mockRestore();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/base de datos/);
  });
});

describe('GET /api/reservations/availability/:restaurantId', () => {
  test('exige todos los parámetros', async () => {
    const res = await request(app).get('/api/reservations/availability/1?date=2030-06-15');
    expect(res.status).toBe(400);
  });

  test('indica si hay mesas disponibles', async () => {
    Reservation.getAvailableTables.mockResolvedValue([{ id: 2 }, { id: 3 }]);
    const res = await request(app).get('/api/reservations/availability/1?date=2030-06-15&time=10:00&endTime=11:30&partySize=4');
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(true);
    expect(res.body.availableTables).toHaveLength(2);
  });

  test('indica cuando no hay disponibilidad', async () => {
    Reservation.getAvailableTables.mockResolvedValue([]);
    const res = await request(app).get('/api/reservations/availability/1?date=2030-06-15&time=10:00&endTime=11:30&partySize=4');
    expect(res.body.available).toBe(false);
  });
});

describe('Consulta de reservas', () => {
  test('mis reservas usa el id del usuario autenticado', async () => {
    Reservation.findByUserId.mockResolvedValue([{ id: 1 }]);
    const res = await request(app).get('/api/reservations/my/reservations?upcoming=true').set(auth(7));
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(Reservation.findByUserId).toHaveBeenCalledWith(7, expect.objectContaining({ upcoming: true }));
  });

  test('las reservas de un restaurante solo las ve su dueño', async () => {
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).get('/api/reservations/restaurant/1').set(auth(99));
    expect(res.status).toBe(403);
    expect(Reservation.findByRestaurantId).not.toHaveBeenCalled();
  });

  test('el dueño ve las reservas de su restaurante', async () => {
    Restaurant.isOwner.mockResolvedValue(true);
    Reservation.findByRestaurantId.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const res = await request(app).get('/api/reservations/restaurant/1').set(auth(2));
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
  });
});

describe('GET /api/reservations/:id', () => {
  test('404 si no existe', async () => {
    Reservation.findById.mockResolvedValue(undefined);
    const res = await request(app).get('/api/reservations/5').set(auth(1));
    expect(res.status).toBe(404);
  });

  test('un tercero no puede ver la reserva de otra persona (privacidad)', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).get('/api/reservations/5').set(auth(99));
    expect(res.status).toBe(403);
  });

  test('quien hizo la reserva sí puede verla', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await request(app).get('/api/reservations/5').set(auth(1));
    expect(res.status).toBe(200);
  });

  test('el dueño del restaurante también puede verla', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(true);
    const res = await request(app).get('/api/reservations/5').set(auth(2));
    expect(res.status).toBe(200);
  });
});

describe('PUT /api/reservations/:id/status', () => {
  const cambiar = (body, id) => request(app).put('/api/reservations/5/status').set(auth(id)).send(body);

  test('rechaza un estado inválido', async () => {
    const res = await cambiar({ status: 'hackeado' }, 2);
    expect(res.status).toBe(400);
  });

  test('404 si la reserva no existe', async () => {
    Reservation.findById.mockResolvedValue(undefined);
    const res = await cambiar({ status: 'confirmed' }, 2);
    expect(res.status).toBe(404);
  });

  test('solo el dueño del restaurante puede cambiar el estado', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(false);
    const res = await cambiar({ status: 'confirmed' }, 99);
    expect(res.status).toBe(403);
    expect(Reservation.updateStatus).not.toHaveBeenCalled();
  });

  test('el dueño confirma la reserva', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, restaurant_id: 1 });
    Restaurant.isOwner.mockResolvedValue(true);
    Reservation.updateStatus.mockResolvedValue({ id: 5, status: 'confirmed' });
    const res = await cambiar({ status: 'confirmed' }, 2);
    expect(res.status).toBe(200);
    expect(res.body.reservation.status).toBe('confirmed');
  });
});

describe('PUT /api/reservations/:id/cancel', () => {
  const cancelar = (id) => request(app).put('/api/reservations/5/cancel').set(auth(id));

  test('404 si no existe', async () => {
    Reservation.findById.mockResolvedValue(undefined);
    expect((await cancelar(1)).status).toBe(404);
  });

  test('un usuario no puede cancelar la reserva de otro', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, status: 'pending' });
    const res = await cancelar(99);
    expect(res.status).toBe(403);
    expect(Reservation.cancel).not.toHaveBeenCalled();
  });

  test('no permite cancelar una reserva ya cancelada', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, status: 'cancelled' });
    expect((await cancelar(1)).status).toBe(400);
  });

  test('no permite cancelar con menos de 2 horas de anticipación', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, status: 'pending' });
    Reservation.canBeCancelled.mockResolvedValue(false);
    const res = await cancelar(1);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/2 horas/);
  });

  test('cancela correctamente una reserva propia con tiempo suficiente', async () => {
    Reservation.findById.mockResolvedValue({ id: 5, user_id: 1, status: 'pending' });
    Reservation.canBeCancelled.mockResolvedValue(true);
    Reservation.cancel.mockResolvedValue({ id: 5, status: 'cancelled' });
    const res = await cancelar(1);
    expect(res.status).toBe(200);
  });
});
// pruebas funcionales y de seguridad de autenticacion
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.NODE_ENV = 'test';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../src/models/User');

const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User');

beforeEach(() => jest.resetAllMocks());

describe('POST /api/auth/register', () => {
  const valido = { email: 'ana@correo.com', password: 'Segura123!', firstName: 'Ana', lastName: 'Lopez' };

  test('registra un usuario válido y devuelve un token', async () => {
    User.findByEmail.mockResolvedValue(undefined);
    User.create.mockResolvedValue({ id: 1, email: valido.email, first_name: 'Ana', last_name: 'Lopez', role: 'customer' });
    const res = await request(app).post('/api/auth/register').send(valido);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('rechaza contraseñas de menos de 8 caracteres', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valido, password: '123' });
    expect(res.status).toBe(400);
  });

  test('rechaza un email con formato inválido', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valido, email: 'no-es-email' });
    expect(res.status).toBe(400);
  });

  test('rechaza un rol inventado (evita escalar privilegios)', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valido, role: 'admin' });
    expect(res.status).toBe(400);
    expect(User.create).not.toHaveBeenCalled();
  });

  test('no registra un email repetido', async () => {
    User.findByEmail.mockResolvedValue({ id: 1 });
    const res = await request(app).post('/api/auth/register').send(valido);
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  test('con credenciales correctas devuelve un JWT válido', async () => {
    const hash = await bcrypt.hash('Segura123!', 4);
    User.findByEmail.mockResolvedValue({ id: 1, email: 'ana@correo.com', password_hash: hash, role: 'customer', first_name: 'Ana', last_name: 'Lopez' });
    User.verifyPassword.mockImplementation((p, h) => bcrypt.compare(p, h));
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@correo.com', password: 'Segura123!' });
    expect(res.status).toBe(200);
    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(payload.id).toBe(1);
  });

  test('con contraseña incorrecta responde 401 sin revelar si el email existe', async () => {
    const hash = await bcrypt.hash('otra', 4);
    User.findByEmail.mockResolvedValue({ id: 1, password_hash: hash });
    User.verifyPassword.mockImplementation((p, h) => bcrypt.compare(p, h));
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@correo.com', password: 'mal' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Credenciales inválidas');
  });

  test('con un email que no existe da el mismo mensaje', async () => {
    User.findByEmail.mockResolvedValue(undefined);
    const res = await request(app).post('/api/auth/login').send({ email: 'x@correo.com', password: 'cualquiera1' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Credenciales inválidas');
  });
});

describe('Tokens', () => {
  test('rechaza un token firmado con otro secreto', async () => {
    const falso = jwt.sign({ id: 1 }, 'otro-secreto');
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${falso}`);
    expect(res.status).toBe(403);
  });

  test('rechaza un token expirado', async () => {
    const vencido = jwt.sign({ id: 1 }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${vencido}`);
    expect(res.status).toBe(403);
  });
});
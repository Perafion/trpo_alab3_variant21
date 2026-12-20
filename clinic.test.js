import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createApp } from './server.js';

test('Swagger и ручной лимит 429', async t => {
  const app = createApp({ limit: 1 });
  t.after(() => app.close());
  await app.ready();
  assert.equal(app.swagger({ yaml: true }), await readFile('openapi.yaml', 'utf8'));
  assert.equal((await app.inject('/docs/')).statusCode, 200);
  const request = { method: 'POST', url: '/api/v1/matrix/boundary-sum', payload: { matrix: [[1]] } };
  assert.equal((await app.inject(request)).statusCode, 200);
  const response = await app.inject(request);
  assert.equal(response.statusCode, 429);
  assert.equal(response.json().error.code, 'TOO_MANY_REQUESTS');
  assert.ok(Number(response.headers['retry-after']) > 0);
});

test('Клиника с PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, options: '-c search_path=' + schema });
  const app = createApp({ pool });
  t.after(async () => {
    await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await app.close();
  });
  for (const file of ['02_schema', '03_seed']) {
    const sql = await readFile('sql/' + file + '.sql', 'utf8');
    await pool.query(sql.replaceAll(/\bclinic\b/g, schema));
  }

  async function call(method, path, id, payload, status = 200, code) {
    const headers = id ? { 'x-user-id': id } : {};
    const response = await app.inject({ method, url: '/api/v1' + path, headers, payload });
    assert.equal(response.statusCode, status, method + ' ' + path + ' ' + response.body);
    const { error, data } = response.json();
    if (code) assert.equal(error.code, code);
    if (status === 400) assert.ok(error.details.length);
    return data;
  }

  const login = async (email, password) => (await call('POST', '/auth/login', null, { email, password })).id;
  const user = await login('owner@vet.example', 'User12345!');
  const other = await login('owner2@vet.example', 'OwnerTwo2026!');
  const vet = await login('vet@vet.example', 'VetTest2026!');
  const admin = await login('admin@vet.example', 'AdminTest2026!');
  const rex = '33333333-3333-4333-8333-333333333302';
  const totals = '/account/' + user + '/services-totals';

  await t.test('Регистрация, подтверждение, восстановление и выход', async () => {
    const email = 'New@vet.example';
    const credentials = { email, password: 'Пароль123' };
    const body = { ...credentials, fullName: 'Анна' };
    await call('GET', '/account', null, null, 401, 'UNAUTHORIZED');
    await call('POST', '/auth/register', user, body, 403, 'ALREADY_AUTHENTICATED');
    await call('POST', '/auth/register', null, { ...body, role: 'ADMIN' }, 400);
    assert.equal((await call('POST', '/auth/register', null, body, 201)).email, email.toLowerCase());
    await call('POST', '/auth/register', null, body, 409, 'EMAIL_ALREADY_EXISTS');
    await call('POST', '/auth/login', null, credentials, 403, 'EMAIL_NOT_CONFIRMED');
    await call('POST', '/auth/confirm-email', null, { email });
    await call('POST', '/auth/confirm-email', null, { email }, 409, 'EMAIL_ALREADY_CONFIRMED');
    const id = await login(email, credentials.password);
    await call('POST', '/auth/password-reset', null, { email, newPassword: 'Password2' });
    await call('GET', '/account', id, null, 401);
    await call('POST', '/auth/login', null, credentials, 401, 'INVALID_CREDENTIALS');
    await login(email, 'Password2');
    await call('POST', '/auth/logout', id);
    await call('POST', '/auth/logout', id, null, 401);
  });

  await t.test('Права и профиль', async () => {
    assert.deepEqual((await call('GET', '/account', user)).animalIds, [rex]);
    await call('PATCH', '/account', user, { fullName: 'Анна' });
    await call('PATCH', '/account', vet, { fullName: 'Иван' }, 403);
    assert.equal((await call('GET', '/account/' + user, vet)).fullName, 'Анна');
    await call('GET', '/account/list?role=OPERATOR', vet, null, 403);
    await call('GET', '/account/list?role=ADMIN', admin, null, 400);
    await call('PATCH', '/account/' + user, admin, { email: 'x@vet.example' }, 400);
    await call('PATCH', '/account/' + user, admin, { fullName: 'Мария' });
    await call('GET', '/account/' + admin, vet, null, 404, 'OWNER_NOT_FOUND');
  });

  await t.test('Архив и пересчёт оплаты', async () => {
    assert.deepEqual(await call('GET', totals, user), { ownerId: user, totalCost: 100, paidTotal: 75, debt: 25, currency: 'BYN' });
    await call('GET', totals, other, null, 403);
    assert.equal((await call('GET', '/account/' + other + '/services-totals', admin)).totalCost, 0);
    const { visits } = await call('GET', '/animals/' + rex + '/visits', user);
    assert.deepEqual(visits.map(v => v.cost), [25,45,30]);
    assert.equal(visits[0].isArchived, true);
    const path = '/visits/' + visits[0].id + '/payment';
    await call('PUT', path, vet, { isPaid: true });
    await call('PUT', path, vet, { isPaid: true });
    assert.equal((await call('GET', totals, admin)).debt, 0);
    await call('PUT', path, vet, { isPaid: false }, 403);
    await call('PUT', path, admin, { isPaid: false });
    assert.equal((await call('GET', totals, vet)).debt, 25);
  });

  await t.test('Карточки, породы и чужие животные', async () => {
    assert.equal((await call('GET', '/animals', user)).animals.length, 1);
    assert.equal((await call('GET', '/animals', admin)).animals.length, 2);
    const body = { name: 'Шарик', species: 'собака', breed: 'овчарка' };
    await call('POST', '/animals', user, { ...body, ownerId: other }, 403);
    await call('POST', '/animals', vet, body, 400);
    await call('POST', '/animals', user, { ...body, birthDate: '2099-01-01' }, 400);
    const animal = await call('POST', '/animals', user, body, 201);
    const path = '/animals/' + animal.id;
    await call('GET', path, other, null, 403);
    await call('PATCH', path, user, { species: 'кошка' }, 400);
    await call('PATCH', path, user, { species: 'кошка', breed: null });
    await call('POST', path + '/archive', user);
    await call('POST', path + '/archive', user);
    const updated = await call('GET', path, user);
    assert.equal(updated.breed, null);
    assert.equal(updated.isArchived, true);
  });

  await t.test('Создание и блокировка оператора, приёмы и ограничения', async () => {
    const body = { role: 'OPERATOR', email: 'test@vet.example', fullName: 'Иван', password: 'Password1' };
    const { id } = await call('POST', '/account', admin, body, 201);
    await login(body.email, body.password);
    const visit = { animalId: rex, cost: 0.29, visitDate: '2026-11-01T10:00:00+03:00', reason: 'Другое' };
    await call('POST', '/visits', admin, visit, 400);
    await call('POST', '/visits', vet, { ...visit, operatorId: vet }, 400);
    await call('POST', '/visits', user, visit, 403, 'FORBIDDEN');
    for (const cost of [0, -1, 0.123, '30', 100000000]) await call('POST', '/visits', vet, { ...visit, cost }, 400);
    await call('POST', '/visits', vet, visit);
    const created = await call('POST', '/visits', admin, { ...visit, operatorId: id }, 201);
    const path = '/visits/' + created.id;
    await call('PATCH', path, vet, { cost: 30 }, 403);
    await call('PUT', path + '/payment', vet, { isPaid: true }, 403);
    await call('PATCH', path, id, { diagnosis: 'Здоров' });
    assert.equal((await call('PATCH', path, admin, { diagnosis: null })).diagnosis, null);
    await call('PATCH', '/account/' + id, admin, { email: 'newvet@vet.example' });
    await call('GET', '/account', id, null, 401);
    await login('newvet@vet.example', body.password);
    await call('POST', '/account/' + id + '/block', admin);
    await call('POST', '/account/' + id + '/block', admin);
    await call('GET', '/account', id, null, 403, 'ACCOUNT_BLOCKED');
    const { accounts } = await call('GET', '/account/list?role=OPERATOR', admin);
    assert.ok(accounts.find(a => a.id === id).isBlocked);
  });
});

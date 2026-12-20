import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:3333';
const docs = await fetch(new URL('/docs/json', base));
assert.equal(docs.status, 200);
const { paths } = await docs.json();
assert.equal(Object.values(paths).flatMap(Object.keys).length, 23);
console.log('Swagger: 23 операции');

async function request(path, body, id) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (id) headers['X-User-Id'] = id;
  const response = await fetch(new URL('/api/v1' + path, base), {
    method: body || path === '/auth/logout' ? 'POST' : 'GET',
    headers,
    body: JSON.stringify(body),
    redirect: 'error',
  });
  assert.equal(response.status, 200, path);
  return (await response.json()).data;
}

const result = await request('/matrix/boundary-sum', { matrix: [[1,2,3],[4,5,6],[7,8,9]] });
assert.equal(result.sum, 40);
console.log('Матрица: 40');

for (const [email, password, role] of [
  ['owner@vet.example', 'User12345!', 'USER'],
  ['vet@vet.example', 'VetTest2026!', 'OPERATOR'],
  ['admin@vet.example', 'AdminTest2026!', 'ADMIN'],
]) {
  const { id } = await request('/auth/login', { email, password });
  try {
    const profile = await request('/account', undefined, id);
    assert.equal(profile.role, role);
    console.log(role, 'OK');
    if (role === 'USER') {
      const totals = await request('/account/' + id + '/services-totals', undefined, id);
      assert.equal(totals.currency, 'BYN');
      console.log(totals);
    }
  } finally {
    await request('/auth/logout', undefined, id);
  }
}

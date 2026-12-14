import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './server.js';

const app = createApp();
let url;
before(async () => {
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${app.address().port}/api/v1/matrix/boundary-sum`;
});
after(async () => { await new Promise(resolve => app.close(resolve)); });
async function post(body) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
for (const [name, matrix, sum] of [
  ['3x3', [[1,2,3],[4,5,6],[7,8,9]], 40],
  ['4x4', [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]], 102],
  ['1x1', [[7]], 7], ['2x2', [[1,2],[3,4]], 10],
  ['negative and fractional', [[-1.5,2],[3,-4]], -0.5],
]) {
  test(name, async () => {
    const r = await post({ matrix });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { data: { sum } });
  });
}
for (const [name, body] of [
  ['empty', {matrix:[]}], ['rectangular', {matrix:[[1,2,3],[4,5,6]]}],
  ['ragged', {matrix:[[1,2],[3]]}], ['string', {matrix:[["1"]]}],
  ['missing', {}], ['null', null], ['oversized matrix', {matrix:Array(101).fill([])}],
  ['overflow', {matrix:[[1e308,1e308],[1e308,1e308]]}],
]) {
  test(name, async () => { const r = await post(body); assert.equal(r.status, 400); });
}
test('malformed JSON', async () => {
  const r = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{'});
  assert.equal(r.status,400);
});
test('wrong method', async () => { assert.equal((await fetch(url)).status,405); });
test('wrong content type', async () => { assert.equal((await fetch(url,{method:'POST',body:'{}'})).status,415); });
test('oversized body', async () => {
  const r = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:' '.repeat(524289)});
  assert.equal(r.status,413);
});

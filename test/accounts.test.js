'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), os = require('os'), path = require('path');
process.env.STORE_FILE = path.join(os.tmpdir(), 'bidbat-store-' + process.pid + '.json');
const A = require('../src/accounts');

test('create, log in again, wrong PIN, case-insensitive name', async () => {
  const a = await A.login('Ravi', '1234'); assert.ok(a.created && a.token);
  const b = await A.login('ravi', '1234'); assert.ok(!b.created); assert.equal(b.user, 'Ravi');
  await assert.rejects(() => A.login('RAVI', '9999'), /Incorrect username or PIN/);
  await assert.rejects(() => A.login('x', '1234'), /Username/);
  await assert.rejects(() => A.login('Ravi2', '12'), /PIN/);
  assert.equal(await A.verify(a.token), 'Ravi');
  await A.logout(a.token); assert.equal(await A.verify(a.token), null);
});
test('rate limit after 5 wrong tries', async () => {
  A._reset(); await A.login('Sam', '1111');
  for (let i = 0; i < 5; i++) await assert.rejects(() => A.login('Sam', '2222', '1.1.1.1'), /Incorrect/);
  await assert.rejects(() => A.login('Sam', '1111', '1.1.1.1'), /Too many tries/);
  A._reset(); assert.ok((await A.login('Sam', '1111')).token);
});
test('palettes save, list, update, delete and validate', async () => {
  const p = await A.savePalette('Ravi', { name: '  Four friends ', sizes: [4, 3, 3], ids: [1, 2, 3, 3], ratings: { 1: 5, 2: 0, 9: 4 } });
  assert.deepEqual([p.name, p.sizes, p.ids, p.ratings], ['Four friends', [3, 4], [1, 2, 3], { 1: 5 }]);
  const u = await A.savePalette('ravi', { ...p, name: 'Renamed' });
  const list = await A.listPalettes('RAVI'); assert.equal(list.length, 1); assert.equal(list[0].name, 'Renamed');
  await assert.rejects(() => A.savePalette('Ravi', { name: 'x', ids: [1], ratings: { 1: 11 } }), /10 points/);
  await assert.rejects(() => A.savePalette('Ravi', { name: '', ids: [1] }), /name/);
  await assert.rejects(() => A.savePalette('Ravi', { name: 'x', ids: [-1] }), /Bad player list/);
  const t = (await A.login('Ravi', '1234')).token; assert.equal((await A.paletteForHost(t, u.id)).name, 'Renamed');
  assert.equal(await A.paletteForHost(t, 'nope'), null);
  await A.deletePalette('Ravi', u.id); assert.equal((await A.listPalettes('Ravi')).length, 0);
});
test('data survives a reload of the store', async () => {
  await A.login('Keep', '5555'); await A.savePalette('Keep', { name: 'P', ids: [1] });
  require('../src/store')._forget(); assert.equal((await A.listPalettes('Keep')).length, 1);
  assert.ok(!(await A.login('Keep', '5555')).created);
});

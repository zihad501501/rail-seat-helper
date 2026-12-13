const test = require('node:test');
const assert = require('node:assert/strict');
const vault = require('../src/vault.js');

function memoryStorage() {
  const store = {};
  return {
    store,
    async get(key) {
      if (Array.isArray(key)) return Object.fromEntries(key.map((k) => [k, store[k]]));
      return { [key]: store[key] };
    },
    async set(patch) { Object.assign(store, patch); },
    async remove(keys) {
      for (const k of [].concat(keys)) delete store[k];
    },
  };
}

test('encrypts phone and password with AES-256-GCM and never stores plaintext', async () => {
  const storage = memoryStorage();
  const res = await vault.saveCredentials(storage, { phone: '01712345678', password: 'MyRailwayPassword!' });
  assert.equal(res.saved, true);
  assert.equal(res.maskedPhone, '017****5678');

  const rawDump = JSON.stringify(storage.store);
  assert.ok(!rawDump.includes('MyRailwayPassword!'), 'plaintext password leaked into storage');
  assert.ok(!rawDump.includes('01712345678'), 'unmasked phone leaked into storage');

  const loaded = await vault.loadCredentials(storage);
  assert.deepEqual(loaded, { phone: '01712345678', password: 'MyRailwayPassword!' });
});

test('keeps existing password when updating phone with blank password, and clears cleanly', async () => {
  const storage = memoryStorage();
  await vault.saveCredentials(storage, { phone: '01711112222', password: 'Secret123' });
  const updated = await vault.saveCredentials(storage, { phone: '01899998888', password: '' });
  assert.equal(updated.maskedPhone, '018****8888');
  assert.deepEqual(await vault.loadCredentials(storage), { phone: '01899998888', password: 'Secret123' });

  const cleared = await vault.clearCredentials(storage);
  assert.equal(cleared.saved, false);
  assert.equal(await vault.loadCredentials(storage), null);
});

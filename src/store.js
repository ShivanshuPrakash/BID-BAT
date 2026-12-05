'use strict';
/* Tiny key-value store. With DATABASE_URL set it uses Postgres (survives Render redeploys); otherwise a JSON file (local play). */
const fs = require('fs');
const path = require('path');

const url = process.env.DATABASE_URL;
let backend = 'file', api;

if (url) {
  backend = 'postgres';
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false }, max: 4 });
  let ready;
  const init = () => (ready ||= pool.query('CREATE TABLE IF NOT EXISTS kv (key text PRIMARY KEY, value jsonb NOT NULL)'));
  api = {
    async get(k) { await init(); const r = await pool.query('SELECT value FROM kv WHERE key=$1', [k]); return r.rows[0] ? r.rows[0].value : null; },
    async set(k, v) { await init(); await pool.query('INSERT INTO kv(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', [k, JSON.stringify(v)]); },
    async del(k) { await init(); await pool.query('DELETE FROM kv WHERE key=$1', [k]); },
    async list(prefix) { await init(); const r = await pool.query('SELECT key FROM kv WHERE key LIKE $1', [prefix.replace(/[%_\\]/g, '\\$&') + '%']); return r.rows.map((x) => x.key); },
  };
} else {
  const file = process.env.STORE_FILE || path.join(__dirname, '..', 'data', 'store.json');
  let mem = null, chain = Promise.resolve();
  const load = () => { if (mem) return mem; try { mem = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { mem = {}; } return mem; };
  const save = () => {
    chain = chain.then(() => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(mem)); fs.renameSync(tmp, file);
    }).catch((e) => console.error('store write failed', e));
    return chain;
  };
  api = {
    async get(k) { const v = load()[k]; return v === undefined ? null : JSON.parse(JSON.stringify(v)); },
    async set(k, v) { load()[k] = JSON.parse(JSON.stringify(v)); return save(); },
    async del(k) { delete load()[k]; return save(); },
    async list(prefix) { return Object.keys(load()).filter((k) => k.startsWith(prefix)); },
    _forget() { mem = null; },
  };
}
module.exports = { ...api, backend };

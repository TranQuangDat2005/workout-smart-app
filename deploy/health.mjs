import {poolFor} from './database.mjs';

const db = poolFor(process.env.DATABASE_URL);
try {
  await db.query('SELECT id FROM account LIMIT 0');
  const get = path => fetch('http://127.0.0.1:8080' + path, {signal:AbortSignal.timeout(3000)});
  const home = await get('/');
  if (!home.ok || !(await home.text()).includes('WorkoutSmartApp')) throw Error('Homepage unavailable');
  const state = await get('/api/account/state');
  if (state.status !== 401 || typeof (await state.json()).error !== 'string') throw Error('Account API unavailable');
} finally {
  await db.end();
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { accountApi } from './accounts.mjs';
import { applyMigrations, listMigrations } from './migrations.mjs';

const stamp = db => db.prepare('PRAGMA user_version').get().user_version;
const tables = db => db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(row => row.name);
const sessionToken = 'ab'.repeat(32);
const profile = JSON.stringify({displayName:'Legacy'});
const folderFor = t => mkdtempSync(join(tmpdir(),'workoutsmart-migrations-'));

// Schema and rows exactly as the 2.5.3 server left them, without a user_version stamp.
function legacyDatabase(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE account(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0, documents TEXT NOT NULL DEFAULT '{}');
    CREATE TABLE session(token TEXT PRIMARY KEY,owner INTEGER NOT NULL REFERENCES account(id),expires INTEGER NOT NULL);
    CREATE TABLE assistant_usage(day TEXT NOT NULL, owner INTEGER NOT NULL REFERENCES account(id),
    count INTEGER NOT NULL, PRIMARY KEY(day,owner));`);
  const salt = randomBytes(16).toString('hex');
  const password = 'legacy password for alice';
  const hash = scryptSync(password,salt,64).toString('hex');
  db.prepare('INSERT INTO account(id,email,salt,hash,documents) VALUES(?,?,?,?,?)')
    .run(7,'legacy@example.test',salt,hash,JSON.stringify({'workoutsmart.web.profile.v1':profile}));
  db.prepare('INSERT INTO session VALUES(?,?,?)')
    .run(createHash('sha256').update(sessionToken).digest('hex'),7,Date.now() + 86400000);
  db.close();
  return password;
}

test('a fresh database is migrated in order and stamped once', t => {
  const folder = folderFor(t);
  let api, reader;
  t.after(()=>{ reader?.close(); api?.close(); rmSync(folder,{recursive:true,force:true}); });
  api = accountApi(join(folder,'fresh.sqlite'));
  reader = new DatabaseSync(join(folder,'fresh.sqlite'));
  const migrations = listMigrations();
  assert.ok(migrations.length >= 2);
  assert.deepEqual(migrations.map(({version}) => version), migrations.map((_,index) => index + 1));
  assert.equal(stamp(reader), migrations.length);
  assert.deepEqual(tables(reader), ['account','assistant_usage','session']);
  // Opening the same database again has nothing left to apply.
  assert.equal(applyMigrations(reader, migrations), migrations.length);
  assert.equal(stamp(reader), migrations.length);
});

test('a database from the previous server keeps accounts, sessions and data', async t => {
  const folder = folderFor(t);
  const filename = join(folder,'legacy.sqlite');
  const password = legacyDatabase(filename);
  let api, server;
  t.after(async()=>{
    if (server) await new Promise(resolve=>server.close(resolve));
    api?.close();
    rmSync(folder,{recursive:true,force:true});
  });
  api = accountApi(filename);
  server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const state = await fetch(base+'state',{headers:{cookie:'workout_session=' + sessionToken}});
  assert.equal(state.status,200);
  assert.deepEqual((await state.json()).documents,{'workoutsmart.web.profile.v1':profile});
  const login = await fetch(base+'login',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Request':'1'},
    body:JSON.stringify({email:'legacy@example.test',password})});
  assert.equal(login.status,200);
  const reader = new DatabaseSync(filename);
  assert.equal(stamp(reader), listMigrations().length);
  reader.close();
});

test('a failing migration is rolled back and can be retried', () => {
  const db = new DatabaseSync(':memory:');
  const first = {name:'0001_a.sql',version:1,sql:'CREATE TABLE a(x)'};
  const broken = {name:'0002_b.sql',version:2,sql:'CREATE TABLE b(x); THIS IS NOT SQL;'};
  assert.throws(() => applyMigrations(db,[first,broken]),/0002_b\.sql/);
  assert.equal(stamp(db),1);
  assert.deepEqual(tables(db),['a']);
  applyMigrations(db,[first,{...broken,sql:'CREATE TABLE b(x)'}]);
  assert.equal(stamp(db),2);
  assert.deepEqual(tables(db),['a','b']);
  db.close();
});

test('gaps in numbering and newer databases stop the server', t => {
  const folder = folderFor(t);
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const db = new DatabaseSync(':memory:');
  assert.throws(() => applyMigrations(db,[{name:'0002_late.sql',version:2,sql:'CREATE TABLE late(x)'}]));
  assert.equal(stamp(db),0);
  assert.deepEqual(tables(db),[]);
  writeFileSync(join(folder,'0001_a.sql'),'CREATE TABLE a(x)');
  writeFileSync(join(folder,'0003_c.sql'),'CREATE TABLE c(x)');
  assert.throws(() => applyMigrations(db,listMigrations(folder)));
  assert.deepEqual(tables(db),[]);
  writeFileSync(join(folder,'0002_b.sql'),'CREATE TABLE b(x)');
  assert.equal(applyMigrations(db,listMigrations(folder)),0);
  assert.equal(stamp(db),3);
  db.exec('PRAGMA user_version = 9');
  assert.throws(() => applyMigrations(db,listMigrations(folder)),/mới hơn/);
  db.close();
  const filename = join(folder,'future.sqlite');
  const future = new DatabaseSync(filename);
  future.exec('PRAGMA user_version = 9');
  future.close();
  assert.throws(() => accountApi(filename),/mới hơn/);
  writeFileSync(join(folder,'0004-d.sql'),'CREATE TABLE d(x)');
  assert.throws(() => listMigrations(folder),/0004-d\.sql/);
});

import {testDatabase} from './test-database.mjs';
import {importSqlite} from './import-sqlite.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { accountApi } from './accounts.mjs';
import { applyMigrations, listMigrations } from './migrations.mjs';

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

test('concurrent starts apply migrations exactly once', async t => {
  const {pool} = await testDatabase(t);
  const n = listMigrations().length;
  assert.deepEqual((await Promise.all([applyMigrations(pool),applyMigrations(pool)])).sort(),[0,n]);
  assert.equal(await applyMigrations(pool),n);
});

test('a database from the previous server keeps accounts, sessions and data', async t => {
  const folder = folderFor(t);
  const filename = join(folder,'legacy.sqlite');
  const password = legacyDatabase(filename);
  let api, server;
  t.after(async()=>{
    if (server) await new Promise(resolve=>server.close(resolve));
    await api?.close();
    rmSync(folder,{recursive:true,force:true});
  });
  const {pool,url} = await testDatabase(t);
  assert.equal(await importSqlite(filename,url),1);
  await assert.rejects(importSqlite(filename,url), /trống/);
  api = await accountApi(url);
  server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const state = await fetch(base+'state',{headers:{cookie:'workout_session=' + sessionToken}});
  assert.equal(state.status,200);
  assert.deepEqual((await state.json()).documents,{'workoutsmart.web.profile.v1':profile});
  const login = await fetch(base+'login',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Request':'1'},
    body:JSON.stringify({email:'legacy@example.test',password})});
  assert.equal(login.status,200);
  const result = await pool.query("INSERT INTO account(email,salt,hash) VALUES('next@test.local','s','h') RETURNING id");
  assert.equal(result.rows[0].id,8);
});

test('failed migration rolls back and permits retry',async t=>{
  const {pool} = await testDatabase(t);
  const broken = [{version:1,name:'bad',sql:'CREATE TABLE sample(id int); SELECT 1/0'}];
  await assert.rejects(applyMigrations(pool,broken), /thất bại/);
  assert.equal((await pool.query("SELECT to_regclass('sample') AS name")).rows[0].name,null);
  assert.equal(await applyMigrations(pool),0);
});

test('gaps and newer databases stop startup',async t=>{
  const {pool} = await testDatabase(t);
  await assert.rejects(applyMigrations(pool,[{version:2}]),/liên tiếp/);
  await applyMigrations(pool);
  await assert.rejects(applyMigrations(pool,[]),/mới hơn/);
});

test('invalid SQLite data rolls back all imported rows',async t=>{
  const folder = folderFor(t);
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const filename = join(folder,'broken.sqlite');
  legacyDatabase(filename);
  const db = new DatabaseSync(filename);
  db.exec("INSERT INTO account(email,salt,hash,documents) VALUES('bad@test.local','s','h','bad json')");
  db.close();
  const {pool,url} = await testDatabase(t);
  await assert.rejects(importSqlite(filename,url),{code:'22P02'});
  assert.equal((await pool.query('SELECT * FROM account')).rowCount,0);
});

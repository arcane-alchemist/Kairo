import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fixture } from './test-fixture.js';
import worker from './worker.js';

test('a wallet can read uploaded PNG artwork via the published token URI without a Kairo session', async t => {
  const f = fixture();
  t.after(() => f.sqlite.close());
  const objects = new Map();
  f.env.MEDIA = {
    async put(key, body, { httpMetadata }) { objects.set(key, { body, httpMetadata }); },
    async get(key) { return objects.get(key); },
    async head(key) { return { httpMetadata: objects.get(key).httpMetadata }; },
  };
  const png = readFileSync(new URL('../frontend/icon-512.png', import.meta.url)).toString('base64');
  const upload = await f.request('/artwork', {
    name: 'Final test', description: 'Custom design', role: 'Attendee', image: 'data:image/png;base64,' + png,
  }, await f.login(f.organizer));
  assert.equal(upload.status, 200);
  const { uri, image } = await upload.json();
  const read = (url, method) => worker.fetch(new Request(url, {
    method, headers: { Origin: 'https://wallet.example' },
  }), f.env);
  for (const [url, type] of [[uri, 'application/json'], [image, 'image/png']]) {
    const preflight = await read(url, 'OPTIONS');
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
    const head = await read(url, 'HEAD');
    assert.equal(head.body, null);
    assert.equal(head.headers.get('content-type'), type);
    const response = await read(url, 'GET');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    assert.equal(response.headers.get('content-type'), type);
    if (url === uri) assert.equal((await response.json()).image, image);
    else assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'), png);
  }
  const account = await read('https://kairo.test/api/auth/me', 'GET');
  assert.equal(account.status, 401);
  assert.equal(account.headers.has('access-control-allow-origin'), false);
});

test('publication rejects missing artwork or incorrect image MIME before queueing a mint', async t => {
  const f=fixture();
  t.after(()=>f.sqlite.close());
  t.mock.method(console,'error',()=>{});
  const cookie=await f.login(f.organizer);
  const title='Campus day',description='Workshop attendance';
  const media=await (await f.request('/artwork',{name:title,description,role:'Attendee'},cookie)).json();
  const input={id:crypto.randomUUID(),title,description,club:'Workshop',category:'Technology',venue:'Hall A',approximateAttendees:10,eventStartsAt:f.seconds,eventEndsAt:f.seconds+100,mintStartsAt:f.seconds,mintEndsAt:f.seconds+3600,roleArtwork:[{role:'Attendee',cap:10,...media}]};
  for(const head of [null,{size:16,httpMetadata:{contentType:'text/html'}}]){
    f.env.MEDIA.head=async()=>head;
    const response=await f.request('/organizer/events',input,cookie);
    assert.equal((await response.json()).code,'MEDIA_MISMATCH');
  }
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM chain_actions').get().n,0);
});

test('a confirmed receipt imports from its issuing contract and avoids guessing during outages',async t=>{
  const f=fixture();
  t.after(()=>f.sqlite.close());
  const ticket=crypto.randomUUID(),wallet=f.participant.address,cookie=await f.login(f.participant);
  f.sqlite.prepare("INSERT INTO claims(id,event_id,wallet,method,created_at) VALUES(?,1,?,'ADMIN',?)").run(ticket,wallet,f.seconds);
  f.sqlite.prepare("INSERT INTO jobs(id,status,token_id,created_at) VALUES(?,'confirmed','20',?)").run(ticket,f.seconds);
  const archived='0x90a2920272dd3852193A79DA621B1Ccc9D093714';
  f.chain.claimContract=async(id,owner,token)=>id===1&&owner===wallet&&String(token)==='20'?archived:null;
  const read=async()=> (await f.request('/claims/'+ticket,undefined,cookie)).json();
  assert.equal((await read()).contractAddress,archived);
  f.chain.claimContract=async()=>{throw Error('RPC unavailable');};
  const receipt=await read();
  assert.equal(receipt.contractAddress,null);
  assert.equal(receipt.status,'confirmed');
});

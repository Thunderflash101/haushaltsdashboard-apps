import test from 'node:test';
import assert from 'node:assert/strict';
import {example,tr,cb} from './portfolio-fixture.mjs';

const phone='a'.repeat(32),other='b'.repeat(32);
async function fixture(t){
  const f=await example();
  t.after(f.close);
  const grant=(id=phone,role='bankManager')=>f.req('role',{id,role});
  const status=async(id=phone)=>(await f.req('status',undefined,id)).json();
  assert.equal((await f.req('users',{ids:[phone,other]})).status,200);
  return {...f,grant,status};
}

test('existing members need an explicit, owner-only grant for their full user ID',async t=>{
  const {req,status,grant,get}=await fixture(t);
  const input={id:phone,role:'bankManager'};
  assert.equal((await status()).canBank,false);
  assert.equal((await req('role',input,phone)).status,403);
  for(const [id,role] of [[phone.slice(-6),'bankManager'],['c'.repeat(32),'bankManager'],[phone,'owner'],['owner','member']])
    assert.equal((await grant(id,role)).status,400);
  const before=await get('dashboard');
  assert.equal((await grant()).status,200);
  assert.deepEqual((await status('owner')).bankManagers,[phone]);
  assert.equal((await status(other)).canBank,false);
  assert.deepEqual(await get('dashboard'),before);
  const s=await status();
  assert.equal(s.canBank,true);assert.equal(s.owner,false);
  for(const key of ['bridgeSecret','allowedUsers','bankManagers','push','applicationId','redirect','bridgeConfirmed'])assert.equal(s[key],undefined);
  assert.equal(s.connection.redirectUrl,undefined);
  const db=await (await req('dashboard',undefined,phone)).json();
  assert.equal(db.canBank,true);
  assert.equal(db.connection.redirectUrl,undefined);
  assert.doesNotMatch(JSON.stringify([db,s]),/PRIVATE KEY|test-only|private-home|test-hook/);
  for(const route of ['role','users','connection','key','settings','migration','people','quote','disconnect','review','notifications','notifications/test','notifications/devices'])
    assert.equal((await req(route,input,phone)).status,403,route);
  assert.equal((await req('banks',undefined,phone)).status,200);
  assert.equal((await req('banks',undefined,other)).status,403);
  await req('users',{ids:[phone]});
  assert.equal((await status()).canBank,true);
  await req('users',{ids:[]});
  assert.equal((await req('status',undefined,phone)).status,403);
  await req('users',{ids:[phone]});
  assert.equal((await status()).canBank,false);
});

test('a bank manager can link, renew and sync, while the owner controls disconnection and removal',async t=>{
  const {req,status,grant,callback,mock}=await fixture(t);
  await grant();await grant(other);
  let link;
  for(const renewal of [false,true]){
    assert.equal((await req('auth',{extra:true,name:tr,renew:link},phone)).status,200);
    await callback();
    const stage=(await status()).staged;
    const input={id:stage.id,action:'select',uid:stage.accounts[0].uid,share:true,include:true};
    assert.equal((await status(other)).staged,undefined);
    assert.equal((await req('additional',input,other)).status,403);
    assert.equal((await req('additional',{action:'cancel',id:stage.id},other)).status,403);
    assert.equal((await req('additional',input,phone)).status,200);
    const [account]=(await status()).portfolio.accounts;
    if(renewal)assert.equal(link,account.id);
    link=account.id;
    assert.equal(account.balance.amount,850.25);
  }
  assert.deepEqual(mock.deleted,['/sessions/private-1']);
  for(const action of ['remove','include'])assert.equal((await req('additional',{action,id:link,include:false},phone)).status,403);
  mock.clock+=61000;
  assert.equal((await req('additional',{action:'sync',id:link},phone)).status,200);
  assert.equal((await req('auth',{name:'home'},phone)).status,200);
  await callback();
  assert.equal((await req('accounts',{uids:['home']},phone)).status,200);
  mock.clock+=61000;
  const {results}=await (await req('sync',{all:true},phone)).json();
  assert.equal(results.length,2);
  assert.ok(results.every(x=>x.balanceUpdated));
  const before=(await status('owner')).portfolio;
  await grant(phone,'member');
  assert.equal((await req('sync',{all:true},phone)).status,403);
  assert.equal((await req('auth',{name:cb,extra:true},phone)).status,403);
  assert.equal((await status()).canBank,false);
  assert.deepEqual((await status('owner')).portfolio,before);
  assert.equal((await status('owner')).accounts[0].selected,true);
});

test('revocation cancels the initiated or staged consent without revoking an existing bank',async t=>{
  const {req,grant,callback,status,mock}=await fixture(t);
  await grant();
  await req('auth',{name:tr,extra:true},phone);
  await grant(phone,'member');
  await assert.rejects(callback,/abgelaufene/);
  await grant();
  await req('auth',{name:cb,extra:true},phone);await callback();
  assert.ok((await status()).staged);
  await req('users',{ids:[other]});
  assert.equal((await status('owner')).staged,null);
  assert.deepEqual(mock.deleted,['/sessions/private-1']);
  assert.equal((await status('owner')).accounts[0].selected,true);
});

test('the role survives an app restart independently of dashboard state',async t=>{
  const {grant,app,start}=await fixture(t);
  await grant();app.stop();
  const next=start();
  try{
    await new Promise(resolve=>next.ingress.listen(0,'127.0.0.1',resolve));
    const s=await (await fetch('http://127.0.0.1:'+next.ingress.address().port+'/api/status',{headers:{'X-Remote-User-Id':phone}})).json();
    assert.equal(s.canBank,true);assert.equal(s.owner,false);
    assert.equal(next.getDatabase().state.bankManagers,undefined);
  }finally{next.stop();}
});

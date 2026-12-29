import assert from 'node:assert/strict';
import test from 'node:test';
import {example,tr,cb} from './portfolio-fixture.mjs';
import {wealthReport,net,validateWealth,emptyWealth} from '../haushaltsdashboard/app/public/wealth.mjs';
import {analyzeMonth} from '../haushaltsdashboard/app/public/finance.mjs';
const setup=async t=>{const f=await example();t.after(f.close);return f;};
test('extra consent is staged privately, can be cancelled, and cannot replace the household account',async t=>{
  const {stage,req,get,callback,mock}=await setup(t);
  const s=await stage(tr);
  assert.equal(s.accounts.length,1);assert.equal(s.accounts[0].uid,'tr');
  assert.equal((await get('dashboard')).portfolio.accounts.length,0);
  assert.equal((await (await req('status',undefined,'member')).json()).staged,undefined);
  await assert.rejects(callback);
  for(const [share,uid] of [[false,'tr'],[true,'home']])assert.equal((await req('additional',{action:'select',share,id:s.id,uid})).status,400);
  assert.equal((await req('additional',{action:'cancel',id:s.id})).status,200);
  assert.deepEqual(mock.deleted,['/sessions/private-1']);
  await req('auth',{name:cb});await assert.rejects(callback,/Haushalts-IBAN/);
  assert.equal((await get('status')).accounts[0].selected,true);
  assert.equal((await req('sync',{})).status,200);
});
test('two independent ledgers, stable renewal, duplicates, failure isolation and selective removal',async t=>{
  const {req,link,stage,get,mock,app}=await setup(t);
  const a=await link(tr),b=await link(cb);
  const duplicate=await stage(tr);assert.equal(duplicate.accounts.length,0);
  await req('additional',{id:duplicate.id,action:'cancel'});
  await app.tick();
  const db=await get('dashboard');
  assert.equal(db.forecastBank.amount,1500);assert.equal(db.state.bookings.length,1);
  assert.equal(db.state.bookings[0].flowType,'transfer');
  const month=analyzeMonth(db.state.bookings,'2026-11',{spendingOnly:true});
  assert.equal(month.expense,0);assert.equal(month.cashExpense,50);
  assert.deepEqual(db.portfolio.accounts.map(x=>x.count),[4,1]);
  const rows=await get('ledger?id='+a);
  assert.deepEqual(rows.map(x=>x.kind),['Umbuchung','Umsatz','Zinsen','Dividende']);
  assert.doesNotMatch(JSON.stringify([db.portfolio,rows]),/private-|TEST-TR|TEST-CB|session_id|bankId/);
  assert.equal((await req('additional',{id:a,action:'sync'})).status,429);
  await link(tr,a);
  assert.deepEqual(mock.deleted,['/sessions/private-3','/sessions/private-1']);
  assert.equal((await req('additional',{id:a,action:'sync'})).status,429);
  mock.clock+=61000;
  assert.equal((await (await req('additional',{id:a,action:'sync'})).json()).added,0);
  mock.clock+=13*3600000;mock.fail='tr';mock.missing=true;
  await app.tick();
  const after=(await get('dashboard')).portfolio.accounts;
  assert.equal(after[0].failed,true);assert.equal(after[0].balance.amount,850.25);
  assert.equal(after[1].oldBalance,true);assert.equal(after[1].balance.amount,120);
  assert.notEqual(after[1].lastSync,after[0].lastSync);
  await req('additional',{id:a,action:'remove'});
  assert.equal((await req('ledger?id='+a)).status,404);
  assert.equal((await get('dashboard')).portfolio.accounts[0].id,b);
  assert.equal((await get('status')).accounts[0].selected,true);
  assert.ok(!mock.deleted.includes('/sessions/private-home'));
});
test('only approved symbols fetch prices, without bank headers, stale results retain the last EUR price',async t=>{
  const {req,get,mock,app}=await setup(t);
  const refresh=symbol=>req('quote',{symbol,action:'refresh'});
  for(const s of ['../foo','https://example.com','1.DE?test','A.DE/','a'])assert.equal((await refresh(s)).status,400);
  assert.equal(mock.requests.length,0);
  assert.equal((await refresh('EUNL.DE')).status,200);
  assert.equal(mock.requests[0].opts.headers.Authorization,undefined);
  mock.clock+=13*3600000;mock.version=1;
  await app.tick();
  assert.equal((await get('dashboard')).portfolio.quotes[0].price,121);
  mock.clock+=13*3600000;mock.currency='USD';await app.tick();
  const [q]=(await get('dashboard')).portfolio.quotes;
  assert.equal(q.failed,true);assert.equal(q.price,121);
  await req('quote',{symbol:'EUNL.DE',action:'remove'});
  assert.deepEqual((await get('dashboard')).portfolio.quotes,[]);
});
test('quote valuation, manual fallback, overdraft and account scope never double-count cash or create spurious gains',()=>{
  const report={today:'2026-11-18'};
  const data={...emptyWealth(),includeAccount:false,positions:[{id:'p',kind:'depot',name:'ETF',broker:cb,symbol:'EUNL.DE',units:3.25,valueCents:30000,date:report.today}]};
  const portfolio={accounts:[{id:'a'.repeat(24),included:true,balance:{date:report.today,amount:-10}},{included:false,balance:{amount:450}}],
    quotes:[{symbol:'EUNL.DE',price:120,previous:100,date:report.today,month:'2026-11'}]};
  const w=wealthReport(data,report,portfolio);
  assert.equal(net(w.point),38000);assert.equal(Math.round(w.holdings[0].monthly),20);
  data.history=[w.point];assert.equal(validateWealth(data),null);
  const next=wealthReport(data,{today:'2026-11-19'});
  assert.equal(net(next.point),30000);assert.equal(next.difference,null);
  assert.equal(next.holdings[0].fallback,true);
  data.positions[0].units=-1;assert.ok(validateWealth(data));
});
test('a later IBAN match updates previous imports without changing a manually chosen booking type',async t=>{
  const {req,link,mock,get}=await setup(t);
  await req('sync',{});
  const first=(await get('dashboard')).state.bookings[0];
  assert.notEqual(first.flowType,'transfer');
  await link(tr);mock.clock+=61000;
  await req('sync',{});
  const db=await get('dashboard');
  assert.equal(db.state.bookings[0].flowType,'transfer');
  Object.assign(db.state.bookings[0],{flowManual:true,flowType:'investment'});
  assert.equal((await req('dashboard',db)).status,200);
  mock.clock+=61000;await req('sync',{});
  assert.equal((await get('dashboard')).state.bookings[0].flowType,'investment');
});
test('additional sync remains available after household disconnect, and expired consent retains the old balance',async t=>{
  const {req,link,mock,get,app}=await setup(t);
  const id=await link(cb);
  assert.equal((await req('disconnect',{})).status,200);
  await app.tick();
  const [before]=(await get('dashboard')).portfolio.accounts;
  assert.equal(before.balance.amount,120);
  mock.clock+=91*86400000;
  assert.equal((await req('additional',{id,action:'sync'})).status,400);
  const [after]=(await get('dashboard')).portfolio.accounts;
  assert.equal(after.expired,true);assert.deepEqual(before.balance,after.balance);
  assert.equal((await req('additional',{id,action:'include',include:false})).status,200);
  assert.equal((await get('dashboard')).portfolio.accounts[0].included,false);
});
test('first read and scheduled read use the approved accounts even without transaction data',async t=>{
  const {link,get,mock,app}=await setup(t);
  mock.fail='tr';
  await link(tr);await link(cb);
  const initial=(await get('dashboard')).portfolio;
  assert.equal(initial.accounts[0].balance.amount,850.25);
  assert.equal(initial.accounts[0].lastSync,null);
  assert.equal(initial.accounts[0].failed,true);
  assert.equal(initial.accounts[0].oldBalance,false);
  assert.equal(initial.accounts[1].balance.amount,120);
  const authCount=mock.requests.filter(r=>r.url.endsWith('/auth')).length;
  mock.amount={tr:'0.00',cb:'250.99'};mock.fail='home';
  mock.clock+=12*3600000;
  await app.tick();
  const next=await get('dashboard');
  assert.deepEqual(next.portfolio.accounts.map(a=>a.balance.amount),[0,250.99]);
  assert.equal(next.portfolio.accounts[0].count,4);
  assert.equal(next.portfolio.accounts[0].failed,false);
  assert.equal(mock.requests.filter(r=>r.url.endsWith('/auth')).length,authCount);
  assert.ok(mock.requests.every(r=>new URL(r.url).hostname==='api.enablebanking.com'));
});
test('manual update reads every connected account with auto sync off, keeps balances independent from ledger errors',async t=>{
  const {link,get,req,mock,app}=await setup(t);
  await req('settings',{autoSync:false,intervalHours:24,historyDays:90});
  await link(tr);await link(cb);await app.tick();
  assert.ok((await get('dashboard')).portfolio.accounts.every(a=>a.balance===null));
  assert.equal((await req('sync',{all:true},'member')).status,403);
  const initial=await (await req('sync',{all:true})).json();
  assert.equal(initial.results.length,3);assert.ok(initial.results.every(r=>r.balanceUpdated));
  const before=await get('dashboard');
  mock.clock+=61000;mock.fail='tr';mock.amount={tr:'900.55',cb:'225.00'};
  const refresh=await (await req('sync',{all:true})).json();
  assert.equal(refresh.results[1].transactionsUpdated,false);
  const next=await get('dashboard');
  assert.deepEqual(next.portfolio.accounts.map(a=>a.balance.amount),[900.55,225]);
  assert.equal(next.portfolio.accounts[0].lastSync,before.portfolio.accounts[0].lastSync);
  assert.equal(next.portfolio.accounts[0].count,4);
  assert.ok(!wealthReport(emptyWealth(),{today:'2026-11-18'},next.portfolio).warnings.some(x=>x.includes(tr)));
});
test('an available or outdated balance does not replace a more recent booked balance',async t=>{
  const {link,req,mock,get}=await setup(t);
  const id=await link(tr);
  const before=(await get('dashboard')).portfolio.accounts[0].balance;
  mock.amount={tr:'7000.00'};
  for(const [type,day] of [['ITAV','2026-11-18'],['CLBD','2026-10-28'],['ITBD','2027-02-01']]){
    mock.balanceType=type;mock.balanceDate=day;mock.clock+=61000;
    const r=await (await req('additional',{action:'sync',id})).json();
    assert.equal(r.balanceUpdated,false);assert.equal(r.transactionsUpdated,true);
    const [a]=(await get('dashboard')).portfolio.accounts;
    assert.equal(a.oldBalance,true);assert.deepEqual(a.balance,before);
  }
});
test('after restart both saved bank sessions refresh automatically without another authorization',async t=>{
  const {link,app,start,mock}=await setup(t);
  await link(tr);await link(cb);
  await app.tick();
  app.stop();
  mock.requests.length=0;
  const restarted=start();
  try{
    await restarted.tick();
    assert.equal(mock.requests.length,0);
    mock.clock+=12*3600000;
    await restarted.tick();
    assert.deepEqual(mock.requests.map(r=>new URL(r.url).pathname).sort(),
      ['cb','home','tr'].flatMap(id=>['balances','transactions'].map(path=>'/accounts/'+id+'/'+path)));
    assert.ok(mock.requests.every(r=>r.opts.method==='GET'));
  }finally{restarted.stop();}
});

test('Trade Republic OTHR goes into wealth once, separately from ETF, transfers and Consors cash',async t=>{
  const {mock,link,get,req}=await setup(t);
  mock.balanceType='OTHR';
  const id=await link(tr);await link(cb);
  const data={...emptyWealth(),includeAccount:false,positions:[
    {id:'etf',kind:'depot',name:'ETF',broker:tr,valueCents:10000,date:'2026-11-18'}
  ]};
  const total=async()=>net(wealthReport(data,{today:'2026-11-18'},(await get('dashboard')).portfolio).point);
  assert.equal(await total(),95025);
  const [trade,consors]=(await get('status')).portfolio.accounts;
  assert.equal(trade.balance.type,'OTHR');assert.equal(trade.indications.length,0);
  assert.equal(consors.balance,null);assert.equal(consors.indications[0].type,'OTHR');
  await req('additional',{action:'include',id,include:false});
  assert.equal(await total(),10000);
  await req('additional',{action:'include',id,include:true});
  mock.clock+=61000;mock.fail='tr';mock.amount={tr:'125.50'};
  const r=await (await req('additional',{action:'sync',id})).json();
  assert.equal(r.balanceUpdated,true);assert.equal(r.transactionsUpdated,false);
  assert.equal(await total(),22550);
  mock.clock+=61000;mock.amount.tr='-25.00';
  await req('additional',{action:'sync',id});
  assert.equal(await total(),7500);
  assert.equal((await get('dashboard')).state.bookings.length,0);
});

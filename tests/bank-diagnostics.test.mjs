import test from 'node:test';
import assert from 'node:assert/strict';
import {example,tr,cb,account,tx} from './portfolio-fixture.mjs';
import {applyTradeCash,summary,collect} from '../haushaltsdashboard/app/lib/linked.mjs';
import {BankError} from '../haushaltsdashboard/app/lib/banking.mjs';

const now=Date.parse('2026-12-29T18:00:00Z');
const vault={settings:{historyDays:90},connection:{},additional:[]};
const link={account:account('fake','PRIVATE'),rows:[]};
const amount=value=>({amount:value,currency:'EUR'});
const read=(balances,rows,existing=link)=>collect({
  request:async()=>({balances}),transactions:async()=>rows
},existing,vault,now);

test('both requests fail independently without leaking provider text or advancing cursors',async()=>{
  const result=await collect({
    request:async()=>{throw new BankError(429,'PRIVATE_TOKEN');},
    transactions:async()=>{throw new BankError(400,'WRONG_TRANSACTIONS_PERIOD');}
  },link,vault,now);
  assert.equal(result.lastSync,undefined);
  assert.equal(result.rows,undefined);
  assert.equal(result.balance,null);
  assert.equal(result.report.balance.status,429);
  assert.match(result.report.balance.reason,/Abruflimit/);
  assert.equal(result.report.transactions.code,'WRONG_TRANSACTIONS_PERIOD');
  assert.equal(result.report.until,'2026-12-29');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  const unknown=await collect({request:async()=>null,transactions:async()=>{throw Error('Umsatz PRIVATE');}},link,vault,now);
  assert.match(unknown.report.balance.reason,/Format/);
  assert.doesNotMatch(JSON.stringify(unknown),/PRIVATE/);
});

test('successful empty list has a timestamp and available funds stay outside booked balances',async()=>{
  const result=await read([{balance_type:'CLAV',balance_amount:amount('81.0000')}],[]);
  assert.equal(result.report.values[0].amount,81);
  assert.equal(result.balance,null);
  assert.equal(result.result.transactionsUpdated,true);
  assert.equal(result.lastSync,new Date(now).toISOString());
  assert.equal(result.report.stats.added,0);
  assert.deepEqual(result.rows,[]);
});

test('extra decimal zeros and minimal booked entries are safe, invalid rows never cause partial imports',async()=>{
  const row={transaction_amount:amount('25.1000'),status:'BOOK',credit_debit_indicator:'DBIT',booking_date:'2026-12-28'};
  const result=await read([{balance_type:'CLBD',balance_amount:amount('-3.2700')}],[row]);
  assert.equal(result.balance.amount,-3.27);
  assert.equal(result.rows[0].amount,-25.1);
  const existing={...link,...result};
  for(const [change,reason] of [[{transaction_amount:amount('25.101')},/Umsatzbetrag/],
    [{booking_date:''},/Buchungsdatum/],[{credit_debit_indicator:null},/Umsatzrichtung/],
    [{status:null},/Buchungsstatus/],[{transaction_amount:null},/Währung/]]){
    const failed=await read([{balance_type:'ITBD',balance_amount:amount('3.001')}],[tx('other',10),{...row,...change}],existing);
    assert.deepEqual(failed.balance,result.balance);
    assert.equal(failed.rows,undefined);
    assert.equal(failed.lastSync,undefined);
    assert.match(failed.report.transactions.reason,reason);
  }
});

test('only banking roles get the latest diagnostic in settings, success clears stale errors',async t=>{
  const f=await example();t.after(f.close);
  const manager='d'.repeat(32),member='e'.repeat(32);
  await f.req('users',{ids:[manager,member]});await f.req('role',{id:manager,role:'bankManager'});
  f.mock.fail='tr';f.mock.missing=true;
  const id=await f.link(tr);
  const status=async user=>(await (await f.req('status',undefined,user)).json()).portfolio;
  for(const who of ['owner',manager]){
    const [a]=(await status(who)).accounts;
    assert.equal(a.lastSync,null);
    assert.equal(a.report.transactions.code,'ASPSP_TIMEOUT');
    assert.match(a.report.balance.reason,/keine Salden/);
  }
  assert.equal(await status(member),undefined);
  assert.equal((await f.get('dashboard')).portfolio.accounts[0].report,undefined);
  f.mock.fail=null;f.mock.missing=false;f.mock.clock+=61000;
  await f.req('additional',{action:'sync',id},manager);
  const [a]=(await status(manager)).accounts;
  assert.equal(a.report.transactions,undefined);
  assert.equal(a.report.balance,undefined);
  assert.equal(a.report.stats.added,4);
});

test('extra consent requests both reads. Only manual access denials check an existing session, without retrying',async t=>{
  const f=await example();t.after(f.close);
  f.mock.denied='tr';f.mock.access={balances:true,transactions:false,accounts:['PRIVATE']};
  const id=await f.link(tr);
  assert.equal(f.mock.auth.access.balances,true);
  assert.equal(f.mock.auth.access.transactions,true);
  const sessions=()=>f.mock.requests.filter(x=>new URL(x.url).pathname.startsWith('/sessions/'));
  assert.equal(sessions().length,0);
  const sync=async()=>{
    f.mock.clock+=61000;
    assert.equal((await f.req('additional',{action:'sync',id})).status,200);
    return (await f.get('status')).portfolio.accounts[0].report;
  };
  const report=await sync();
  assert.equal(sessions().length,1);
  assert.equal(sessions()[0].opts.method,'GET');
  assert.match(report.consent,/keine Umsätze/);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE|private-|session_id/);
  assert.equal(f.mock.requests.filter(x=>x.url.includes('/transactions?')).length,2);
  f.mock.access={};
  assert.equal((await sync()).consent,undefined);
  f.mock.denied=null;
  assert.equal((await sync()).consent,undefined);
  assert.equal(sessions().length,2);
});

test('additional EUR balances have separate labels, no raw fields and no promotion to booked cash',async()=>{
  const entry=(balance_type,value,reference_date,currency='EUR')=>({
    balance_type,balance_amount:{amount:value,currency},reference_date,name:'PRIVATE',last_committed_transaction:'SECRET'
  });
  const result=await read([
    entry('XPCD','42.55','2026-12-29'),entry('XPCD','99','2026-12-25'),
    entry('VALU','1.91','2026-12-30'),entry('INFO','0'),entry('OTHR','-2.40'),
    entry('PRIVATE-CODE','7'),entry('OPBD','5',undefined,'USD'),entry('PRCD','10.003')
  ],[tx('one',4),tx('two',-3),tx('three',1)]);
  assert.equal(result.balance,null);assert.equal(result.rows.length,3);
  assert.deepEqual(result.report.values.map(b=>[b.type,b.amount]),[['XPCD',42.55],['INFO',0],['OTHR',-2.4],['UNBEKANNT',7]]);
  assert.doesNotMatch(JSON.stringify(result.report),/PRIVATE|SECRET/);
  const [a]=summary({additional:[{...link,...result}]},now);
  assert.equal(a.report,undefined);
  assert.equal(a.indications[0].label,'Erwarteter Saldo');
  assert.equal(a.indications[1].inferredDate,true);
  const next=await read([entry('ITBD','20'),entry('XPCD','21')],[],{...link,...result});
  assert.equal(next.balance.amount,20);
  assert.equal(next.report.values,undefined);
  assert.equal(next.oldBalance,false);
});

test('legacy available balance still displays without exposing diagnostics',()=>{
  const [a]=summary({additional:[{...link,report:{available:{amount:4,type:'ITAV',date:'2026-12-29',account:'PRIVATE'}}}]},now);
  assert.equal(a.indications[0].amount,4);
  assert.doesNotMatch(JSON.stringify(a.indications),/PRIVATE/);
  assert.equal(a.balance,null);
});

test('EXPIRED_SESSION overrides the future date, pauses reads, and clears on renewal',async t=>{
  const f=await example();t.after(f.close);
  const id=await f.link(cb);
  f.mock.clock+=61000;f.mock.expired='cb';
  await f.req('additional',{action:'sync',id});
  const [a]=(await f.get('status')).portfolio.accounts;
  assert.equal(a.expired,true);assert.ok(Date.parse(a.validUntil)>f.mock.clock);
  assert.equal(a.report.transactions.code,'EXPIRED_SESSION');
  assert.equal(a.count,1);assert.equal(a.balance.amount,120);
  f.mock.clock+=13*3600000;
  f.mock.requests.length=0;
  await f.app.tick();
  assert.ok(!f.mock.requests.some(r=>r.url.includes('/accounts/cb/')));
  f.mock.expired=null;
  await f.link(cb,id);
  const [b]=(await f.get('status')).portfolio.accounts;
  assert.equal(b.expired,false);assert.equal(b.count,1);assert.equal(b.failed,false);
  assert.equal(b.report.balance,undefined);
});

test('Trade Republic cash fallback is restricted to this bank and valid current EUR amounts',async()=>{
  const entry=(balance_type,value,date='2026-12-29',currency='EUR')=>({
    balance_type,balance_amount:{amount:value,currency},reference_date:date
  });
  const trade={...link,name:tr};
  const only=await read([entry('ITAV','150'),entry('OTHR','111.33')],[],trade);
  assert.equal(only.balance.type,'OTHR');assert.equal(only.balance.amount,111.33);
  assert.equal(only.result.balanceUpdated,true);assert.equal(only.oldBalance,false);
  assert.equal(only.report.balance,undefined);
  assert.deepEqual(only.report.values.map(b=>b.type),['ITAV']);
  for(const name of [cb,'Other Trade Republic','Trade Republic Card','']){
    const result=await read([entry('OTHR','100')],[],{...link,name});
    assert.equal(result.balance,null);
    assert.equal(result.report.values[0].amount,100);
  }
  for(const row of [entry('OTHR','14.001'),entry('OTHR','9','2026-12-30'),
    entry('OTHR','12','2026-12-29','USD'),entry('INFO','12'),entry('XPCD','12')]){
    assert.equal((await read([row],[],trade)).balance,null);
  }
  const both=await read([entry('OTHR','22'),entry('ITBD','110')],[],trade);
  assert.equal(both.balance.type,'ITBD');assert.equal(both.balance.amount,110);
  const old=await read([entry('OTHR','15','2026-12-26')],[],{...trade,...only});
  assert.equal(old.balance.amount,111.33);assert.equal(old.oldBalance,true);
  const zero=await read([entry('OTHR','0')],[],{...trade,...only});
  assert.equal(zero.balance.amount,0);assert.equal(zero.oldBalance,false);
  const outage=await read([],[],{...trade,...only});
  assert.equal(outage.oldBalance,true);assert.equal(outage.balance.amount,111.33);
});

test('0.24.1 stored OTHR can be used after an update without changing inclusion, transactions or retrieval time',async()=>{
  const previous=await read([{balance_type:'OTHR',balance_amount:amount('39.50')}],[tx('three',1)]);
  const record={...link,name:tr,included:false,...previous};
  const before=structuredClone(record);
  applyTradeCash(record.name,record,now+86400000);
  assert.equal(record.balance.amount,39.50);assert.equal(record.balance.fetchedAt,before.report.at);
  assert.equal(record.balance.inferredDate,true);
  assert.equal(record.included,false);assert.equal(record.oldBalance,false);
  assert.equal(record.result.balanceUpdated,true);
  assert.deepEqual(record.report.values,[]);assert.deepEqual(record.rows,before.rows);
  const after=structuredClone(record);
  applyTradeCash(record.name,record,now+86400000);
  assert.deepEqual(record,after);
});

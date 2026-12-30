import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'history-test-'));
const app=createApp({dataDir:dir,allowedIngress:['127.0.0.1']});
await new Promise(r=>app.ingress.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.ingress.address().port,headers={'X-Remote-User-Id':'browser-test'};
async function request(data){
  const res=await fetch(origin+'/api/dashboard',data?{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Haushalt-Request':'1'},body:JSON.stringify(data)}:{headers});
  assert.equal(res.status,200);
  return res.json();
}
let browser;
try{
  const db=await request(),payee='Gemeinde Beispiel';
  db.state.fixed=[{name:'Kindergarten',category:'Betreuung',monthly:290,rhythm:'monatlich',status:'Ja',dueDay:10,matchKeyword:payee}];
  db.state.contracts=[{id:'tax',name:'Grundsteuer',provider:payee,category:'Abgaben',amount:215,cycleMonths:3,dueDay:10,anchorMonth:2,
    matchKeyword:payee,status:'active',priceMode:'observed',noticeUnit:'months',renewalMonths:0}];
  db.state.contracts.push({...db.state.contracts[0],id:'kita',name:'Kindergarten',category:'Betreuung',cycleMonths:1,amount:290});
  const base={payee,date:'10.11.2026',amount:-290,purpose:'Kita',fixed:'Ja',category:'Betreuung'};
  db.state.bookings=[
    {...base,fixedIndex:0},{...base,date:'10.10.2026',contractId:'kita',amount:-300},
    {...base,date:'10.09.2026'},{...base,contractId:'tax',category:'Abgaben',purpose:'Grundsteuer',amount:-215},
    ...Array.from({length:43},(_,i)=>({...base,category:'Abgaben',purpose:'Sonstiger Beitrag '+i,payee:'Anderer Empfänger',amount:-10,assignmentPending:true}))
  ];
  await request(db);
  browser=await chromium.launch();
  const page=await browser.newPage({extraHTTPHeaders:headers,timezoneId:'Europe/Berlin',viewport:{width:360,height:800},colorScheme:'dark'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7500);
  await page.clock.setFixedTime(new Date('2026-11-18T12:00:00Z'));
  const $=s=>page.locator(s),saved=()=>page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  await page.goto(origin+'/dashboard.html');
  await $('#more-open').click();
  await $('[data-destination="fixed"]').click();
  const before=await request();
  await $('#fixed-history-open').click();
  assert.equal(await $('#history-count').innerText(),'47 Buchungen');
  assert.equal(await $('.history-payment').count(),40);
  await $('#history-more').click();
  assert.equal(await $('.history-payment').count(),47);
  await $('#history-search').fill('Grundsteuer');
  assert.equal(await $('#history-count').innerText(),'1 Buchung');
  await $('#history-close').click();
  await $('#fixed-overlap button').click();
  assert.equal(await $('#history-count').innerText(),'3 Buchungen');
  assert.match(await $('#history-total').innerText(),/880,00/);
  assert.match(await $('#history-related').innerText(),/2 beim Posten.*2 beim Vertrag.*1 in beiden/);
  assert.equal(await $('#history-payments .history-payment').count(),3);
  assert.doesNotMatch(await $('#history-payments').innerText(),/Grundsteuer/);
  if(process.env.HISTORY_PREVIEW)await page.screenshot({path:process.env.HISTORY_PREVIEW});
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:800});
    assert.ok(await $('#fixed-history').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await $('#history-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await $('#history-month').selectOption('2026-10');
  assert.equal(await $('#history-count').innerText(),'1 Buchung');
  await $('.history-payment button').click();
  assert.match(await $('#booking-contract-info').innerText(),/300,00/);
  await $('#booking-contract-close').click();
  assert.ok(await $('#fixed-history').isVisible());
  await $('#history-related button').click();
  assert.equal(await $('#contract-name').inputValue(),'Kindergarten');
  assert.equal(await $('#contract-linked').inputValue(),'');
  await $('#contract-close').click();
  await $('#fixed-rows').getByRole('button',{name:'Buchungen · Kindergarten · Fixkosten'}).click();
  assert.equal(await $('#history-count').innerText(),'2 Buchungen');
  assert.match(await $('#history-total').innerText(),/580,00/);
  await $('#history-compare').selectOption('kita');
  assert.match(await $('#history-total').innerText(),/880,00/);
  await $('#history-close').click();
  await $('#fixed-reconcile').getByRole('button',{name:'Buchungen · Kindergarten · Vertrag'}).click();
  assert.match(await $('#history-total').innerText(),/590,00/);
  assert.equal((await request()).revision,before.revision);
  await $('.history-payment button').first().click();
  await $('#booking-contract-select').selectOption('fixed:0');
  await $('#booking-contract-save').click();await saved();
  assert.equal(await $('#fixed-history').isVisible(),false);
  assert.equal((await request()).state.bookings[1].fixedIndex,0);
  await $('#undo-action').click();await saved();
  assert.deepEqual((await request()).state.bookings,before.state.bookings);
  assert.deepEqual(errors,[]);
  console.log('Fixed history passed: mobile and desktop, both sources, compare, search, filters, monthly totals, details, reassignment, undo.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

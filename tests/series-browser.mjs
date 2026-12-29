import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'series-'));
const app=createApp({dataDir:dir,allowedIngress:['127.0.0.1']});
await new Promise(resolve=>app.ingress.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+app.ingress.address().port;
const headers={'X-Remote-User-Id':'browser-test'};
async function request(data){
  const res=await fetch(origin+'/api/dashboard',data?{
    method:'POST',headers:{...headers,'Content-Type':'application/json','X-Haushalt-Request':'1'},body:JSON.stringify(data)
  }:{headers});
  assert.equal(res.status,200);
  return res.json();
}
let browser;
try{
  mkdirSync('test-results',{recursive:true});
  browser=await chromium.launch();
  const page=await browser.newPage({extraHTTPHeaders:headers,timezoneId:'Europe/Berlin'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date('2026-11-18T12:00:00Z'));
  const $=selector=>page.locator(selector);
  const saved=()=>page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const original=await request();
  const booking=(date,amount,purpose,extra={})=>({date,amount,payee:'Gemeinde Lotte',purpose,category:'Kommunale Abgaben',fixed:'Möglich',...extra});
  original.state.bookings=[
    booking('15.02.2026',-100.12,'Grundsteuer'),
    booking('15.05.2026',-100.12,'Grundsteuer'),
    booking('17.08.2026',-100.12,'Grundsteuer'),
    booking('01.05.2026',-180,'Kinderbetreuung',{category:'Kindergarten',categoryManual:true}),
    booking('01.06.2026',-180,'Kinderbetreuung'),
    booking('01.07.2026',-180,'Kinderbetreuung'),
    booking('04.07.2026',-180,'Sonstige Gebühr'),
    booking('12.10.2026',-180,'Gebühr',{category:'Sonstiges',fixed:'Nein'}),
    booking('17.08.2026',100.12,'Gutschrift'),
    booking('08.01.2026',-48.99,'Jahresbeitrag',{payee:'Testverein'}),
    booking('08.01.2025',-48.99,'Jahresbeitrag',{payee:'Testverein'})
  ];
  await request(original);
  await page.goto(origin+'/dashboard.html');
  await $('[data-view=bookings]').click();
  const fits=async()=>assert.ok(await $('#series-body').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  const open=()=>$('#series-open').click();
  await open();
  await $('#series-search').fill('Gemeinde');
  assert.equal(await $('.series-item').count(),2);
  await $('.series-item').filter({hasText:'vierteljährlich'}).click();
  assert.equal(await $('#series-category').inputValue(),'Grundsteuer');
  assert.equal(await $('#series-cycle').inputValue(),'3');
  await $('#series-target').click();
  await $('#booking-picker').getByRole('button',{name:'Neuer Posten'}).click();
  await $('#series-next').click();
  await $('#series-back').click();
  assert.equal(await $('#series-target').inputValue(),'new');
  await $('#series-next').click();
  await $('#series-close').click();
  assert.deepEqual((await request()).state.bookings,original.state.bookings);
  await page.setViewportSize({width:390,height:844});
  await open();
  await fits();
  await $('#series-dialog').screenshot({path:'test-results/serien-liste.png'});
  await $('.series-item').filter({hasText:'180,00'}).click();
  await $('.series-choices button').filter({hasText:'Kinderbetreuung'}).click();
  assert.equal(await $('#series-purpose').inputValue(),'Kinderbetreuung');
  await $('#series-purpose').fill('Betreuung');
  await fits();
  assert.equal(await $('#series-category').inputValue(),'Kindergarten');
  assert.equal(await $('#series-cycle').inputValue(),'1');
  assert.equal(await $('.series-rows input:checked').count(),2);
  await $('#series-target').selectOption('new');
  await $('#series-next').click();
  await fits();
  await $('#series-dialog').screenshot({path:'test-results/serien-vorschau.png'});
  await $('#series-next').click();
  await saved();
  const after=(await request()).state;
  assert.equal(after.rules.length,1);
  assert.equal(after.rules[0].purposeContains,'Betreuung');
  assert.equal(after.fixed.length,1);
  assert.equal(after.fixed[0].monthly,180);
  assert.deepEqual(after.bookings.slice(0,4),original.state.bookings.slice(0,4));
  assert.deepEqual(after.bookings.slice(6),original.state.bookings.slice(6));
  assert.ok(after.bookings.slice(4,6).every(b=>b.category==='Kindergarten'&&b.fixed==='Ja'));
  await $('#undo-action').click();
  await saved();
  const undone=(await request()).state;
  for(const key of ['bookings','rules','fixed'])assert.deepEqual(undone[key],original.state[key]);
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:1280,height:1000});
  await open();
  await $('.series-item').filter({hasText:'vierteljährlich'}).click();
  await $('#series-target').selectOption('new');
  await $('#series-dialog').screenshot({path:'test-results/serien-plan.png'});
  await $('#series-next').click();
  await $('#series-next').click();
  await saved();
  await page.reload();
  await $('[data-view=bookings]').click();
  await open();
  await $('.series-item').filter({hasText:'vierteljährlich'}).click();
  assert.equal(await $('#series-target option[value=new]').count(),0);
  assert.match(await $('#series-body').innerText(),/Doppelung/);
  const reloaded=(await request()).state;
  assert.equal(reloaded.fixed[0].rhythm,'vierteljährlich');
  assert.equal(reloaded.fixed[0].anchorMonth,8);
  assert.equal(Math.round(reloaded.fixed[0].monthly*300),10012);
  await $('#series-back').click();
  await $('.series-item').filter({hasText:'180,00'}).click();
  await $('#series-category').fill('Freie Eingabe');
  await $('.series-category-entry button').click();
  await $('#booking-picker').getByRole('button',{name:'Kindergarten',exact:true}).click();
  assert.equal(await $('#series-category').inputValue(),'Kindergarten');
  await $('#series-fixed').selectOption('Ja');
  await $('#series-row-7').uncheck();
  await $('#series-next').click();
  await $('#series-next').click();
  await saved();
  await page.reload();
  await $('[data-view=bookings]').click();
  assert.deepEqual((await request()).state.bookings[7],original.state.bookings[7]);
  const csv=['Buchungstag;Name Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag',
    '01.11.2026;Gemeinde Lotte;Bankimport;Kinderbetreuung;-180,00',
    '15.11.2026;Gemeinde Lotte;Bankimport;Grundsteuer;-100,12',
    '16.11.2026;Gemeinde Lotte;Bankimport;Bearbeitung;-180,01',
    '17.11.2026;Gemeinde Lotte;Bankimport;Gutschrift;180,00'].join('\n');
  await $('#csv-file').setInputFiles({name:'Test.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await $('#csv-commit').click();
  await saved();
  const added=(await request()).state.bookings.slice(-4);
  assert.deepEqual(added.slice(0,2).map(b=>[b.category,b.fixed]),[['Kindergarten','Ja'],['Grundsteuer','Ja']]);
  assert.ok(added.slice(2).every(b=>b.category!=='Kindergarten'&&b.fixed!=='Ja'));
  assert.deepEqual(errors,[]);
  console.log('Series preview, undo, plans, protected rows and mobile layout passed');
}finally{await browser?.close();app.ingress.close();rmSync(dir,{recursive:true,force:true})}

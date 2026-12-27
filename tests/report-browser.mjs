import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'report-'));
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
  const page=await browser.newPage({extraHTTPHeaders:headers,locale:'de-DE',timezoneId:'Europe/Berlin'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date('2026-11-18T12:00:00Z'));
  const $=selector=>page.locator(selector);
  const db=await request();
  const open=()=>page.goto(origin+'/dashboard.html');
  await open();
  await $('#report-today').click();
  assert.ok(await $('#report-print').isDisabled());
  assert.ok(await $('#report-csv').isDisabled());
  await $('#report-close').click();
  const booking=(day,month,amount,category,fixed='Nein',extra={})=>({
    date:day+'.'+month+'.2026',amount,category,fixed,payee:'Privater Testname',purpose:'Privater Testzweck',...extra
  });
  const monthly=(month,food,recreation,energy)=>[
    booking('01',month,3250,'Gehalt'),
    booking('02',month,-1050,'Wohnen','Ja'),
    booking('05',month,-energy,'Energie','Ja'),
    booking('07',month,-220,'ETFs'),
    booking('08',month,-food,'Lebensmittel'),
    booking('12',month,-recreation,'Freizeit'),
    booking('16',month,-50,'Haushaltsgeld'),
    booking('23',month,-105.80,'Mobilität'),
    booking('28',month,-125,'Shopping','Nein',{financeId:'order-'+month}),
    booking('30',month,25,'Shopping','Nein',{flowType:'refund',financeId:'refund-'+month,
      refund:{targetId:'order-'+month,allocations:[{amount:25,category:'Shopping',kind:'expense',fixed:'Nein'}]}})
  ];
  db.state.bookings=[...monthly('09',450,90,140),...monthly('10',385.45,146,140),
    booking('01','11',3250,'Gehalt'),booking('15','11',-100,'Freizeit'),booking('23','11',-150,'Bücher')];
  db.state.budgets={Lebensmittel:450,Freizeit:120,Mobilität:150};
  await request(db);
  await page.reload();
  const revision=(await request()).revision;
  await $('#report-today').click();
  assert.equal(await $('#report-month').inputValue(),'2026-10');
  assert.match(await $('.rp-head h2').innerText(),/Oktober 2026/);
  assert.match(await $('.rp-comparison').innerText(),/8,55.*weniger/);
  assert.match(await $('.rp-totals').innerText(),/1\.052,75/);
  assert.doesNotMatch(await $('#report-content').innerText(),/Privater Test/);
  const title=await page.title();
  await page.setViewportSize({width:1280,height:960});
  await $('#report-dialog').screenshot({path:'test-results/report-desktop.png'});
  const pdf=await page.pdf({path:'test-results/report-sample.pdf',preferCSSPageSize:true,printBackground:true});
  assert.ok(pdf.length>5000);
  assert.equal(await page.title(),title);
  const download=page.waitForEvent('download');
  await $('#report-csv').click();
  const file=await download;
  assert.equal(file.suggestedFilename(),'Monatsbericht-2026-10.csv');
  const csv=readFileSync(await file.path(),'utf8');
  assert.match(csv,/1052,75/);
  assert.doesNotMatch(csv,/Privater Test|<script/);
  for(const width of [390,320,768]){
    await page.emulateMedia({colorScheme:'dark'});
    await page.setViewportSize({width,height:844});
    assert.ok(await $('#report-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'width '+width);
    assert.ok(await $('#report-dialog').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    if(width===390)await page.screenshot({path:'test-results/report-mobile.png'});
  }
  await $('#report-month').selectOption('2026-11');
  assert.match(await $('.rp-comparison').innerText(),/bis Tag 15/);
  assert.doesNotMatch(await $('#report-content').innerText(),/Bücher/);
  await $('#report-analysis').click();
  assert.equal(await $('#explore-month').inputValue(),'2026-11');
  await $('#explore-month').selectOption('2026-09');
  await $('#report-open').click();
  assert.equal(await $('#report-month').inputValue(),'2026-09');
  assert.match(await $('#report-content').innerText(),/Kein Vergleich verfügbar/);
  await page.keyboard.press('Escape');
  assert.equal((await request()).revision,revision);
  const latest=await request();
  latest.state.bookings.push(...Array.from({length:75},(_,i)=>booking('19','10',-i-1,'Testkategorie '+i)));
  await request(latest);
  await page.reload();
  await $('#report-today').click();
  await page.pdf({path:'test-results/report-long.pdf',preferCSSPageSize:true,printBackground:false});
  assert.deepEqual(errors,[]);
  console.log('Report month selection, privacy, CSV, PDF, drill-down, mobile layouts and read-only access passed.');
}finally{await browser?.close();app.stop();rmSync(dir,{recursive:true,force:true});}

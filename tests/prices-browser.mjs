import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'prices-'));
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
  const series=(payee,category,day,values,extra={})=>values.map((amount,i)=>({
    date:day+'.'+String(12-values.length+i).padStart(2,'0')+'.2026',amount:-amount,category,payee,purpose:'Test',fixed:'Ja',...extra
  }));
  const c={id:'mobile',name:'freenet Mobil',provider:'freenet',matchKeyword:'freenet',category:'Mobilfunk',
    amount:24.99,priceMode:'observed',status:'active',cycleMonths:1,anchorMonth:1,dueDay:5,noticeUnit:'months',renewalMonths:0,deadline:'2027-01-31'};
  Object.assign(db.state,{
    people:{first:'Alex',second:'Kim'},incomes:{'2026-11':{joern:3100,bettina:2000}},contracts:[c],
    fixed:[{name:'Vattenfall',category:'Strom',monthly:96,dueDay:3,status:'Ja',rhythm:'monatlich',matchKeyword:'Vattenfall'}],
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1860,date:'2026-11-18'}},
    bookings:[
      ...series('freenet','Mobilfunk','05',[24.99,24.99,29.99,29.99],{contractId:'mobile'}),
      ...series('Netflix','Streaming','07',[10,10,12,12]),
      ...series('DEVK','Versicherung','08',[40,40,52]),
      ...series('Telekom','Internet','10',[55,55,50,50]),
      ...series('Spotify','Musik','15',[12,12,12,12])
    ]
  });
  await request(db);
  const original=await request();
  await page.setViewportSize({width:1370,height:1100});
  await page.goto(origin+'/dashboard.html');
  await $('#price-open').click();
  assert.match(await $('#price-potential').innerText(),/84,00/);
  assert.match(await $('#price-reduced').innerText(),/60,00/);
  assert.equal(await $('.price-card').count(),6);
  await $('#prices-dialog').screenshot({path:'test-results/preischeck.png'});
  await $('#price-filter').selectOption('up');
  assert.equal(await $('.price-card').count(),2);
  await $('#price-search').fill('Mobil');
  assert.equal(await $('.price-card').count(),1);
  await $('.price-card summary').click();
  const inputs=$('.price-comparison input');
  await inputs.first().fill('19,99');
  await inputs.last().fill('49,99');
  assert.match(await $('.price-output').innerText(),/70,01.*120,00.*10,00/s);
  await $('#prices-dialog').screenshot({path:'test-results/tarifvergleich.png'});
  await inputs.first().fill('19.99');
  await inputs.last().fill('130');
  assert.match(await $('.price-output').innerText(),/10,00.*mehr/);
  await inputs.first().fill('-1');
  assert.match(await $('.price-output').innerText(),/Bitte Beträge/);
  await $('.price-payment').first().click();await $('#booking-contract-dialog').waitFor();
  assert.match(await $('#booking-contract-info').innerText(),/freenet/);
  await page.keyboard.press('Escape');
  await $('#prices-dialog').getByText('Vertrag prüfen').click();
  await $('#contract-dialog').waitFor();
  await page.keyboard.press('Escape');
  await $('#notice-open').click();
  await $('#notice-filter').selectOption('price');
  await $('#notice-list').getByText('2 wiederholte Erhöhungen').click();
  assert.equal(await $('#price-filter').inputValue(),'up');
  await $('#price-filter').selectOption('review');
  await $('#prices-dialog').getByText('Im Kalender ansehen').click();
  await $('#payments-dialog').waitFor();
  assert.match(await $('#payments-detail').innerText(),/Vattenfall/);
  await page.keyboard.press('Escape');
  await page.emulateMedia({colorScheme:'dark'});
  await $('#price-open').click();
  await $('#price-filter').selectOption('up');
  await $('.price-card summary').first().click();
  for(const width of [768,390,360,320]){
    await page.setViewportSize({width,height:900});
    assert.ok(await $('#prices-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'width '+width);
    if(width===390)await $('#prices-dialog').screenshot({path:'test-results/preischeck-mobil.png'});
  }
  await $('#price-filter').selectOption('down');
  await $('.price-card summary').click();
  await $('#prices-dialog').getByText('Serie prüfen').click();
  await $('#series-dialog').waitFor();
  assert.equal(await $('#series-search').inputValue(),'Telekom');
  await page.keyboard.press('Escape');
  await $('#more-open').click();await $('[data-destination=contracts]').click();
  await $('#price-contracts').click();await $('#prices-close').click();
  assert.deepEqual((await request()).state,original.state);
  assert.deepEqual(errors,[]);
  console.log('Price overview, savings, comparison, notices, actions, mobile layout and no writes passed');
}finally{await browser?.close();app.ingress.close();rmSync(dir,{recursive:true,force:true})}

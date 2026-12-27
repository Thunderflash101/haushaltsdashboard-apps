import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'today-'));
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
  await page.goto(origin+'/dashboard.html');
  await $('#forecast-preview-open').filter({hasText:'Monatsnetto eintragen'}).click();
  assert.equal(await $('#income-joern').evaluate(e=>e===document.activeElement),true);
  assert.match(await $('#today-balance').innerText(),/Kontostand fehlt/);

  const db=await request();
  Object.assign(db.state,{
    people:{first:'Alex',second:'Kim'},incomes:{'2026-11':{joern:3100,bettina:2000}},
    bankImportAt:'2026-11-18T07:15:00Z',budgets:{Shopping:250,Lebensmittel:450,Freizeit:150},
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1850,date:'2026-11-18'}},
    fixed:[
      {name:'Miete',category:'Wohnen',monthly:1400,dueDay:3,rhythm:'monatlich',status:'Ja',matchKeyword:'Vermieter'},
      {name:'Strom',category:'Strom',monthly:200,dueDay:21,rhythm:'monatlich',status:'Ja',matchKeyword:'Stadtwerke'}
    ],
    bookings:[
      {date:'02.11.2026',amount:500,payee:'Kim',category:'Haushaltsgeld',householdContribution:true},
      {date:'03.11.2026',amount:-1400,payee:'Vermieter',category:'Wohnen',fixed:'Ja'},
      {date:'06.11.2026',amount:-260,payee:'Kleidung',category:'Shopping'},
      {date:'09.11.2026',amount:-380,payee:'Supermarkt',category:'Lebensmittel'},
      {date:'11.11.2026',amount:-150,payee:'Sport',category:'Freizeit'},
      {date:'14.11.2026',amount:-20,payee:'Kiosk',category:'Sonstiges'},
      {date:'16.11.2026',amount:-20,payee:'Mobil',category:'Sonstiges'},
      {date:'17.11.2026',amount:-150,payee:'Depot',category:'ETFs'}
    ].map(b=>({fixed:'Nein',purpose:b.category,...b}))
  });
  await request(db);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.reload();
  await $('#today-rest').filter({hasText:'1.020,00'}).waitFor();
  assert.equal(await $('#today-rest').innerText(),await $('#month-room-remaining').textContent());
  assert.equal(await $('#today-progress').evaluate(el=>el.value),51);
  assert.match(await $('#today-alerts').innerText(),/Shopping.*10,00.*127,45/s);
  assert.match(await $('#today-balance').innerText(),/Strom.*21.11.2026.*1.650,00/s);
  assert.doesNotMatch(await $('#today-balance').innerText(),/Miete/);
  for(const width of [1440,768,390,360,320]){
    await page.setViewportSize({width,height:width>1000?960:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
    if(width<=740){
      assert.deepEqual(await $('.nav button:visible').allTextContents(),['Heute','Budgets','Buchungen','Analyse','Planung','Mehr']);
      assert.ok(await $('.nav').evaluate(el=>el.scrollWidth<=el.clientWidth));
      const {y}=await $('#today-rest').boundingBox();
      assert.ok(y>0&&y<260);
    }
    await page.screenshot({path:'test-results/today-'+width+'.png'});
  }
  await $('#today-balance').getByText('Strom').click();
  assert.match(await $('#forecast-day-detail').innerText(),/21.11.2026.*Strom/s);
  await $('[data-view="overview"]').click();
  await $('#today-details summary').click();
  assert.match(await $('#today-calculation').innerText(),/830,00.*150,00/s);
  await $('#today-alerts button').first().click();
  await $('#flex-dialog').waitFor();
  assert.equal(await $('#flex-dialog-title').innerText(),'Shopping');
  await page.keyboard.press('Escape');
  await $('#today-bookings button').first().click();
  await $('#booking-contract-dialog').waitFor();
  await page.keyboard.press('Escape');
  await $('#more-open').click();
  await $('[data-destination="fixed"]').click();
  await $('#fixed').waitFor();
  await $('[data-view="overview"]').click();
  await $('#today-alerts').getByText('Kostenbeteiligung').click();
  await $('#forecast').waitFor();
  await $('[data-view="overview"]').click();
  await $('#more-open').click();
  const download=page.waitForEvent('download');
  await $('#export-json').click();
  await download;
  assert.equal(await $('#more-dialog').isVisible(),false);
  const updated=await request();
  updated.state.incomes['2026-11'].joern=2000;
  await request(updated);
  await page.reload();
  await $('#today-rest').filter({hasText:'-80,00'}).waitFor();
  assert.equal(await $('#today-history').evaluate(el=>el.open),false);
  await $('#today-history > summary').click();
  await $('#income-joern').waitFor();
  assert.match(await $('#today-label').innerText(),/überschritten/);
  assert.equal(await $('#today-progress').evaluate(el=>el.value),0);
  assert.deepEqual(errors,[]);
  console.log('Today: budget, limits, navigation, details, export, missing income and overspend passed.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

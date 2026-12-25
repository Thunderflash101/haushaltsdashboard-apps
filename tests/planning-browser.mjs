import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'planning-'));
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
  const saved=()=>page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const db=await request();
  Object.assign(db.state,{
    people:{first:'Alex',second:'Kim'},incomes:{'2026-11':{joern:3100,bettina:2000}},
    budgets:{Lebensmittel:450,Freizeit:180},
    reserves:[{name:'Notgroschen',target:2400,saved:1800,due:'2027-04'}],
    fixed:[{name:'Haftpflicht',monthly:10,status:'Ja',category:'Versicherung',rhythm:'jährlich',anchorMonth:11,dueDay:22},
      {name:'Miete',monthly:950,status:'Ja',category:'Wohnen',rhythm:'monatlich',dueDay:2}],
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1850,date:'2026-11-18'},buffer:200,
      incomePlans:[{id:'salary',name:'Gehalt',source:'fixed',amount:3100,day:28,matchKeyword:'Arbeitgeber',startMonth:'2026-11'}],
      oneOffs:[{id:'car',name:'Reifenwechsel',date:'2026-11-21',amount:-185,category:'Auto',kind:'expense',matchKeyword:'Werkstatt'}]},
    bookings:[
      {date:'01.10.2026',amount:-365,payee:'Markt',category:'Lebensmittel'},
      {date:'02.11.2026',amount:-950,payee:'Miete',category:'Wohnen',fixed:'Ja'},
      {date:'10.11.2026',amount:-140,payee:'Wochenmarkt',category:'Lebensmittel'},
      {date:'13.11.2026',amount:-42,payee:'Buchladen',category:'Freizeit'},
      {date:'17.11.2026',amount:-142,payee:'Frischemarkt',category:'Lebensmittel'}
    ].map(b=>({fixed:'Nein',purpose:b.category,...b}))
  });
  await request(db);
  await page.setViewportSize({width:1440,height:1040});
  await page.goto(origin+'/dashboard.html');
  await $('#today-goals').click();
  assert.match(await $('#reserve-list').innerText(),/75 %/);
  await $('#goal-add').click();
  await $('#reserve-name').fill('Sommerurlaub');
  await $('#reserve-target').fill('1800');
  await $('#reserve-saved').fill('600');
  await $('#reserve-due').fill('2027-06');
  assert.match(await $('#goal-info').innerText(),/150,00/);
  await $('#reserve-rate').fill('120');
  await $('#reserve-form button[type=submit]').click();
  await saved();
  assert.match(await $('#reserve-list .plan-warning').innerText(),/Aug.*2027/);
  await $('#reserve-list button').last().click();
  await $('#reserve-rate').fill('');
  await $('#reserve-form button[type=submit]').click();
  await saved();
  await $('#savings').screenshot({path:'test-results/sparziele.png'});
  await $('[data-view=forecast]').click();
  assert.match(await $('#annual-label').innerText(),/10,00/);
  await $('#forecast-horizon').selectOption('365');
  await saved();
  await $('.flex-card[data-category=Lebensmittel]').click();
  await $('#flex-edit > summary').click();
  await $('#flex-carry').check();
  await $('#flex-budget-form button[type=submit]').click();
  await saved();
  await page.reload();
  await $('#today-goals').waitFor();
  assert.match(await $('#today-budgets').innerText(),/535,00/);
  assert.match(await $('#plan-day').innerText(),/109,50/);
  assert.match(await $('#plan-week').innerText(),/766,50/);
  assert.match(await $('#large-preview').innerText(),/Reifenwechsel/);
  assert.match(await $('#goal-preview').innerText(),/Sommerurlaub/);
  await $('[data-view=overview]').click();
  await page.setViewportSize({width:1440,height:1320});
  await page.screenshot({path:'test-results/planung-heute.png'});
  await $('#today-simulate').click();
  assert.equal(await $('#forecast-horizon').inputValue(),'365');
  assert.equal(await $('#projection .today-row').count(),13);
  await $('#purchase-price').fill('1450');
  await $('#purchase-date').fill('2026-11-20');
  await $('#purchase-form [type=submit]').click();
  assert.match(await $('#purchase-result').innerText(),/22.11.2026 unterschritten/);
  await $('#purchase').screenshot({path:'test-results/kaufcheck.png'});
  const stored=(await request()).state;
  assert.equal(stored.reserves.length,2);
  assert.equal(stored.forecast.oneOffs.length,1);
  assert.equal(stored.bookings.length,5);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert.ok(await fits(),'forecast '+width);
    await $('[data-view=overview]').click();
    assert.ok(await fits(),'overview '+width);
    await $('#today-goals').click();
    await $('#reserve-list button').last().click();
    assert.ok(await $('#goal-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await $('#goal-close').click();
    await $('[data-view=overview]').click();
    await $('#today-simulate').click();
  }
  await $('#plan-goals').click();
  await $('#reserve-list .goal-card').last().getByRole('button',{name:'Einzahlung'}).click();
  assert.equal(await $('#deposit-value').inputValue(),'150');
  await $('#deposit-value').fill('40');
  await $('#deposit-booked').check();
  await $('#deposit-form button').click();
  await saved();
  const updated=(await request()).state.reserves.at(-1);
  assert.equal(updated.saved,640);
  assert.deepEqual(updated.payment,{month:'2026-11',total:40,booked:40});
  assert.match(await $('#reserve-list').innerText(),/offen 110,00/);
  await $('#reserve-list button').last().click();
  page.once('dialog',d=>d.accept());
  await $('#goal-remove').click();
  await saved();
  assert.equal((await request()).state.reserves.length,1);
  assert.deepEqual(errors,[]);
  console.log('Planning, goal editing, rollover, purchase simulation, persistence and mobile layout passed.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'payments-'));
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
  const fixed=(name,monthly,dueDay,extra={})=>({name,category:name,monthly,dueDay,status:'Ja',rhythm:'monatlich',matchKeyword:name,...extra});
  const booking=(day,payee,amount,extra={})=>({date:day+'.11.2026',amount,payee,category:payee,purpose:'Test',fixed:'Nein',...extra});
  Object.assign(db.state,{
    people:{first:'Alex',second:'Kim'},incomes:{'2026-11':{joern:3100,bettina:2000}},
    reserves:[{name:'Reise',target:1200,saved:0,due:'2027-10',rate:100}],
    fixed:[fixed('Vattenfall',80,3),fixed('freenet',30,9),fixed('DEVK',12,18,{rhythm:'jährlich',anchorMonth:11}),
      fixed('Gemeinde Lotte',25,20,{rhythm:'vierteljährlich',anchorMonth:2}),fixed('Rundfunkbeitrag',18,24,{rhythm:'vierteljährlich',anchorMonth:11}),
      fixed('Consorsbank',200,26,{category:'ETFs'}),fixed('Netflix',12,14)],
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1860,date:'2026-11-18'},buffer:200,protectedBalance:150,
      incomePlans:[{id:'salary',name:'Gehalt',source:'fixed',amount:3100,day:28,matchKeyword:'Arbeitgeber',startMonth:'2026-11'}],
      oneOffs:[{id:'tyres',name:'Werkstatt',date:'2026-11-20',amount:-185,category:'Auto',kind:'expense',matchKeyword:'Werkstatt'}]},
    bookings:[
      booking('01','Markt',-25,{date:'01.10.2026'}),booking('04','Vattenfall',-80,{fixed:'Ja'}),
      booking('05','EDEKA',-66),booking('07','Shell',-54),booking('09','freenet',-31,{fixed:'Ja'}),
      booking('10','Lidl',-25),booking('12','IKEA',-36),booking('13','Hornbach',-35),
      booking('16','Amazon',-19),booking('18','EDEKA',-24.50),booking('18','PayPal',-6)
    ]
  });
  await request(db);
  const initial=await request();
  const day=n=>$('.payment-day[data-date="2026-11-'+n+'"]');
  await page.setViewportSize({width:1366,height:990});
  await page.goto(origin+'/dashboard.html');
  await $('#payments-open').waitFor();
  assert.match(await $('#plan-free').innerText(),/740,00/);
  assert.match(await $('#plan-day').innerText(),/74,00/);
  assert.match(await $('#plan-week').innerText(),/518,00/);
  await $('.today-hero').screenshot({path:'test-results/verfuegbar.png'});
  await $('#today-details summary').click();
  assert.match(await $('#today-calculation').innerText(),/Offene Fixkosten.*485,00.*Weitere Zahlungen.*185,00.*150,00.*200,00.*100,00.*740,00/s);
  await $('#payments-open').click();
  assert.equal(await $('.payment-day').count(),30);
  assert.equal(await day('18').getAttribute('aria-current'),'date');
  assert.match(await $('#payments-detail').innerText(),/DEVK.*144,00.*EDEKA.*PayPal/s);
  assert.equal(await day('03').locator('img').count(),0);
  assert.equal(await day('04').locator('[data-icon="vattenfall"]').count(),1);
  assert.match(await $('#payments-metrics .open').innerText(),/670,00/);
  assert.match(await $('#payments-metrics .income').innerText(),/3.100,00/);
  assert.match(await $('#payments-metrics .issue').innerText(),/2/);
  await $('#payments-dialog').screenshot({path:'test-results/zahlungskalender.png'});
  await day('09').click();
  assert.match(await $('#payments-detail').innerText(),/1,00.*mehr als geplant/);
  await day('14').click();assert.match(await $('#payments-detail').innerText(),/Überfällig/);
  await day('04').click();await $('#payments-detail button').click();
  await $('#booking-contract-dialog').waitFor();
  assert.match(await $('#booking-contract-info').innerText(),/Vattenfall/);
  await page.keyboard.press('Escape');
  await $('#payments-filter').selectOption('fixed');
  assert.equal(await day('05').locator('img').count(),0);
  assert.match(await $('#payments-metrics .open').innerText(),/485,00/);
  await $('#payments-prev').click();assert.match(await $('#payments-month').innerText(),/Oktober/);
  assert.equal(await $('#payments-prev').isDisabled(),true);
  await $('#payments-filter').selectOption('all');await $('#payments-today').click();
  for(let i=0;i<3;i++)await $('#payments-next').click();
  assert.match(await $('#payments-month').innerText(),/Februar 2027/);
  assert.equal(await $('.payment-day').count(),28);
  assert.equal(await $('#payments-grid [data-icon="lotte"]').count(),1);
  assert.equal(await $('#payments-grid [data-icon="devk"]').count(),0);
  await $('#payments-close').click();
  await $('[data-view=forecast]').click();
  await $('#payments-plan-open').click();
  await page.emulateMedia({colorScheme:'dark'});
  for(const width of [1024,768,390,360,320]){
    await page.setViewportSize({width,height:900});
    await $('#payments-today').click();
    assert.ok(await $('#payments-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width);
    assert.ok(await $('.payment-day').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)),'tiles '+width);
    if(width===390)await $('#payments-dialog').screenshot({path:'test-results/zahlungskalender-mobil.png'});
    await day('20').click();assert.match(await $('#payments-detail').innerText(),/Gemeinde Lotte|Werkstatt/);
  }
  await $('#payments-close').click();
  assert.deepEqual((await request()).state,initial.state);
  assert.deepEqual(errors,[]);
  console.log('Calendar, mobile and desktop, daily limits, calendar filters, income, changed debits, navigation and no writes passed');
}finally{await browser?.close();app.ingress.close();rmSync(dir,{recursive:true,force:true})}

import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'icons-'));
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
  const original=await request();
  const data=[
    ['ALDI Nord','Lebensmittel',-24.65],
    ['Amazon','Shopping',-10.99],
    ['OpenAI','Bildung',-20],
    ['SWTE Netz','Wohnen - Strom',55.08],
    ['PayPal Europe','Shopping',-7.99],
    ['PayPal Europe','Serien & Filme',-12.99,'1234567890123/PP.8027.PP/. Netflix International'],
    ['Lichtspielhaus','Serien & Filme',-13.25],
    ['Sparplan','Kapitalanlage',-50],
    ['Stadthalle','Veranstaltungen',-49],
    ['Maximal langer Beispielname für Überweisungen ohne Händlerzuordnung','Wohnen',-1150]
  ];
  original.state.bookings=data.map(([payee,category,amount,purpose=''],i)=>({
    payee,category,amount,purpose,date:String(18-Math.floor(i/3)).padStart(2,'0')+'.11.2026',fixed:'Nein'
  })).reverse();
  original.state.incomes={'2026-11':{joern:3100,bettina:2000}};
  await request(original);
  const external=[];
  page.on('request',req=>{if(!req.url().startsWith(origin+'/')&&!req.url().startsWith('data:'))external.push(req.url());});
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({colorScheme:'dark'});
  await page.goto(origin+'/dashboard.html');
  await $('#today-bookings img').first().waitFor();
  await $('#today-recent').screenshot({path:'test-results/icons-heute.png'});
  await $('#today-bookings button').first().click();
  assert.equal(await $('#booking-contract-info img').getAttribute('data-icon'),'aldi');
  await $('#booking-contract-close').click();
  await $('[data-view=bookings]').click();
  const images=$('#booking-rows .booking-icon');
  const keys=await images.evaluateAll(nodes=>nodes.map(img=>img.dataset.icon));
  assert.deepEqual(keys,['aldi','amazon','openai','swte','paypal','netflix','clapper-board','potted-plant','admission-tickets','house']);
  await images.evaluateAll(nodes=>Promise.all(nodes.map(img=>img.decode())));
  for(const width of [390,320,1181,1440]){
    await page.setViewportSize({width,height:950});
    assert.ok(await $('#booking-rows').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width);
    assert.ok(await images.evaluateAll(nodes=>nodes.every(img=>img.alt===''&&img.getBoundingClientRect().width>=32)));
    if(width===390||width===1440){
      const first=$('#booking-rows tr').first();
      await first.evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.screenshot({path:'test-results/icons-'+width+'.png'});
      await page.emulateMedia({colorScheme:'light'});
    }
  }
  await $('#booking-compact').click();
  assert.equal(await $('.compact-date').count(),4);
  assert.match(await $('.compact-item').nth(5).innerText(),/Netflix · PayPal/);
  await page.reload();
  await $('[data-view=bookings]').click();
  assert.equal(await $('#booking-compact').getAttribute('aria-pressed'),'true');
  await page.emulateMedia({colorScheme:'dark'});
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:970});
    const first=$('.compact-item').first();
    await first.click();
    assert.equal(await first.getAttribute('aria-expanded'),'true');
    assert.ok(await $('#booking-rows .category-select').first().isVisible());
    assert.ok(await $('#booking-rows').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'compact '+width);
    await first.click();
    if(width===390){
      await page.mouse.move(0,0);
      await $('.compact-date').first().evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.screenshot({path:'test-results/icons-kompakt.png'});
    }
  }
  await $('#bulk-mode').click();
  assert.equal(await $('.compact-item').count(),0);
  assert.ok(await $('#booking-rows .booking-select').first().isVisible());
  await $('#bulk-mode').click();
  assert.equal(await $('.compact-item').count(),10);
  await $('.compact-item').first().click();
  await $('#booking-rows .booking-purpose-cell button').first().click();
  await $('#booking-contract-close').click();
  await $('#booking-compact').click();
  const decoded=await page.evaluate(async()=>{
    const {art}=await import('./booking-art.mjs');
    await Promise.all(Object.values(art).map(async raw=>{
      const img=new Image();
      img.src=raw.startsWith('<svg')?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw):raw;
      await img.decode();
    }));
    return Object.keys(art).length;
  });
  assert.ok(decoded>=70);
  assert.deepEqual(external,[]);
  assert.deepEqual((await request()).state.bookings,original.state.bookings);
  assert.deepEqual(errors,[]);
  console.log('Offline booking icons in overview, details, mobile cards and desktop table passed.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

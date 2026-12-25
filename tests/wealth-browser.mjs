import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'wealth-'));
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
  const saved=async(action)=>{
    const response=page.waitForResponse(r=>r.url().endsWith('/api/dashboard')&&r.request().method()==='POST');
    await action();
    assert.equal((await response).status(),200);
  };
  await open();
  await $('#wealth-open').click();
  assert.equal(await $('#wealth-record').isDisabled(),true);
  assert.equal(await $('#wealth-net').textContent(),'–');
  await $('.wealth-row').first().click();
  assert.equal(await $('#forecast-settings').isVisible(),true);
  db.state.forecast={automatic:false,balanceSource:'manual',manualBalance:{amount:2630.13,date:'2026-11-18'}};
  db.state.wealth={includeAccount:true,positions:[],history:[12450,13200,14800,14000,15200,16000,17430].map((n,i)=>({
    date:'2026-'+String(i+4).padStart(2,'0')+'-18',assetsCents:n*100+800000,debtCents:800000,accountIncluded:true
  }))};
  await request(db);
  await page.reload();
  await $('[data-view=wealth]').click();
  async function add(type,name,value,basis){
    await $('#wealth-add').click();
    await $('#wealth-kind').selectOption(type);
    await $('#wealth-name').fill(name);
    await $('#wealth-value').fill(value);
    if(basis)await $('#wealth-basis').fill(basis);
    await saved(()=>$('#wealth-form [type=submit]').click());
  }
  await add('depot','Consorsbank ETF-Depot','16.900,50','14500');
  await add('cash','Tagesgeld','6000');
  await add('loan','Autokredit','7500','12500');
  assert.match(await $('#wealth-net').innerText(),/18\.030,63/);
  assert.match(await $('#wealth-change').innerText(),/600,63/);
  assert.match(await $('#wealth-list').innerText(),/40 % getilgt/);
  assert.equal(await $('#wealth-list [data-icon=consors]').count(),1);
  assert.equal(await $('#wealth-chart circle').count(),8);
  await page.reload();
  await $('#wealth-open').click();
  assert.match(await $('#wealth-net').innerText(),/18\.030,63/);
  for(const [width,colorScheme] of [[1440,'light'],[390,'dark'],[320,'light'],[768,'dark']]){
    await page.emulateMedia({colorScheme});
    await page.setViewportSize({width,height:950});
    await page.evaluate(()=>window.scrollTo(0,0));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
    if(width===1440||width===390){
      if(width===390)await page.setViewportSize({width,height:1510});
      await page.screenshot({path:'test-results/wealth-'+width+'.png',fullPage:width===1440});
    }
    if(width<740){
      assert.equal(await $('[data-view=wealth]').isVisible(),false);
      await $('#more-open').click();
      await $('[data-destination=wealth]').click();
      await $('#wealth-add').click();
      assert.ok(await $('#wealth-dialog').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
      await $('#wealth-cancel').click();
    }
  }
  await saved(()=>$('#wealth-record').click());
  const before=await request();
  assert.equal(before.state.wealth.history.length,8);
  assert.equal(before.state.wealth.history.at(-1).assetsCents,2553063);
  assert.deepEqual(before.state.bookings,db.state.bookings);
  assert.deepEqual(before.state.forecast,db.state.forecast);
  await $('#more-open').click();
  const download=page.waitForEvent('download');
  await $('#export-json').click();
  const file=await (await download).path();
  const backup=JSON.parse(readFileSync(file,'utf8'));
  assert.deepEqual(backup.wealth,before.state.wealth);
  await saved(()=>$('#wealth-include').uncheck());
  assert.equal(await $('#wealth-chart circle').count(),0);
  assert.match(await $('#wealth-net').innerText(),/15\.400,50/);
  assert.match(await $('#wealth-change').innerText(),/Vergleich entfällt/);
  await $('.wealth-row').filter({hasText:'Tagesgeld'}).click();
  await $('#wealth-value').fill('-1');
  await $('#wealth-form [type=submit]').click();
  assert.match(await $('#wealth-error').innerText(),/positiven/);
  await $('#wealth-value').fill('6200.50');
  await saved(()=>$('#wealth-form [type=submit]').click());
  assert.equal((await request()).state.wealth.history.at(-1).assetsCents,2553063);
  page.on('dialog',d=>d.accept());
  await saved(()=>$('#wealth-record').click());
  assert.equal((await request()).state.wealth.history.length,8);
  await $('#wealth-count').click();
  await saved(()=>$('#wealth-history button').first().click());
  await $('.wealth-row').filter({hasText:'Autokredit'}).click();
  await saved(()=>$('#wealth-remove').click());
  const after=await request();
  assert.equal(after.state.wealth.positions.length,2);
  assert.equal(after.state.wealth.history.length,7);
  assert.match(await $('#wealth-net').innerText(),/23\.101,00/);
  await saved(()=>$('#json-file').setInputFiles({name:'Test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))}));
  assert.deepEqual((await request()).state.wealth,before.state.wealth);
  assert.match(await $('#wealth-net').innerText(),/18\.030,63/);
  assert.deepEqual(errors,[]);
  console.log('Wealth workflows passed.');
}finally{await browser?.close();app.stop();rmSync(dir,{recursive:true,force:true});}

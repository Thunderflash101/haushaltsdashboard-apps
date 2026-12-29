import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'notifications-'));
const sent=[];
let services={};
const app=createApp({dataDir:dir,allowedIngress:['127.0.0.1'],supervisorToken:'mock',fetcher:async(url,options)=>{
  if(options.method==='POST')sent.push({url,body:JSON.parse(options.body)});
  return Response.json([{domain:'notify',services}]);
}});
await new Promise(resolve=>app.ingress.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+app.ingress.address().port;
const headers={'X-Remote-User-Id':'browser-test'};
let browser;
try{
  mkdirSync('test-results',{recursive:true});
  browser=await chromium.launch();
  const page=await browser.newPage({extraHTTPHeaders:headers,locale:'de-DE',timezoneId:'Europe/Berlin',
    viewport:{width:390,height:844},colorScheme:'dark'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7500);
  const $=selector=>page.locator(selector);
  await page.goto(origin+'/dashboard.html');
  await $('#more-open').click();
  await $('#push-link').click();
  await $('#push').waitFor();
  assert.equal(await $('#access-role').innerText(),'Dashboard-Besitzer');
  assert.equal(await $('#access-info').isVisible(),false);
  await $('#access-accounts').click();
  assert.equal(new URL(page.url()).hash,'#additional');
  assert.equal(await $('#additional').isVisible(),true);
  assert.equal(await $('#push-state').textContent(),'Aus');
  await $('#push-load').click();
  await $('#push-feedback').filter({hasText:'Kein Gerät'}).waitFor();
  services={mobile_app_pixel_9:{},mobile_app_tablet:{},notify:{},send_message:{}};
  await $('#push-load').click();
  await $('#push-device').selectOption('mobile_app_pixel_9');
  assert.equal(await $('#push-device option').count(),3);
  await $('#push-time').fill('19:30');
  await $('#push-test').click();
  await $('#push-feedback').filter({hasText:'Test an Home Assistant'}).waitFor();
  assert.equal(sent.length,1);
  assert.match(sent[0].url,/\/notify\/mobile_app_pixel_9$/);
  assert.equal(await $('#push-state').textContent(),'Aus');
  await $('#push-save').click();
  await $('#push-off').waitFor();
  await page.reload();
  await $('#push-off').waitFor();
  assert.equal(await $('#push-time').inputValue(),'19:30');
  assert.equal(await $('#push-device').inputValue(),'mobile_app_pixel_9');
  for(const [width,scheme] of [[390,'dark'],[1200,'light'],[320,'light']]){
    await page.emulateMedia({colorScheme:scheme});
    await page.setViewportSize({width,height:1000});
    assert.ok(await $('#push').evaluate(n=>n.scrollWidth<=n.clientWidth&&n.getBoundingClientRect().right<=innerWidth),'layout '+width);
    await $('#push').screenshot({path:'test-results/push-'+width+'.png'});
  }
  services={};
  await $('#push-off').click();
  await $('#push-off').waitFor({state:'hidden'});
  assert.equal(sent.length,1);
  const member='a'.repeat(32);
  const response=await fetch(origin+'/api/users',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Haushalt-Request':'1'},body:JSON.stringify({ids:[member]})});
  assert.equal(response.status,200);
  await page.setExtraHTTPHeaders({'X-Remote-User-Id':member});
  await page.goto(origin+'/dashboard.html');
  await $('#more-open').click();
  assert.equal(await $('#push-link').isVisible(),false);
  await page.goto(origin+'/#push');
  await page.waitForFunction(()=>document.querySelector('#connection').textContent!=='Wird geladen …');
  assert.equal(await $('#push').isVisible(),false);
  assert.equal(await $('#access-role').innerText(),'Freigegebenes Mitglied');
  assert.equal(await $('#access-info').isVisible(),true);
  assert.equal(await $('#access-accounts').isVisible(),false);
  assert.equal(await $('.owner-only:visible').count(),0);
  await $('#bank-access summary').click();
  assert.equal(await $('#access-code').innerText(),'•••aaaaaa');
  assert.ok(!(await $('#bank-access').innerText()).includes(member));
  await page.goto(origin+'/#additional');
  await $('#bank-access').waitFor();
  assert.equal(await $('#additional').isVisible(),false);
  for(const [width,colorScheme] of [[320,'dark'],[390,'dark'],[1200,'light']]){
    await page.emulateMedia({colorScheme});
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(width===390)await $('#bank-access').screenshot({path:'test-results/member-access.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('Push UI OK');
}finally{await browser?.close();app.stop();rmSync(dir,{recursive:true,force:true});}

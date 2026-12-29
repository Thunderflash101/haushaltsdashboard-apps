import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'logos-'));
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
  original.state.bookings=[
    ['Gemeinde Lotte','Kommunale Abgaben',-56.50],
    ['Consorsbank','ETFs',-100],
    ['DEVK','Versicherungen',-32.59],
    ['ARD ZDF Deutschlandradio','Rundfunkbeitrag',-55.08],
    ['Vattenfall Europe Sales','Wohnen - Strom',-84],
    ['Debeka','Versicherungen',-18.50],
    ['Telefónica Germany','Telefon/Internet',-19.99],
    ['Sparplan','ETFs',-40],
    ['Energieversorger','Wohnen - Strom',-64],
    ['Energieversorger','Wohnen - Gas',-90],
    ['PayPal Europe','Freizeit',-4]
  ].map(([payee,category,amount],i)=>({payee,category,amount,date:String(18-Math.floor(i/3))+
    '.11.2026',purpose:'Testzweck',fixed:'Nein'})).reverse();
  await request(original);
  const external=[];
  page.on('request',req=>{if(!req.url().startsWith(origin+'/')&&!req.url().startsWith('data:'))external.push(req.url());});
  await page.setViewportSize({width:390,height:880});
  await page.emulateMedia({colorScheme:'dark'});
  await page.goto(origin+'/dashboard.html');
  await $('[data-view=bookings]').click();
  await $('#booking-compact').click();
  const icons=()=>$('#booking-rows .booking-icon').evaluateAll(nodes=>nodes.map(img=>img.dataset.icon));
  assert.deepEqual((await icons()).slice(0,7),['lotte','consors','devk','rundfunk','vattenfall','debeka','o2']);
  await $('#logo-open').click();
  assert.equal(await $('#logo-filter').inputValue(),'missing');
  assert.equal(await $('.logo-row').count(),2);
  assert.doesNotMatch(await $('#logo-list').innerText(),/Testzweck|PayPal Europe|€|84,00/);
  const utility=$('.logo-row').filter({hasText:'Energieversorger'});
  await utility.locator('select').click();
  await page.mouse.move(1,1);
  await page.screenshot({path:'test-results/picker-logos.png'});
  await $('#booking-picker input').fill('vatten');
  assert.ok(await $('#booking-picker [data-icon=vattenfall]').isVisible());
  await $('#booking-picker').getByRole('button',{name:'Vattenfall',exact:true}).click();
  assert.equal(await utility.locator('select').inputValue(),'vattenfall');
  await $('#logo-close').click();
  assert.equal((await icons())[8],'high-voltage');
  await $('#logo-open').click();
  await $('#logo-etf').check();
  await utility.locator('select').selectOption('vattenfall');
  await $('#logo-filter').selectOption('all');
  await $('#logo-search').fill('Gemeinde');
  assert.equal(await $('.logo-row').count(),1);
  await $('#logo-search').fill('');
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:890});
    assert.ok(await $('#logo-dialog .modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width);
    assert.ok(await $('#logo-save').isVisible());
  }
  await $('#logo-dialog').screenshot({path:'test-results/logos-pruefen.png'});
  await $('#logo-save').click();
  await page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const stored=(await request()).state;
  assert.equal(stored.logoRules.energieversorger,'vattenfall');
  assert.equal(stored.consorsEtfs,true);
  assert.deepEqual(stored.bookings,original.state.bookings);
  await page.reload();
  await $('[data-view=bookings]').click();
  assert.deepEqual((await icons()).slice(7),['consors','vattenfall','vattenfall','paypal']);
  await page.setViewportSize({width:390,height:820});
  await $('.compact-date').first().evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.mouse.move(0,0);
  await page.screenshot({path:'test-results/logos-neu.png'});
  await $('#logo-open').click();
  await $('#logo-filter').selectOption('custom');
  await utility.locator('select').selectOption('');
  await $('#logo-save').click();
  assert.equal((await icons())[8],'high-voltage');
  await page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const more=await request();
  const names=['WAS','Lidl','EDEKA','IKEA','freenet Mobil','Hornbach','Shell','hagebaumarkt','star Tankstelle','Aral','JET','Esso','Markant','Hoyer','RATIO','Westfalen','Q1','Fip','SCORE','bft','TotalEnergies','AVIA','HEM','OIL!','Freie Tankstelle'];
  more.state.bookings=names.map((payee,i)=>({payee,purpose:'',amount:i===0?1234.56:-10.99-i*1.25,
    date:String(18-Math.floor(i/4))+'.11.2026',fixed:'Nein',
    category:['Gehalt','Lebensmittel','Lebensmittel','Einrichtung','Telefon/Internet','Baumarkt','Tanken','Baumarkt'][i]||'Tanken'})).reverse();
  await request(more);
  await page.reload();
  await $('[data-view=bookings]').click();
  assert.equal(await $('.compact-item').count(),25);
  await page.setViewportSize({width:390,height:785});
  const imageHashes=[];
  for(const scheme of ['light','dark']){
    await page.emulateMedia({colorScheme:scheme});
    await $('.compact-date').first().evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.mouse.move(0,0);
    imageHashes.push(await $('#booking-rows img').evaluateAll(async images=>{
      const result=[];
      for(const img of images){
        await img.decode();
        const canvas=document.createElement('canvas');
        const ctx=canvas.getContext('2d');
        canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
        ctx.drawImage(img,0,0);
        const colors=new Set(),pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        for(let i=0;i<pixels.length;i+=4){
          const [r,g,b,a]=pixels.subarray(i,i+4);
          if(a<100)continue;
          if(r>160&&g<110&&b<105)colors.add('red');
          if(b>100&&b>r*1.5&&b>g*1.2)colors.add('blue');
          if(r>185&&g>145&&b<100)colors.add('yellow');
        }
        const style=getComputedStyle(img);
        result.push([img.dataset.icon,Array.from(colors).sort().join(','),style.filter,style.backgroundColor]);
      }
      return result;
    }));
    await page.screenshot({path:'test-results/marken-'+scheme+'.png'});
  }
  assert.deepEqual(imageHashes[0],imageHashes[1]);
  for(const [key,colors,filter,bg] of imageHashes[0]){
    assert.equal(filter,'none');
    assert.equal(bg,'rgb(255, 255, 255)');
    if(['lidl','edeka','ikea'].includes(key))assert.ok(colors.includes('blue')&&colors.includes('yellow'),key);
    if(['lidl','shell'].includes(key))assert.ok(colors.includes('red')&&colors.includes('yellow'),key);
  }
  assert.deepEqual(imageHashes[0].map(r=>r[0]),['was','lidl','edeka','ikea','freenet','hornbach','shell','hagebau','star','aral','jet','esso','markant','hoyer','ratio','westfalen','q1','fip','score','bft','totalenergies','avia','hem','oil','fuel-pump']);
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('Logo selection, ETF fallback, privacy, reload and mobile passed.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'budget-board-'));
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
  const series=(payee,category,values,fixed='Nein')=>values.map((amount,i)=>({
    date:'08.'+String(12-values.length+i).padStart(2,'0')+'.2026',amount:-amount,category,payee,purpose:'Test',fixed
  }));
  const c={id:'mobile',name:'Handyvertrag',provider:'freenet',matchKeyword:'freenet',category:'Mobilfunk',
    amount:24.99,priceMode:'observed',status:'active',cycleMonths:1,anchorMonth:1,dueDay:5,noticeUnit:'months',renewalMonths:0,deadline:'2027-01-31'};
  Object.assign(db.state,{
    categories:['Eigene Kategorie','Schulgeld'],people:{first:'Alex',second:'Kim'},
    incomes:{'2026-11':{joern:3100,bettina:2000}},contracts:[c],
    reserves:[{name:'Sommerurlaub',target:2400,saved:900,due:'2027-08'}],
    fixed:[{name:'Vattenfall',category:'Strom',monthly:96,dueDay:3,status:'Ja',rhythm:'monatlich',matchKeyword:'Vattenfall'},
      {name:'DEVK',category:'Versicherung',monthly:25,status:'Ja',rhythm:'jährlich',anchorMonth:6,dueDay:5,matchKeyword:'DEVK'}],
    budgets:{Lebensmittel:500,'Mobilität - Tanken':200,'Essen gehen':100,Shopping:150,Drogerie:60},
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1860,date:'2026-11-18'}},
    bookings:[
      ...series('Lidl','Lebensmittel',[368,410,395,428,462,384.50]),
      ...series('Shell','Mobilität - Tanken',[172,148,185,193,142,163.08]),
      ...series('Café','Essen gehen',[46,88,103,67,92,115]),
      ...series('IKEA','Shopping',[125,65,215,146,101,93.72]),
      ...series('dm','Drogerie',[35,58,43,17,50,21.28]),
      ...series('Vattenfall','Strom',[96,96],'Ja'),...series('Miete','Wohnen - Miete',[950,950],'Ja'),
      ...series('freenet','Mobilfunk',[24.99,24.99],'Ja'),
      ...series('Consorsbank','ETFs',[150,150]),...series('Eingang','Gehalt',[-3100]),
      {date:'15.01.2024',amount:-23,category:'Alte Kategorie',payee:'Test',purpose:'Test',fixed:'Ja'}
    ]
  });
  // Food spending can be below the monthly average but ahead of the same-day average.
  db.state.bookings.find(b=>b.category==='Lebensmittel'&&b.date==='08.06.2026').date='15.06.2026';
  await request(db);
  await page.goto(origin+'/dashboard.html');
  await $('[data-view=budgets]').click();
  assert.equal(await $('#bb-month').inputValue(),'2026-11');
  const row=name=>$('.bb-item[data-category="'+name+'"]');
  for(const name of ['Lebensmittel','Mobilität - Tanken','Eigene Kategorie','Alte Kategorie','Versicherung','Mobilfunk','ETFs','Gehalt'])assert.ok(await row(name).count(),name);
  assert.match(await row('Lebensmittel').innerText(),/384,50.*500,00.*115,50/s);
  assert.equal(await $('.bb-item.bb-over').count(),1);
  assert.match(await $('#bb-rest').innerText(),/232,42/);
  assert.match(await $('#bb-covered').innerText(),/777,58/);
  assert.match(await $('#bb-consumption').innerText(),/1\.848,57/);
  const food=row('Lebensmittel');
  assert.equal(await food.locator('.bb-column').count(),6);
  assert.equal(await food.locator('.bb-column.bb-above').count(),2);
  assert.equal(await food.locator('.bb-column.bb-below').count(),4);
  assert.match(await food.locator('.bb-diff').innerText(),/28,10.*unter Ø/);
  assert.match(await row('Essen gehen').locator('.bb-diff').innerText(),/35,80.*über Ø/);
  assert.match(await $('#bb-consumption').innerText(),/803,57.*über Ø.*Bis zum 8\./s);
  const screenshot=async(name)=>page.screenshot({path:'test-results/board-'+name+'.png'});
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+page.viewportSize().width);
  await page.setViewportSize({width:1440,height:1010});
  await screenshot('desktop');
  await $('#bb-history').click();
  await $('#bb-period').selectOption('6');
  await screenshot('history');
  const foodHistory=$('.bb-scroll tbody tr').filter({hasText:'Lebensmittel'}).first();
  assert.equal(await foodHistory.locator('td button').count(),6);
  assert.equal(await foodHistory.locator('.bb-column').count(),6);
  await foodHistory.locator('td button').nth(1).click();
  assert.equal(await $('#bb-detail-month').inputValue(),'2026-10');
  assert.match(await $('#bb-transactions').innerText(),/Lidl.*462,00/s);
  assert.match(await $('#bb-chart .bb-diff').innerText(),/49,40.*über Ø/);
  await $('#bb-chart .bb-column').last().click();
  assert.equal(await $('#bb-detail-month').inputValue(),'2026-11');
  assert.match(await $('#bb-chart').innerText(),/28,10.*unter Ø.*Bis zum 8\..*339,00.*45,50.*mehr/s);
  assert.match(await $('#bb-transactions').innerText(),/384,50/);
  assert.ok(await $('#bb-chart .bb-column').last().evaluate(n=>n===document.activeElement));
  await screenshot('detail-desktop');
  await $('#bb-close').click();
  await $('#bb-period').selectOption('12');
  assert.equal(await foodHistory.locator('td button').count(),12);
  await $('#bb-current').click();
  await $('#bb-month').selectOption('2024-01');
  assert.match(await row('Alte Kategorie').innerText(),/23,00/);
  assert.match(await row('Alte Kategorie').locator('.bb-diff').innerText(),/Kein Vergleich/);
  assert.equal(await row('Alte Kategorie').locator('.bb-missing').count(),11);
  await $('#bb-now').click();
  await $('#bb-filter').selectOption('over');
  assert.equal(await $('.bb-item').count(),1);
  await $('#bb-filter').selectOption('all');
  await $('#bb-search').fill('tanken');
  assert.equal(await $('.bb-item').count(),1);
  await $('#bb-search').fill('');
  await page.setViewportSize({width:320,height:820});
  await food.click();
  assert.equal(await $('#bb-chart .bb-column').count(),12);
  assert.equal(await $('#bb-chart .bb-missing').count(),6);
  assert.ok(await $('.bb-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  assert.ok(await $('#bb-chart .bb-caption').evaluateAll(nodes=>nodes.every((n,i)=>{
    const rect=n.getBoundingClientRect();
    return rect.height-parseFloat(getComputedStyle(n).borderBottomWidth)<=16&&(!i||nodes[i-1].getBoundingClientRect().right<=rect.left);
  })));
  await screenshot('detail-12');
  await $('#bb-close').click();
  await $('#bb-period').selectOption('6');
  await page.setViewportSize({width:390,height:900});
  await screenshot('mobile-six');
  await food.click();
  assert.match(await $('#bb-chart .bb-amount').last().innerText(),/384,50/);
  await screenshot('detail-six');
  await $('#bb-close').click();
  await $('#bb-period').selectOption('3');
  await page.emulateMedia({colorScheme:'dark'});
  for(const width of [768,390,360,320]){
    await page.setViewportSize({width,height:900});
    await fits();
    if(width===390)await screenshot('mobile');
    await $('#bb-history').click();
    await fits();
    if(width===390)await screenshot('history-mobile');
    await $('#bb-current').click();
  }
  await page.setViewportSize({width:390,height:900});
  await row('Lebensmittel').click();
  await screenshot('detail');
  assert.equal(await $('#bb-chart .bb-column').count(),3);
  assert.match(await $('#bb-chart').innerText(),/60,50.*unter Ø/);
  await $('#bb-detail-month').selectOption('2024-01');
  assert.match(await $('#bb-transactions').innerText(),/Keine Buchungen/);
  await $('#bb-detail-month').selectOption('2026-11');
  assert.match(await $('#bb-transactions').innerText(),/Lidl/);
  await $('#bb-edit').click();
  await $('#flex-edit-amount').fill('550');
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/dashboard')&&r.request().method()==='POST');
  await $('#flex-budget-form').getByRole('button',{name:'Budget speichern',exact:true}).click();
  assert.equal((await saved).status(),200);
  assert.match(await row('Lebensmittel').innerText(),/550,00/);
  await $('[data-view=forecast]').click();
  await $('.flex-card[data-category="Lebensmittel"]').click();
  await $('#flex-detail-month').selectOption('2024-01');
  assert.equal(await $('#bb-detail-month').inputValue(),'2024-01');
  await $('#bb-close').click();
  await $('[data-view=forecast]').click();
  await $('#flex-month').selectOption('2024-01');
  assert.equal(await $('#budgets').isVisible(),true);
  assert.equal(await $('#bb-month').inputValue(),'2024-01');
  await $('#bb-now').click();
  await $('[data-view=overview]').click();
  await $('#today-budgets').getByText('Alle Kategorien',{exact:true}).click();
  assert.ok(await $('#budgets').isVisible());
  await $('#more-open').click();
  await $('[data-destination=fixed]').click();
  await fits();
  assert.ok(await $('#fixed-rows [data-icon=vattenfall]').count());
  assert.ok(await $('#fixed-reconcile [data-icon=devk]').count());
  assert.ok(await $('#fixed-rows [data-icon=freenet]').count());
  assert.ok(await $('#reserve-list [data-icon=airplane]').count());
  assert.ok(await $('#annual-list [data-icon=devk]').count());
  await screenshot('fixed-mobile');
  await $('#more-open').click();
  await $('[data-destination=contracts]').click();
  await fits();
  assert.ok(await $('#contract-list [data-icon=freenet]').count());
  assert.ok(await $('#contract-suggestions [data-icon=devk]').count());
  await screenshot('contracts-mobile');
  await page.emulateMedia({colorScheme:'light'});
  await page.setViewportSize({width:1400,height:1080});
  await screenshot('contracts');
  await $('[data-view=fixed]').click();
  await screenshot('fixed');
  const after=await request();
  assert.equal(after.state.budgets.Lebensmittel,550);
  assert.deepEqual(after.state.bookings,db.state.bookings);
  assert.deepEqual(errors,[]);
  console.log('Budget board, detail, history, budget editing, layout and icons OK');
}finally{await browser?.close();app.stop();rmSync(dir,{recursive:true,force:true});}

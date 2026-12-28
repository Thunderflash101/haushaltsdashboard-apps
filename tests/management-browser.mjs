import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';

const dir=mkdtempSync(path.join(tmpdir(),'management-'));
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
  const saved=()=>page.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const db=await request();
  Object.assign(db.state,{
    people:{first:'Alex',second:'Kim'},incomes:{'2026-11':{joern:3100,bettina:2000}},
    budgets:{Shopping:200,Lebensmittel:450,Freizeit:100},
    forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:1850,date:'2026-11-18'}},
    contracts:[{id:'one',provider:'Testfirma',category:'Abos',name:'Internet',matchMode:'manual',
      cycleMonths:1,anchorMonth:1,dueDay:5,status:'active',noticeUnit:'months',renewalMonths:0,priceMode:'manual',
      amount:50,deadline:'2026-11-21'}],
    bookings:[
      {date:'01.11.2026',amount:-260,payee:'Kleidung',category:'Shopping'},
      {date:'02.11.2026',amount:-380,payee:'Wochenmarkt',category:'Lebensmittel'},
      {date:'03.11.2026',amount:-150,payee:'Sport',category:'Freizeit'},
      {date:'04.11.2026',amount:-50,payee:'Testfirma',category:'Abos',contractId:'one'},
      {date:'05.11.2026',amount:-30,payee:'Markt',category:'Einkauf',splits:[
        {amount:20,category:'Drogerie',kind:'expense',fixed:'Nein'},{amount:10,category:'Shopping',kind:'expense',fixed:'Nein'}]},
      {date:'10.11.2026',amount:-24,payee:'Nordmarkt',category:'Lebensmittel'},
      {date:'11.11.2026',amount:-15,payee:'Nordmarkt',category:'Lebensmittel'},
      {date:'15.11.2026',amount:-17.35,payee:'Nordmarkt',purpose:'Einkauf',category:'Sonstiges'},
      {date:'16.11.2026',amount:-9,payee:'Kiosk',purpose:'Kartenzahlung',category:'Sonstiges'},
      {date:'17.11.2026',amount:-42,payee:'Buchladen',purpose:'Kartenzahlung',category:'Shopping',reviewReason:'Kategorie prüfen'}
    ].map(b=>({fixed:'Nein',purpose:b.category,...b}))
  });
  await request(db);
  await page.goto(origin+'/dashboard.html');
  await $('#notice-all').filter({hasText:'Alle Hinweise'}).waitFor();
  const open=()=>$('#notice-open').click();
  const rows=$('#booking-rows tr');
  for(const width of [1440,1024,390,320]){
    await page.setViewportSize({width,height:width>1000?960:844});
    await open();
    const list=await $('#notice-list').innerText();
    assert.match(list,/Internet.*Shopping.*Freizeit.*Buchungen prüfen.*Sonstiges.*Lebensmittel/s);
    assert.ok(await $('#notice-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:'test-results/hinweise-'+width+'.png'});
    await $('#notice-close').click();
  }
  await open();
  await $('#notice-filter').selectOption('contract');
  await $('#notice-list button').click();
  assert.equal(await $('#contract-filter').inputValue(),'attention');
  assert.match(await $('#contract-list').innerText(),/Internet/);
  await open();
  await $('#notice-filter').selectOption('booking');
  await $('#notice-list').getByText('Buchungen prüfen').click();
  assert.equal(await rows.count(),1);
  await rows.getByRole('button',{name:/als geprüft/}).click();
  await saved();
  assert.equal((await request()).state.bookings.at(-1).reviewed,true);
  await open();
  assert.doesNotMatch(await $('#notice-list').innerText(),/Buchungen prüfen/);
  await $('#notice-close').click();
  await $('#undo-action').click();
  await saved();
  assert.equal((await request()).state.bookings.at(-1).reviewed,undefined);
  await open();
  await $('#notice-list').getByText('Sonstiges zuordnen').click();
  assert.equal(await rows.count(),2);
  await rows.locator('.accept-category').click();
  await saved();
  assert.equal((await request()).state.bookings[7].category,'Lebensmittel');
  assert.equal(await rows.count(),1);
  await $('#undo-action').click();
  await saved();
  assert.equal(await rows.count(),2);
  await $('#bulk-mode').click();
  await $('#bulk-page').check();
  await $('#bulk-category').selectOption('Freizeit');
  await $('#bulk-apply').click();
  await saved();
  assert.deepEqual((await request()).state.bookings.slice(7,9).map(b=>b.category),['Freizeit','Freizeit']);
  await $('#undo-action').click();
  await saved();
  assert.deepEqual((await request()).state.bookings.slice(7,9),db.state.bookings.slice(7,9));
  await $('#booking-reset').click();
  await $('#bulk-mode').click();
  assert.equal(await rows.locator('.booking-select').count(),8);
  await $('#bulk-mode').click();
  await $('#booking-search').fill('17,35 €');
  assert.equal(await rows.count(),1);
  await $('#booking-reset').click();
  await $('#booking-filter-toggle').click();
  await $('#booking-order').selectOption('largest');
  assert.match(await rows.first().innerText(),/Wochenmarkt/);
  await $('#booking-filter-toggle').click();
  await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('show'));
  await $('#booking-reset').click();
  await $('#toast').evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
  for(const width of [1440,1181,1024,740,390,320]){
    await page.setViewportSize({width,height:width>1000?960:844});
    await page.evaluate(()=>window.scrollTo(0,0));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
    assert.ok(await $('#bookings .table-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'table '+width);
    assert.ok(await $('#booking-rows').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'rows '+width);
    await page.screenshot({path:'test-results/buchungen-'+width+'.png'});
  }
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:390,height:844});
  await open();
  await page.screenshot({path:'test-results/hinweise-dunkel.png'});
  await $('#notice-close').click();
  await $('#bulk-mode').click();
  await rows.first().locator('.booking-select').check();
  await $('#bulk-category').selectOption('Shopping');
  await page.screenshot({path:'test-results/auswahl-dunkel.png'});
  await $('#bulk-mode').click();
  await rows.first().locator('.booking-expand').click();
  await rows.first().locator('.flow-select').click();
  await $('#booking-picker').getByRole('button',{name:'Anlage',exact:true}).click();
  assert.equal(await rows.first().locator('.booking-expand').getAttribute('aria-expanded'),'true');
  await saved();
  await page.reload();
  await $('[data-view="bookings"]').click();
  assert.equal(await rows.first().locator('.flow-select').textContent(),'Anlage');
  assert.equal(await $('#booking-undo').isVisible(),false);
  // A category change in the compact list must leave the exact same
  // booking open, including when a filter no longer matches it.
  await $('#booking-compact').click();
  await $('#booking-filter-toggle').click();
  await $('#booking-category').selectOption('Shopping');
  await $('#review-only').check();
  const review=rows.filter({hasText:'Buchladen'});
  const picker=$('#booking-picker'),search=picker.locator('input');
  const choose=name=>picker.getByRole('button',{name,exact:true}).click();
  await review.locator('.compact-item').click();
  const category=review.locator('.category-select');
  await category.click();
  assert.equal(await picker.locator('[aria-pressed=true]').textContent(),'Shopping✓');
  await page.mouse.move(1,1);
  await page.screenshot({path:'test-results/buchung-auswahl.png'});
  await search.fill('nicht vorhanden');
  assert.ok(await picker.locator('.picker-empty').isVisible());
  await choose('Schließen');
  assert.ok(await category.evaluate(n=>document.activeElement===n));
  assert.equal(await category.innerText(),'Shopping');
  await category.click();
  await search.fill('droG');
  assert.equal(await picker.locator('.picker-choices button').count(),1);
  await search.press('Enter');
  await saved();
  assert.equal(await review.locator('.compact-item').getAttribute('aria-expanded'),'true');
  assert.equal(await category.innerText(),'Drogerie');
  assert.ok(await category.evaluate(n=>document.activeElement===n));
  assert.match(await $('#booking-sum').innerText(),/0,00/);
  assert.match(await $('#booking-count').innerText(),/^0 von/);
  assert.ok(await review.locator('.booking-outside').isVisible());
  assert.equal((await request()).state.bookings.at(-1).reviewed,undefined);
  await $('#undo-action').click();
  await saved();
  assert.equal(await category.innerText(),'Shopping');
  assert.equal(await review.locator('.compact-item').getAttribute('aria-expanded'),'true');
  await category.click();
  await choose('Drogerie');
  await review.locator('.fixed-select').click();
  await choose('Sicher');
  await saved();
  assert.equal(await review.locator('.fixed-select').innerText(),'Sicher');
  const confirm=review.getByRole('button',{name:/als geprüft/});
  assert.ok(await confirm.isVisible());
  await confirm.click();
  await saved();
  assert.equal(await review.count(),0);
  const updated=(await request()).state.bookings.at(-1);
  assert.equal(updated.reviewed,true);
  assert.equal(updated.category,'Drogerie');
  assert.equal(updated.fixed,'Ja');
  await $('#booking-reset').click();
  await $('#undo-action').click();
  await saved();
  await review.locator('.compact-item').click();
  await category.click();
  await choose('Freizeit');
  await saved();
  assert.ok(await confirm.evaluate(n=>n.getBoundingClientRect().bottom<document.querySelector('.nav').getBoundingClientRect().top));
  assert.ok(await confirm.isVisible());
  await page.emulateMedia({colorScheme:'light'});
  await page.setViewportSize({width:320,height:680});
  await category.click();
  assert.ok(await picker.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.screenshot({path:'test-results/buchung-auswahl-hell.png'});
  await page.keyboard.press('Escape');
  assert.equal(await category.innerText(),'Freizeit');
  const phone=await browser.newPage({extraHTTPHeaders:headers,viewport:{width:390,height:844},
    isMobile:true,hasTouch:true,colorScheme:'dark',timezoneId:'Europe/Berlin'});
  phone.on('pageerror',e=>errors.push(e.message));
  phone.setDefaultTimeout(10000);
  await phone.clock.setFixedTime(new Date('2026-11-18T12:00:00Z'));
  await phone.goto(origin+'/dashboard.html');
  await phone.locator('[data-view=bookings]').tap();
  await phone.locator('#booking-compact').tap();
  const card=phone.locator('#booking-rows tr').filter({hasText:'Buchladen'});
  await card.locator('.compact-item').tap();
  await card.locator('.flow-select').tap();
  await phone.getByRole('button',{name:'Konsum',exact:true}).tap();
  await card.locator('.fixed-select').tap();
  await phone.getByRole('button',{name:'Nein',exact:true}).tap();
  await card.locator('.compact-item').evaluate(n=>window.scrollBy(0,n.getBoundingClientRect().top-135));
  await card.locator('.category-select').tap();
  const sheet=phone.locator('#booking-picker');
  assert.ok(await sheet.locator('input').evaluate(n=>n!==document.activeElement));
  await phone.screenshot({path:'test-results/buchung-touch.png'});
  await sheet.getByRole('button',{name:'Shopping',exact:true}).tap();
  await phone.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  await phone.screenshot({path:'test-results/buchung-offen.png'});
  assert.equal(await card.locator('.compact-item').getAttribute('aria-expanded'),'true');
  await card.locator('.booking-reviewed').tap();
  await phone.waitForFunction(()=>document.querySelector('#server-state').textContent==='Auf dem NUC gespeichert');
  const checked=(await request()).state.bookings.at(-1);
  assert.equal(checked.reviewed,true);
  assert.equal(checked.category,'Shopping');
  assert.equal(checked.flowType,'expense');
  assert.equal(checked.fixed,'Nein');
  assert.deepEqual(errors,[]);
  console.log('Management: notices, shortcuts, editing, batch protection, undo, search, mobile cards and persistence passed.');
}finally{
  await browser?.close();
  app.stop();
  rmSync(dir,{recursive:true,force:true});
}

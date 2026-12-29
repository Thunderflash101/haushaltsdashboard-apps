import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {example,tr,cb} from './portfolio-fixture.mjs';

const f=await example(),browser=await chromium.launch();
try{
  mkdirSync('test-results',{recursive:true});
  const page=await browser.newPage({extraHTTPHeaders:{'X-Remote-User-Id':'owner'},locale:'de-DE',timezoneId:'Europe/Berlin',
    viewport:{width:390,height:900},colorScheme:'dark'});
  page.setDefaultTimeout(7500);
  await page.clock.setFixedTime(new Date(f.mock.clock));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const $=s=>page.locator(s);
  await page.goto(f.origin+'/#additional');
  await $('#extra-load').click();
  await $('#extra-bank').selectOption(tr);
  await $('#extra-start').click();
  await $('#extra-link').waitFor();
  await f.callback();
  await $('#extra-check').click();
  await $('#extra-share').check();
  await $('#extra-save').click();
  await $('#linked-list article').waitFor();
  await f.link(cb);
  await f.app.tick();
  await $('#quote-symbol').fill('eunl.de');
  await $('#quote-add').click();
  await $('#quote-list article').waitFor();
  assert.equal(await $('#linked-list article').count(),2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto(f.origin+'/dashboard.html');
  await $('#wealth-open').click();
  assert.match(await $('#wealth-net').innerText(),/2\.470,25/);
  await $('#wealth-add').click();
  await $('#wealth-name').fill('MSCI World ETF');
  await $('#wealth-broker').selectOption(cb);
  await $('#wealth-symbol').selectOption('EUNL.DE');
  await $('#wealth-units').fill('12,5');
  await $('#wealth-basis').fill('1200');
  assert.match(await $('#wealth-price').innerText(),/1\.500,00/);
  const saving=page.waitForResponse(r=>r.url().endsWith('/api/dashboard')&&r.request().method()==='POST');
  await $('#wealth-form [type=submit]').click();
  assert.equal((await saving).status(),200);
  await page.reload();await $('#wealth-open').click();
  assert.match(await $('#wealth-net').innerText(),/3\.970,25/);
  assert.match(await $('#wealth-list').innerText(),/Kurs im Monat \+20/);
  await page.evaluate(()=>scrollTo(0,0));
  await page.setViewportSize({width:390,height:1180});
  await page.screenshot({path:'test-results/portfolio.png'});
  await page.setViewportSize({width:390,height:900});
  await $('.wealth-row').filter({hasText:tr}).click();
  await $('#ledger-rows .wealth-entry').first().waitFor();
  assert.equal(await $('#ledger-rows .wealth-entry').count(),4);
  assert.match(await $('#ledger-summary').innerText(),/7,23/);
  await $('#ledger-month').selectOption('2026-11');
  await page.screenshot({path:'test-results/portfolio-ledger.png'});
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:800});
    assert.ok(await $('#ledger').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await $('#ledger-close').click();
  assert.deepEqual(errors,[]);
  console.log('Additional accounts, mobile ledger and ETF quotes passed.');
}finally{await browser.close();f.close();}

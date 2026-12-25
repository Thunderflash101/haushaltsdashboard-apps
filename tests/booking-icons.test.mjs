import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingIconKey,brandNames,merchantKey,validateLogoSettings} from '../haushaltsdashboard/app/public/booking-icons.mjs';
import {art} from '../haushaltsdashboard/app/public/booking-art.mjs';

test('bank aliases and accented names resolve to local artwork',()=>{
  for(const [payee,key] of [
    ['ALDI NORD Filiale 42','aldi'],['ALDI SÜD','aldisud'],['ALDI-SUED','aldisud'],
    ['AMZN Mktp DE*123','amazon'],['Amazon Payments Europe','amazon'],
    ['OPENAI *CHATGPT SUBSCR','openai'],['SWTE Netz GmbH','swte'],['DM-Drogerie Markt','dm'],
    ['Deutsche Telekom AG','deutschetelekom'],['Apple.com/Bill','apple']
  ]){
    assert.equal(bookingIconKey({payee}),key);
    assert.ok(art[key]);
  }
});
test('PayPal uses known merchants and keeps the original transaction intact',()=>{
  const b=Object.freeze({payee:'PayPal Europe',purpose:'1234567890123/PP.8027.PP/. Spotify AB'});
  assert.equal(bookingIconKey(b),'spotify');
  assert.equal(bookingIconKey({...b,purpose:'Anderer Einkauf'}),'paypal');
  assert.equal(bookingIconKey({payee:'PAYPAL *NETFLIX'}),'netflix');
  assert.equal(bookingIconKey({...b,payee:'Privat',category:'Kapitalanlage'}),'potted-plant');
});
test('categories, split, refund and unknown fallback stay independent of user-supplied markup',()=>{
  assert.equal(bookingIconKey({payee:'Balding',category:'Lebensmittel'}),'shopping-cart');
  assert.equal(bookingIconKey({category:'Veranstaltungen'}),'admission-tickets');
  assert.equal(bookingIconKey({category:'Serien & Filme'}),'clapper-board');
  assert.equal(bookingIconKey({category:'Wohnen - Strom'}),'high-voltage');
  assert.equal(bookingIconKey({splits:[{},{}]}),'bar-chart');
  assert.equal(bookingIconKey({refund:{}}),'counterclockwise-arrows-button');
  assert.equal(bookingIconKey({payee:'<img src="https://example.org">',category:'__proto__',amount:-15}),'receipt');
});
test('bundled images contain only local image data',()=>{
  for(const [key,data] of Object.entries(art)){
    assert.match(data,/^(?:data:image\/png;base64,iVBOR|<svg )/,key);
    assert.doesNotMatch(data,/<script|<foreignObject|on\w+=|href="(?!#)|url\((?!#)/i,key);
  }
});

test('all named providers resolve to a distinct local icon',()=>{
  assert.equal(Object.keys(brandNames).length,74);
  for(const [key,payee] of Object.entries(brandNames)){
    assert.equal(merchantKey({payee}),key,payee);
    assert.ok(art[key]);
  }
});
test('local payees, processors and common spelling variants',()=>{
  for(const [payee,key] of [
    ['Gemeindekasse Lotte','lotte'],['Gemeinde Lotte','lotte'],['Stadtkasse Lotte','lotte'],
    ['DEVK Allgemeine Versicherungs-AG','devk'],['D.E.V.K.','devk'],['Vattenfall Europe Sales GmbH','vattenfall'],
    ['Rundfunk ARD, ZDF, DRadio','rundfunk'],['ARD ZDF Deutschlandradio Beitragsservice','rundfunk'],
    ['Wietmarscher Ambulanz- und Sonderfahrzeug GmbH','was'],['WAS Ambulanz und Sonderfahrzeugbau','was'],
    ['mobilcom-debitel','freenet'],['freenet Mobilfunk GmbH','freenet'],['freenetMobil','freenet'],
    ['hagebaumarkt','hagebau'],['Hornbach Baumarkt AG','hornbach'],['Cortal Consors','consors'],
    ['star Tankstelle Lotte','star'],['JET 4056','jet'],['Westfalen AG','westfalen'],
    ['RATIO Tankstelle','ratio'],['Q1 Energie AG','q1'],['Markant Tankstelle','markant'],
    ['Heinrich Fip GmbH','fip'],['Shell Deutschland','shell'],['TotalEnergies Truckstop','totalenergies'],
    ['ESSO Deutschland','esso'],['SCORE Station','score'],['bft Tankstelle','bft'],['ARAL 123','aral']
  ])assert.equal(merchantKey({payee}),key,payee);
  assert.equal(merchantKey({payee:'Lastschrift aus Kartenzahlung',purpose:'SHELL STATION'}),'shell');
  assert.equal(merchantKey({payee:'PayPal Europe',purpose:'freenet Mobilfunk GmbH'}),'freenet');
  assert.equal(bookingIconKey({payee:'Freie Tankstelle'}),'fuel-pump');
  for(const payee of ['Nordrhein-Westfalen','Star Wars','Lotte Müller','Was sonst','JET Reisen','Ölhandel','Consors Finanz'])
    assert.equal(merchantKey({payee}),null,payee);
});
test('ETF defaults require opt-in and never supersede a known bank',()=>{
  const transfer={payee:'Depot',category:'ETFs',flowType:'investment'};
  assert.equal(merchantKey(transfer),null);
  assert.equal(merchantKey({...transfer,payee:'BNP Paribas S.A.'}),'consors');
  assert.equal(merchantKey({...transfer,purpose:'Consorsbank Sparplan'}),'consors');
  assert.equal(merchantKey(transfer,{consorsEtfs:true}),'consors');
  assert.equal(merchantKey({...transfer,payee:'Deutsche Bank'},{consorsEtfs:true}),'deutschebank');
  assert.equal(merchantKey({payee:'BNP Paribas S.A.',category:'Kredit'}),null);
});
test('a logo can be overridden and restored by exact name without changing the booking',()=>{
  const b=Object.freeze({payee:'  Filiale 1 ',category:'Shopping'});
  const prefs={logoRules:{'filiale 1':'ikea'}};
  assert.equal(bookingIconKey(b,prefs),'ikea');
  assert.equal(merchantKey({payee:'Filiale 10'},prefs),null);
  assert.equal(merchantKey({payee:'ALDI'},{logoRules:{aldi:'category'}}),null);
  assert.equal(validateLogoSettings(prefs),null);
  assert.equal(validateLogoSettings({}),null);
  for(const bad of [{logoRules:[]},{logoRules:{x:'__proto__'}},{consorsEtfs:'false'},{logoRules:{x:'https://example.org'}}])
    assert.ok(validateLogoSettings(bad));
});

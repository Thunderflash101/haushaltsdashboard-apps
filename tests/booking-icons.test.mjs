import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingIconKey} from '../haushaltsdashboard/app/public/booking-icons.mjs';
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

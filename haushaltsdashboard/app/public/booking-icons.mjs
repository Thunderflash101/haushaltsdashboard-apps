import {purposePreview} from './booking-text.mjs';
import {art} from './booking-art.mjs';

// Match whole words in known merchant names. Free-text notes from private
// transfers should never override the payee with an unrelated brand.
// Common words like "star" and "Westfalen" are only fuel brands on
// their own, in a station name, or in a transaction categorised as fuel.
const stationNames=/\b(star|jet|markant|westfalen|score|ratio|fip|oil|hem|hoyer)\b/;
const fuelCategory=/\b(tanken|tankstelle|kraftstoff|benzin|diesel|sprit)\b/;
const stationContext=/\b(?:tank\w*|station|ts|bat|mineralol\w*|kraftstoff\w*|truckstop)\b/;
function stationKey(text,fuel=false){
  const found=stationNames.exec(text);
  if(!found)return null;
  const brand=found[1];
  if(brand==='westfalen'&&/\b(nordrhein|westfalen lippe|westfalen weser|westfalen bahn)\b/.test(text))return null;
  if(text===brand||stationContext.test(text)||fuel||
    /^(?:westfalen ag|heinrich fip|westfalen kraftstoffe|score emden|star lotte|jet deutschland|jet energy)\b/.test(text)||
    /^(?:jet|star|score|ratio) \d+\b/.test(text))return brand;
  return null;
}
const fuels=[
  [/\baral\b/,'aral'],[/\bshell\b/,'shell'],[/\besso\b/,'esso'],[/\bbft\b/,'bft'],
  [/\btotal\s?energies\b|\btotal tankstelle\b/,'totalenergies'],
  [/\bavia\b/,'avia'],[/\bq1\b/,'q1']
];
const brands=[
  [/\btrade\s?republi[ck]\b/,'traderepublic'],
  [/^was$|^w a s$|\b(?:was|wietmarscher) (?:gmbh|ambulanz\w*|sonderfahrzeug\w*|wietmarscher|vehicles)\b/,'was'],
  [/\bhagebau(?:markt|zentrum|handel)?\b/,'hagebau'],
  [/\b(?:gemeinde(?:kasse|verwaltung)?|gem|stadtkasse|rathaus|kommunalkasse|kasse)\s*lotte\b|\blotte gemeinde\b/,'lotte'],
  [/\bconsors(?:\s?bank)?\b(?! finanz)|\bcortal consors\b/,'consors'],
  [/\b(?:devk|d e v k)\b|\bdevk(?:allgemeine|versicherungen|versicherung|leben|rechtsschutz)\b/,'devk'],
  [/\b(?:rundfunk\s?beitrag(?:e|sservice)?|beitragsservice|ard\s?zdf|gez)\b/,'rundfunk'],
  [/\bvattenfall(?:europe)?\b/,'vattenfall'],
  [/\bdebeka\b/,'debeka'],
  [/\bvhv\b/,'vhv'],
  [/\bammerl(?:a|ae)nder(?: versicherung)?\b/,'ammerlaender'],
  [/\b(?:freenet(?:mobil(?:funk)?)?|mobilcom\s?debitel)\b/,'freenet'],
  [/\b(?:o2|o 2|telefonica)\b/,'o2'],
  [/\botto (?:payments|gmbh|versand|de|market|einzelgesellschaft)\b|^otto$/,'otto'],
  [/\bhornbach\b/,'hornbach'],
  [/\bbauhaus\b/,'bauhaus'],
  [/\bobi\b/,'obi'],
  [/\bcombi\b/,'combi'],
  [/\bfamila\b/,'famila'],
  [/\bmarktkauf\b/,'marktkauf'],
  [/\bnetto (?:marken|filiale|markt)|^netto$/,'netto'],
  ...fuels,
  [/\bnabu\s?casa\b/,'nabucasa'],
  [/\bcrunchyroll\b/,'crunchyroll'],
  [/\bswte(?:netz)?\b|\bstadtwerke tecklenburger land\b/,'swte'],
  [/\baldi\s*(?:sud|sued)\b/,'aldisud'],
  [/\baldi(?:nord)?\b/,'aldi'],
  [/\b(?:amazon(?:pay|payments|eu)?|amzn(?:mktp|prime)?|amzndigital)\b/,'amazon'],
  [/\b(?:open\s?ai|chat\s?gpt)\b/,'openai'],
  [/\bspotify\b/,'spotify'],
  [/\bnetflix\b/,'netflix'],
  [/\byoutube\b/,'youtube'],
  [/\b(?:apple|itunes)\b/,'apple'],
  [/\b(?:microsoft|msft)\b/,'microsoft'],
  [/\bgoogle\b/,'google'],
  [/\b(?:steamgames|steampowered|steam|valve corporation)\b/,'steam'],
  [/\btwitch\b/,'twitch'],
  [/\blidl\b/,'lidl'],
  [/\brewe\b/,'rewe'],
  [/\bedeka\b/,'edeka'],
  [/\bdm(?:drogerie)?\b/,'dm'],
  [/\brossmann\b/,'rossmann'],
  [/\bpenny(?:markt)?\b/,'penny'],
  [/\bkaufland\b/,'kaufland'],
  [/\bikea\b/,'ikea'],
  [/\bebay\b/,'ebay'],
  [/\bvodafone\b/,'vodafone'],
  [/\b(?:telekom|t mobile)\b/,'deutschetelekom'],
  [/\b(?:deutsche bahn|db vertrieb|db fernverkehr|db regio)\b/,'deutschebahn'],
  [/\bmc\s?donald(?:s| s)?\b/,'mcdonalds'],
  [/\bburger\s?king\b/,'burgerking'],
  [/\b(?:sparkasse|stadtsparkasse|kreissparkasse)\b/,'sparkasse'],
  [/\bcommerzbank\b/,'commerzbank'],
  [/\bdeutsche bank\b/,'deutschebank'],
  [/\bdhl\b/,'dhl'],
  [/\bbooking com\b/,'bookingdotcom'],
  [/\bairbnb\b/,'airbnb'],
  [/\bklarna\b/,'klarna']
];
const categories=[
  [/erstattung|gutschrift|ruckzahlung/,'counterclockwise-arrows-button'],
  [/umbuchung|haushaltsgeld|ubertrag/,'clockwise-vertical-arrows'],
  [/kapitalanlage|sparplan|sparziel|etfs?|wertpapier|depot|investment/,'potted-plant'],
  [/einnahmen|gehalt|lohn|rente/,'euro-banknote'],
  [/lebensmittel|supermarkt|wocheneinkauf/,'shopping-cart'],
  [/drogerie|kosmetik|korperpflege/,'lotion-bottle'],
  [/essen|restaurant|gastronomie|lieferdienst/,'fork-and-knife-with-plate'],
  [/kleidung|bekleidung|mode/,'t-shirt'],
  [/shopping|einkaufe|einkauf|onlineshop/,'shopping-bags'],
  [/veranstaltung|konzert|freizeit|ticket/,'admission-tickets'],
  [/spiel|gaming/,'video-game'],
  [/musik|audio/,'musical-notes'],
  [/film|serien|streaming|kino|abos/,'clapper-board'],
  [/bildung|schule|studium|bucher/,'graduation-cap'],
  [/sport|fitness/,'flexed-biceps'],
  [/tanken|benzin|kraftstoff/,'fuel-pump'],
  [/werkstatt|reparatur|handwerk/,'hammer-and-wrench'],
  [/versicherung/,'shield'],
  [/auto|mobilitat|verkehr|parken|fahrzeug|kfz/,'automobile'],
  [/strom|energie|heizung|\bgas\b/,'high-voltage'],
  [/wasser/,'droplet'],
  [/wohnen|miete|immobilie|haushalt/,'house'],
  [/reise|urlaub|flug/,'airplane'],
  [/telefon|internet|mobilfunk/,'mobile-phone'],
  [/gesundheit|apotheke|arzt/,'pill'],
  [/haustier|tierbedarf/,'paw-prints'],
  [/kind|familie/,'children-crossing'],
  [/geschenk|spende/,'wrapped-gift'],
  [/barabhebung|bargeld/,'money-with-wings'],
  [/bank|finanzen|gebuhren|steuern|kredit/,'bank']
];
const normalize=value=>String(value??'').toLowerCase().normalize('NFKD')
  .replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const match=(rules,text)=>rules.find(([pattern])=>pattern.test(text))?.[1];

const paypal=/\bpay\s?pal\b/;
const etf=/\betfs?\b/;
const consors=/\bconsors(?:\s?bank)?\b(?! finanz)/;
const bnp=/\bbnp\s?paribas\b/;
const publicFee=/\b(?:rundfunk\s?beitrag(?:e|sservice)?|ard\s?zdf|gez)\b/;
export const payeeKey=b=>String(b.payee||'').trim().normalize('NFC').toLowerCase();
export const isProcessor=b=>paypal.test(normalize(b.payee))||/^(sumup|adyen|nexi|dz bank|lastschrift aus kartenzahlung|tankstelle)$/.test(normalize(b.payee));

export function merchantKey(b,settings={}){
  const payee=normalize(b.payee),key=payeeKey(b);
  if(paypal.test(payee)){
    const purpose=normalize(purposePreview(b));
    return match(brands,payee)||match(brands,purpose)||stationKey(purpose)||'paypal';
  }
  const manual=Object.hasOwn(settings.logoRules||{},key)&&settings.logoRules[key];
  if(manual==='category')return null;
  if(manual&&Object.hasOwn(brandNames,manual))return manual;
  const category=normalize(b.category),fuel=fuelCategory.test(category);
  const brand=match(brands,payee)||stationKey(payee,fuel);
  if(brand)return brand;
  if(fuel||/^(?:lastschrift aus kartenzahlung|kartenzahlung|tankstelle|girocard|visa|mastercard)$/.test(payee)){
    const purpose=normalize(b.purpose);
    const station=match(fuels,purpose)||stationKey(purpose,fuel);
    if(station)return station;
  }
  // Only inspect purpose text for specific investment or public-fee clues.
  if(b.flowType==='investment'||etf.test(category)||bnp.test(payee)){
    const purpose=normalize(b.purpose);
    const fund=etf.test(category)||etf.test(purpose);
    if(consors.test(purpose)||bnp.test(payee)&&(fund||/\bsparplan\b/.test(purpose)))return 'consors';
    if(settings.consorsEtfs===true&&fund)return 'consors';
  }
  if(publicFee.test(category)||/\b(?:rundfunk\s?beitrag|ard\s?zdf)\b/.test(normalize(b.purpose)))return 'rundfunk';
  if(payee==='lotte'&&/kommunal|gemeinde/.test(category))return 'lotte';
  return null;
}
export function bookingIconKey(b,settings){
  const brand=merchantKey(b,settings);
  if(brand)return brand;
  if(b.refund||b.flowType==='refund')return 'counterclockwise-arrows-button';
  if(b.transferPeerId||b.flowType==='transfer')return 'clockwise-vertical-arrows';
  if(b.flowType==='investment')return 'potted-plant';
  if(b.splits?.length>1)return 'bar-chart';
  if(/\b(?:tankstelle|tankcenter|tankstation|markenfreie ts|bunte mineraloelhandel|bunte mineralolhandel)\b/.test(normalize(b.payee)))return 'fuel-pump';
  return match(categories,normalize(b.category))||(b.amount>0?'euro-banknote':b.amount<0?'receipt':'credit-card');
}

export const brandNames={
  was:'WAS',hagebau:'hagebau',jet:'JET',westfalen:'Westfalen',esso:'Esso',star:'star',oil:'OIL!',
  hem:'HEM',bft:'bft',hoyer:'Hoyer',score:'SCORE',ratio:'RATIO',fip:'Fip',markant:'Markant',
  lotte:'Gemeinde Lotte',traderepublic:'Trade Republic',consors:'Consorsbank',devk:'DEVK',rundfunk:'ARD ZDF Deutschlandradio',vattenfall:'Vattenfall',
  debeka:'Debeka',vhv:'VHV',ammerlaender:'Ammerländer Versicherung',freenet:'freenet Mobil',o2:'O₂ / Telefónica',
  otto:'OTTO',hornbach:'HORNBACH',bauhaus:'BAUHAUS',obi:'OBI',combi:'Combi',famila:'famila',marktkauf:'Marktkauf',
  netto:'Netto Marken-Discount',totalenergies:'TotalEnergies',avia:'AVIA',q1:'Q1',nabucasa:'Nabu Casa',crunchyroll:'Crunchyroll',
  swte:'SWTE Netz',aldi:'ALDI Nord',aldisud:'ALDI Süd',lidl:'Lidl',rewe:'REWE',edeka:'EDEKA',penny:'PENNY',
  kaufland:'Kaufland',aral:'Aral',shell:'Shell',mcdonalds:'McDonald’s',burgerking:'Burger King',sparkasse:'Sparkasse',
  commerzbank:'Commerzbank',deutschebank:'Deutsche Bank',paypal:'PayPal',
  amazon:'Amazon',openai:'OpenAI',spotify:'Spotify',youtube:'YouTube',netflix:'Netflix',google:'Google',
  microsoft:'Microsoft',apple:'Apple',steam:'Steam',twitch:'Twitch',ebay:'eBay',ikea:'IKEA',
  airbnb:'Airbnb',bookingdotcom:'Booking.com',dhl:'DHL',klarna:'Klarna',deutschebahn:'Deutsche Bahn',
  deutschetelekom:'Telekom',vodafone:'Vodafone',dm:'dm',rossmann:'Rossmann'
};
export function compactPayee(b){
  if(/\bpay\s?pal\b/.test(normalize(b.payee))){
    const merchant=brandNames[bookingIconKey(b)];
    if(merchant&&merchant!=='PayPal')return merchant+' · PayPal';
  }
  return b.payee||'Ohne Namen';
}

// Only static bundled data is allowed into the image URL, never booking text.
const sources=new Map();
export function bookingIcon(booking,settings){
  return iconImage(bookingIconKey(booking,settings));
}
export function iconImage(key){
  if(!sources.has(key)){
    const raw=art[key];
    sources.set(key,raw.startsWith('<svg')?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw):raw);
  }
  const img=document.createElement('img');
  img.className='booking-icon';
  img.alt='';
  img.dataset.icon=key;
  if(Object.hasOwn(brandNames,key))img.title=brandNames[key];
  img.width=img.height=38;
  img.src=sources.get(key);
  return img;
}

export function validateLogoSettings(state){
  const rules=state.logoRules;
  if(state.consorsEtfs!==undefined&&typeof state.consorsEtfs!=='boolean')return 'Ungültige ETF-Logo-Einstellung.';
  if(rules===undefined)return null;
  if(!rules||typeof rules!=='object'||Array.isArray(rules)||Object.entries(rules).some(([key,id])=>
    !key.trim()||typeof id!=='string'||(id!=='category'&&!Object.hasOwn(brandNames,id))))return 'Ungültige Logo-Zuordnung.';
  return null;
}

// Plans have no booking payee. Prefer the actual provider, then known names,
// then the same bundled category art used on the bookings page.
export function planIcon(item,state={},fallback='receipt'){
  const contract=item.contractId&&state.contracts?.find(c=>c.id===item.contractId);
  for(const payee of [contract?.provider,item.provider,item.name,item.matchKeyword]){
    if(!payee)continue;
    const brand=merchantKey({payee,category:item.category||'',purpose:''},state);
    if(brand)return iconImage(brand);
  }
  const key=match(categories,normalize(item.category))||match(categories,normalize(item.name));
  return iconImage(key||fallback);
}

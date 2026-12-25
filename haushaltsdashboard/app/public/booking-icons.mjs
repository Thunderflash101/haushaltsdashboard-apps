import {purposePreview} from './booking-text.mjs';
import {art} from './booking-art.mjs';

// Match whole words in known merchant names. Free-text notes from private
// transfers should never override the payee with an unrelated brand.
const brands=[
  [/\bswte(?:netz)?\b/,'swte'],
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
  [/\baral\b/,'aral'],
  [/\bshell\b/,'shell'],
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

export function bookingIconKey(b){
  const payee=normalize(b.payee);
  if(/\bpay\s?pal\b/.test(payee)){
    return match(brands,payee)||match(brands,normalize(purposePreview(b)))||'paypal';
  }
  const brand=match(brands,payee);
  if(brand)return brand;
  if(b.refund||b.flowType==='refund')return 'counterclockwise-arrows-button';
  if(b.transferPeerId||b.flowType==='transfer')return 'clockwise-vertical-arrows';
  if(b.flowType==='investment')return 'potted-plant';
  if(b.splits?.length>1)return 'bar-chart';
  return match(categories,normalize(b.category))||(b.amount>0?'euro-banknote':b.amount<0?'receipt':'credit-card');
}

const brandNames={
  amazon:'Amazon',openai:'OpenAI',spotify:'Spotify',youtube:'YouTube',netflix:'Netflix',google:'Google',
  microsoft:'Microsoft',apple:'Apple',steam:'Steam',twitch:'Twitch',ebay:'eBay',ikea:'IKEA',
  airbnb:'Airbnb',bookingdotcom:'Booking.com',dhl:'DHL',klarna:'Klarna',deutschebahn:'Deutsche Bahn',
  deutschetelekom:'Telekom',vodafone:'Vodafone',dm:'dm',rossmann:'Rossmann'
};
export function compactPayee(b){
  if(/\bpay\s?pal\b/.test(normalize(b.payee))){
    const merchant=brandNames[bookingIconKey(b)];
    if(merchant)return merchant+' · PayPal';
  }
  return b.payee||'Ohne Namen';
}

// Only static bundled data is allowed into the image URL, never booking text.
const sources=new Map();
export function bookingIcon(booking){
  const key=bookingIconKey(booking);
  if(!sources.has(key)){
    const raw=art[key];
    sources.set(key,raw.startsWith('<svg')?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw):raw);
  }
  const img=document.createElement('img');
  img.className='booking-icon';
  img.alt='';
  img.dataset.icon=key;
  img.width=img.height=38;
  img.src=sources.get(key);
  return img;
}

// The owner explicitly activates individual symbols. Never derive outbound
// queries from dashboard edits, imports, names or bank transactions.
const day=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(ms));
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<1e7;
export const validSymbol=s=>typeof s==='string'&&/^[A-Z0-9]{1,12}\.(DE|F|BE|MU|DU|SG|PA|AS|MI|BR|VI|MC)$/.test(s);
export async function quote(fetcher,symbol,now){
  if(!validSymbol(symbol))throw Error('Ungültiges Börsenkürzel.');
  const url='https://query1.finance.yahoo.com/v8/finance/chart/'+symbol+'?interval=1d&range=3mo';
  const response=await fetcher(url,{headers:{'User-Agent':'Haushaltsdashboard/0.23.0',Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Kursdienst nicht verfügbar.');
  const result=(await response.json()).chart?.result?.[0],meta=result?.meta;
  if(meta?.currency!=='EUR'||meta.symbol!==symbol||!valid(meta.regularMarketPrice)||!Number.isFinite(meta.regularMarketTime))throw Error('Kein passender EUR-Kurs.');
  const date=day(meta.regularMarketTime*1000),today=day(now);
  if(date>today||meta.regularMarketTime*1000<now-10*86400000)throw Error('Kurs zu alt.');
  const month=today.slice(0,7);
  const closes=result.indicators?.quote?.[0]?.close;
  let previous=null;
  for(const [i,t] of (result.timestamp||[]).entries()){
    if(Number.isFinite(t)&&day(t*1000).slice(0,7)<month&&valid(closes?.[i]))previous=closes[i];
  }
  return {symbol,date,price:meta.regularMarketPrice,previous,month,attempt:now,failed:false};
}

export const isOther=b=>(!b.category||b.category==='Sonstiges')&&!b.splits?.length&&!b.refund;
export const isReview=b=>!!b.reviewReason&&!b.reviewed;

export function matchesSearch(b,query){
  if(!query)return true;
  const amount=query.replace(/[\s€]/g,'');
  if(/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(amount)){
    const cents=Math.round(Number(amount.replaceAll('.','').replace(',','.'))*100);
    if(Math.round((/^[+-]/.test(amount)?b.amount:Math.abs(b.amount))*100)===cents)return true;
  }
  return [b.date,b.payee,b.purpose,b.category,b.note,...(b.splits||[]).map(s=>s.category)]
    .some(value=>String(value||'').toLocaleLowerCase('de').includes(query.toLocaleLowerCase('de')));
}

// Undo only the fields of the latest edit, never the entire household state.
export function bookingEdit(bookings,updates){
  const edits=updates.map(({index,patch})=>{
    const booking=bookings[index];
    const fields=Object.keys(patch).map(key=>({key,had:Object.hasOwn(booking,key),value:booking[key]}));
    return {booking,index,patch,fields};
  });
  for(const {booking,patch} of edits)Object.assign(booking,patch);
  return current=>{
    if(edits.some(({booking,index,patch,fields})=>current[index]!==booking||
      fields.some(({key})=>!Object.is(booking[key],patch[key]))))return false;
    for(const {booking,fields} of edits){
      for(const {key,had,value} of fields){
        if(had)booking[key]=value;
        else delete booking[key];
      }
    }
    return true;
  };
}

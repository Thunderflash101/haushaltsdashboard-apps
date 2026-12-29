import {BankError,ImportError} from './banking.mjs';

// Store only known codes and our own messages. Provider text, URLs, credentials
// and unexpected error properties must never reach the diagnostic display.
const renew='Die Sitzung ist nicht mehr gültig. Bitte die Freigabe erneuern.';
const limit='Das Abruflimit ist erreicht. Bitte den nächsten automatischen Abruf abwarten.';
const timeout='Die Antwort hat zu lange gedauert. Bitte später erneut versuchen.';
const codes={
  EXPIRED_SESSION:renew,CLOSED_SESSION:renew,REVOKED_SESSION:renew,SESSION_DOES_NOT_EXIST:renew,
  ASPSP_PSU_ACTION_REQUIRED:'Die Bank verlangt eine Bestätigung. Bitte in der Banking-App prüfen.',
  ASPSP_ACCOUNT_NOT_ACCESSIBLE:'Die Bank gewährt keinen Zugriff auf dieses Konto. Bitte die Kontofreigabe prüfen.',
  ACCOUNT_DOES_NOT_EXIST:'Die Kontokennung ist nicht mehr verfügbar. Bitte die Kontofreigabe prüfen.',
  ASPSP_ERROR:'Enable Banking meldet einen Fehler bei der Kommunikation mit der Bank.',
  ASPSP_TIMEOUT:timeout,ASPSP_RATE_LIMIT_EXCEEDED:limit,
  ACCESS_DENIED:'Enable Banking verweigert den Zugriff. Bitte die Berechtigung der Anwendung prüfen.',
  UNAUTHORIZED_ACCESS:'Enable Banking hat den Zugriff abgelehnt.',
  UNAUTHORIZED_IP:'Die IP-Adresse ist für diese Anwendung nicht zugelassen.',
  PSU_HEADER_NOT_PROVIDED:'Für den Abruf fehlen Angaben zum anfragenden Gerät.',
  PSU_HEADER_INVALID:'Die Angaben zum anfragenden Gerät wurden abgelehnt.',
  WRONG_DATE_INTERVAL:'Der abgefragte Zeitraum ist ungültig.',
  WRONG_TRANSACTIONS_PERIOD:'Der abgefragte Umsatzzeitraum wurde abgelehnt.',
  WRONG_REQUEST_PARAMETERS:'Enable Banking hat die Anfrageparameter abgelehnt.',
  WRONG_CONTINUATION_KEY:'Die nächste Umsatzseite konnte nicht geladen werden.',
  UNREADABLE_RESPONSE:'Die Antwort war nicht lesbar.'
};
export function diagnostic(error){
  if(error instanceof BankError){
    const status=Number.isInteger(error.status)&&error.status>=100&&error.status<=599?error.status:null;
    const code=Object.hasOwn(codes,error.code)?error.code:null;
    const reason=status===429?limit:codes[code]||([408,504].includes(status)?timeout:'Enable Banking konnte die Anfrage nicht ausführen.');
    return {reason,code,status};
  }
  if(error instanceof ImportError)return {reason:error.message};
  if(['TimeoutError','AbortError'].includes(error?.name))return {reason:timeout};
  if(error?.message==='fetch failed')return {reason:'Die Verbindung zu Enable Banking ist fehlgeschlagen.'};
  return {reason:'Abruf oder Verarbeitung fehlgeschlagen. Die Ursache ist unbekannt.'};
}

// A future expiry date does not guarantee both read permissions. Check an
// existing session only after a manual access denial. Never retry a bank read.
export async function checkConsent(client,link,report){
  const issues=[report.balance,report.transactions].filter(Boolean);
  if(!link.session_id||issues.some(i=>i.status===429||i.code==='ASPSP_RATE_LIMIT_EXCEEDED'))return;
  if(!issues.some(i=>i.code==='ACCESS_DENIED'||i.status===403&&!i.code))return;
  try{
    const session=await client.request('/sessions/'+encodeURIComponent(link.session_id),{timeoutMs:8000});
    if(['REVOKED','CLOSED','EXPIRED','CANCELLED','INVALID'].includes(session?.status)){
      report.consent=renew;
      return;
    }
    const missing=[];
    if(report.balance&&session?.access?.balances===false)missing.push('Salden');
    if(report.transactions&&session?.access?.transactions===false)missing.push('Umsätze');
    if(missing.length)report.consent='Die Freigabe umfasst keine '+missing.join(' und keine ')+'. Bitte die Freigabe erneuern.';
  }catch{
    // Keep the original account error when session details are unavailable.
  }
}

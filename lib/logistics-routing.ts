// Display only: the backend and the partner's per-order reservation decide
// ownership, not a cached UI label.
export type BindingState='ENABLED'|'NOT_LINKED'|'DISABLED'|'UNKNOWN';
export type DeliveryMode='OWN'|'RAPPIDEX'|'MANUAL'|'UNKNOWN';
export function deliveryMode(state:BindingState|undefined,ownEnabled:boolean):DeliveryMode{
  if(state==='ENABLED')return 'RAPPIDEX';
  if(state==='NOT_LINKED'||state==='DISABLED')return ownEnabled?'OWN':'MANUAL';
  return 'UNKNOWN';
}
export function bindingLabel(state?:BindingState){
  switch(state){
    case 'ENABLED':return 'Sincronizado · Rappidex habilitada';
    case 'DISABLED':return 'Integração desativada na Rappidex';
    case 'NOT_LINKED':return 'Sem vínculo na Rappidex';
    default:return 'Vínculo não confirmado';
  }
}
export function bindingTone(state?:BindingState):'success'|'neutral'|'warning'{
  return state==='ENABLED'?'success':state==='DISABLED'||state==='NOT_LINKED'?'neutral':'warning';
}

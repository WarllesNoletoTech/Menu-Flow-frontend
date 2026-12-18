function field(id: string, value: string) {
  return id + String(value.length).padStart(2, '0') + value;
}

export function crc16(value: string) {
  let crc = 0xffff;
  for (let i = 0; i < value.length; i++) {
    crc ^= value.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function pixPayload(key: string, name: string, cents: number, id: string) {
  const receiver = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0,25).trim();
  if (!receiver || !Number.isSafeInteger(cents) || cents < 1 || cents > 999999999999 ||
      !/^[a-f0-9]{24}$/i.test(id)) return '';
  let value = key.trim();
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$|^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(value))
    value = value.replace(/\D/g,'');
  if (/^\+55[\d ()-]+$/.test(value)) value = '+' + value.replace(/\D/g,'');
  if (!/^(?:\d{11}|\d{14}|\+55\d{10,11}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)) return '';
  const account = field('00','br.gov.bcb.pix') + field('01',value);
  if (account.length > 99) return '';
  const amount = Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2,'0');
  const payload = '000201' + field('26',account) + '520400005303986' + field('54',amount) +
    '5802BR' + field('59',receiver) + field('60','NAO INFORMADO') + field('62',field('05',id)) + '6304';
  return payload + crc16(payload);
}

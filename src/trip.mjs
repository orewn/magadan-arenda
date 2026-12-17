// Событие сохраняется только при явном скачивании гостем.
const stamp=date=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
const magadan=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Magadan',timeZoneName:'longOffset'})

function atLocalHour(date,hour){
  const offset=magadan.formatToParts(new Date(date+'T02:00:00Z')).find(p=>p.type==='timeZoneName').value.slice(3)
  return stamp(new Date(date+'T'+hour+':00:00'+offset))
}

const escapeText=value=>String(value).replace(/([\\;,])/g,'\\$1').replace(/\r\n|[\r\n]/g,'\\n')
function fold(line){
  let result='',bytes=0
  const encoder=new TextEncoder()
  for(const char of line){
    const len=encoder.encode(char).length
    if(bytes+len>75){result+='\r\n ';bytes=1}
    result+=char
    bytes+=len
  }
  return result
}
export function itinerary(b,h){
  if(b?.status!=='confirmed')return null
  const address=[h?.city,h?.area,h?.street].filter(Boolean).join(', ')
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Buhta//Magadan stay//RU','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:'+escapeText(b.id)+'@magadan-arenda.orewn.github.io','DTSTAMP:'+stamp(new Date()),
    'DTSTART:'+atLocalHour(b.start,14),'DTEND:'+atLocalHour(b.end,12),
    'SUMMARY:Бухта · '+escapeText(b.homeTitle||h?.title||'Поездка')+' (демо)',
    ...(address?['LOCATION:'+escapeText(address)]:[]),
    'DESCRIPTION:Тестовая бронь № '+escapeText(b.id.slice(0,8))+' в Бухте. Заезд с 14:00 и выезд до 12:00 по Магадану.',
    'CLASS:PRIVATE','END:VEVENT','END:VCALENDAR',''
  ].map(fold).join('\r\n')
}

export function downloadStay(booking,home){
  const content=itinerary(booking,home)
  if(!content)throw Error('Проверьте статус брони. Событие доступно для подтверждённой поездки.')
  const anchor=document.createElement('a')
  const blob=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}))
  anchor.href=blob
  anchor.download='buhta-'+booking.start+'.ics'
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(blob),30000)
}

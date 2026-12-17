import {icon as i} from './icons.mjs'
import {homes,amenities} from './data.mjs'
import {nights} from './rules.mjs'

export const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const money=n=>new Intl.NumberFormat('ru-RU').format(n).replace(/(\d)(\d{3})$/,'$1 $2')+' ₽'
export const plural=(n,a,b,c)=>n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c)
export const persons=n=>plural(n,'гость','гостя','гостей')
export const duration=n=>plural(n,'ночь','ночи','ночей')
export const day=(iso,year=false)=>new Date(iso+'T12:00:00Z').toLocaleDateString('ru',{timeZone:'UTC',day:'numeric',month:'short',year:year?'numeric':undefined}).replaceAll('.','').replace(' г','')
export const dates=(a,b)=>a&&b?day(a,a.slice(0,4)!==b.slice(0,4))+' — '+day(b):'Выберите даты'
export const pic=(src,small=false)=>/^(https:|data:)/i.test(src)?src:'assets/'+(small?src.replace(/^(b\d\d)\.webp$/,'$1-s.webp'):src)
export function url(h,criteria={}){
  const params=new URLSearchParams()
  const staticPage=homes.some(x=>x.id===h.id)
  if(!staticPage)params.set('id',h.id)
  if(criteria.start&&criteria.end){params.set('start',criteria.start);params.set('end',criteria.end)}
  if(criteria.guests)params.set('guests',criteria.guests)
  return 'zhilyo/'+(staticPage?h.id+'/':'')+(params.size?'?'+params:'')
}
export function favorite(h,selected,detail=false){
  return `<button data-fav="${h.id}" class="fav ${detail?'outline':''}" aria-pressed="${!!selected}" aria-label="${selected?'Убрать из избранного':'В избранное'} — ${e(h.title)}">${i('heart',21)}${detail?'<span>'+(selected?'В избранном':'В избранное')+'</span>':''}</button>`
}
export function gallery(h,detail=false,index=0){
  const total=h.photos.length
  return `<div class="gallery ${detail?'large':''}" data-gallery="${h.id}" data-index="${index}">
    <img alt="${e(h.title)}, фото ${index+1}" src="${e(pic(h.photos[index],!detail))}" width="${detail?1120:560}" height="${detail?840:420}" ${detail?'fetchpriority="high"':'loading="lazy"'} class="photo">
    ${total>1?`<button type="button" class="prev" data-slide="-1" aria-label="Предыдущее фото">${i('left',17)}</button>
    <button type="button" class="next" data-slide="1" aria-label="Следующее фото">${i('right',17)}</button>
    <div class="dots" aria-hidden="true" ${detail?'hidden':''}>${h.photos.map((_,j)=>`<b class="${j===index?'on':''}"></b>`).join('')}</div>`:''}
    ${detail&&total>1?`<span class="photo-position" aria-live="polite" aria-atomic="true">${index+1} / ${total}</span>`:''}
    ${detail?`<button type="button" class="zoom" data-zoom aria-label="Развернуть фото">${i('expand')}</button>`:h.auto?`<span class="instant">${i('bolt',14)}Мгновенно</span>`:''}
  </div>`
}
export function card(h,selected,state={}){
  const count=nights(state.start,state.end)
  return `<article class="listing" data-id="${h.id}">
    ${gallery(h)}${favorite(h,selected)}
    <h3><a href="${e(url(h,state))}">${e(h.title)}</a></h3>
    <div class="locality">${e(h.city==='Магадан'?h.area:h.city)} <span>·</span> ${h.size} м² <span>·</span> ${persons(h.guests)}</div>
    <div class="rate"><strong>${money(h.price)}</strong> / ночь${count>1?`<span>${money(count*h.price)} за ${duration(count)}</span>`:''}</div>
  </article>`
}
const symbols=['wifi','kitchen','parking','washer','desk','bay','balcony','paw','crib','key','bath','dishes','terrace','sauna']
export function detail(h,state={},saved=false){
  return `<div class="minor"><a data-return href="./">${i('back')} К поиску</a>${favorite(h,saved,true)}</div>
    <h1>${e(h.title)}</h1>
    <p class="address">${i('pin',18)}${e([h.city,h.area,h.street].join(', '))}</p>
    <div class="split"><div class="photos-info">
      ${gallery(h,true)}
      <div class="thumbs">${h.photos.map((p,k)=>`<button type="button" data-photo="${k}" aria-label="Фото ${k+1}" aria-pressed="${k===0}"><img src="${e(pic(p,true))}" alt="" width="100" height="70" loading="lazy"></button>`).join('')}</div>
      <div class="facts"><b>${e(h.type)}, ${h.size} м²</b><span>${i('users')}${persons(h.guests)}</span><span>${i('home')}${plural(h.rooms,'комната','комнаты','комнат')}</span><span>${i('bed')}${plural(h.beds,'кровать','кровати','кроватей')}</span></div>
      <p class="desc">${e(h.description)}</p><h2>Удобства</h2>
      <ul class="features">${h.features.map(f=>`<li>${i(symbols[amenities.indexOf(f)]||'check',23)}${e(f)}</li>`).join('')}</ul>
      <h2>Условия проживания</h2><p class="desc">Заезд с 14:00, выезд до 12:00 по времени Магадана. Указана цена за всё жильё. В демоверсии бронь можно отменить в разделе «Мои брони».</p>
    </div>
    <aside class="reserve">
      <div class="rate"><strong>${money(h.price)}</strong> / ночь</div>
      <p class="method">${h.auto?i('bolt',18)+'Мгновенное бронирование':'Без оплаты заявку рассмотрит администратор'}</p>
      <button class="inputline" data-dates>${i('calendar')}<span id="date-label">${dates(state.start,state.end)}</span>${i('down',16)}</button>
      <button class="inputline" data-guests>${i('users')}<span id="guest-label">${persons(state.guests||2)}</span>${i('down',16)}</button>
      <div id="quote" aria-live="polite"></div>
      <button data-action="reserve" class="primary full">Забронировать</button>
      <p class="hint">Демонстрация на тестовых данных. Фотографии для примера, деньги не списываются.</p>
    </aside></div>
    <div class="mobile-book" hidden><div><strong>${money(h.price)}</strong><small>за ночь</small></div>
      <button class="primary" data-action="mobile">Выбрать даты</button></div>`
}

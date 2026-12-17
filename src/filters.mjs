import {amenities,types} from './data.mjs'
import {collectionArt} from './coast.mjs'
import {icon as i} from './icons.mjs'
import {e,plural,money,dates,persons} from './view.mjs'
import {matches} from './places.mjs'
import {search,guestIntent} from './search.mjs'
import {today,nights} from './rules.mjs'

export function fromQuery(params){
  const num=(k,max)=>{const n=Number(params.get(k));return Number.isInteger(n)&&n>0&&n<=max?n:0}
  const q=params.get('q')?.trim().slice(0,140)||''
  const start=params.get('start'),end=params.get('end')
  const valid=nights(start,end)&&start>=today()
  return {q,pick:q?params.get('pick')||'':'',guests:num('guests',20)||guestIntent(q)||2,
    start:valid?start:'',end:valid?end:'',min:num('min',1000000),max:num('max',1000000),
    rooms:num('rooms',10),type:types.includes(params.get('type'))?params.get('type'):'',
    auto:params.has('auto'),features:[...new Set(params.getAll('feature').filter(f=>amenities.includes(f)))],
    sort:['low','high','area','many'].includes(params.get('sort'))?params.get('sort'):''}
}
export function matching(list,state,place,available){
  const candidates=list.filter(h=>matches(h,place))
  const exact=state.pick&&candidates.find(h=>h.id===state.pick&&h.title===state.q)
  return (exact?[exact]:search(candidates,state.q)).filter(h=>
    h.guests>=state.guests&&h.price>=state.min&&(!state.max||h.price<=state.max)&&
    (!state.type||state.type===h.type)&&(!state.rooms||state.rooms===h.rooms)&&(!state.auto||h.auto)&&
    state.features.every(f=>h.features.includes(f))&&(!state.start||available(h.id,state.start,state.end)))
}
export function selection(s){
  const conditions=[['type',s.type],['min',s.min?'от '+money(s.min):''],['max',s.max?'до '+money(s.max):''],
    ['rooms',s.rooms?plural(s.rooms,'комната','комнаты','комнат'):''],
    ...s.features.map(f=>['feature',f]),['auto',s.auto?'Мгновенно':'']].filter(([,t])=>t)
  const tags=[['q',s.q],['start',s.start?dates(s.start,s.end):''],['guests',s.guests!==2?persons(s.guests):''],...conditions].filter(([,t])=>t)
  return {count:conditions.length,html:tags.length?tags.map(([k,label])=>
    `<button class="applied-tag" data-drop="${k}" data-value="${e(label)}" aria-label="Убрать фильтр «${e(label)}»">${e(label)}${i('close',15)}</button>`
  ).join('')+'<button data-action="reset" class="clean">Сбросить всё</button>':''}
}
export function readFilters(data){
  return {min:+data.get('min'),max:+data.get('max'),type:data.get('type'),rooms:+data.get('rooms'),auto:data.has('auto'),features:data.getAll('feature')}
}
export function filterForm(s,list){
  const rooms=[...new Set([...list.map(h=>h.rooms),s.rooms].filter(Boolean))].sort((a,b)=>a-b)
  const scene=['oblast','centr','studii','doma']
  return `<form id="filters">
    <div class="filter-body">
      <fieldset><legend>Тип жилья</legend><div class="kind-list">${['',...types].map((x,k)=>`<label><input type="radio" name="type" value="${x}" ${x===s.type?'checked':''}><span>${collectionArt(scene[k])}${x||'Любой'}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Цена за ночь</legend>
        <div class="pair"><label>От, ₽<input type="number" inputmode="numeric" name="min" min="0" max="1000000" placeholder="0" value="${s.min||''}"></label>
        <label>До, ₽<input type="number" inputmode="numeric" name="max" min="1" max="1000000" placeholder="Любая" value="${s.max||''}"></label></div>
        <div id="price-hint" role="alert"></div>
        <div class="caps">${[4000,6000,9000].map(n=>`<button type="button" data-budget="${n}">до ${money(n)}</button>`).join('')}</div>
      </fieldset>
      <fieldset><legend>Комнаты</legend><div class="room-list">${[0,...rooms].map(n=>`<label><input type="radio" name="rooms" value="${n}" ${s.rooms===n?'checked':''}><span>${n||'Любые'}</span></label>`).join('')}</div></fieldset>
      <label class="instant-option">${i('bolt',20)}<span>Мгновенная бронь<small>Без ожидания ответа</small></span><input type="checkbox" name="auto" role="switch" ${s.auto?'checked':''}></label>
      <fieldset><legend>Удобства</legend>
        <div class="perks">${amenities.map(f=>`<label><input type="checkbox" name="feature" value="${e(f)}" ${s.features.includes(f)?'checked':''}><span>${i('check',15)}${e(f)}</span></label>`).join('')}</div>
      </fieldset>
    </div>
    <div class="filter-bottom"><button type="button" class="clean" data-action="reset-filters">Сбросить</button>
    <button type="submit" class="primary" aria-live="polite">Показать</button></div>
  </form>`
}
export function watchFilters(form,count){
  const apply=form.querySelector('[type=submit]'),error=form.querySelector('#price-hint')
  const max=form.elements.max,min=form.elements.min
  function update(){
    const f=readFilters(new FormData(form))
    const incorrect=f.max>0&&f.min>f.max
    const invalid=!min.validity.valid||!max.validity.valid
    error.textContent=incorrect?'Минимальная цена выше максимальной.':invalid?'Введите целую цену до 1 000 000 ₽.':''
    max.setAttribute('aria-invalid',String(incorrect||!max.validity.valid))
    const n=incorrect||invalid?0:count(f)
    apply.textContent=error.textContent?'Проверьте цену':n?'Показать '+plural(n,'вариант','варианта','вариантов'):'Нет вариантов'
    apply.disabled=!n
    form.querySelectorAll('[data-budget]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.budget===f.max)))
  }
  form.oninput=update
  form.addEventListener('click',ev=>{
    const cap=ev.target.closest('[data-budget]')
    if(!cap)return
    max.value=max.value===cap.dataset.budget?'':cap.dataset.budget
    update()
  })
  update()
  return update
}

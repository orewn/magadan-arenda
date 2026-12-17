export const normalize = s=>String(s).toLowerCase().replaceAll('ё','е').replace(/wi[- ]?fi|вай[- ]?фа(?:й|ем|я|ю)/g,'wifi').replace(/[^а-яa-z0-9]+/g,' ').trim()
const parts = s=>normalize(s).split(' ').filter(Boolean)
function near(a,b) {
  if(a===b || b.startsWith(a))return true
  if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1)return false
  if(a.length>b.length)[a,b]=[b,a]
  let i=0
  while(i<a.length&&a[i]===b[i])i++
  return a.length!==b.length ? a.slice(i)===b.slice(i+1) :
    a.slice(i+1)===b.slice(i+1) || (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}

const numerals = new Map([
  'одного один одна одну','двое два две двух двоих','три трое трех троих','четыре четверо четырех четверых',
  'пять пяти пятерых','шесть шести шестерых','семь семи семерых','восемь восьми восьмерых',
  'девять девяти девятерых','десять десяти десятерых'
].flatMap((forms,i)=>forms.split(' ').map(word=>[word,i+1])))
const together=new Map([['вдвоем',2],['втроем',3],['вчетвером',4],['впятером',5],['вшестером',6]])
const people=/^(?:гост[ья]|гостей|гости|чел(?:овек[ау]?)?|людей|мест[оа]?|персон[ыау]?|взросл[а-я]+|сотрудник[а-я]*|детей|ребен[а-я]+)$/
const duration=/^(?:ноч[ьи]|ночей|день|дня|дней|сутки|суток|недел[юиь])$/

const countOf=word=>/^\d+$/.test(word)?Number(word):numerals.get(word)

// Удаляем только найденные фрагменты исходной строки. Даты, цены и названия
// в поле поиска при смене числа гостей сохраняют своё написание.
function guestPhrase(query){
  const raw=String(query).slice(0,140)
  const tokens=[...raw.matchAll(/[а-яёa-z0-9]+/gi)]
  const words=tokens.map(m=>normalize(m[0]))
  let count=null,children=false,rest='',cursor=0
  for(let i=0;i<words.length;i++){
    const prev=words[i-1],word=words[i],next=words[i+1]||''
    const child=count!==null&&prev==='и'&&/^ребен/.test(word)
    const n=child?1:together.get(word)??countOf(word)
    if(n===undefined||duration.test(next)||/^(?:\d|комн|к$|тыс|руб|р$|км$)/.test(next))continue
    const explicit=people.test(next)
    const prep=prev==='на'||prev==='для'||prev==='гостей'||(explicit&&prev==='до')
    // «На 6» в конце фразы означает гостей, «на 6 июня» и «на 6 этаже» — нет.
    if(!explicit&&!child&&!together.has(word)){
      if(!prep||n>99)continue
      const collective=/(?:оих|ерых|одного)$/.test(word)
      if(next&&!collective&&!/^(в|у|за|от|до|на|с|со|и|рядом|около|для|под|без|посуточно)$/.test(next))continue
    }
    const first=i-Number(prep||prev==='из'||(prev==='и'&&count!==null))
    const last=tokens[i+Number(explicit)]
    rest+=raw.slice(cursor,tokens[first].index)
    cursor=last.index+last[0].length
    children ||= child||/^(?:детей|ребен)/.test(next)
    count=(count??0)+n
    if(explicit)i++
  }
  const text=count===null?raw:(rest+raw.slice(cursor)).replace(/\s+/g,' ').replace(/^[ ,]+|[ ,]+$/g,'')
  return {text,count,children}
}

export function guestIntent(query=''){
  const {count}=guestPhrase(query)
  return count>=1&&count<=20?count:null
}
export const withoutGuestIntent=(query='')=>guestPhrase(query).text

// Разбираем цены до нормализации, пока видны запятая и знак рубля.
function numbers(query){
  const checks=[]
  const {text:remaining,count,children}=guestPhrase(query)
  if(count!==null)checks.push(h=>count>=1&&h.guests>=count)
  if(children)checks.push(amenity('Детская кроватка'))
  const raw=remaining.toLowerCase().replaceAll('₽',' руб ').replace(/\s+/g,' ')
    .replace(/(\d) (?=\d{3}(?:\D|$))/g,'$1')
    .replace(/от (\d{1,2}(?:[,.]\d+)?)(?= до \d+(?:[,.]\d+)? *(?:тыс|к(?: |$)))/g,'от $1 тыс')
  const amounts=/(^| )(?:(от|до|за) ?)?(\d+(?:[,.]\d+)?) *(тыс(?:яч[аиу]?)?|[кk])?(?: *(руб[а-я]*|р))?(?=[^а-яa-z0-9]|$)/g
  const text=raw.replace(amounts,(whole,space,op,value,unit,rub)=>{
    const amount=Number(value.replace(',','.'))
    if(!op&&!rub&&(!unit||unit==='к')&&amount<1000)return whole
    if(!unit&&!rub&&amount<=20)return whole
    const price=Math.round(amount*(unit?1000:1))
    checks.push(op==='от'?h=>h.price>=price:h=>h.price<=price)
    return ' '
  })
  const words=parts(text), rest=[]
  for(let i=0;i<words.length;i++){
    const word=words[i],next=words[i+1]||''
    const n=countOf(word)
    if(n!==undefined&&duration.test(next)){i++;continue}
    const room=word.match(/^(\d+)(?:к|комн[а-я]*)$/)
    if(room || (n!==undefined&&/^(?:к|комн[а-я]*)$/.test(next))){
      const count=room?Number(room[1]):n
      checks.push(h=>h.rooms===count&&h.type!=='Дом')
      if(!room)i++
    }else rest.push(word)
  }
  return {text:rest.join(' '),checks}
}

const filler=new Set([
  'в и с со для от на по под к у близ около рядом за из перед между при недалеко возле',
  'есть хочу снять забронировать где остановиться переночевать жить пожить стоит сколько лучше выбрать',
  'цены цена стоимость фото как время несколько имени сутки суток ночь ночей дней дня неделю выходные',
  'район городе города поселок поселке пгт ул улица целиком чтобы прогулок поездки'
].join(' ').split(' '))
const stem=s=>s.replace(/(?:ского|ской|ную|ого|ами|ями|ом|ий|ой|ая|ые|ую|а|е|ы|у|и)$/,'')
const amenity=name=>h=>h.features.includes(name)
const airport=/^(?:аэропорт|сокол|вылет|рейс|gdx|высоцко)/
const terms=[
  [/^центр(?:[аеу]|ом)?$/,h=>h.area==='Центр'],
  [/^област[ьи]$/,h=>h.city!=='Магадан'],
  [/^студи/,h=>h.type==='Студия'],[/^(?:дом(?:ик)?[аеиу]?|коттедж.*|дач.*|загород.*)$/,h=>h.type==='Дом'],
  [/^квартир/,h=>h.type!=='Дом'],[/^(однуш|одноком)/,h=>h.rooms===1&&h.type!=='Дом'],
  [/^(двуш|двухком)/,h=>h.rooms===2&&h.type!=='Дом'],[/^(трешк|трехком)/,h=>h.rooms===3&&h.type!=='Дом'],
  [airport,h=>h.city==='Сокол'],[/^ол[аеыу]$/,h=>h.city==='Ола'],[/^ягодн(?:ое|ом|ого)$/,h=>h.city==='Ягодное'],
  [/^(?:нагаев|маяк|набережн)/,h=>h.area==='Бухта Нагаева'],
  [/^(?:гертнер|дюкч)/,h=>h.area==='Бухта Гертнера'],
  [/^парк[аеу]?$|^парком$/,h=>parts(h.title).some(w=>/^парк[ауе]?$/.test(w))],
  [/^(?:мор[еяю]|побереж)/,h=>h.area.startsWith('Бухта')||h.features.includes('Вид на море')],
  [/^виднаморе$/,amenity('Вид на море')],
  [/^(питом|живот|собак|кошк|котом|псом)/,amenity('Можно с питомцами')],
  [/^(парковк|паркинг|стоян)/,amenity('Парковка')],
  [/^(семь|семей|дет|ребен)/,amenity('Детская кроватка')],
  [/^(командиров|работ|рабоч|ноутбук)/,amenity('Рабочее место')],
  [/^(самозасел|самостоятельн)/,amenity('Самозаселение')],
  [/^стирал/,amenity('Стиральная машина')],[/^посудомо/,amenity('Посудомоечная машина')],
  [/^(недорог|дешев|бюджет)/,h=>h.price<=4000],
  [/^(мгнов|автоброн|авто$)/,h=>h.auto],[/^(саун|баня)/,amenity('Сауна')],
]

export function search(homes,query=''){
  const active=homes.filter(h=>h.active!==false)
  const {text,checks}=numbers(query)
  const tokens=parts(text.replace(/магадан (?:и )?область|магаданск(?:ая|ой) /g,'')
    .replace(/вид[а-я]* (?:на )?(?:мор[ея]|бухт[уы])/g,'виднаморе')
    .replace(/(?:парк[ауе]?|парком) маяк|набережн[а-я]* белых ночей/g,'нагаево')
    .replace(/этнопарк[а-я]* дюкч[а-я]*/g,'гертнера')
    .replace(/(?:письменн|рабоч)[а-я]* (?:мест|стол)[а-я]*/g,'работа')
    .replace(/самостоятельн[а-я]* (?:заезд|заселени)[а-я]*/g,'самозаселение')
    .replace(/мгновенн[а-я]* брон[а-я]*/g,'мгновенно')
    .replace(/парковочн[а-я]* мест[а-я]*/g,'парковка')
    .replace(/(стиральн|посудомоечн)[а-я]* машин[а-я]*/g,'$1')
    .replace(/за городом/g,'дом'))
  const words=[]
  for(const t of tokens){
    if(/^магадан[аеу]?$|^магаданом$/.test(t)){
      if(!tokens.some(w=>airport.test(w)))checks.push(h=>h.city==='Магадан')
    }else if(!filler.has(t)&&!/^(аренд|жиль|посуточн|краткосрочн|нужн|охотск|удаленн|ранни)/.test(t)){
      const term=terms.find(([re])=>re.test(t))
      if(term)checks.push(term[1])
      else words.push(t)
    }
  }
  const results=active.filter(h=>{
    if(!checks.every(check=>check(h)))return false
    if(!words.length)return true
    const tokens=parts([h.title,h.city,h.area,h.street,h.type,...h.features].join(' '))
    return words.every(t=>tokens.some(w=>near(t,w)||(t.length>=4&&stem(t)===stem(w))))
  })
  return results.length?results:active.filter(h=>normalize(h.title)===normalize(query))
}

export function suggest(homes,query=''){
  const active=homes.filter(h=>h.active!==false)
  const q=normalize(query), choices=new Set()
  const hits=q?search(active,query):[]
  const source=hits.length?hits:active
  const targets=new Set(['Магадан и область','Центр Магадана','Бухта Нагаева','У аэропорта','Студия до 4 тысяч','Дом на 6 гостей',
    'Бухта Гертнера','С питомцами','С видом на море',...source.flatMap(h=>[h.city,h.area,h.street,h.title])])
  const add=label=>{
    if(label&&choices.size<6&&search(active,label).length)choices.add(label)
  }
  const place=q.replace(/^(?:в|поселок|пгт) /,'')
  if(place.length>=3){
    for(const city of new Set(hits.map(h=>h.city)))if(stem(place)===stem(normalize(city)))add(city)
  }
  for(const label of targets){
    if(!q||normalize(label).startsWith(q)||parts(label).some(w=>near(q,w)))add(label)
    if(choices.size===6)break
  }
  for(const h of hits)add(h.title)
  return [...choices]
}

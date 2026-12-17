// Общие правила для локальной демонстрации и сервера.
// Операции меняют переданный снимок {homes, bookings} внутри транзакции вызывающей стороны.
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Magadan' });

export function today(now = Date.now()) {
  return calendar.format(now);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function nights(start, end) {
  if (!validDate(start) || !validDate(end) || start >= end) return 0;
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function credentials(login, password) {
  check(typeof login === 'string' && /^[а-яёa-z0-9_-]{3,24}$/i.test(login),
    'Логин от 3 до 24 символов. Подойдут русские и латинские буквы, цифры, дефис и подчёркивание.');
  const size = typeof password === 'string' ? [...password].length : 0;
  check(size >= 8 && size <= 100, 'Пароль должен содержать от 8 до 100 символов.');
  return login;
}

function photo(source) {
  if (typeof source !== 'string' || source.length > 180_000) return false;
  if (/^[a-z0-9][a-z0-9_-]{0,94}\.(webp|jpe?g|png|avif)$/i.test(source)) return true;
  if (/^https:\/\/[^\s<>"'\\]+$/i.test(source) && source.length <= 2048 && URL.canParse(source)) {
    const url = new URL(source);
    return !!url.hostname && !url.username && !url.password;
  }
  const prefix = 'data:image/webp;base64,';
  if (!source.startsWith(prefix)) return false;
  const encoded = source.slice(prefix.length);
  if (encoded.length % 4 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const header = atob(encoded.slice(0, 16));
  return header.startsWith('RIFF') && header.endsWith('WEBP');
}

function listing(input) {
  const { id, type, features, photos, active, auto, blocks } = input ?? {};
  check(typeof id === 'string' && id.length <= 48 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id),
    'Для адреса используйте до 48 строчных латинских букв, цифр и дефисов.');
  check(['Квартира', 'Дом', 'Студия'].includes(type), 'Выберите тип жилья.');
  check(typeof active === 'boolean' && typeof auto === 'boolean', 'Проверьте настройки объявления.');
  check(Array.isArray(features) && features.length <= 20, 'Укажите до 20 удобств.');
  check(Array.isArray(photos) && photos.length >= 1 && photos.length <= 6 && photos.every(photo),
    'Добавьте от 1 до 6 фотографий. Проверьте ссылки и размер файлов.');
  check(Array.isArray(blocks), 'Проверьте закрытые даты.');
  return {
    id, type, active, auto, photos: [...photos],
    title: text(input.title, 'Заголовок', 3, 75),
    area: text(input.area, 'Район'), city: text(input.city, 'Город'), street: text(input.street, 'Улица'),
    rooms: number(input.rooms, 'Комнаты', 1, 10), size: number(input.size, 'Площадь', 10, 1000),
    guests: number(input.guests, 'Гости', 1, 20), beds: number(input.beds, 'Кровати', 1, 20),
    price: number(input.price, 'Цена за ночь', 1, 1_000_000),
    description: text(input.description, 'Описание', 0, 1500),
    features: features.map(f => text(f, 'Удобство', 1, 40)),
    blocks: blocks.map(b => {
      check(nights(b?.start, b?.end) > 0, 'Проверьте начало и конец закрытых дат.');
      return { start: b.start, end: b.end };
    })
  };
}

function text(value, field, min = 1, max = 120) {
  const result = typeof value === 'string' ? value.trim() : null;
  check(result !== null && result.length >= min && result.length <= max,
    'Поле «' + field + '» должно содержать от ' + min + ' до ' + max + ' символов.');
  return result;
}

function number(value, field, min, max) {
  check(Number.isInteger(value) && value >= min && value <= max,
    'В поле «' + field + '» введите целое число от ' + min + ' до ' + max + '.');
  return value;
}

const active = b => b.status === 'pending' || b.status === 'confirmed';
const overlaps = (b, start, end) => b.start < end && start < b.end;

export function refresh(data, now = Date.now()) {
  const day = today(now);
  let changed = false;
  for (const booking of data.bookings) {
    if (booking.status === 'pending' && (!(booking.expiresAt > now) || booking.end <= day)) {
      booking.status = 'expired';
      booking.expiresAt = 0;
    } else if (booking.status === 'confirmed' && booking.end <= day) {
      booking.status = 'completed';
    } else {
      continue;
    }
    changed = true;
  }
  return changed;
}

export function listings(data, actor) {
  return data.homes.filter(home => actor?.admin || home.active !== false);
}

export function list(data, actor, now = Date.now()) {
  if (!actor) return [];
  refresh(data, now);
  return data.bookings.filter(b => actor.admin || b.login === actor.login);
}

export function save(data, actor, input, now = Date.now()) {
  check(actor?.admin, 'Изменять объявления может только администратор.');
  const home = listing(input);
  refresh(data, now);
  for (const b of data.bookings) {
    if (b.homeId !== home.id || !active(b)) continue;
    check(home.guests >= b.guests, 'В действующей брони больше гостей. Увеличьте вместимость.');
    check(!home.blocks.some(block => overlaps(block, b.start, b.end)), 'На эти даты есть бронь. Выберите другие даты.');
  }
  const index = data.homes.findIndex(h => h.id === home.id);
  if (index < 0) data.homes.push(home);
  else data.homes[index] = home;
  return home;
}

export function move(data, actor, id, delta) {
  check(actor?.admin, 'Менять порядок объявлений может только администратор.');
  check(delta === -1 || delta === 1, 'Можно сдвинуть объявление на одну позицию.');
  const homes = data.homes;
  const i = homes.findIndex(h => h.id === id);
  check(i >= 0, 'Объявление не найдено.');
  const home = homes[i];
  if (homes[i + delta]) {
    homes[i] = homes[i + delta];
    homes[i + delta] = home;
  }
  return home;
}

export function available(data, homeId, start, end, now = Date.now()) {
  const home = data.homes.find(h => h.id === homeId);
  if (!home || home.active === false || !nights(start, end) || start < today(now)) return false;
  if (home.blocks?.some(block => overlaps(block, start, end))) return false;
  return !data.bookings.some(b => b.homeId === homeId && overlaps(b, start, end) &&
    (b.status === 'confirmed' || (b.status === 'pending' && b.expiresAt > now)));
}

export function book(data, actor, homeId, input, now = Date.now()) {
  check(actor && !actor.admin, 'Войдите как гость, чтобы забронировать жильё.');
  const { start, end, guests, paid = false, expectedPrice } = input ?? {};
  const home = data.homes.find(h => h.id === homeId);
  check(home && home.active !== false, 'Объявление недоступно для бронирования.');
  check(expectedPrice === undefined || expectedPrice === home.price,
    'Цена за ночь изменилась. Обновите объявление и проверьте новую сумму.');
  const count = nights(start, end);
  check(count > 0 && start >= today(now), 'Проверьте даты. Выберите заезд с сегодняшнего дня и выезд позже заезда.');
  check(Number.isInteger(guests) && guests >= 1 && guests <= home.guests, 'Проверьте число гостей и вместимость жилья.');
  check(typeof paid === 'boolean', 'Выберите способ тестовой оплаты.');
  check(available(data, homeId, start, end, now), 'Эти даты уже заняты. Выберите другие.');
  refresh(data, now);
  const confirmed = paid || home.auto === true;
  const booking = {
    id: crypto.randomUUID(), homeId, homeTitle: home.title, login: actor.login,
    start, end, guests, total: home.price * count, paid,
    status: confirmed ? 'confirmed' : 'pending', expiresAt: confirmed ? 0 : now + 15 * 60_000
  };
  data.bookings.unshift(booking);
  return booking;
}

export function change(data, actor, id, action, now = Date.now()) {
  check(actor, 'Войдите в профиль, чтобы продолжить.');
  refresh(data, now);
  const booking = data.bookings.find(b => b.id === id);
  check(booking && (actor.admin || booking.login === actor.login) && active(booking),
    'Бронирование недоступно или уже закрыто.');
  if (actor.admin && booking.status === 'pending' && ['confirm', 'reject'].includes(action)) {
    booking.status = action === 'confirm' ? 'confirmed' : 'rejected';
  } else if (!actor.admin && action === 'pay' && !booking.paid) {
    booking.paid = true;
    booking.status = 'confirmed';
  } else if (action === 'cancel') {
    booking.status = 'cancelled';
    booking.paid = false; // Отмена тестовой оплаты. Реальных операций с деньгами нет.
  } else {
    throw new Error('Это действие недоступно для текущего бронирования.');
  }
  booking.expiresAt = 0;
  return booking;
}

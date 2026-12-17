import { amenities, types } from './data.mjs';
import { today, nights } from './store.mjs';

const statusNames = {
  pending: 'На рассмотрении', confirmed: 'Подтверждено', rejected: 'Отклонено',
  cancelled: 'Отменено', expired: 'Время истекло', completed: 'Завершено'
};
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
const dates = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Magadan' });
const plural = new Intl.PluralRules('ru-RU');
const amount = (n, one, few, many) => n + ' ' + ({ one, few, many })[plural.select(n)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const normal = value => value.toLowerCase().replaceAll('ё', 'е').trim();
const period = b => dates.formatRange(new Date(b.start), new Date(b.end));
const image = photo => /^(?:https?:|data:image\/webp;)/i.test(photo)
  ? photo : new URL('../assets/' + photo, import.meta.url).href;
const paths = {
  up: 'M5 12l7-7 7 7M12 5v14', down: 'M5 12l7 7 7-7M12 5v14',
  left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6',
  close: 'M5 5l14 14M19 5L5 19', plus: 'M12 4v16M4 12h16',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  booked: 'M5 12l5 5L19 7', clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v1',
  free: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', dash: 'M7 12h10',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
  trash: 'M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7'
};
const icon = name => `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const button = (action, label, kind = '') => `<button type="button" data-adm="${action}" class="adm-btn ${kind}">${label}</button>`;
const tool = (action, label, symbol, disabled = false) => `<button type="button" class="adm-btn adm-tool" data-adm="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${disabled ? 'disabled' : ''}>${icon(symbol)}</button>`;

export function addPeriod(blocks, start, end, occupied) {
  if (!nights(start, end) || start < today()) {
    throw new Error('Начните с сегодняшнего или более позднего дня. Конец периода должен быть позже начала.');
  }
  const overlap = b => start < b.end && b.start < end;
  if (blocks.some(overlap)) throw new Error('Часть этих дат уже закрыта. Проверьте периоды ниже.');
  if (occupied.some(overlap)) throw new Error('На эти даты есть заявка или бронь. Выберите другие даты.');
  return [...blocks, { start, end }].sort((a, b) => a.start.localeCompare(b.start));
}

export function listingFromForm(form, id, photos, blocks) {
  if (!photos.length || photos.length > 6) throw new Error('Добавьте от 1 до 6 фотографий.');
  const home = { id, photos, blocks, features: form.getAll('features'), active: form.has('active'), auto: form.has('auto') };
  for (const key of ['title', 'city', 'area', 'street', 'type', 'description']) home[key] = form.get(key).trim();
  for (const key of ['price', 'guests', 'rooms', 'beds', 'size']) home[key] = Number(form.get(key));
  return home;
}

function bookingRow(b, home) {
  const actions = b.status === 'pending'
    ? button('confirm', 'Подтвердить', 'adm-primary') + button('reject', 'Отклонить', 'adm-warn')
    : b.status === 'confirmed' ? button('cancel', 'Отменить бронь', 'adm-warn') : '';
  return `<article class="adm-row adm-booking" data-key="${esc(b.id)}">
    <div><h3>${esc(home?.title || b.homeId)}</h3><small>${esc(b.login)} · № ${esc(b.id.slice(0, 8))}</small></div>
    <div><strong>${period(b)}</strong><small>${amount(+b.guests, 'гость', 'гостя', 'гостей')} · ${amount(nights(b.start, b.end), 'ночь', 'ночи', 'ночей')}</small></div>
    <div><strong>${money.format(b.total)}</strong><small>${b.paid ? 'Оплачено в демо' : 'Без оплаты'}</small></div>
    <div><strong class="adm-status" data-state="${esc(b.status)}">${esc(statusNames[b.status])}</strong>
      ${b.status === 'pending' ? `<small>До ${time.format(b.expiresAt)} по Магадану</small>` : ''}</div>
    <div class="adm-actions">${actions}</div>
  </article>`;
}

function homeRow(h, position, length, sorted) {
  return `<article class="adm-row adm-home" data-key="${esc(h.id)}">
    <div class="adm-property">
      <img width="88" height="68" alt="" loading="lazy" src="${esc(image(h.photos[0]))}">
      <div><h3>${esc(h.title)}</h3><small>${esc(h.city)}, ${esc(h.street)}</small></div>
    </div>
    <div><strong>${money.format(h.price)}</strong><small>за ночь</small></div>
    <div><strong class="adm-status" data-state="${h.active ? 'confirmed' : 'archive'}">${h.active ? 'Опубликовано' : 'В архиве'}</strong>
      <small>${h.auto ? 'Автоподтверждение' : 'По заявке'}</small></div>
    ${sorted ? `<div class="adm-order"><span>${position + 1}</span>${tool('up', 'Поднять «' + h.title + '»', 'up', position === 0)}${tool('down', 'Опустить «' + h.title + '»', 'down', position === length - 1)}</div>` : '<div></div>'}
    <div class="adm-actions">${button('edit', 'Изменить', 'adm-soft')}${button('archive', h.active ? 'В архив' : 'Вернуть')}</div>
  </article>`;
}

function matchRows(query, status) {
  const terms = normal(query).split(/[\s№]+/).filter(Boolean);
  return (h, b) => {
    if (status && status !== (b ? b.status : h.active ? 'active' : 'archive')) return false;
    const text = normal([h?.id, h?.title, h?.city, h?.area, h?.street, b?.id, b?.login, b?.start, b?.end].join(' '));
    return terms.every(term => text.includes(term));
  };
}

// null вместо массива броней означает просмотр самих объявлений.
export function adminRows(homes, bookings, query, status) {
  const matches = matchRows(query, status);
  if (!bookings) {
    const ordered = !query.replace(/[\s№]+/g, '') && !status;
    return homes.map((h, i) => {
      if (!matches(h)) return '';
      return homeRow(h, i, homes.length, ordered);
    }).join('');
  }
  const byId = new Map(homes.map(h => [h.id, h]));
  return bookings.map(b => {
    const h = byId.get(b.homeId);
    return matches(h, b) ? bookingRow(b, h) : '';
  }).join('');
}

const weekDays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const nightNames = {
  free: 'Свободно', confirmed: 'Бронь', pending: 'Заявка', closed: 'Закрыто вручную',
  archive: 'В архиве', past: 'Дата прошла', completed: 'Завершено'
};
const signs = { free: 'free', confirmed: 'booked', completed: 'booked', pending: 'clock', closed: 'lock' };
const shift = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

function nightDetails(h, day, state, stay, block) {
  let detail = '';
  let jump = '';
  if (stay) {
    detail = `${esc(stay.login)} · № ${esc(stay.id.slice(0, 8))} · ${period(stay)} · ${money.format(stay.total)}`;
    if (stay.status === 'pending') detail += ` · До ${time.format(stay.expiresAt)} по Магадану`;
    jump = `<button type="button" class="adm-btn adm-primary" data-adm="booking" data-id="${esc(stay.id)}">${state === 'pending' ? 'Открыть заявку' : 'Открыть бронь'}</button>`;
  } else if (block) {
    detail = `Закрытый период · ${period(block)}`;
    jump = button('period', 'Управлять датами', 'adm-primary');
  } else if (state === 'free') {
    detail = money.format(h.price) + ' за ночь';
    jump = button('close-night', 'Закрыть даты', 'adm-primary');
  }
  return `<tr class="adm-night-info" data-key="${esc(h.id)}"><td colspan="8">
    <div id="adm-night-details"><div><strong>${dates.format(new Date(day))} · ${nightNames[state]}</strong>
    <p>${detail || esc(h.title)}</p></div>
    <div class="adm-actions">${jump}${button('edit', 'Изменить объявление')}</div></div>
  </td></tr>`;
}

export function scheduleRows(homes, bookings, start, selected = {}, now = Date.now()) {
  if (!homes.length) return '';
  const localDay = today(now);
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i));
  const byHome = new Map();
  for (const b of bookings) {
    if (b.end <= start || b.start > days[6]) continue;
    if (!(b.status === 'confirmed' || b.status === 'completed' || (b.status === 'pending' && b.expiresAt > now))) continue;
    if (!byHome.has(b.homeId)) byHome.set(b.homeId, []);
    byHome.get(b.homeId).push(b);
  }
  const head = days.map(day => {
    const date = new Date(day);
    return `<th scope="col" ${day === localDay ? 'aria-current="date"' : ''}>${weekDays[date.getUTCDay()]}<b>${date.getUTCDate()}</b></th>`;
  }).join('');
  const rows = homes.map(h => {
    let details = '';
    const cells = days.map(day => {
      // Выезд и конец ручного ограничения не занимают следующую ночь.
      const includes = interval => interval.start <= day && day < interval.end;
      const stay = byHome.get(h.id)?.find(includes);
      const block = h.blocks?.find(includes);
      const state = stay?.status || (block ? 'closed' : !h.active ? 'archive' : day < localDay ? 'past' : 'free');
      const open = day === selected.day && h.id === selected.id;
      if (open) details = nightDetails(h, day, state, stay, block);
      const label = esc(`${h.title}, ${dates.format(new Date(day))}, ${nightNames[state]}`);
      return `<td><button type="button" data-adm="night" data-night="${day}" data-state="${state}"
        aria-label="${label}" title="${label}" aria-expanded="${open}" ${open ? 'aria-controls="adm-night-details"' : ''}
        tabindex="-1">${icon(signs[state] || 'dash')}</button></td>`;
    }).join('');
    return `<tr data-key="${esc(h.id)}"><th scope="row">${esc(h.title)}
      <small>${h.active ? esc(h.street) : 'В архиве'}</small></th>${cells}</tr>${details}`;
  }).join('');
  return `<table class="adm-schedule" aria-label="Занятость по ночам, время Магадана">
    <thead><tr><th scope="col">Объявление</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

async function convertPhoto(file) {
  if (!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)) {
    throw new Error('Выберите фотографию в формате JPEG, PNG, WebP или AVIF.');
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Выберите файл размером до 20 МБ.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Не удалось открыть фотографию. Выберите другой файл.');
  });
  try {
    const canvas = document.createElement('canvas');
    for (const [edge, quality] of [[1440, .84], [1200, .74], [960, .64], [720, .57], [540, .5]]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/webp', quality);
      if (url.startsWith('data:image/webp;base64,') && url.length <= 180000) return url;
    }
    throw new Error('Не удалось сжать фотографию в WebP. Выберите другой файл.');
  } finally {
    bitmap.close();
  }
}

function editorFields(h, booked) {
  const text = (name, label, extra = '') => `<label>${label}<input name="${name}" value="${esc(h?.[name])}" required ${extra || 'maxlength="120"'}></label>`;
  const num = (name, label, min, max, initial = '') =>
    `<label>${label}<input name="${name}" type="number" inputmode="numeric" required min="${min}" max="${max}" value="${esc(h?.[name] ?? initial)}"></label>`;
  const choices = new Set([...amenities, ...(h?.features || [])]);
  return `<form class="adm-form" autocomplete="off">
    <div class="adm-title"><h2 id="adm-edit-title">${h ? 'Изменить объявление' : 'Новое объявление'}</h2>${tool('close', 'Закрыть редактор', 'close')}</div>
    <div class="adm-body">
      <section class="adm-grid">
        ${text('title', 'Название', 'minlength="3" maxlength="75" autofocus')}
        <label>Тип жилья<select name="type">${types.map(t => `<option ${h?.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        ${text('city', 'Город или посёлок')}
        ${text('area', 'Район')}
        ${text('street', 'Улица и дом')}
        ${num('price', 'Цена за ночь, ₽', 1, 1000000)}
        ${num('rooms', 'Комнат', 1, 10, 1)}
        ${num('size', 'Площадь, м²', 10, 1000)}
        ${num('guests', 'Максимум гостей', 1, 20, 2)}
        ${num('beds', 'Кроватей', 1, 20, 1)}
        <label class="adm-wide">Описание<textarea name="description" rows="3" maxlength="1500">${esc(h?.description)}</textarea></label>
      </section>
      <section>
        <h3>Удобства</h3>
        <div class="adm-checks">${[...choices].map(item => `<label><input type="checkbox" name="features" value="${esc(item)}" ${h?.features.includes(item) ? 'checked' : ''}>${esc(item)}</label>`).join('')}</div>
      </section>
      <section>
        <h3>Фотографии</h3>
        <p>Первое фото станет обложкой. Можно добавить до 6 фотографий по 20 МБ.</p>
        <div class="adm-gallery"></div>
        <label class="adm-file"><span>${icon('plus')}Добавить фото</span>
          <input type="file" name="photos" accept="image/jpeg,image/webp,image/png,image/avif" multiple>
        </label>
        <span class="adm-photo-note" role="status"></span>
      </section>
      <section>
        <h3>Доступность</h3>
        <p>Закройте даты для новых бронирований. В последний день периода уже можно заехать.</p>
        ${booked.length ? `<p><b>Занято по заявкам и броням</b><br>${booked.map(period).join(', ')}</p>` : ''}
        <div class="adm-calendar">
          <label>Недоступно с<input type="date" name="blockStart" min="${today()}"></label>
          <label>Снова свободно с<input type="date" name="blockEnd" min="${today()}"></label>
          ${button('block', 'Закрыть даты', 'adm-soft')}
        </div>
        <div class="adm-blocks"></div>
      </section>
      <section class="adm-settings">
        <h3>Бронирование</h3>
        <label><input type="checkbox" name="auto" ${h?.auto ? 'checked' : ''}>Подтверждать автоматически</label>
        <p>Если выключено, на одобрение заявки есть 15 минут. После тестовой оплаты бронь подтверждается сразу.</p>
        <label><input type="checkbox" name="active" ${h?.active === false ? '' : 'checked'}>Показывать в каталоге</label>
        <p>Скрытые объявления остаются в архиве. Действующие брони сохраняются.</p>
      </section>
    </div>
    <div class="adm-save">
      <p class="adm-error" role="alert"></p>
      <div class="adm-actions">${button('close', 'Отмена')}<button class="adm-btn adm-primary" type="submit">Сохранить</button></div>
    </div>
  </form>`;
}

function ask(root, title, description, action) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'adm-dialog adm-question';
    dialog.setAttribute('aria-labelledby', 'adm-ask-title');
    dialog.innerHTML = `<h2 id="adm-ask-title">${esc(title)}</h2><p>${esc(description)}</p>
      <form method="dialog" class="adm-actions"><button type="submit" class="adm-btn" value="no" autofocus>Назад</button>
      <button type="submit" class="adm-btn adm-danger" value="yes">${esc(action)}</button></form>`;
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    };
    root.append(dialog);
    dialog.showModal();
  });
}

function openEditor(root, store, home, finish, night) {
  const dialog = document.createElement('dialog');
  const id = home?.id || 'home-' + crypto.randomUUID();
  const original = JSON.stringify(home);
  const occupied = () => store.list().filter(b => b.homeId === id && ['pending', 'confirmed'].includes(b.status));
  const photos = [...(home?.photos || [])];
  let blocks = [...(home?.blocks || [])];
  let dirty = false;
  let busy = false;
  dialog.className = 'adm-dialog adm-editor';
  dialog.setAttribute('aria-labelledby', 'adm-edit-title');
  dialog.innerHTML = editorFields(home, occupied());
  root.append(dialog);
  const form = dialog.querySelector('form');
  const { blockStart, blockEnd, photos: upload } = form.elements;
  const gallery = form.querySelector('.adm-gallery');
  const datesList = form.querySelector('.adm-blocks');
  const error = form.querySelector('.adm-error');
  const note = form.querySelector('.adm-photo-note');
  const submit = form.querySelector('[type="submit"]');

  function showPhotos() {
    gallery.innerHTML = photos.map((src, i) => `<div data-index="${i}">
      <img src="${esc(image(src))}" alt="Фото ${i + 1}${i === 0 ? ', обложка' : ''}" width="180" height="120">
      <div>${tool('prev', 'Переместить фото ' + (i + 1) + ' влево', 'left', i === 0)}
      ${tool('next', 'Переместить фото ' + (i + 1) + ' вправо', 'right', i === photos.length - 1)}
      ${tool('remove', 'Удалить фото ' + (i + 1), 'trash')}</div></div>`).join('');
    upload.disabled = busy || photos.length >= 6;
    note.textContent = `${photos.length} из 6`;
  }
  function showDates() {
    datesList.innerHTML = blocks.map((b, i) => `<div data-index="${i}"><span>${period(b)}</span>${button('reopen', 'Открыть даты')}</div>`).join('');
  }
  function addDates() {
    blocks = addPeriod(blocks, blockStart.value, blockEnd.value, occupied());
    blockStart.value = blockEnd.value = '';
    showDates();
    dirty = true;
  }
  function lock(value) {
    busy = submit.disabled = value;
    upload.disabled = value || photos.length === 6;
    form.setAttribute('aria-busy', String(value));
  }
  function exit(saved) {
    dialog.close();
    dialog.remove();
    finish(saved);
  }
  async function dismiss() {
    if (busy) return;
    if (!dirty || await ask(root, 'Выйти без сохранения?', 'Все изменения в форме будут потеряны.', 'Выйти без сохранения')) exit(false);
  }
  dialog.oncancel = e => {
    e.preventDefault();
    dismiss();
  };
  form.oninput = () => { dirty = true; error.textContent = ''; };
  upload.onchange = async () => {
    const files = [...upload.files];
    upload.value = '';
    if (!files.length || busy) return;
    error.textContent = '';
    if (files.length + photos.length > 6) {
      error.textContent = `Осталось мест для фото — ${6 - photos.length}. Выберите меньше файлов.`;
      return;
    }
    lock(true);
    try {
      const added = [];
      for (const file of files) {
        note.textContent = `Обработка фото ${added.length + 1} из ${files.length}…`;
        added.push(await convertPhoto(file));
      }
      photos.push(...added);
      dirty = true;
    } catch (e) {
      error.textContent = e.message;
    } finally {
      lock(false);
      showPhotos();
    }
  };
  form.onclick = async e => {
    const btn = e.target.closest('[data-adm]');
    if (!btn || busy) return;
    const action = btn.dataset.adm;
    const i = Number(btn.closest('[data-index]')?.dataset.index);
    error.textContent = '';
    if (action === 'close') return dismiss();
    if (action === 'block') {
      try { addDates(); } catch (err) { error.textContent = err.message; }
      return;
    }
    if (action === 'reopen') {
      blocks.splice(i, 1);
      showDates();
      blockStart.focus();
    } else if (action === 'remove') {
      photos.splice(i, 1);
      showPhotos();
      upload.focus();
    } else if (action === 'prev' || action === 'next') {
      const to = i + (action === 'prev' ? -1 : 1);
      [photos[i], photos[to]] = [photos[to], photos[i]];
      showPhotos();
      const row = gallery.children[to];
      const next = row.querySelector(`[data-adm="${action}"]`);
      (next.disabled ? row.querySelector('button:enabled') : next).focus();
    }
    dirty = true;
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    error.textContent = '';
    try {
      if (blockStart.value || blockEnd.value) {
        throw new Error('Нажмите «Закрыть даты» или очистите даты в разделе «Доступность».');
      }
      const draft = listingFromForm(new FormData(form), id, photos, blocks);
      if (home?.active && !draft.active &&
          !await ask(root, 'Убрать объявление в архив?', 'Оно исчезнет из каталога. Брони сохранятся.', 'В архив')) return;
      lock(true);
      submit.textContent = 'Сохраняем…';
      form.querySelector('.adm-body').inert = true;
      const latest = store.listings().find(h => h.id === id);
      if (JSON.stringify(latest) !== original) {
        throw new Error('Объявление уже изменилось. Скопируйте свои правки и откройте его заново.');
      }
      await store.save(draft);
      exit(true);
    } catch (err) {
      lock(false);
      form.querySelector('.adm-body').inert = false;
      submit.textContent = 'Сохранить';
      error.textContent = err.message;
    }
  };
  showDates();
  showPhotos();
  dialog.showModal();
  if (night) {
    const index = blocks.findIndex(b => b.start <= night && night < b.end);
    if (index >= 0) {
      datesList.children[index].querySelector('button').focus();
    } else {
      blockStart.value = night;
      blockEnd.value = shift(night, 1);
      blockEnd.focus();
    }
  }
}

export function mountAdmin(root, store) {
  if (!store.user()?.admin) {
    root.replaceChildren();
    return () => {};
  }
  root.innerHTML = `<div class="adm-wrap">
    <div class="adm-head"><h1>Управление</h1>${button('new', icon('plus') + 'Добавить объявление', 'adm-primary')}</div>
    <div class="adm-switch" role="group" aria-label="Раздел управления">
      ${button('bookings', 'Бронирования <span></span>')}
      ${button('listings', 'Объявления <span></span>')}
      ${button('schedule', 'Занятость')}
    </div>
    <div class="adm-filters">
      <label class="adm-find">${icon('search')}<input type="search" aria-label="Поиск" autocomplete="off"></label>
      <select aria-label="Статус"></select>
      ${button('reset', 'Сбросить')}
    </div>
    <div class="adm-week" hidden>
      <div class="adm-range">${tool('week-prev', 'Предыдущие 7 дней', 'left')}
        <strong aria-live="polite"></strong>${tool('week-next', 'Следующие 7 дней', 'right')}</div>
      <div class="adm-jump">${button('today', 'Сегодня', 'adm-soft')}
        <input type="date" aria-label="Показать неделю с даты" min="0001-01-01" max="9999-12-24" required></div>
      <div class="adm-legend">${['free', 'confirmed', 'pending', 'closed'].map(key =>
        `<span><i data-state="${key}">${icon(signs[key])}</i>${nightNames[key]}</span>`).join('')}</div>
    </div>
    <p class="adm-hint"></p>
    <p class="adm-notice" role="status"></p>
    <div class="adm-list"></div>
  </div>`;
  const panel = root.querySelector('.adm-wrap');
  const query = panel.querySelector('input');
  const status = panel.querySelector('select');
  const list = panel.querySelector('.adm-list');
  const message = panel.querySelector('.adm-notice');
  const hint = panel.querySelector('.adm-hint');
  const action = name => panel.querySelector(`[data-adm="${name}"]`);
  const week = panel.querySelector('.adm-week');
  const picker = week.querySelector('input');
  const range = week.querySelector('strong');
  const filters = { bookings: {}, listings: {}, schedule: {} };
  let weekStart = '';
  let selected = {};
  let tab = 'bookings';
  let last = '';
  let busy = false;

  function selectTab(name) {
    filters[tab] = { query: query.value, status: status.value };
    tab = name;
    const bookings = name === 'bookings';
    for (const key of Object.keys(filters)) action(key).setAttribute('aria-pressed', key === name);
    week.hidden = name !== 'schedule';
    query.placeholder = bookings ? 'Гость, номер брони или жильё' : 'Название, город или улица';
    const names = bookings ? statusNames : { active: 'Опубликовано', archive: 'В архиве' };
    status.innerHTML = '<option value="">Все статусы</option>' +
      Object.entries(names).map(([key, title]) => `<option value="${key}">${title}</option>`).join('');
    query.value = filters[name].query || '';
    status.value = filters[name].status || '';
    message.textContent = '';
    update();
  }
  function notice(text, fail = false) {
    message.classList.toggle('adm-error', fail);
    message.textContent = text;
  }
  function showWeek(start) {
    weekStart = start;
    selected = {};
    notice('');
    update();
  }
  function setText(node, text) {
    if (node.textContent !== String(text)) node.textContent = text;
  }
  function schedule(homes, bookings) {
    const start = weekStart || today();
    setText(range, period({ start, end: shift(start, 6) }));
    if (document.activeElement !== picker && picker.value !== start) picker.value = start;
    action('week-prev').toggleAttribute('disabled', start <= '0001-01-07');
    action('week-next').toggleAttribute('disabled', start > '9999-12-17');
    const matches = matchRows(query.value, status.value);
    return scheduleRows(homes.filter(h => matches(h)), bookings, start, selected);
  }
  picker.onchange = () => {
    if (picker.validity.valid) showWeek(picker.value);
  };
  picker.onblur = () => { picker.value = weekStart || today(); };

  function focusNight(btn) {
    const previous = list.querySelector('[data-night][tabindex="0"]');
    if (previous && previous !== btn) previous.tabIndex = -1;
    if (btn) btn.tabIndex = 0;
  }
  list.onfocusin = e => {
    if (e.target.dataset.night) focusNight(e.target);
  };
  list.onkeydown = e => {
    if (!e.target.dataset.night || e.altKey || e.ctrlKey || e.metaKey) return;
    const cells = [...list.querySelectorAll('[data-night]')];
    const index = cells.indexOf(e.target);
    const column = index % 7;
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 7,
      ArrowDown: index + 7, Home: index - column, End: index - column + 6 }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      cells[next]?.focus();
    } else if (e.key === 'Escape') {
      selected = {};
      update();
    }
  };
  function update() {
    if (!store.user()?.admin) {
      root.querySelectorAll('dialog[open]').forEach(d => d.close());
      root.replaceChildren();
      return;
    }
    if (busy || root.querySelector('dialog[open]')) return;
    const bookings = store.list();
    const homes = store.listings();
    const filtered = !!(query.value.trim() || status.value);
    setText(action('bookings').querySelector('span'), bookings.length);
    setText(action('listings').querySelector('span'), homes.length);
    action('reset').toggleAttribute('hidden', !filtered);
    const isBooking = tab === 'bookings';
    const rows = tab === 'schedule' ? schedule(homes, bookings)
      : adminRows(homes, isBooking ? bookings : null, query.value, status.value);
    const pending = bookings.filter(b => b.status === 'pending').length;
    if (tab === 'schedule') setText(hint, 'Выберите ночь по времени Магадана.');
    else if (isBooking) setText(hint, pending ? 'Ожидают подтверждения — ' + pending + '. На ответ есть 15 минут с момента заявки.' : '');
    else setText(hint, filtered ? 'Сбросьте фильтры, чтобы менять порядок объявлений.' : 'Стрелками можно менять порядок жилья в каталоге.');
    const empty = filtered ? 'Ничего не найдено' : isBooking ? 'Бронирований пока нет' : 'Объявлений пока нет';
    const help = filtered ? 'Попробуйте другой запрос или сбросьте фильтры.' : isBooking
      ? 'Здесь появятся заявки гостей и подтверждённые поездки.' : 'Добавьте первое объявление, чтобы открыть бронирование.';
    const contents = rows || `<div class="adm-empty">${icon(filtered ? 'search' : 'calendar')}<h2>${empty}</h2><p>${help}</p></div>`;
    if (contents === last) return;
    last = contents;
    const focused = document.activeElement;
    const key = list.contains(focused) && focused.closest('[data-key]')?.dataset.key;
    list.innerHTML = contents;
    if (tab === 'schedule') {
      const cells = [...list.querySelectorAll('[data-night]')];
      const current = key && cells.find(cell => cell.dataset.night === focused.dataset.night &&
        cell.closest('[data-key]').dataset.key === key);
      const active = current || list.querySelector('[data-night][aria-expanded=true]') || cells[0];
      focusNight(active);
      if (key) {
        const command = [...list.querySelectorAll('.adm-night-info button')].find(b => b.dataset.adm === focused.dataset.adm);
        (command || active || query).focus({ preventScroll: true });
      }
    } else if (key) {
      const row = [...list.children].find(el => el.dataset.key === key);
      const target = row?.querySelector(`[data-adm="${focused.dataset.adm}"]:enabled`) || row?.querySelector('button:enabled');
      (target || query).focus({ preventScroll: true });
    }
  }
  query.oninput = status.onchange = () => {
    if (tab === 'schedule') selected = {};
    notice('');
    update();
  };

  panel.onclick = async e => {
    const btn = e.target.closest('[data-adm]');
    if (!btn || busy) return;
    const cmd = btn.dataset.adm;
    const id = btn.closest('[data-key]')?.dataset.key;
    notice('');
    if (Object.hasOwn(filters, cmd)) return selectTab(cmd);
    if (cmd === 'today') return showWeek('');
    if (cmd === 'week-prev' || cmd === 'week-next') return showWeek(shift(weekStart || today(), cmd === 'week-prev' ? -7 : 7));
    if (cmd === 'night') {
      const day = btn.dataset.night;
      selected = selected.id === id && selected.day === day ? {} : { id, day };
      update();
      list.querySelector('#adm-night-details')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (cmd === 'booking') {
      filters.bookings = { query: btn.dataset.id };
      selectTab('bookings');
      query.focus();
      return;
    }
    if (cmd === 'reset') {
      query.value = status.value = '';
      update();
      query.focus();
      return;
    }
    const home = store.listings().find(h => h.id === id);
    const datesOnly = cmd === 'close-night' || cmd === 'period';
    if (cmd === 'new' || cmd === 'edit' || datesOnly) {
      if (cmd !== 'new' && !home) return update();
      openEditor(root, store, home, saved => {
        if (saved && cmd === 'new') selectTab('listings');
        else update();
        if (saved) notice(cmd === 'new' ? 'Объявление добавлено.' : 'Изменения сохранены.');
      }, datesOnly ? selected.day : undefined);
      return;
    }
    busy = true;
    try {
      let run;
      let success;
      if (cmd === 'up' || cmd === 'down') {
        run = () => store.move(id, cmd === 'up' ? -1 : 1);
        success = 'Порядок обновлён.';
      } else if (cmd === 'archive') {
        if (home.active && !await ask(root, 'Убрать объявление в архив?',
          `«${home.title}» исчезнет из каталога. Брони сохранятся.`, 'В архив')) return;
        run = () => store.save({ ...home, active: !home.active });
        success = home.active ? 'Объявление в архиве.' : 'Объявление снова в каталоге.';
      } else {
        const booking = store.list().find(b => b.id === id);
        if (!booking) throw new Error('Заявка уже недоступна. Обновите список.');
        if (cmd !== 'confirm') {
          const title = cmd === 'reject' ? 'Отклонить заявку' : 'Отменить бронь';
          const detail = `Гость ${booking.login}, ${period(booking)}. Даты освободятся.${booking.paid ? ' Тестовая оплата будет отменена.' : ''}`;
          if (!await ask(root, title + '?', detail, title)) return;
        }
        run = () => store.change(id, cmd);
        success = { confirm: 'Бронь подтверждена.', reject: 'Заявка отклонена.', cancel: 'Бронь отменена.' }[cmd];
      }
      panel.setAttribute('aria-busy', 'true');
      btn.setAttribute('aria-disabled', 'true');
      notice('Сохраняем…');
      await run();
      notice(success);
    } catch (err) {
      notice(err.message, true);
    } finally {
      btn.removeAttribute('aria-disabled');
      panel.removeAttribute('aria-busy');
      busy = false;
      update();
    }
  };
  selectTab('bookings');
  return update;
}

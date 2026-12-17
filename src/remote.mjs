import { available } from './rules.mjs';

export async function createRemote(endpoint = 'http://127.0.0.1:4387', session = globalThis.sessionStorage) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint) || !URL.canParse(endpoint)) {
    throw new Error('Для подключения нужен адрес локального сервера на этом ПК.');
  }
  const key = 'buhta:server:' + endpoint;
  let token = session?.getItem(key);
  let state, tag;
  function remember(value) {
    token = value;
    if (token) session?.setItem(key, token);
    else session?.removeItem(key);
  }

  function forget() {
    const homes = state.homes.filter(home => home.active !== false);
    const visible = new Set(homes.map(h => h.id));
    state = { user: null, bookings: [], homes, occupied: state.occupied.filter(b => visible.has(b.homeId)) };
    remember(null);
  }

  async function request(method, args) {
    const headers = {};
    // В браузере Origin формируется самим браузером.
    if (!globalThis.location) headers.Origin = endpoint;
    if (token) headers.Authorization = 'Bearer ' + token;
    if (method === 'logout') forget();
    const read = method === 'state';
    if (read && tag) headers['If-None-Match'] = tag;
    if (!read) tag = null;
    if (!read) headers['Content-Type'] = 'application/json';
    let response, data;
    try {
      response = await fetch(endpoint + '/api/' + method, {
        method: read ? 'GET' : 'POST', headers, body: read ? undefined : JSON.stringify(args),
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(12_000)
      });
      if (response.status === 304 && read && state) return false;
      data = await response.json();
    } catch {
      throw new Error('Нет связи с сервером. Проверьте, запущен ли он на этом ПК. Разрешите сайту доступ к локальной сети или откройте ' + endpoint + '/');
    }
    if (!response.ok) {
      if (response.status === 401 && token) {
        forget();
        await request('state');
      }
      throw new Error(data.error ?? 'Локальный сервер отклонил запрос.');
    }
    if (!data.state || !Array.isArray(data.state.homes)) throw new Error('Не удалось прочитать данные сервера.');
    tag = response.headers.get('ETag');
    state = data.state;
    if (data.token) remember(data.token);
    else if (!state.user && token) remember(null);
    if (data.token) return structuredClone(state.user);
    return data.result;
  }

  // Запоздавшее фоновое обновление не должно вернуть старый профиль после выхода.
  let pending = Promise.resolve();
  function call(method, ...args) {
    const run = pending.then(() => request(method, args));
    pending = run.catch(() => {});
    return run;
  }
  await call('state');
  return {
    user: () => structuredClone(state.user),
    list: () => structuredClone(state.bookings),
    listings: () => structuredClone(state.homes),
    available: (id, start, end) => available({ homes: state.homes, bookings: state.occupied }, id, start, end),
    refresh: () => call('state'),
    register: (login, password) => call('register', login, password),
    login: (login, password) => call('login', login, password),
    logout: () => call('logout'),
    changePassword: (oldPassword, newPassword) => call('changePassword', oldPassword, newPassword),
    book(home, stay) {
      const { start, end, guests, paid } = stay ?? {};
      return call('book', home?.id, { start, end, guests, paid, expectedPrice: home?.price });
    },
    change: (id, action) => call('change', id, action),
    save: home => call('save', home),
    move: (id, delta) => call('move', id, delta)
  };
}

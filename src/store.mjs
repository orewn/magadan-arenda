import * as rules from './rules.mjs';
export { today, nights } from './rules.mjs';

const KEY = 'buhta:demo:v1';
const ADMIN = '@admin';
const unavailable = 'Не удалось сохранить данные. Проверьте доступ к хранилищу браузера.';

async function derive(password, salt) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: bytes.encode(salt), iterations: 600_000
  }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

// Сохраняем только после повторного чтения под блокировкой. Без Web Locks
// чтение, проверка и запись выполняются синхронно в рамках одной вкладки.
async function exclusive(write) {
  const locks = globalThis.navigator?.locks;
  // В Node 24 синхронное исключение из callback не освобождает lock.
  return locks ? locks.request(KEY, async () => write()) : write();
}

function persist(storage, value) {
  try {
    if (value === null) storage.removeItem(KEY);
    else storage.setItem(KEY, value);
  } catch (error) {
    if (error.name === 'QuotaExceededError') {
      throw new Error('В хранилище браузера не хватает места. Уменьшите фотографии или укажите ссылки на них.');
    }
    throw new Error(unavailable);
  }
}

function credentials(login, password) {
  rules.credentials(login, password);
  if (!globalThis.crypto?.subtle) throw new Error('Для входа в демо откройте сайт по HTTPS.');
}

function browserStorage(name) {
  try {
    return globalThis[name];
  } catch {
    // При запрете хранилища посетитель всё равно может просматривать каталог.
    return null;
  }
}

export function createStore({
  local = browserStorage('localStorage'), session = browserStorage('sessionStorage'), homes = []
} = {}) {
  // Календарь запрашивает доступность каждой ночи. Разбираем один снимок,
  // пока другая вкладка или текущая запись не изменит исходную строку.
  let previousText, snapshot;
  function read() {
    try {
      const text = local?.getItem(KEY) ?? null;
      if (snapshot && text === previousText) return snapshot;
      const data = text === null ? { accounts: [], bookings: [], homes: structuredClone(homes) } : JSON.parse(text);
      if (Array.isArray(data.accounts) && Array.isArray(data.bookings) && Array.isArray(data.homes)) {
        previousText = text;
        snapshot = data;
        return snapshot;
      }
    } catch {
      // Повреждённые записи не перезаписываем пустой базой.
    }
    throw new Error('Не удалось прочитать данные демо в хранилище браузера.');
  }

  function user(data = read()) {
    const id = session?.getItem(KEY);
    if (id === ADMIN) return { login: 'Демо-администратор', admin: true };
    const account = data.accounts.find(a => a.salt === id);
    return account ? { login: account.login, admin: false } : null;
  }

  function findAccount(data, login) {
    return data.accounts.find(a => a.login.toLowerCase() === login.toLowerCase());
  }

  async function register(login, password) {
    if (!local || !session) throw new Error(unavailable);
    credentials(login, password);
    const salt = crypto.randomUUID();
    const hash = await derive(password, salt);
    return exclusive(() => {
      const data = structuredClone(read());
      if (findAccount(data, login)) throw new Error('Этот логин уже занят. Войдите или выберите другой.');
      data.accounts.push({ login, salt, hash });
      const previous = session.getItem(KEY);
      persist(session, salt);
      try {
        persist(local, JSON.stringify(data));
      } catch (error) {
        persist(session, previous);
        throw error;
      }
      return user(data);
    });
  }

  async function login(login, password) {
    if (!local || !session) throw new Error(unavailable);
    credentials(login, password);
    const account = findAccount(read(), login);
    if (!account || await derive(password, account.salt) !== account.hash) throw new Error('Неверный логин или пароль.');
    persist(session, account.salt);
    return user();
  }

  function demoAdmin() {
    persist(session, ADMIN);
    return user();
  }

  function list() {
    const data = read();
    return rules.list({ bookings: structuredClone(data.bookings) }, user(data));
  }

  function listings() {
    const data = read();
    return structuredClone(rules.listings(data, user(data)));
  }

  function commit(operation, ...args) {
    return exclusive(() => {
      const data = structuredClone(read());
      const result = operation(data, user(data), ...args);
      persist(local, JSON.stringify(data));
      return result;
    });
  }

  function refresh() {
    return exclusive(() => {
      const { bookings, ...rest } = read();
      const data = { ...rest, bookings: structuredClone(bookings) };
      if (rules.refresh(data)) persist(local, JSON.stringify(data));
    });
  }

  return {
    user: () => user(), register, login, demoAdmin, logout: () => persist(session, null), refresh, list, listings,
    available: (id, start, end) => rules.available(read(), id, start, end),
    book: (home, input) => commit(rules.book, home?.id, { ...input, expectedPrice: home?.price }),
    change: (id, action) => commit(rules.change, id, action),
    save: home => commit(rules.save, home),
    move: (id, delta) => commit(rules.move, id, delta)
  };
}

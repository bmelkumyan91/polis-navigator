/* OSAGO v4: test choice recorded server-side before mounting partner content. */
(function () {
  'use strict';
  const gate = document.querySelector('[data-widget-gate="osago"]');
  const settings = document.querySelector('[data-widget-settings]');
  if (!gate || !settings) return;
  const version = 'test-v4';
  const prompt = gate.querySelector('[data-widget-prompt]');
  const choice = gate.querySelector('[data-widget-choice]');
  const template = gate.querySelector('[data-widget-template]');
  const mount = gate.querySelector('[data-widget-mount]');
  const status = gate.querySelector('[data-widget-status]');
  const stop = settings.querySelector('[data-widget-stop]');
  let active = false, busy = false, generation = 0;
  async function request(action) {
    const resp = await fetch('/api/consent/' + (action ? 'choice' : 'state'), {
      cache: 'no-store', credentials: 'same-origin',
      ...(action ? {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, version})} : {})
    });
    if (!resp.ok) throw Error('journal');
    const result = await resp.json();
    if (result.version !== version || typeof result.allowed !== 'boolean') throw Error('version');
    return result.allowed;
  }
  function activate(manual) {
    if (active) return;
    const frame = template.content.querySelector('iframe').cloneNode(true);
    const src = frame.dataset.src;
    if (!src) throw Error('frame');
    active = true;
    choice.disabled = true;
    status.textContent = '';
    prompt.hidden = true;
    settings.hidden = false;
    frame.removeAttribute('data-src');
    frame.src = src;
    mount.appendChild(frame);
    const provider = document.createElement('script');
    provider.src = 'https://b2c.pampadu.ru/ppdw.js';
    provider.addEventListener('error', function () {
      frame.remove(); provider.remove();
      status.textContent = 'Не удалось загрузить калькулятор. Отключите подключение и повторите попытку.';
    });
    document.body.appendChild(provider);
    if (manual) mount.focus();
  }
  async function refresh() {
    if (busy) return;
    const id = ++generation;
    choice.disabled = true;
    try {
      const allowed = await request();
      if (id !== generation) return;
      if (!allowed && active) { window.location.reload(); return; }
      if (allowed) activate(false);
      else { choice.checked = false; choice.disabled = false; status.textContent = ''; }
    } catch (_) {
      if (id !== generation) return;
      if (active) {
        mount.replaceChildren();
        status.textContent = 'Связь с журналом потеряна. Перезагрузите страницу.';
        return;
      }
      status.textContent = 'Локальный журнал недоступен. Калькулятор не подключён.';
    }
  }
  choice.addEventListener('change', async function () {
    if (!choice.checked || busy) return;
    busy = true; ++generation; choice.disabled = true;
    try {
      if (!await request('grant')) throw Error('grant');
      activate(true);
    } catch (_) {
      choice.checked = false; choice.disabled = false;
      status.textContent = 'Не удалось подтвердить выбор. Повторите попытку.';
    } finally { busy = false; }
  });
  stop.addEventListener('click', async function () {
    if (busy) return;
    busy = true; ++generation; stop.disabled = true;
    mount.replaceChildren(); // stop iframe immediately
    try {
      if (await request('revoke')) throw Error('revoke');
      window.location.reload();
    } catch (_) {
      status.textContent = 'Калькулятор отключён, но журнал не подтвердил отзыв. Повторите попытку.';
      stop.disabled = false;
    } finally { busy = false; }
  });
  window.addEventListener('pageshow', function (event) { if (event.persisted) refresh(); });
  window.addEventListener('focus', refresh);
  refresh();
})();

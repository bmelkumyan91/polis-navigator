/* Loopback test only: scoped server-recorded connection choice, not legal consent. */
(function () {
  'use strict';
  const providers = {
    banking: 'https://ppdu.ru/ppdw.js',
    osago: 'https://b2c.pampadu.ru/ppdw.js',
    ipoteka: 'https://ipoteka.pampadu.ru/app/ppdw.js'
  };
  const gate = document.querySelector('[data-widget-gate]');
  if (!gate) return;
  const kind = gate.dataset.widgetGate;
  const scope = kind === 'banking' ? gate.dataset.widgetScope : kind;
  const providerUrl = providers[kind];
  if (!providerUrl || !['osago','ipoteka','debit','credit','deposits','loans','mixed-catalog'].includes(scope)) return;
  const choice = gate.querySelector('[data-widget-choice]');
  const label = gate.querySelector('[data-widget-choice-text]');
  const details = gate.querySelector('[data-widget-details]');
  const prompt = gate.querySelector('[data-widget-prompt]');
  const mount = gate.querySelector('[data-widget-mount]');
  const status = gate.querySelector('[data-widget-status]');
  const template = gate.querySelector('[data-widget-template]');
  const settings = document.querySelector('[data-widget-settings]');
  const stop = (settings || gate).querySelector('[data-widget-stop]');
  let active = false, busy = false, revoking = false, terms = null, frame, provider;
  function showError(message) { status.textContent = message; }
  async function request(action) {
    const options = {cache:'no-store', credentials:'same-origin'};
    let url = '/api/consent/state?scope=' + encodeURIComponent(scope);
    if (action) {
      if (!terms) throw Error('terms');
      url = '/api/consent/choice';
      Object.assign(options, {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action, scope, version:terms.version, text_hash:terms.text_hash})});
    }
    const response = await fetch(url, options);
    if (!response.ok) throw Error('journal');
    const value = await response.json();
    if (value.scope !== scope || value.version !== 'test-v5' ||
        typeof value.allowed !== 'boolean' || typeof value.label !== 'string' ||
        typeof value.details !== 'string' || !/^[a-f0-9]{64}$/.test(value.text_hash)) throw Error('terms');
    if (action && value.text_hash !== terms.text_hash) throw Error('terms changed');
    return value;
  }
  function locked(fn) {
    return navigator.locks ? navigator.locks.request('plusom-test-v5-session', fn) : fn();
  }
  function removeWidget() {
    if (frame) frame.remove();
    if (provider) provider.remove();
  }
  function activate(manual) {
    if (active || revoking) return;
    frame = template.content.querySelector('iframe').cloneNode(true);
    const src = frame.dataset.src;
    if (!src) throw Error('frame');
    active = true;
    status.textContent = '';
    choice.disabled = true;
    prompt.hidden = true;
    if (settings) settings.hidden = false;
    else stop.hidden = false;
    frame.removeAttribute('data-src');
    frame.src = src;
    mount.appendChild(frame);
    provider = document.createElement('script');
    provider.src = providerUrl;
    provider.addEventListener('error', function () {
      removeWidget();
      showError('Не удалось загрузить инструмент. Отключите его и повторите попытку.');
    });
    document.body.appendChild(provider);
    if (manual) (settings ? mount : stop).focus();
  }
  async function refresh() {
    if (busy || revoking) return;
    busy = true;
    choice.disabled = true;
    try {
      const result = await locked(() => request());
      terms = result;
      label.textContent = result.label;
      details.textContent = result.details;
      if (active && !result.allowed) {
        removeWidget();
        window.location.reload();
        return;
      }
      if (result.allowed) activate(false);
      else { choice.checked = false; choice.disabled = false; status.textContent = ''; }
    } catch (_) {
      if (active) {
        removeWidget();
        // A loaded partner script may remain running until the document is unloaded.
        window.location.reload();
        return;
      }
      choice.checked = false;
      showError('Журнал недоступен. Инструмент не подключён. Обновите страницу.');
    } finally { busy = false; }
  }
  choice.checked = false;
  choice.disabled = true;
  choice.addEventListener('change', async function () {
    if (!choice.checked || busy || !terms) return;
    busy = true;
    choice.disabled = true;
    try {
      const result = await locked(() => request('grant'));
      if (!result.allowed) throw Error('grant');
      activate(true);
    } catch (_) {
      choice.checked = false;
      choice.disabled = false;
      showError('Не удалось подтвердить выбор. Повторите попытку.');
    } finally { busy = false; }
  });
  stop.addEventListener('click', async function () {
    if (busy) return;
    busy = true;
    revoking = true;
    stop.disabled = true;
    removeWidget();
    try {
      const result = await locked(() => request('revoke'));
      if (result.allowed) throw Error('revoke');
      window.location.reload();
    } catch (_) {
      showError('Инструмент отключён, но журнал не подтвердил отзыв. Повторите отключение.');
      stop.disabled = false;
    } finally { busy = false; }
  });
  window.addEventListener('pageshow', function (event) { if (event.persisted) refresh(); });
  window.addEventListener('focus', refresh);
  window.setInterval(function () { if (active) refresh(); }, 15000);
  refresh();
})();

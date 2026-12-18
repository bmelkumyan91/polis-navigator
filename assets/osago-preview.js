/* OSAGO-only facade. Test connection choice, not legal consent or evidence. */
(function () {
  'use strict';
  const gate = document.querySelector('[data-widget-gate="osago"]');
  const settings = document.querySelector('[data-widget-settings]');
  if (!gate || !settings) return;
  const key = 'plusom:widget-test:v3:osago';
  const prompt = gate.querySelector('[data-widget-prompt]');
  const choice = gate.querySelector('[data-widget-choice]');
  const template = gate.querySelector('[data-widget-template]');
  const mount = gate.querySelector('[data-widget-mount]');
  const status = gate.querySelector('[data-widget-status]');
  let activated = false;
  function remembered() {
    try { return sessionStorage.getItem(key) === 'allowed'; } catch (_) { return false; }
  }
  function forget() {
    try { sessionStorage.removeItem(key); } catch (_) {}
  }
  function activate(manual) {
    if (activated) return;
    const frame = template.content.querySelector('iframe').cloneNode(true);
    const src = frame.dataset.src;
    if (!src) {
      choice.checked = false;
      status.textContent = 'Не удалось подготовить калькулятор.';
      return;
    }
    if (manual) {
      try { sessionStorage.setItem(key, 'allowed'); } catch (_) {}
    }
    activated = true;
    status.textContent = '';
    choice.disabled = true;
    prompt.hidden = true;
    settings.hidden = false;
    frame.removeAttribute('data-src');
    frame.src = src;
    mount.appendChild(frame);
    const provider = document.createElement('script');
    provider.src = 'https://b2c.pampadu.ru/ppdw.js';
    provider.addEventListener('error', function () {
      forget();
      frame.remove();
      provider.remove();
      activated = false;
      choice.checked = false;
      choice.disabled = false;
      prompt.hidden = false;
      settings.hidden = true;
      status.textContent = 'Не удалось загрузить калькулятор. Попробуйте установить галочку ещё раз.';
      if (manual) choice.focus();
    });
    document.body.appendChild(provider);
    if (manual) mount.focus();
  }
  choice.checked = false;
  choice.disabled = false;
  choice.addEventListener('change', function () {
    if (choice.checked) activate(true);
  });
  settings.querySelector('[data-widget-stop]').addEventListener('click', function () {
    forget();
    window.location.reload();
  });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted && remembered() !== activated) window.location.reload();
  });
  if (remembered()) activate(false);
})();

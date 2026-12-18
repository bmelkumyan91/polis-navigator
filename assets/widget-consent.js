/* Test-only connection choice, not a legally approved consent or evidence log. */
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
  const scriptUrl = providers[kind];
  const scope = kind === 'banking' ? gate.dataset.widgetScope : kind;
  if (!scriptUrl || !['banking', 'mixed-catalog', 'osago', 'ipoteka'].includes(scope)) return;
  const key = 'plusom:widget-test:v2:' + scope;
  const template = gate.querySelector('[data-widget-template]');
  const mount = gate.querySelector('[data-widget-mount]');
  const prompt = gate.querySelector('[data-widget-prompt]');
  const status = gate.querySelector('[data-widget-status]');
  const allow = gate.querySelector('[data-widget-allow]');
  const choice = gate.querySelector('[data-widget-choice]');
  const stop = gate.querySelector('[data-widget-stop]');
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
    if (!src) { status.textContent = 'Не удалось подготовить виджет.'; return; }
    if (manual) {
      try { sessionStorage.setItem(key, 'allowed'); } catch (_) {}
    }
    activated = true;
    frame.removeAttribute('data-src');
    frame.src = src;
    mount.appendChild(frame);
    prompt.hidden = true;
    stop.hidden = false;
    const provider = document.createElement('script');
    provider.src = scriptUrl;
    provider.addEventListener('error', function () {
      forget();
      prompt.hidden = false;
      allow.disabled = true;
      status.textContent = 'Не удалось загрузить скрипт Pampadu. Отключите инструмент и попробуйте снова.';
    });
    document.body.appendChild(provider);
    if (manual) stop.focus();
  }

  choice.checked = false;
  allow.disabled = true;
  choice.addEventListener('change', function () { allow.disabled = !choice.checked || activated; });
  gate.querySelector('[data-widget-deny]').addEventListener('click', function () {
    forget();
    if (activated) { window.location.reload(); return; }
    choice.checked = false;
    allow.disabled = true;
    status.textContent = 'Инструмент не подключён. Вы можете продолжить просмотр сайта.';
  });
  allow.addEventListener('click', function () { if (choice.checked) activate(true); });
  stop.addEventListener('click', function () { forget(); window.location.reload(); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted && remembered() !== activated) window.location.reload();
  });
  if (remembered()) activate(false);
})();

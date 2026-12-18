/* Test-only activation. This is not the approved legal consent or evidence log. */
(function () {
  'use strict';
  const providers = {
    banking: 'https://ppdu.ru/ppdw.js',
    osago: 'https://b2c.pampadu.ru/ppdw.js',
    ipoteka: 'https://ipoteka.pampadu.ru/app/ppdw.js'
  };
  const gate = document.querySelector('[data-widget-gate]');
  if (!gate) return;
  const scriptUrl = providers[gate.dataset.widgetGate];
  if (!scriptUrl) return;
  const template = gate.querySelector('[data-widget-template]');
  const mount = gate.querySelector('[data-widget-mount]');
  const prompt = gate.querySelector('[data-widget-prompt]');
  const status = gate.querySelector('[data-widget-status]');
  const allow = gate.querySelector('[data-widget-allow]');
  const stop = gate.querySelector('[data-widget-stop]');
  let activated = false;

  gate.querySelector('[data-widget-deny]').addEventListener('click', function () {
    status.textContent = 'Виджет не загружен. Вы можете изменить выбор.';
  });

  allow.addEventListener('click', function () {
    if (activated) return;
    const frame = template.content.querySelector('iframe').cloneNode(true);
    const src = frame.dataset.src;
    if (!src) { status.textContent = 'Не удалось подготовить виджет.'; return; }
    activated = true;
    frame.removeAttribute('data-src');
    frame.src = src;
    mount.appendChild(frame);
    prompt.hidden = true;
    stop.hidden = false;
    const provider = document.createElement('script');
    provider.src = scriptUrl;
    provider.addEventListener('error', function () {
      prompt.hidden = false;
      allow.disabled = true;
      status.textContent = 'Не удалось загрузить скрипт Pampadu. Отключите виджет и попробуйте снова.';
    });
    document.body.appendChild(provider);
    stop.focus();
  });
  // A new document removes the iframe AND all provider scripts. No authorization is persisted.
  stop.addEventListener('click', function () { window.location.reload(); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted && activated) window.location.reload();
  });
})();

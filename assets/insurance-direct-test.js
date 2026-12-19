/* Local-only automatic insurance preview. Not a production consent solution. */
(function () {
  'use strict';
  const box = document.querySelector('[data-insurance-widget]');
  if (!box) return;
  const providers = {
    osago: 'https://b2c.pampadu.ru/ppdw.js',
    ipoteka: 'https://ipoteka.pampadu.ru/app/ppdw.js',
    property: 'https://ppdu.ru/ppdw.js',
    travel: 'https://ppdu.ru/ppdw.js'
  };
  const status = box.querySelector('[data-insurance-status]');
  const mount = box.querySelector('[data-insurance-mount]');
  const template = box.querySelector('[data-insurance-template]');
  if (window.location.hostname !== '127.0.0.1') {
    status.textContent = 'Партнёрский инструмент временно недоступен.';
    return;
  }
  const providerUrl = providers[box.dataset.insuranceWidget];
  if (!providerUrl || !mount || !template || !status) return;
  const frame = template.content.querySelector('iframe').cloneNode(true);
  const src = frame.dataset.src;
  if (!src) return;
  frame.removeAttribute('data-src');
  frame.src = src;
  mount.appendChild(frame);
  const provider = document.createElement('script');
  provider.src = providerUrl;
  provider.addEventListener('error', function () {
    status.textContent = 'Не удалось загрузить партнёрский инструмент. Обновите страницу.';
  });
  document.body.appendChild(provider);
})();

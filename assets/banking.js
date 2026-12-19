(function () {
  'use strict';
  // Only these predefined provider catalog URLs may be loaded.
  const catalogs = {
  "debit": {
    "label": "Дебетовые карты",
    "lead": "Доступные дебетовые карты банков и их условия оформления.",
    "url": "https://ppdu.ru/ab340438-47a2-4579-8085-60405ba42f86"
  },
  "credit": {
    "label": "Кредитные карты",
    "lead": "Доступные кредитные карты банков, условия и льготные периоды.",
    "url": "https://ppdu.ru/7f9b3bc4-096d-46e3-9144-e3976271256e"
  },
  "deposits": {
    "label": "Вклады",
    "lead": "Доступные банковские вклады, ставки и сроки размещения.",
    "url": "https://ppdu.ru/76c05e43-1d71-4447-90d1-dac0d9e2ce15"
  },
  "loans": {
    "label": "Кредиты",
    "lead": "Доступные предложения по потребительским кредитам и условия оформления.",
    "url": "https://ppdu.ru/f0f797de-4ec3-4639-9b88-906cd44a15d4"
  }
};
  const generalUrl = 'https://ppdu.ru/93071b80-335d-4a1b-9179-44a03b2a7172';
  const requested = new URLSearchParams(window.location.search).get('category');
  const selected = Object.prototype.hasOwnProperty.call(catalogs, requested) ? requested : 'all';
  const riskNotice = document.querySelector('[data-credit-risk-notice]');
  if (riskNotice) riskNotice.hidden = !['all', 'credit', 'loans'].includes(selected);
  const template = document.querySelector('[data-bank-widget-template]');
  const mount = document.querySelector('[data-bank-widget-mount]');
  const status = document.querySelector('[data-bank-widget-status]');
  if (!template || !mount || !status) return;
  const frame = template.content.querySelector('#ppdwiOffer').cloneNode(true);
  // Explicit local-only experiment: never enable automatic third-party requests on public deployment.
  if (window.location.hostname !== '127.0.0.1') {
    status.textContent = 'Витрина временно недоступна.';
    return;
  }
  const catalog = catalogs[selected];
  if (catalog) {
    document.title = catalog.label + ' | Плюсом';
    document.querySelector('.pagehero h1').textContent = catalog.label;
    document.querySelector('.pagehero .lead').textContent = catalog.lead;
    frame.title = catalog.label + ' — предложения Pampadu';
    frame.style.removeProperty('min-height');
    frame.removeAttribute('loading');
  }
  document.querySelectorAll('[data-bank-category]').forEach(function (link) {
    if (link.getAttribute('data-bank-category') === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  // Only the preconfigured partner URLs are used; no consent API for read-only catalog testing.
  frame.src = catalog ? catalog.url : generalUrl;
  mount.appendChild(frame);
  const provider = document.createElement('script');
  provider.src = 'https://ppdu.ru/ppdw.js';
  provider.addEventListener('error', function () {
    status.textContent = 'Не удалось загрузить инструмент. Обновите страницу.';
  });
  document.body.appendChild(provider);
})();


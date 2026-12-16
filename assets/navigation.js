(function () {
  'use strict';
  const menus = Array.from(document.querySelectorAll('.nav-menu'));
  menus.forEach(menu => {
    const summary = menu.querySelector('summary');
    summary.setAttribute('aria-expanded', String(menu.open));
    menu.addEventListener('toggle', () => {
      summary.setAttribute('aria-expanded', String(menu.open));
      if (menu.open) menus.forEach(other => { if (other !== menu) other.open = false; });
    });
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) { menu.open = false; summary.focus(); }
    });
  });
  document.addEventListener('click', event => {
    menus.forEach(menu => { if (!menu.contains(event.target)) menu.open = false; });
  });

  // A scroll shortcut adds no value when both main product cards fit on screen.
  const productShortcut = document.querySelector('.hero-copy a[href="#products"]');
  const products = document.getElementById('products');
  if (productShortcut && products) {
    let frame = 0;
    function updateProductShortcut() {
      productShortcut.style.removeProperty('display');
      const productBottom = products.getBoundingClientRect().bottom + window.scrollY;
      if (productBottom <= window.innerHeight && document.activeElement !== productShortcut) {
        productShortcut.style.display = 'none';
      }
    }
    function scheduleShortcutUpdate() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateProductShortcut);
    }
    updateProductShortcut();
    window.addEventListener('resize', scheduleShortcutUpdate);
    window.addEventListener('load', scheduleShortcutUpdate);
    window.addEventListener('pageshow', scheduleShortcutUpdate);
    productShortcut.addEventListener('blur', scheduleShortcutUpdate);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleShortcutUpdate);
    }
  }
})();

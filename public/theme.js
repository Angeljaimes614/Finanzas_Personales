/**
 * Toggle de tema light/dark + helpers de toast.
 * El attribute data-theme se setea ANTES de render (en un <script> inline del <head>) para evitar FOUC;
 * este script añade el botón visible.
 */
(() => {
  const STORAGE_KEY = 'finanzas-theme';

  function getTheme() {
    return document.documentElement.dataset.theme || 'dark';
  }
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem(STORAGE_KEY, t);
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: t } }));
  }
  function toggleTheme() {
    setTheme(getTheme() === 'dark' ? 'light' : 'dark');
    updateButtons();
  }
  function iconFor(t) {
    return t === 'dark' ? '🌙' : '☀️';
  }
  function updateButtons() {
    const t = getTheme();
    document.querySelectorAll('.theme-toggle').forEach((b) => {
      b.textContent = iconFor(t);
      b.title = `Tema actual: ${t}. Cambiar a ${t === 'dark' ? 'claro' : 'oscuro'}`;
    });
  }

  function makeButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-toggle';
    btn.onclick = toggleTheme;
    return btn;
  }

  function attach() {
    // 1) Si hay un <nav class="nav">, añado al final
    const navs = document.querySelectorAll('nav.nav, .nav');
    if (navs.length > 0) {
      navs.forEach((nav) => {
        const btn = makeButton();
        btn.style.marginLeft = '8px';
        nav.appendChild(btn);
      });
    } else {
      // 2) Si no, lo fijo flotante arriba a la derecha
      const btn = makeButton();
      btn.classList.add('fixed');
      document.body.appendChild(btn);
    }
    updateButtons();
  }

  function toast(message, opts = {}) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${opts.tone || 'info'}`;
    el.innerHTML = `
      ${opts.title ? `<div class="t-title">${opts.title}</div>` : ''}
      <div class="t-body">${message}</div>
    `;
    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.2s, transform 0.2s';
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      setTimeout(() => el.remove(), 220);
    }, opts.duration || 3500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach);
  } else {
    attach();
  }

  window.finanzasTheme = { get: getTheme, set: setTheme, toggle: toggleTheme, toast };
})();

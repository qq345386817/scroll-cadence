(() => {
  'use strict';

  // Algebraic Cubic-Bezier solver (gre/bezier-easing Cardano method)
  function bezierEasing(mX1, mY1, mX2, mY2) {
    if (mX1 === mY1 && mX2 === mY2) return x => (x <= 0 ? 0 : x >= 1 ? 1 : x);
    const a = (3 * mX1 - 3 * mX2 + 1) / 2, b = mX2 - 2 * mX1, c = mX1;
    const ay = 3 * mY1 - 3 * mY2 + 1, by = 3 * (mY2 - 2 * mY1), cy = 3 * mY1;
    const x2t = x => {
      const j = 1 / Math.max(c, Math.sqrt(x)), k = x * j, l = k * j, s = c * j, q = b * l;
      const m = s * s + q, h = -s * (s * s + 1.5 * q) - a * k * l, D = h * h - m * m * m;
      let v;
      if (!m || D > 1e-12 * h * h) {
        const U = -Math.cbrt(h < 0 ? h - Math.sqrt(D) : h + Math.sqrt(D));
        v = U + m / U || 0;
      } else {
        const r = Math.sqrt(m);
        v = 2 * r * Math.cos(Math.acos(Math.max(-1, Math.min(1, -h / (m * r)))) / 3);
      }
      return Math.min(1, k / (v + s));
    };
    return x => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      const t = x2t(x);
      return ((ay * t + by) * t + cy) * t;
    };
  }
  const easeOutQuart = bezierEasing(0.22, 1, 0.36, 1);
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Language switcher preserving current route & hash
  for (const select of document.querySelectorAll('[data-language]')) {
    select.addEventListener('change', () => location.assign(select.value + location.hash));
  }

  // Platform-preferred primary hero CTA ordering
  const actions = document.querySelector('.hero-actions');
  const preferred = actions?.querySelector(`[data-platform="${document.documentElement.dataset.preferredPlatform}"]`);
  if (preferred) actions.prepend(preferred);

  // Magic UI style SHA-256 copy button with spring icon swap
  for (const btn of document.querySelectorAll('.copy-hash')) {
    let timer;
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copy || '';
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.cssText = 'position:fixed;opacity:0';
        document.body.append(ta);
        ta.select();
        try { document.execCommand('copy'); } catch {}
        ta.remove();
      }
      btn.dataset.copied = 'true';
      clearTimeout(timer);
      timer = setTimeout(() => { delete btn.dataset.copied; }, 1800);
    });
  }

  if (reducedMotion()) return;

  // React Bits style crisp word-stagger hero headline entrance (preserves h1.innerText & Arabic shaping)
  const heroTitle = document.querySelector('.home .intro h1');
  if (heroTitle && heroTitle.childNodes.length === 1 && heroTitle.firstChild.nodeType === Node.TEXT_NODE) {
    const raw = heroTitle.textContent;
    const lang = document.documentElement.lang || 'en-US';
    const parts = typeof Intl !== 'undefined' && Intl.Segmenter
      ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(raw)].map(s => s.segment)
      : raw.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    let idx = 0;
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        frag.append(document.createTextNode(part));
      } else {
        const span = document.createElement('span');
        span.className = 'sc-word';
        span.style.setProperty('--wi', String(idx++));
        span.textContent = part;
        frag.append(span);
      }
    }
    heroTitle.replaceChildren(frag);
  }

  // Smooth Bézier-eased scroll for #demo navigation link
  const navDemo = document.querySelector('.nav-demo');
  if (navDemo) {
    navDemo.addEventListener('click', event => {
      const target = document.querySelector('#demo');
      if (!target) return;
      event.preventDefault();
      const startY = window.scrollY;
      const targetY = Math.max(0, target.getBoundingClientRect().top + startY - 12);
      const startTime = performance.now();
      const duration = 420;
      const step = now => {
        const p = Math.min(1, (now - startTime) / duration);
        window.scrollTo(0, startY + (targetY - startY) * easeOutQuart(p));
        if (p < 1) requestAnimationFrame(step);
        else target.focus({ preventScroll: true });
      };
      requestAnimationFrame(step);
    });
  }

  // Motion-style smooth WAAPI height disclosure for <details> so siblings glide smoothly
  for (const details of document.querySelectorAll('details')) {
    const summary = details.querySelector(':scope > summary');
    if (!summary) continue;
    let anim = null;
    summary.addEventListener('click', event => {
      if (reducedMotion()) return;
      event.preventDefault();
      if (anim) anim.cancel();
      const startHeight = details.offsetHeight;
      if (details.open) {
        const endHeight = summary.offsetHeight;
        details.style.overflow = 'hidden';
        anim = details.animate(
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => {
          details.open = false;
          details.style.overflow = '';
          anim = null;
        };
        anim.oncancel = () => { details.style.overflow = ''; anim = null; };
      } else {
        details.open = true;
        const endHeight = details.offsetHeight;
        details.style.overflow = 'hidden';
        anim = details.animate(
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => { details.style.overflow = ''; anim = null; };
        anim.oncancel = () => { details.style.overflow = ''; anim = null; };
      }
    });
  }
})();

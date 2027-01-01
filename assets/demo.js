(() => {
  'use strict';
  const area = document.querySelector('.reading');
  const reader = document.querySelector('.reader');
  const playback = document.querySelector('.playback');
  const messages = JSON.parse(document.querySelector('#translations').textContent);
  const t = (key, ...values) => (messages[key] ?? key).replace(/\{(\d+)\}/g, (_, index) => values[index]);
  globalThis.ScrollCadenceI18n = {t};
  const {speedAt, speedPosition} = ScrollCadenceCore;
  const speedLimit = 150;
  const number = new Intl.NumberFormat(document.documentElement.lang);
  const start = document.querySelector('#start');
  const stop = document.querySelector('#stop');
  const status = document.querySelector('.demo-status');
  const speed = document.querySelector('#speed');
  const speedOutput = document.querySelector('#speed-output');
  const interval = document.querySelector('#interval');
  const directions = document.querySelectorAll('[data-direction]');
  const modes = document.querySelectorAll('[data-mode]');
  const labels = { ready:'Ready', running:'Running', countdown:'Countdown', paused:'Paused', stopped:'Stopped', completed:'Completed', error:'Needs attention' };
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Algebraic Cubic-Bezier solver (gre/bezier-easing) for smooth paged progress glide
  function bezierEasing(mX1, mY1, mX2, mY2) {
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
    return x => (x <= 0 ? 0 : x >= 1 ? 1 : ((ay * x2t(x) + by) * x2t(x) + cy) * x2t(x));
  }
  const easeOutQuart = bezierEasing(0.22, 1, 0.36, 1);

  // NumberFlow single-digit WAAPI wheel: preserves exact textContent while rolling changed digits
  function renderNumberFlow(el, nextText, numericValue) {
    const prevVal = el.dataset.nfVal !== undefined ? Number(el.dataset.nfVal) : numericValue;
    const prevText = el.dataset.nfText ?? '';
    el.dataset.nfVal = String(numericValue);
    el.dataset.nfText = nextText;
    if (reducedMotion() || !prevText || prevText === nextText) {
      el.textContent = nextText;
      return;
    }
    const dir = numericValue >= prevVal ? 1 : -1;
    const prevDigits = prevText.match(/[\d\u0660-\u0669]/g) || [];
    const nextDigits = nextText.match(/[\d\u0660-\u0669]/g) || [];
    const frag = document.createDocumentFragment();
    let dIdx = 0;
    const offset = nextDigits.length - prevDigits.length;
    for (const seg of nextText.split(/([\d\u0660-\u0669]+)/)) {
      if (!seg) continue;
      if (/^[\d\u0660-\u0669]+$/.test(seg)) {
        const wrap = document.createElement('span');
        wrap.className = 'sc-numflow';
        wrap.dir = 'ltr';
        for (const ch of seg) {
          const prevCh = prevDigits[dIdx - offset];
          const span = document.createElement('span');
          span.className = 'sc-digit';
          span.textContent = ch;
          if (prevCh !== undefined && prevCh !== ch) {
            span.dataset.prev = prevCh;
            span.style.setProperty('--dir', String(dir));
            span.animate(
              [{ transform: `translateY(${dir * 100}%)` }, { transform: 'translateY(0)' }],
              { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
          }
          wrap.append(span);
          dIdx++;
        }
        frag.append(wrap);
      } else {
        frag.append(document.createTextNode(seg));
      }
    }
    el.replaceChildren(frag);
  }

  // Motion-style sliding active pill for .segmented and .direction
  const pillGroups = [...document.querySelectorAll('.segmented, .direction')].map(group => {
    const pill = document.createElement('span');
    pill.className = 'sc-pill';
    pill.setAttribute('aria-hidden', 'true');
    group.prepend(pill);
    return { group, pill };
  });
  function syncPills() {
    for (const { group, pill } of pillGroups) {
      const active = group.querySelector('button[aria-pressed="true"]');
      if (!active) continue;
      const gRect = group.getBoundingClientRect();
      const bRect = active.getBoundingClientRect();
      if (bRect.width <= 0) continue;
      pill.style.setProperty('--pill-x', `${bRect.left - gRect.left}px`);
      pill.style.setProperty('--pill-w', `${bRect.width}px`);
      pill.dataset.ready = 'true';
    }
  }
  const pillObserver = new ResizeObserver(syncPills);
  for (const { group } of pillGroups) pillObserver.observe(group);

  const engine = new ScrollCadenceCore.Engine({
    now: () => performance.now(), frame: callback => requestAnimationFrame(callback),
    cancelFrame: id => cancelAnimationFrame(id), setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: id => clearTimeout(id)
  }, ({state, reason}) => {
    status.dataset.state = state;
    reader.dataset.running = String(state === 'running');
    const message = state === 'ready' ? t(labels[state]) : reason;
    if (status.textContent !== message) status.textContent = message;
    const playing = state === 'running' || state === 'countdown';
    const nextStopDisabled = !playing && state !== 'paused';
    const oldWidth = !reducedMotion() && stop.disabled !== nextStopDisabled ? playback.offsetWidth : 0;
    start.dataset.playing = String(playing);
    start.textContent = t(playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Start');
    stop.disabled = nextStopDisabled;
    if (oldWidth > 0) {
      const newWidth = playback.offsetWidth;
      if (Math.abs(newWidth - oldWidth) > 2) {
        playback.animate(
          [{ width: `${oldWidth}px` }, { width: `${newWidth}px` }],
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    }
  });
  engine.setTarget({
    connected: () => area.isConnected,
    canScroll: direction => ['left','right'].includes(direction) ? area.scrollWidth > area.clientWidth : area.scrollHeight > area.clientHeight,
    viewport: horizontal => horizontal ? area.clientWidth : area.clientHeight,
    position: horizontal => horizontal ? area.scrollLeft : area.scrollTop,
    bounds: horizontal => {
      const max = horizontal ? area.scrollWidth - area.clientWidth : area.scrollHeight - area.clientHeight;
      return horizontal && getComputedStyle(area).direction === 'rtl' ? {min:-max,max:0} : {min:0,max};
    },
    step: () => 1 / Math.max(1, devicePixelRatio),
    move: (horizontal, delta) => area.scrollBy({ left: horizontal ? delta : 0, top: horizontal ? 0 : delta, behavior:'instant' })
  });
  let settings = { direction:'down', mode:'continuous', speed:40, interval:3, countdown:0, pageFraction:.9 };
  const meter = document.querySelector('.meter');
  let displayedProgress = 0, progressRaf = 0;
  function setProgress(target, smooth = false) {
    cancelAnimationFrame(progressRaf);
    if (!smooth || reducedMotion() || Math.abs(target - displayedProgress) < 0.002) {
      displayedProgress = target;
      meter.style.setProperty('--progress', target);
      return;
    }
    const from = displayedProgress, startTime = performance.now(), duration = 260;
    const tick = now => {
      const p = Math.min(1, (now - startTime) / duration);
      displayedProgress = from + (target - from) * easeOutQuart(p);
      meter.style.setProperty('--progress', displayedProgress);
      if (p < 1) progressRaf = requestAnimationFrame(tick);
    };
    progressRaf = requestAnimationFrame(tick);
  }
  function updateProgress() {
    const horizontal = ['left','right'].includes(settings.direction);
    const range = horizontal ? area.scrollWidth - area.clientWidth : area.scrollHeight - area.clientHeight;
    const position = horizontal ? Math.abs(area.scrollLeft) : area.scrollTop;
    const target = range > 0 ? Math.max(0, Math.min(1, position / range)) : 0;
    setProgress(target, settings.mode === 'paged' && Math.abs(target - displayedProgress) > 0.06);
  }
  area.addEventListener('scroll', updateProgress, {passive:true});
  new ResizeObserver(updateProgress).observe(area);
  function configure(patch, updateSlider = true) {
    settings = { ...settings, ...patch };
    engine.configure(settings);
    for (const b of directions) b.setAttribute('aria-pressed', String(b.dataset.direction === settings.direction));
    for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
    const paged = settings.mode === 'paged';
    interval.closest('label').hidden = !paged;
    document.querySelector('#speed-setting').hidden = paged;
    const pace = t('{0} CSS px / second', number.format(settings.speed));
    if (updateSlider) speed.value = speedPosition(settings.speed, speedLimit);
    speed.setAttribute('aria-valuetext', pace);
    renderNumberFlow(speedOutput, pace, settings.speed);
    document.querySelector('#slower').disabled = settings.speed <= 1;
    document.querySelector('#faster').disabled = settings.speed >= speedLimit;
    syncPills();
    updateProgress();
  }
  // Starting at an edge should allow a full pass in the selected direction.
  function rewindAtEdge() {
    const horizontal = ['left','right'].includes(settings.direction);
    const backwards = ['left','up'].includes(settings.direction);
    const max = horizontal ? area.scrollWidth - area.clientWidth : area.scrollHeight - area.clientHeight;
    const offset = horizontal ? area.scrollLeft : area.scrollTop;
    const rtl = horizontal && getComputedStyle(area).direction === 'rtl';
    const minOffset = rtl ? -max : 0;
    const maxOffset = rtl ? 0 : max;
    if (backwards ? offset <= minOffset + 1 : offset >= maxOffset - 1) {
      area.scrollTo({ [horizontal ? 'left' : 'top']: backwards ? maxOffset : minOffset, behavior:'instant' });
    }
  }
  configure({});
  for (const b of directions) b.addEventListener('click', () => {
    configure({direction:b.dataset.direction});
    rewindAtEdge();
  });
  for (const b of modes) b.addEventListener('click', () => configure({mode:b.dataset.mode}));
  speed.addEventListener('input', () => configure({speed:speedAt(speed.valueAsNumber, speedLimit)}, false));
  document.querySelector('#slower').addEventListener('click', () => configure({speed:settings.speed - 1}));
  document.querySelector('#faster').addEventListener('click', () => configure({speed:settings.speed + 1}));
  interval.addEventListener('change', () => {
    if (interval.validity.valid && Number.isFinite(interval.valueAsNumber)) configure({interval:interval.valueAsNumber});
    else interval.value = String(settings.interval);
  });
  start.addEventListener('click', () => {
    if (engine.state === 'running' || engine.state === 'countdown') return engine.pause();
    rewindAtEdge();
    if (engine.state === 'paused') engine.resume();
    else engine.start();
  });
  stop.addEventListener('click', () => engine.stop());
  function manualInteraction() {
    if (engine.state === 'running') engine.pause(t('Manual interaction; paused.'));
  }
  for (const name of ['wheel','touchmove']) area.addEventListener(name, manualInteraction, {passive:true});
  area.addEventListener('keydown', event => {
    if (['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','PageDown','PageUp','Home','End',' '].includes(event.key)) manualInteraction();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && engine.state === 'running') engine.pause();
  });
  window.addEventListener('pagehide', () => engine.stop());
})();

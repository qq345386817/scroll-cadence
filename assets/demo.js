(() => {
  'use strict';
  const area = document.querySelector('.reading');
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
  const interval = document.querySelector('#interval');
  const directions = document.querySelectorAll('[data-direction]');
  const modes = document.querySelectorAll('[data-mode]');
  const labels = { ready:'Ready', running:'Running', countdown:'Countdown', paused:'Paused', stopped:'Stopped', completed:'Completed', error:'Needs attention' };
  const engine = new ScrollCadenceCore.Engine({
    now: () => performance.now(), frame: callback => requestAnimationFrame(callback),
    cancelFrame: id => cancelAnimationFrame(id), setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: id => clearTimeout(id)
  }, ({state, reason}) => {
    status.dataset.state = state;
    const message = state === 'ready' ? t(labels[state]) : reason;
    if (status.textContent !== message) status.textContent = message;
    const playing = state === 'running' || state === 'countdown';
    start.dataset.playing = String(playing);
    start.textContent = t(playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Start');
    stop.disabled = !playing && state !== 'paused';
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
  function updateProgress() {
    const horizontal = ['left','right'].includes(settings.direction);
    const range = horizontal ? area.scrollWidth - area.clientWidth : area.scrollHeight - area.clientHeight;
    const position = horizontal ? Math.abs(area.scrollLeft) : area.scrollTop;
    meter.style.setProperty('--progress', range > 0 ? Math.max(0, Math.min(1, position / range)) : 0);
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
    document.querySelector('#speed-output').textContent = pace;
    document.querySelector('#slower').disabled = settings.speed <= 1;
    document.querySelector('#faster').disabled = settings.speed >= speedLimit;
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

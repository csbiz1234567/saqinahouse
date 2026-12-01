(() => {
  const dialog = document.querySelector('#arrival-film');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!['', '#', '#beauty', '#shop'].includes(location.hash) || reduced.matches ||
      navigator.connection?.saveData || !dialog.showModal) return;
  try {
    const replay = ['localhost', '127.0.0.1'].includes(location.hostname) &&
      new URLSearchParams(location.search).get('preview') === 'intro';
    if (!replay && sessionStorage.getItem('sqn-arrival-seen')) return;
    sessionStorage.setItem('sqn-arrival-seen', '1');
  } catch { /* Playback still works if session storage is unavailable. */ }

  const film = dialog.querySelector('video');
  const listeners = new AbortController();
  const options = {signal: listeners.signal};
  let watchdog;
  let fadeTimer;
  function close() {
    clearTimeout(watchdog);
    clearTimeout(fadeTimer);
    if (!dialog.open) return;
    listeners.abort();
    film.pause();
    dialog.close();
    document.documentElement.classList.remove('showing-arrival');
    window.dispatchEvent(new Event('arrivalclosed'));
  }
  function reveal() {
    if (fadeTimer || !dialog.open) return;
    clearTimeout(watchdog);
    dialog.classList.add('revealing');
    fadeTimer = setTimeout(close, 1000);
  }
  dialog.querySelector('button').addEventListener('click', close, options);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, options);
  function onFrame(time, frame) {
    if (!dialog.open) return;
    if (frame.mediaTime >= 3) reveal();
    else film.requestVideoFrameCallback(onFrame);
  }
  film.requestVideoFrameCallback?.(onFrame);
  film.addEventListener('timeupdate', () => { if (film.currentTime >= 3) reveal(); }, options);
  film.addEventListener('ended', close, options);
  film.addEventListener('error', close, options);
  window.addEventListener('hashchange', close, options);
  window.addEventListener('pagehide', close, options);
  reduced.addEventListener('change', close, options);
  dialog.showModal();
  document.documentElement.classList.add('showing-arrival');
  watchdog = setTimeout(close, 6500);
  film.src = '/lumiere-arrival.mp4';
  film.play().catch(close);
})();

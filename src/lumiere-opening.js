// Native page scroll drives a paused film. The still is visible while media loads.
const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
let preparedFilm;
export function warmFilm() {
  if (!motionAllowed()) return;
  preparedFilm = document.createElement('video');
  preparedFilm.muted = true;
  preparedFilm.playsInline = true;
  preparedFilm.setAttribute('aria-hidden', 'true');
  preparedFilm.preload = 'auto';
  preparedFilm.src = '/cell-repair-scroll.mp4';
}

class OilFeature extends HTMLElement {
  connectedCallback() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let video = this.querySelector('video');
    if (preparedFilm && motionAllowed()) {
      video.replaceWith(preparedFilm);
      video = preparedFilm;
      preparedFilm = null;
    }
    let useSheets = false, loadTimer;
    const canvas = this.querySelector('canvas');
    const context = canvas.getContext('2d');
    const sheets = new Map();
    let connected = true;
    let painted = -1;
    const loadSheet = index => {
      if (!sheets.has(index)) {
        const image = new Image();
        sheets.set(index,image);
        image.onload = update;
        image.src = '/oil-motion-' + index + '.webp';
      }
      return sheets.get(index);
    };

    let frame = 0;
    let visible = false;
    // Slow the current 1.5x animation by 30% (70% of its previous speed).
    const scrollDistance = 480 / (1.5 * 0.7);
    const draw = () => {
      frame = 0;
      const bounds = this.getBoundingClientRect();
      const start = Math.max(0, scrollY + bounds.top - innerHeight * .7);
      // Use one scroll distance and frame timeline across responsive layouts.
      const progress = Math.max(0, Math.min(1, (scrollY - start) / scrollDistance));
      const filmProgress = 3.5 * progress / (1 + 2.5 * progress);
      const index = Math.round(filmProgress * 71);
      if (useSheets && context) {
        const sheet = Math.floor(index / 12);
        const image = loadSheet(sheet);
        if (image.complete && image.naturalWidth && painted !== index) {
          const width = image.naturalWidth / 4, height = image.naturalHeight / 3;
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const tile = index % 12;
          context.drawImage(image, tile % 4 * width, Math.floor(tile / 4) * height, width, height, 0, 0, width, height);
          canvas.hidden = false;
          canvas.dataset.frame = index;
          painted = index;
          if (sheet < 5) loadSheet(sheet + 1);
        }
      } else {
        if (!video.hasAttribute('src')) {
          video.preload = 'auto';
          video.src = '/cell-repair-scroll.mp4';
        }
        if (video.readyState >= 2 && !video.seeking && Number.isFinite(video.duration)) {
          const target = (index / 71) * Math.max(0, video.duration - 1 / 30);
          if (Math.abs(video.currentTime - target) > .012) video.currentTime = target;
        }
      }
      this.style.setProperty('--art-shift', (progress * 36).toFixed(2) + 'px');
      this.style.setProperty('--copy-shift', (progress * 12).toFixed(2) + 'px');
      this.style.setProperty('--glow', (.18 + progress * .34).toFixed(3));
    };
    const update = () => {
      if (connected && visible && motionAllowed() && !frame) frame = requestAnimationFrame(draw);
    };
    const ready = () => {
      clearTimeout(loadTimer);
      useSheets = false;
      canvas.hidden = true;
      painted = -1;
      if (motionAllowed()) video.classList.add('ready');
      update();
    };
    const fallback = () => {
      if (!connected) return;
      video.classList.remove('ready');
      useSheets = true;
      update();
    };
    // Some iOS power-saving modes defer media loading until a user gesture.
    if (motionAllowed() && video.readyState < 2) loadTimer = setTimeout(fallback, 3500);
    const preference = () => {
      canvas.hidden = true;
      painted = -1;
      if (!motionAllowed()) video.classList.remove('ready');
      else if (video.readyState >= 2) ready();
      update();
    };

    video.addEventListener('loadeddata', ready);
    if (video.readyState >= 2) ready();
    video.addEventListener('seeked', update);
    video.addEventListener('error', fallback);
    const observe = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observe.observe(this);
    window.addEventListener('scroll', update, {passive:true});
    window.addEventListener('resize', update);
    reduced.addEventListener('change', preference);
    this.cleanup = () => {
      connected = false;
      clearTimeout(loadTimer);
      for (const image of sheets.values()) image.onload = null;
      video.removeEventListener('loadeddata', ready);
      video.removeEventListener('seeked', update);
      video.removeEventListener('error', fallback);
      video.removeAttribute('src');
      video.load();
      observe.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      reduced.removeEventListener('change', preference);
    };
  }
  disconnectedCallback() { this.cleanup?.(); }
}
customElements.define('oil-feature', OilFeature);

export function opening() {
  return `<oil-feature aria-labelledby="oil-feature-title" role="region">
    <div class="oil-art"><product-hover><span><img src="/cell-repair-editorial.webp" alt="SQN Cell Repair Oil in an amber bottle with a polished gold cap" width="1672" height="941" fetchpriority="high"><video muted playsinline preload="none" aria-hidden="true"></video><canvas hidden aria-hidden="true"></canvas></span></product-hover></div>
    <div class="oil-copy"><span>SQN Beauty Expert</span>
      <h1 id="oil-feature-title">Cell Repair <em>Oil</em></h1>
      <p>Face oil <i aria-hidden="true">/</i> 30 ml</p>
      <a class="oil-discover" href="#product/sqn-cell-repair">Discover the oil <span aria-hidden="true">↗</span></a>
      <a class="oil-browse" href="#category/oils">Shop face oils</a>
    </div>
  </oil-feature>`;
}

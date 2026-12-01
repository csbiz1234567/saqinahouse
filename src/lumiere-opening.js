// Native page scroll drives a paused film. The still is visible while media loads.
class OilFeature extends HTMLElement {
  connectedCallback() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const video = this.querySelector('video');
    const motionAllowed = () => !reduced.matches && !navigator.connection?.saveData;
    let frame = 0;
    let visible = false;
    const draw = () => {
      frame = 0;
      const bounds = this.getBoundingClientRect();
      const start = Math.max(0, scrollY + bounds.top - innerHeight * .7);
      const end = Math.max(start + 1, scrollY + bounds.bottom - innerHeight * .2);
      const progress = Math.max(0, Math.min(1, (scrollY - start) / (end - start)));
      if (!video.hasAttribute('src')) {
        video.preload = 'auto';
        video.src = '/cell-repair-scroll.mp4';
      }
      if (video.readyState >= 2 && !video.seeking && Number.isFinite(video.duration)) {
        const target = progress * Math.max(0, video.duration - 1 / 30);
        if (Math.abs(video.currentTime - target) > .012) video.currentTime = target;
      }
      this.style.setProperty('--art-shift', (progress * 36).toFixed(2) + 'px');
      this.style.setProperty('--copy-shift', (progress * 12).toFixed(2) + 'px');
      this.style.setProperty('--glow', (.18 + progress * .34).toFixed(3));
    };
    const update = () => {
      if (visible && motionAllowed() && !frame) frame = requestAnimationFrame(draw);
    };
    const ready = () => { if (motionAllowed()) video.classList.add('ready'); update(); };
    const fallback = () => video.classList.remove('ready');
    const preference = () => { if (!motionAllowed()) fallback(); else if (video.readyState >= 2) ready(); update(); };
    video.addEventListener('loadeddata', ready);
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
    <div class="oil-art"><product-hover><span><img src="/cell-repair-editorial.webp" alt="SQN Cell Repair Oil in an amber bottle with a polished gold cap" width="1672" height="941" fetchpriority="high"><video muted playsinline preload="none" aria-hidden="true"></video></span></product-hover></div>
    <div class="oil-copy"><span>SQN Beauty Expert</span>
      <h1 id="oil-feature-title">Cell Repair <em>Oil</em></h1>
      <p>Face oil <i aria-hidden="true">/</i> 30 ml</p>
      <a class="oil-discover" href="#product/sqn-cell-repair">Discover the oil <span aria-hidden="true">↗</span></a>
      <a class="oil-browse" href="#category/oils">Shop face oils</a>
    </div>
  </oil-feature>`;
}

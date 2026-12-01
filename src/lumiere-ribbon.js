// Eight consecutive frames per JPEG sheet. Decode around the current scroll position.
const width = 480, height = 1052, lastFrame = 120;
class LumiereRibbon extends HTMLElement {
  connectedCallback() {
    const canvas = this.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const stage = this.closest('.lumiere-stage');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const backdrop = this.querySelector('.ribbon-glow').getContext('2d');
    const cache = new Map();
    let frame = 0, goal = 0, previousTime = 0, raf = 0, active = false, disposed = false;
    function schedule() {
      if (!disposed && active && !raf && !document.documentElement.classList.contains('showing-arrival')) raf = requestAnimationFrame(draw);
    }
    function sheet(n) {
      if (!cache.has(n)) {
        const image = new Image();
        cache.set(n, image);
        image.src = '/lumiere-ribbon-' + String(n + 1).padStart(2, '0') + '.jpg';
        image.decode().then(schedule).catch(() => {});
      }
      return cache.get(n);
    }
    function paint(image, index, alpha) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, index % 4 * width, Math.floor(index % 8 / 4) * height, width, height, 0, 0, width, height);
    }
    function draw(now) {
      raf = 0;
      const dt = Math.min(50, previousTime ? now - previousTime : 16);
      previousTime = now;
      const delta = goal - frame;
      const step = Math.min(Math.abs(delta) * (1 - Math.exp(-dt / 85)), dt * .09);
      const next = Math.abs(delta) < .02 ? goal : frame + Math.sign(delta) * step;
      const low = Math.floor(next), high = Math.min(lastFrame, low + 1);
      const n = Math.floor(low / 8);
      const a = sheet(n), b = sheet(Math.floor(high / 8));
      if (n < 15) sheet(n + 1);
      if (n > 0) sheet(n - 1);
      for (const key of cache.keys()) if (Math.abs(key - n) > 1) cache.delete(key);
      if (!a.complete || !b.complete || !a.naturalWidth || !b.naturalWidth) return;
      paint(a,low,1);
      if (high !== low) paint(b,high,next-low);
      backdrop.drawImage(canvas,0,0,24,48);
      canvas.style.opacity = 1;
      frame = next;
      if (frame !== goal) schedule();
      else previousTime = 0;
    }
    function update() {
      const rect = stage.getBoundingClientRect();
      const top = rect.top + scrollY;
      const start = Math.max(0, top - innerHeight * .65);
      const end = Math.max(start + 1, top + rect.height - innerHeight * .62);
      goal = reduced.matches ? 0 : lastFrame * Math.max(0,Math.min(1,(scrollY-start)/(end-start)));
      schedule();
    }
    const watch = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      previousTime = 0;
      update();
    });
    watch.observe(this);
    window.addEventListener('scroll', update, {passive:true});
    window.addEventListener('arrivalclosed', update);
    window.addEventListener('resize', update);
    reduced.addEventListener('change', update);
    this.cleanup = () => {
      disposed = true;
      watch.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', update);
      window.removeEventListener('arrivalclosed', update);
      window.removeEventListener('resize', update);
      reduced.removeEventListener('change', update);
      cache.clear();
    };
  }
  disconnectedCallback() { this.cleanup?.(); }
}
customElements.define('lumiere-ribbon', LumiereRibbon);

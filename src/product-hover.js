// Measure the stationary host; only its inner surface tilts.
class ProductHover extends HTMLElement {
  connectedCallback() {
    const allowed = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const surface = this.firstElementChild;
    let frame = 0;
    let x = 0, y = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      this.removeAttribute('active');
      surface.style.removeProperty('--pitch');
      surface.style.removeProperty('--yaw');
    };
    const move = event => {
      if (!allowed.matches || event.pointerType !== 'mouse') return;
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = this.getBoundingClientRect();
        const axis = value => Math.max(-1, Math.min(1, value * 2 - 1));
        surface.style.setProperty('--pitch', -4 * axis((y - rect.top) / rect.height) + 'deg');
        surface.style.setProperty('--yaw', 4 * axis((x - rect.left) / rect.width) + 'deg');
        this.setAttribute('active', '');
      });
    };
    const controller = new AbortController();
    const options = {signal:controller.signal};
    for (const event of ['pointerenter','pointermove']) this.addEventListener(event, move, options);
    for (const event of ['pointerleave','pointercancel']) this.addEventListener(event, reset, options);
    allowed.addEventListener('change', reset, options);
    window.addEventListener('blur', reset, options);
    this.cleanup = () => { controller.abort(); reset(); };
  }
  disconnectedCallback() { this.cleanup?.(); }
}
customElements.define('product-hover', ProductHover);

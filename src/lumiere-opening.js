import './lumiere-ribbon.js';
class LumiereModel extends HTMLElement {
  async connectedCallback() {
    const instance = this.instance = Symbol();
    try {
      const {mountBottle} = await import('/lumiere-scene.js');
      if (this.instance !== instance || !this.isConnected) return;
      this.dispose = mountBottle(this);
      this.querySelector('img').hidden = true;
    } catch {
      this.closest('.lumiere-stage')?.querySelector('.scroll-cue')?.setAttribute('hidden', '');
    }
  }
  disconnectedCallback() { this.instance = null; this.dispose?.(); }
}
customElements.define('lumiere-model', LumiereModel);

const ribbon = `<lumiere-ribbon role="img" aria-label="SQN Lumière Face Oil surrounded by a translucent ribbon and its reflection">
  <canvas class="ribbon-frame" width="480" height="1052"></canvas><canvas class="ribbon-glow" width="24" height="48"></canvas>
</lumiere-ribbon>`;
const model = '<lumiere-model role="img" aria-label="3D model of the SQN Lumière bottle and dropper"><img src="/sqn-lumiere.jpg" alt=""></lumiere-model>';

class LumiereCampaign extends HTMLElement {
  connectedCallback() {
    const toggle = this.querySelector('.view-toggle');
    const slot = this.querySelector('.campaign-art');
    toggle.onclick = () => {
      const showModel = !!slot.querySelector('lumiere-ribbon');
      slot.innerHTML = showModel ? model : ribbon;
      toggle.textContent = showModel ? 'View ribbon reveal' : 'View 3D bottle';
      this.querySelector('.scroll-cue').textContent = showModel ? 'Scroll to lift the dropper ↓' : 'Scroll to explore ↓';
    };
  }
}
customElements.define('lumiere-campaign', LumiereCampaign);

export function opening() {
  return `<section class="lumiere-story" aria-labelledby="lumiere-title">
    <lumiere-campaign class="lumiere-stage">
      <div class="lumiere-copy"><span>SQN BEAUTY EXPERT</span>
        <h1 id="lumiere-title">Lumière<span>Face Oil</span></h1>
        <p>Botanical face oil · 30 ml</p>
        <a class="lumiere-link" href="#product/sqn-lumiere">Discover Lumière ↗</a>
        <a class="oils-link" href="#category/oils">Shop face oils</a>
        <small class="scroll-cue">Scroll to explore ↓</small>
        <button type="button" class="view-toggle">View 3D bottle</button>
      </div>
      <div class="campaign-art">${ribbon}</div>
    </lumiere-campaign>
  </section>`;
}

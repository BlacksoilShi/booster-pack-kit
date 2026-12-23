/**
 * <flat-card-2d> — Pure 2D Card Web Component (Zero WebGL, Zero Depth/Normal/Mask G-Buffer!)
 *
 * Designed for direct side-by-side comparison against 3D `<relight-card>`, and for teams
 * integrating the Booster Pack Kit with ordinary flat 2D PNG/JPG card artwork:
 *  - Composites plain 2D `albedo.png` + optional high-DPI vector TCG frame (`cardLayout.js`)
 *  - Pure CSS flat card back (`rotateY(180deg)`) & subtle flat 2D print-gloss hover sweep
 *  - Built-in 2D Graded Acrylic Slab (`GEM MT 10`) header & crisp frosted outer bezel
 */

const _imgCache2D = new Map();

function loadFlatImage(src) {
  if (!src) return Promise.resolve(null);
  if (_imgCache2D.has(src)) return _imgCache2D.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  _imgCache2D.set(src, p);
  return p;
}

const SHEET_CSS = /* css */ `
  :host {
    display: block;
    position: relative;
    width: 100%;
    height: 100%;
    perspective: 1100px;
    user-select: none;
  }
  .card-root {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1);
    border-radius: var(--relight-radius, 18px);
  }
  .card-root.instant {
    transition: none !important;
  }
  .card-root.face-down {
    transform: rotateY(180deg);
  }

  .face {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    overflow: hidden;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    background: #070910;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
  }
  .face.back {
    transform: rotateY(180deg);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .face.back img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .face.back.pixel-back {
    background:
      radial-gradient(circle at 50% 45%, rgba(74, 108, 232, 0.42), rgba(10, 14, 34, 0.98) 72%),
      repeating-linear-gradient(0deg, rgba(130, 180, 255, 0.08) 0 1px, transparent 1px 16px),
      repeating-linear-gradient(90deg, rgba(130, 180, 255, 0.08) 0 1px, transparent 1px 16px),
      #060916;
  }
  .face.back.pixel-back::after {
    content: "2D FLAT\\A BOOSTER";
    white-space: pre;
    text-align: center;
    font: 900 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 3px;
    color: rgba(164, 224, 255, 0.72);
    padding: 14px 18px;
    border: 1.5px solid rgba(132, 210, 255, 0.42);
    border-radius: 10px;
  }

  canvas.front-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  /* Pure 2D flat print-gloss sheen (zero 3D parallax, zero depth/normal relief) */
  .gloss-2d {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.24s ease;
    mix-blend-mode: screen;
    background: linear-gradient(
      125deg,
      transparent 28%,
      rgba(255, 248, 224, 0.24) 48%,
      rgba(255, 255, 255, 0.40) 50%,
      rgba(255, 240, 198, 0.16) 54%,
      transparent 72%
    );
    background-size: 240% 240%;
    background-position: var(--gx, 50%) var(--gy, 50%);
  }
  .card-root.r-SR .gloss-2d { opacity: 0.30; }
  .card-root.r-SSR .gloss-2d { opacity: 0.42; }
  .card-root.r-UR .gloss-2d { opacity: 0.48; }
  .card-root.r-SP .gloss-2d {
    opacity: 0.56;
    background: linear-gradient(
      125deg,
      transparent 22%,
      rgba(255, 242, 184, 0.28) 44%,
      rgba(255, 255, 255, 0.52) 50%,
      rgba(232, 210, 148, 0.24) 56%,
      transparent 78%
    );
    background-size: 240% 240%;
    background-position: var(--gx, 50%) var(--gy, 50%);
  }

  /* Subtle 2D flat-card badge indicator (barely there, ultra clean) */
  .flat-slab {
    position: absolute;
    inset: -12px;
    border-radius: 22px;
    pointer-events: none;
    display: none;
    flex-direction: column;
    padding: 10px 12px 12px;
    background: linear-gradient(155deg, rgba(255, 255, 255, 0.14), rgba(200, 216, 242, 0.02) 45%, rgba(255, 255, 255, 0.08));
    border: 2px solid rgba(255, 248, 228, 0.48);
    box-shadow:
      0 22px 54px rgba(0, 0, 0, 0.65),
      inset 0 1px 0 rgba(255, 255, 255, 0.60),
      inset 0 0 14px rgba(255, 255, 255, 0.08);
  }
  .card-root.graded .flat-slab {
    display: flex;
  }
  .slab-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 10px;
    border-radius: 8px;
    background: rgba(8, 10, 18, 0.90);
    border: 1px solid rgba(242, 206, 118, 0.65);
    color: #fff3cc;
    font: 700 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.6px;
  }
  .slab-score {
    padding: 2px 7px;
    border-radius: 5px;
    background: linear-gradient(135deg, #fff4c6, #e6b244);
    color: #181004;
    font-weight: 900;
  }
  .card-root.graded .face.front {
    inset: 44px 8px 8px 8px;
    border-radius: 12px;
  }
`;

export class FlatCard2D extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${SHEET_CSS}</style>
      <div class="card-root" id="root">
        <div class="face front">
          <canvas class="front-canvas" id="cv" width="1024" height="1536"></canvas>
          <div class="gloss-2d" id="gloss"></div>
        </div>
        <div class="face back" id="backFace">
          <img id="backImg" alt="card back" />
        </div>
        <div class="flat-slab" id="slab">
          <div class="slab-head">
            <span id="slabTitle">BLUE-EYES WHITE DRAGON</span>
            <span class="slab-score" id="slabScore">GEM MT 10</span>
          </div>
        </div>
      </div>
    `;

    this._root = shadow.getElementById('root');
    this._cv = shadow.getElementById('cv');
    this._ctx = this._cv.getContext('2d');
    this._gloss = shadow.getElementById('gloss');
    this._backFace = shadow.getElementById('backFace');
    this._backImg = shadow.getElementById('backImg');
    this._slabTitle = shadow.getElementById('slabTitle');
    this._slabScore = shadow.getElementById('slabScore');

    this._faceDown = false;
    this._graded = false;
    this._renderToken = 0;

    this.addEventListener('pointermove', (e) => {
      const r = this.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      const py = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      this._gloss.style.setProperty('--gx', `${(100 - px).toFixed(1)}%`);
      this._gloss.style.setProperty('--gy', `${(100 - py).toFixed(1)}%`);
    });
  }

  async renderCard(cardData, rarityId = 'SP', { overlayCanvas = null, isPixel = false, faceDown = false, graded = false } = {}) {
    const token = ++this._renderToken;
    this._root.classList.remove('r-R', 'r-SR', 'r-SSR', 'r-UR', 'r-SP');
    this._root.classList.add(`r-${rarityId}`);
    this.setGraded(graded, {
      title: cardData.enName || cardData.name,
      score: rarityId === 'SP' || rarityId === 'UR' ? 'GEM MT 10' : 'MINT+ 9.5',
    });

    if (isPixel) {
      this._backFace.classList.add('pixel-back');
      this._backImg.style.display = 'none';
    } else {
      this._backFace.classList.remove('pixel-back');
      this._backImg.style.display = 'block';
      if (cardData.backSrc) this._backImg.src = cardData.backSrc;
    }

    this.setFaceDown(faceDown, true);

    const img = await loadFlatImage(cardData.thumbSrc);
    if (token !== this._renderToken) return;

    const ctx = this._ctx;
    const w = this._cv.width;
    const h = this._cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070910';
    ctx.fillRect(0, 0, w, h);

    if (img && img.naturalWidth > 0) {
      // Aspect-cover flat 2D draw (zero parallax, zero distortion)
      const sc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * sc;
      const dh = img.naturalHeight * sc;
      ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    }

    if (overlayCanvas) {
      ctx.drawImage(overlayCanvas, 0, 0, w, h);
    }
  }

  setFaceDown(down, instant = false) {
    this._faceDown = Boolean(down);
    if (instant) {
      this._root.classList.add('instant');
      this._root.classList.toggle('face-down', this._faceDown);
      void this._root.offsetWidth;
      this._root.classList.remove('instant');
    } else {
      this._root.classList.toggle('face-down', this._faceDown);
    }
    this.dispatchEvent(new CustomEvent('facechange', { detail: { showingBack: this._faceDown } }));
  }

  flip() {
    this.setFaceDown(!this._faceDown, false);
  }

  setGraded(graded, { title = null, score = null } = {}) {
    this._graded = Boolean(graded);
    this._root.classList.toggle('graded', this._graded);
    if (title) this._slabTitle.textContent = title;
    if (score) this._slabScore.textContent = score;
  }

  setSheen(nx = 0, ny = 0) {
    const gx = Math.max(0, Math.min(100, 50 - nx * 42));
    const gy = Math.max(0, Math.min(100, 50 - ny * 42));
    this._gloss.style.setProperty('--gx', `${gx.toFixed(1)}%`);
    this._gloss.style.setProperty('--gy', `${gy.toFixed(1)}%`);
  }
}

if (!customElements.get('flat-card-2d')) {
  customElements.define('flat-card-2d', FlatCard2D);
}

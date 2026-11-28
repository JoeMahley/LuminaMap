/**
 * LuminaMap — Pro Painter Color Picker Popover (HSV Wheel + SV Square + HSV & sRGB Sliders + HEX)
 * Modeled after Krita/Blender/Painting Prep Studio color picker.
 * Zero external dependencies — attaches to any <input type="color"> element.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const to2 = (x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max < 1e-6 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

export function hsvToRgb(h, s, v) {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;
  let r1 = 0, g1 = 0, b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

let _singleton = null;

function createPopoverSingleton() {
  if (_singleton) return _singleton;

  const root = document.createElement('div');
  root.id = 'proColorPickerPopover';
  root.className = 'cp-popover';
  root.hidden = true;
  root.innerHTML = `
    <div class="cp-header">
      <span id="cpTitle" class="cp-title">Edit Color</span>
      <div class="cp-header-right">
        <div class="cp-compare" title="Original vs New color">
          <div id="cpOrigPreview"></div>
          <div id="cpNewPreview"></div>
        </div>
        <button type="button" id="cpCloseBtn" class="cp-icon-btn" title="Close">✕</button>
      </div>
    </div>

    <div class="cp-top-row">
      <div class="cp-canvas-box cp-wheel-wrap">
        <canvas id="cpWheelCanvas" width="154" height="154"></canvas>
        <div id="cpWheelCursor" class="cp-cursor"></div>
      </div>
      <div class="cp-canvas-box cp-sv-wrap">
        <canvas id="cpSvCanvas" width="154" height="154"></canvas>
        <div id="cpSvCursor" class="cp-cursor"></div>
      </div>
    </div>

    <div class="cp-bottom-grid">
      <div class="cp-col">
        <div class="cp-col-hdr"><span>HSV</span></div>
        <div class="cp-slider-line">
          <span class="cp-lbl">H</span>
          <div id="cpTrackH" class="cp-grad-track"><div id="cpThumbH" class="cp-grad-thumb"></div></div>
          <input id="cpNumH" type="number" min="0" max="360" step="1" class="cp-num-input" />
        </div>
        <div class="cp-slider-line">
          <span class="cp-lbl">S</span>
          <div id="cpTrackS" class="cp-grad-track"><div id="cpThumbS" class="cp-grad-thumb"></div></div>
          <input id="cpNumS" type="number" min="0" max="100" step="1" class="cp-num-input" />
        </div>
        <div class="cp-slider-line">
          <span class="cp-lbl">V</span>
          <div id="cpTrackV" class="cp-grad-track"><div id="cpThumbV" class="cp-grad-thumb"></div></div>
          <input id="cpNumV" type="number" min="0" max="100" step="1" class="cp-num-input" />
        </div>
        <div class="cp-tools-row">
          <div class="cp-tools-left">
            <button type="button" id="cpEyedropperBtn" class="cp-tool-btn" title="Sample screen color (Eyedropper)">💧</button>
            <button type="button" id="cpResetBtn" class="cp-tool-btn" title="Revert to original color">↶</button>
          </div>
          <button type="button" id="cpDoneBtn" class="tb-btn sm primary-btn">Done</button>
        </div>
      </div>

      <div class="cp-col">
        <div class="cp-col-hdr">
          <span>sRGB</span>
          <button type="button" id="cpCopyBtn" class="link-btn" title="Copy HEX">Copy</button>
        </div>
        <div class="cp-slider-line">
          <span class="cp-lbl">R</span>
          <div id="cpTrackR" class="cp-grad-track"><div id="cpThumbR" class="cp-grad-thumb"></div></div>
          <input id="cpNumR" type="number" min="0" max="255" step="1" class="cp-num-input" />
        </div>
        <div class="cp-slider-line">
          <span class="cp-lbl">G</span>
          <div id="cpTrackG" class="cp-grad-track"><div id="cpThumbG" class="cp-grad-thumb"></div></div>
          <input id="cpNumG" type="number" min="0" max="255" step="1" class="cp-num-input" />
        </div>
        <div class="cp-slider-line">
          <span class="cp-lbl">B</span>
          <div id="cpTrackB" class="cp-grad-track"><div id="cpThumbB" class="cp-grad-thumb"></div></div>
          <input id="cpNumB" type="number" min="0" max="255" step="1" class="cp-num-input" />
        </div>
        <input id="cpHexInput" type="text" maxlength="7" class="cp-hex-input" />
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const q = (id) => root.querySelector(`#${id}`);
  const ui = {
    root,
    title: q('cpTitle'),
    origPreview: q('cpOrigPreview'),
    newPreview: q('cpNewPreview'),
    closeBtn: q('cpCloseBtn'),
    wheelCanvas: q('cpWheelCanvas'),
    wheelCursor: q('cpWheelCursor'),
    svCanvas: q('cpSvCanvas'),
    svCursor: q('cpSvCursor'),
    trackH: q('cpTrackH'), thumbH: q('cpThumbH'), numH: q('cpNumH'),
    trackS: q('cpTrackS'), thumbS: q('cpThumbS'), numS: q('cpNumS'),
    trackV: q('cpTrackV'), thumbV: q('cpThumbV'), numV: q('cpNumV'),
    trackR: q('cpTrackR'), thumbR: q('cpThumbR'), numR: q('cpNumR'),
    trackG: q('cpTrackG'), thumbG: q('cpThumbG'), numG: q('cpNumG'),
    trackB: q('cpTrackB'), thumbB: q('cpThumbB'), numB: q('cpNumB'),
    hexInput: q('cpHexInput'),
    copyBtn: q('cpCopyBtn'),
    eyedropperBtn: q('cpEyedropperBtn'),
    resetBtn: q('cpResetBtn'),
    doneBtn: q('cpDoneBtn'),
  };

  if (!('EyeDropper' in window)) {
    ui.eyedropperBtn.hidden = true;
  }

  let activeInput = null;
  let activeSwatch = null;
  let origHex = '#00f0ff';
  let curH = 185;
  let curS = 100;
  let curV = 100;

  // Pre-render the static HSV Hue/Sat Wheel once
  const wheelCtx = ui.wheelCanvas.getContext('2d');
  const svCtx = ui.svCanvas.getContext('2d');
  const W = 154;
  const R = W / 2;

  function drawWheelBase() {
    const img = wheelCtx.createImageData(W, W);
    const data = img.data;
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - R;
        const dy = y - R;
        const dist = Math.hypot(dx, dy);
        const idx = (y * W + x) * 4;
        if (dist <= R) {
          let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (ang < 0) ang += 360;
          const sat = Math.min(100, (dist / R) * 100);
          const { r, g, b } = hsvToRgb(ang, sat, 100);
          const aa = dist > R - 1.2 ? clamp(R - dist, 0, 1) * 255 : 255;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = aa;
        }
      }
    }
    wheelCtx.putImageData(img, 0, 0);
  }
  drawWheelBase();

  function drawSvBox() {
    const hueRgb = hsvToRgb(curH, 100, 100);
    svCtx.fillStyle = rgbToHex(hueRgb.r, hueRgb.g, hueRgb.b);
    svCtx.fillRect(0, 0, W, W);

    const whiteGrad = svCtx.createLinearGradient(0, 0, W, 0);
    whiteGrad.addColorStop(0, '#ffffff');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    svCtx.fillStyle = whiteGrad;
    svCtx.fillRect(0, 0, W, W);

    const blackGrad = svCtx.createLinearGradient(0, 0, 0, W);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, '#000000');
    svCtx.fillStyle = blackGrad;
    svCtx.fillRect(0, 0, W, W);
  }

  function syncUI(emit = true) {
    const { r, g, b } = hsvToRgb(curH, curS, curV);
    const hex = rgbToHex(r, g, b);

    drawSvBox();

    // Wheel cursor
    const rad = (curH * Math.PI) / 180;
    const dist = (curS / 100) * (R - 2);
    ui.wheelCursor.style.left = `${R + Math.cos(rad) * dist}px`;
    ui.wheelCursor.style.top = `${R + Math.sin(rad) * dist}px`;

    // SV cursor
    ui.svCursor.style.left = `${(curS / 100) * W}px`;
    ui.svCursor.style.top = `${(1 - curV / 100) * W}px`;

    // HSV gradient tracks
    ui.trackH.style.background =
      'linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)';
    const s0 = hsvToRgb(curH, 0, curV);
    const s1 = hsvToRgb(curH, 100, curV);
    ui.trackS.style.background = `linear-gradient(90deg, ${rgbToHex(s0.r, s0.g, s0.b)}, ${rgbToHex(s1.r, s1.g, s1.b)})`;
    const v1 = hsvToRgb(curH, curS, 100);
    ui.trackV.style.background = `linear-gradient(90deg, #000000, ${rgbToHex(v1.r, v1.g, v1.b)})`;

    ui.thumbH.style.left = `${(curH / 360) * 100}%`;
    ui.thumbS.style.left = `${curS}%`;
    ui.thumbV.style.left = `${curV}%`;

    // sRGB gradient tracks
    ui.trackR.style.background = `linear-gradient(90deg, ${rgbToHex(0, g, b)}, ${rgbToHex(255, g, b)})`;
    ui.trackG.style.background = `linear-gradient(90deg, ${rgbToHex(r, 0, b)}, ${rgbToHex(r, 255, b)})`;
    ui.trackB.style.background = `linear-gradient(90deg, ${rgbToHex(r, g, 0)}, ${rgbToHex(r, g, 255)})`;

    ui.thumbR.style.left = `${(r / 255) * 100}%`;
    ui.thumbG.style.left = `${(g / 255) * 100}%`;
    ui.thumbB.style.left = `${(b / 255) * 100}%`;

    if (document.activeElement !== ui.numH) ui.numH.value = Math.round(curH);
    if (document.activeElement !== ui.numS) ui.numS.value = Math.round(curS);
    if (document.activeElement !== ui.numV) ui.numV.value = Math.round(curV);
    if (document.activeElement !== ui.numR) ui.numR.value = r;
    if (document.activeElement !== ui.numG) ui.numG.value = g;
    if (document.activeElement !== ui.numB) ui.numB.value = b;

    ui.newPreview.style.background = hex;
    if (document.activeElement !== ui.hexInput) ui.hexInput.value = hex.toUpperCase();
    ui.hexInput.style.background = hex;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    ui.hexInput.style.color = luma > 145 ? '#0b0b0e' : '#ffffff';

    if (emit && activeInput) {
      if (activeInput.value.toLowerCase() !== hex.toLowerCase()) {
        activeInput.value = hex;
        activeInput.dispatchEvent(new Event('input', { bubbles: true }));
        activeInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  function setFromRgb(r, g, b, emit = true) {
    const hsv = rgbToHsv(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
    // Preserve hue if color is grayscale so wheel doesn't jump to 0
    if (hsv.s > 0.5) curH = hsv.h;
    curS = hsv.s;
    curV = hsv.v;
    syncUI(emit);
  }

  function bindPointerTrack(el, onFrac) {
    const handle = (e) => {
      const rect = el.getBoundingClientRect();
      const fx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const fy = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      onFrac(fx, fy, e);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      handle(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (el.hasPointerCapture(e.pointerId)) handle(e);
    });
  }

  bindPointerTrack(ui.wheelCanvas, (fx, fy) => {
    const dx = fx * W - R;
    const dy = fy * W - R;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    curH = ang;
    curS = clamp((Math.hypot(dx, dy) / R) * 100, 0, 100);
    syncUI(true);
  });

  bindPointerTrack(ui.svCanvas, (fx, fy) => {
    curS = fx * 100;
    curV = (1 - fy) * 100;
    syncUI(true);
  });

  bindPointerTrack(ui.trackH, (fx) => { curH = fx * 360; syncUI(true); });
  bindPointerTrack(ui.trackS, (fx) => { curS = fx * 100; syncUI(true); });
  bindPointerTrack(ui.trackV, (fx) => { curV = fx * 100; syncUI(true); });

  bindPointerTrack(ui.trackR, (fx) => {
    const { g, b } = hsvToRgb(curH, curS, curV);
    setFromRgb(fx * 255, g, b, true);
  });
  bindPointerTrack(ui.trackG, (fx) => {
    const { r, b } = hsvToRgb(curH, curS, curV);
    setFromRgb(r, fx * 255, b, true);
  });
  bindPointerTrack(ui.trackB, (fx) => {
    const { r, g } = hsvToRgb(curH, curS, curV);
    setFromRgb(r, g, fx * 255, true);
  });

  // Numeric inputs
  ui.numH.addEventListener('input', () => { curH = clamp(Number(ui.numH.value) || 0, 0, 360); syncUI(true); });
  ui.numS.addEventListener('input', () => { curS = clamp(Number(ui.numS.value) || 0, 0, 100); syncUI(true); });
  ui.numV.addEventListener('input', () => { curV = clamp(Number(ui.numV.value) || 0, 0, 100); syncUI(true); });

  const onRgbNum = () => {
    setFromRgb(Number(ui.numR.value) || 0, Number(ui.numG.value) || 0, Number(ui.numB.value) || 0, true);
  };
  ui.numR.addEventListener('input', onRgbNum);
  ui.numG.addEventListener('input', onRgbNum);
  ui.numB.addEventListener('input', onRgbNum);

  ui.hexInput.addEventListener('input', () => {
    const raw = ui.hexInput.value.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(raw)) {
      const { r, g, b } = hexToRgb(raw);
      setFromRgb(r, g, b, true);
    }
  });

  ui.copyBtn.addEventListener('click', () => {
    navigator.clipboard?.writeText(ui.hexInput.value).catch(() => {});
    ui.copyBtn.textContent = 'Copied!';
    setTimeout(() => { ui.copyBtn.textContent = 'Copy'; }, 900);
  });

  ui.resetBtn.addEventListener('click', () => {
    const { r, g, b } = hexToRgb(origHex);
    setFromRgb(r, g, b, true);
  });

  ui.eyedropperBtn.addEventListener('click', async () => {
    if (!('EyeDropper' in window)) return;
    try {
      const res = await new window.EyeDropper().open();
      if (res?.sRGBHex) {
        const { r, g, b } = hexToRgb(res.sRGBHex);
        setFromRgb(r, g, b, true);
      }
    } catch {}
  });

  let openedAt = 0;

  function close() {
    root.hidden = true;
    root.setAttribute('hidden', '');
    root.removeAttribute('data-cp-open');
    activeInput = null;
    activeSwatch = null;
  }

  ui.closeBtn.addEventListener('click', close);
  ui.doneBtn.addEventListener('click', close);

  document.addEventListener('pointerdown', (e) => {
    if (root.hidden) return;
    if (performance.now() - openedAt < 120) return;
    if (root.contains(e.target)) return;
    if (e.target.closest?.('.cp-swatch-btn, .color-field')) return;
    close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !root.hidden) close();
  });

  function openFor(inputEl, swatchBtn, title = 'Edit Color') {
    try {
      activeInput = inputEl;
      activeSwatch = swatchBtn || inputEl;
      origHex = inputEl.value || '#00f0ff';
      ui.title.textContent = title;
      ui.origPreview.style.background = origHex;

      const { r, g, b } = hexToRgb(origHex);
      const hsv = rgbToHsv(r, g, b);
      curH = hsv.h;
      curS = hsv.s;
      curV = hsv.v;

      openedAt = performance.now();
      root.hidden = false;
      root.removeAttribute('hidden');
      root.setAttribute('data-cp-open', '1');
      syncUI(false);

      // Position neatly next to the swatch button without overflowing screen edges
      const anchor = activeSwatch.getBoundingClientRect();
      const popW = 352;
      const popH = 382;
      let left = anchor.left - popW - 14;
      if (left < 12) left = Math.min(window.innerWidth - popW - 12, anchor.right + 14);
      let top = anchor.top - 40;
      top = clamp(top, 12, Math.max(12, window.innerHeight - popH - 12));
      root.style.left = `${Math.round(left)}px`;
      root.style.top = `${Math.round(top)}px`;
    } catch (err) {
      console.error('[ProColorPicker] openFor error:', err);
    }
  }

  _singleton = { openFor, close };
  return _singleton;
}

const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

/**
 * Upgrade any <input type="color"> element into a crisp custom swatch button
 * that opens the Pro Painter RGB/HSV Color Picker Popover (never triggers OS dialog).
 */
export function attachProColorPicker(inputEl, title = 'Edit Color') {
  if (!inputEl || inputEl.dataset.proPickerAttached) return;
  inputEl.dataset.proPickerAttached = '1';
  const picker = createPopoverSingleton();

  // Create visible custom swatch button and keep native input offscreen for full value compatibility
  const swatchBtn = document.createElement('button');
  swatchBtn.type = 'button';
  swatchBtn.className = 'cp-swatch-btn';
  swatchBtn.title = title;
  swatchBtn.setAttribute('aria-label', title);
  swatchBtn.style.background = inputEl.value || '#00f0ff';

  inputEl.classList.add('sr-file-input');
  inputEl.tabIndex = -1;
  inputEl.insertAdjacentElement('afterend', swatchBtn);

  // Intercept programmatic .value updates (e.g. switching layers/scenes) so swatch color always stays synced
  if (nativeValueDesc && nativeValueDesc.get && nativeValueDesc.set) {
    Object.defineProperty(inputEl, 'value', {
      configurable: true,
      get() {
        return nativeValueDesc.get.call(this);
      },
      set(val) {
        nativeValueDesc.set.call(this, val);
        swatchBtn.style.background = val || '#000000';
      },
    });
  }

  const openPicker = (e) => {
    e.preventDefault();
    e.stopPropagation();
    picker.openFor(inputEl, swatchBtn, title);
  };

  swatchBtn.addEventListener('click', openPicker);
  const labelWrap = inputEl.closest('.color-field');
  if (labelWrap) {
    labelWrap.addEventListener('click', openPicker);
  }
}

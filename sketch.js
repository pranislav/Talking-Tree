// --- Morse Tree ---
// type letters/digits/spaces to grow the tree
// . = left+straight, - = right+straight, | = all three
// BFS queue: expands one tip per symbol (dot/dash/bar) (left→right)
//
// --- Curvature encoding (hidden layer) ---
// Hidden until unlocked: type the password (CURVATURE_PASSWORD) into the
// branching text field and press Enter. The password text is cleared and a
// curvature text field, its status line and a Curvature slider appear.
//
// The second text is translated into Morse code the same way as the first
// one: each letter ends with a bar (|) and each space adds one. Its symbols
// are then assigned to the branches in the order they grew (level by level,
// left to right), skipping the trunk:
//   . = branch bends to the left
//   - = branch bends to the right
//   | = straight branch
//
// A bent branch is a circular arc, and the branches growing from its tip
// continue smoothly from the direction the tip points in: that direction
// becomes their middle (straight) direction. Bends therefore add up along the
// tree and change where later branches grow, so whenever the curvature text
// or the curvature amount changes, the whole tree is regrown ("rebranched").
// If the branching text would no longer fit, the change is rejected. Small
// curvature values leave the most room.
//
// Curvature parameter: 0-0.5, default 0.05. How far a bent branch bows out,
// as a fraction of its length (the arc's sagitta relative to its chord; 0.5
// is a half circle). It always applies to the whole tree.
//
// The tree needs at least as many branches as the second text has symbols;
// the status line below the text fields shows how many are used or still
// missing.

let branchAngle = 40;
let lenDecay = 0.7;
let thicknessDecay = 0.8;

let segments = [];
let tipQueue = [];
let symbolQueue = [];
let typedText = "";
let history = [];
let characterSettings = [];
let textDisplay;
let inputMessage;
let ui;
let controls;
let sidePanel;
let exportControls;
let treePanel;
let canvas;
let camScale = 1;
let camTargetScale = 1;
let camAnchorX = 0;
let camAnchorY = 0;
let camPanX = 0;
let camPanY = 0;
let camTargetPanX = 0;
let camTargetPanY = 0;
let savePNGButton, saveSVGButton;
let aboutButton;
let curveInput;
let curveStatus;
let curveSymbols = [];
let curveText = "";
let curvature = 0.05;
let curvatureControl;
let curvatureUnlocked = false;
const CURVATURE_PASSWORD = 'KURVA';
let grid;
let regrowOnChange = false;
let regrowCheckbox;
let allowClashes = false;
let clashCheckbox;

let MIN_LEN = 12.0;
let MIN_W = 0.6;
const MIN_CLEARANCE = 2.0;
const VIEW_MARGIN = 40;
const ZOOM_SMOOTH = 0.08;
const DEG = Math.PI / 180;
const ARC_PIECE_DEG = 10;      // max turn of one collision polyline piece
const MIN_ARC_PIECES = 4;
const GRID_CELL = 20;          // spatial hash cell size (world px)
const GRID_MAX_CELLS = 64;     // pieces covering more cells go to a flat list


const MORSE = {
    'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.',
    'G': '--.', 'H': '....', 'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
    'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.',
    'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
    'Y': '-.--', 'Z': '--..',
    '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
    '6': '-....', '7': '--...', '8': '---..', '9': '----.', '0': '-----'
};


function setup() {
    canvas = createCanvas(700, 500);
    angleMode(DEGREES);
    stroke(0);
    noFill();
    resetTree();
    textDisplay = createDiv('');
    textDisplay.style('font-family', 'monospace');
    textDisplay.style('margin', '8px');

    ui = createDiv().class('app-layout').style('display', 'flex');
    sidePanel = createDiv().parent(ui).class('side-panel');
    exportControls = createDiv().parent(sidePanel).class('export-controls');
    controls = createDiv().parent(sidePanel)
        .class('controls')
        .style('display', 'flex')
        .style('flex-direction', 'column')
        .style('gap', '12px');

    treePanel = createDiv().parent(ui)
        .class('tree-panel')
        .style('display', 'flex')
        .style('flex-direction', 'column')
        .style('gap', '8px');
    const canvasWrap = createDiv().parent(treePanel).class('canvas-wrap');
    canvas.parent(canvasWrap);
    makeControls();

    textInput = createElement('textarea', '');
    textInput.parent(treePanel);
    textInput.attribute('rows', '1');
    textInput.attribute('placeholder', 'Branching text…');
    textInput.attribute('aria-label', 'Text encoded by the tree branching');
    textInput.style('font-size', '18px');
    textInput.style('width', '100%');
    inputMessage = createDiv('').parent(canvasWrap).class('input-message');
    inputMessage.attribute('role', 'status');
    inputMessage.attribute('aria-live', 'polite');
    textInput.input(() => {
        const inputElement = textInput.elt;
        const selectionStart = inputElement.selectionStart;
        const selectionEnd = inputElement.selectionEnd;
        const selectionDirection = inputElement.selectionDirection;
        syncTextInput(textInput.value());
        inputElement.setSelectionRange(
            Math.min(selectionStart, typedText.length),
            Math.min(selectionEnd, typedText.length),
            selectionDirection
        );
        resizeTextInput();
    });

    curveInput = createElement('textarea', '');
    curveInput.parent(treePanel);
    curveInput.attribute('rows', '1');
    curveInput.attribute('placeholder', 'Curvature text…');
    curveInput.attribute('aria-label', 'Text encoded by the branch curvature');
    curveInput.style('font-size', '18px');
    curveInput.style('width', '100%');
    curveStatus = createDiv('').parent(treePanel).class('curve-status');
    setCurvatureVisible(false);
    textInput.elt.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (!curvatureUnlocked && typedText.trim() === CURVATURE_PASSWORD) unlockCurvature();
    });
    curveInput.input(() => {
        const inputElement = curveInput.elt;
        const selectionStart = inputElement.selectionStart;
        const selectionEnd = inputElement.selectionEnd;
        let text = sanitizeText(curveInput.value());
        if (applyCurvature(curvatureSymbols(text), curvature)) {
            curveText = text;
        } else {
            showMessage('The curvature text cannot be changed this way: the branching text would no longer fit.');
            text = curveText;
        }
        curveInput.value(text);
        inputElement.setSelectionRange(
            Math.min(selectionStart, text.length),
            Math.min(selectionEnd, text.length)
        );
        updateCurveStatus();
        resizeTextInput();
    });

    textInput.elt.focus({ preventScroll: true });
    resizeTextInput();

    // Type-to-focus: printable keys and Backspace pressed outside a text field
    // (e.g. after moving a slider or clicking a button) go to the text field.
    // Focus moves during keydown, so the key's default action lands there.
    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key.length !== 1 && event.key !== 'Backspace') return;
        const active = document.activeElement;
        if (active?.tagName === 'TEXTAREA' || active?.classList.contains('parameter-number')) return;
        textInput.elt.focus({ preventScroll: true });
    });

    savePNGButton = createButton("Save PNG");
    savePNGButton.parent(exportControls);
    savePNGButton.mousePressed(() => {
    saveCanvas(timestampedFilename(), "png");
    });

    saveSVGButton = createButton("Save SVG");
    saveSVGButton.parent(exportControls);
    saveSVGButton.mousePressed(() => {
    saveAsSVG();
    });

    aboutButton = createButton("About");
    aboutButton.parent(exportControls);
    aboutButton.mousePressed(() => {
        window.open('https://github.com/pranislav/morse_tree', '_blank', 'noopener');
    });

    savePNGButton.style('height', '2rem');  // adjust as needed
    saveSVGButton.style('height', '2rem');

}


function resetTree() {
    initialBranch = makeSegment(width / 2, height, -90, 120, 6, 0, null, 0);
    tipQueue = [initialBranch];
    segments = [initialBranch];
    resetGrid();
    gridInsert(initialBranch);
    symbolQueue = [];
    typedText = "";
    characterSettings = [];
    resetCamera(initialBranch.x1, initialBranch.y1);
    updateCamera();

}

function makeControl(label, min, max, step, value, onChange) {
    const initialValue = Number(Number(value).toPrecision(2));
    const row = createDiv().class('control-row');

    const caption = createSpan(label).class('control-label');
    const slider = createSlider(min, max, initialValue, step);
    slider.class('control-slider');
    const range = slider.elt;
    let touchStart = null;

    // Native range inputs often claim touch drags before the page can scroll.
    // On phones, wait for the gesture direction and handle vertical scrolling
    // and horizontal slider movement separately.
    range.addEventListener('touchstart', event => {
        if (!window.matchMedia('(max-width: 700px)').matches || event.touches.length !== 1) return;
        const touch = event.touches[0];
        touchStart = { x: touch.clientX, y: touch.clientY, lastY: touch.clientY, direction: null };
        event.preventDefault();
    }, { passive: false });

    range.addEventListener('touchmove', event => {
        if (!touchStart || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        if (!touchStart.direction && Math.max(Math.abs(dx), Math.abs(dy)) > 6) {
            touchStart.direction = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'horizontal';
        }

        if (touchStart.direction === 'vertical') {
            window.scrollBy(0, touchStart.lastY - touch.clientY);
            touchStart.lastY = touch.clientY;
        } else if (touchStart.direction === 'horizontal') {
            const bounds = range.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (touch.clientX - bounds.left) / bounds.width));
            const raw = min + ratio * (max - min);
            const snapped = min + Math.round((raw - min) / step) * step;
            range.value = String(Math.max(min, Math.min(max, snapped)));
            range.dispatchEvent(new Event('input', { bubbles: true }));
        }
        event.preventDefault();
    }, { passive: false });

    range.addEventListener('touchend', event => {
        if (!touchStart) return;
        if (!touchStart.direction) {
            const touch = event.changedTouches[0];
            const bounds = range.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (touch.clientX - bounds.left) / bounds.width));
            const raw = min + ratio * (max - min);
            const snapped = min + Math.round((raw - min) / step) * step;
            range.value = String(Math.max(min, Math.min(max, snapped)));
            range.dispatchEvent(new Event('input', { bubbles: true }));
        }
        touchStart = null;
    }, { passive: false });
    range.addEventListener('touchcancel', () => { touchStart = null; });
    const input = createInput(initialValue, 'text');
    input.class('parameter-number');
    input.attribute('inputmode', 'decimal');
    onChange(initialValue);

    // onChange may return a different number to reject the value.
    function commit(v) {
        const accepted = onChange(v);
        if (typeof accepted === 'number' && accepted !== v) {
            slider.value(accepted);
            input.value(accepted);
        }
    }

    slider.input(() => {
        input.value(slider.value());
        commit(Number(slider.value()));
    });

    function updateFromInput(finalize = false) {
        const raw = input.value().trim();
        if (!raw) {
            if (!finalize) return;
            input.value(min);
            slider.value(min);
            commit(min);
            return;
        }

        if (!finalize && /[.,]$/.test(raw)) return;

        const entered = Number(raw.replace(',', '.'));
        const v = constrain(Number.isFinite(entered) ? entered : min, min, max);
        slider.value(v);
        if (finalize || !Number.isFinite(entered) || entered < min || entered > max) {
            input.value(v);
        }
        commit(v);
    }

    input.input(() => updateFromInput());
    input.changed(() => updateFromInput(true));

    caption.parent(row);
    slider.parent(row);
    input.parent(row);

    return row;
}

function makeControls() {
    // Each character remembers the parameters it was typed with. With
    // "Regrow on change" on, a parameter change is applied to every character
    // and the whole tree regrows; otherwise it only affects new characters.
    const regrowRow = createDiv().class('regrow-row').parent(controls);
    regrowCheckbox = createCheckbox(' Regrow whole tree on parameter change', false).parent(regrowRow);
    regrowCheckbox.changed(() => { regrowOnChange = regrowCheckbox.checked(); });

    // Clash checks decide which tip each symbol lands on, so toggling them
    // always regrows the whole tree.
    const clashRow = createDiv().class('regrow-row').parent(controls);
    clashCheckbox = createCheckbox(' Allow clashes', false).parent(clashRow);
    clashCheckbox.changed(() => {
        if (!setAllowClashes(clashCheckbox.checked())) clashCheckbox.checked(allowClashes);
    });

    // `toSlider` converts the stored parameter back to slider units.
    const param = (label, min, max, step, key, toSlider, fromSlider) =>
        makeControl(label, min, max, step, toSlider(captureParameters()[key]),
            v => {
                const wanted = fromSlider(v);
                const result = applyParameter(key, wanted);
                return result === wanted ? v : toSlider(result);
            }).parent(controls);
    const same = v => v;

    param('Branch angle (°)', 0, 180, 1, 'branchAngle', same, same);
    param('Length decay', 0, 2, 0.01, 'lenDecay', same, same);
    param('Width decay', 0, 2, 0.01, 'thicknessDecay', same, same);
    param('Min length (relative)', 0, 1, 0.0001, 'minLength',
        v => v / initialBranch.len, v => v * initialBranch.len);
    param('Min width (relative)', 0, 1, 0.001, 'minWidth',
        v => v / initialBranch.w, v => v * initialBranch.w);

    // Curvature applies to the whole tree at once, so changing it regrows the
    // tree; a value that would make the branching text not fit is rejected.
    curvatureControl = makeControl('Curvature', 0, 0.5, 0.01, curvature, v => {
        if (applyCurvature(curveSymbols, v)) return v;
        showMessage('This curvature would make the branching text no longer fit.');
        return curvature;
    }).parent(controls);
}


function draw() {
  background(255);

  // 1. simulation step (at most one symbol)
  if (symbolQueue.length > 0) {
    const queuedSymbol = symbolQueue.shift();
    const currentSettings = captureParameters();
    applyParameters(queuedSymbol.parameters);
    expandNextTip(queuedSymbol);
    applyParameters(currentSettings);
    updateCamera();   // ← ONLY when geometry changed
  }

  // A symbol that collides is retried on later tips. If all tips are gone,
  // the newest character could not be represented; remove it from both views.
  if (symbolQueue.length > 0 && tipQueue.length === 0) {
    const rejectedText = typedText.slice(0, -1);
    const rejectedSettings = characterSettings.slice(0, -1);
    inputMessage.html('The letter cannot be added with these settings. Try different parameter settings.');
    rebuildTree(rejectedText, rejectedSettings);
    textInput.value(typedText);
    resizeTextInput();
  }

  updateCurveStatus();

  // 2. draw tree with camera
  beginCamera();
  drawSegments();
  endCamera();
}

function drawSegments() {
  stroke(0);
  noFill();
  for (const s of segments) {
    strokeWeight(s.w);
    if (s.ctrl) {
      bezier(s.x1, s.y1, s.ctrl[0], s.ctrl[1], s.ctrl[2], s.ctrl[3], s.x2, s.y2);
    } else {
      line(s.x1, s.y1, s.x2, s.y2);
    }
  }
}

// Signed turn (degrees) of the branch with this growth index. The trunk stays
// straight; branch i carries curvature symbol i - 1. The curvature parameter
// is the arc's sagitta relative to its chord, so the turn is 4·atan(2·c).
function curveTurn(index) {
  if (index === 0 || curvature === 0) return 0;
  const symbol = curveSymbols[index - 1];
  const turn = 4 * Math.atan(2 * curvature) / DEG;
  return symbol === '.' ? -turn : symbol === '-' ? turn : 0;
}

// A branch starts at (x, y) heading `angle` and turns by `turn` degrees along
// a circular arc whose chord is `len`. Children continue from `endAngle`.
// `pts` is a flat polyline [x0, y0, x1, y1, ...] used for clash checks/bounds;
// `ctrl` holds cubic Bézier control points for drawing a curved branch.
function makeSegment(x, y, angle, len, w, turn, parent, index) {
  const seg = { x1: x, y1: y, angle, endAngle: angle + turn, turn, len, w, parent, index, ctrl: null };
  const a0 = angle * DEG;
  if (turn === 0) {
    seg.x2 = x + Math.cos(a0) * len;
    seg.y2 = y + Math.sin(a0) * len;
    seg.pts = [x, y, seg.x2, seg.y2];
    return seg;
  }

  const phi = turn * DEG;
  const absPhi = Math.abs(phi);
  const r = len / (2 * Math.sin(absPhi / 2));
  const n = Math.max(MIN_ARC_PIECES, Math.ceil(Math.abs(turn) / ARC_PIECE_DEG));
  const pts = [x, y];
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const chord = 2 * r * Math.sin(absPhi * t / 2);
    const dir = a0 + phi * t / 2;
    pts.push(x + chord * Math.cos(dir), y + chord * Math.sin(dir));
  }
  seg.pts = pts;
  seg.x2 = pts[2 * n];
  seg.y2 = pts[2 * n + 1];

  const a1 = a0 + phi;
  const k = 4 / 3 * Math.tan(absPhi / 4) * r;
  seg.ctrl = [
    x + k * Math.cos(a0), y + k * Math.sin(a0),
    seg.x2 - k * Math.cos(a1), seg.y2 - k * Math.sin(a1)
  ];
  return seg;
}

// Regrow the tree with new curvature symbols/amount. If the branching text no
// longer fits, restore the previous curvature and return false.
function applyCurvature(symbols, value) {
  if (symbols.join('') === curveSymbols.join('') && value === curvature) {
    curveSymbols = symbols;
    return true;
  }
  const previousSymbols = curveSymbols;
  const previousValue = curvature;
  curveSymbols = symbols;
  curvature = value;
  rebuildTree(typedText, characterSettings);
  if (symbolQueue.length === 0) {
    showMessage('');
    return true;
  }
  curveSymbols = previousSymbols;
  curvature = previousValue;
  rebuildTree(typedText, characterSettings);
  return false;
}

// Set one growth parameter (captureParameters() key) and return the value in
// effect afterwards. With regrowing on, every character gets the new value and
// the tree regrows; if the branching text would no longer fit, the old value
// is kept.
function applyParameter(key, value) {
  const previous = captureParameters();
  if (previous[key] === value) return value;
  applyParameters({ ...previous, [key]: value });
  if (!regrowOnChange || !typedText) return value;

  const previousSettings = characterSettings;
  rebuildTree(typedText, previousSettings.map(p => ({ ...p, [key]: value })));
  if (symbolQueue.length === 0) {
    showMessage('');
    return value;
  }
  applyParameters(previous);
  rebuildTree(typedText, previousSettings);
  showMessage('This value would make the branching text no longer fit.');
  return previous[key];
}

// Regrow the tree with clash checks on or off. Turning them back on can make
// the branching text no longer fit; then the change is rejected.
function setAllowClashes(allowed) {
  if (allowed === allowClashes) return true;
  allowClashes = allowed;
  if (!typedText) return true;
  rebuildTree(typedText, characterSettings);
  if (symbolQueue.length === 0) {
    showMessage('');
    return true;
  }
  allowClashes = !allowed;
  rebuildTree(typedText, characterSettings);
  showMessage('Clashes cannot be turned off: the branching text would no longer fit.');
  return false;
}

function setCurvatureVisible(visible) {
  for (const el of [curveInput, curveStatus, curvatureControl]) {
    if (el) el.elt.style.display = visible ? '' : 'none';
  }
}

// The password itself is not meant to stay in the tree: clear the branching
// text and reveal the curvature field and slider.
function unlockCurvature() {
  curvatureUnlocked = true;
  rebuildTree('', []);
  textInput.value(typedText);
  setCurvatureVisible(true);
  showMessage('');
  celebrateUnlock();
  resizeTextInput();
  curveInput.elt.focus({ preventScroll: true });
}

// Deliberately over the top.
function celebrateUnlock() {
  document.querySelectorAll('.unlock-party, .confetti-layer').forEach(el => el.remove());
  const banner = createDiv(
      '<span class="party-emoji">🦄</span> <span class="party-text">✨ CURVATURE ENCODING UNLOCKED ✨</span> <span class="party-emoji">🌈</span>')
      .class('unlock-party');
  banner.parent(inputMessage.elt.parentElement);
  banner.attribute('role', 'status');

  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  const emojis = ['✨', '🌈', '🦄', '💖', '⭐', '🎉', '💫', '🌸', '🍭', '🔮'];
  for (let i = 0; i < 60; i++) {
    const bit = document.createElement('span');
    bit.className = 'confetti';
    bit.textContent = emojis[i % emojis.length];
    bit.style.left = `${Math.random() * 100}vw`;
    bit.style.fontSize = `${16 + Math.random() * 24}px`;
    bit.style.animationDelay = `${Math.random() * 1.2}s`;
    bit.style.animationDuration = `${2 + Math.random() * 2}s`;
    bit.style.setProperty('--drift', `${(Math.random() - 0.5) * 300}px`);
    bit.style.setProperty('--spin', `${(Math.random() - 0.5) * 1440}deg`);
    layer.appendChild(bit);
  }
  document.body.appendChild(layer);

  setTimeout(() => layer.remove(), 4500);
  setTimeout(() => banner.addClass('leaving'), 4500);
  setTimeout(() => banner.remove(), 5200);
}

function showMessage(text) {
  if (inputMessage) inputMessage.html(text);
}

function sanitizeText(value) {
  return [...value.toUpperCase()].filter(ch => ch === ' ' || MORSE[ch]).join('');
}

// Same Morse layout as the branching: each letter ends with a bar and each
// space adds one.
function curvatureSymbols(text) {
  const symbols = [];
  for (const ch of text) {
    if (ch === ' ') symbols.push('|');
    else symbols.push(...MORSE[ch], '|');
  }
  return symbols;
}

function updateCurveStatus() {
  if (!curveStatus) return;
  const branches = segments.length - 1;
  const missing = curveSymbols.length - branches;
  const message = !curveSymbols.length ? '' :
      missing > 0 ? `Curvature text needs ${missing} more branches.` :
      `Curvature uses ${curveSymbols.length} of ${branches} branches.`;
  if (curveStatus.html() !== message) curveStatus.html(message);
}


function resetCamera(anchorX, anchorY) {
  camScale = 1;
  camTargetScale = 1;
  camAnchorX = anchorX;
  camAnchorY = anchorY;
  camPanX = 0;
  camPanY = 0;
  camTargetPanX = 0;
  camTargetPanY = 0;
}

function updateCamera() {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  for (const s of segments) {
    const p = s.pts;
    for (let k = 0; k < p.length; k += 2) {
      if (p[k] < minX) minX = p[k];
      if (p[k] > maxX) maxX = p[k];
      if (p[k + 1] < minY) minY = p[k + 1];
      if (p[k + 1] > maxY) maxY = p[k + 1];
    }
  }

  const w = maxX - minX;
  const h = maxY - minY;

  if (w <= 0 || h <= 0) return;

  const widestSide = max(camAnchorX - minX, maxX - camAnchorX);
  const sx = (width / 2 - VIEW_MARGIN) / widestSide;
  const sy = (height - 2 * VIEW_MARGIN) / h;

  const maxScale = window.innerWidth > 700 ? height / (3 * initialBranch.len) : 1;
  camTargetScale = min(maxScale, sx, sy);

  // Keep the trunk's base in its original lower position. Pan only when a
  // branch would otherwise cross the canvas margin.
  const top = height - 20 + (minY - camAnchorY) * camTargetScale;
  const bottom = height - 20 + (maxY - camAnchorY) * camTargetScale;

  camTargetPanX = 0;
  camTargetPanY = top < VIEW_MARGIN ? VIEW_MARGIN - top :
      bottom > height - 20 ? height - 20 - bottom : 0;
}

function beginCamera() {
  camScale = lerp(camScale, camTargetScale, ZOOM_SMOOTH);
  camPanX = lerp(camPanX, camTargetPanX, ZOOM_SMOOTH);
  camPanY = lerp(camPanY, camTargetPanY, ZOOM_SMOOTH);

  push();
  translate(width / 2 + camPanX, height - 20 + camPanY);
  scale(camScale);
  translate(-camAnchorX, -camAnchorY);
}

function endCamera() {
  pop();
}



function expandNextTip(symbol) {
    if (tipQueue.length === 0) return;

    const queueItem = symbol;
    symbol = queueItem.symbol;
    const b = tipQueue.shift();
    const children = encodeChildren(symbol, b);

    // --- PROXIMITY CHECK (atomic) ---
    for (let k = 0; k < children.length && !allowClashes; k++) {
        const c = children[k];
        let clash = segmentTooClose(c);
        for (let j = 0; j < k && !clash; j++) clash = siblingsTooClose(c, children[j]);
        if (clash) {
            // parent dies, retry symbol on next tip
            symbolQueue.unshift(queueItem);
            return;
        }
    }

    for (const c of children) {
        segments.push(c);
        gridInsert(c);
        tipQueue.push(c);
    }
}

function makeChild(angle, parent, index) {
    const newLen = max(parent.len * lenDecay, MIN_LEN);
    const newW = max(parent.w * thicknessDecay, MIN_W);
    return makeSegment(parent.x2, parent.y2, angle, newLen, newW, curveTurn(index), parent, index);
}

// Children branch around the parent's end tangent, so bent branches continue
// smoothly. Growth indices (for curvature symbols) follow segments order.
function encodeChildren(symbol, parent) {
    const base = parent.endAngle;
    const angles = symbol === '.' ? [base - branchAngle, base] :
        symbol === '-' ? [base, base + branchAngle] :
        symbol === '|' ? [base - branchAngle, base, base + branchAngle] : [base];
    return angles.map((a, k) => makeChild(a, parent, segments.length + k));
}


// --- Clash detection ---
// Every branch is stored as polyline pieces in a uniform spatial hash, so a
// new branch is only compared with pieces in nearby cells instead of with the
// whole tree. Pieces whose box spans many cells (very long branches) are kept
// in a flat list that every query also scans.

function resetGrid() {
    grid = { cells: new Map(), big: [], maxW: 0, stamp: 0 };
}

function cellKey(cx, cy) {
    return cx * 1048576 + cy;
}

function gridInsert(seg) {
    grid.maxW = Math.max(grid.maxW, seg.w);
    const p = seg.pts;
    const half = seg.w / 2;
    for (let k = 0; k + 3 < p.length; k += 2) {
        const piece = {
            seg,
            x1: p[k], y1: p[k + 1], x2: p[k + 2], y2: p[k + 3],
            minX: Math.min(p[k], p[k + 2]) - half,
            minY: Math.min(p[k + 1], p[k + 3]) - half,
            maxX: Math.max(p[k], p[k + 2]) + half,
            maxY: Math.max(p[k + 1], p[k + 3]) + half,
            stamp: 0
        };
        const cx0 = Math.floor(piece.minX / GRID_CELL), cx1 = Math.floor(piece.maxX / GRID_CELL);
        const cy0 = Math.floor(piece.minY / GRID_CELL), cy1 = Math.floor(piece.maxY / GRID_CELL);
        if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > GRID_MAX_CELLS) {
            grid.big.push(piece);
            continue;
        }
        for (let cx = cx0; cx <= cx1; cx++) {
            for (let cy = cy0; cy <= cy1; cy++) {
                const key = cellKey(cx, cy);
                const cell = grid.cells.get(key);
                if (cell) cell.push(piece);
                else grid.cells.set(key, [piece]);
            }
        }
    }
}

// Calls test(piece) for each stored piece whose box overlaps the query box,
// each piece at most once. Returns true as soon as test returns true.
function someNearbyPiece(minX, minY, maxX, maxY, test) {
    const stamp = ++grid.stamp;
    const visit = piece => {
        if (piece.stamp === stamp) return false;
        piece.stamp = stamp;
        if (piece.maxX < minX || piece.minX > maxX || piece.maxY < minY || piece.minY > maxY) return false;
        return test(piece);
    };
    for (const piece of grid.big) if (visit(piece)) return true;

    const cx0 = Math.floor(minX / GRID_CELL), cx1 = Math.floor(maxX / GRID_CELL);
    const cy0 = Math.floor(minY / GRID_CELL), cy1 = Math.floor(maxY / GRID_CELL);
    if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > grid.cells.size) {
        // Huge query: scanning the occupied cells is cheaper than the box.
        for (const cell of grid.cells.values()) {
            for (const piece of cell) if (visit(piece)) return true;
        }
        return false;
    }
    for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
            const cell = grid.cells.get(cellKey(cx, cy));
            if (!cell) continue;
            for (const piece of cell) if (visit(piece)) return true;
        }
    }
    return false;
}

// True if branch c comes closer than the clearance to any grown branch other
// than its parent (which it touches at the joint).
function segmentTooClose(c, clearance = MIN_CLEARANCE) {
    const reach = clearance + 0.5 * (c.w + grid.maxW);
    const p = c.pts;
    for (let k = 0; k + 3 < p.length; k += 2) {
        const x1 = p[k], y1 = p[k + 1], x2 = p[k + 2], y2 = p[k + 3];
        const hit = someNearbyPiece(
            Math.min(x1, x2) - reach, Math.min(y1, y2) - reach,
            Math.max(x1, x2) + reach, Math.max(y1, y2) + reach,
            piece => piece.seg !== c.parent &&
                segmentSegmentDistance(x1, y1, x2, y2, piece.x1, piece.y1, piece.x2, piece.y2) <
                    clearance + 0.5 * (c.w + piece.seg.w)
        );
        if (hit) return true;
    }
    return false;
}

// Siblings share their start point, so near the joint they are always within
// the clearance; that is not a clash. They clash only if they actually cross,
// or if their outer halves come too close (a bent branch swinging into its
// neighbour). Two straight siblings can only diverge, so they are skipped.
function siblingsTooClose(a, b, clearance = MIN_CLEARANCE) {
    if (!a.ctrl && !b.ctrl) return false;
    const pa = clashPolyline(a), pb = clashPolyline(b);
    const margin = clearance + 0.5 * (a.w + b.w);
    const halfA = 2 * Math.floor((pa.length / 2 - 1) / 2);
    const halfB = 2 * Math.floor((pb.length / 2 - 1) / 2);
    for (let i = 0; i + 3 < pa.length; i += 2) {
        for (let j = 0; j + 3 < pb.length; j += 2) {
            if (i === 0 && j === 0) continue;   // both touch the joint
            const d = segmentSegmentDistance(pa[i], pa[i + 1], pa[i + 2], pa[i + 3],
                pb[j], pb[j + 1], pb[j + 2], pb[j + 3]);
            if (d < 1e-6 || (i >= halfA && j >= halfB && d < margin)) return true;
        }
    }
    return false;
}

// A straight branch split into MIN_ARC_PIECES pieces so it can be compared
// half by half like an arc.
function clashPolyline(seg) {
    if (seg.ctrl) return seg.pts;
    const pts = [];
    for (let k = 0; k <= MIN_ARC_PIECES; k++) {
        const t = k / MIN_ARC_PIECES;
        pts.push(seg.x1 + (seg.x2 - seg.x1) * t, seg.y1 + (seg.y2 - seg.y1) * t);
    }
    return pts;
}

function segmentSegmentDistance(x1, y1, x2, y2, x3, y3, x4, y4) {
    // helper
    function dot(ax, ay, bx, by) { return ax * bx + ay * by; }

    const ux = x2 - x1, uy = y2 - y1;
    const vx = x4 - x3, vy = y4 - y3;
    const wx = x1 - x3, wy = y1 - y3;

    const a = dot(ux, uy, ux, uy);
    const b = dot(ux, uy, vx, vy);
    const c = dot(vx, vy, vx, vy);
    const d = dot(ux, uy, wx, wy);
    const e = dot(vx, vy, wx, wy);

    const D = a * c - b * b;
    let sc, sN, sD = D;
    let tc, tN, tD = D;

    if (D < 1e-8) {
        sN = 0; sD = 1;
        tN = e; tD = c;
    } else {
        sN = (b * e - c * d);
        tN = (a * e - b * d);
        if (sN < 0) { sN = 0; tN = e; tD = c; }
        else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
    }

    if (tN < 0) {
        tN = 0;
        if (-d < 0) sN = 0;
        else if (-d > a) sN = sD;
        else { sN = -d; sD = a; }
    } else if (tN > tD) {
        tN = tD;
        if ((-d + b) < 0) sN = 0;
        else if ((-d + b) > a) sN = sD;
        else { sN = (-d + b); sD = a; }
    }

    sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
    tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;

    const dx = wx + sc * ux - tc * vx;
    const dy = wy + sc * uy - tc * vy;

    return Math.hypot(dx, dy);
}


function handleChar(ch) {
    if (inputMessage) inputMessage.html('');

    if (ch === ' ') {
        history.push(snapshot());
        const parameters = captureParameters();
        characterSettings.push(parameters);
        symbolQueue.push({ symbol: '|', parameters });
        typedText += ' ';
    } else {
        const c = ch.toUpperCase();
        if (MORSE[c]) {
            history.push(snapshot());
            const parameters = captureParameters();
            characterSettings.push(parameters);
            enqueueMorse(MORSE[c], parameters);
            typedText += c;
        }
    }

    textInput.value(typedText);
    resizeTextInput();
}

function resizeTextInput() {
    if (!textInput) return;
    for (const field of [textInput, curveInput]) {
        if (!field) continue;
        field.elt.style.height = 'auto';
        field.elt.style.height = `${field.elt.scrollHeight}px`;
    }
    resizeCanvasToFitDesktop();
}

function resizeCanvasToFitDesktop() {
    if (!canvas || !treePanel || !textInput) return;
    const textFields = [textInput, curveInput].filter(Boolean);
    if (window.innerWidth <= 700) {
        for (const field of textFields) field.elt.style.width = '100%';
        return;
    }

    // Leave room for everything below the canvas (fields, status, flex gaps).
    const canvasWrap = canvas.elt.parentElement;
    let belowHeight = 0;
    for (const el of treePanel.elt.children) {
        if (el !== canvasWrap) belowHeight += el.getBoundingClientRect().height + 8;
    }

    const availableWidth = treePanel.elt.clientWidth;
    const verticalSpace = window.innerHeight - 24 - belowHeight;
    const fittedWidth = Math.floor(Math.min(availableWidth, verticalSpace * 7 / 5));
    if (fittedWidth < 1) return;

    const fittedHeight = Math.floor(fittedWidth * 5 / 7);
    canvas.elt.style.width = `${fittedWidth}px`;
    canvas.elt.style.height = `${fittedHeight}px`;
    for (const field of textFields) field.elt.style.width = `${fittedWidth}px`;
    if (width !== fittedWidth || height !== fittedHeight) {
        resizeCanvas(fittedWidth, fittedHeight);
        resizeEmptyDesktopTrunk();
        updateCamera();
    }
}

function resizeEmptyDesktopTrunk() {
    if (!initialBranch || segments.length !== 1 || typedText || symbolQueue.length > 0) return;

    resetCamera(initialBranch.x1, initialBranch.y1);
    camScale = height / (3 * initialBranch.len);
    camTargetScale = camScale;
}

function windowResized() {
    resizeCanvasToFitDesktop();
}

// Reconcile the editable text field with the same per-character undo history
// used by keyboard input. This also handles mobile Backspace and selections.
function syncTextInput(value) {
    if (inputMessage) inputMessage.html('');
    const nextText = value.toUpperCase();
    let commonLength = 0;
    while (commonLength < typedText.length && commonLength < nextText.length &&
        typedText[commonLength] === nextText[commonLength]) {
        commonLength++;
    }

    if (commonLength === typedText.length) {
        for (const ch of nextText.slice(commonLength)) handleChar(ch);
    } else {
        const oldText = typedText;
        let commonSuffixLength = 0;
        while (commonSuffixLength < oldText.length - commonLength &&
            commonSuffixLength < nextText.length - commonLength &&
            oldText[oldText.length - 1 - commonSuffixLength] ===
                nextText[nextText.length - 1 - commonSuffixLength]) {
            commonSuffixLength++;
        }

        const nextSettings = characterSettings.slice(0, commonLength);
        const newMiddleLength = nextText.length - commonLength - commonSuffixLength;
        const newCharacterSettings = captureParameters();
        for (let i = 0; i < newMiddleLength; i++) {
            nextSettings.push(newCharacterSettings);
        }
        if (commonSuffixLength > 0) {
            nextSettings.push(...characterSettings.slice(oldText.length - commonSuffixLength));
        }
        rebuildTree(nextText, nextSettings);
    }
    textInput.value(typedText);
}

function rebuildTree(text, settingsByCharacter = []) {
    const currentSettings = captureParameters();
    const currentScale = camScale;
    const currentTargetScale = camTargetScale;
    const currentPanX = camPanX;
    const currentPanY = camPanY;
    const currentTargetPanX = camTargetPanX;
    const currentTargetPanY = camTargetPanY;
    resetTree();
    camScale = currentScale;
    camTargetScale = currentTargetScale;
    camPanX = currentPanX;
    camPanY = currentPanY;
    camTargetPanX = currentTargetPanX;
    camTargetPanY = currentTargetPanY;
    history = [];

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const parameters = settingsByCharacter[i] || currentSettings;
        applyParameters(parameters);
        const c = ch.toUpperCase();
        if (c === ' ') {
            history.push(snapshot());
            characterSettings.push(parameters);
            symbolQueue.push({ symbol: '|', parameters });
            typedText += ' ';
        } else if (MORSE[c]) {
            history.push(snapshot());
            characterSettings.push(parameters);
            enqueueMorse(MORSE[c], parameters);
            typedText += c;
        }

        // Finish each prior character before taking the next snapshot so the
        // undo history always describes a stable, fully grown prefix.
        let safety = 0;
        while (symbolQueue.length > 0 && tipQueue.length > 0 && safety++ < 10000) {
            expandNextTip(symbolQueue.shift());
        }
    }

    applyParameters(currentSettings);
    updateCamera();
}

function captureParameters() {
    return {
        branchAngle,
        lenDecay,
        thicknessDecay,
        minLength: MIN_LEN,
        minWidth: MIN_W
    };
}

function applyParameters(parameters) {
    branchAngle = parameters.branchAngle;
    lenDecay = parameters.lenDecay;
    thicknessDecay = parameters.thicknessDecay;
    MIN_LEN = parameters.minLength;
    MIN_W = parameters.minWidth;
}

function snapshot() {
  return {
    segments: segments.slice(),
    tipQueue: tipQueue.slice(),
    symbolQueue: symbolQueue.slice(),
    typedText
  };
}

function keyTyped() {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
    handleChar(key);
    return false;
}

function keyPressed() {
    const activeTag = document.activeElement?.tagName;
    if (keyCode === BACKSPACE && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        undoLast();
        return false;
    }
}

function enqueueMorse(codeStr, parameters = captureParameters()) {
    for (const c of codeStr) symbolQueue.push({ symbol: c, parameters });
    symbolQueue.push({ symbol: '|', parameters });
}


function undoLast() {
    if (history.length === 0) return;

    const h = history.pop();
    rebuildTree(h.typedText, characterSettings.slice(0, h.typedText.length));
    textInput.value(typedText);
    resizeTextInput();
}

function saveAsSVG() {
  const filename = `${timestampedFilename()}.svg`;
  // start recording SVG into a buffer
  beginRecordSVG(this, filename);

  // draw the tree world exactly like on canvas
  beginCamera();  // reuse your camera transform
  drawSegments();
  endCamera();

  // finish and save
  endRecordSVG();
}

function timestampedFilename() {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
      `_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `morse_tree_${timestamp}`;
}

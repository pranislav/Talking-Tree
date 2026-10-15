// --- Morse Tree ---
// type letters/digits/spaces to grow the tree
// . = left+straight, - = right+straight, | = all three
// BFS queue: expands one tip per symbol (dot/dash/bar) (left→right)
// A second text is encoded into branch curvature, one symbol per branch in
// growth order: . = curved left, - = curved right, | = straight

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
let curvature = 0.15;

let MIN_LEN = 12.0;
let MIN_W = 0.6;
const MIN_CLEARANCE = 2.0;
const VIEW_MARGIN = 40;
const ZOOM_SMOOTH = 0.08;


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
    curveInput.input(() => {
        const inputElement = curveInput.elt;
        const selectionStart = inputElement.selectionStart;
        const selectionEnd = inputElement.selectionEnd;
        const text = sanitizeText(curveInput.value());
        curveInput.value(text);
        inputElement.setSelectionRange(
            Math.min(selectionStart, text.length),
            Math.min(selectionEnd, text.length)
        );
        curveSymbols = curvatureSymbols(text);
        updateCurveStatus();
        updateCamera();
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
    initialBranch = {
        x1: width / 2,
        y1: height,
        x2: width / 2,
        y2: height - 120,
        angle: -90,
        len: 120,
        w: 6,
        parent: null
    };
    tipQueue = [initialBranch];
    segments = [initialBranch];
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

    slider.input(() => {
        input.value(slider.value());
        onChange(Number(slider.value()));
    });

    function updateFromInput(finalize = false) {
        const raw = input.value().trim();
        if (!raw) {
            if (!finalize) return;
            input.value(min);
            slider.value(min);
            onChange(min);
            return;
        }

        if (!finalize && /[.,]$/.test(raw)) return;

        const entered = Number(raw.replace(',', '.'));
        const v = constrain(Number.isFinite(entered) ? entered : min, min, max);
        slider.value(v);
        onChange(v);
        if (finalize || !Number.isFinite(entered) || entered < min || entered > max) {
            input.value(v);
        }
    }

    input.input(() => updateFromInput());
    input.changed(() => updateFromInput(true));

    caption.parent(row);
    slider.parent(row);
    input.parent(row);

    return row;
}

function makeControls() {
    makeControl('Branch angle (°)', 0, 180, 1, branchAngle,
        v => branchAngle = v).parent(controls);

    makeControl('Length decay', 0, 2, 0.01, lenDecay,
        v => lenDecay = v).parent(controls);

    makeControl('Width decay', 0, 2, 0.01, thicknessDecay,
        v => thicknessDecay = v).parent(controls);

    makeControl('Min length (relative)', 0, 1, 0.0001, MIN_LEN / initialBranch.len,
        v => MIN_LEN = v * initialBranch.len).parent(controls);

    makeControl('Min width (relative)', 0, 1, 0.001, MIN_W / initialBranch.w,
        v => MIN_W = v * initialBranch.w).parent(controls);

    // Curvature only affects drawing, so it applies to the whole tree at once.
    makeControl('Curvature', 0, 0.5, 0.01, curvature,
        v => { curvature = v; updateCamera(); }).parent(controls);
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
  segments.forEach((s, i) => {
    strokeWeight(s.w);
    const curve = segmentCurve(s, i);
    if (curve) {
      bezier(s.x1, s.y1, curve.cx1, curve.cy1, curve.cx2, curve.cy2, s.x2, s.y2);
    } else {
      line(s.x1, s.y1, s.x2, s.y2);
    }
  });
}

// The trunk stays straight; branch i carries curvature symbol i - 1.
// Returns cubic control points and the arc's apex, or null for a straight branch.
function segmentCurve(s, i) {
  const symbol = curveSymbols[i - 1];
  if (i === 0 || curvature === 0 || (symbol !== '.' && symbol !== '-')) return null;

  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;

  // Left normal relative to the growth direction (y axis points down).
  const sign = symbol === '.' ? 1 : -1;
  const sagitta = sign * curvature * len;
  const nx = dy / len;
  const ny = -dx / len;
  const midX = (s.x1 + s.x2) / 2;
  const midY = (s.y1 + s.y2) / 2;

  // Quadratic curve through the apex, expressed as a cubic for bezier().
  const qx = midX + nx * 2 * sagitta;
  const qy = midY + ny * 2 * sagitta;
  return {
    cx1: s.x1 + (qx - s.x1) * 2 / 3,
    cy1: s.y1 + (qy - s.y1) * 2 / 3,
    cx2: s.x2 + (qx - s.x2) * 2 / 3,
    cy2: s.y2 + (qy - s.y2) * 2 / 3,
    ax: midX + nx * sagitta,
    ay: midY + ny * sagitta
  };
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

  segments.forEach((s, i) => {
    const curve = segmentCurve(s, i);
    const xs = curve ? [s.x1, s.x2, curve.ax] : [s.x1, s.x2];
    const ys = curve ? [s.y1, s.y2, curve.ay] : [s.y1, s.y2];
    minX = min(minX, ...xs);
    minY = min(minY, ...ys);
    maxX = max(maxX, ...xs);
    maxY = max(maxY, ...ys);
  });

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
    for (const c of children) {
        if (segmentTooClose(c)) {
            // parent dies, retry symbol on next tip
            symbolQueue.unshift(queueItem);
            return;
        }
    }

    for (const c of children) {
        segments.push(c);
        tipQueue.push(c);
    }
}

function makeChild(angle, parent) {
    const newLen = max(parent.len * lenDecay, MIN_LEN);
    const newW = max(parent.w * thicknessDecay, MIN_W);
    return {
        x1: parent.x2,
        y1: parent.y2,
        x2: parent.x2 + cos(angle) * newLen,
        y2: parent.y2 + sin(angle) * newLen,
        angle,
        len: newLen,
        w: newW,
        parent: parent
    };
}

function encodeChildren(symbol, parent) {
    const children = [];
    if (symbol === '.') {
        children.push(makeChild(parent.angle - branchAngle, parent));
        children.push(makeChild(parent.angle, parent));
    } else if (symbol === '-') {
        children.push(makeChild(parent.angle, parent));
        children.push(makeChild(parent.angle + branchAngle, parent));
    } else if (symbol === '|') {
        children.push(makeChild(parent.angle - branchAngle, parent));
        children.push(makeChild(parent.angle, parent));
        children.push(makeChild(parent.angle + branchAngle, parent));
    } else {
        children.push(makeChild(parent.angle, parent));
    }
    return children;
}


function segmentTooClose(c, clearance = MIN_CLEARANCE) {

    for (const s of segments) {
        // skip parent
        if (s === c.parent) continue;

        const d = segmentSegmentDistance(
            c.x1, c.y1, c.x2, c.y2,
            s.x1, s.y1, s.x2, s.y2
        );

        const margin = clearance + 0.5 * (c.w + s.w);
        if (d < margin) return true;
    }

    return false;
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

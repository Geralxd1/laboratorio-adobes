(function () {
  const STORAGE_KEY = 'laboratorio_adobes_single_v2';
  const { parseNum, analyzeMixVisual, validateFor300, getHint } = window.AdobeMath;

  function defaultState() {
    return {
      tierra: 8,
      agua: 12,
      paja: 2,
      unmolded: false,
      hintLevel: 0,
      lastCheck: null
    };
  }

  function loadState() {
    const fb = defaultState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fb;
      const p = JSON.parse(raw);
      return Object.assign({}, fb, {
        tierra: parseNum(p.tierra),
        agua: parseNum(p.agua),
        paja: parseNum(p.paja),
        unmolded: Boolean(p.unmolded)
      });
    } catch (e) {
      return fb;
    }
  }

  function saveState(st) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tierra: st.tierra,
        agua: st.agua,
        paja: st.paja,
        unmolded: st.unmolded
      }));
    } catch (e) {}
  }

  let state = loadState();
  let scene = null;
  let showResetModal = false;

  const MATERIALS = [
    { key: 'tierra', label: 'Tierra arcillosa', unit: 'carretillas', max: 120, color: '#944322', cls: '' },
    { key: 'agua', label: 'Agua', unit: 'baldes', max: 150, color: '#2374a1', cls: 'water' },
    { key: 'paja', label: 'Paja picada (ichu)', unit: 'atados', max: 40, color: '#ba8b22', cls: 'straw' }
  ];

  function updateMix(addedKey) {
    saveState(state);
    const visual = analyzeMixVisual(state.tierra, state.agua, state.paja);
    if (scene) scene.updateVisual(visual, addedKey);

    const pill = document.getElementById('mix-pill');
    const pillText = document.getElementById('mix-pill-text');
    const summaryEl = document.getElementById('mix-summary-text');
    if (pill) pill.setAttribute('data-state', visual.state);
    if (pillText) pillText.textContent = visual.badge;
    if (summaryEl) summaryEl.textContent = visual.detail;
  }

  function syncInputs() {
    MATERIALS.forEach(m => {
      const numEl = document.getElementById('num-' + m.key);
      const rngEl = document.getElementById('rng-' + m.key);
      if (numEl && document.activeElement !== numEl) numEl.value = state[m.key];
      if (rngEl) rngEl.value = Math.min(m.max, state[m.key]);
    });
  }

  function renderFeedback() {
    const box = document.getElementById('challenge-feedback');
    if (!box) return;
    if (!state.lastCheck) {
      box.innerHTML = '';
      return;
    }
    const r = state.lastCheck;
    const hintText = getHint(state.hintLevel, r.additiveDetected);
    box.innerHTML =
      '<div class="feedback ' + r.kind + '" role="status" aria-live="polite">' +
        '<strong>' + r.title + '</strong>' +
        '<div style="margin-top:4px;">' + r.summary + '</div>' +
        (r.items.length ? '<ul>' + r.items.map(it => '<li>' + it + '</li>').join('') + '</ul>' : '') +
      '</div>' +
      (!r.allCorrect && state.hintLevel < 3
        ? '<div style="margin-top:8px;"><button id="btn-hint" class="btn btn-mini" type="button" style="width:100%;">Ver pista ' + (state.hintLevel + 1) + ' de 3</button></div>'
        : '') +
      (hintText ? '<div class="hint-card">' + hintText + '</div>' : '');

    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        state.hintLevel = Math.min(3, state.hintLevel + 1);
        renderFeedback();
      });
    }
  }

  function renderModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    if (!showResetModal) {
      root.innerHTML = '';
      return;
    }
    root.innerHTML =
      '<div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reiniciar simulador">' +
        '<div class="modal-card">' +
          '<h2 style="margin:0 0 6px;font-size:1.05rem;">¿Reiniciar el simulador?</h2>' +
          '<p style="margin:0 0 14px;font-size:0.88rem;color:var(--muted);">Volverás a la tanda inicial de referencia (8 carretillas, 12 baldes y 2 atados).</p>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
            '<button id="btn-cancel-rst" class="btn btn-mini" type="button">Cancelar</button>' +
            '<button id="btn-ok-rst" class="btn btn-primary btn-mini" type="button">Reiniciar</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.getElementById('btn-cancel-rst').addEventListener('click', () => {
      showResetModal = false;
      renderModal();
    });
    document.getElementById('btn-ok-rst').addEventListener('click', () => {
      showResetModal = false;
      state = defaultState();
      if (scene) {
        scene.setUnmolded(false);
        scene.resetCamera();
      }
      syncMoldBtn();
      syncInputs();
      updateMix('tierra');
      renderFeedback();
      renderModal();
    });
  }

  function syncMoldBtn() {
    const btn = document.getElementById('btn-mold');
    if (!btn) return;
    btn.classList.toggle('active', state.unmolded);
    btn.textContent = state.unmolded ? 'Mostrar adobera' : 'Desmoldar bloque';
  }

  function mount() {
    const app = document.getElementById('app');
    const controlsHtml = MATERIALS.map(m =>
      '<div class="control-group">' +
        '<div class="control-head">' +
          '<div class="mat-title"><span class="mat-swatch" style="background:' + m.color + ';"></span><span>' + m.label + '</span> <span class="mat-unit">(' + m.unit + ')</span></div>' +
          '<div class="stepper">' +
            '<button class="btn btn-mini" type="button" data-step="-1" data-key="' + m.key + '" aria-label="Restar ' + m.label + '">−</button>' +
            '<input id="num-' + m.key + '" class="num-input" type="text" inputmode="decimal" value="' + state[m.key] + '" aria-label="Cantidad de ' + m.label + ' en ' + m.unit + '" />' +
            '<button class="btn btn-mini" type="button" data-step="1" data-key="' + m.key + '" aria-label="Sumar ' + m.label + '">+</button>' +
          '</div>' +
        '</div>' +
        '<input id="rng-' + m.key + '" class="range-slider ' + m.cls + '" type="range" min="0" max="' + m.max + '" step="1" value="' + Math.min(m.max, state[m.key]) + '" aria-label="Deslizador de ' + m.label + '" />' +
      '</div>'
    ).join('');

    app.innerHTML =
      '<header class="topbar">' +
        '<div>' +
          '<h1 class="brand-title">Laboratorio de Adobes · Puno</h1>' +
          '<p class="brand-sub">Simulador interactivo 3D de mezcla y proporción</p>' +
        '</div>' +
        '<div class="top-actions">' +
          '<button id="btn-reset" class="btn btn-ghost" type="button">Reiniciar</button>' +
        '</div>' +
      '</header>' +

      '<main class="layout">' +
        '<section class="stage-col">' +
          '<div class="card stage-card">' +
            '<div class="viewport-wrap">' +
              '<div id="scene-host" style="width:100%;height:100%;"></div>' +
              '<div class="hud-top">' +
                '<div id="mix-pill" class="status-pill" data-state="ok"><span class="status-dot"></span><span id="mix-pill-text">Mezcla equilibrada</span></div>' +
                '<div class="hud-btns">' +
                  '<button id="btn-mold" class="hud-btn" type="button">Desmoldar bloque</button>' +
                  '<button id="btn-cam" class="hud-btn" type="button">Centrar</button>' +
                '</div>' +
              '</div>' +
              '<div class="hud-bottom">' +
                '<span class="hud-tip">Arrastra para girar · Pellizca o usa rueda para acercar</span>' +
              '</div>' +
            '</div>' +
            '<div class="mix-summary">' +
              '<span id="mix-summary-text">La relación entre tierra, agua y paja (ichu) mantiene una consistencia uniforme y firme.</span>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="controls-col">' +
          '<div class="card">' +
            '<div class="ref-banner">' +
              '<strong>Referencia (40 adobes):</strong>' +
              '<div class="ref-tags">' +
                '<span class="ref-tag">8 carretillas tierra</span>' +
                '<span class="ref-tag">12 baldes agua</span>' +
                '<span class="ref-tag">2 atados paja</span>' +
              '</div>' +
            '</div>' +

            controlsHtml +

            '<div class="quick-row">' +
              '<button id="btn-ref" class="btn btn-mini" type="button">Cargar referencia (40 adobes)</button>' +
              '<button id="btn-empty" class="btn btn-mini" type="button">Vaciar</button>' +
            '</div>' +

            '<div class="challenge-box">' +
              '<h2>Reto: ¿cuánto necesitas para 300 adobes?</h2>' +
              '<p>Ajusta o escribe tus cantidades arriba y comprueba si conservan la proporción para producir 300 adobes.</p>' +
              '<button id="btn-check-300" class="btn btn-primary" type="button" style="width:100%;">Probar esta mezcla para 300 adobes</button>' +
              '<div id="challenge-feedback"></div>' +
            '</div>' +

            '<p class="micro-note">Simulación simbólica con fines educativos. Las proporciones reales varían según el tipo de suelo, la humedad y los saberes de cada familia en Puno.</p>' +
          '</div>' +
        '</section>' +
      '</main>' +
      '<div id="modal-root"></div>';

    scene = window.createAdobeScene3D(document.getElementById('scene-host'));
    scene.setUnmolded(state.unmolded);
    syncMoldBtn();
    updateMix(null);

    document.getElementById('btn-mold').addEventListener('click', () => {
      state.unmolded = !state.unmolded;
      scene.setUnmolded(state.unmolded);
      syncMoldBtn();
      saveState(state);
    });
    document.getElementById('btn-cam').addEventListener('click', () => scene.resetCamera());
    document.getElementById('btn-reset').addEventListener('click', () => {
      showResetModal = true;
      renderModal();
    });

    MATERIALS.forEach(m => {
      const rng = document.getElementById('rng-' + m.key);
      const num = document.getElementById('num-' + m.key);

      rng.addEventListener('input', () => {
        const nextVal = Number(rng.value);
        const increased = nextVal > state[m.key];
        state[m.key] = nextVal;
        num.value = nextVal;
        updateMix(increased ? m.key : null);
      });

      num.addEventListener('input', () => {
        const nextVal = parseNum(num.value);
        const increased = nextVal > state[m.key];
        state[m.key] = nextVal;
        rng.value = Math.min(m.max, nextVal);
        updateMix(increased ? m.key : null);
      });
    });

    document.querySelectorAll('[data-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.key;
        const delta = Number(btn.dataset.step);
        state[k] = Math.max(0, Math.round((state[k] + delta) * 100) / 100);
        syncInputs();
        updateMix(delta > 0 ? k : null);
      });
    });

    document.getElementById('btn-ref').addEventListener('click', () => {
      state.tierra = 8;
      state.agua = 12;
      state.paja = 2;
      state.lastCheck = null;
      state.hintLevel = 0;
      syncInputs();
      updateMix('tierra');
      renderFeedback();
    });

    document.getElementById('btn-empty').addEventListener('click', () => {
      state.tierra = 0;
      state.agua = 0;
      state.paja = 0;
      state.lastCheck = null;
      state.hintLevel = 0;
      syncInputs();
      updateMix(null);
      renderFeedback();
    });

    document.getElementById('btn-check-300').addEventListener('click', () => {
      state.lastCheck = validateFor300(state.tierra, state.agua, state.paja);
      renderFeedback();
    });
  }

  mount();
})();

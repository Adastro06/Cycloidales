(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // ------------------------------------------------------------------
  // Schema for parametric inputs (shared by Sidebar and Guided Wizard)
  // ------------------------------------------------------------------
  const SECTIONS = [
    {
      id: "crown",
      title: "1. Corona y Perfil Cicloidal",
      open: true,
      fields: [
        { key: "output_mode", label: "Arreglo mecánico", type: "segmented", options: [{ value: "shaft", label: "Flecha (carcasa fija)" }, { value: "housing", label: "Carcasa (discos fijos)" }] },
        { key: "reduction_ratio", label: "Relación base (N)", unit: "lób.", type: "int", min: 2, max: 60, step: 1, tip: "Número de lóbulos N; pines de corona Z = N + 1. Salida flecha: i=N; salida carcasa: i=Z." },
        { key: "pitch_radius_Rp_mm", label: "Radio primitivo (Rp)", unit: "mm", type: "float", min: 15, max: 250, step: 0.5 },
        { key: "k1_factor", label: "Factor K1", unit: "", type: "float", min: 0.10, max: 0.95, step: 0.01, tip: "Define la excentricidad e = K1 · Rp / Z (óptimo ~0.45–0.70)." },
        { key: "roller_to_pitch_ratio_f", label: "Fracción rodillo (f)", unit: "", type: "float", min: 0.12, max: 0.65, step: 0.01, showIf: (p) => p.pin_radius_Rr_mm === null },
        { key: "pin_radius_Rr_mm", label: "Radio rodillo (Rr)", unit: "mm", type: "float", min: 0.5, max: 35, step: 0.1, autoKey: "suggested_Rr_mm" },
        { key: "profile_clearance_mm", label: "Holgura radial", unit: "mm", type: "float", min: 0, max: 1.0, step: 0.01 },
      ],
    },
    {
      id: "discs",
      title: "2. Discos y Salida",
      open: true,
      fields: [
        { key: "disc_count", label: "Cantidad de discos", type: "segmented", options: [{ value: 1, label: "1 disco" }, { value: 2, label: "2 discos (180°)" }] },
        { key: "disc_thickness_mm", label: "Espesor disco (t)", unit: "mm", type: "float", min: 2, max: 50, step: 0.5 },
        { key: "disc_spacing_mm", label: "Separación discos", unit: "mm", type: "float", min: 0, max: 25, step: 0.5, showIf: (p) => p.disc_count === 2 },
        { key: "output_pin_count", label: "Pines de salida", unit: "", type: "int", min: 2, max: 16, step: 1 },
        { key: "output_pin_diameter_mm", label: "Ø Pin de salida", unit: "mm", type: "float", min: 1.5, max: 30, step: 0.25 },
        { key: "output_carrier_thickness_mm", label: "Espesor plato salida", unit: "mm", type: "float", min: 2, max: 35, step: 0.5, tip: "Espesor independiente de la pared del plato conectado a los pines y eje de salida." },
        { key: "output_pitch_radius_mm", label: "Radio salida (Rsal)", unit: "mm", type: "float", min: 5, max: 180, step: 0.5, autoKey: "suggested_output_pitch_radius_mm" },
      ],
    },
    {
      id: "housing",
      title: "3. Ejes y Carcasa (Corte A–A)",
      open: false,
      fields: [
        { key: "input_shaft_diameter_mm", label: "Ø Eje entrada", unit: "mm", type: "float", min: 3, max: 60, step: 0.5 },
        { key: "eccentric_bearing_od_mm", label: "Ø Rod. excéntrico", unit: "mm", type: "float", min: 8, max: 120, step: 0.5 },
        { key: "output_shaft_diameter_mm", label: "Ø Eje salida", unit: "mm", type: "float", min: 4, max: 80, step: 0.5 },
        { key: "housing_wall_mm", label: "Pared carcasa", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "flange_thickness_mm", label: "Espesor tapa frontal", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "rear_wall_thickness_mm", label: "Espesor pared trasera", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "axial_clearance_mm", label: "Holgura axial", unit: "mm", type: "float", min: 0.1, max: 8, step: 0.1 },
      ],
    },
    {
      id: "operation",
      title: "4. Operación y Tolerancias",
      open: false,
      fields: [
        { key: "input_rpm", label: "RPM de entrada", unit: "rpm", type: "float", min: 0, max: 10000, step: 50 },
        { key: "input_torque_nm", label: "Par de entrada", unit: "N·m", type: "float", min: 0, max: 500, step: 0.5 },
        { key: "min_pin_clearance_mm", label: "Holgura mín. pines", unit: "mm", type: "float", min: 0.1, max: 10, step: 0.1 },
        { key: "min_wall_thickness_mm", label: "Pared mín. disco", unit: "mm", type: "float", min: 0.5, max: 15, step: 0.5 },
      ],
    },
  ];

  // ------------------------------------------------------------------
  // 2D Element Definitions (Visibility, Color, Opacity, Line, Fill)
  // ------------------------------------------------------------------
  const ELEMENTS_2D = [
    { key: "disc1", label: "Disco cicloidal 1", defaultColor: "#38bdf8", strokeVar: "--cad-disc1-stroke", fillVar: "--cad-disc1-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "disc2", label: "Disco cicloidal 2 (180°)", defaultColor: "#fb923c", strokeVar: "--cad-disc2-stroke", fillVar: "--cad-disc2-fill", fillCapable: true, lineCapable: true, defaultDash: "dashed", layerSync: "disc2" },
    { key: "pins", label: "Pines de corona (Z)", defaultColor: "#34d399", strokeVar: "--cad-pin-stroke", fillVar: "--cad-pin-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "outputHoles", label: "Barrenos de salida", defaultColor: "#38bdf8", strokeVar: "--cad-disc1-stroke", fillVar: null, fillCapable: false, lineCapable: true, defaultDash: "auto" },
    { key: "outputPins", label: "Pines de salida", defaultColor: "#c084fc", strokeVar: "--cad-out-stroke", fillVar: "--cad-out-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "carrier", label: "Plato de salida (A–A)", defaultColor: "#c084fc", strokeVar: "--cad-out-stroke", fillVar: "--cad-out-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "housing", label: "Carcasa y tapas", defaultColor: "#94a3b8", strokeVar: "--cad-housing-stroke", fillVar: "--cad-housing-fill", fillCapable: true, lineCapable: true, defaultDash: "solid", layerSync: "housing" },
    { key: "bearing", label: "Rodamiento excéntrico", defaultColor: "#facc15", strokeVar: "--cad-bearing-stroke", fillVar: "--cad-bearing-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "cam", label: "Levas excéntricas", defaultColor: "#eab308", strokeVar: null, fillVar: null, fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "shafts", label: "Ejes (entrada / salida)", defaultColor: "#cbd5e1", strokeVar: "--cad-shaft-stroke", fillVar: "--cad-shaft-fill", fillCapable: true, lineCapable: true, defaultDash: "solid" },
    { key: "axes", label: "Ejes ISO y círc. primitivos", defaultColor: "#fbbf24", strokeVar: "--cad-centerline", fillVar: null, fillCapable: false, lineCapable: true, defaultDash: "dashdot", layerSync: "axes" },
    { key: "dims", label: "Cotas principales", defaultColor: "#e2e8f0", strokeVar: "--cad-dim", fillVar: null, fillCapable: false, lineCapable: false, defaultDash: "solid", layerSync: "dims" },
    { key: "fabDims", label: "Cotas de fabricación", defaultColor: "#e2e8f0", strokeVar: "--cad-dim", fillVar: null, fillCapable: false, lineCapable: false, defaultDash: "solid", layerSync: "fabDims" },
    { key: "hatch", label: "Rayado de sección (A–A)", defaultColor: "#94a3b8", strokeVar: null, fillVar: null, fillCapable: false, lineCapable: false, defaultDash: "solid", layerSync: "hatch" },
  ];

  function createDefaultElemStyles() {
    const out = {};
    ELEMENTS_2D.forEach((def) => {
      out[def.key] = {
        visible: true,
        color: def.defaultColor,
        customColor: false,
        opacity: 1.0,
        strokeScale: 1.0,
        dash: "auto", // "auto" | "solid" | "dashed" | "dashdot"
        fill: true,
      };
    });
    return out;
  }

  // ------------------------------------------------------------------
  // Application State
  // ------------------------------------------------------------------
  const state = {
    params: null,
    dims: null,
    profile: [],
    equations: null,
    presets: {},
    activePreset: "compact_10",
    theme: "dark",
    layout: "triple",
    stage: 4, // 1=Corona, 2=Disco, 3=Salida, 4=Completo
    iso3d: null,
    layers: { dims: true, fabDims: true, axes: true, disc2: true, housing: true, hatch: true },
    elemStyles: createDefaultElemStyles(),
    viewVis: { front: {}, side: {}, iso: {} },
    selectedElem: null,
    emphasizedElem: null,
    measure: {
      mode: "pan", // "pan" | "distance" | "angle" | "radius"
      snap: true,
      osnap: {
        endpoint: true,
        midpoint: true,
        center: true,
        quadrant: true,
        intersection: true,
        nearest: false,
      },
      activeView: null,
      draftPts: [],
      hoverPt: null,
      items: [],
      nextId: 1,
    },
    angleDeg: 0,
    playing: false,
    speed: 1,
    speeds: [0.5, 1, 2],
    wizStep: 1,
    wizOpen: false,
    cam: {
      front: { cx: 0, cy: 0, zoom: 1, userMoved: false },
      side: { cx: 0, cy: 0, zoom: 1, userMoved: false },
    },
    pendingCompute: false,
    computeTimer: null,
    animRaf: null,
    lastFrameTime: 0,
  };

  function getElemDef(key) {
    return ELEMENTS_2D.find((e) => e.key === key);
  }

  function getElemStyle(key) {
    return state.elemStyles[key] || { visible: true, color: "#94a3b8", customColor: false, opacity: 1, strokeScale: 1, dash: "auto", fill: true };
  }

  function isElemVisible(key) {
    const st = getElemStyle(key);
    if (!st.visible) return false;
    if (key in state.layers && !state.layers[key]) return false;
    return true;
  }

  function isElemVisibleIn(key, viewName) {
    if (!isElemVisible(key)) return false;
    const map = state.viewVis && state.viewVis[viewName];
    if (map && key in map) return !!map[key];
    return true;
  }

  function hexToRgba(hex, alpha) {
    const h = String(hex || "#38bdf8").replace("#", "");
    if (h.length !== 6) return hex;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }

  function elemStroke(key, fallback) {
    const st = getElemStyle(key);
    const def = getElemDef(key);
    if (st.customColor) return st.color;
    return fallback || (def && def.strokeVar ? `var(${def.strokeVar})` : st.color);
  }

  function elemFill(key, fallback, customAlpha = 0.22) {
    const st = getElemStyle(key);
    if (!st.fill) return "none";
    const def = getElemDef(key);
    if (st.customColor) return hexToRgba(st.color, customAlpha);
    return fallback || (def && def.fillVar ? `var(${def.fillVar})` : hexToRgba(st.color, customAlpha));
  }

  function elemWidth(key, basePx, inv) {
    return basePx * getElemStyle(key).strokeScale * inv;
  }

  function elemDash(key, inv, defaultDash = "") {
    const dash = getElemStyle(key).dash;
    if (dash === "solid") return "";
    if (dash === "dashed") return `${4.8 * inv} ${2.8 * inv}`;
    if (dash === "dashdot") return `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`;
    return defaultDash;
  }

  function applyElemStrokeAttrs(attrs, key, basePx, inv, fallbackColor = null, defaultDash = "") {
    const st = getElemStyle(key);
    const isSel = state.selectedElem === key;
    const hasEmph = state.emphasizedElem !== null;
    const isEmph = state.emphasizedElem === key;
    const emphDim = hasEmph && !isEmph ? 0.16 : 1.0;
    const strokeBoost = isEmph ? 1.45 : isSel ? 1.32 : 1.0;

    attrs["data-elem-key"] = key;
    attrs.stroke = elemStroke(key, fallbackColor);
    attrs["stroke-width"] = elemWidth(key, basePx * strokeBoost, inv);
    attrs["stroke-opacity"] = st.opacity * emphDim;
    const d = elemDash(key, inv, defaultDash);
    if (d) attrs["stroke-dasharray"] = d;
    if ("fill" in attrs && attrs.fill !== "none") {
      attrs["fill-opacity"] = st.opacity * emphDim;
    }
    return attrs;
  }

  // Fallback computation in case opened outside pywebview for debugging
  function hasBridge() {
    return !!(window.pywebview && window.pywebview.api);
  }

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmt(num, dec = 2) {
    if (num === null || num === undefined || Number.isNaN(Number(num))) return "—";
    return Number(num).toFixed(dec);
  }

  function showToast(msg, kind = "ok") {
    const box = $("toastContainer");
    const t = document.createElement("div");
    t.className = `toast ${kind}`;
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  // ------------------------------------------------------------------
  // Compute bridge (Python single source of truth)
  // ------------------------------------------------------------------
  async function requestCompute(immediate = false) {
    if (!hasBridge() || !state.params) return;
    if (state.computeTimer) {
      clearTimeout(state.computeTimer);
      state.computeTimer = null;
    }
    const exec = async () => {
      try {
        const res = await window.pywebview.api.compute_design(state.params);
        if (!res.ok) {
          showToast("Error de cálculo: " + res.error, "err");
          return;
        }
        state.dims = res.dims;
        state.profile = res.profile;
        state.equations = res.equations;
        // Keep auto fields visually updated without overwriting null in params
        syncDisplayedValues();
        updateAllUI();
      } catch (e) {
        console.error(e);
      }
    };
    if (immediate) {
      await exec();
    } else {
      state.computeTimer = setTimeout(exec, 20);
    }
  }

  // ------------------------------------------------------------------
  // Dynamic Control Builder (Sidebar & Wizard)
  // ------------------------------------------------------------------
  function buildFieldControl(field, container, sourceTag) {
    const wrap = document.createElement("div");
    wrap.className = "field";
    wrap.dataset.fieldKey = field.key;
    wrap.dataset.source = sourceTag;

    if (field.type === "segmented") {
      const row = document.createElement("div");
      row.className = "field-row";
      const lbl = document.createElement("label");
      lbl.textContent = field.label;
      row.appendChild(lbl);
      wrap.appendChild(row);

      const seg = document.createElement("div");
      seg.className = "segmented";
      field.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = opt.label;
        btn.dataset.segValue = String(opt.value);
        btn.addEventListener("click", () => {
          state.params[field.key] = opt.value;
          if (field.key === "disc_count" && opt.value === 2 && (!state.params.disc_spacing_mm || state.params.disc_spacing_mm <= 0)) {
            state.params.disc_spacing_mm = 2.0;
          }
          syncDisplayedValues();
          requestCompute(true);
        });
        seg.appendChild(btn);
      });
      wrap.appendChild(seg);
      container.appendChild(wrap);
      return;
    }

    const row = document.createElement("div");
    row.className = "field-row";
    const lbl = document.createElement("label");
    lbl.textContent = field.label;
    if (field.tip) lbl.title = field.tip;
    row.appendChild(lbl);

    const right = document.createElement("div");
    right.className = "num-input-wrap";

    if (field.autoKey) {
      const autoBtn = document.createElement("button");
      autoBtn.type = "button";
      autoBtn.className = "auto-chip";
      autoBtn.textContent = "Auto";
      autoBtn.title = "Alternar cálculo automático / manual";
      autoBtn.addEventListener("click", () => {
        if (state.params[field.key] === null) {
          state.params[field.key] = state.dims ? Number(state.dims[field.autoKey]) : field.min;
        } else {
          state.params[field.key] = null;
        }
        syncDisplayedValues();
        requestCompute(true);
      });
      right.appendChild(autoBtn);
    }

    const numInput = document.createElement("input");
    numInput.type = "number";
    numInput.className = "num-input";
    numInput.min = String(field.min);
    numInput.max = String(field.max);
    numInput.step = String(field.step);
    numInput.addEventListener("input", () => {
      const raw = numInput.value.trim();
      if (raw === "") return;
      let val = field.type === "int" ? parseInt(raw, 10) : parseFloat(raw);
      if (Number.isNaN(val)) return;
      val = Math.max(field.min, Math.min(field.max, val));
      state.params[field.key] = val;
      syncOtherInputs(field.key, val, numInput);
      requestCompute(false);
    });
    right.appendChild(numInput);

    if (field.unit) {
      const u = document.createElement("span");
      u.className = "hint-unit";
      u.textContent = field.unit;
      right.appendChild(u);
    }

    row.appendChild(right);
    wrap.appendChild(row);

    const range = document.createElement("input");
    range.type = "range";
    range.min = String(field.min);
    range.max = String(field.max);
    range.step = String(field.step);
    range.addEventListener("input", () => {
      const val = field.type === "int" ? parseInt(range.value, 10) : parseFloat(range.value);
      state.params[field.key] = val;
      syncOtherInputs(field.key, val, range);
      requestCompute(false);
    });
    wrap.appendChild(range);

    container.appendChild(wrap);
  }

  function syncOtherInputs(key, val, originEl) {
    document.querySelectorAll(`.field[data-field-key="${key}"]`).forEach((wrap) => {
      const num = wrap.querySelector(".num-input");
      const rng = wrap.querySelector('input[type="range"]');
      if (num && num !== originEl) num.value = String(val);
      if (rng && rng !== originEl) rng.value = String(val);
    });
  }

  function buildSidebar() {
    const host = $("sidebarControls");
    host.innerHTML = "";
    SECTIONS.forEach((sec) => {
      const acc = document.createElement("div");
      acc.className = `acc-section${sec.open ? "" : " closed"}`;

      const trig = document.createElement("button");
      trig.type = "button";
      trig.className = "acc-trigger";
      trig.innerHTML = `<span>${sec.title}</span><span class="chevron">▾</span>`;
      trig.addEventListener("click", () => acc.classList.toggle("closed"));
      acc.appendChild(trig);

      const body = document.createElement("div");
      body.className = "acc-body";
      sec.fields.forEach((f) => buildFieldControl(f, body, "sidebar"));
      acc.appendChild(body);
      host.appendChild(acc);
    });
  }

  function findFieldDef(key) {
    for (const s of SECTIONS) {
      for (const f of s.fields) {
        if (f.key === key) return f;
      }
    }
    return null;
  }

  function syncDisplayedValues() {
    if (!state.params) return;
    document.querySelectorAll(".field[data-field-key]").forEach((wrap) => {
      const key = wrap.dataset.fieldKey;
      const def = findFieldDef(key);
      if (!def) return;

      if (def.showIf) {
        wrap.classList.toggle("hidden", !def.showIf(state.params));
      }

      if (def.type === "segmented") {
        wrap.querySelectorAll("button[data-seg-value]").forEach((b) => {
          b.classList.toggle("active", String(b.dataset.segValue) === String(state.params[key]));
        });
        return;
      }

      const isAuto = def.autoKey && state.params[key] === null;
      const autoBtn = wrap.querySelector(".auto-chip");
      if (autoBtn) autoBtn.classList.toggle("on", !!isAuto);

      const displayVal = isAuto
        ? (state.dims ? Number(state.dims[def.autoKey]) : def.min)
        : Number(state.params[key]);

      const num = wrap.querySelector(".num-input");
      const rng = wrap.querySelector('input[type="range"]');
      if (num) {
        if (document.activeElement !== num) {
          num.value = def.type === "int" ? String(Math.round(displayVal)) : String(Number(displayVal.toFixed(3)));
        }
        num.disabled = !!isAuto;
      }
      if (rng) {
        rng.value = String(displayVal);
        rng.disabled = !!isAuto;
      }
    });
  }

  // ------------------------------------------------------------------
  // Wizard
  // ------------------------------------------------------------------
  function renderWizardStep(step) {
    state.wizStep = step;
    document.querySelectorAll(".wiz-step-ind").forEach((b) => {
      const n = Number(b.dataset.wizStep);
      b.classList.toggle("active", n === step);
      b.classList.toggle("done", n < step);
    });

    // Progressively build up the live 2D diagram behind the wizard!
    const stageMap = { 1: 2, 2: 3, 3: 4 };
    setStage(stageMap[step] || 4, true);

    const previewTexts = {
      1: "Vista previa en vivo · Corona de pines y perfil cicloidal base",
      2: "Vista previa en vivo · Discos balanceados y barrenos de salida",
      3: "Vista previa en vivo · Ensamble completo con corte lateral A–A",
    };
    $("wizPreviewText").textContent = previewTexts[step];

    const body = $("wizBody");
    body.innerHTML = "";

    if (step === 1) {
      const lbl = document.createElement("div");
      lbl.style.cssText = "font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;";
      lbl.textContent = "Plantilla inicial rápida";
      body.appendChild(lbl);

      const grid = document.createElement("div");
      grid.className = "wiz-presets";
      Object.entries(state.presets).forEach(([id, preset]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `wiz-preset-btn${state.activePreset === id ? " active" : ""}`;
        btn.innerHTML = `<strong>${preset.label}</strong><span>${preset.description}</span>`;
        btn.addEventListener("click", () => applyPreset(id));
        grid.appendChild(btn);
      });
      body.appendChild(grid);

      SECTIONS[0].fields.forEach((f) => buildFieldControl(f, body, "wizard"));
    } else if (step === 2) {
      const note = document.createElement("div");
      note.style.cssText = "font-size:11.5px;color:var(--text-muted);line-height:1.4;";
      note.textContent = "El diseño con 2 discos desfasados 180° cancela la vibración radial y duplica la capacidad de par.";
      body.appendChild(note);
      SECTIONS[1].fields.forEach((f) => buildFieldControl(f, body, "wizard"));
    } else {
      const note = document.createElement("div");
      note.style.cssText = "font-size:11.5px;color:var(--text-muted);line-height:1.4;";
      note.textContent = "Ajusta los diámetros de ejes, rodamiento excéntrico y carcasa para definir el corte lateral A–A.";
      body.appendChild(note);
      SECTIONS[2].fields.forEach((f) => buildFieldControl(f, body, "wizard"));
      const opHead = document.createElement("div");
      opHead.style.cssText = "font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;margin-top:4px;";
      opHead.textContent = "Operación (opcional)";
      body.appendChild(opHead);
      buildFieldControl(SECTIONS[3].fields[0], body, "wizard");
      buildFieldControl(SECTIONS[3].fields[1], body, "wizard");
    }

    // Live KPI mini-strip inside wizard
    if (state.dims) {
      const strip = document.createElement("div");
      strip.className = "wiz-summary-strip mono";
      strip.innerHTML = `
        <div><span>Lóbulos / Pines</span><strong>${state.dims.lobes_N} / ${state.dims.pins_Z}</strong></div>
        <div><span>Excentricidad e</span><strong>${fmt(state.dims.eccentricity_e_mm, 3)} mm</strong></div>
        <div><span>Ø Ext. carcasa</span><strong>${fmt(state.dims.housing_outer_radius_mm * 2, 1)} mm</strong></div>
      `;
      body.appendChild(strip);
    }

    $("wizBack").disabled = step === 1;
    $("wizNext").textContent = step === 3 ? "Finalizar y editar en 2D ✓" : "Siguiente →";
    syncDisplayedValues();
  }

  function openWizard(step = 1) {
    state.wizOpen = true;
    $("wizardBackdrop").classList.remove("hidden");
    renderWizardStep(step);
  }

  function closeWizard() {
    state.wizOpen = false;
    $("wizardBackdrop").classList.add("hidden");
    setStage(4, true);
    fitAllViews();
  }

  // ------------------------------------------------------------------
  // Presets
  // ------------------------------------------------------------------
  async function applyPreset(presetKey) {
    const preset = state.presets[presetKey];
    if (!preset) return;
    state.activePreset = presetKey;
    state.params = JSON.parse(JSON.stringify(preset.params));
    $("presetSelect").value = presetKey;
    syncDisplayedValues();
    await requestCompute(true);
    fitAllViews();
    if (state.wizOpen) renderWizardStep(state.wizStep);
  }

  // ------------------------------------------------------------------
  // Stage, Layers, Layout
  // ------------------------------------------------------------------
  function setStage(stage, redraw = true) {
    state.stage = stage;
    document.querySelectorAll("[data-stage]").forEach((b) => {
      b.classList.toggle("on", Number(b.dataset.stage) === stage);
    });
    if (redraw) renderViews();
  }

  function setLayout(layout) {
    state.layout = layout;
    const grid = $("viewportsGrid");
    grid.className = "viewports-grid";
    if (layout === "triple") grid.classList.add("layout-triple");
    if (layout === "split") grid.classList.add("layout-split");
    if (layout === "front") grid.classList.add("layout-front");
    if (layout === "side") grid.classList.add("layout-side");
    if (layout === "iso") grid.classList.add("layout-iso");
    document.querySelectorAll("[data-layout]").forEach((b) => {
      b.classList.toggle("on", b.dataset.layout === layout);
    });
    requestAnimationFrame(() => {
      fitAllViews();
      if (state.iso3d) state.iso3d.render();
    });
  }

  // ------------------------------------------------------------------
  // Update UI panels (Top bar, KPIs, Diagnostics, Equations, Titleblock)
  // ------------------------------------------------------------------
  function updateAllUI() {
    const d = state.dims;
    if (!d) return;

    // Top spec badge
    const modeTag = d.output_mode === "housing" ? "Salida carcasa" : "Salida flecha";
    $("topSpecBadge").textContent = `i=${d.effective_ratio}:1 (${modeTag}) · N=${d.lobes_N} · Z=${d.pins_Z} · ${d.disc_count} disco${d.disc_count > 1 ? "s" : ""}`;

    // Status pill
    const errs = d.diagnostics.filter((x) => x.level === "error").length;
    const warns = d.diagnostics.filter((x) => x.level === "warning").length;
    const pill = $("topStatusPill");
    pill.className = "status-pill";
    if (errs > 0) {
      pill.classList.add("err");
      $("topStatusText").textContent = `${errs} error${errs > 1 ? "es" : ""}`;
    } else if (warns > 0) {
      pill.classList.add("warn");
      $("topStatusText").textContent = `${warns} aviso${warns > 1 ? "s" : ""}`;
    } else {
      pill.classList.add("ok");
      $("topStatusText").textContent = "Diseño válido";
    }

    const badge = $("diagBadge");
    badge.textContent = String(d.diagnostics.length);
    badge.className = "tab-count" + (errs > 0 ? " err" : warns > 0 ? " warn" : "");

    // KPI grid
    const phaseDeg = 180 / d.lobes_N;
    const kpis = [
      { label: "Relación efectiva (i)", val: `${d.effective_ratio}:1`, sub: `${d.output_mode === "housing" ? "Carcasa gira (+)" : "Flecha gira (-)"} · N=${d.lobes_N} / Z=${d.pins_Z}` },
      { label: "Excentricidad (e)", val: `${fmt(d.eccentricity_e_mm, 3)} mm`, sub: `K1 = ${fmt(d.k1_factor, 2)} · 2e = ${fmt(d.eccentricity_e_mm * 2, 3)}` },
      { label: "Fase Disco 2 (180°)", val: d.disc_count === 2 ? `±${fmt(phaseDeg, 2)}°` : "N/A (1 disco)", sub: d.disc_count === 2 ? `360°/(2N) · Δ centros ${fmt(d.eccentricity_e_mm * 2, 2)} mm` : "Activa 2 discos para balanceo" },
      { label: "Rodillos corona", val: `Ø${fmt(d.pin_diameter_Dr_mm, 2)} mm`, sub: `Paso ${fmt(d.pin_chord_pitch_mm, 2)} · Holg. ${fmt(d.pin_clearance_mm, 2)}`, cls: d.pin_clearance_mm <= 0 ? "err" : d.pin_clearance_mm < state.params.min_pin_clearance_mm ? "warn" : "" },
      { label: "Ø Ext. carcasa", val: `Ø${fmt(d.housing_outer_radius_mm * 2, 1)} mm`, sub: `Int. Ø${fmt(d.housing_inner_radius_mm * 2, 1)} mm` },
      { label: "Ancho total carcasa", val: `${fmt(d.total_housing_width_mm, 1)} mm`, sub: `${d.disc_count} × ${fmt(d.disc_thickness_mm, 1)} mm` },
      { label: "Barrenos salida", val: `${d.output_pin_count} × Ø${fmt(d.output_hole_diameter_mm, 2)}`, sub: `R=${fmt(d.output_pitch_radius_mm, 2)} · Pin Ø${fmt(d.output_pin_diameter_mm, 1)}` },
      { label: "Curvatura mín. / Margen", val: `${fmt(d.min_curvature_radius_mm, 2)} mm`, sub: `Margen ${fmt(d.undercut_margin_mm, 2)} mm`, cls: d.undercut_risk ? "err" : d.undercut_margin_mm < 0.8 ? "warn" : "" },
      { label: "Paredes críticas disco", val: `${fmt(Math.min(d.output_web_to_web_mm, d.output_web_to_center_mm, d.output_web_to_valley_mm), 2)} mm`, sub: `P-P ${fmt(d.output_web_to_web_mm, 1)} · C ${fmt(d.output_web_to_center_mm, 1)} · V ${fmt(d.output_web_to_valley_mm, 1)}`, cls: Math.min(d.output_web_to_web_mm, d.output_web_to_center_mm, d.output_web_to_valley_mm) < 0 ? "err" : Math.min(d.output_web_to_web_mm, d.output_web_to_center_mm, d.output_web_to_valley_mm) < state.params.min_wall_thickness_mm ? "warn" : "" },
      { label: "Vel. salida", val: `${fmt(d.output_rpm, 1)} rpm`, sub: `Entrada ${fmt(d.input_rpm, 0)} rpm` },
      { label: "Par salida est. (η=90%)", val: `${fmt(d.output_torque_nm, 1)} N·m`, sub: d.est_max_pin_force_n > 0 ? `F máx ≈ ${fmt(d.est_max_pin_force_n, 0)} N` : "Sin par definido" },
      { label: "Radios del disco", val: `${fmt(d.disc_valley_radius_mm, 1)} / ${fmt(d.disc_lobe_radius_mm, 1)}`, sub: "Valle / Cresta (mm)" },
      { label: "Área neta disco", val: `${fmt(d.disc_net_area_mm2 / 100, 1)} cm²`, sub: `Ejes Ø${fmt(d.input_shaft_diameter_mm, 1)} / Ø${fmt(d.output_shaft_diameter_mm, 1)}` },
    ];
    $("kpiGrid").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card ${k.cls || ""}"><div class="kpi-label">${k.label}</div><div class="kpi-val mono">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`
      )
      .join("");

    // Assembly & Phase guide tab
    renderAssemblyTab(d);

    // Diagnostics
    const diagList = $("diagList");
    if (d.diagnostics.length === 0) {
      diagList.innerHTML = `<div class="diag-item ok"><span class="diag-tag">OK</span><span>Todas las verificaciones geométricas (socavado, holgura entre pines, paredes entre barrenos y ajuste del eje excéntrico) se cumplen correctamente.</span></div>`;
    } else {
      diagList.innerHTML = d.diagnostics
        .map(
          (item) =>
            `<div class="diag-item ${item.level}"><span class="diag-tag">${item.level === "error" ? "Error" : item.level === "warning" ? "Aviso" : "Nota"}</span><span>${item.message}</span></div>`
        )
        .join("");
    }

    // Equations
    if (state.equations) {
      $("eqReadable").textContent = state.equations.readable;
      renderOnshapeBox();
    }

    // Title block table
    const modeDesc = d.output_mode === "housing"
      ? "Discos fijos (sin rotación) · Salida por carcasa"
      : "Carcasa fija · Salida por plato y flecha";
    $("tbTable").innerHTML = `
      <tr><th>Componente</th><td>Reductor Cicloidal · ${modeDesc} (${d.disc_count} disco${d.disc_count > 1 ? "s" : ""})</td></tr>
      <tr><th>Relación / Cinemática</th><td class="mono">i_ef = ${d.effective_ratio}:1 (${d.output_direction}) · N = ${d.lobes_N} lóbulos · Z = ${d.pins_Z} pines</td></tr>
      <tr><th>Corona y perfil</th><td class="mono">Rp = ${fmt(d.pitch_radius_Rp_mm, 2)} mm · Rr = ${fmt(d.pin_radius_Rr_mm, 3)} mm · e = ${fmt(d.eccentricity_e_mm, 3)} mm · c = ${fmt(d.profile_clearance_mm, 2)} mm</td></tr>
      <tr><th>Salida</th><td class="mono">${d.output_pin_count} × Ø${fmt(d.output_hole_diameter_mm, 2)} mm (pin Ø${fmt(d.output_pin_diameter_mm, 2)} mm) en R = ${fmt(d.output_pitch_radius_mm, 2)} mm</td></tr>
      <tr><th>Envolvente total</th><td class="mono">Ø${fmt(d.housing_outer_radius_mm * 2, 1)} mm × ${fmt(d.total_housing_width_mm, 1)} mm (carcasa)</td></tr>
    `;

    $("sideWidthInfo").textContent = `Ancho: ${fmt(d.total_housing_width_mm, 1)} mm`;

    // Rebuild 3D Isometric model when dimensions/profile update
    if (state.iso3d && state.iso3d.ok) {
      state.iso3d.theme = state.theme;
      state.iso3d.angleDeg = state.angleDeg;
      state.iso3d.setDesign(d, state.profile);
    }

    // Update wizard live strip if open
    if (state.wizOpen) {
      const strip = document.querySelector(".wiz-summary-strip");
      if (strip) {
        strip.innerHTML = `
          <div><span>Lóbulos / Pines</span><strong>${d.lobes_N} / ${d.pins_Z}</strong></div>
          <div><span>Excentricidad e</span><strong>${fmt(d.eccentricity_e_mm, 3)} mm</strong></div>
          <div><span>Ø Ext. carcasa</span><strong>${fmt(d.housing_outer_radius_mm * 2, 1)} mm</strong></div>
        `;
      }
    }

    renderViews();
  }

  // ------------------------------------------------------------------
  // Dual-Disc Phase & CAD Assembly Guide Tab
  // ------------------------------------------------------------------
  function buildAssemblyCopyText(d) {
    const N = d.lobes_N;
    const Z = d.pins_Z;
    const e = d.eccentricity_e_mm;
    const twoE = 2 * e;
    const phaseDeg = 180 / N;
    const nParity = N % 2 === 0 ? "par" : "impar";
    const zParity = Z % 2 === 1 ? "impar" : "par";
    const holeNote = N % 2 === 0
      ? `Como N=${N} es par (Z=${Z} impar), rotar el DXF/pieza 180° NO engrana. Debes rotar el Disco 2 ±${fmt(phaseDeg, 2)}° sobre su propio eje y cortar sus ${d.output_pin_count} barrenos de salida en la fase de los pines (no girados ${fmt(phaseDeg, 2)}° respecto al marco global).`
      : `Como N=${N} es impar (Z=${Z} par), rotar el Disco 2 ±${fmt(phaseDeg, 2)}° equivale en engrane a rotarlo 180° sobre su propio centro.`;
    return (
      `Guía de Fase y Ensamblaje CAD (Onshape) — Cycloidal Lab\n` +
      `i=${d.effective_ratio}:1 | N=${N} (${nParity}) | Z=${Z} (${zParity}) | Discos=${d.disc_count}\n` +
      `Excentricidad e = ${fmt(e, 3)} mm | Separación entre centros (2·e) = ${fmt(twoE, 3)} mm\n` +
      `Rotación de fase Disco 2: θ = 360°/(2·N) = ±${fmt(phaseDeg, 2)}° sobre su propio centro\n` +
      `Barrenos de salida: ${d.output_pin_count} × Ø${fmt(d.output_hole_diameter_mm, 2)} mm en PCD Ø${fmt(d.output_pitch_radius_mm * 2, 2)} mm (Pines Ø${fmt(d.output_pin_diameter_mm, 2)} mm)\n\n` +
      `Checklist de relaciones (Mates):\n` +
      `1. Desplaza el centro del Disco 2 exactamente ${fmt(e, 3)} mm en dirección opuesta (180°) al Disco 1 (distancia 2·e = ${fmt(twoE, 3)} mm).\n` +
      `2. Orienta el Disco 2 rotado ±${fmt(phaseDeg, 2)}° sobre su eje central (${holeNote})\n` +
      `3. Libera la concentricidad directa entre los barrenos de salida de ambos discos: deben verse desplazados ${fmt(twoE, 3)} mm (en media luna).\n` +
      `4. Cada disco debe tener sus ${d.output_pin_count} barrenos tangentes a los ${d.output_pin_count} pines de salida Ø${fmt(d.output_pin_diameter_mm, 2)} mm en PCD Ø${fmt(d.output_pitch_radius_mm * 2, 2)} mm.`
    );
  }

  function renderAssemblyTab(d) {
    const host = $("assemblyContent");
    const badge = $("asmBadge");
    if (!host || !d) return;

    const isDual = d.disc_count === 2;
    if (badge) {
      badge.textContent = isDual ? "2D" : "1D";
      badge.className = "tab-count" + (isDual ? " warn" : "");
    }

    const N = d.lobes_N;
    const Z = d.pins_Z;
    const e = d.eccentricity_e_mm;
    const twoE = 2 * e;
    const phaseDeg = 180 / N;
    const nParity = N % 2 === 0 ? "par" : "impar";
    const zParity = Z % 2 === 1 ? "impar" : "par";
    const pcdOut = d.output_pitch_radius_mm * 2;

    if (!isDual) {
      host.innerHTML = `
        <div class="asm-card">
          <div class="asm-card-head">Configuración actual: 1 disco</div>
          <div class="asm-text">
            No se requiere desfase de segundo disco. Para un reductor balanceado que cancele la vibración radial y duplique la capacidad de par, cambia a <b>2 discos (180°)</b> en la sección <i>2. Discos y Salida</i>.
          </div>
          <div class="asm-kv-grid mono">
            <div class="asm-kv"><span>Excentricidad (e)</span><strong>${fmt(e, 3)} mm</strong></div>
            <div class="asm-kv"><span>Si usas 2 discos: 2·e</span><strong>${fmt(twoE, 3)} mm</strong></div>
            <div class="asm-kv"><span>N / Z (paridad)</span><strong>${N} (${nParity}) / ${Z} (${zParity})</strong></div>
            <div class="asm-kv"><span>θ_fase futuro (180°/N)</span><strong>±${fmt(phaseDeg, 2)}°</strong></div>
          </div>
        </div>
        <div class="asm-card">
          <div class="asm-card-head">Pines y barrenos de salida</div>
          <div class="asm-kv-grid mono">
            <div class="asm-kv"><span>Barrenos en disco</span><strong>${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)}</strong></div>
            <div class="asm-kv"><span>Pines de salida</span><strong>${d.output_pin_count}×Ø${fmt(d.output_pin_diameter_mm, 2)}</strong></div>
            <div class="asm-kv"><span>PCD salida</span><strong>Ø${fmt(pcdOut, 2)} mm</strong></div>
            <div class="asm-kv"><span>Holgura radial (c)</span><strong>${fmt(d.profile_clearance_mm, 2)} mm</strong></div>
          </div>
        </div>
        <div class="asm-card">
          <div class="asm-card-head">Nota rápida de ensamblaje</div>
          <div class="asm-ok-box">
            Asegúrate de que el centro del disco coincida con la pista excéntrica (+${fmt(e, 3)} mm) y que sus ${d.output_pin_count} barrenos queden tangentes a los pines de salida sin bloquear su rotación relativa.
          </div>
        </div>
      `;
      return;
    }

    const parityBox = N % 2 === 0
      ? `<div class="asm-warn-box"><b>⚠ N=${N} par · Z=${Z} impar:</b> A 180° de un pin de corona hay un espacio entre dos pines. <b>NO</b> basta con desplazar una copia igual ni rotarla 180° (chocaría con los pines). Debes rotar el Disco 2 <b>±${fmt(phaseDeg, 2)}°</b> y cortar sus barrenos de salida alineados al marco de los pines (no girados ${fmt(phaseDeg, 2)}°).</div>`
      : `<div class="asm-ok-box"><b>✓ N=${N} impar · Z=${Z} par:</b> Rotar el Disco 2 <b>±${fmt(phaseDeg, 2)}°</b> equivale geométricamente en los lóbulos a rotarlo <b>180°</b> sobre su propio centro.</div>`;

    host.innerHTML = `
      <div class="asm-card">
        <div class="asm-card-head"><span>1. Fase geométrica (2 discos)</span></div>
        <div class="asm-kv-grid mono">
          <div class="asm-kv"><span>N lóbulos / Z pines</span><strong>${N} (${nParity}) / ${Z} (${zParity})</strong></div>
          <div class="asm-kv"><span>Excentricidad (e)</span><strong>${fmt(e, 3)} mm</strong></div>
          <div class="asm-kv"><span>Desfase excéntrica</span><strong>180° (2·e = ${fmt(twoE, 3)} mm)</strong></div>
          <div class="asm-kv"><span>θ_fase = 360°/(2·N)</span><strong>±${fmt(phaseDeg, 2)}°</strong></div>
        </div>
        ${parityBox}
      </div>
      <div class="asm-card">
        <div class="asm-card-head"><span>2. Barrenos de salida (¡clave!)</span></div>
        <div class="asm-text">
          En vista frontal los barrenos de ambos discos <b>NO son concéntricos entre sí</b>: deben verse desplazados <b>2·e = ${fmt(twoE, 3)} mm</b> en direcciones opuestas formando una <b>media luna</b> (como el disco azul y naranja arriba).
        </div>
        <div class="asm-kv-grid mono">
          <div class="asm-kv"><span>Barrenos (c/disco)</span><strong>${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)} mm</strong></div>
          <div class="asm-kv"><span>Pines de salida</span><strong>${d.output_pin_count}×Ø${fmt(d.output_pin_diameter_mm, 2)} mm</strong></div>
          <div class="asm-kv"><span>PCD salida (2·Rsal)</span><strong>Ø${fmt(pcdOut, 2)} mm</strong></div>
          <div class="asm-kv"><span>Separación centros</span><strong>${fmt(twoE, 3)} mm</strong></div>
        </div>
      </div>
      <div class="asm-card">
        <div class="asm-card-head">
          <span>3. Mates en Onshape / CAD</span>
          <button id="btnCopyAsmGuide" class="btn sm primary">Copiar guía</button>
        </div>
        <ol class="asm-checklist">
          <li>Desplaza el centro del Disco 2 <b>${fmt(e, 3)} mm</b> en dirección opuesta (<b>180°</b>) al Disco 1 sobre la segunda leva excéntrica.</li>
          <li>Rota el Disco 2 <b>±${fmt(phaseDeg, 2)}°</b> sobre su propio eje central (o usa <i>Mirror</i> simétrico respecto al plano medio si tus barrenos conservan alineación).</li>
          <li><b>Libera la concentricidad</b> entre los barrenos de ambos discos (Δ = <b>${fmt(twoE, 3)} mm</b>).</li>
          <li>Restringe cada barreno <b>Ø${fmt(d.output_hole_diameter_mm, 2)}</b> tangente a su pin <b>Ø${fmt(d.output_pin_diameter_mm, 2)}</b> en <b>PCD Ø${fmt(pcdOut, 2)}</b>.</li>
        </ol>
      </div>
    `;

    const copyBtn = $("btnCopyAsmGuide");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const txt = buildAssemblyCopyText(d);
        if (hasBridge()) await window.pywebview.api.copy_text(txt);
        showToast("Guía de fase y ensamblaje copiada");
      });
    }
  }

  // ------------------------------------------------------------------
  // Camera & Pan/Zoom Helpers
  // ------------------------------------------------------------------
  function getSvgSize(svg) {
    const r = svg.getBoundingClientRect();
    return { w: Math.max(200, r.width), h: Math.max(200, r.height) };
  }

  function getFrontBounds() {
    const d = state.dims;
    const rMax = d ? d.housing_outer_radius_mm : 80;
    const fab = state.layers.dims && state.layers.fabDims;
    const padX = fab ? rMax * 0.62 : state.layers.dims ? rMax * 0.42 : rMax * 0.14;
    const padY = fab ? rMax * 0.48 : state.layers.dims ? rMax * 0.34 : rMax * 0.14;
    return {
      minX: -rMax - padX,
      maxX: rMax + padX,
      minY: -rMax - padY,
      maxY: rMax + padY,
    };
  }

  function getSideBounds() {
    const d = state.dims;
    if (!d) return { minX: -50, maxX: 100, minY: -80, maxY: 80 };
    const rOut = d.housing_outer_radius_mm;
    const shIn = Math.max(12, d.input_shaft_diameter_mm * 2.0);
    const shOut = Math.max(14, d.output_shaft_diameter_mm * 1.9);
    const wTot = d.total_housing_width_mm;
    const fab = state.layers.dims && state.layers.fabDims;
    const padXLeft = fab ? Math.max(46, rOut * 0.72) : Math.max(26, (shIn + wTot + shOut) * 0.20);
    const padXRight = fab ? Math.max(54, rOut * 0.85) : Math.max(28, (shIn + wTot + shOut) * 0.22);
    const padY = fab ? rOut * 0.66 : state.layers.dims ? rOut * 0.44 : rOut * 0.16;
    return {
      minX: -shIn - padXLeft,
      maxX: wTot + shOut + padXRight,
      minY: -rOut - padY,
      maxY: rOut + padY,
    };
  }

  function computeViewBox(viewName, bounds) {
    const svg = viewName === "front" ? $("svgFront") : $("svgSide");
    const { w, h } = getSvgSize(svg);
    const bw = bounds.maxX - bounds.minX;
    const bh = bounds.maxY - bounds.minY;
    const aspect = w / h;
    const baseH = Math.max(bh, bw / aspect);
    const baseW = baseH * aspect;
    const cam = state.cam[viewName];
    const vh = baseH / cam.zoom;
    const vw = baseW / cam.zoom;
    const cx = cam.userMoved ? cam.cx : (bounds.minX + bounds.maxX) * 0.5;
    const cy = cam.userMoved ? cam.cy : (bounds.minY + bounds.maxY) * 0.5;
    return { x: cx - vw * 0.5, y: cy - vh * 0.5, w: vw, h: vh, pxPerMm: w / vw };
  }

  function fitView(viewName) {
    state.cam[viewName].zoom = 1;
    state.cam[viewName].userMoved = false;
    renderViews();
  }

  function fitAllViews() {
    state.cam.front.zoom = 1;
    state.cam.front.userMoved = false;
    state.cam.side.zoom = 1;
    state.cam.side.userMoved = false;
    renderViews();
  }

  function bindPanZoom(viewName, svg) {
    let dragging = false;
    let downBtn = 0;
    let downTarget = null;
    let startX = 0;
    let startY = 0;
    let startCx = 0;
    let startCy = 0;
    let lastPxPerMm = 1;

    svg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
      const vb = computeViewBox(viewName, bounds);
      const rect = svg.getBoundingClientRect();
      const fx = (ev.clientX - rect.left) / rect.width;
      const fy = (ev.clientY - rect.top) / rect.height;
      const worldX = vb.x + fx * vb.w;
      const worldY = vb.y + fy * vb.h;

      const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
      const cam = state.cam[viewName];
      const newZoom = Math.max(0.35, Math.min(18, cam.zoom * factor));
      const newW = vb.w * (cam.zoom / newZoom);
      const newH = vb.h * (cam.zoom / newZoom);
      cam.zoom = newZoom;
      cam.userMoved = true;
      cam.cx = worldX + (0.5 - fx) * newW;
      cam.cy = worldY + (0.5 - fy) * newH;
      renderViews();
    }, { passive: false });

    svg.addEventListener("pointerdown", (ev) => {
      // Allow middle/right button pan even while measuring
      if (state.measure.mode !== "pan" && ev.button === 0) {
        const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
        const vb = computeViewBox(viewName, bounds);
        const raw = clientToSvgWorld(svg, vb, ev.clientX, ev.clientY);
        const pt = state.measure.snap ? findNearestSnap(viewName, raw.x, raw.y, vb.pxPerMm) : { x: raw.x, y: raw.y, snapped: false, label: "" };
        handleMeasureClick(viewName, pt);
        return;
      }
      if (ev.button !== 0 && ev.button !== 1 && ev.button !== 2) return;
      if (ev.button === 1) ev.preventDefault();
      dragging = true;
      downBtn = ev.button;
      downTarget = ev.target;
      svg.setPointerCapture(ev.pointerId);
      const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
      const vb = computeViewBox(viewName, bounds);
      lastPxPerMm = vb.pxPerMm;
      startX = ev.clientX;
      startY = ev.clientY;
      startCx = vb.x + vb.w * 0.5;
      startCy = vb.y + vb.h * 0.5;
    });

    svg.addEventListener("pointermove", (ev) => {
      if (dragging) {
        const cam = state.cam[viewName];
        cam.userMoved = true;
        cam.cx = startCx - (ev.clientX - startX) / lastPxPerMm;
        cam.cy = startCy - (ev.clientY - startY) / lastPxPerMm;
        renderViews();
        return;
      }
      if (state.measure.mode !== "pan") {
        const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
        const vb = computeViewBox(viewName, bounds);
        const raw = clientToSvgWorld(svg, vb, ev.clientX, ev.clientY);
        const pt = state.measure.snap ? findNearestSnap(viewName, raw.x, raw.y, vb.pxPerMm) : { x: raw.x, y: raw.y, snapped: false, label: "" };
        state.measure.hoverPt = { ...pt, view: viewName };
        if (viewName === "front") renderFrontView();
        else renderSideView();
      }
    });

    svg.addEventListener("pointerleave", () => {
      if (state.measure.hoverPt && state.measure.hoverPt.view === viewName) {
        state.measure.hoverPt = null;
        if (viewName === "front") renderFrontView();
        else renderSideView();
      }
    });

    svg.addEventListener("pointerup", (ev) => {
      const wasDragging = dragging;
      const btn = downBtn;
      const target = downTarget;
      dragging = false;
      downTarget = null;
      if (!wasDragging) return;
      const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (moved < 5) {
        const hit = target && target.closest ? target.closest("[data-elem-key]") : null;
        const elemKey = hit && hit.dataset ? hit.dataset.elemKey : null;
        if (btn === 0 && state.measure.mode === "pan") {
          selectElement2D(elemKey);
        } else if (btn === 2) {
          if (elemKey) selectElement2D(elemKey);
          openCadContextMenu(elemKey, ev.clientX, ev.clientY, viewName);
        }
      }
    });
    svg.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
    });
    svg.addEventListener("dblclick", () => {
      if (state.measure.mode === "pan") fitView(viewName);
    });
  }

  // ------------------------------------------------------------------
  // Interactive 2D Measurement Tool (Distance, Angle, Radius/Diameter)
  // ------------------------------------------------------------------
  function clientToSvgWorld(svg, vb, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const fx = (clientX - rect.left) / Math.max(1, rect.width);
    const fy = (clientY - rect.top) / Math.max(1, rect.height);
    return { x: vb.x + fx * vb.w, y: vb.y + fy * vb.h };
  }

  function getSnapPoints(viewName) {
    const d = state.dims;
    if (!d) return [];
    const os = state.measure.osnap || {};
    const pts = [];
    const push = (x, y, kind, label) => {
      if (os[kind]) pts.push({ x, y, kind, label });
    };
    const theta = (state.angleDeg * Math.PI) / 180;
    const isHousingOut = d.output_mode === "housing";
    const ringAng = isHousingOut ? theta / d.pins_Z : 0;
    const phiOut = isHousingOut ? 0 : -theta / d.lobes_N;
    const phi1 = isHousingOut ? 0 : -theta / d.lobes_N;
    const e = d.eccentricity_e_mm;

    if (viewName === "front") {
      const ex = e * Math.cos(theta);
      const ey = -e * Math.sin(theta);
      push(0, 0, "center", "Centro (0,0)");
      push(0, 0, "intersection", "Intersección ejes");
      push(ex, ey, "center", "Centro Disco 1");
      if (d.disc_count === 2) push(-ex, -ey, "center", "Centro Disco 2");

      // Crown pin centers & quadrants
      for (let k = 0; k < d.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / d.pins_Z + ringAng;
        const cx = d.pitch_radius_Rp_mm * Math.cos(ang);
        const cy = -d.pitch_radius_Rp_mm * Math.sin(ang);
        push(cx, cy, "center", `Centro pin #${k + 1}`);
        const rr = d.pin_radius_Rr_mm;
        push(cx + rr, cy, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx - rr, cy, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx, cy + rr, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx, cy - rr, "quadrant", `Cuadrante pin #${k + 1}`);
      }
      // Output pin centers & output hole centers
      for (let m = 0; m < d.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / d.output_pin_count + phiOut;
        const px = d.output_pitch_radius_mm * Math.cos(ang);
        const py = -d.output_pitch_radius_mm * Math.sin(ang);
        push(px, py, "center", `Pin salida #${m + 1}`);
        push(ex + px, ey + py, "center", `Barreno D1 #${m + 1}`);
        if (d.disc_count === 2) {
          push(-ex + px, -ey + py, "center", `Barreno D2 #${m + 1}`);
        }
        const rpo = d.output_pin_diameter_mm * 0.5;
        push(px + rpo, py, "quadrant", "Cuadrante pin sal.");
        push(px - rpo, py, "quadrant", "Cuadrante pin sal.");
        push(px, py + rpo, "quadrant", "Cuadrante pin sal.");
        push(px, py - rpo, "quadrant", "Cuadrante pin sal.");
      }
      // Key quadrants & axis intersections (Rp, housing inner/outer, shaft, bearing)
      const qRadii = [
        [d.housing_outer_radius_mm, "Carcasa ext."],
        [d.housing_inner_radius_mm, "Carcasa int."],
        [d.pitch_radius_Rp_mm, "PCD corona"],
        [d.input_shaft_diameter_mm * 0.5, "Eje ent."],
      ];
      qRadii.forEach(([r, lbl]) => {
        push(r, 0, "quadrant", `Cuadrante ${lbl}`);
        push(-r, 0, "quadrant", `Cuadrante ${lbl}`);
        push(0, r, "quadrant", `Cuadrante ${lbl}`);
        push(0, -r, "quadrant", `Cuadrante ${lbl}`);
        push(r, 0, "intersection", `Int. ${lbl}`);
        push(-r, 0, "intersection", `Int. ${lbl}`);
        push(0, r, "intersection", `Int. ${lbl}`);
        push(0, -r, "intersection", `Int. ${lbl}`);
      });
      const rBrg = d.eccentric_bearing_od_mm * 0.5;
      push(ex + rBrg, ey, "quadrant", "Cuadrante Rod. OD");
      push(ex - rBrg, ey, "quadrant", "Cuadrante Rod. OD");
      push(ex, ey + rBrg, "quadrant", "Cuadrante Rod. OD");
      push(ex, ey - rBrg, "quadrant", "Cuadrante Rod. OD");

      // Midpoints between adjacent crown pins (chord midpoints)
      if (os.midpoint) {
        for (let k = 0; k < d.pins_Z; k++) {
          const a1 = (2 * Math.PI * k) / d.pins_Z + ringAng;
          const a2 = (2 * Math.PI * (k + 1)) / d.pins_Z + ringAng;
          const mx = 0.5 * d.pitch_radius_Rp_mm * (Math.cos(a1) + Math.cos(a2));
          const my = -0.5 * d.pitch_radius_Rp_mm * (Math.sin(a1) + Math.sin(a2));
          push(mx, my, "midpoint", "Punto medio pines");
        }
      }

      // Nearest point on Disc 1 profile curve
      if (os.nearest && state.profile && state.profile.length > 0) {
        const c1 = Math.cos(phi1), s1 = Math.sin(phi1);
        for (let i = 0; i < state.profile.length; i += 4) {
          const p = state.profile[i];
          const gx = ex + p[0] * c1 - p[1] * s1;
          const gy = ey - (p[0] * s1 + p[1] * c1);
          push(gx, gy, "nearest", "Más cercano (Disco 1)");
        }
      }
    } else {
      const wTot = d.total_housing_width_mm;
      const rearT = d.rear_wall_thickness_mm;
      const flangeT = d.flange_thickness_mm;
      const clr = d.axial_clearance_mm;
      const discT = d.disc_thickness_mm;
      const discSp = d.disc_spacing_mm;
      const stackX0 = rearT + clr;
      const carrierX0 = stackX0 + d.disc_stack_width_mm + clr;
      const carrierT = d.output_carrier_thickness_mm;
      const rHOut = d.housing_outer_radius_mm;
      const rHIn = d.housing_inner_radius_mm;
      const rShIn = d.input_shaft_diameter_mm * 0.5;
      const rShOut = d.output_shaft_diameter_mm * 0.5;
      const ey1 = -e * Math.sin(theta);
      const ey2 = e * Math.sin(theta);

      const xStops = [0, rearT, stackX0, stackX0 + discT, wTot - flangeT, wTot, carrierX0, carrierX0 + carrierT];
      xStops.forEach((x) => {
        push(x, 0, "intersection", "Intersección eje");
        push(x, -rHOut, "endpoint", "Esquina carcasa");
        push(x, rHOut, "endpoint", "Esquina carcasa");
        push(x, -rHIn, "endpoint", "Esquina int. carcasa");
        push(x, rHIn, "endpoint", "Esquina int. carcasa");
      });
      push(wTot * 0.5, -rHOut, "midpoint", "Medio carcasa ext.");
      push(wTot * 0.5, rHOut, "midpoint", "Medio carcasa ext.");
      push(wTot * 0.5, -rHIn, "midpoint", "Medio carcasa int.");
      push(wTot * 0.5, rHIn, "midpoint", "Medio carcasa int.");
      push(stackX0 + discT * 0.5, ey1, "center", "Centro Disco 1");
      push(stackX0, ey1, "midpoint", "Borde Disco 1");
      push(stackX0 + discT, ey1, "midpoint", "Borde Disco 1");
      if (d.disc_count === 2) {
        const d2X0 = stackX0 + discT + discSp;
        push(d2X0 + discT * 0.5, ey2, "center", "Centro Disco 2");
        push(d2X0, ey2, "midpoint", "Borde Disco 2");
        push(d2X0 + discT, ey2, "midpoint", "Borde Disco 2");
      }
      push(0, -rShIn, "endpoint", "Esquina eje ent.");
      push(0, rShIn, "endpoint", "Esquina eje ent.");
      push(wTot, -rShOut, "endpoint", "Esquina eje sal.");
      push(wTot, rShOut, "endpoint", "Esquina eje sal.");
      push(carrierX0 + carrierT * 0.5, 0, "center", "Centro plato sal.");
    }
    return pts;
  }

  function findNearestSnap(viewName, wx, wy, pxPerMm) {
    const maxDistMm = 12 / Math.max(0.25, pxPerMm);
    let best = null;
    let bestD = maxDistMm;
    const pts = getSnapPoints(viewName);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dist = Math.hypot(p.x - wx, p.y - wy);
      if (dist < bestD) {
        bestD = dist;
        best = p;
      }
    }
    if (best) return { x: best.x, y: best.y, snapped: true, kind: best.kind, label: best.label };
    return { x: wx, y: wy, snapped: false, kind: "", label: "" };
  }

  function setMeasureMode(mode) {
    state.measure.mode = mode;
    state.measure.draftPts = [];
    state.measure.activeView = null;
    state.measure.hoverPt = null;
    document.querySelectorAll("[data-measure]").forEach((b) => {
      b.classList.toggle("on", b.dataset.measure === mode);
    });
    const measuring = mode !== "pan";
    $("svgFront").classList.toggle("measuring", measuring);
    $("svgSide").classList.toggle("measuring", measuring);
    updateMeasureHint();
    if (measuring) {
      openDrawerTab("measures");
    }
    renderViews();
  }

  function updateMeasureHint() {
    const h = $("measureStatusHint");
    if (!h) return;
    const m = state.measure.mode;
    const n = state.measure.draftPts.length;
    if (m === "pan") h.textContent = "Modo Mover activo. Elige Dist., Ángulo o Radio en la barra superior para medir sobre las vistas 2D.";
    else if (m === "distance") h.textContent = n === 0 ? "Distancia: haz clic en el primer punto." : "Distancia: haz clic en el segundo punto (Esc para cancelar).";
    else if (m === "angle") h.textContent = n === 0 ? "Ángulo: clic en punto A." : n === 1 ? "Ángulo: clic en el vértice B." : "Ángulo: clic en punto C (Esc para cancelar).";
    else if (m === "radius") h.textContent = n === 0 ? "Radio / Ø: haz clic en el centro del círculo." : "Radio / Ø: haz clic en un punto del borde.";
  }

  function handleMeasureClick(viewName, pt) {
    const ms = state.measure;
    if (ms.draftPts.length > 0 && ms.activeView !== viewName) {
      ms.draftPts = [];
    }
    ms.activeView = viewName;
    ms.draftPts.push({ x: pt.x, y: pt.y });

    const needed = ms.mode === "angle" ? 3 : 2;
    if (ms.draftPts.length >= needed) {
      const pts = ms.draftPts.slice(0, needed);
      let item = null;
      if (ms.mode === "distance") {
        const dx = pts[1].x - pts[0].x;
        const dy = -(pts[1].y - pts[0].y); // math Y-up
        const dist = Math.hypot(dx, dy);
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        item = {
          id: ms.nextId++,
          view: viewName,
          type: "distance",
          pts,
          label: `${fmt(dist, 2)} mm`,
          sub: `ΔX=${fmt(Math.abs(dx), 2)} · ΔY=${fmt(Math.abs(dy), 2)} · ${fmt(ang, 1)}°`,
        };
      } else if (ms.mode === "angle") {
        const [a, b, c] = pts;
        const v1x = a.x - b.x, v1y = -(a.y - b.y);
        const v2x = c.x - b.x, v2y = -(c.y - b.y);
        const m1 = Math.hypot(v1x, v1y) || 1;
        const m2 = Math.hypot(v2x, v2y) || 1;
        const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
        const deg = (Math.acos(dot) * 180) / Math.PI;
        item = {
          id: ms.nextId++,
          view: viewName,
          type: "angle",
          pts,
          label: `${fmt(deg, 2)}°`,
          sub: `Suplementario: ${fmt(360 - deg, 2)}°`,
        };
      } else if (ms.mode === "radius") {
        const r = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        item = {
          id: ms.nextId++,
          view: viewName,
          type: "radius",
          pts,
          label: `R ${fmt(r, 2)} · Ø ${fmt(r * 2, 2)} mm`,
          sub: `Centro (${fmt(pts[0].x, 1)}, ${fmt(-pts[0].y, 1)})`,
        };
      }
      if (item) {
        ms.items.push(item);
        showToast(`Medición registrada: ${item.label}`);
      }
      ms.draftPts = [];
      ms.activeView = null;
      renderMeasurementsList();
    }
    updateMeasureHint();
    renderViews();
  }

  function clearMeasures() {
    state.measure.items = [];
    state.measure.draftPts = [];
    state.measure.activeView = null;
    renderMeasurementsList();
    updateMeasureHint();
    renderViews();
  }

  function drawMeasureItem(svg, m, inv, isPreview = false) {
    const col = isPreview ? "#f59e0b" : "#38bdf8";
    const dash = isPreview ? `${4 * inv} ${2.5 * inv}` : "";
    const g = el("g", { opacity: isPreview ? 0.92 : 1 }, svg);

    if (m.type === "distance" && m.pts.length >= 2) {
      const [p1, p2] = m.pts;
      el("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: col, "stroke-width": 1.6 * inv, "stroke-dasharray": dash }, g);
      el("circle", { cx: p1.x, cy: p1.y, r: 2.8 * inv, fill: col }, g);
      el("circle", { cx: p2.x, cy: p2.y, r: 2.8 * inv, fill: col }, g);
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      addDimLabel(g, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - 9 * inv, m.label || `${fmt(dist, 2)} mm`, inv, col, 10);
    } else if (m.type === "radius" && m.pts.length >= 2) {
      const [c, p] = m.pts;
      const r = Math.hypot(p.x - c.x, p.y - c.y);
      el("circle", { cx: c.x, cy: c.y, r, fill: "none", stroke: col, "stroke-width": 1.25 * inv, "stroke-dasharray": `${5 * inv} ${3 * inv}` }, g);
      el("line", { x1: c.x, y1: c.y, x2: p.x, y2: p.y, stroke: col, "stroke-width": 1.6 * inv }, g);
      el("circle", { cx: c.x, cy: c.y, r: 2.8 * inv, fill: col }, g);
      el("circle", { cx: p.x, cy: p.y, r: 2.8 * inv, fill: col }, g);
      addDimLabel(g, (c.x + p.x) * 0.5, (c.y + p.y) * 0.5 - 9 * inv, m.label || `R${fmt(r, 2)} · Ø${fmt(r * 2, 2)}`, inv, col, 10);
    } else if (m.type === "angle" && m.pts.length >= 2) {
      const a = m.pts[0];
      const b = m.pts[1];
      el("line", { x1: b.x, y1: b.y, x2: a.x, y2: a.y, stroke: col, "stroke-width": 1.5 * inv, "stroke-dasharray": dash }, g);
      el("circle", { cx: a.x, cy: a.y, r: 2.6 * inv, fill: col }, g);
      el("circle", { cx: b.x, cy: b.y, r: 3.1 * inv, fill: col }, g);
      if (m.pts.length >= 3) {
        const c = m.pts[2];
        el("line", { x1: b.x, y1: b.y, x2: c.x, y2: c.y, stroke: col, "stroke-width": 1.5 * inv, "stroke-dasharray": dash }, g);
        el("circle", { cx: c.x, cy: c.y, r: 2.6 * inv, fill: col }, g);
        const ang1 = Math.atan2(a.y - b.y, a.x - b.x);
        const ang2 = Math.atan2(c.y - b.y, c.x - b.x);
        let diff = ang2 - ang1;
        while (diff <= -Math.PI) diff += 2 * Math.PI;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        const rArc = Math.min(24 * inv, Math.max(10 * inv, Math.min(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(c.x - b.x, c.y - b.y)) * 0.45));
        const sx = b.x + rArc * Math.cos(ang1);
        const sy = b.y + rArc * Math.sin(ang1);
        const ex = b.x + rArc * Math.cos(ang1 + diff);
        const ey = b.y + rArc * Math.sin(ang1 + diff);
        const sweep = diff >= 0 ? 1 : 0;
        el("path", { d: `M ${sx} ${sy} A ${rArc} ${rArc} 0 0 ${sweep} ${ex} ${ey}`, fill: "none", stroke: col, "stroke-width": 1.3 * inv }, g);
        const midAng = ang1 + diff * 0.5;
        const deg = (Math.abs(diff) * 180) / Math.PI;
        addDimLabel(g, b.x + (rArc + 14 * inv) * Math.cos(midAng), b.y + (rArc + 14 * inv) * Math.sin(midAng), m.label || `${fmt(deg, 2)}°`, inv, col, 10);
      }
    }
  }

  function renderMeasurements(viewName, svg, inv) {
    const ms = state.measure;
    ms.items.filter((m) => m.view === viewName).forEach((m) => drawMeasureItem(svg, m, inv, false));

    if (ms.mode !== "pan") {
      if (ms.activeView === viewName && ms.draftPts.length > 0) {
        const previewPts = ms.hoverPt && ms.hoverPt.view === viewName
          ? [...ms.draftPts, { x: ms.hoverPt.x, y: ms.hoverPt.y }]
          : ms.draftPts.slice();
        if (previewPts.length >= 2) {
          drawMeasureItem(svg, { type: ms.mode, pts: previewPts }, inv, true);
        } else {
          el("circle", { cx: previewPts[0].x, cy: previewPts[0].y, r: 3.0 * inv, fill: "#f59e0b" }, svg);
        }
      }
      if (ms.hoverPt && ms.hoverPt.view === viewName) {
        const hp = ms.hoverPt;
        const r = 4.5 * inv;
        if (hp.snapped) {
          const k = hp.kind || "center";
          const col = "#22c55e";
          const sw = 1.65 * inv;
          if (k === "endpoint") {
            el("rect", { x: hp.x - r, y: hp.y - r, width: r * 2, height: r * 2, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          } else if (k === "midpoint") {
            const ptsStr = `${hp.x},${hp.y - r * 1.15} ${hp.x - r * 1.1},${hp.y + r * 0.9} ${hp.x + r * 1.1},${hp.y + r * 0.9}`;
            el("polygon", { points: ptsStr, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          } else if (k === "quadrant") {
            const ptsStr = `${hp.x},${hp.y - r * 1.15} ${hp.x + r * 1.15},${hp.y} ${hp.x},${hp.y + r * 1.15} ${hp.x - r * 1.15},${hp.y}`;
            el("polygon", { points: ptsStr, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          } else if (k === "intersection") {
            el("line", { x1: hp.x - r, y1: hp.y - r, x2: hp.x + r, y2: hp.y + r, stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
            el("line", { x1: hp.x - r, y1: hp.y + r, x2: hp.x + r, y2: hp.y - r, stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          } else if (k === "nearest") {
            const ptsStr = `${hp.x - r},${hp.y - r} ${hp.x + r},${hp.y - r} ${hp.x - r},${hp.y + r} ${hp.x + r},${hp.y + r}`;
            el("polygon", { points: ptsStr, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          } else {
            // center
            el("circle", { cx: hp.x, cy: hp.y, r: r * 1.15, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
          }
          if (hp.label) addDimLabel(svg, hp.x, hp.y - 13 * inv, hp.label, inv, col, 8.8);
        } else {
          el("circle", { cx: hp.x, cy: hp.y, r: 2.2 * inv, fill: "#f59e0b" }, svg);
        }
      }
    }
  }

  function renderMeasurementsList() {
    const cnt = $("measureCount");
    const list = $("measureList");
    if (cnt) cnt.textContent = String(state.measure.items.length);
    if (!list) return;
    if (state.measure.items.length === 0) {
      list.innerHTML = `<div class="el2d-hint" style="text-align:center;padding:12px 6px;border:1px dashed var(--border);border-radius:7px;">Aún no hay mediciones. Usa Dist., Ángulo o Radio arriba.</div>`;
      return;
    }
    list.innerHTML = state.measure.items
      .slice()
      .reverse()
      .map((m) => {
        const vTag = m.view === "front" ? "Frontal" : "Lateral";
        const tTag = m.type === "distance" ? "Dist." : m.type === "angle" ? "Ángulo" : "Radio";
        return `
          <div class="measure-item">
            <div class="measure-item-main">
              <div class="measure-item-title mono">${m.label}</div>
              <div class="measure-item-sub">${vTag} · ${tTag} · ${m.sub}</div>
            </div>
            <button class="iso-mini-btn" data-del-measure="${m.id}" title="Eliminar medición">✕</button>
          </div>`;
      })
      .join("");
    list.querySelectorAll("[data-del-measure]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.delMeasure);
        state.measure.items = state.measure.items.filter((x) => x.id !== id);
        renderMeasurementsList();
        renderViews();
      });
    });
  }

  // ------------------------------------------------------------------
  // Unified Visibility & Selection Across ALL Views (2D Frontal + Lateral + 3D Iso)
  // ------------------------------------------------------------------
  const PART_2D_TO_3D = {
    housing: "housing",
    pins: "pins",
    disc1: "disc1",
    disc2: "disc2",
    cam: "eccentric",
    bearing: "bearings",
    shafts: "inputShaft",
    outputPins: "outputPins",
    carrier: "outputCarrier",
  };
  const PART_3D_TO_2D = Object.fromEntries(Object.entries(PART_2D_TO_3D).map(([k2, k3]) => [k3, k2]));

  function sync3DVisibility() {
    const v = state.iso3d;
    if (!v || !v.parts) return;
    Object.entries(PART_2D_TO_3D).forEach(([k2, k3]) => {
      if (v.parts[k3]) v.parts[k3].visible = isElemVisibleIn(k2, "iso");
    });
    v.selectedPart = state.selectedElem ? (PART_2D_TO_3D[state.selectedElem] || null) : null;
  }

  function openDrawerTab(name) {
    const main = $("mainArea");
    main.classList.remove("drawer-collapsed");
    updateWindowToggleUI();
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
  }

  function updateWindowToggleUI() {
    const sbCollapsed = $("workspace").classList.contains("sidebar-collapsed");
    const drCollapsed = $("mainArea").classList.contains("drawer-collapsed");
    const wb = $("btnWinBrowser");
    const wd = $("btnWinDrawer");
    const dt = $("btnToggleDrawer");
    if (wb) wb.classList.toggle("on", !sbCollapsed);
    if (wd) wd.classList.toggle("on", !drCollapsed);
    if (dt) dt.textContent = drCollapsed ? "▴ Mostrar resumen" : "▾ Ocultar";
  }

  function selectElement2D(key) {
    state.selectedElem = key;
    sync3DVisibility();
    updateSelectionBar();
    syncModelTreeAndRibbon();
    renderViews();
  }

  function hideElementInView(key, viewName) {
    if (!key) return;
    const def = getElemDef(key);
    if (!state.viewVis[viewName]) state.viewVis[viewName] = {};
    state.viewVis[viewName][key] = false;
    if (state.selectedElem === key) state.selectedElem = null;
    sync3DVisibility();
    syncModelTreeAndRibbon();
    renderViews();
    const vLbl = viewName === "front" ? "Frontal" : viewName === "side" ? "Corte A–A" : "3D";
    showToast(`Oculto en ${vLbl}: ${def ? def.label : key}`);
  }

  function isolateElementInView(key, viewName) {
    if (!key) return;
    const def = getElemDef(key);
    if (!state.viewVis[viewName]) state.viewVis[viewName] = {};
    Object.keys(PART_2D_TO_3D).forEach((k) => {
      state.viewVis[viewName][k] = k === key;
    });
    state.selectedElem = key;
    sync3DVisibility();
    syncModelTreeAndRibbon();
    renderViews();
    const vLbl = viewName === "front" ? "Frontal" : viewName === "side" ? "Corte A–A" : "3D";
    showToast(`Solo ${def ? def.label : key} en ${vLbl}`);
  }

  function showAllInView(viewName) {
    state.viewVis[viewName] = {};
    sync3DVisibility();
    syncModelTreeAndRibbon();
    renderViews();
    const vLbl = viewName === "front" ? "Frontal" : viewName === "side" ? "Corte A–A" : "3D";
    showToast(`Todas las piezas visibles en ${vLbl}`);
  }

  function hideElement2D(key) {
    if (!key) return;
    const def = getElemDef(key);
    state.elemStyles[key].visible = false;
    if (key in state.layers) state.layers[key] = false;
    state.viewVis.front[key] = false;
    state.viewVis.side[key] = false;
    state.viewVis.iso[key] = false;
    if (state.selectedElem === key) state.selectedElem = null;
    sync3DVisibility();
    updateSelectionBar();
    syncModelTreeAndRibbon();
    renderViews();
    showToast(`Oculto en todas las vistas: ${def ? def.label : key}`);
  }

  function isolateElementAll(key) {
    if (!key) return;
    const def = getElemDef(key);
    Object.keys(PART_2D_TO_3D).forEach((k) => {
      const show = k === key;
      state.elemStyles[k].visible = show;
      if (k in state.layers) state.layers[k] = show;
      state.viewVis.front[k] = show;
      state.viewVis.side[k] = show;
      state.viewVis.iso[k] = show;
    });
    state.selectedElem = key;
    sync3DVisibility();
    updateSelectionBar();
    syncModelTreeAndRibbon();
    renderViews();
    showToast(`Mostrando solo: ${def ? def.label : key}`);
  }

  function showAllElements2D() {
    ELEMENTS_2D.forEach((def) => {
      state.elemStyles[def.key].visible = true;
      if (def.layerSync) state.layers[def.layerSync] = true;
    });
    state.viewVis = { front: {}, side: {}, iso: {} };
    sync3DVisibility();
    updateSelectionBar();
    syncModelTreeAndRibbon();
    renderViews();
    showToast("Todas las piezas visibles en todas las vistas");
  }

  function updateSelectionBar() {
    // Floating selection pill intentionally removed — actions live in right-click CAD menu
  }

  function togglePartCut3D(key) {
    const v = state.iso3d;
    const k3 = PART_2D_TO_3D[key];
    if (!v || !k3 || !v.parts[k3]) return;
    v.parts[k3].cut = !v.parts[k3].cut;
    if (v.parts[k3].cut && v.globalCutType === 0) {
      v.globalCutType = 1;
      document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
    }
    syncModelTreeAndRibbon();
    v.render();
  }

  function closeCadContextMenu() {
    const menu = $("cadContextMenu");
    if (menu) menu.classList.add("hidden");
  }

  function openCadContextMenu(elemKey, clientX, clientY, sourceView) {
    const menu = $("cadContextMenu");
    if (!menu) return;
    const def = elemKey ? getElemDef(elemKey) : null;
    const k3 = elemKey ? PART_2D_TO_3D[elemKey] : null;
    const part3d = k3 && state.iso3d && state.iso3d.parts ? state.iso3d.parts[k3] : null;

    const rows = [];
    const vLabel = sourceView === "front" ? "Vista Frontal" : sourceView === "side" ? "Corte Lateral A–A" : "Vista 3D";
    if (elemKey && def) {
      const dotCol = def.strokeVar ? `var(${def.strokeVar})` : def.defaultColor;
      rows.push(`<div class="cad-ctx-head"><span class="dot" style="background:${dotCol}"></span>${def.label}</div>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="hide_view"><span>Ocultar en esta vista</span><span class="ctx-k">${vLabel}</span></button>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="hide_all"><span>Ocultar en todas las vistas</span></button>`);
      rows.push(`<div class="cad-ctx-sep"></div>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="isolate_view"><span>Aislar en esta vista</span><span class="ctx-k">${vLabel}</span></button>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="isolate_all"><span>Aislar en todas las vistas</span></button>`);
      if (part3d) {
        rows.push(`<div class="cad-ctx-sep"></div>`);
        rows.push(`<button class="cad-ctx-item" data-ctx="cut3d"><span>${part3d.cut ? "Quitar corte 3D" : "Aplicar corte 3D"}</span><span class="ctx-k">✂</span></button>`);
      }
      rows.push(`<div class="cad-ctx-sep"></div>`);
    } else {
      rows.push(`<div class="cad-ctx-head">${vLabel}</div>`);
    }

    rows.push(`<button class="cad-ctx-item" data-ctx="showall_view"><span>Mostrar todas (${vLabel})</span></button>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="showall"><span>Mostrar todas (todas las vistas)</span></button>`);
    if (state.iso3d) {
      rows.push(`<button class="cad-ctx-item" data-ctx="cut_housing"><span>Corte 3D: Solo carcasa</span></button>`);
    }
    rows.push(`<div class="cad-ctx-sep"></div>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="fit"><span>Ajustar vista</span><span class="ctx-k">F</span></button>`);
    if (state.measure.items.length > 0) {
      rows.push(`<button class="cad-ctx-item danger" data-ctx="clear_meas"><span>Limpiar mediciones</span></button>`);
    }
    rows.push(`<button class="cad-ctx-item" data-ctx="cancel"><span>Cancelar</span><span class="ctx-k">Esc</span></button>`);

    menu.innerHTML = rows.join("");
    menu.classList.remove("hidden");

    // Clamp menu inside viewport bounds
    const mw = 248;
    const mh = menu.offsetHeight || 260;
    const x = Math.max(8, Math.min(window.innerWidth - mw - 8, clientX));
    const y = Math.max(8, Math.min(window.innerHeight - mh - 8, clientY));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    menu.querySelectorAll("[data-ctx]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const act = btn.dataset.ctx;
        closeCadContextMenu();
        if (act === "hide_view" && elemKey) hideElementInView(elemKey, sourceView);
        else if (act === "hide_all" && elemKey) hideElement2D(elemKey);
        else if (act === "isolate_view" && elemKey) isolateElementInView(elemKey, sourceView);
        else if (act === "isolate_all" && elemKey) isolateElementAll(elemKey);
        else if (act === "cut3d" && elemKey) togglePartCut3D(elemKey);
        else if (act === "showall_view") showAllInView(sourceView);
        else if (act === "showall") showAllElements2D();
        else if (act === "cut_housing" && state.iso3d) {
          Object.entries(state.iso3d.parts).forEach(([k, p]) => { p.cut = k === "housing" || k === "bearings"; });
          if (state.iso3d.globalCutType === 0) {
            state.iso3d.globalCutType = 1;
            document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
          }
          syncModelTreeAndRibbon();
          state.iso3d.render();
        } else if (act === "fit") {
          if (sourceView === "front" || sourceView === "side") fitView(sourceView);
          else if (state.iso3d) state.iso3d.resetView("iso");
        } else if (act === "clear_meas") {
          clearMeasures();
        }
      });
    });
  }

  function buildModelTree() {
    const host = $("modelTreeList");
    if (!host) return;
    host.innerHTML = "";
    ELEMENTS_2D.filter((def) => def.key in PART_2D_TO_3D || def.key === "outputHoles").forEach((def) => {
      const k3 = PART_2D_TO_3D[def.key];
      const row = document.createElement("div");
      row.className = "model-tree-row";
      row.style.gridTemplateColumns = k3 ? "10px 1fr auto auto" : "10px 1fr auto";
      row.dataset.modelKey = def.key;

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = def.strokeVar ? `var(${def.strokeVar})` : def.defaultColor;

      const name = document.createElement("span");
      name.className = "model-tree-name";
      name.textContent = def.label;

      const visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = "iso-mini-btn";
      visBtn.title = `Mostrar/ocultar ${def.label} en todas las vistas`;
      visBtn.textContent = "👁";
      visBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const st = state.elemStyles[def.key];
        st.visible = !st.visible;
        if (def.layerSync) state.layers[def.layerSync] = st.visible;
        if (!st.visible && state.selectedElem === def.key) state.selectedElem = null;
        sync3DVisibility();
        updateSelectionBar();
        syncModelTreeAndRibbon();
        renderViews();
      });

      row.addEventListener("click", () => selectElement2D(def.key));
      row.append(dot, name, visBtn);
      if (k3) {
        const cutBtn = document.createElement("button");
        cutBtn.type = "button";
        cutBtn.className = "iso-mini-btn cut-btn";
        cutBtn.title = `Aplicar/quitar corte 3D a ${def.label}`;
        cutBtn.textContent = "✂";
        cutBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          togglePartCut3D(def.key);
        });
        row.appendChild(cutBtn);
      }
      host.appendChild(row);
    });
    syncModelTreeAndRibbon();
    renderMeasurementsList();
  }

  function syncModelTreeAndRibbon() {
    document.querySelectorAll("[data-layer]").forEach((btn) => {
      const k = btn.dataset.layer;
      btn.classList.toggle("on", isElemVisible(k));
    });
    document.querySelectorAll(".model-tree-row").forEach((row) => {
      const k = row.dataset.modelKey;
      const vis = isElemVisible(k);
      row.classList.toggle("off", !vis);
      row.classList.toggle("selected", state.selectedElem === k);
      const btns = row.querySelectorAll(".iso-mini-btn");
      if (btns[0]) btns[0].classList.toggle("on", vis);
      const k3 = PART_2D_TO_3D[k];
      if (btns[1] && k3 && state.iso3d && state.iso3d.parts && state.iso3d.parts[k3]) {
        btns[1].classList.toggle("cut-on", !!state.iso3d.parts[k3].cut);
      }
    });
  }

  // ------------------------------------------------------------------
  // SVG Technical Primitives (grid, hatches, dimensions, centerlines)
  // ------------------------------------------------------------------
  function addDefs(svg, pxPerMm) {
    const defs = el("defs", {}, svg);
    const inv = 1 / Math.max(0.5, pxPerMm);

    // Arrowhead markers
    const arrow = el("marker", { id: "dimArrow", viewBox: "0 0 10 6", refX: "9", refY: "3", markerWidth: "7", markerHeight: "5", orient: "auto-start-reverse" }, defs);
    el("path", { d: "M 0 0 L 10 3 L 0 6 z", fill: "var(--cad-dim)" }, arrow);

    const secArrow = el("marker", { id: "secArrow", viewBox: "0 0 10 8", refX: "9", refY: "4", markerWidth: "9", markerHeight: "7", orient: "auto" }, defs);
    el("path", { d: "M 0 0 L 10 4 L 0 8 z", fill: "var(--cad-section)" }, secArrow);

    // ISO Cross-hatching patterns scaled in mm space
    const makeHatch = (id, stepPx, angle, colorVar) => {
      const s = stepPx * inv;
      const p = el("pattern", { id, width: s, height: s, patternUnits: "userSpaceOnUse", patternTransform: `rotate(${angle})` }, defs);
      el("line", { x1: 0, y1: 0, x2: 0, y2: s, stroke: `var(${colorVar})`, "stroke-width": 1.1 * inv }, p);
    };
    makeHatch("hatchHousing", 6.5, 45, "--cad-hatch-housing");
    makeHatch("hatchDisc1", 5.2, -45, "--cad-hatch-disc1");
    makeHatch("hatchDisc2", 5.2, 45, "--cad-hatch-disc2");
    makeHatch("hatchCarrier", 6.0, -30, "--cad-hatch-carrier");

    // Subtle CAD drafting grid
    const gridMm = pxPerMm > 6 ? 5 : pxPerMm > 2.5 ? 10 : 20;
    const majorMm = gridMm * 5;
    const gp = el("pattern", { id: "cadGrid", width: majorMm, height: majorMm, patternUnits: "userSpaceOnUse" }, defs);
    for (let i = 1; i < 5; i++) {
      el("line", { x1: i * gridMm, y1: 0, x2: i * gridMm, y2: majorMm, stroke: "var(--cad-grid)", "stroke-width": 0.8 * inv }, gp);
      el("line", { x1: 0, y1: i * gridMm, x2: majorMm, y2: i * gridMm, stroke: "var(--cad-grid)", "stroke-width": 0.8 * inv }, gp);
    }
    el("path", { d: `M ${majorMm} 0 L 0 0 0 ${majorMm}`, fill: "none", stroke: "var(--cad-grid-major)", "stroke-width": 1 * inv }, gp);
  }

  function addDimLabel(parent, x, y, text, inv, color = "var(--cad-dim)", fontSizePx = 10.5) {
    const fs = fontSizePx * inv;
    const w = Math.max(text.length * fs * 0.64 + 6 * inv, 20 * inv);
    const h = fs * 1.38;
    const g = el("g", { "pointer-events": "none" }, parent);
    el("rect", { x: x - w * 0.5, y: y - h * 0.5, width: w, height: h, rx: 2.5 * inv, fill: "var(--cad-dim-bg)" }, g);
    const t = el("text", { x, y: y + fs * 0.34, "text-anchor": "middle", fill: color, "font-size": fs, class: "svg-dim-text" }, g);
    t.textContent = text;
  }

  function drawLinearDimH(parent, x1, x2, yObj, yDim, text, inv, labelX = null) {
    const ext = 3.5 * inv;
    const dir = yDim >= yObj ? 1 : -1;
    el("line", { x1, y1: yObj, x2: x1, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: x2, y1: yObj, x2: x2, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv, "pointer-events": "none" }, parent);
    el("line", { x1, y1: yDim, x2: x2, y2: yDim, stroke: "var(--cad-dim)", "stroke-width": 1.0 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)", "pointer-events": "none" }, parent);
    addDimLabel(parent, labelX !== null ? labelX : (x1 + x2) * 0.5, yDim, text, inv);
  }

  function drawLinearDimV(parent, y1, y2, xObj, xDim, text, inv, labelY = null) {
    const ext = 3.5 * inv;
    const dir = xDim >= xObj ? 1 : -1;
    el("line", { x1: xObj, y1, x2: xDim + dir * ext, y2: y1, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: xObj, y1: y2, x2: xDim + dir * ext, y2, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: xDim, y1, x2: xDim, y2, stroke: "var(--cad-dim)", "stroke-width": 1.0 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)", "pointer-events": "none" }, parent);
    addDimLabel(parent, xDim, labelY !== null ? labelY : (y1 + y2) * 0.5, text, inv);
  }

  function drawLeaderCallout(parent, ax, ay, tx, ty, text, inv, color = "var(--cad-dim)", alignRight = false, fontSizePx = 9.0) {
    const fs = fontSizePx * inv;
    const shoulder = 10 * inv;
    const sx = alignRight ? tx - shoulder : tx + shoulder;
    el("circle", { cx: ax, cy: ay, r: 1.7 * inv, fill: color, "pointer-events": "none" }, parent);
    el("polyline", {
      points: `${ax},${ay} ${tx},${ty} ${sx},${ty}`,
      fill: "none",
      stroke: color,
      "stroke-width": 0.85 * inv,
      "pointer-events": "none",
    }, parent);
    const w = Math.max(text.length * fs * 0.62 + 6 * inv, 22 * inv);
    const h = fs * 1.40;
    const bx = alignRight ? sx - w - 1.5 * inv : sx + 1.5 * inv;
    const g = el("g", { "pointer-events": "none" }, parent);
    el("rect", { x: bx, y: ty - h * 0.5, width: w, height: h, rx: 2.2 * inv, fill: "var(--cad-dim-bg)", stroke: color, "stroke-opacity": 0.35, "stroke-width": 0.6 * inv }, g);
    const t = el("text", { x: bx + w * 0.5, y: ty + fs * 0.34, "text-anchor": "middle", fill: color, "font-size": fs, class: "svg-dim-text" }, g);
    t.textContent = text;
  }

  function profilePathD(pts) {
    if (!pts || pts.length === 0) return "";
    let d = `M ${pts[0][0]} ${-pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0]} ${-pts[i][1]}`;
    }
    return d + " Z";
  }

  // ------------------------------------------------------------------
  // RENDER: VISTA FRONTAL
  // ------------------------------------------------------------------
  function renderFrontView() {
    const svg = $("svgFront");
    const d = state.dims;
    if (!d) return;

    const bounds = getFrontBounds();
    const vb = computeViewBox("front", bounds);
    const inv = 1 / Math.max(0.4, vb.pxPerMm);

    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    svg.innerHTML = "";
    addDefs(svg, vb.pxPerMm);

    // Background grid
    el("rect", { x: vb.x, y: vb.y, width: vb.w, height: vb.h, fill: "url(#cadGrid)" }, svg);

    const isVis = (k) => isElemVisibleIn(k, "front");

    const isHousingOut = d.output_mode === "housing";
    const theta = (state.angleDeg * Math.PI) / 180;
    // Arreglo "shaft": carcasa fija (0), disco 1 gira -theta/N, disco 2 -(theta+pi)/N, salida -theta/N
    // Arreglo "housing": discos sin rotación (0 y -pi/N), salida fija (0), carcasa+corona giran +theta/Z (mismo sentido!)
    const ringAng = isHousingOut ? theta / d.pins_Z : 0;
    const disc1Phi = isHousingOut ? 0 : -theta / d.lobes_N;
    const disc2Phi = isHousingOut ? -Math.PI / d.lobes_N : -(theta + Math.PI) / d.lobes_N;
    const phiOut = isHousingOut ? 0 : -theta / d.lobes_N;
    const outDispDeg = isHousingOut ? ((ringAng * 180) / Math.PI) : ((phiOut * 180) / Math.PI);
    const phiDeg = (-disc1Phi * 180) / Math.PI; // SVG rotate() is CW for +deg
    const e = d.eccentricity_e_mm;
    const ex = e * Math.cos(theta);
    const ey = -e * Math.sin(theta); // SVG Y inverted

    // Layer: Housing ring (with rotating reference mark when housing is the output!)
    if (isVis("housing")) {
      const hOuter = d.housing_outer_radius_mm;
      const hInner = d.housing_inner_radius_mm;
      const ringD = `M ${-hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${-hOuter} 0 Z M ${-hInner} 0 A ${hInner} ${hInner} 0 1 1 ${hInner} 0 A ${hInner} ${hInner} 0 1 1 ${-hInner} 0 Z`;
      el("path", applyElemStrokeAttrs({ d: ringD, fill: elemFill("housing"), "fill-rule": "evenodd" }, "housing", 1.5, inv), svg);
      if (isHousingOut) {
        const mx = (hOuter - 1.5) * Math.cos(ringAng);
        const my = -(hOuter - 1.5) * Math.sin(ringAng);
        el("circle", { cx: mx, cy: my, r: 2.6 * inv, fill: elemStroke("pins"), stroke: "var(--bg-canvas)", "stroke-width": 0.9 * inv }, svg);
      }
    }

    // Centerlines & pitch circle
    if (isElemVisible("axes")) {
      const ext = d.housing_outer_radius_mm + 9;
      const dash = elemDash("axes", inv, `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`);
      const axSt = getElemStyle("axes");
      el("line", { x1: -ext, y1: 0, x2: ext, y2: 0, stroke: elemStroke("axes"), "stroke-width": elemWidth("axes", 0.95, inv), "stroke-opacity": axSt.opacity, "stroke-dasharray": dash }, svg);
      el("line", { x1: 0, y1: -ext, x2: 0, y2: ext, stroke: elemStroke("axes"), "stroke-width": elemWidth("axes", 0.95, inv), "stroke-opacity": axSt.opacity, "stroke-dasharray": dash }, svg);
      el("circle", { cx: 0, cy: 0, r: d.pitch_radius_Rp_mm, fill: "none", stroke: axSt.customColor ? axSt.color : "var(--cad-pitch)", "stroke-width": elemWidth("axes", 0.95, inv), "stroke-opacity": axSt.opacity, "stroke-dasharray": dash }, svg);
    }

    // Stage >= 2: Disc 2 (180° out of phase)
    const pStr = profilePathD(state.profile);
    const showDisc1 = state.stage >= 2 && isVis("disc1");
    const showDisc2 = state.stage >= 2 && d.disc_count === 2 && isVis("disc2");
    const showOutHoles = state.stage >= 3 && isVis("outputHoles");
    if (showDisc2) {
      const disc2DegSvg = (-disc2Phi * 180) / Math.PI;
      const g2 = el("g", { transform: `translate(${-ex}, ${-ey}) rotate(${disc2DegSvg})` }, svg);
      el("path", applyElemStrokeAttrs({
        d: pStr,
        fill: elemFill("disc2"),
      }, "disc2", 1.3, inv, null, `${4.5 * inv} ${2.5 * inv}`), g2);
      if (showOutHoles) {
        const holeSt = getElemStyle("outputHoles");
        const holeDash = elemDash("outputHoles", inv, `${3 * inv} ${2 * inv}`);
        for (let m = 0; m < d.output_pin_count; m++) {
          // Desfase +pi/N para alinear los barrenos del Disco 2 con los mismos pines de salida del Disco 1
          const ang = (2 * Math.PI * m) / d.output_pin_count + Math.PI / d.lobes_N;
          el("circle", {
            cx: d.output_pitch_radius_mm * Math.cos(ang),
            cy: -d.output_pitch_radius_mm * Math.sin(ang),
            r: d.output_hole_diameter_mm * 0.5,
            fill: "none",
            stroke: holeSt.customColor ? holeSt.color : elemStroke("disc2"),
            "stroke-width": elemWidth("outputHoles", 0.9, inv),
            "stroke-opacity": holeSt.opacity,
            "stroke-dasharray": holeDash,
          }, g2);
        }
      }
    }

    // Stage >= 2: Disc 1 (with cutouts for bearing & output holes using evenodd fill!)
    if (showDisc1) {
      let disc1D = pStr;
      if (state.stage >= 4 && isVis("bearing")) {
        const rb = d.eccentric_bearing_od_mm * 0.5;
        disc1D += ` M ${-rb} 0 A ${rb} ${rb} 0 1 1 ${rb} 0 A ${rb} ${rb} 0 1 1 ${-rb} 0 Z`;
      }
      if (showOutHoles) {
        const rh = d.output_hole_diameter_mm * 0.5;
        for (let m = 0; m < d.output_pin_count; m++) {
          const ang = (2 * Math.PI * m) / d.output_pin_count;
          const cx = d.output_pitch_radius_mm * Math.cos(ang);
          const cy = -d.output_pitch_radius_mm * Math.sin(ang);
          disc1D += ` M ${cx - rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx + rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx - rh} ${cy} Z`;
        }
      }

      const g1 = el("g", { transform: `translate(${ex}, ${ey}) rotate(${phiDeg})` }, svg);
      el("path", applyElemStrokeAttrs({
        d: disc1D,
        fill: elemFill("disc1"),
        "fill-rule": "evenodd",
      }, "disc1", 1.65, inv), g1);

      if (showOutHoles && getElemStyle("outputHoles").customColor) {
        const rh = d.output_hole_diameter_mm * 0.5;
        for (let m = 0; m < d.output_pin_count; m++) {
          const ang = (2 * Math.PI * m) / d.output_pin_count;
          const cx = d.output_pitch_radius_mm * Math.cos(ang);
          const cy = -d.output_pitch_radius_mm * Math.sin(ang);
          el("circle", applyElemStrokeAttrs({ cx, cy, r: rh, fill: "none" }, "outputHoles", 1.15, inv), g1);
        }
      }

      if (isElemVisible("axes") && state.stage >= 3) {
        el("circle", {
          cx: 0,
          cy: 0,
          r: d.output_pitch_radius_mm,
          fill: "none",
          stroke: elemStroke("outputPins"),
          "stroke-opacity": 0.45 * getElemStyle("axes").opacity,
          "stroke-width": elemWidth("axes", 0.85, inv),
          "stroke-dasharray": elemDash("axes", inv, `${4 * inv} ${3 * inv}`),
        }, g1);
      }

      // Eccentric bearing outer/inner rings (rigid ring concentric with Disc 1)
      if (state.stage >= 4 && isVis("bearing")) {
        const rb = d.eccentric_bearing_od_mm * 0.5;
        const rCam = d.eccentric_bearing_id_mm * 0.5;
        const brgRingD = `M ${-rb} 0 A ${rb} ${rb} 0 1 0 ${rb} 0 A ${rb} ${rb} 0 1 0 ${-rb} 0 Z M ${-rCam} 0 A ${rCam} ${rCam} 0 1 1 ${rCam} 0 A ${rCam} ${rCam} 0 1 1 ${-rCam} 0 Z`;
        el("path", applyElemStrokeAttrs({ d: brgRingD, fill: elemFill("bearing"), "fill-rule": "evenodd" }, "bearing", 1.2, inv), g1);
      }
    }

    // Visual 2e center-to-center eccentric phase indicator (Disc 1 <-> Disc 2)
    if (showDisc1 && showDisc2 && isElemVisible("axes")) {
      el("line", { x1: -ex, y1: -ey, x2: ex, y2: ey, stroke: elemStroke("disc2"), "stroke-width": 1.1 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}`, "stroke-opacity": 0.8 }, svg);
      el("circle", { cx: -ex, cy: -ey, r: 1.9 * inv, fill: elemStroke("disc2") }, svg);
      el("circle", { cx: ex, cy: ey, r: 1.9 * inv, fill: elemStroke("disc1") }, svg);
    }

    // Crown roller pins (Stage >= 1; rotate with housing when output_mode === "housing")
    if (isVis("pins")) {
      const pinSt = getElemStyle("pins");
      for (let k = 0; k < d.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / d.pins_Z + ringAng;
        const px = d.pitch_radius_Rp_mm * Math.cos(ang);
        const py = -d.pitch_radius_Rp_mm * Math.sin(ang);
        el("circle", applyElemStrokeAttrs({
          cx: px,
          cy: py,
          r: d.pin_radius_Rr_mm,
          fill: elemFill("pins"),
        }, "pins", 1.35, inv), svg);
        if (isElemVisible("axes")) {
          const cr = Math.min(d.pin_radius_Rr_mm * 0.55, 2.5);
          el("line", { x1: px - cr, y1: py, x2: px + cr, y2: py, stroke: elemStroke("pins"), "stroke-width": 0.6 * inv, "stroke-opacity": pinSt.opacity }, svg);
          el("line", { x1: px, y1: py - cr, x2: px, y2: py + cr, stroke: elemStroke("pins"), "stroke-width": 0.6 * inv, "stroke-opacity": pinSt.opacity }, svg);
        }
      }
    }

    // Output carrier pins (Stage >= 3)
    if (state.stage >= 3 && isVis("outputPins")) {
      for (let m = 0; m < d.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / d.output_pin_count + phiOut;
        const px = d.output_pitch_radius_mm * Math.cos(ang);
        const py = -d.output_pitch_radius_mm * Math.sin(ang);
        el("circle", applyElemStrokeAttrs({
          cx: px,
          cy: py,
          r: d.output_pin_diameter_mm * 0.5,
          fill: elemFill("outputPins"),
        }, "outputPins", 1.25, inv), svg);
      }
    }

    // Input shaft & solid eccentric cam (Stage >= 4)
    if (state.stage >= 4) {
      const rSh = d.input_shaft_diameter_mm * 0.5;
      const rCam = d.eccentric_bearing_id_mm * 0.5;
      if (isVis("cam")) {
        // Leva excéntrica real: círculo exterior en (ex, ey) menos agujero del eje en (0, 0)
        const camD = `M ${ex - rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex + rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex - rCam} ${ey} Z M ${-rSh} 0 A ${rSh} ${rSh} 0 1 1 ${rSh} 0 A ${rSh} ${rSh} 0 1 1 ${-rSh} 0 Z`;
        el("path", applyElemStrokeAttrs({ d: camD, fill: elemFill("cam", "rgba(234, 179, 8, 0.28)", 0.28), "fill-rule": "evenodd" }, "cam", 1.3, inv, "#eab308"), svg);
      }
      if (isVis("shafts")) {
        el("circle", applyElemStrokeAttrs({ cx: 0, cy: 0, r: rSh, fill: elemFill("shafts") }, "shafts", 1.35, inv), svg);
        // Keyway tick on shaft rotating with theta
        el("line", {
          x1: rSh * 0.5 * Math.cos(theta),
          y1: -rSh * 0.5 * Math.sin(theta),
          x2: rSh * Math.cos(theta),
          y2: -rSh * Math.sin(theta),
          stroke: elemStroke("shafts"),
          "stroke-width": elemWidth("shafts", 1.6, inv),
          "stroke-opacity": getElemStyle("shafts").opacity,
        }, svg);
      }
      if (isElemVisible("axes") || isElemVisible("cam")) {
        // Eccentricity vector from housing center to disc 1 center
        el("line", { x1: 0, y1: 0, x2: ex, y2: ey, stroke: elemStroke("bearing"), "stroke-width": 1.5 * inv }, svg);
        el("circle", { cx: ex, cy: ey, r: 2.0 * inv, fill: elemStroke("bearing") }, svg);
      }
    }

    // Section plane indicator A-A
    if (state.layers.axes && state.stage >= 4) {
      const sx = d.housing_outer_radius_mm + 11;
      el("line", { x1: -sx, y1: 0, x2: -sx + 9, y2: 0, stroke: "var(--cad-section)", "stroke-width": 1.8 * inv }, svg);
      el("line", { x1: sx - 9, y1: 0, x2: sx, y2: 0, stroke: "var(--cad-section)", "stroke-width": 1.8 * inv }, svg);
      el("line", { x1: -sx + 3, y1: 0, x2: -sx + 3, y2: -9 * inv, stroke: "var(--cad-section)", "stroke-width": 1.3 * inv, "marker-end": "url(#secArrow)" }, svg);
      el("line", { x1: sx - 3, y1: 0, x2: sx - 3, y2: -9 * inv, stroke: "var(--cad-section)", "stroke-width": 1.3 * inv, "marker-end": "url(#secArrow)" }, svg);
      const tL = el("text", { x: -sx + 3, y: -12 * inv, "text-anchor": "middle", fill: "var(--cad-section)", "font-size": 11 * inv, "font-weight": "700" }, svg);
      tL.textContent = "A";
      const tR = el("text", { x: sx - 3, y: -12 * inv, "text-anchor": "middle", fill: "var(--cad-section)", "font-size": 11 * inv, "font-weight": "700" }, svg);
      tR.textContent = "A";
    }

    // Dimensions (cotas principales y de fabricación)
    if (state.layers.dims) {
      const fab = !!state.layers.fabDims;
      const hOuter = d.housing_outer_radius_mm;
      const hInner = d.housing_inner_radius_mm;
      const rOutPitch = d.output_pitch_radius_mm;
      const rBrgOd = d.eccentric_bearing_od_mm * 0.5;
      const rCam = d.eccentric_bearing_id_mm * 0.5;
      const rSh = d.input_shaft_diameter_mm * 0.5;

      // Bottom horizontal diameters: Ø Int. carcasa (inner) & Ø Ext. carcasa (outer)
      if (fab) {
        drawLinearDimH(svg, -hInner, hInner, hInner, hOuter + 12 * inv + hOuter * 0.04, `Ø Int. = ${fmt(hInner * 2, 1)} mm`, inv);
        drawLinearDimH(svg, -hOuter, hOuter, hOuter, hOuter + 28 * inv + hOuter * 0.08, `Ø Ext. = ${fmt(hOuter * 2, 1)} mm`, inv);
      } else {
        drawLinearDimH(svg, -hOuter, hOuter, hOuter, hOuter + 14 * inv + hOuter * 0.08, `Ø ${fmt(hOuter * 2, 1)} mm`, inv);
      }

      // Top horizontal diameter: Ø PCD Pines corona (2*Rp)
      drawLinearDimH(svg, -d.pitch_radius_Rp_mm, d.pitch_radius_Rp_mm, 0, -hOuter - 12 * inv - hOuter * 0.05, `Ø PCD corona = ${fmt(d.pitch_radius_Rp_mm * 2, 1)}`, inv);

      // Top-right leader: Crown roller pins (Z x ØDr + paso cordal)
      const pk = Math.round(d.pins_Z / 8);
      const a0 = (2 * Math.PI * pk) / d.pins_Z;
      const pinX = d.pitch_radius_Rp_mm * Math.cos(a0);
      const pinY = -d.pitch_radius_Rp_mm * Math.sin(a0);
      drawLeaderCallout(
        svg,
        pinX + d.pin_radius_Rr_mm * Math.cos(a0),
        pinY - d.pin_radius_Rr_mm * Math.sin(a0),
        hOuter + 10 * inv,
        -hOuter * 0.78,
        fab
          ? `Corona: ${d.pins_Z}×Ø${fmt(d.pin_diameter_Dr_mm, 2)} (p=${fmt(d.pin_chord_pitch_mm, 2)})`
          : `Z=${d.pins_Z} · Ø${fmt(d.pin_diameter_Dr_mm, 2)}`,
        inv,
        "var(--cad-pin-stroke)",
        false,
        9.0
      );

      // Right-upper/mid leader: Ø PCD pines de salida (circulo sobre el que recorren los pines en el disco!)
      if (state.stage >= 3 && fab) {
        // Explicit diagonal diametral arrow across the output pitch circle
        const da = Math.PI * 0.16;
        const dx1 = ex - rOutPitch * Math.cos(da), dy1 = ey + rOutPitch * Math.sin(da);
        const dx2 = ex + rOutPitch * Math.cos(da), dy2 = ey - rOutPitch * Math.sin(da);
        el("line", {
          x1: dx1, y1: dy1, x2: dx2, y2: dy2,
          stroke: "var(--cad-out-stroke)",
          "stroke-width": 0.95 * inv,
          "marker-start": "url(#dimArrow)",
          "marker-end": "url(#dimArrow)",
        }, svg);
        drawLeaderCallout(
          svg, dx2, dy2,
          hOuter + 10 * inv, -hOuter * 0.34,
          `Ø PCD sal. = ${fmt(rOutPitch * 2, 2)} (${d.output_pin_count} pos.)`,
          inv, "var(--cad-out-stroke)", false, 8.8
        );
      }

      // Bottom-right leaders: Barreno salida (n × ØD) & Pin salida (n × Ød)
      if (state.stage >= 3) {
        // Pick hole & pin nearest bottom-right (-45°)
        let bestHoleAng = 0, bestPinAng = 0, bestHd = 999, bestPd = 999;
        for (let m = 0; m < d.output_pin_count; m++) {
          const ah = (2 * Math.PI * m) / d.output_pin_count + phiOut;
          const dh = Math.abs(Math.atan2(Math.sin(ah + Math.PI * 0.25), Math.cos(ah + Math.PI * 0.25)));
          if (dh < bestHd) { bestHd = dh; bestHoleAng = ah; }
          const dp = Math.abs(Math.atan2(Math.sin(ah + Math.PI * 0.18), Math.cos(ah + Math.PI * 0.18)));
          if (dp < bestPd) { bestPd = dp; bestPinAng = ah; }
        }
        const ox = ex + rOutPitch * Math.cos(bestHoleAng);
        const oy = ey - rOutPitch * Math.sin(bestHoleAng);
        drawLeaderCallout(
          svg,
          ox + (d.output_hole_diameter_mm * 0.5) * Math.cos(-Math.PI * 0.2),
          oy - (d.output_hole_diameter_mm * 0.5) * Math.sin(-Math.PI * 0.2),
          hOuter + 10 * inv,
          hOuter * 0.38,
          `Barr. sal.: ${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)}`,
          inv, "var(--cad-disc1-stroke)", false, 8.8
        );

        if (fab) {
          const pxOut = rOutPitch * Math.cos(bestPinAng);
          const pyOut = -rOutPitch * Math.sin(bestPinAng);
          drawLeaderCallout(
            svg,
            pxOut, pyOut,
            hOuter + 10 * inv,
            hOuter * 0.72,
            `Pin sal.: ${d.output_pin_count}×Ø${fmt(d.output_pin_diameter_mm, 2)}`,
            inv, "var(--cad-out-stroke)", false, 8.8
          );
        }
      }

      // Left-side leaders (manufacturing details for disc, bearing, cam, shaft & eccentricity!)
      if (fab) {
        if (state.stage >= 2) {
          // Disc crest / valley diameters
          const crestAng = (Math.PI * 3) / 4;
          drawLeaderCallout(
            svg,
            ex + d.disc_lobe_radius_mm * Math.cos(crestAng),
            ey - d.disc_lobe_radius_mm * Math.sin(crestAng),
            -hOuter - 10 * inv,
            -hOuter * 0.80,
            `Disco: Øcr=${fmt(d.disc_lobe_radius_mm * 2, 1)} · Øv=${fmt(d.disc_valley_radius_mm * 2, 1)}`,
            inv, "var(--cad-disc1-stroke)", true, 8.6
          );
        }
        if (state.stage >= 4) {
          // Eccentric bearing OD
          drawLeaderCallout(
            svg,
            ex - rBrgOd * Math.cos(0.45),
            ey - rBrgOd * Math.sin(0.45),
            -hOuter - 10 * inv,
            -hOuter * 0.38,
            `Aloj. rod.: Ø${fmt(d.eccentric_bearing_od_mm, 1)}`,
            inv, "var(--cad-bearing-stroke)", true, 8.8
          );
          // Eccentric cam OD / Bearing ID
          drawLeaderCallout(
            svg,
            ex - rCam * Math.cos(0.15),
            ey + rCam * Math.sin(0.15),
            -hOuter - 10 * inv,
            hOuter * 0.14,
            `Leva / Rod. ID: Ø${fmt(d.eccentric_bearing_id_mm, 2)}`,
            inv, "#eab308", true, 8.6
          );
          // Input shaft diameter
          drawLeaderCallout(
            svg,
            -rSh * 0.8, rSh * 0.55,
            -hOuter - 10 * inv,
            hOuter * 0.50,
            `Eje ent.: Ø${fmt(d.input_shaft_diameter_mm, 1)}`,
            inv, "var(--cad-shaft-stroke)", true, 8.8
          );
          // Eccentricity & profile clearance note
          drawLeaderCallout(
            svg,
            ex * 0.5, ey * 0.5,
            -hOuter - 10 * inv,
            hOuter * 0.82,
            `e=${fmt(d.eccentricity_e_mm, 3)} · c=${fmt(d.profile_clearance_mm, 2)} mm`,
            inv, "var(--cad-bearing-stroke)", true, 8.6
          );
        }
      } else if (state.stage >= 2) {
        addDimLabel(svg, 0, hOuter * 0.22 + 12 * inv, `e = ${fmt(d.eccentricity_e_mm, 3)} mm`, inv, "var(--cad-bearing-stroke)", 9.5);
      }

      // Angular dimension: lobe-to-lobe phase offset between Disc 1 and Disc 2 (180°/N)
      if (state.stage >= 2 && d.disc_count === 2 && isVis("disc1") && isVis("disc2")) {
        const mCrest = Math.round((d.lobes_N * 0.5 - 1) * 0.5);
        const a1 = disc1Phi + ((2 * mCrest + 1) * Math.PI) / d.lobes_N;
        const a2 = disc2Phi + ((2 * mCrest + 1) * Math.PI) / d.lobes_N;
        const rLobe = d.disc_lobe_radius_mm;
        const rArc = Math.min(d.housing_outer_radius_mm - 2, rLobe + 9 * inv + d.pin_radius_Rr_mm * 0.6);
        const d1x = ex + rLobe * Math.cos(a1);
        const d1y = ey - rLobe * Math.sin(a1);
        const d2x = -ex + rLobe * Math.cos(a2);
        const d2y = -ey - rLobe * Math.sin(a2);
        const r1x = rArc * Math.cos(a1), r1y = -rArc * Math.sin(a1);
        const r2x = rArc * Math.cos(a2), r2y = -rArc * Math.sin(a2);

        const gPh = el("g", { "pointer-events": "none" }, svg);
        el("line", { x1: 0, y1: 0, x2: r1x, y2: r1y, stroke: "var(--cad-disc1-stroke)", "stroke-width": 0.9 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, gPh);
        el("line", { x1: 0, y1: 0, x2: r2x, y2: r2y, stroke: "var(--cad-disc2-stroke)", "stroke-width": 0.9 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, gPh);
        el("circle", { cx: d1x, cy: d1y, r: 2.3 * inv, fill: "var(--cad-disc1-stroke)" }, gPh);
        el("circle", { cx: d2x, cy: d2y, r: 2.3 * inv, fill: "var(--cad-disc2-stroke)" }, gPh);
        el("path", {
          d: `M ${r2x} ${r2y} A ${rArc} ${rArc} 0 0 0 ${r1x} ${r1y}`,
          fill: "none",
          stroke: "var(--cad-disc2-stroke)",
          "stroke-width": 1.35 * inv,
          "marker-start": "url(#dimArrow)",
          "marker-end": "url(#dimArrow)",
        }, gPh);
        const aMid = 0.5 * (a1 + a2);
        const lblR = rArc + 10 * inv;
        const phaseDeg = 180 / d.lobes_N;
        addDimLabel(
          gPh,
          lblR * Math.cos(aMid),
          -lblR * Math.sin(aMid),
          `Δθ lób. = ${fmt(phaseDeg, 1)}°`,
          inv,
          "var(--cad-disc2-stroke)",
          9.0
        );
      }
    }

    // Draw saved measurements & live preview overlay
    renderMeasurements("front", svg, inv);

    $("frontScaleInfo").textContent = `Zoom ${Math.round(state.cam.front.zoom * 100)}%`;
    const outLabel = isHousingOut ? "θ_carc" : "θ_sal";
    $("frontKinInfo").textContent = `θ_ent = ${state.angleDeg.toFixed(0)}° · ${outLabel} = ${outDispDeg.toFixed(1)}°`;
  }

  // ------------------------------------------------------------------
  // RENDER: VISTA LATERAL / CORTE A–A (Synchronized vertically!)
  // ------------------------------------------------------------------
  function renderSideView() {
    const svg = $("svgSide");
    const d = state.dims;
    if (!d) return;

    const bounds = getSideBounds();
    const vb = computeViewBox("side", bounds);
    const inv = 1 / Math.max(0.4, vb.pxPerMm);

    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    svg.innerHTML = "";
    addDefs(svg, vb.pxPerMm);

    el("rect", { x: vb.x, y: vb.y, width: vb.w, height: vb.h, fill: "url(#cadGrid)" }, svg);

    const theta = (state.angleDeg * Math.PI) / 180;
    // Live vertical reciprocation of the eccentric discs in cross-section!
    const ey1 = -d.eccentricity_e_mm * Math.sin(theta);
    const ey2 = d.eccentricity_e_mm * Math.sin(theta);

    const wTot = d.total_housing_width_mm;
    const rearT = d.rear_wall_thickness_mm;
    const flangeT = d.flange_thickness_mm;
    const clr = d.axial_clearance_mm;
    const discT = d.disc_thickness_mm;
    const discSp = d.disc_spacing_mm;
    const stackX0 = rearT + clr;
    const flangeX0 = wTot - flangeT;

    const rHIn = d.housing_inner_radius_mm;
    const rHOut = d.housing_outer_radius_mm;
    const rShIn = d.input_shaft_diameter_mm * 0.5;
    const rShOut = d.output_shaft_diameter_mm * 0.5;
    const rBrg = d.eccentric_bearing_od_mm * 0.5;
    const rCam = d.eccentric_bearing_id_mm * 0.5;
    const rVal = Math.max(rBrg + 1, d.disc_valley_radius_mm);
    const rLobe = Math.max(rVal, d.disc_lobe_radius_mm);
    const carrierT = d.output_carrier_thickness_mm;
    const carrierX0 = stackX0 + d.disc_stack_width_mm + clr;
    const useHatch = isElemVisible("hatch");
    const isSideVis = (k) => isElemVisibleIn(k, "side");

    const drawRect = (x, y, w, h, fill, stroke, strokeW = 1.35, hatchId = null, elemKey = null) => {
      const attrs = { x, y, width: w, height: h, fill };
      if (elemKey) {
        applyElemStrokeAttrs(attrs, elemKey, strokeW, inv, stroke);
      } else {
        attrs.stroke = stroke;
        attrs["stroke-width"] = strokeW * inv;
      }
      el("rect", attrs, svg);
      if (useHatch && hatchId && attrs.fill !== "none") {
        el("rect", { x, y, width: w, height: h, fill: `url(#${hatchId})`, stroke: "none", "pointer-events": "none", "fill-opacity": elemKey ? getElemStyle(elemKey).opacity : 1 }, svg);
      }
    };

    // Housing section (top + bottom cylinder, rear wall, front flange)
    if (isSideVis("housing")) {
      const hFill = elemFill("housing");
      const hStr = elemStroke("housing");
      drawRect(0, -rHOut, wTot, rHOut - rHIn, hFill, hStr, 1.4, "hatchHousing", "housing");
      drawRect(0, rHIn, wTot, rHOut - rHIn, hFill, hStr, 1.4, "hatchHousing", "housing");
      // Rear wall with bore for input shaft
      drawRect(0, -rHIn, rearT, rHIn - (rShIn + 0.8), hFill, hStr, 1.3, "hatchHousing", "housing");
      drawRect(0, rShIn + 0.8, rearT, rHIn - (rShIn + 0.8), hFill, hStr, 1.3, "hatchHousing", "housing");
      // Front flange with bore for output shaft
      if (state.stage >= 4) {
        drawRect(flangeX0, -rHIn, flangeT, rHIn - (rShOut + 1.2), hFill, hStr, 1.3, "hatchHousing", "housing");
        drawRect(flangeX0, rShOut + 1.2, flangeT, rHIn - (rShOut + 1.2), hFill, hStr, 1.3, "hatchHousing", "housing");
      }
    }

    // Center axis (ISO dash-dot)
    const shInExt = Math.max(12, rShIn * 2.1);
    const shOutExt = Math.max(14, rShOut * 1.9);
    if (isElemVisible("axes")) {
      const dash = elemDash("axes", inv, `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`);
      el("line", { x1: -shInExt - 5, y1: 0, x2: wTot + shOutExt + 5, y2: 0, stroke: elemStroke("axes"), "stroke-width": elemWidth("axes", 0.95, inv), "stroke-opacity": getElemStyle("axes").opacity, "stroke-dasharray": dash, "pointer-events": "none" }, svg);
    }

    // Crown roller pins spanning cavity up to carrier clearance (Stage >= 1)
    const pinX0 = rearT;
    const pinLen = Math.max(1, carrierX0 - clr - pinX0);
    if (isSideVis("pins")) {
      drawRect(pinX0, -(d.pitch_radius_Rp_mm + d.pin_radius_Rr_mm), pinLen, d.pin_diameter_Dr_mm, elemFill("pins"), elemStroke("pins"), 1.2, null, "pins");
      drawRect(pinX0, d.pitch_radius_Rp_mm - d.pin_radius_Rr_mm, pinLen, d.pin_diameter_Dr_mm, elemFill("pins"), elemStroke("pins"), 1.2, null, "pins");
    }

    // Input shaft extending through discs (Stage >= 4)
    if (state.stage >= 4 && isSideVis("shafts")) {
      const shaftLen = shInExt + rearT + clr + d.disc_stack_width_mm;
      drawRect(-shInExt, -rShIn, shaftLen, 2 * rShIn, elemFill("shafts"), elemStroke("shafts"), 1.35, null, "shafts");
      // Support bearing hint in rear wall
      if (isSideVis("bearing")) {
        el("rect", { x: 1, y: -rShIn - 0.8, width: Math.max(2, rearT - 2), height: rShIn * 2 + 1.6, fill: "none", stroke: elemStroke("bearing"), "stroke-width": elemWidth("bearing", 0.9, inv), "stroke-dasharray": `${2.5 * inv} ${2 * inv}`, "pointer-events": "none" }, svg);
      }
    }

    // Cycloidal Discs (Stage >= 2)
    if (state.stage >= 2) {
      const drawDiscSection = (x0, offsetY, elemKey, hatchId, topIsLobe) => {
        const fill = elemFill(elemKey);
        const stroke = elemStroke(elemKey);
        const rTop = topIsLobe ? rLobe : rVal;
        const rBot = topIsLobe ? rVal : rLobe;
        if (isSideVis(elemKey)) {
          // Upper section
          drawRect(x0, offsetY - rTop, discT, rTop - rBrg, fill, stroke, 1.45, hatchId, elemKey);
          // Lower section
          drawRect(x0, offsetY + rBrg, discT, rBot - rBrg, fill, stroke, 1.45, hatchId, elemKey);

          // Show output hole cut-through slots inside disc section
          if (state.stage >= 3 && isSideVis("outputHoles")) {
            const rh = d.output_hole_diameter_mm * 0.5;
            const rOut = d.output_pitch_radius_mm;
            const hStr = getElemStyle("outputHoles").customColor ? elemStroke("outputHoles") : stroke;
            el("rect", { x: x0, y: offsetY - rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke: hStr, "stroke-width": elemWidth("outputHoles", 0.85, inv), "data-elem-key": "outputHoles" }, svg);
            el("rect", { x: x0, y: offsetY + rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke: hStr, "stroke-width": elemWidth("outputHoles", 0.85, inv), "data-elem-key": "outputHoles" }, svg);
          }
        }

        // Eccentric cam lobe
        if (state.stage >= 4 && isSideVis("cam")) {
          const camFill = elemFill("cam", "rgba(234, 179, 8, 0.30)", 0.30);
          const camStr = elemStroke("cam", "#eab308");
          const topCamY0 = offsetY - rCam;
          const topCamH = Math.max(0, -rShIn - topCamY0);
          if (topCamH > 0.05) {
            drawRect(x0, topCamY0, discT, topCamH, camFill, camStr, 1.15, "hatchHousing", "cam");
          }
          const botCamY0 = rShIn;
          const botCamH = Math.max(0, (offsetY + rCam) - botCamY0);
          if (botCamH > 0.05) {
            drawRect(x0, botCamY0, discT, botCamH, camFill, camStr, 1.15, "hatchHousing", "cam");
          }
        }

        // Bearing outer/inner rings
        if (state.stage >= 4 && isSideVis("bearing")) {
          const brgFill = elemFill("bearing");
          const brgStr = elemStroke("bearing");
          const brgThick = Math.max(0.8, rBrg - rCam);
          drawRect(x0, offsetY - rBrg, discT, brgThick, brgFill, brgStr, 1.15, null, "bearing");
          drawRect(x0, offsetY + rCam, discT, brgThick, brgFill, brgStr, 1.15, null, "bearing");
          // Crossed X bearing symbol (classic ISO mechanical drafting!)
          const bw = elemWidth("bearing", 0.8, inv);
          el("line", { x1: x0, y1: offsetY - rBrg, x2: x0 + discT, y2: offsetY - rCam, stroke: brgStr, "stroke-width": bw, "pointer-events": "none" }, svg);
          el("line", { x1: x0 + discT, y1: offsetY - rBrg, x2: x0, y2: offsetY - rCam, stroke: brgStr, "stroke-width": bw, "pointer-events": "none" }, svg);
          el("line", { x1: x0, y1: offsetY + rCam, x2: x0 + discT, y2: offsetY + rBrg, stroke: brgStr, "stroke-width": bw, "pointer-events": "none" }, svg);
          el("line", { x1: x0 + discT, y1: offsetY + rCam, x2: x0, y2: offsetY + rBrg, stroke: brgStr, "stroke-width": bw, "pointer-events": "none" }, svg);
        }

        // Local disc centerline
        if (state.stage >= 4 && isElemVisible("axes") && isSideVis(elemKey)) {
          el("line", { x1: x0 - 2.5, y1: offsetY, x2: x0 + discT + 2.5, y2: offsetY, stroke, "stroke-width": 0.8 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}`, "pointer-events": "none" }, svg);
        }
      };

      drawDiscSection(stackX0, ey1, "disc1", "hatchDisc1", Math.sin(theta) < 0);

      // Disc 2 + spacer ring
      if (d.disc_count === 2) {
        const d2X0 = stackX0 + discT + discSp;
        if (discSp > 0.2 && state.stage >= 4 && isSideVis("shafts") && isSideVis("disc2")) {
          drawRect(stackX0 + discT, -rBrg * 0.9, discSp, rBrg * 0.35, elemFill("shafts"), elemStroke("shafts"), 0.9, null, "shafts");
          drawRect(stackX0 + discT, rBrg * 0.55, discSp, rBrg * 0.35, elemFill("shafts"), elemStroke("shafts"), 0.9, null, "shafts");
        }
        drawDiscSection(d2X0, ey2, "disc2", "hatchDisc2", Math.sin(theta) >= 0);
      }
    }

    // Output carrier flange (independent thickness!), output pins, and output shaft (Stage >= 3 / 4)
    if (state.stage >= 3) {
      const rCarrier = Math.min(rHIn - 1.2, d.output_pitch_radius_mm + d.output_pin_diameter_mm * 1.45);
      const rOp = d.output_pitch_radius_mm;
      const rPinOut = d.output_pin_diameter_mm * 0.5;
      const pinOutX0 = stackX0 + 0.4;
      const pinOutLen = carrierX0 - pinOutX0 + carrierT;

      // Output pins passing through disc slots
      if (isSideVis("outputPins")) {
        drawRect(pinOutX0, -rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, elemFill("outputPins"), elemStroke("outputPins"), 1.25, null, "outputPins");
        drawRect(pinOutX0, rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, elemFill("outputPins"), elemStroke("outputPins"), 1.25, null, "outputPins");
      }

      if (state.stage >= 4) {
        if (isSideVis("carrier")) {
          // Carrier plate with exact independent thickness output_carrier_thickness_mm
          drawRect(carrierX0, -rCarrier, carrierT, rCarrier * 2, elemFill("carrier"), elemStroke("carrier"), 1.35, "hatchCarrier", "carrier");
        }
        if (isSideVis("shafts")) {
          // Output shaft
          const outStartX = carrierX0 + carrierT;
          const outLen = (wTot + shOutExt) - outStartX;
          drawRect(outStartX, -rShOut, outLen, rShOut * 2, elemFill("shafts"), elemStroke("shafts"), 1.4, null, "shafts");
        }
      }
    }

    // Axial & radial technical dimensions (cotas de fabricación completas)
    if (state.layers.dims) {
      const fab = !!state.layers.fabDims;
      const topY = -rHOut;
      const botY = rHOut;
      const rOp = d.output_pitch_radius_mm;
      const pinOutX0 = stackX0 + 0.4;
      const pinOutLen = carrierX0 - pinOutX0 + carrierT;
      const totalLen = shInExt + wTot + shOutExt;

      // Bottom horizontal chain (3 clean non-overlapping tiers!)
      const bRow1 = botY + 15 * inv + rHOut * 0.05;
      const bRow2 = botY + 33 * inv + rHOut * 0.10;
      const bRow3 = botY + 51 * inv + rHOut * 0.15;
      drawLinearDimH(svg, 0, wTot, botY, bRow1, `Ancho=${fmt(wTot, 1)} mm`, inv);

      if (fab) {
        if (state.stage >= 3) {
          drawLinearDimH(svg, pinOutX0, pinOutX0 + pinOutLen, rOp + d.output_pin_diameter_mm * 0.5, bRow2, `L pin sal.=${fmt(pinOutLen, 1)}`, inv);
        }
        drawLinearDimH(svg, -shInExt, 0, rShIn, bRow2, `${fmt(shInExt, 1)}`, inv, -shInExt - 26 * inv);
        drawLinearDimH(svg, wTot, wTot + shOutExt, rShOut, bRow2, `${fmt(shOutExt, 1)}`, inv, wTot + shOutExt + 26 * inv);
        drawLinearDimH(svg, -shInExt, wTot + shOutExt, botY, bRow3, `Largo total = ${fmt(totalLen, 1)} mm`, inv);
      } else if (state.stage >= 4) {
        drawLinearDimH(svg, carrierX0, carrierX0 + carrierT, botY, bRow2, `Plato=${fmt(carrierT, 1)}`, inv);
      }

      // Top horizontal chain (spread cleanly with labelX offsets so ZERO overlap!)
      const tRow1 = topY - 14 * inv - rHOut * 0.04;
      const tRow2 = topY - 32 * inv - rHOut * 0.09;
      if (state.stage >= 2) {
        drawLinearDimH(svg, stackX0, stackX0 + discT, topY, tRow1, `t=${fmt(discT, 1)}`, inv, -8 * inv);
        if (d.disc_count === 2 && discSp > 0) {
          drawLinearDimH(svg, stackX0 + discT, stackX0 + discT + discSp, topY, tRow2, `s=${fmt(discSp, 1)}`, inv, wTot * 0.5);
        }
      }
      if (fab) {
        drawLinearDimH(svg, 0, rearT, topY, tRow2, `Tras.=${fmt(rearT, 1)}`, inv, -32 * inv);
        if (state.stage >= 4) {
          drawLinearDimH(svg, carrierX0, carrierX0 + carrierT, topY, tRow2, `P=${fmt(carrierT, 1)}`, inv, wTot + 30 * inv);
          drawLinearDimH(svg, flangeX0, wTot, topY, tRow1, `Tapa=${fmt(flangeT, 1)}`, inv, wTot + 36 * inv);
        }
        // Crown pin length + axial clearance summary
        drawLinearDimH(svg, pinX0, pinX0 + pinLen, topY, topY - 50 * inv - rHOut * 0.14, `L pin cor.=${fmt(pinLen, 1)} · c_ax=${fmt(clr, 1)} · pared=${fmt(d.housing_wall_mm, 1)}`, inv);
      }

      // Left vertical diameters (staggered vertically & horizontally so ZERO overlap!)
      if (state.stage >= 4) {
        drawLinearDimV(svg, -rShIn, rShIn, -shInExt, -shInExt - 14 * inv, `Ø${fmt(d.input_shaft_diameter_mm, 1)}`, inv, 0);
      }
      if (fab) {
        drawLinearDimV(svg, -rHIn, rHIn, 0, -shInExt - 42 * inv, `Ø Int.${fmt(rHIn * 2, 1)}`, inv, rHIn * 0.56);
        if (state.stage >= 4) {
          // Leaders for eccentric bearing OD & cam ID
          drawLeaderCallout(
            svg, stackX0, -rBrg,
            -shInExt - 8 * inv, -rHOut * 0.62,
            `Rod. OD: Ø${fmt(d.eccentric_bearing_od_mm, 1)}`,
            inv, "var(--cad-bearing-stroke)", true, 8.4
          );
          drawLeaderCallout(
            svg, stackX0, ey1 - rCam,
            -shInExt - 8 * inv, -rHOut * 0.34,
            `Leva ID: Ø${fmt(d.eccentric_bearing_id_mm, 2)}`,
            inv, "#eab308", true, 8.4
          );
        }
      }

      // Right vertical diameters (staggered cleanly in X & Y with zero overlap!)
      const xDimOut = wTot + Math.max(12 * inv, shOutExt * 0.30);
      drawLinearDimV(svg, -rHOut, rHOut, wTot, xDimOut, `Ø${fmt(rHOut * 2, 1)}`, inv, rHOut * 0.56);
      if (state.stage >= 4) {
        drawLinearDimV(svg, -rShOut, rShOut, wTot + shOutExt, wTot + shOutExt + 18 * inv, `Ø${fmt(d.output_shaft_diameter_mm, 1)}`, inv, 0);
      }
      if (fab && state.stage >= 3) {
        // Ø PCD output pins on right side
        const xDimPcdOut = wTot + shOutExt + 44 * inv;
        drawLinearDimV(svg, -rOp, rOp, carrierX0, xDimPcdOut, `PCD Ø${fmt(rOp * 2, 1)}`, inv, -rOp * 0.58);
        // Pin diameter leader (top output pin)
        drawLeaderCallout(
          svg, pinOutX0 + pinOutLen * 0.5, -rOp - d.output_pin_diameter_mm * 0.5,
          wTot + 10 * inv, -rHOut * 0.66,
          `Pin sal. Ø${fmt(d.output_pin_diameter_mm, 2)}`,
          inv, "var(--cad-out-stroke)", false, 8.4
        );
        // Crown pin diameter leader
        drawLeaderCallout(
          svg, pinX0 + pinLen * 0.5, -d.pitch_radius_Rp_mm,
          wTot + 10 * inv, -rHOut * 0.88,
          `Pin cor. Ø${fmt(d.pin_diameter_Dr_mm, 2)}`,
          inv, "var(--cad-pin-stroke)", false, 8.4
        );
      }

      // Crown pitch circle label inside upper cavity
      addDimLabel(svg, wTot * 0.5, -rHIn - 8 * inv, `PCD corona: Ø${fmt(d.pitch_radius_Rp_mm * 2, 1)}`, inv, "var(--cad-pin-stroke)", 8.8);
    }

    // Draw saved measurements & live preview overlay
    renderMeasurements("side", svg, inv);

    $("sideScaleInfo").textContent = `Zoom ${Math.round(state.cam.side.zoom * 100)}%`;
  }

  function renderViews() {
    if (!state.dims) return;
    renderFrontView();
    renderSideView();
    if (state.iso3d && state.iso3d.ok) {
      state.iso3d.theme = state.theme;
      state.iso3d.angleDeg = state.angleDeg;
      state.iso3d.render();
    }
  }

  // ------------------------------------------------------------------
  // 3D Isometric Parts & Cutaway Inspector
  // ------------------------------------------------------------------
  function buildIsoPartsUI() {
    const viewer = state.iso3d;
    const host = $("isoPartsList");
    if (!viewer || !host) return;
    host.innerHTML = "";
    Object.entries(viewer.parts).forEach(([key, part]) => {
      const row = document.createElement("div");
      row.className = `iso-part-row${part.visible ? "" : " off"}`;
      row.dataset.partKey = key;

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = part.color;

      const name = document.createElement("span");
      name.className = "iso-part-name";
      name.textContent = part.label;

      const visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = `iso-mini-btn${part.visible ? " on" : ""}`;
      visBtn.title = `Mostrar u ocultar ${part.label}`;
      visBtn.textContent = "👁";
      visBtn.addEventListener("click", () => {
        part.visible = !part.visible;
        visBtn.classList.toggle("on", part.visible);
        row.classList.toggle("off", !part.visible);
        viewer.render();
      });

      const cutBtn = document.createElement("button");
      cutBtn.type = "button";
      cutBtn.className = `iso-mini-btn${part.cut ? " cut-on" : ""}`;
      cutBtn.title = `Aplicar vista de corte a ${part.label}`;
      cutBtn.textContent = "✂";
      cutBtn.addEventListener("click", () => {
        part.cut = !part.cut;
        cutBtn.classList.toggle("cut-on", part.cut);
        viewer.render();
      });

      row.append(dot, name, visBtn, cutBtn);
      host.appendChild(row);
    });
  }

  function syncIsoPartButtons() {
    const viewer = state.iso3d;
    if (!viewer) return;
    document.querySelectorAll(".iso-part-row").forEach((row) => {
      const p = viewer.parts[row.dataset.partKey];
      if (!p) return;
      row.classList.toggle("off", !p.visible);
      const btns = row.querySelectorAll(".iso-mini-btn");
      if (btns[0]) btns[0].classList.toggle("on", p.visible);
      if (btns[1]) btns[1].classList.toggle("cut-on", p.cut);
    });
  }

  // ------------------------------------------------------------------
  // Export bundled technical SVG sheet (Front + Side + Title Block)
  // ------------------------------------------------------------------
  function buildExportSvgSheet() {
    const d = state.dims;
    if (!d) return "";
    const front = $("svgFront").cloneNode(true);
    const side = $("svgSide").cloneNode(true);
    const bg = state.theme === "light" ? "#ffffff" : "#0d131d";
    const fg = state.theme === "light" ? "#0f172a" : "#e2e8f0";
    const border = state.theme === "light" ? "#334155" : "#3b4e6b";

    // Inline computed colors by referencing theme variables inside embedded <style>
    const cssText = Array.from(document.styleSheets)
      .map((s) => {
        try {
          return Array.from(s.cssRules).map((r) => r.cssText).join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="820" viewBox="0 0 1400 820">
  <style>${cssText}</style>
  <rect x="0" y="0" width="1400" height="820" fill="${bg}" />
  <rect x="18" y="18" width="1364" height="784" fill="none" stroke="${border}" stroke-width="2" />
  <text x="42" y="52" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700">VISTA FRONTAL — SECCIÓN NORMAL</text>
  <text x="742" y="52" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700">VISTA LATERAL — CORTE A-A</text>
  <line x1="710" y1="30" x2="710" y2="690" stroke="${border}" stroke-dasharray="6 4" />
  <g transform="translate(30, 68)">
    <svg width="650" height="600" viewBox="${front.getAttribute("viewBox")}">${front.innerHTML}</svg>
  </g>
  <g transform="translate(730, 68)">
    <svg width="640" height="600" viewBox="${side.getAttribute("viewBox")}">${side.innerHTML}</svg>
  </g>
  <rect x="18" y="692" width="1364" height="110" fill="none" stroke="${border}" stroke-width="1.5" />
  <text x="40" y="726" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="16" font-weight="700">CYCLOIDAL LAB — PLANO TÉCNICO 2D | i = ${d.ratio}:1 (${d.disc_count} disco${d.disc_count > 1 ? "s" : ""})</text>
  <text x="40" y="756" fill="${fg}" font-family="Consolas, monospace" font-size="13">N=${d.lobes_N} lóbulos | Z=${d.pins_Z} pines | Rp=${fmt(d.pitch_radius_Rp_mm, 2)} mm | Rr=${fmt(d.pin_radius_Rr_mm, 3)} mm | e=${fmt(d.eccentricity_e_mm, 3)} mm | K1=${fmt(d.k1_factor, 3)}</text>
  <text x="40" y="782" fill="${fg}" font-family="Consolas, monospace" font-size="13">Salida: ${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)} mm (pin Ø${fmt(d.output_pin_diameter_mm, 2)}) en R=${fmt(d.output_pitch_radius_mm, 2)} mm | Carcasa: Ø${fmt(d.housing_outer_radius_mm * 2, 1)} × ${fmt(d.total_housing_width_mm, 1)} mm</text>
</svg>`;
  }

  // ------------------------------------------------------------------
  // Animation Loop
  // ------------------------------------------------------------------
  function togglePlay() {
    state.playing = !state.playing;
    $("playIcon").innerHTML = state.playing
      ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
      : '<polygon points="6 4 20 12 6 20 6 4"/>';
    if (state.playing) {
      state.lastFrameTime = performance.now();
      const tick = (now) => {
        if (!state.playing) return;
        const dt = (now - state.lastFrameTime) / 1000;
        state.lastFrameTime = now;
        state.angleDeg = (state.angleDeg + dt * 75 * state.speed) % 360;
        $("angleSlider").value = String(Math.round(state.angleDeg));
        $("angleLabel").textContent = `${Math.round(state.angleDeg)}°`;
        renderViews();
        state.animRaf = requestAnimationFrame(tick);
      };
      state.animRaf = requestAnimationFrame(tick);
    } else if (state.animRaf) {
      cancelAnimationFrame(state.animRaf);
      state.animRaf = null;
    }
  }

  // ------------------------------------------------------------------
  // Wire Events
  // ------------------------------------------------------------------
  function wireEvents() {
    const toggleSidebar = () => {
      $("workspace").classList.toggle("sidebar-collapsed");
      updateWindowToggleUI();
      setTimeout(fitAllViews, 190);
    };
    const toggleDrawer = () => {
      $("mainArea").classList.toggle("drawer-collapsed");
      updateWindowToggleUI();
      setTimeout(fitAllViews, 40);
    };
    $("btnToggleSidebar").addEventListener("click", toggleSidebar);
    $("btnWinBrowser").addEventListener("click", toggleSidebar);
    $("btnToggleDrawer").addEventListener("click", toggleDrawer);
    $("btnWinDrawer").addEventListener("click", toggleDrawer);

    // Inventor-style Ribbon Tabs
    document.querySelectorAll("[data-ribbon-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.ribbonTab;
        document.querySelectorAll("[data-ribbon-tab]").forEach((b) => b.classList.toggle("active", b.dataset.ribbonTab === t));
        document.querySelectorAll("[data-ribbon-pane]").forEach((p) => p.classList.toggle("active", p.dataset.ribbonPane === t));
      });
    });

    // Inventor-style Model Browser Tabs
    document.querySelectorAll("[data-browser-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.browserTab;
        document.querySelectorAll("[data-browser-tab]").forEach((b) => b.classList.toggle("active", b.dataset.browserTab === t));
        $("browserPaneParams").classList.toggle("hidden", t !== "params");
        $("browserPaneModel").classList.toggle("hidden", t !== "model");
      });
    });

    $("btnTheme").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", state.theme);
      renderViews();
    });

    $("btnOpenWizard").addEventListener("click", () => openWizard(1));
    $("wizSkip").addEventListener("click", closeWizard);
    $("wizBack").addEventListener("click", () => {
      if (state.wizStep > 1) renderWizardStep(state.wizStep - 1);
    });
    $("wizNext").addEventListener("click", () => {
      if (state.wizStep < 3) renderWizardStep(state.wizStep + 1);
      else closeWizard();
    });
    document.querySelectorAll(".wiz-step-ind").forEach((btn) => {
      btn.addEventListener("click", () => renderWizardStep(Number(btn.dataset.wizStep)));
    });

    $("presetSelect").addEventListener("change", (ev) => applyPreset(ev.target.value));

    document.querySelectorAll("[data-layout]").forEach((b) => {
      b.addEventListener("click", () => setLayout(b.dataset.layout));
    });
    document.querySelectorAll("[data-stage]").forEach((b) => {
      b.addEventListener("click", () => setStage(Number(b.dataset.stage)));
    });
    document.querySelectorAll("[data-layer]").forEach((b) => {
      b.addEventListener("click", () => {
        const k = b.dataset.layer;
        state.layers[k] = !state.layers[k];
        if (state.elemStyles[k]) state.elemStyles[k].visible = state.layers[k];
        syncModelTreeAndRibbon();
        renderViews();
      });
    });

    $("btnShowAllAll").addEventListener("click", showAllElements2D);
    $("btnModelShowAll").addEventListener("click", showAllElements2D);
    $("btnModelCutHousing").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.entries(state.iso3d.parts).forEach(([k, p]) => { p.cut = k === "housing" || k === "bearings"; });
      if (state.iso3d.globalCutType === 0) {
        state.iso3d.globalCutType = 1;
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
      }
      syncModelTreeAndRibbon();
      state.iso3d.render();
    });
    $("btnModelCutAll").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => { p.cut = true; });
      if (state.iso3d.globalCutType === 0) {
        state.iso3d.globalCutType = 1;
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
      }
      syncModelTreeAndRibbon();
      state.iso3d.render();
    });
    $("btnModelCutNone").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => { p.cut = false; });
      syncModelTreeAndRibbon();
      state.iso3d.render();
    });

    // Dismiss AutoCAD context menu on outside click / scroll
    document.addEventListener("click", closeCadContextMenu);
    window.addEventListener("blur", closeCadContextMenu);

    // Quick simulation & export tab links
    $("btnQuickSim").addEventListener("click", openSimulationModal);
    $("btnExportLoadJson").addEventListener("click", () => $("btnLoadJson").click());
    $("btnExportSaveJson").addEventListener("click", () => $("btnSaveJson").click());
    $("btnGoEquations").addEventListener("click", () => openDrawerTab("equations"));
    $("btnGoAssembly").addEventListener("click", () => openDrawerTab("assembly"));

    // Measurement tool controls
    document.querySelectorAll("[data-measure]").forEach((btn) => {
      btn.addEventListener("click", () => setMeasureMode(btn.dataset.measure));
    });
    const syncSnapBtns = () => {
      $("btnSnap").classList.toggle("on", state.measure.snap);
      $("btnSnapArrow").classList.toggle("on", state.measure.snap);
    };
    const closeSnapMenu = () => {
      const m = $("snapMenu");
      if (m) m.classList.add("hidden");
    };
    $("btnSnap").addEventListener("click", () => {
      state.measure.snap = !state.measure.snap;
      syncSnapBtns();
      showToast(state.measure.snap ? "OSNAP activado" : "OSNAP desactivado");
    });
    $("btnSnapArrow").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const menu = $("snapMenu");
      const wasHidden = menu.classList.contains("hidden");
      closeCadContextMenu();
      if (!wasHidden) {
        menu.classList.add("hidden");
        return;
      }
      const rect = $("snapSplit").getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 210, rect.left))}px`;
      menu.style.top = `${rect.bottom + 4}px`;
      menu.classList.remove("hidden");
    });
    $("snapMenu").addEventListener("click", (ev) => ev.stopPropagation());
    document.querySelectorAll("[data-osnap]").forEach((cb) => {
      cb.checked = !!state.measure.osnap[cb.dataset.osnap];
      cb.addEventListener("change", () => {
        state.measure.osnap[cb.dataset.osnap] = cb.checked;
        if (cb.checked && !state.measure.snap) {
          state.measure.snap = true;
          syncSnapBtns();
        }
      });
    });
    $("btnSnapAll").addEventListener("click", () => {
      Object.keys(state.measure.osnap).forEach((k) => { state.measure.osnap[k] = true; });
      document.querySelectorAll("[data-osnap]").forEach((cb) => { cb.checked = true; });
      state.measure.snap = true;
      syncSnapBtns();
    });
    $("btnSnapNone").addEventListener("click", () => {
      Object.keys(state.measure.osnap).forEach((k) => { state.measure.osnap[k] = false; });
      document.querySelectorAll("[data-osnap]").forEach((cb) => { cb.checked = false; });
    });
    document.addEventListener("click", closeSnapMenu);
    $("btnClearMeasures").addEventListener("click", clearMeasures);
    $("btnClearMeasuresPanel").addEventListener("click", clearMeasures);

    document.querySelectorAll("[data-zoom-view]").forEach((b) => {
      b.addEventListener("click", () => {
        const v = b.dataset.zoomView;
        const dir = b.dataset.zoomDir;
        if (dir === "fit") fitView(v);
        else {
          state.cam[v].zoom = Math.max(0.35, Math.min(18, state.cam[v].zoom * (dir === "in" ? 1.25 : 0.8)));
          renderViews();
        }
      });
    });

    $("btnFitAll").addEventListener("click", fitAllViews);
    $("btnPlay").addEventListener("click", togglePlay);
    $("angleSlider").addEventListener("input", (ev) => {
      state.angleDeg = Number(ev.target.value);
      $("angleLabel").textContent = `${state.angleDeg}°`;
      renderViews();
    });
    $("btnSpeed").addEventListener("click", () => {
      const idx = (state.speeds.indexOf(state.speed) + 1) % state.speeds.length;
      state.speed = state.speeds[idx];
      $("btnSpeed").textContent = `${state.speed}×`;
    });

    // Tabs
    const openTab = (name) => openDrawerTab(name);
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => openTab(b.dataset.tab)));
    $("topStatusPill").addEventListener("click", () => openTab("diagnostics"));

    // Copy equations
    $("btnCopyReadable").addEventListener("click", async () => {
      if (!state.equations) return;
      await window.pywebview.api.copy_text(state.equations.readable);
      showToast("Ecuaciones copiadas al portapapeles");
    });
    if ($("osFormatSelect")) {
      $("osFormatSelect").addEventListener("change", renderOnshapeBox);
    }
    $("btnCopyOnshape").addEventListener("click", async () => {
      const sel = getSelectedOnshape();
      if (!sel) return;
      const blk = `Min parameter: ${sel.min} | Max parameter: ${sel.max}\nX = ${sel.x}\nY = ${sel.y}\nZ = ${sel.z}`;
      await window.pywebview.api.copy_text(blk);
      showToast("Bloque de Onshape copiado al portapapeles");
    });
    $("btnCopyOsX").addEventListener("click", async () => {
      const sel = getSelectedOnshape();
      if (!sel) return;
      await window.pywebview.api.copy_text(sel.x);
      showToast("Expresión X de Onshape copiada");
    });
    $("btnCopyOsY").addEventListener("click", async () => {
      const sel = getSelectedOnshape();
      if (!sel) return;
      await window.pywebview.api.copy_text(sel.y);
      showToast("Expresión Y de Onshape copiada");
    });
    $("btnCopyOsZ").addEventListener("click", async () => {
      const sel = getSelectedOnshape();
      if (!sel) return;
      await window.pywebview.api.copy_text(sel.z);
      showToast(`Expresión Z (${sel.z}) copiada`);
    });

    // Simulation modal controls
    if ($("btnOpenSim")) $("btnOpenSim").addEventListener("click", openSimulationModal);
    $("btnCloseSim").addEventListener("click", () => $("simBackdrop").classList.add("hidden"));
    $("simBackdrop").addEventListener("click", (ev) => {
      if (ev.target === $("simBackdrop")) $("simBackdrop").classList.add("hidden");
    });
    $("btnRunSim").addEventListener("click", executeSimulation);
    ["simMatDisc", "simMatPin", "simMatShaft"].forEach((id) => {
      $(id).addEventListener("change", executeSimulation);
    });

    // DXF dropdown
    const dd = $("dxfDropdown");
    $("btnDxfMenu").addEventListener("click", (ev) => {
      ev.stopPropagation();
      dd.classList.toggle("open");
    });
    document.addEventListener("click", () => dd.classList.remove("open"));
    document.querySelectorAll("[data-dxf-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        dd.classList.remove("open");
        const mode = btn.dataset.dxfMode;
        const res = await window.pywebview.api.export_dxf_dialog(state.params, mode);
        if (res.ok) showToast(`DXF guardado: ${res.path}`);
        else if (!res.cancelled) showToast("Error exportando DXF: " + res.error, "err");
      });
    });

    // SVG export
    $("btnExportSvg").addEventListener("click", async () => {
      if (!state.dims) return;
      const svgMarkup = buildExportSvgSheet();
      const res = await window.pywebview.api.export_svg_dialog(svgMarkup, state.dims.ratio);
      if (res.ok) showToast(`Lámina SVG guardada: ${res.path}`);
      else if (!res.cancelled) showToast("Error exportando SVG: " + res.error, "err");
    });

    // Save / Load JSON
    $("btnSaveJson").addEventListener("click", async () => {
      const res = await window.pywebview.api.save_project_dialog(state.params);
      if (res.ok) showToast(`Diseño guardado: ${res.path}`);
      else if (!res.cancelled) showToast("Error al guardar: " + res.error, "err");
    });
    $("btnLoadJson").addEventListener("click", async () => {
      const res = await window.pywebview.api.load_project_dialog();
      if (res.ok) {
        state.params = res.params;
        state.dims = res.dims;
        state.profile = res.profile;
        state.equations = res.equations;
        syncDisplayedValues();
        updateAllUI();
        fitAllViews();
        showToast(`Diseño cargado: ${res.path}`);
      } else if (!res.cancelled) {
        showToast("Error al abrir: " + res.error, "err");
      }
    });

    // Pan/zoom bindings
    bindPanZoom("front", $("svgFront"));
    bindPanZoom("side", $("svgSide"));

    // Resize observer
    window.addEventListener("resize", () => renderViews());

    // Desktop-style mouse-draggable panel & viewport splitters
    bindSplitters();

    // 3D Isometric view controls
    document.querySelectorAll("[data-iso-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.iso3d) state.iso3d.resetView(btn.dataset.isoPreset);
      });
    });
    document.querySelectorAll("[data-cut-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = Number(btn.dataset.cutType);
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === t));
        if (state.iso3d) {
          state.iso3d.globalCutType = t;
          state.iso3d.render();
        }
      });
    });
    $("isoExplodeSlider").addEventListener("input", (ev) => {
      const val = Number(ev.target.value);
      $("isoExplodeVal").textContent = `${val}%`;
      if (state.iso3d) {
        state.iso3d.explode = val / 100;
        state.iso3d.render();
      }
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (ev.code === "Space") {
        ev.preventDefault();
        togglePlay();
      } else if (ev.key === "f" || ev.key === "F") {
        fitAllViews();
      } else if (ev.key === "d" || ev.key === "D") {
        const chip = document.querySelector('[data-layer="dims"]');
        if (chip) chip.click();
      } else if (ev.key === "t" || ev.key === "T") {
        $("btnTheme").click();
      } else if (ev.key === "Escape") {
        closeCadContextMenu();
        if (state.measure.mode !== "pan") {
          setMeasureMode("pan");
        } else if (state.selectedElem || state.emphasizedElem) {
          state.selectedElem = null;
          state.emphasizedElem = null;
          sync3DVisibility();
          updateSelectionBar();
          syncModelTreeAndRibbon();
          renderViews();
        }
      } else if ((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")) {
        ev.preventDefault();
        $("btnSaveJson").click();
      }
    });
  }

  // ------------------------------------------------------------------
  // Structural & Performance Simulation Modal
  // ------------------------------------------------------------------
  function openSimulationModal() {
    if (!state.params || !state.dims) return;
    $("simRpm").value = String(state.params.input_rpm ?? 1000);
    $("simTorque").value = String(state.params.input_torque_nm ?? 2);
    const modeLabel = state.dims.output_mode === "housing" ? "Salida carcasa" : "Salida flecha";
    $("simSubhead").textContent =
      `i_ef=${state.dims.effective_ratio}:1 (${modeLabel}) · ${state.dims.disc_count} disco(s) t=${fmt(state.dims.disc_thickness_mm, 1)} mm · ` +
      `Rp=${fmt(state.dims.pitch_radius_Rp_mm, 1)} mm · Rr=${fmt(state.dims.pin_radius_Rr_mm, 2)} mm`;
    $("simBackdrop").classList.remove("hidden");
    executeSimulation();
  }

  function renderBarChart(svgId, values, prefix, colorVar) {
    const svg = $(svgId);
    if (!svg) return;
    svg.innerHTML = "";
    const W = 420, H = 132, padL = 38, padR = 12, padT = 14, padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxV = Math.max(1, ...values);
    const n = Math.max(1, values.length);

    // Horizontal grid lines (0, 50%, 100%)
    [0, 0.5, 1].forEach((f) => {
      const y = padT + plotH * (1 - f);
      el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "var(--border)", "stroke-width": 1, "stroke-dasharray": f > 0 ? "3 3" : "" }, svg);
      const t = el("text", { x: padL - 5, y: y + 3.5, "text-anchor": "end", fill: "var(--text-dim)", "font-size": 9.5, class: "svg-dim-text" }, svg);
      t.textContent = (maxV * f).toFixed(maxV >= 100 ? 0 : 1);
    });

    const slotW = plotW / n;
    const barW = Math.max(4, Math.min(28, slotW * 0.68));
    values.forEach((v, i) => {
      const h = (v / maxV) * plotH;
      const x = padL + i * slotW + (slotW - barW) * 0.5;
      const y = padT + plotH - h;
      el("rect", {
        x, y, width: barW, height: Math.max(1, h), rx: 2,
        fill: v > 0 ? `var(${colorVar})` : "var(--bg-elevated)",
        "fill-opacity": v > 0 ? 0.85 : 0.45,
      }, svg);
      const lbl = el("text", { x: x + barW * 0.5, y: H - 8, "text-anchor": "middle", fill: "var(--text-muted)", "font-size": 9, class: "svg-dim-text" }, svg);
      lbl.textContent = `${prefix}${i + 1}`;
      if (v >= maxV * 0.85 && v > 0) {
        const vt = el("text", { x: x + barW * 0.5, y: Math.max(10, y - 3), "text-anchor": "middle", fill: "var(--text)", "font-size": 8.5, class: "svg-dim-text" }, svg);
        vt.textContent = v.toFixed(0);
      }
    });
  }

  async function executeSimulation() {
    if (!hasBridge() || !state.params) return;
    const rpm = Math.max(0, parseFloat($("simRpm").value) || 0);
    const torque = Math.max(0, parseFloat($("simTorque").value) || 0);
    const targetFs = Math.max(1.0, parseFloat($("simTargetFs").value) || 1.5);
    const discMat = $("simMatDisc").value || "steel_4140";
    const pinMat = $("simMatPin").value || "steel_52100";
    const shaftMat = $("simMatShaft").value || "steel_4140";

    // Sync simulation RPM/torque back into main params so KPIs stay consistent
    state.params.input_rpm = rpm;
    state.params.input_torque_nm = torque;
    syncDisplayedValues();

    const res = await window.pywebview.api.simulate_design({
      params: state.params,
      input_rpm: rpm,
      input_torque_nm: torque,
      disc_material: discMat,
      pin_material: pinMat,
      shaft_material: shaftMat,
      target_fs: targetFs,
    });
    if (!res || !res.ok) {
      showToast("Error en simulación: " + ((res && res.error) || "desconocido"), "err");
      return;
    }

    // Verdict banner
    const vBox = $("simVerdict");
    vBox.className = `sim-verdict ${res.verdict}`;
    vBox.innerHTML = `
      <div class="sim-verdict-main">
        <span class="sim-verdict-badge">${res.verdict_label}</span>
        <span class="sim-verdict-fs mono">FS mínimo: ${fmt(res.min_fs, 2)} (objetivo ≥ ${fmt(res.target_fs, 1)})</span>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);">
        Punto crítico: <strong style="color:var(--text);">${res.bottleneck}</strong>
      </div>
    `;

    // Simulation KPIs
    const pw = res.power, fr = res.forces, dy = res.dynamics;
    const simKpis = [
      { label: "Potencia entrada / salida", val: `${fmt(pw.power_in_w, 1)} / ${fmt(pw.power_out_w, 1)} W`, sub: `Pérdidas: ${fmt(pw.power_loss_w, 1)} W` },
      { label: "Eficiencia estimada (η)", val: `${fmt(pw.efficiency_pct, 1)} %`, sub: `Par sal.: ${fmt(pw.output_torque_nm, 2)} N·m` },
      { label: "RPM salida / i efectivo", val: `${fmt(pw.output_rpm, 1)} rpm`, sub: `i_ef = ${res.inputs.effective_ratio}:1 · ${fmt(pw.torque_per_disc_nm, 2)} N·m/disco` },
      { label: "Vida rod. excéntrico (L10h)", val: fr.bearing_l10h >= 999999 ? "> 1,000,000 h" : `${Math.round(fr.bearing_l10h).toLocaleString()} h`, sub: `C est. ${Math.round(fr.bearing_c_est_n)} N · F_rad ${fmt(fr.f_ecc_radial_n, 0)} N`, cls: fr.bearing_l10h < 1000 ? "err" : fr.bearing_l10h < 5000 ? "warn" : "" },
      { label: "Fuerza máx. corona / salida", val: `${fmt(fr.f_ring_max_n, 0)} / ${fmt(fr.f_out_max_n, 0)} N`, sub: `Áng. presión máx.: ${fmt(fr.pressure_angle_max_deg, 1)}°`, cls: fr.pressure_angle_max_deg > 50 ? "warn" : "" },
      { label: "Deflexión pin salida", val: `${fmt(fr.defl_pin_out_mm, 4)} mm`, sub: `Holgura perfil: ${fmt(state.dims.profile_clearance_mm, 2)} mm`, cls: fr.defl_pin_out_mm > state.dims.profile_clearance_mm ? "warn" : "" },
      { label: "Desbalanceo / Masa disco", val: `${fmt(dy.unbalance_force_n, 1)} N`, sub: dy.rocking_moment_nm > 0 ? `Cabeceo: ${fmt(dy.rocking_moment_nm, 2)} N·m · ${fmt(dy.disc_mass_g, 0)} g/d` : `Masa: ${fmt(dy.disc_mass_g, 0)} g`, cls: dy.unbalance_force_n > 25 ? "warn" : "" },
      { label: "Deslizamiento / PV / f_mesh", val: `${fmt(dy.slide_vel_out_ms, 2)} m/s`, sub: `PV=${fmt(dy.pv_out_mpa_ms, 1)} MPa·m/s · ${fmt(dy.mesh_freq_hz, 0)} Hz` },
    ];
    $("simKpis").innerHTML = simKpis
      .map((k) => `<div class="kpi-card ${k.cls || ""}"><div class="kpi-label">${k.label}</div><div class="kpi-val mono">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`)
      .join("");

    // Strength checks with utilization bars
    $("simChecks").innerHTML = res.checks
      .map((c) => {
        const utilPct = Math.min(100, c.limit > 0 ? (c.stress / c.limit) * 100 : 0);
        const fsTxt = c.fs >= 99 ? ">99" : fmt(c.fs, 2);
        return `
          <div class="sim-check-row">
            <div class="sim-check-top">
              <strong>${c.label}</strong>
              <div class="sim-check-vals mono">
                <span>${fmt(c.stress, 1)} / ${fmt(c.limit, 0)} ${c.unit}</span>
                <span class="sim-fs-pill ${c.status}">FS ${fsTxt}</span>
              </div>
            </div>
            <div class="sim-bar-bg">
              <div class="sim-bar-fill ${c.status}" style="width:${utilPct.toFixed(1)}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    // Force distribution charts
    renderBarChart("svgChartRing", fr.ring_forces, "P", "--cad-pin-stroke");
    renderBarChart("svgChartOut", fr.out_forces, "S", "--cad-out-stroke");

    // Recommendations
    $("simRecs").innerHTML = res.recommendations.map((r) => `<li>${r}</li>`).join("");
  }

  function getSelectedOnshape() {
    if (!state.equations || !state.equations.onshape) return null;
    const os = state.equations.onshape;
    const fmtId = ($("osFormatSelect") && $("osFormatSelect").value) || "unitless_deg";
    if (fmtId === "mm_deg") {
      return { min: "0", max: "1", x: os.x_expr, y: os.y_expr, z: os.z_expr };
    }
    if (fmtId === "unitless_rad") {
      return { min: "0", max: os.t_max_rad, x: os.x_unitless_rad_expr, y: os.y_unitless_rad_expr, z: os.z_unitless_expr };
    }
    if (fmtId === "mm_rad") {
      return { min: "0", max: os.t_max_rad, x: os.x_rad_expr, y: os.y_rad_expr, z: os.z_expr };
    }
    return { min: "0", max: "1", x: os.x_unitless_expr, y: os.y_unitless_expr, z: os.z_unitless_expr };
  }

  function renderOnshapeBox() {
    const sel = getSelectedOnshape();
    if (!sel) return;
    $("eqOnshape").textContent =
      `Min parameter: ${sel.min} | Max parameter: ${sel.max} | Number of Points: 300\n` +
      `X = ${sel.x}\n` +
      `Y = ${sel.y}\n` +
      `Z = ${sel.z}`;
  }

  function bindSplitters() {
    const root = document.documentElement;
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const saveSize = (key, val) => {
      try { localStorage.setItem("cycloidal_layout_" + key, val); } catch { /* ignore */ }
    };
    const loadSize = (key, cssVar) => {
      try {
        const v = localStorage.getItem("cycloidal_layout_" + key);
        if (v) root.style.setProperty(cssVar, v);
      } catch { /* ignore */ }
    };

    loadSize("sidebarW", "--sidebar-w");
    loadSize("drawerH", "--drawer-h");
    loadSize("isoPanelW", "--iso-panel-w");
    loadSize("vpColFrac", "--vp-col-frac");
    loadSize("vpRowFrac", "--vp-row-frac");

    const makeDrag = (elId, isRow, onStart, onMove) => {
      const handle = $(elId);
      if (!handle) return;
      handle.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        handle.setPointerCapture(ev.pointerId);
        handle.classList.add("dragging");
        document.body.classList.add("resizing");
        if (isRow) document.body.classList.add("resizing-row");
        const ctx = onStart ? onStart(ev) : {};

        const move = (mEv) => {
          onMove(mEv, ctx);
          renderViews();
        };
        const up = () => {
          handle.classList.remove("dragging");
          document.body.classList.remove("resizing", "resizing-row");
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      });
    };

    // 1. Sidebar width (left menu)
    makeDrag("splitSidebar", false, null, (ev) => {
      const w = clamp(ev.clientX, 220, Math.min(560, window.innerWidth * 0.45));
      const val = `${Math.round(w)}px`;
      root.style.setProperty("--sidebar-w", val);
      saveSize("sidebarW", val);
    });

    // 2. Bottom drawer height
    makeDrag("splitDrawer", true, null, (ev) => {
      const h = clamp(window.innerHeight - ev.clientY, 70, Math.min(480, window.innerHeight * 0.58));
      const val = `${Math.round(h)}px`;
      root.style.setProperty("--drawer-h", val);
      saveSize("drawerH", val);
    });

    // 3. Front <-> Side column ratio
    makeDrag(
      "splitVpCol",
      false,
      () => $("viewportsGrid").getBoundingClientRect(),
      (ev, r) => {
        const pct = clamp(((ev.clientX - r.left) / Math.max(1, r.width)) * 100, 22, 78);
        const val = `${pct.toFixed(1)}%`;
        root.style.setProperty("--vp-col-frac", val);
        saveSize("vpColFrac", val);
      }
    );

    // 4. Top 2D row <-> Bottom 3D Iso row ratio
    makeDrag(
      "splitVpRow",
      true,
      () => $("viewportsGrid").getBoundingClientRect(),
      (ev, r) => {
        const pct = clamp(((ev.clientY - r.top) / Math.max(1, r.height)) * 100, 22, 78);
        const val = `${pct.toFixed(1)}%`;
        root.style.setProperty("--vp-row-frac", val);
        saveSize("vpRowFrac", val);
      }
    );

    // 5. Isometric 3D "Piezas" panel width
    makeDrag(
      "splitIsoPanel",
      false,
      () => $("canvasIso3D").closest(".vp-iso").getBoundingClientRect(),
      (ev, r) => {
        const w = clamp(r.right - ev.clientX, 175, Math.min(420, r.width * 0.55));
        const val = `${Math.round(w)}px`;
        root.style.setProperty("--iso-panel-w", val);
        saveSize("isoPanelW", val);
      }
    );
  }

  // ------------------------------------------------------------------
  // Bootstrap on pywebview ready
  // ------------------------------------------------------------------
  async function initApp() {
    buildSidebar();
    buildModelTree();
    updateWindowToggleUI();
    wireEvents();

    // Init WebGL 3D isometric viewer (with unified click-to-select & right-click menu!)
    if (window.Iso3DViewer && $("canvasIso3D")) {
      state.iso3d = new window.Iso3DViewer($("canvasIso3D"));
      if (state.iso3d.ok) {
        state.iso3d.onSelectPart = (part3dKey) => {
          const unified = part3dKey ? (PART_3D_TO_2D[part3dKey] || null) : null;
          selectElement2D(unified);
        };
        state.iso3d.onContextMenu = (part3dKey, cx, cy) => {
          const unified = part3dKey ? (PART_3D_TO_2D[part3dKey] || null) : null;
          if (unified) selectElement2D(unified);
          openCadContextMenu(unified, cx, cy, "iso");
        };
        syncModelTreeAndRibbon();
      }
    }

    const data = await window.pywebview.api.get_presets();
    state.presets = data.presets;
    state.activePreset = data.default_key;

    const sel = $("presetSelect");
    sel.innerHTML = "";
    Object.entries(state.presets).forEach(([k, p]) => {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = p.label;
      sel.appendChild(o);
    });
    sel.value = state.activePreset;

    state.params = data.initial.params;
    state.dims = data.initial.dims;
    state.profile = data.initial.profile;
    state.equations = data.initial.equations;

    // Load material presets for structural simulation
    try {
      const mData = await window.pywebview.api.get_materials();
      const mats = (mData && mData.materials) || [];
      ["simMatDisc", "simMatPin", "simMatShaft"].forEach((id, idx) => {
        const msel = $(id);
        if (!msel) return;
        msel.innerHTML = mats.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
        msel.value = idx === 1 ? "steel_52100" : "steel_4140";
      });
    } catch (e) {
      console.warn("Materials load error:", e);
    }

    syncDisplayedValues();
    updateAllUI();
    fitAllViews();
  }

  window.addEventListener("pywebviewready", initApp);
})();

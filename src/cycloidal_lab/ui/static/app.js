(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // ------------------------------------------------------------------
  // Schema for Parametric Inputs (shared by Browser, Contextual Props, fx Table & Wizard)
  // ------------------------------------------------------------------
  const SECTIONS = [
    {
      id: "crown",
      title: "1. Corona y Perfil Cicloidal",
      open: true,
      fields: [
        { key: "output_mode", sym: "Modo", label: "Arreglo mecánico", type: "segmented", options: [{ value: "shaft", label: "Flecha (carcasa fija)" }, { value: "housing", label: "Carcasa (discos fijos)" }] },
        { key: "reduction_ratio", sym: "N", label: "Lóbulos base (N)", unit: "lób.", type: "int", min: 2, max: 60, step: 1, tip: "Número de lóbulos N; pines de corona Z = N + 1." },
        { key: "pitch_radius_Rp_mm", sym: "Rp", label: "Radio primitivo (Rp)", unit: "mm", type: "float", min: 15, max: 250, step: 0.5 },
        { key: "k1_factor", sym: "K1", label: "Factor de acortamiento (K1)", unit: "", type: "float", min: 0.10, max: 0.95, step: 0.01, tip: "Define e = K1 · Rp / Z (óptimo 0.45–0.70)." },
        { key: "roller_to_pitch_ratio_f", sym: "f", label: "Fracción rodillo (f)", unit: "", type: "float", min: 0.12, max: 0.65, step: 0.01, showIf: (p) => p.pin_radius_Rr_mm === null },
        { key: "pin_radius_Rr_mm", sym: "Rr", label: "Radio rodillo (Rr)", unit: "mm", type: "float", min: 0.5, max: 35, step: 0.1, autoKey: "suggested_Rr_mm", formula: "0.5 · f · p_cor" },
        { key: "profile_clearance_mm", sym: "c", label: "Holgura radial (c)", unit: "mm", type: "float", min: 0, max: 1.0, step: 0.01 },
      ],
    },
    {
      id: "discs",
      title: "2. Discos y Mecanismo de Salida",
      open: true,
      fields: [
        { key: "disc_count", sym: "n_d", label: "Cantidad de discos", type: "segmented", options: [{ value: 1, label: "1 disco" }, { value: 2, label: "2 discos (180°)" }] },
        { key: "disc_thickness_mm", sym: "t", label: "Espesor disco (t)", unit: "mm", type: "float", min: 2, max: 50, step: 0.5 },
        { key: "disc_spacing_mm", sym: "s", label: "Separación discos (s)", unit: "mm", type: "float", min: 0, max: 25, step: 0.5, showIf: (p) => p.disc_count === 2 },
        { key: "output_pin_count", sym: "n_sal", label: "Pines de salida", unit: "", type: "int", min: 2, max: 16, step: 1 },
        { key: "output_pin_diameter_mm", sym: "d_psal", label: "Ø Pin de salida", unit: "mm", type: "float", min: 1.5, max: 30, step: 0.25 },
        { key: "output_carrier_thickness_mm", sym: "P_sal", label: "Espesor plato salida", unit: "mm", type: "float", min: 2, max: 35, step: 0.5 },
        { key: "output_pitch_radius_mm", sym: "R_sal", label: "Radio salida (Rsal)", unit: "mm", type: "float", min: 5, max: 180, step: 0.5, autoKey: "suggested_output_pitch_radius_mm", formula: "0.5 · (R_rod + R_valle)" },
      ],
    },
    {
      id: "housing",
      title: "3. Ejes, Rodamientos y Carcasa",
      open: false,
      fields: [
        { key: "input_shaft_diameter_mm", sym: "d_ent", label: "Ø Eje entrada", unit: "mm", type: "float", min: 3, max: 60, step: 0.5 },
        { key: "eccentric_bearing_od_mm", sym: "D_rod", label: "Ø Ext. rod. excéntrico", unit: "mm", type: "float", min: 8, max: 120, step: 0.5 },
        { key: "output_shaft_diameter_mm", sym: "d_sal", label: "Ø Eje salida", unit: "mm", type: "float", min: 4, max: 80, step: 0.5 },
        { key: "housing_wall_mm", sym: "e_carc", label: "Pared carcasa", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "flange_thickness_mm", sym: "e_tapa", label: "Espesor tapa frontal", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "rear_wall_thickness_mm", sym: "e_tras", label: "Espesor pared trasera", unit: "mm", type: "float", min: 2, max: 40, step: 0.5 },
        { key: "axial_clearance_mm", sym: "c_ax", label: "Holgura axial", unit: "mm", type: "float", min: 0.1, max: 8, step: 0.1 },
      ],
    },
    {
      id: "operation",
      title: "4. Operación y Límites",
      open: false,
      fields: [
        { key: "input_rpm", sym: "n_in", label: "RPM de entrada", unit: "rpm", type: "float", min: 0, max: 10000, step: 50 },
        { key: "input_torque_nm", sym: "T_in", label: "Torque de entrada", unit: "N·m", type: "float", min: 0, max: 500, step: 0.5 },
        { key: "min_pin_clearance_mm", sym: "h_pmin", label: "Holgura mín. pines", unit: "mm", type: "float", min: 0.1, max: 10, step: 0.1 },
        { key: "min_wall_thickness_mm", sym: "w_min", label: "Pared mín. disco", unit: "mm", type: "float", min: 0.5, max: 15, step: 0.5 },
      ],
    },
  ];

  // Contextual PropertyManager mapping: Part Key -> Governing Parameter Keys
  const PART_PARAM_MAP = {
    housing: { title: "Carcasa y Tapas", keys: ["output_mode", "housing_wall_mm", "rear_wall_thickness_mm", "flange_thickness_mm", "axial_clearance_mm"] },
    pins: { title: "Corona de Pines (Z)", keys: ["pitch_radius_Rp_mm", "roller_to_pitch_ratio_f", "pin_radius_Rr_mm", "min_pin_clearance_mm"] },
    disc1: { title: "Disco Cicloidal 1", keys: ["reduction_ratio", "k1_factor", "disc_thickness_mm", "profile_clearance_mm"] },
    disc2: { title: "Disco Cicloidal 2 (180°)", keys: ["disc_count", "disc_spacing_mm", "disc_thickness_mm", "k1_factor"] },
    outputHoles: { title: "Barrenos del Disco", keys: ["output_pin_count", "output_pitch_radius_mm", "output_pin_diameter_mm", "min_wall_thickness_mm"] },
    outputPins: { title: "Pines de Salida", keys: ["output_pin_count", "output_pin_diameter_mm", "output_pitch_radius_mm"] },
    carrier: { title: "Plato Portador y Eje Salida", keys: ["output_carrier_thickness_mm", "output_shaft_diameter_mm", "axial_clearance_mm"] },
    bearing: { title: "Rodamiento Excéntrico", keys: ["eccentric_bearing_od_mm", "disc_thickness_mm", "input_shaft_diameter_mm"] },
    cam: { title: "Levas Excéntricas", keys: ["k1_factor", "input_shaft_diameter_mm", "eccentric_bearing_od_mm"] },
    shafts: { title: "Ejes Entrada / Salida", keys: ["input_shaft_diameter_mm", "output_shaft_diameter_mm", "input_rpm", "input_torque_nm"] },
  };

  // Unified CAD Components & Annotation Layers (AutoCAD High-Contrast Palette)
  const CAD_COMPONENTS = [
    { key: "housing", key3d: "housing", label: "Carcasa y tapas", strokeVar: "--cad-housing-stroke", fillVar: "--cad-housing-fill", color: "#D8E0EB" },
    { key: "pins", key3d: "pins", label: "Pines de corona (Z)", strokeVar: "--cad-pin-stroke", fillVar: "--cad-pin-fill", color: "#4CD68A" },
    { key: "disc1", key3d: "disc1", label: "Disco cicloidal 1", strokeVar: "--cad-disc1-stroke", fillVar: "--cad-disc1-fill", color: "#5CC8FF" },
    { key: "disc2", key3d: "disc2", label: "Disco cicloidal 2 (180°)", strokeVar: "--cad-disc2-stroke", fillVar: "--cad-disc2-fill", color: "#F5A25D" },
    { key: "outputHoles", key3d: null, label: "Barrenos de salida", strokeVar: "--cad-disc1-stroke", fillVar: null, color: "#5CC8FF" },
    { key: "outputPins", key3d: "outputPins", label: "Pines de salida", strokeVar: "--cad-out-stroke", fillVar: "--cad-out-fill", color: "#C59BFF" },
    { key: "carrier", key3d: "outputCarrier", label: "Plato y eje de salida", strokeVar: "--cad-out-stroke", fillVar: "--cad-out-fill", color: "#A982F5" },
    { key: "bearing", key3d: "bearings", label: "Rodamiento excéntrico", strokeVar: "--cad-bearing-stroke", fillVar: "--cad-bearing-fill", color: "#F2D06B" },
    { key: "cam", key3d: "eccentric", label: "Levas excéntricas", strokeVar: null, fillVar: null, color: "#E6BC4C" },
    { key: "shafts", key3d: "inputShaft", label: "Ejes (entrada / salida)", strokeVar: "--cad-shaft-stroke", fillVar: "--cad-shaft-fill", color: "#E2E8F0" },
  ];

  const PART_2D_TO_3D = Object.fromEntries(CAD_COMPONENTS.filter((c) => c.key3d).map((c) => [c.key, c.key3d]));
  const PART_3D_TO_2D = Object.fromEntries(Object.entries(PART_2D_TO_3D).map(([k2, k3]) => [k3, k2]));

  // ------------------------------------------------------------------
  // Application State
  // ------------------------------------------------------------------
  const state = {
    transmissions: [],
    activeTransmission: "cycloidal",
    params: null,
    dims: null,
    profile: [],
    bom: null,
    equations: null,
    presets: {},
    activePreset: "compact_10",
    theme: "dark",
    layout: "triple",
    prevMultiLayout: "triple",
    stage: 4,
    iso3d: null,
    sim3d: null,
    simData: null,
    simMapMode: "stress",
    simProbePart: "outputPins",
    cad2d: null,
    layers: { dims: true, fabDims: false, axes: true, hatch: true },
    vis: { global: {}, front: {}, side: {}, iso: {} },
    selectedElem: null,
    history: { stack: [], index: -1, timer: null, applying: false },
    angleDeg: 0,
    playing: false,
    speed: 0.25,
    speeds: [0.05, 0.1, 0.25, 0.5, 1, 2],
    wizStep: 1,
    wizOpen: false,
    cam: {
      front: { cx: 0, cy: 0, zoom: 1, userMoved: false },
      side: { cx: 0, cy: 0, zoom: 1, userMoved: false },
    },
    computeTimer: null,
    animRaf: null,
    lastFrameTime: 0,
    pendingNoteCallback: null,
  };

  const hasBridge = () => !!(window.pywebview && window.pywebview.api);
  const $ = (id) => document.getElementById(id);

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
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
    setTimeout(() => t.remove(), 2800);
  }

  function getCompDef(key) {
    return CAD_COMPONENTS.find((c) => c.key === key);
  }

  function isVisibleIn(key, viewName = null) {
    if (key in state.layers) return !!state.layers[key];
    if (state.vis.global[key] === false) return false;
    if (viewName && state.vis[viewName] && state.vis[viewName][key] === false) return false;
    return true;
  }

  function compStroke(key, fallback = null) {
    const d = getCompDef(key);
    return fallback || (d && d.strokeVar ? `var(${d.strokeVar})` : (d ? d.color : "#94a3b8"));
  }

  function compFill(key, fallback = null) {
    const d = getCompDef(key);
    return fallback || (d && d.fillVar ? `var(${d.fillVar})` : "none");
  }

  function lwtFactor() {
    return state.cad2d && !state.cad2d.lwt ? 0.72 : 1.05;
  }

  function elemAttrs(base, key, baseW, inv, fallbackStroke = null, dash = "") {
    const isSel = state.selectedElem === key;
    base["data-elem-key"] = key;
    base.stroke = isSel ? "#38bdf8" : compStroke(key, fallbackStroke);
    base["stroke-width"] = baseW * lwtFactor() * (isSel ? 1.45 : 1.0) * inv;
    if (dash) base["stroke-dasharray"] = dash;
    return base;
  }

  // ------------------------------------------------------------------
  // Parametric Undo / Redo Stack (Ctrl+Z / Ctrl+Y)
  // ------------------------------------------------------------------
  function recordHistorySnapshot(debounced = false) {
    if (state.history.applying || !state.params) return;
    const commit = () => {
      const snap = JSON.stringify(state.params);
      const st = state.history;
      if (st.index >= 0 && st.stack[st.index] === snap) return;
      st.stack = st.stack.slice(0, st.index + 1);
      st.stack.push(snap);
      if (st.stack.length > 45) st.stack.shift();
      st.index = st.stack.length - 1;
      updateUndoRedoUI();
    };
    if (state.history.timer) clearTimeout(state.history.timer);
    if (debounced) state.history.timer = setTimeout(commit, 280);
    else commit();
  }

  function updateUndoRedoUI() {
    const st = state.history;
    if ($("btnUndo")) $("btnUndo").disabled = st.index <= 0;
    if ($("btnRedo")) $("btnRedo").disabled = st.index >= st.stack.length - 1;
  }

  async function stepHistory(delta) {
    const st = state.history;
    const nextIdx = st.index + delta;
    if (nextIdx < 0 || nextIdx >= st.stack.length) return;
    st.index = nextIdx;
    st.applying = true;
    state.params = JSON.parse(st.stack[st.index]);
    syncDisplayedValues();
    await requestCompute(true, false);
    st.applying = false;
    updateUndoRedoUI();
    showToast(delta < 0 ? "Deshacer parámetro" : "Rehacer parámetro");
  }

  // ------------------------------------------------------------------
  // Python Compute Bridge
  // ------------------------------------------------------------------
  async function requestCompute(immediate = false, recordHist = true) {
    if (!hasBridge() || !state.params) return;
    if (recordHist) recordHistorySnapshot(!immediate);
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
        state.bom = res.bom || null;
        state.equations = res.equations;
        syncDisplayedValues();
        updateAllUI();
      } catch (e) {
        console.error(e);
      }
    };
    if (immediate) await exec();
    else state.computeTimer = setTimeout(exec, 18);
  }

  // ------------------------------------------------------------------
  // Field Controls Builder (Parameters Pane, Contextual Props & Wizard)
  // ------------------------------------------------------------------
  function findFieldDef(key) {
    for (const s of SECTIONS) {
      for (const f of s.fields) if (f.key === key) return f;
    }
    return null;
  }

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
        state.params[field.key] = state.params[field.key] === null
          ? (state.dims ? Number(state.dims[field.autoKey]) : field.min)
          : null;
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

  function renderContextualProps() {
    const titleEl = $("ctxPropTitle");
    const host = $("ctxPropFields");
    if (!titleEl || !host) return;
    const sel = state.selectedElem;
    const mapping = (sel && PART_PARAM_MAP[sel]) || {
      title: "Parámetros Principales",
      keys: ["output_mode", "reduction_ratio", "pitch_radius_Rp_mm", "k1_factor", "disc_count", "disc_thickness_mm"],
    };
    titleEl.textContent = `Propiedades · ${mapping.title}`;
    host.innerHTML = "";
    mapping.keys.forEach((k) => {
      const def = findFieldDef(k);
      if (def) buildFieldControl(def, host, "ctx");
    });
    syncDisplayedValues();
  }

  function syncDisplayedValues() {
    if (!state.params) return;
    document.querySelectorAll(".field[data-field-key]").forEach((wrap) => {
      const key = wrap.dataset.fieldKey;
      const def = findFieldDef(key);
      if (!def) return;
      if (def.showIf) wrap.classList.toggle("hidden", !def.showIf(state.params));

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
  // Autodesk Inventor-style `fx` Parameter & Formula Table
  // ------------------------------------------------------------------
  function renderFxTable() {
    const tbody = $("fxTableBody");
    if (!tbody || !state.params || !state.dims) return;
    const d = state.dims;
    const q = (($("fxFilterInput") && $("fxFilterInput").value) || "").trim().toLowerCase();

    const rows = [];
    SECTIONS.forEach((sec) => {
      sec.fields.forEach((f) => {
        if (f.type === "segmented") return;
        const isAuto = f.autoKey && state.params[f.key] === null;
        const val = isAuto ? d[f.autoKey] : state.params[f.key];
        rows.push({
          sym: f.sym || f.key,
          desc: f.label,
          editable: !isAuto,
          key: f.key,
          def: f,
          expr: isAuto ? `${f.formula || "Auto"} = ${fmt(val, 3)}` : null,
          val,
          unit: f.unit || "adim",
        });
      });
    });

    // Derived engineering parameters (read-only formula rows)
    const derived = [
      { sym: "Z", desc: "Pines de corona", expr: `N + 1 = ${d.pins_Z}`, unit: "pines" },
      { sym: "i_ef", desc: "Relación efectiva", expr: `${d.output_mode === "housing" ? "Z" : "N"} = ${d.effective_ratio}:1`, unit: ":1" },
      { sym: "e", desc: "Excentricidad", expr: `K1·Rp/Z = ${fmt(d.eccentricity_e_mm, 4)}`, unit: "mm" },
      { sym: "p_cor", desc: "Paso cordal corona", expr: `2·Rp·sin(π/Z) = ${fmt(d.pin_chord_pitch_mm, 3)}`, unit: "mm" },
      { sym: "D_barr", desc: "Ø Barreno salida", expr: `d_psal + 2e + 2c = ${fmt(d.output_hole_diameter_mm, 3)}`, unit: "mm" },
      { sym: "ρ_min", desc: "Curvatura mín. lóbulo", expr: `${fmt(d.min_curvature_radius_mm, 2)} (margen ${fmt(d.undercut_margin_mm, 2)})`, unit: "mm" },
      { sym: "W_tot", desc: "Ancho total carcasa", expr: `${fmt(d.total_housing_width_mm, 2)}`, unit: "mm" },
      { sym: "D_ext", desc: "Ø Exterior carcasa", expr: `${fmt(d.housing_outer_radius_mm * 2, 2)}`, unit: "mm" },
    ];

    const all = [...rows, ...derived].filter(
      (r) => !q || r.sym.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)
    );

    tbody.innerHTML = all
      .map((r) => {
        if (!r.editable) {
          return `<tr class="fx-derived">
            <td><span class="fx-sym mono">${r.sym}</span><span class="fx-desc">${r.desc}</span></td>
            <td class="mono">${r.expr}</td>
            <td class="mono">${r.unit}</td>
          </tr>`;
        }
        const vStr = r.def.type === "int" ? Math.round(r.val) : Number(Number(r.val).toFixed(3));
        return `<tr>
          <td><span class="fx-sym mono">${r.sym}</span><span class="fx-desc">${r.desc}</span></td>
          <td><input class="fx-inline-input" type="number" data-fx-key="${r.key}" min="${r.def.min}" max="${r.def.max}" step="${r.def.step}" value="${vStr}" /></td>
          <td class="mono">${r.unit}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-fx-key]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const key = inp.dataset.fxKey;
        const def = findFieldDef(key);
        if (!def) return;
        let v = def.type === "int" ? parseInt(inp.value, 10) : parseFloat(inp.value);
        if (Number.isNaN(v)) return;
        v = Math.max(def.min, Math.min(def.max, v));
        state.params[key] = v;
        syncDisplayedValues();
        requestCompute(true);
      });
    });
  }

  // ------------------------------------------------------------------
  // Bill of Materials (BOM) Tab
  // ------------------------------------------------------------------
  function renderBomTab() {
    const bom = state.bom;
    if (!bom) return;
    const badge = $("bomMassBadge");
    if (badge) badge.textContent = bom.total_mass_g >= 1000 ? `${bom.total_mass_kg} kg` : `${Math.round(bom.total_mass_g)} g`;
    if ($("bomSummaryText")) {
      $("bomSummaryText").textContent =
        `Total piezas: ${bom.total_parts_count} · Masa estimada (ref. acero): ${bom.total_mass_g} g (${bom.total_mass_kg} kg) · Haz clic en una fila para resaltar la pieza`;
    }
    const tbody = $("bomTableBody");
    if (!tbody) return;
    tbody.innerHTML = bom.items
      .map(
        (it) => `<tr data-bom-part="${it.part_key}">
          <td class="mono">${it.item}</td>
          <td class="mono">${it.code}</td>
          <td><strong>${it.name}</strong></td>
          <td class="mono">${it.qty}</td>
          <td class="mono">${it.spec}</td>
          <td>${it.material}</td>
          <td class="mono">${it.unit_mass_g} g</td>
          <td class="mono"><strong>${it.total_mass_g} g</strong></td>
        </tr>`
      )
      .join("");
    tbody.querySelectorAll("[data-bom-part]").forEach((tr) => {
      tr.addEventListener("click", () => selectElement(tr.dataset.bomPart));
    });
  }

  function copyBomCsv() {
    if (!state.bom || !hasBridge()) return;
    const lines = ["Item,Codigo,Componente,Cantidad,Especificacion,Material,Masa_Unit_g,Masa_Total_g"];
    state.bom.items.forEach((it) => {
      lines.push(`${it.item},${it.code},"${it.name}",${it.qty},"${it.spec}","${it.material}",${it.unit_mass_g},${it.total_mass_g}`);
    });
    lines.push(`,,TOTAL,${state.bom.total_parts_count},,,,${state.bom.total_mass_g}`);
    window.pywebview.api.copy_text(lines.join("\n"));
    showToast("Lista BOM copiada en formato CSV");
  }

  // ------------------------------------------------------------------
  // Multi-Transmission Module Hub
  // ------------------------------------------------------------------
  function renderModuleHub() {
    const grid = $("moduleHubGrid");
    if (!grid) return;
    grid.innerHTML = (state.transmissions || [])
      .map((m) => {
        const isAct = m.status === "active";
        return `<div class="hub-card ${isAct ? "active" : ""}">
          <div class="hub-card-top">
            <strong style="font-size:13.5px;">${m.name}</strong>
            <span class="hub-badge ${m.status}">${isAct ? "Módulo Activo" : "Arquitectura Lista · Próximo"}</span>
          </div>
          <div class="hub-meta mono">
            <span>${m.category}</span>
            <span>· i: ${m.typical_ratio_range}</span>
            <span>· η: ${m.typical_efficiency}</span>
          </div>
          <p style="font-size:11.3px;color:var(--text-muted);line-height:1.38;">${m.summary}</p>
          <ul class="hub-feats">${(m.key_features || []).map((f) => `<li>${f}</li>`).join("")}</ul>
          <div style="margin-top:auto;padding-top:6px;display:flex;justify-content:flex-end;">
            ${
              isAct
                ? `<button class="btn sm primary" data-select-mod="${m.id}">En uso actualmente ✓</button>`
                : `<button class="btn sm" disabled>Conector preparado (${m.id})</button>`
            }
          </div>
        </div>`;
      })
      .join("");
    grid.querySelectorAll("[data-select-mod]").forEach((b) => {
      b.addEventListener("click", () => $("moduleHubBackdrop").classList.add("hidden"));
    });
  }

  // ------------------------------------------------------------------
  // Guided Wizard
  // ------------------------------------------------------------------
  function renderWizardStep(step) {
    state.wizStep = step;
    document.querySelectorAll(".wiz-step-ind").forEach((b) => {
      const n = Number(b.dataset.wizStep);
      b.classList.toggle("active", n === step);
      b.classList.toggle("done", n < step);
    });

    const stageMap = { 1: 2, 2: 3, 3: 4 };
    setStage(stageMap[step] || 4, true);

    const previewTexts = {
      1: "Vista previa en vivo · Corona de pines y perfil cicloidal base",
      2: "Vista previa en vivo · Discos balanceados y barrenos de salida",
      3: "Vista previa en vivo · Ensamble completo con corte axial A–A",
    };
    $("wizPreviewText").textContent = previewTexts[step];

    const body = $("wizBody");
    body.innerHTML = "";

    if (step === 1) {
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
      SECTIONS[1].fields.forEach((f) => buildFieldControl(f, body, "wizard"));
    } else {
      SECTIONS[2].fields.forEach((f) => buildFieldControl(f, body, "wizard"));
      buildFieldControl(SECTIONS[3].fields[0], body, "wizard");
      buildFieldControl(SECTIONS[3].fields[1], body, "wizard");
    }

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
    $("wizNext").textContent = step === 3 ? "Finalizar diseño ✓" : "Siguiente →";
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
  // Layout, Stage, Unified Visibility & Context Menu
  // ------------------------------------------------------------------
  function setStage(stage, redraw = true) {
    state.stage = stage;
    document.querySelectorAll("[data-stage]").forEach((b) => b.classList.toggle("on", Number(b.dataset.stage) === stage));
    if (redraw) renderViews();
  }

  function setLayout(layout) {
    if (layout === "triple" || layout === "split") state.prevMultiLayout = layout;
    state.layout = layout;
    const grid = $("viewportsGrid");
    grid.className = `viewports-grid layout-${layout}`;
    document.querySelectorAll("[data-layout]").forEach((b) => b.classList.toggle("on", b.dataset.layout === layout));
    requestAnimationFrame(() => {
      fitAllViews();
      if (state.iso3d) state.iso3d.render();
    });
  }

  function sync3DVisibility() {
    const v = state.iso3d;
    if (!v || !v.parts) return;
    Object.entries(PART_2D_TO_3D).forEach(([k2, k3]) => {
      if (v.parts[k3]) v.parts[k3].visible = isVisibleIn(k2, "iso");
    });
    v.selectedPart = state.selectedElem ? (PART_2D_TO_3D[state.selectedElem] || null) : null;
  }

  function selectElement(key) {
    state.selectedElem = key || null;
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderContextualProps();
    renderViews();
  }

  function setGlobalVis(key, visible) {
    if (key in state.layers) {
      state.layers[key] = visible;
    } else {
      state.vis.global[key] = visible;
      if (visible) {
        delete state.vis.front[key];
        delete state.vis.side[key];
        delete state.vis.iso[key];
      }
    }
    if (!visible && state.selectedElem === key) state.selectedElem = null;
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderViews();
  }

  function hideInView(key, viewName) {
    if (!key) return;
    state.vis[viewName][key] = false;
    if (state.selectedElem === key) state.selectedElem = null;
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderViews();
  }

  function isolateInView(key, viewName) {
    CAD_COMPONENTS.forEach((c) => {
      state.vis[viewName][c.key] = c.key === key;
    });
    state.selectedElem = key;
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderContextualProps();
    renderViews();
  }

  function isolateAllViews(key) {
    CAD_COMPONENTS.forEach((c) => {
      state.vis.global[c.key] = c.key === key;
    });
    state.vis.front = {};
    state.vis.side = {};
    state.vis.iso = {};
    state.selectedElem = key;
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderContextualProps();
    renderViews();
  }

  function showAllEverywhere() {
    state.vis = { global: {}, front: {}, side: {}, iso: {} };
    Object.keys(state.layers).forEach((k) => { state.layers[k] = true; });
    sync3DVisibility();
    syncTreeAndLayersUI();
    renderViews();
    showToast("Todas las piezas y capas visibles");
  }

  function togglePartCut3D(key2d) {
    const v = state.iso3d;
    const k3 = PART_2D_TO_3D[key2d];
    if (!v || !k3 || !v.parts[k3]) return;
    v.parts[k3].cut = !v.parts[k3].cut;
    if (v.parts[k3].cut && v.globalCutType === 0) {
      v.globalCutType = 1;
      document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
    }
    syncTreeAndLayersUI();
    updateIsoStyleBadge();
    v.render();
  }

  function buildModelTree() {
    const host = $("modelTreeList");
    if (!host) return;
    host.innerHTML = "";
    CAD_COMPONENTS.forEach((comp) => {
      const row = document.createElement("div");
      row.className = "model-tree-row";
      row.style.gridTemplateColumns = comp.key3d ? "9px 1fr auto auto" : "9px 1fr auto";
      row.dataset.modelKey = comp.key;

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = comp.strokeVar ? `var(${comp.strokeVar})` : comp.color;

      const name = document.createElement("span");
      name.className = "model-tree-name";
      name.textContent = comp.label;

      const visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = "iso-mini-btn";
      visBtn.title = `Mostrar/ocultar ${comp.label}`;
      visBtn.textContent = "👁";
      visBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setGlobalVis(comp.key, !isVisibleIn(comp.key));
      });

      row.addEventListener("click", () => selectElement(comp.key));
      row.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        selectElement(comp.key);
        openCadContextMenu(comp.key, ev.clientX, ev.clientY, "front");
      });
      row.append(dot, name, visBtn);

      if (comp.key3d) {
        const cutBtn = document.createElement("button");
        cutBtn.type = "button";
        cutBtn.className = "iso-mini-btn";
        cutBtn.title = `Seccionar ${comp.label} en 3D`;
        cutBtn.textContent = "✂";
        cutBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          togglePartCut3D(comp.key);
        });
        row.appendChild(cutBtn);
      }
      host.appendChild(row);
    });
    syncTreeAndLayersUI();
  }

  function syncTreeAndLayersUI() {
    document.querySelectorAll("[data-layer]").forEach((btn) => {
      btn.classList.toggle("on", isVisibleIn(btn.dataset.layer));
    });
    document.querySelectorAll(".model-tree-row").forEach((row) => {
      const k = row.dataset.modelKey;
      const vis = isVisibleIn(k);
      row.classList.toggle("off", !vis);
      row.classList.toggle("selected", state.selectedElem === k);
      const btns = row.querySelectorAll(".iso-mini-btn");
      if (btns[0]) btns[0].classList.toggle("on", vis);
      const k3 = PART_2D_TO_3D[k];
      if (btns[1] && k3 && state.iso3d && state.iso3d.parts[k3]) {
        btns[1].classList.toggle("cut-on", !!state.iso3d.parts[k3].cut);
      }
    });
  }

  function closeCadContextMenu() {
    const menu = $("cadContextMenu");
    if (menu) menu.classList.add("hidden");
  }

  function openCadContextMenu(elemKey, clientX, clientY, sourceView) {
    const menu = $("cadContextMenu");
    if (!menu) return;
    const def = elemKey ? getCompDef(elemKey) : null;
    const k3 = elemKey ? PART_2D_TO_3D[elemKey] : null;
    const part3d = k3 && state.iso3d ? state.iso3d.parts[k3] : null;
    const vLabel = sourceView === "front" ? "Vista Frontal" : sourceView === "side" ? "Corte A–A" : "Modelo 3D";

    const rows = [];
    if (elemKey && def) {
      const dotCol = def.strokeVar ? `var(${def.strokeVar})` : def.color;
      rows.push(`<div class="cad-ctx-head"><span class="dot" style="background:${dotCol}"></span>${def.label}</div>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="edit_props"><span>Editar parámetros de pieza</span><span class="ctx-k">Propiedades</span></button>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="hide_view"><span>Ocultar en ${vLabel}</span></button>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="hide_all"><span>Ocultar en todas las vistas</span></button>`);
      rows.push(`<div class="cad-ctx-sep"></div>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="isolate_view"><span>Aislar en ${vLabel}</span></button>`);
      rows.push(`<button class="cad-ctx-item" data-ctx="isolate_all"><span>Aislar en todas las vistas</span></button>`);
      if (part3d) {
        rows.push(`<button class="cad-ctx-item" data-ctx="cut3d"><span>${part3d.cut ? "Quitar sección 3D" : "Seccionar en 3D"}</span><span class="ctx-k">✂</span></button>`);
      }
      rows.push(`<div class="cad-ctx-sep"></div>`);
    } else {
      rows.push(`<div class="cad-ctx-head">${vLabel}</div>`);
    }
    rows.push(`<button class="cad-ctx-item" data-ctx="dim_lin"><span>Acotar distancia</span><span class="ctx-k">Cota</span></button>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="zoom_win"><span>Zoom Ventana</span><span class="ctx-k">W</span></button>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="fit"><span>Encuadrar vista</span><span class="ctx-k">F</span></button>`);
    rows.push(`<div class="cad-ctx-sep"></div>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="showall_view"><span>Mostrar todo en ${vLabel}</span></button>`);
    rows.push(`<button class="cad-ctx-item" data-ctx="showall"><span>Mostrar todo (global)</span></button>`);

    menu.innerHTML = rows.join("");
    menu.classList.remove("hidden");
    const x = Math.max(8, Math.min(window.innerWidth - 236, clientX));
    const y = Math.max(8, Math.min(window.innerHeight - (menu.offsetHeight || 260) - 8, clientY));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    menu.querySelectorAll("[data-ctx]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const act = btn.dataset.ctx;
        closeCadContextMenu();
        if (act === "edit_props" && elemKey) {
          selectElement(elemKey);
          document.querySelector('[data-browser-tab="tree"]').click();
          $("workspace").classList.remove("sidebar-collapsed");
        } else if (act === "hide_view" && elemKey) hideInView(elemKey, sourceView);
        else if (act === "hide_all" && elemKey) setGlobalVis(elemKey, false);
        else if (act === "isolate_view" && elemKey) isolateInView(elemKey, sourceView);
        else if (act === "isolate_all" && elemKey) isolateAllViews(elemKey);
        else if (act === "cut3d" && elemKey) togglePartCut3D(elemKey);
        else if (act === "dim_lin") activateCadTool("dim_linear");
        else if (act === "zoom_win") activateCadTool("zoom_win");
        else if (act === "showall_view") { state.vis[sourceView] = {}; sync3DVisibility(); renderViews(); }
        else if (act === "showall") showAllEverywhere();
        else if (act === "fit") {
          if (sourceView === "iso" && state.iso3d) state.iso3d.resetView("iso");
          else fitView(sourceView);
        }
      });
    });
  }

  // ------------------------------------------------------------------
  // Update All Panels & KPIs
  // ------------------------------------------------------------------
  function updateAllUI() {
    const d = state.dims;
    if (!d) return;

    const modeTag = d.output_mode === "housing" ? "Salida carcasa" : "Salida flecha";
    $("topSpecBadge").textContent = `i=${d.effective_ratio}:1 (${modeTag}) · N=${d.lobes_N} · Z=${d.pins_Z} · ${d.disc_count}D`;
    if ($("treeAssyName")) $("treeAssyName").textContent = `Reductor_Cicloidal_i${d.effective_ratio}`;
    if ($("treeAssySub")) {
      const massTxt = state.bom ? ` · ${state.bom.total_mass_kg} kg` : "";
      $("treeAssySub").textContent = `${d.disc_count} disco(s) · Z=${d.pins_Z}${massTxt}`;
    }

    const errs = d.diagnostics.filter((x) => x.level === "error").length;
    const warns = d.diagnostics.filter((x) => x.level === "warning").length;
    const pill = $("topStatusPill");
    pill.className = "status-pill " + (errs > 0 ? "err" : warns > 0 ? "warn" : "ok");
    $("topStatusText").textContent = errs > 0 ? `${errs} error${errs > 1 ? "es" : ""}` : warns > 0 ? `${warns} aviso${warns > 1 ? "s" : ""}` : "Diseño válido";

    const badge = $("diagBadge");
    badge.textContent = String(d.diagnostics.length);
    badge.className = "tab-count" + (errs > 0 ? " err" : warns > 0 ? " warn" : "");

    const phaseDeg = 180 / d.lobes_N;
    const minWall = Math.min(d.output_web_to_web_mm, d.output_web_to_center_mm, d.output_web_to_valley_mm);
    const kpis = [
      { label: "Relación efectiva (i)", val: `${d.effective_ratio}:1`, sub: `${d.output_mode === "housing" ? "Carcasa (+)" : "Flecha (-)"} · N=${d.lobes_N}/Z=${d.pins_Z}` },
      { label: "Excentricidad (e)", val: `${fmt(d.eccentricity_e_mm, 3)} mm`, sub: `K1=${fmt(d.k1_factor, 2)} · 2e=${fmt(d.eccentricity_e_mm * 2, 3)}` },
      { label: "Fase Disco 2 (180°)", val: d.disc_count === 2 ? `±${fmt(phaseDeg, 2)}°` : "1 disco", sub: d.disc_count === 2 ? `360°/(2N) · Δ=${fmt(d.eccentricity_e_mm * 2, 2)} mm` : "Sin contrapeso" },
      { label: "Rodillos corona", val: `Ø${fmt(d.pin_diameter_Dr_mm, 2)} mm`, sub: `Paso ${fmt(d.pin_chord_pitch_mm, 2)} · Holg. ${fmt(d.pin_clearance_mm, 2)}`, cls: d.pin_clearance_mm <= 0 ? "err" : d.pin_clearance_mm < state.params.min_pin_clearance_mm ? "warn" : "" },
      { label: "Carcasa (Ø × Ancho)", val: `Ø${fmt(d.housing_outer_radius_mm * 2, 1)} × ${fmt(d.total_housing_width_mm, 1)}`, sub: `Int. Ø${fmt(d.housing_inner_radius_mm * 2, 1)} mm` },
      { label: "Barrenos / Pines sal.", val: `${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)}`, sub: `PCD Ø${fmt(d.output_pitch_radius_mm * 2, 1)} · Pin Ø${fmt(d.output_pin_diameter_mm, 1)}` },
      { label: "Curvatura mín. / Socavado", val: `${fmt(d.min_curvature_radius_mm, 2)} mm`, sub: `Margen ${fmt(d.undercut_margin_mm, 2)} mm`, cls: d.undercut_risk ? "err" : d.undercut_margin_mm < 0.8 ? "warn" : "" },
      { label: "Pared mínima disco", val: `${fmt(minWall, 2)} mm`, sub: `P-P ${fmt(d.output_web_to_web_mm, 1)} · C ${fmt(d.output_web_to_center_mm, 1)} · V ${fmt(d.output_web_to_valley_mm, 1)}`, cls: minWall < 0 ? "err" : minWall < state.params.min_wall_thickness_mm ? "warn" : "" },
      { label: "Salida (RPM / Par η=90%)", val: `${fmt(d.output_rpm, 1)} rpm`, sub: `${fmt(d.output_torque_nm, 1)} N·m · F≈${fmt(d.est_max_pin_force_n, 0)} N` },
      { label: "Masa total est. (BOM)", val: state.bom ? `${state.bom.total_mass_kg} kg` : "—", sub: `Área disco ${fmt(d.disc_net_area_mm2 / 100, 1)} cm²` },
    ];
    $("kpiGrid").innerHTML = kpis
      .map((k) => `<div class="kpi-card ${k.cls || ""}"><div class="kpi-label">${k.label}</div><div class="kpi-val mono">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`)
      .join("");

    renderBomTab();
    renderFxTable();
    renderAssemblyTab(d);

    const diagList = $("diagList");
    diagList.innerHTML = d.diagnostics.length === 0
      ? `<div class="diag-item ok"><span class="diag-tag">OK</span><span>Geometría libre de socavado e interferencias; holguras y espesores dentro de norma.</span></div>`
      : d.diagnostics.map((it) => `<div class="diag-item ${it.level}"><span class="diag-tag">${it.level === "error" ? "Error" : it.level === "warning" ? "Aviso" : "Info"}</span><span>${it.message}</span></div>`).join("");

    if (state.equations) {
      $("eqReadable").textContent = state.equations.readable;
      renderOnshapeBox();
    }

    if ($("tbTable")) {
      const modeDesc = d.output_mode === "housing" ? "Discos fijos · Salida por carcasa" : "Carcasa fija · Salida por flecha";
      $("tbTable").innerHTML = `
      <tr><th>Sistema / Módulo</th><td>DriveCAD Studio · Reductor Cicloidal (${modeDesc}, ${d.disc_count} disco${d.disc_count > 1 ? "s" : ""})</td></tr>
      <tr><th>Cinemática</th><td class="mono">i_ef = ${d.effective_ratio}:1 (${d.output_direction}) · N = ${d.lobes_N} · Z = ${d.pins_Z}</td></tr>
      <tr><th>Corona y perfil</th><td class="mono">PCD Ø${fmt(d.pitch_radius_Rp_mm * 2, 2)} · Rodillo Ø${fmt(d.pin_diameter_Dr_mm, 2)} · e = ${fmt(d.eccentricity_e_mm, 3)} · c = ${fmt(d.profile_clearance_mm, 2)} mm</td></tr>
      <tr><th>Mecanismo salida</th><td class="mono">${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)} (pin Ø${fmt(d.output_pin_diameter_mm, 2)}) en PCD Ø${fmt(d.output_pitch_radius_mm * 2, 2)} · Plato = ${fmt(d.output_carrier_thickness_mm, 1)} mm</td></tr>
      <tr><th>Envolvente / Masa</th><td class="mono">Ø${fmt(d.housing_outer_radius_mm * 2, 1)} × ${fmt(d.total_housing_width_mm, 1)} mm · ${state.bom ? state.bom.total_mass_kg + " kg" : ""}</td></tr>
    `;
    }

    $("sideWidthInfo").textContent = `Ancho: ${fmt(d.total_housing_width_mm, 1)} mm`;

    if (state.iso3d && state.iso3d.ok) {
      state.iso3d.theme = state.theme;
      state.iso3d.angleDeg = state.angleDeg;
      state.iso3d.setDesign(d, state.profile);
    }

    // Update multi-turn slider max = 1 full output revolution (360° * effective_ratio)
    const maxDeg = Math.max(360, Math.round(360 * d.effective_ratio));
    if ($("angleSlider")) $("angleSlider").max = String(maxDeg);
    if ($("simAngleSlider")) $("simAngleSlider").max = String(maxDeg);

    renderViews();
  }

  // ------------------------------------------------------------------
  // Assembly & Dual-Disc Phase Guide
  // ------------------------------------------------------------------
  function renderAssemblyTab(d) {
    const host = $("assemblyContent");
    const badge = $("asmBadge");
    if (!host || !d) return;
    const isDual = d.disc_count === 2;
    if (badge) {
      badge.textContent = isDual ? "2D" : "1D";
      badge.className = "tab-count" + (isDual ? " warn" : "");
    }
    const N = d.lobes_N, Z = d.pins_Z, e = d.eccentricity_e_mm, twoE = 2 * e;
    const phaseDeg = 180 / N, pcdOut = d.output_pitch_radius_mm * 2;
    const nPar = N % 2 === 0 ? "par" : "impar", zPar = Z % 2 === 1 ? "impar" : "par";

    if (!isDual) {
      host.innerHTML = `
        <div class="asm-card">
          <div class="asm-card-head">Configuración de 1 disco</div>
          <div class="asm-text">Para balancear fuerzas centrífugas y duplicar capacidad de carga, activa <b>2 discos (180°)</b>.</div>
          <div class="asm-kv-grid mono">
            <div class="asm-kv"><span>Excentricidad e</span><strong>${fmt(e, 3)} mm</strong></div>
            <div class="asm-kv"><span>PCD salida</span><strong>Ø${fmt(pcdOut, 2)} mm</strong></div>
          </div>
        </div>`;
      return;
    }

    const nEven = N % 2 === 0;
    const holesOdd = d.output_pin_count % 2 === 1;
    const canUseIdentical180 = !nEven && !holesOdd;
    const holeMinNominal = d.output_pin_diameter_mm + twoE;
    const holeRec = holeMinNominal + 0.10;
    const clrTight = d.profile_clearance_mm <= 0.06;

    let parityBox = "";
    if (canUseIdentical180) {
      parityBox = `<div class="asm-ok-box"><b>✓ 1 sola pieza física (N=${N} impar · ${d.output_pin_count} barrenos pares):</b> Puedes usar 2 copias idénticas del disco montando el Disco 2 girado <b>180°</b> en la leva trasera (separada <b>2e = ${fmt(twoE, 3)} mm</b>); lóbulos y barrenos coinciden sin interferencia.</div>`;
    } else if (!nEven && holesOdd) {
      parityBox = `<div class="asm-warn-box"><b>⚠ N=${N} impar pero ${d.output_pin_count} barrenos impares:</b> Girar el Disco 2 180° desalinea los ${d.output_pin_count} barrenos. Modela el Disco 2 con el perfil desfasado <b>180° (o ±${fmt(phaseDeg, 2)}°)</b> manteniendo los ${d.output_pin_count} barrenos en el mismo ángulo que el Disco 1, y móntalo en la leva trasera (<b>2e = ${fmt(twoE, 3)} mm</b>) <b>sin rotación extra en los Mates</b> (o usa pines de salida pares).</div>`;
    } else {
      parityBox = `<div class="asm-warn-box"><b>⚠ N=${N} par · Z=${Z} impar:</b> Girar un disco idéntico 180° provoca choque con la corona. Modela el Disco 2 con su perfil rotado <b>±${fmt(phaseDeg, 2)}°</b> y sus ${d.output_pin_count} barrenos alineados angularmente con el Disco 1; móntalo en la leva trasera (<b>2e = ${fmt(twoE, 3)} mm</b> a 180°) <b>sin rotación extra en los Mates</b>.</div>`;
    }

    host.innerHTML = `
      <div class="asm-card">
        <div class="asm-card-head"><span>1. Posición 0° y alineación inicial</span></div>
        <div class="asm-kv-grid mono">
          <div class="asm-kv"><span>N / Z / Barrenos</span><strong>${N} (${nPar}) / ${Z} / ${d.output_pin_count}</strong></div>
          <div class="asm-kv"><span>Desfase levas (180°)</span><strong>2e = ${fmt(twoE, 3)} mm</strong></div>
          <div class="asm-kv"><span>Desfase perfil D2</span><strong>±${fmt(phaseDeg, 2)}°</strong></div>
          <div class="asm-kv"><span>Rotación en Mates</span><strong>${canUseIdentical180 ? "180° (pieza igual)" : "0° (perfil D2 desfasado)"}</strong></div>
        </div>
        ${parityBox}
      </div>
      <div class="asm-card">
        <div class="asm-card-head"><span>2. Barrido angular e interferencia</span></div>
        <div class="asm-text">Verifica en 2D/3D y con <i>Interference Detection</i> (Onshape/SolidWorks) que en todo el giro hay cero interferencia entre ambos discos, la corona y los ${d.output_pin_count} pines de salida:</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">
          ${[0, 45, 90, 180, 270, 360].map((a) => `<button class="chip${Math.round(state.angleDeg) === a ? " on" : ""}" data-jump-angle="${a}">${a}°</button>`).join("")}
        </div>
        <div class="asm-text" style="font-size:10.2px;margin-top:2px;"><b>Verificación 0°:</b> los lóbulos del Disco 2 no rozan la corona y los ${d.output_pin_count} barrenos coinciden en ángulo con el Disco 1 (solo desplazados linealmente <b>2e = ${fmt(twoE, 2)} mm</b>).</div>
      </div>
      <div class="asm-card">
        <div class="asm-card-head"><span>3. Holgura radial y Ø barrenos</span></div>
        <ol class="asm-checklist">
          <li><b>Barrenos de salida:</b> nominal <span class="mono">D = d_pin + 2e = ${fmt(holeMinNominal, 2)} mm</span>. Si marca roce mínimo en flancos, da holgura de montaje (<span class="mono">Ø${fmt(holeRec, 2)} mm</span>).</li>
          <li><b>Holgura radial corona (c):</b> actual <span class="mono">${fmt(d.profile_clearance_mm, 2)} mm</span>.${clrTight ? " <b>⚠ Justa</b> si el perfil CAD viene discretizado; prueba <b>0.08–0.12 mm</b> si aparece contacto mínimo." : " Rango adecuado para evitar contacto por discretización."}</li>
          <li><b>Mates:</b> NO apliques concentricidad entre barrenos de Disco 1 y Disco 2 (sus centros distan 2e).</li>
        </ol>
      </div>`;

    host.querySelectorAll("[data-jump-angle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setAngle(Number(btn.dataset.jumpAngle));
        renderAssemblyTab(state.dims);
      });
    });
  }

  // ------------------------------------------------------------------
  // 2D Camera, Bounds, OSNAP Providers & Pan/Zoom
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
    return { minX: -rMax - padX, maxX: rMax + padX, minY: -rMax - padY, maxY: rMax + padY };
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
    const padY = fab ? rOut * 0.80 : state.layers.dims ? rOut * 0.44 : rOut * 0.16;
    return { minX: -shIn - padXLeft, maxX: wTot + shOut + padXRight, minY: -rOut - padY, maxY: rOut + padY };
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
    return { x: cx - vw * 0.5, y: cy - vh * 0.5, w: vw, h: vh, pxPerMm: w / vw, baseW, baseH };
  }

  function fitView(viewName) {
    state.cam[viewName].zoom = 1;
    state.cam[viewName].userMoved = false;
    renderViews();
  }

  function fitAllViews() {
    state.cam.front = { cx: 0, cy: 0, zoom: 1, userMoved: false };
    state.cam.side = { cx: 0, cy: 0, zoom: 1, userMoved: false };
    renderViews();
  }

  function zoomToRect(viewName, rectWorld) {
    const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
    const vb = computeViewBox(viewName, bounds);
    const rw = Math.max(1, rectWorld.maxX - rectWorld.minX);
    const rh = Math.max(1, rectWorld.maxY - rectWorld.minY);
    const z = Math.min(vb.baseW / rw, vb.baseH / rh) * 0.92;
    state.cam[viewName].zoom = Math.max(0.35, Math.min(28, z));
    state.cam[viewName].cx = (rectWorld.minX + rectWorld.maxX) * 0.5;
    state.cam[viewName].cy = (rectWorld.minY + rectWorld.maxY) * 0.5;
    state.cam[viewName].userMoved = true;
    renderViews();
  }

  function clientToSvgWorld(svg, vb, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const fx = (clientX - rect.left) / Math.max(1, rect.width);
    const fy = (clientY - rect.top) / Math.max(1, rect.height);
    return { x: vb.x + fx * vb.w, y: vb.y + fy * vb.h };
  }

  function getSnapPoints(viewName, os) {
    const d = state.dims;
    if (!d) return [];
    const pts = [];
    const push = (x, y, kind, label) => { if (os[kind]) pts.push({ x, y, kind, label }); };
    const theta = (state.angleDeg * Math.PI) / 180;
    const isHousingOut = d.output_mode === "housing";
    const ringAng = isHousingOut ? theta / d.pins_Z : 0;
    const phiOut = isHousingOut ? 0 : -theta / d.lobes_N;
    const e = d.eccentricity_e_mm;

    if (viewName === "front") {
      const ex = e * Math.cos(theta), ey = -e * Math.sin(theta);
      push(0, 0, "center", "Origen (0,0)");
      push(0, 0, "intersection", "Intersección ejes");
      push(ex, ey, "center", "Centro Disco 1");
      if (d.disc_count === 2) push(-ex, -ey, "center", "Centro Disco 2");

      for (let k = 0; k < d.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / d.pins_Z + ringAng;
        const cx = d.pitch_radius_Rp_mm * Math.cos(ang), cy = -d.pitch_radius_Rp_mm * Math.sin(ang);
        const rr = d.pin_radius_Rr_mm;
        push(cx, cy, "center", `Centro pin #${k + 1}`);
        push(cx + rr, cy, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx - rr, cy, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx, cy + rr, "quadrant", `Cuadrante pin #${k + 1}`);
        push(cx, cy - rr, "quadrant", `Cuadrante pin #${k + 1}`);
      }
      for (let m = 0; m < d.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / d.output_pin_count + phiOut;
        const px = d.output_pitch_radius_mm * Math.cos(ang), py = -d.output_pitch_radius_mm * Math.sin(ang);
        const rpo = d.output_pin_diameter_mm * 0.5;
        push(px, py, "center", `Pin salida #${m + 1}`);
        push(ex + px, ey + py, "center", `Barreno D1 #${m + 1}`);
        push(px + rpo, py, "quadrant", "Cuadrante pin sal.");
        push(px - rpo, py, "quadrant", "Cuadrante pin sal.");
        push(px, py + rpo, "quadrant", "Cuadrante pin sal.");
        push(px, py - rpo, "quadrant", "Cuadrante pin sal.");
      }
      [
        [d.housing_outer_radius_mm, "Carcasa ext."],
        [d.housing_inner_radius_mm, "Carcasa int."],
        [d.pitch_radius_Rp_mm, "PCD corona"],
        [d.input_shaft_diameter_mm * 0.5, "Eje ent."],
      ].forEach(([r, lbl]) => {
        [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(([qx, qy]) => {
          push(qx, qy, "quadrant", `Cuad. ${lbl}`);
          push(qx, qy, "intersection", `Int. ${lbl}`);
        });
      });
      if (os.midpoint) {
        for (let k = 0; k < d.pins_Z; k++) {
          const a1 = (2 * Math.PI * k) / d.pins_Z + ringAng;
          const a2 = (2 * Math.PI * (k + 1)) / d.pins_Z + ringAng;
          push(0.5 * d.pitch_radius_Rp_mm * (Math.cos(a1) + Math.cos(a2)), -0.5 * d.pitch_radius_Rp_mm * (Math.sin(a1) + Math.sin(a2)), "midpoint", "Medio paso pines");
        }
      }
      if (os.nearest && state.profile.length > 0) {
        const c1 = Math.cos(phiOut), s1 = Math.sin(phiOut);
        for (let i = 0; i < state.profile.length; i += 4) {
          const p = state.profile[i];
          push(ex + p[0] * c1 - p[1] * s1, ey - (p[0] * s1 + p[1] * c1), "nearest", "Perfil Disco 1");
        }
      }
    } else {
      const wTot = d.total_housing_width_mm, rearT = d.rear_wall_thickness_mm, flangeT = d.flange_thickness_mm;
      const clr = d.axial_clearance_mm, discT = d.disc_thickness_mm, discSp = d.disc_spacing_mm;
      const stackX0 = rearT + clr, carrierX0 = stackX0 + d.disc_stack_width_mm + clr, carrierT = d.output_carrier_thickness_mm;
      const rHOut = d.housing_outer_radius_mm, rHIn = d.housing_inner_radius_mm;
      const rShIn = d.input_shaft_diameter_mm * 0.5, rShOut = d.output_shaft_diameter_mm * 0.5;
      const ey1 = -e * Math.sin(theta), ey2 = e * Math.sin(theta);

      [0, rearT, stackX0, stackX0 + discT, carrierX0, carrierX0 + carrierT, wTot - flangeT, wTot].forEach((x) => {
        push(x, 0, "intersection", "Eje axial");
        push(x, -rHOut, "endpoint", "Borde ext.");
        push(x, rHOut, "endpoint", "Borde ext.");
        push(x, -rHIn, "endpoint", "Borde int.");
        push(x, rHIn, "endpoint", "Borde int.");
      });
      push(wTot * 0.5, -rHOut, "midpoint", "Medio carcasa");
      push(wTot * 0.5, rHOut, "midpoint", "Medio carcasa");
      push(stackX0 + discT * 0.5, ey1, "center", "Centro Disco 1");
      if (d.disc_count === 2) push(stackX0 + discT + discSp + discT * 0.5, ey2, "center", "Centro Disco 2");
      push(0, -rShIn, "endpoint", "Eje entrada");
      push(0, rShIn, "endpoint", "Eje entrada");
      push(wTot, -rShOut, "endpoint", "Eje salida");
      push(wTot, rShOut, "endpoint", "Eje salida");
    }
    return pts;
  }

  function bindViewport2D(viewName, svg) {
    let panning = false, downBtn = 0, downTarget = null;
    let startX = 0, startY = 0, startCx = 0, startCy = 0, lastPxPerMm = 1;
    let lastMidClick = 0;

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
      const newZoom = Math.max(0.30, Math.min(28, cam.zoom * factor));
      const newW = vb.w * (cam.zoom / newZoom), newH = vb.h * (cam.zoom / newZoom);
      cam.zoom = newZoom;
      cam.userMoved = true;
      cam.cx = worldX + (0.5 - fx) * newW;
      cam.cy = worldY + (0.5 - fy) * newH;
      renderViews();
    }, { passive: false });

    svg.addEventListener("pointerdown", (ev) => {
      // Double middle-click = AutoCAD/Inventor/SolidWorks Zoom Extents!
      if (ev.button === 1) {
        ev.preventDefault();
        const now = performance.now();
        if (now - lastMidClick < 340) {
          lastMidClick = 0;
          fitView(viewName);
          return;
        }
        lastMidClick = now;
      }

      const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
      const vb = computeViewBox(viewName, bounds);
      const raw = clientToSvgWorld(svg, vb, ev.clientX, ev.clientY);

      if (ev.button === 0 && state.cad2d.tool === "zoom_win") {
        svg.setPointerCapture(ev.pointerId);
        state.cad2d.startZoomWindow(viewName, raw);
        return;
      }
      if (ev.button === 0 && state.cad2d.tool !== "select") {
        const pt = state.cad2d.resolvePoint(viewName, raw.x, raw.y, vb.pxPerMm);
        state.cad2d.handleClick(viewName, pt);
        return;
      }
      if (ev.button !== 0 && ev.button !== 1 && ev.button !== 2) return;
      panning = true;
      downBtn = ev.button;
      downTarget = ev.target;
      svg.setPointerCapture(ev.pointerId);
      lastPxPerMm = vb.pxPerMm;
      startX = ev.clientX;
      startY = ev.clientY;
      startCx = vb.x + vb.w * 0.5;
      startCy = vb.y + vb.h * 0.5;
    });

    svg.addEventListener("pointermove", (ev) => {
      const bounds = viewName === "front" ? getFrontBounds() : getSideBounds();
      const vb = computeViewBox(viewName, bounds);
      const raw = clientToSvgWorld(svg, vb, ev.clientX, ev.clientY);

      if (state.cad2d.moveZoomWindow(viewName, raw)) {
        state.cad2d.updateStatusCoords(viewName, raw.x, raw.y, ev.clientX, ev.clientY, null);
        if (viewName === "front") renderFrontView();
        else renderSideView();
        return;
      }

      if (panning) {
        const cam = state.cam[viewName];
        cam.userMoved = true;
        cam.cx = startCx - (ev.clientX - startX) / lastPxPerMm;
        cam.cy = startCy - (ev.clientY - startY) / lastPxPerMm;
        renderViews();
        return;
      }

      const pt = state.cad2d.tool !== "select"
        ? state.cad2d.resolvePoint(viewName, raw.x, raw.y, vb.pxPerMm)
        : null;
      state.cad2d.updateStatusCoords(viewName, pt ? pt.x : raw.x, pt ? pt.y : raw.y, ev.clientX, ev.clientY, pt);

      if (state.cad2d.tool !== "select") {
        state.cad2d.hoverPt = { ...pt, view: viewName };
        if (viewName === "front") renderFrontView();
        else renderSideView();
      }
    });

    svg.addEventListener("pointerleave", () => {
      state.cad2d.hideTooltip();
      if (state.cad2d.hoverPt && state.cad2d.hoverPt.view === viewName) {
        state.cad2d.hoverPt = null;
        if (viewName === "front") renderFrontView();
        else renderSideView();
      }
    });

    svg.addEventListener("pointerup", (ev) => {
      if (state.cad2d.finishZoomWindow()) return;
      const wasPan = panning;
      const btn = downBtn;
      const target = downTarget;
      panning = false;
      downTarget = null;
      if (!wasPan) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) {
        const hit = target && target.closest ? target.closest("[data-elem-key]") : null;
        const elemKey = hit && hit.dataset ? hit.dataset.elemKey : null;
        if (btn === 0 && state.cad2d.tool === "select") {
          selectElement(elemKey);
        } else if (btn === 2) {
          if (elemKey) selectElement(elemKey);
          openCadContextMenu(elemKey, ev.clientX, ev.clientY, viewName);
        }
      }
    });

    svg.addEventListener("contextmenu", (ev) => ev.preventDefault());
    svg.addEventListener("dblclick", () => {
      if (state.cad2d.tool === "select") fitView(viewName);
    });
  }

  // ------------------------------------------------------------------
  // SVG Technical Primitives & 2D Renderers
  // ------------------------------------------------------------------
  function addDefs(svg, pxPerMm) {
    const defs = el("defs", {}, svg);
    const inv = 1 / Math.max(0.5, pxPerMm);

    const arrow = el("marker", { id: "dimArrow", viewBox: "0 0 10 6", refX: "9", refY: "3", markerWidth: "7", markerHeight: "5", orient: "auto-start-reverse" }, defs);
    el("path", { d: "M 0 0 L 10 3 L 0 6 z", fill: "var(--cad-dim)" }, arrow);

    const secArrow = el("marker", { id: "secArrow", viewBox: "0 0 10 8", refX: "9", refY: "4", markerWidth: "9", markerHeight: "7", orient: "auto" }, defs);
    el("path", { d: "M 0 0 L 10 4 L 0 8 z", fill: "var(--cad-section)" }, secArrow);

    const makeHatch = (id, stepPx, angle, colorVar) => {
      const s = stepPx * inv;
      const p = el("pattern", { id, width: s, height: s, patternUnits: "userSpaceOnUse", patternTransform: `rotate(${angle})` }, defs);
      el("line", { x1: 0, y1: 0, x2: 0, y2: s, stroke: `var(${colorVar})`, "stroke-width": 1.05 * inv }, p);
    };
    makeHatch("hatchHousing", 6.5, 45, "--cad-hatch-housing");
    makeHatch("hatchDisc1", 5.2, -45, "--cad-hatch-disc1");
    makeHatch("hatchDisc2", 5.2, 45, "--cad-hatch-disc2");
    makeHatch("hatchCarrier", 6.0, -30, "--cad-hatch-carrier");

    const gridMm = pxPerMm > 6 ? 5 : pxPerMm > 2.5 ? 10 : 20;
    const majorMm = gridMm * 5;
    const gp = el("pattern", { id: "cadGrid", width: majorMm, height: majorMm, patternUnits: "userSpaceOnUse" }, defs);
    for (let i = 1; i < 5; i++) {
      el("line", { x1: i * gridMm, y1: 0, x2: i * gridMm, y2: majorMm, stroke: "var(--cad-grid)", "stroke-width": 0.8 * inv }, gp);
      el("line", { x1: 0, y1: i * gridMm, x2: majorMm, y2: i * gridMm, stroke: "var(--cad-grid)", "stroke-width": 0.8 * inv }, gp);
    }
    el("path", { d: `M ${majorMm} 0 L 0 0 0 ${majorMm}`, fill: "none", stroke: "var(--cad-grid-major)", "stroke-width": 1 * inv }, gp);
  }

  function addDimLabel(parent, x, y, text, inv, color = "var(--cad-dim)", fontSizePx = 10.2) {
    const fs = fontSizePx * inv;
    const w = Math.max(text.length * fs * 0.63 + 6 * inv, 20 * inv);
    const h = fs * 1.38;
    const g = el("g", { "pointer-events": "none" }, parent);
    el("rect", { x: x - w * 0.5, y: y - h * 0.5, width: w, height: h, rx: 2.4 * inv, fill: "var(--cad-dim-bg)" }, g);
    const t = el("text", { x, y: y + fs * 0.34, "text-anchor": "middle", fill: color, "font-size": fs, class: "svg-dim-text" }, g);
    t.textContent = text;
  }

  function drawLinearDimH(parent, x1, x2, yObj, yDim, text, inv, labelX = null) {
    const ext = 3.5 * inv;
    const dir = yDim >= yObj ? 1 : -1;
    el("line", { x1, y1: yObj, x2: x1, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.85 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: x2, y1: yObj, x2: x2, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.85 * inv, "pointer-events": "none" }, parent);
    el("line", { x1, y1: yDim, x2: x2, y2: yDim, stroke: "var(--cad-dim)", "stroke-width": 0.95 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)", "pointer-events": "none" }, parent);
    addDimLabel(parent, labelX !== null ? labelX : (x1 + x2) * 0.5, yDim, text, inv);
  }

  function drawLinearDimV(parent, y1, y2, xObj, xDim, text, inv, labelY = null) {
    const ext = 3.5 * inv;
    const dir = xDim >= xObj ? 1 : -1;
    el("line", { x1: xObj, y1, x2: xDim + dir * ext, y2: y1, stroke: "var(--cad-dim-muted)", "stroke-width": 0.85 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: xObj, y1: y2, x2: xDim + dir * ext, y2, stroke: "var(--cad-dim-muted)", "stroke-width": 0.85 * inv, "pointer-events": "none" }, parent);
    el("line", { x1: xDim, y1, x2: xDim, y2, stroke: "var(--cad-dim)", "stroke-width": 0.95 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)", "pointer-events": "none" }, parent);
    addDimLabel(parent, xDim, labelY !== null ? labelY : (y1 + y2) * 0.5, text, inv);
  }

  function drawLeaderCallout(parent, ax, ay, tx, ty, text, inv, color = "var(--cad-dim)", alignRight = false, fontSizePx = 8.9) {
    const fs = fontSizePx * inv;
    const shoulder = 10 * inv;
    const sx = alignRight ? tx - shoulder : tx + shoulder;
    el("circle", { cx: ax, cy: ay, r: 1.7 * inv, fill: color, "pointer-events": "none" }, parent);
    el("polyline", { points: `${ax},${ay} ${tx},${ty} ${sx},${ty}`, fill: "none", stroke: color, "stroke-width": 0.85 * inv, "pointer-events": "none" }, parent);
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
    for (let i = 1; i < pts.length; i++) d += ` L ${pts[i][0]} ${-pts[i][1]}`;
    return d + " Z";
  }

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
    if (!state.cad2d || state.cad2d.grid) {
      el("rect", { x: vb.x, y: vb.y, width: vb.w, height: vb.h, fill: "url(#cadGrid)" }, svg);
    }

    const isVis = (k) => isVisibleIn(k, "front");
    const isHousingOut = d.output_mode === "housing";
    const theta = (state.angleDeg * Math.PI) / 180;
    const ringAng = isHousingOut ? theta / d.pins_Z : 0;
    const disc1Phi = isHousingOut ? 0 : -theta / d.lobes_N;
    const disc2Phi = isHousingOut ? -Math.PI / d.lobes_N : -(theta + Math.PI) / d.lobes_N;
    const phiOut = isHousingOut ? 0 : -theta / d.lobes_N;
    const outDispDeg = isHousingOut ? ((ringAng * 180) / Math.PI) : ((phiOut * 180) / Math.PI);
    const phiDeg = (-disc1Phi * 180) / Math.PI;
    const e = d.eccentricity_e_mm;
    const ex = e * Math.cos(theta), ey = -e * Math.sin(theta);

    if (isVis("housing")) {
      const hOuter = d.housing_outer_radius_mm, hInner = d.housing_inner_radius_mm;
      const ringD = `M ${-hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${-hOuter} 0 Z M ${-hInner} 0 A ${hInner} ${hInner} 0 1 1 ${hInner} 0 A ${hInner} ${hInner} 0 1 1 ${-hInner} 0 Z`;
      el("path", elemAttrs({ d: ringD, fill: compFill("housing"), "fill-rule": "evenodd" }, "housing", 1.5, inv), svg);
      if (isHousingOut) {
        el("circle", { cx: (hOuter - 1.5) * Math.cos(ringAng), cy: -(hOuter - 1.5) * Math.sin(ringAng), r: 2.6 * inv, fill: compStroke("pins"), stroke: "var(--bg-canvas)", "stroke-width": 0.9 * inv }, svg);
      }
    }

    if (state.layers.axes) {
      const ext = d.housing_outer_radius_mm + 9;
      const dash = `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`;
      el("line", { x1: -ext, y1: 0, x2: ext, y2: 0, stroke: "var(--cad-centerline)", "stroke-width": 0.85 * inv, "stroke-dasharray": dash }, svg);
      el("line", { x1: 0, y1: -ext, x2: 0, y2: ext, stroke: "var(--cad-centerline)", "stroke-width": 0.85 * inv, "stroke-dasharray": dash }, svg);
      el("circle", { cx: 0, cy: 0, r: d.pitch_radius_Rp_mm, fill: "none", stroke: "var(--cad-pitch)", "stroke-width": 0.85 * inv, "stroke-dasharray": dash }, svg);
    }

    const pStr = profilePathD(state.profile);
    const showDisc1 = state.stage >= 2 && isVis("disc1");
    const showDisc2 = state.stage >= 2 && d.disc_count === 2 && isVis("disc2");
    const showOutHoles = state.stage >= 3 && isVis("outputHoles");

    if (showDisc2) {
      const g2 = el("g", { transform: `translate(${-ex}, ${-ey}) rotate(${(-disc2Phi * 180) / Math.PI})` }, svg);
      el("path", elemAttrs({ d: pStr, fill: compFill("disc2") }, "disc2", 1.25, inv, null, `${4.5 * inv} ${2.5 * inv}`), g2);
      if (showOutHoles) {
        for (let m = 0; m < d.output_pin_count; m++) {
          const ang = (2 * Math.PI * m) / d.output_pin_count + Math.PI / d.lobes_N;
          el("circle", {
            cx: d.output_pitch_radius_mm * Math.cos(ang),
            cy: -d.output_pitch_radius_mm * Math.sin(ang),
            r: d.output_hole_diameter_mm * 0.5,
            fill: "none", stroke: compStroke("disc2"), "stroke-width": 0.85 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}`,
          }, g2);
        }
      }
    }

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
          const cx = d.output_pitch_radius_mm * Math.cos(ang), cy = -d.output_pitch_radius_mm * Math.sin(ang);
          disc1D += ` M ${cx - rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx + rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx - rh} ${cy} Z`;
        }
      }
      const g1 = el("g", { transform: `translate(${ex}, ${ey}) rotate(${phiDeg})` }, svg);
      el("path", elemAttrs({ d: disc1D, fill: compFill("disc1"), "fill-rule": "evenodd" }, "disc1", 1.65, inv), g1);

      if (state.layers.axes && state.stage >= 3) {
        el("circle", { cx: 0, cy: 0, r: d.output_pitch_radius_mm, fill: "none", stroke: compStroke("outputPins"), "stroke-opacity": 0.45, "stroke-width": 0.8 * inv, "stroke-dasharray": `${4 * inv} ${3 * inv}` }, g1);
      }
      if (state.stage >= 4 && isVis("bearing")) {
        const rb = d.eccentric_bearing_od_mm * 0.5, rCam = d.eccentric_bearing_id_mm * 0.5;
        const brgD = `M ${-rb} 0 A ${rb} ${rb} 0 1 0 ${rb} 0 A ${rb} ${rb} 0 1 0 ${-rb} 0 Z M ${-rCam} 0 A ${rCam} ${rCam} 0 1 1 ${rCam} 0 A ${rCam} ${rCam} 0 1 1 ${-rCam} 0 Z`;
        el("path", elemAttrs({ d: brgD, fill: compFill("bearing"), "fill-rule": "evenodd" }, "bearing", 1.2, inv), g1);
      }
    }

    if (showDisc1 && showDisc2 && state.layers.axes) {
      el("line", { x1: -ex, y1: -ey, x2: ex, y2: ey, stroke: compStroke("disc2"), "stroke-width": 1.05 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, svg);
    }

    if (isVis("pins")) {
      for (let k = 0; k < d.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / d.pins_Z + ringAng;
        const px = d.pitch_radius_Rp_mm * Math.cos(ang), py = -d.pitch_radius_Rp_mm * Math.sin(ang);
        el("circle", elemAttrs({ cx: px, cy: py, r: d.pin_radius_Rr_mm, fill: compFill("pins") }, "pins", 1.35, inv), svg);
        if (state.layers.axes) {
          const cr = Math.min(d.pin_radius_Rr_mm * 0.55, 2.5);
          el("line", { x1: px - cr, y1: py, x2: px + cr, y2: py, stroke: compStroke("pins"), "stroke-width": 0.55 * inv }, svg);
          el("line", { x1: px, y1: py - cr, x2: px, y2: py + cr, stroke: compStroke("pins"), "stroke-width": 0.55 * inv }, svg);
        }
      }
    }

    if (state.stage >= 3 && isVis("outputPins")) {
      for (let m = 0; m < d.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / d.output_pin_count + phiOut;
        const px = d.output_pitch_radius_mm * Math.cos(ang), py = -d.output_pitch_radius_mm * Math.sin(ang);
        el("circle", elemAttrs({ cx: px, cy: py, r: d.output_pin_diameter_mm * 0.5, fill: compFill("outputPins") }, "outputPins", 1.25, inv), svg);
      }
    }

    if (state.stage >= 4) {
      const rSh = d.input_shaft_diameter_mm * 0.5, rCam = d.eccentric_bearing_id_mm * 0.5;
      if (isVis("cam")) {
        const camD = `M ${ex - rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex + rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex - rCam} ${ey} Z M ${-rSh} 0 A ${rSh} ${rSh} 0 1 1 ${rSh} 0 A ${rSh} ${rSh} 0 1 1 ${-rSh} 0 Z`;
        el("path", elemAttrs({ d: camD, fill: "rgba(234, 179, 8, 0.28)", "fill-rule": "evenodd" }, "cam", 1.25, inv, "#eab308"), svg);
      }
      if (isVis("shafts")) {
        el("circle", elemAttrs({ cx: 0, cy: 0, r: rSh, fill: compFill("shafts") }, "shafts", 1.35, inv), svg);
        el("line", { x1: rSh * 0.5 * Math.cos(theta), y1: -rSh * 0.5 * Math.sin(theta), x2: rSh * Math.cos(theta), y2: -rSh * Math.sin(theta), stroke: compStroke("shafts"), "stroke-width": 1.5 * inv }, svg);
      }
      if (state.layers.axes || isVis("cam")) {
        el("line", { x1: 0, y1: 0, x2: ex, y2: ey, stroke: compStroke("bearing"), "stroke-width": 1.4 * inv }, svg);
        el("circle", { cx: ex, cy: ey, r: 1.9 * inv, fill: compStroke("bearing") }, svg);
      }
    }

    if (state.layers.axes && state.stage >= 4) {
      const sx = d.housing_outer_radius_mm + 11;
      el("line", { x1: -sx, y1: 0, x2: -sx + 9, y2: 0, stroke: "var(--cad-section)", "stroke-width": 1.8 * inv }, svg);
      el("line", { x1: sx - 9, y1: 0, x2: sx, y2: 0, stroke: "var(--cad-section)", "stroke-width": 1.8 * inv }, svg);
      el("line", { x1: -sx + 3, y1: 0, x2: -sx + 3, y2: -9 * inv, stroke: "var(--cad-section)", "stroke-width": 1.3 * inv, "marker-end": "url(#secArrow)" }, svg);
      el("line", { x1: sx - 3, y1: 0, x2: sx - 3, y2: -9 * inv, stroke: "var(--cad-section)", "stroke-width": 1.3 * inv, "marker-end": "url(#secArrow)" }, svg);
      el("text", { x: -sx + 3, y: -12 * inv, "text-anchor": "middle", fill: "var(--cad-section)", "font-size": 11 * inv, "font-weight": "700" }, svg).textContent = "A";
      el("text", { x: sx - 3, y: -12 * inv, "text-anchor": "middle", fill: "var(--cad-section)", "font-size": 11 * inv, "font-weight": "700" }, svg).textContent = "A";
    }

    // Automatic Manufacturing Dimensions
    if (state.layers.dims) {
      const fab = !!state.layers.fabDims;
      const hOuter = d.housing_outer_radius_mm, hInner = d.housing_inner_radius_mm;
      const rOutPitch = d.output_pitch_radius_mm, rBrgOd = d.eccentric_bearing_od_mm * 0.5;
      const rCam = d.eccentric_bearing_id_mm * 0.5, rSh = d.input_shaft_diameter_mm * 0.5;

      if (fab) {
        drawLinearDimH(svg, -hInner, hInner, hInner, hOuter + 12 * inv + hOuter * 0.04, `Ø Int. = ${fmt(hInner * 2, 1)} mm`, inv);
        drawLinearDimH(svg, -hOuter, hOuter, hOuter, hOuter + 28 * inv + hOuter * 0.08, `Ø Ext. = ${fmt(hOuter * 2, 1)} mm`, inv);
      } else {
        drawLinearDimH(svg, -hOuter, hOuter, hOuter, hOuter + 14 * inv + hOuter * 0.08, `Ø ${fmt(hOuter * 2, 1)} mm`, inv);
      }

      drawLinearDimH(svg, -d.pitch_radius_Rp_mm, d.pitch_radius_Rp_mm, 0, -hOuter - 12 * inv - hOuter * 0.05, `Ø PCD corona = ${fmt(d.pitch_radius_Rp_mm * 2, 1)}`, inv);

      const pk = Math.round(d.pins_Z / 8);
      const a0 = (2 * Math.PI * pk) / d.pins_Z;
      drawLeaderCallout(
        svg,
        (d.pitch_radius_Rp_mm + d.pin_radius_Rr_mm) * Math.cos(a0),
        -(d.pitch_radius_Rp_mm + d.pin_radius_Rr_mm) * Math.sin(a0),
        hOuter + 10 * inv, -hOuter * 0.78,
        fab ? `Corona: ${d.pins_Z}×Ø${fmt(d.pin_diameter_Dr_mm, 2)} (p=${fmt(d.pin_chord_pitch_mm, 2)})` : `Z=${d.pins_Z} · Ø${fmt(d.pin_diameter_Dr_mm, 2)}`,
        inv, "var(--cad-pin-stroke)", false, 8.9
      );

      if (state.stage >= 3 && fab) {
        const da = Math.PI * 0.16;
        const dx1 = ex - rOutPitch * Math.cos(da), dy1 = ey + rOutPitch * Math.sin(da);
        const dx2 = ex + rOutPitch * Math.cos(da), dy2 = ey - rOutPitch * Math.sin(da);
        el("line", { x1: dx1, y1: dy1, x2: dx2, y2: dy2, stroke: "var(--cad-out-stroke)", "stroke-width": 0.9 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)" }, svg);
        drawLeaderCallout(svg, dx2, dy2, hOuter + 10 * inv, -hOuter * 0.34, `Ø PCD sal. = ${fmt(rOutPitch * 2, 2)} (${d.output_pin_count} pos.)`, inv, "var(--cad-out-stroke)", false, 8.7);
      }

      if (state.stage >= 3) {
        let bestHoleAng = 0, bestPinAng = 0, bestHd = 999, bestPd = 999;
        for (let m = 0; m < d.output_pin_count; m++) {
          const ah = (2 * Math.PI * m) / d.output_pin_count + phiOut;
          const dh = Math.abs(Math.atan2(Math.sin(ah + Math.PI * 0.25), Math.cos(ah + Math.PI * 0.25)));
          if (dh < bestHd) { bestHd = dh; bestHoleAng = ah; }
          const dp = Math.abs(Math.atan2(Math.sin(ah + Math.PI * 0.18), Math.cos(ah + Math.PI * 0.18)));
          if (dp < bestPd) { bestPd = dp; bestPinAng = ah; }
        }
        const ox = ex + rOutPitch * Math.cos(bestHoleAng), oy = ey - rOutPitch * Math.sin(bestHoleAng);
        drawLeaderCallout(
          svg,
          ox + (d.output_hole_diameter_mm * 0.5) * Math.cos(-Math.PI * 0.2),
          oy - (d.output_hole_diameter_mm * 0.5) * Math.sin(-Math.PI * 0.2),
          hOuter + 10 * inv, hOuter * 0.38,
          `Barr. sal.: ${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)}`,
          inv, "var(--cad-disc1-stroke)", false, 8.7
        );
        if (fab) {
          drawLeaderCallout(svg, rOutPitch * Math.cos(bestPinAng), -rOutPitch * Math.sin(bestPinAng), hOuter + 10 * inv, hOuter * 0.72, `Pin sal.: ${d.output_pin_count}×Ø${fmt(d.output_pin_diameter_mm, 2)}`, inv, "var(--cad-out-stroke)", false, 8.7);
        }
      }

      if (fab) {
        if (state.stage >= 2) {
          const ca = (Math.PI * 3) / 4;
          drawLeaderCallout(svg, ex + d.disc_lobe_radius_mm * Math.cos(ca), ey - d.disc_lobe_radius_mm * Math.sin(ca), -hOuter - 10 * inv, -hOuter * 0.80, `Disco: Øcr=${fmt(d.disc_lobe_radius_mm * 2, 1)} · Øv=${fmt(d.disc_valley_radius_mm * 2, 1)}`, inv, "var(--cad-disc1-stroke)", true, 8.5);
        }
        if (state.stage >= 4) {
          drawLeaderCallout(svg, ex - rBrgOd * Math.cos(0.45), ey - rBrgOd * Math.sin(0.45), -hOuter - 10 * inv, -hOuter * 0.38, `Aloj. rod.: Ø${fmt(d.eccentric_bearing_od_mm, 1)}`, inv, "var(--cad-bearing-stroke)", true, 8.7);
          drawLeaderCallout(svg, ex - rCam * Math.cos(0.15), ey + rCam * Math.sin(0.15), -hOuter - 10 * inv, hOuter * 0.14, `Leva / Rod. ID: Ø${fmt(d.eccentric_bearing_id_mm, 2)}`, inv, "#eab308", true, 8.5);
          drawLeaderCallout(svg, -rSh * 0.8, rSh * 0.55, -hOuter - 10 * inv, hOuter * 0.50, `Eje ent.: Ø${fmt(d.input_shaft_diameter_mm, 1)}`, inv, "var(--cad-shaft-stroke)", true, 8.7);
          drawLeaderCallout(svg, ex * 0.5, ey * 0.5, -hOuter - 10 * inv, hOuter * 0.82, `e=${fmt(d.eccentricity_e_mm, 3)} · c=${fmt(d.profile_clearance_mm, 2)} mm`, inv, "var(--cad-bearing-stroke)", true, 8.5);
        }
      }

      if (state.stage >= 2 && d.disc_count === 2 && isVis("disc1") && isVis("disc2")) {
        const mCrest = Math.round((d.lobes_N * 0.5 - 1) * 0.5);
        const a1 = disc1Phi + ((2 * mCrest + 1) * Math.PI) / d.lobes_N;
        const a2 = disc2Phi + ((2 * mCrest + 1) * Math.PI) / d.lobes_N;
        const rLobe = d.disc_lobe_radius_mm;
        const rArc = Math.min(d.housing_outer_radius_mm - 2, rLobe + 9 * inv + d.pin_radius_Rr_mm * 0.6);
        const r1x = rArc * Math.cos(a1), r1y = -rArc * Math.sin(a1);
        const r2x = rArc * Math.cos(a2), r2y = -rArc * Math.sin(a2);
        const gPh = el("g", { "pointer-events": "none" }, svg);
        el("line", { x1: 0, y1: 0, x2: r1x, y2: r1y, stroke: "var(--cad-disc1-stroke)", "stroke-width": 0.85 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, gPh);
        el("line", { x1: 0, y1: 0, x2: r2x, y2: r2y, stroke: "var(--cad-disc2-stroke)", "stroke-width": 0.85 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, gPh);
        el("path", { d: `M ${r2x} ${r2y} A ${rArc} ${rArc} 0 0 0 ${r1x} ${r1y}`, fill: "none", stroke: "var(--cad-disc2-stroke)", "stroke-width": 1.3 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)" }, gPh);
        const aMid = 0.5 * (a1 + a2), lblR = rArc + 10 * inv;
        addDimLabel(gPh, lblR * Math.cos(aMid), -lblR * Math.sin(aMid), `Δθ lób. = ${fmt(180 / d.lobes_N, 1)}°`, inv, "var(--cad-disc2-stroke)", 8.8);
      }
    }

    // Mesh Contact & Line-of-Action Inspector + User 2D CAD Overlay
    if (state.cad2d) {
      state.cad2d.renderMeshContactOverlay(svg, d, state.angleDeg, inv);
      state.cad2d.renderOverlay("front", svg, vb, inv);
    }

    const revs = (state.angleDeg / 360).toFixed(2);
    $("frontScaleInfo").textContent = `Zoom ${Math.round(state.cam.front.zoom * 100)}%`;
    $("frontKinInfo").textContent = `θ_ent = ${state.angleDeg.toFixed(0)}° (${revs} rev) · ${isHousingOut ? "θ_carc" : "θ_sal"} = ${outDispDeg.toFixed(1)}°`;
  }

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
    if (!state.cad2d || state.cad2d.grid) {
      el("rect", { x: vb.x, y: vb.y, width: vb.w, height: vb.h, fill: "url(#cadGrid)" }, svg);
    }

    const theta = (state.angleDeg * Math.PI) / 180;
    const ey1 = -d.eccentricity_e_mm * Math.sin(theta);
    const ey2 = d.eccentricity_e_mm * Math.sin(theta);

    const wTot = d.total_housing_width_mm, rearT = d.rear_wall_thickness_mm, flangeT = d.flange_thickness_mm;
    const clr = d.axial_clearance_mm, discT = d.disc_thickness_mm, discSp = d.disc_spacing_mm;
    const stackX0 = rearT + clr, flangeX0 = wTot - flangeT;
    const rHIn = d.housing_inner_radius_mm, rHOut = d.housing_outer_radius_mm;
    const rShIn = d.input_shaft_diameter_mm * 0.5, rShOut = d.output_shaft_diameter_mm * 0.5;
    const rBrg = d.eccentric_bearing_od_mm * 0.5, rCam = d.eccentric_bearing_id_mm * 0.5;
    const rVal = Math.max(rBrg + 1, d.disc_valley_radius_mm), rLobe = Math.max(rVal, d.disc_lobe_radius_mm);
    const carrierT = d.output_carrier_thickness_mm, carrierX0 = stackX0 + d.disc_stack_width_mm + clr;
    const useHatch = state.layers.hatch;
    const isVis = (k) => isVisibleIn(k, "side");

    const drawRect = (x, y, w, h, fill, stroke, strokeW = 1.35, hatchId = null, key = null) => {
      const attrs = { x, y, width: w, height: h, fill };
      if (key) elemAttrs(attrs, key, strokeW, inv, stroke);
      else { attrs.stroke = stroke; attrs["stroke-width"] = strokeW * inv; }
      el("rect", attrs, svg);
      if (useHatch && hatchId && attrs.fill !== "none") {
        el("rect", { x, y, width: w, height: h, fill: `url(#${hatchId})`, stroke: "none", "pointer-events": "none" }, svg);
      }
    };

    if (isVis("housing")) {
      const hFill = compFill("housing"), hStr = compStroke("housing");
      drawRect(0, -rHOut, wTot, rHOut - rHIn, hFill, hStr, 1.4, "hatchHousing", "housing");
      drawRect(0, rHIn, wTot, rHOut - rHIn, hFill, hStr, 1.4, "hatchHousing", "housing");
      drawRect(0, -rHIn, rearT, rHIn - (rShIn + 0.8), hFill, hStr, 1.3, "hatchHousing", "housing");
      drawRect(0, rShIn + 0.8, rearT, rHIn - (rShIn + 0.8), hFill, hStr, 1.3, "hatchHousing", "housing");
      if (state.stage >= 4) {
        drawRect(flangeX0, -rHIn, flangeT, rHIn - (rShOut + 1.2), hFill, hStr, 1.3, "hatchHousing", "housing");
        drawRect(flangeX0, rShOut + 1.2, flangeT, rHIn - (rShOut + 1.2), hFill, hStr, 1.3, "hatchHousing", "housing");
      }
    }

    const shInExt = Math.max(12, rShIn * 2.1), shOutExt = Math.max(14, rShOut * 1.9);
    if (state.layers.axes) {
      el("line", { x1: -shInExt - 5, y1: 0, x2: wTot + shOutExt + 5, y2: 0, stroke: "var(--cad-centerline)", "stroke-width": 0.85 * inv, "stroke-dasharray": `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`, "pointer-events": "none" }, svg);
    }

    const pinX0 = rearT, pinLen = Math.max(1, carrierX0 - clr - pinX0);
    if (isVis("pins")) {
      drawRect(pinX0, -(d.pitch_radius_Rp_mm + d.pin_radius_Rr_mm), pinLen, d.pin_diameter_Dr_mm, compFill("pins"), compStroke("pins"), 1.2, null, "pins");
      drawRect(pinX0, d.pitch_radius_Rp_mm - d.pin_radius_Rr_mm, pinLen, d.pin_diameter_Dr_mm, compFill("pins"), compStroke("pins"), 1.2, null, "pins");
    }

    if (state.stage >= 4 && isVis("shafts")) {
      drawRect(-shInExt, -rShIn, shInExt + rearT + clr + d.disc_stack_width_mm, 2 * rShIn, compFill("shafts"), compStroke("shafts"), 1.35, null, "shafts");
    }

    if (state.stage >= 2) {
      const drawDiscSec = (x0, offsetY, hatchId, topIsLobe, key) => {
        const rTop = topIsLobe ? rLobe : rVal, rBot = topIsLobe ? rVal : rLobe;
        const fill = compFill(key), stroke = compStroke(key);
        if (isVis(key)) {
          drawRect(x0, offsetY - rTop, discT, rTop - rBrg, fill, stroke, 1.45, hatchId, key);
          drawRect(x0, offsetY + rBrg, discT, rBot - rBrg, fill, stroke, 1.45, hatchId, key);
          if (state.stage >= 3 && isVis("outputHoles")) {
            const rh = d.output_hole_diameter_mm * 0.5, rOut = d.output_pitch_radius_mm;
            el("rect", { x: x0, y: offsetY - rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke, "stroke-width": 0.85 * inv }, svg);
            el("rect", { x: x0, y: offsetY + rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke, "stroke-width": 0.85 * inv }, svg);
          }
        }
        if (state.stage >= 4) {
          if (isVis("cam")) {
            const topCamY0 = offsetY - rCam, topCamH = Math.max(0, -rShIn - topCamY0);
            if (topCamH > 0.05) drawRect(x0, topCamY0, discT, topCamH, "rgba(234, 179, 8, 0.30)", "#eab308", 1.15, "hatchHousing", "cam");
            const botCamH = Math.max(0, (offsetY + rCam) - rShIn);
            if (botCamH > 0.05) drawRect(x0, rShIn, discT, botCamH, "rgba(234, 179, 8, 0.30)", "#eab308", 1.15, "hatchHousing", "cam");
          }
          if (isVis("bearing")) {
            const brgT = Math.max(0.8, rBrg - rCam);
            drawRect(x0, offsetY - rBrg, discT, brgT, compFill("bearing"), compStroke("bearing"), 1.15, null, "bearing");
            drawRect(x0, offsetY + rCam, discT, brgT, compFill("bearing"), compStroke("bearing"), 1.15, null, "bearing");
            el("line", { x1: x0, y1: offsetY - rBrg, x2: x0 + discT, y2: offsetY - rCam, stroke: compStroke("bearing"), "stroke-width": 0.75 * inv }, svg);
            el("line", { x1: x0 + discT, y1: offsetY - rBrg, x2: x0, y2: offsetY - rCam, stroke: compStroke("bearing"), "stroke-width": 0.75 * inv }, svg);
            el("line", { x1: x0, y1: offsetY + rCam, x2: x0 + discT, y2: offsetY + rBrg, stroke: compStroke("bearing"), "stroke-width": 0.75 * inv }, svg);
            el("line", { x1: x0 + discT, y1: offsetY + rCam, x2: x0, y2: offsetY + rBrg, stroke: compStroke("bearing"), "stroke-width": 0.75 * inv }, svg);
          }
        }
      };

      drawDiscSec(stackX0, ey1, "hatchDisc1", Math.sin(theta) < 0, "disc1");
      if (d.disc_count === 2) {
        const d2X0 = stackX0 + discT + discSp;
        if (discSp > 0.2 && state.stage >= 4 && isVis("shafts")) {
          drawRect(stackX0 + discT, -rBrg * 0.9, discSp, rBrg * 0.35, compFill("shafts"), compStroke("shafts"), 0.9, null, "shafts");
          drawRect(stackX0 + discT, rBrg * 0.55, discSp, rBrg * 0.35, compFill("shafts"), compStroke("shafts"), 0.9, null, "shafts");
        }
        drawDiscSec(d2X0, ey2, "hatchDisc2", Math.sin(theta) >= 0, "disc2");
      }
    }

    const rOp = d.output_pitch_radius_mm, pinOutX0 = stackX0 + 0.4, pinOutLen = carrierX0 - pinOutX0 + carrierT;
    if (state.stage >= 3) {
      const rCarrier = Math.min(rHIn - 1.2, rOp + d.output_pin_diameter_mm * 1.45);
      const rPinOut = d.output_pin_diameter_mm * 0.5;
      if (isVis("outputPins")) {
        drawRect(pinOutX0, -rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, compFill("outputPins"), compStroke("outputPins"), 1.25, null, "outputPins");
        drawRect(pinOutX0, rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, compFill("outputPins"), compStroke("outputPins"), 1.25, null, "outputPins");
      }
      if (state.stage >= 4) {
        if (isVis("carrier")) {
          drawRect(carrierX0, -rCarrier, carrierT, rCarrier * 2, compFill("carrier"), compStroke("carrier"), 1.35, "hatchCarrier", "carrier");
        }
        if (isVis("shafts")) {
          const outStartX = carrierX0 + carrierT;
          drawRect(outStartX, -rShOut, (wTot + shOutExt) - outStartX, rShOut * 2, compFill("shafts"), compStroke("shafts"), 1.4, null, "shafts");
        }
      }
    }

    if (state.layers.dims) {
      const fab = !!state.layers.fabDims;
      const topY = -rHOut, botY = rHOut, totalLen = shInExt + wTot + shOutExt;
      const bRow1 = botY + 16 * inv + rHOut * 0.05;
      const bRow2 = botY + 38 * inv + rHOut * 0.11;
      const bRow3 = botY + 60 * inv + rHOut * 0.17;
      drawLinearDimH(svg, 0, wTot, botY, bRow1, `Ancho=${fmt(wTot, 1)} mm`, inv);

      if (fab) {
        if (state.stage >= 3) drawLinearDimH(svg, pinOutX0, pinOutX0 + pinOutLen, rOp + d.output_pin_diameter_mm * 0.5, bRow2, `L pin sal.=${fmt(pinOutLen, 1)}`, inv);
        drawLinearDimH(svg, -shInExt, 0, rShIn, bRow1, `${fmt(shInExt, 1)}`, inv, -shInExt - 26 * inv);
        drawLinearDimH(svg, wTot, wTot + shOutExt, rShOut, bRow1, `${fmt(shOutExt, 1)}`, inv, wTot + shOutExt + 26 * inv);
        drawLinearDimH(svg, -shInExt, wTot + shOutExt, botY, bRow3, `Largo total = ${fmt(totalLen, 1)} mm`, inv);
      } else if (state.stage >= 4) {
        drawLinearDimH(svg, carrierX0, carrierX0 + carrierT, botY, bRow2, `Plato=${fmt(carrierT, 1)}`, inv);
      }

      const tRow1 = topY - 14 * inv - rHOut * 0.04, tRow2 = topY - 32 * inv - rHOut * 0.09;
      if (state.stage >= 2) {
        drawLinearDimH(svg, stackX0, stackX0 + discT, topY, tRow1, `t=${fmt(discT, 1)}`, inv, -8 * inv);
        if (d.disc_count === 2 && discSp > 0) drawLinearDimH(svg, stackX0 + discT, stackX0 + discT + discSp, topY, tRow2, `s=${fmt(discSp, 1)}`, inv, wTot * 0.5);
      }
      if (fab) {
        drawLinearDimH(svg, 0, rearT, topY, tRow2, `Tras.=${fmt(rearT, 1)}`, inv, -32 * inv);
        if (state.stage >= 4) {
          drawLinearDimH(svg, carrierX0, carrierX0 + carrierT, topY, tRow2, `P=${fmt(carrierT, 1)}`, inv, wTot + 30 * inv);
          drawLinearDimH(svg, flangeX0, wTot, topY, tRow1, `Tapa=${fmt(flangeT, 1)}`, inv, wTot + 36 * inv);
        }
        drawLinearDimH(svg, pinX0, pinX0 + pinLen, topY, topY - 50 * inv - rHOut * 0.14, `L pin cor.=${fmt(pinLen, 1)} · c_ax=${fmt(clr, 1)} · pared=${fmt(d.housing_wall_mm, 1)}`, inv);
      }

      if (state.stage >= 4) drawLinearDimV(svg, -rShIn, rShIn, -shInExt, -shInExt - 14 * inv, `Ø${fmt(d.input_shaft_diameter_mm, 1)}`, inv, 0);
      if (fab) {
        drawLinearDimV(svg, -rHIn, rHIn, 0, -shInExt - 42 * inv, `Ø Int.${fmt(rHIn * 2, 1)}`, inv, rHIn * 0.56);
        if (state.stage >= 4) {
          drawLeaderCallout(svg, stackX0, -rBrg, -shInExt - 8 * inv, -rHOut * 0.62, `Rod. OD: Ø${fmt(d.eccentric_bearing_od_mm, 1)}`, inv, "var(--cad-bearing-stroke)", true, 8.4);
          drawLeaderCallout(svg, stackX0, ey1 - rCam, -shInExt - 8 * inv, -rHOut * 0.34, `Leva ID: Ø${fmt(d.eccentric_bearing_id_mm, 2)}`, inv, "#eab308", true, 8.4);
        }
      }

      drawLinearDimV(svg, -rHOut, rHOut, wTot, wTot + Math.max(12 * inv, shOutExt * 0.30), `Ø${fmt(rHOut * 2, 1)}`, inv, rHOut * 0.56);
      if (state.stage >= 4) drawLinearDimV(svg, -rShOut, rShOut, wTot + shOutExt, wTot + shOutExt + 18 * inv, `Ø${fmt(d.output_shaft_diameter_mm, 1)}`, inv, 0);
      if (fab && state.stage >= 3) {
        drawLinearDimV(svg, -rOp, rOp, carrierX0, wTot + shOutExt + 44 * inv, `PCD Ø${fmt(rOp * 2, 1)}`, inv, -rOp * 0.58);
        drawLeaderCallout(svg, pinOutX0 + pinOutLen * 0.5, -rOp - d.output_pin_diameter_mm * 0.5, wTot + 10 * inv, -rHOut * 0.66, `Pin sal. Ø${fmt(d.output_pin_diameter_mm, 2)}`, inv, "var(--cad-out-stroke)", false, 8.4);
        drawLeaderCallout(svg, pinX0 + pinLen * 0.5, -d.pitch_radius_Rp_mm, wTot + 10 * inv, -rHOut * 0.88, `Pin cor. Ø${fmt(d.pin_diameter_Dr_mm, 2)}`, inv, "var(--cad-pin-stroke)", false, 8.4);
      }
      addDimLabel(svg, wTot * 0.5, -rHIn - 8 * inv, `PCD corona: Ø${fmt(d.pitch_radius_Rp_mm * 2, 1)}`, inv, "var(--cad-pin-stroke)", 8.7);
    }

    if (state.cad2d) state.cad2d.renderOverlay("side", svg, vb, inv);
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
  // 3D XYZ Triad & Style Badge
  // ------------------------------------------------------------------
  function renderTriad3D(yaw, pitch) {
    const svg = $("svgTriad3D");
    if (!svg) return;
    svg.innerHTML = "";
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Project basis vectors into camera screen plane
    const proj = (vx, vy, vz) => {
      // Camera right = (cy, 0, -sy), camera up = (-sp*sy, cp, -sp*cy)
      const sx = vx * cy - vz * sy;
      const sy2 = -vx * sp * sy + vy * cp - vz * sp * cy;
      return [sx * 21, -sy2 * 21];
    };
    [
      { lbl: "X", v: [1, 0, 0], col: "#ef4444" },
      { lbl: "Y", v: [0, 1, 0], col: "#22c55e" },
      { lbl: "Z", v: [0, 0, 1], col: "#38bdf8" },
    ].forEach((ax) => {
      const [x, y] = proj(ax.v[0], ax.v[1], ax.v[2]);
      el("line", { x1: 0, y1: 0, x2: x, y2: y, stroke: ax.col, "stroke-width": 2.1, "stroke-linecap": "round" }, svg);
      const t = el("text", { x: x * 1.28, y: y * 1.28 + 3, "text-anchor": "middle", fill: ax.col, "font-size": 8.5, "font-weight": "700", class: "mono" }, svg);
      t.textContent = ax.lbl;
    });
    el("circle", { cx: 0, cy: 0, r: 2.2, fill: "#e2e8f0" }, svg);
  }

  function updateIsoStyleBadge() {
    if (!state.iso3d || !$("isoStyleInfo")) return;
    const stNames = { shaded_edges: "Aristas CAD", shaded: "Sombreado", xray: "Rayos X", wireframe: "Alámbrico" };
    const cutNames = { 0: "Sin corte", 1: "Corte 1/4", 2: "Corte 1/2", 3: "Corte Axial" };
    $("isoStyleInfo").textContent = `${stNames[state.iso3d.visualStyle] || "CAD"} · ${cutNames[state.iso3d.globalCutType] || ""}`;
  }

  // ------------------------------------------------------------------
  // User 2D Annotations List & Tool Switcher
  // ------------------------------------------------------------------
  function activateCadTool(tool) {
    if (!state.cad2d) return;
    state.cad2d.setTool(tool);
    document.querySelectorAll("[data-cad-tool]").forEach((b) => b.classList.toggle("on", b.dataset.cadTool === tool));
    const cross = tool !== "select";
    $("svgFront").classList.toggle("cad-crosshair", cross);
    $("svgSide").classList.toggle("cad-crosshair", cross);
    renderViews();
  }

  function renderAnnotationsList() {
    if (!state.cad2d) return;
    const items = state.cad2d.items;
    if ($("measureCount")) $("measureCount").textContent = String(items.length);
    const list = $("measureList");
    if (!list) return;
    if (items.length === 0) {
      list.innerHTML = `<div class="el2d-hint" style="padding:10px;border:1px dashed var(--border);border-radius:7px;">Sin cotas manuales ni guías activas. Usa la pestaña <b>Boceto y Cotas 2D</b>.</div>`;
      return;
    }
    const kindTag = {
      dim_linear: "Cota lineal",
      dim_radial: "Cota Ø/R",
      dim_angle: "Cota ángulo",
      leader_note: "Directriz",
      xline: "Línea guía",
      ccircle: "Círculo guía",
      measure_dist: "Medición",
    };
    list.innerHTML = items
      .slice()
      .reverse()
      .map(
        (m) => `<div class="measure-item">
          <div>
            <div class="measure-item-title mono">${m.label}</div>
            <div class="measure-item-sub">${m.view === "front" ? "Frontal" : "Corte A–A"} · ${kindTag[m.kind] || m.kind} · ${m.sub || ""}</div>
          </div>
          <button class="iso-mini-btn" data-del-ann="${m.id}" title="Eliminar">✕</button>
        </div>`
      )
      .join("");
    list.querySelectorAll("[data-del-ann]").forEach((b) => {
      b.addEventListener("click", () => state.cad2d.removeItem(Number(b.dataset.delAnn)));
    });
  }

  // ------------------------------------------------------------------
  // SVG Sheet Export, Onshape Box & CAE Simulation Modal
  // ------------------------------------------------------------------
  function buildExportSvgSheet() {
    const d = state.dims;
    if (!d) return "";
    const front = $("svgFront").cloneNode(true);
    const side = $("svgSide").cloneNode(true);
    const bg = state.theme === "light" ? "#ffffff" : "#0e141e";
    const fg = state.theme === "light" ? "#0f172a" : "#e2e8f0";
    const border = state.theme === "light" ? "#334155" : "#3b4e6b";
    const cssText = Array.from(document.styleSheets)
      .map((s) => { try { return Array.from(s.cssRules).map((r) => r.cssText).join("\n"); } catch { return ""; } })
      .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="820" viewBox="0 0 1400 820">
  <style>${cssText}</style>
  <rect x="0" y="0" width="1400" height="820" fill="${bg}" />
  <rect x="18" y="18" width="1364" height="784" fill="none" stroke="${border}" stroke-width="2" />
  <text x="42" y="52" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700">VISTA FRONTAL — SECCIÓN NORMAL</text>
  <text x="742" y="52" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700">CORTE AXIAL A-A</text>
  <line x1="710" y1="30" x2="710" y2="690" stroke="${border}" stroke-dasharray="6 4" />
  <g transform="translate(30, 68)"><svg width="650" height="600" viewBox="${front.getAttribute("viewBox")}">${front.innerHTML}</svg></g>
  <g transform="translate(730, 68)"><svg width="640" height="600" viewBox="${side.getAttribute("viewBox")}">${side.innerHTML}</svg></g>
  <rect x="18" y="692" width="1364" height="110" fill="none" stroke="${border}" stroke-width="1.5" />
  <text x="40" y="726" fill="${fg}" font-family="Segoe UI, sans-serif" font-size="16" font-weight="700">DRIVECAD STUDIO — PLANO TÉCNICO ISO | i_ef = ${d.effective_ratio}:1 (${d.disc_count} disco${d.disc_count > 1 ? "s" : ""})</text>
  <text x="40" y="756" fill="${fg}" font-family="Consolas, monospace" font-size="13">N=${d.lobes_N} | Z=${d.pins_Z} | Rp=${fmt(d.pitch_radius_Rp_mm, 2)} mm | Rr=${fmt(d.pin_radius_Rr_mm, 3)} mm | e=${fmt(d.eccentricity_e_mm, 3)} mm | K1=${fmt(d.k1_factor, 3)}</text>
  <text x="40" y="782" fill="${fg}" font-family="Consolas, monospace" font-size="13">Salida: ${d.output_pin_count}×Ø${fmt(d.output_hole_diameter_mm, 2)} mm (pin Ø${fmt(d.output_pin_diameter_mm, 2)}) en R=${fmt(d.output_pitch_radius_mm, 2)} mm | Carcasa: Ø${fmt(d.housing_outer_radius_mm * 2, 1)} × ${fmt(d.total_housing_width_mm, 1)} mm</text>
</svg>`;
  }

  function getSelectedOnshape() {
    if (!state.equations || !state.equations.onshape) return null;
    const os = state.equations.onshape;
    const fmtId = ($("osFormatSelect") && $("osFormatSelect").value) || "unitless_deg";
    if (fmtId === "mm_deg") return { min: "0", max: "1", x: os.x_expr, y: os.y_expr, z: os.z_expr };
    if (fmtId === "unitless_rad") return { min: "0", max: os.t_max_rad, x: os.x_unitless_rad_expr, y: os.y_unitless_rad_expr, z: os.z_unitless_expr };
    if (fmtId === "mm_rad") return { min: "0", max: os.t_max_rad, x: os.x_rad_expr, y: os.y_rad_expr, z: os.z_expr };
    return { min: "0", max: "1", x: os.x_unitless_expr, y: os.y_unitless_expr, z: os.z_unitless_expr };
  }

  function renderOnshapeBox() {
    const sel = getSelectedOnshape();
    if (!sel) return;
    $("eqOnshape").textContent = `Min parameter: ${sel.min} | Max parameter: ${sel.max} | Number of Points: 300\nX = ${sel.x}\nY = ${sel.y}\nZ = ${sel.z}`;
  }

  function ensureSim3D() {
    if (!state.sim3d && window.Iso3DViewer && $("canvasSim3D")) {
      state.sim3d = new window.Iso3DViewer($("canvasSim3D"));
      state.sim3d.globalCutType = 0;
      state.sim3d.explode = 0.22;
      state.sim3d.parts.housing.visible = false;
      state.sim3d.onSelectPart = (partKey) => {
        if (partKey) renderSimProbe(partKey);
      };
    }
    if (state.sim3d && state.sim3d.ok && state.dims && state.profile.length) {
      state.sim3d.theme = state.theme;
      state.sim3d.angleDeg = state.angleDeg;
      state.sim3d.setDesign(state.dims, state.profile);
    }
  }

  function updateSim3DLegend(res) {
    const mode = state.simMapMode;
    const bar = $("simFeaBar");
    if (!bar || !res) return;
    bar.classList.toggle("fs-mode", mode === "fs");
    if (mode === "fs") {
      $("simFeaTitle").textContent = "Factor FS";
      $("simFeaMax").textContent = `≥${fmt((res.target_fs || 1.5) * 2.5, 1)}`;
      $("simFeaMid").textContent = `${fmt(res.target_fs || 1.5, 1)}`;
      $("simFeaMin").textContent = "≤1.0";
    } else if (mode === "load") {
      const fMax = Math.max(res.forces?.f_ring_max_n || 0, res.forces?.f_out_max_n || 0, 1);
      $("simFeaTitle").textContent = "Carga (N)";
      $("simFeaMax").textContent = `${Math.round(fMax)} N`;
      $("simFeaMid").textContent = `${Math.round(fMax * 0.5)} N`;
      $("simFeaMin").textContent = "0 N";
    } else {
      $("simFeaTitle").textContent = "% Límite";
      $("simFeaMax").textContent = "100%";
      $("simFeaMid").textContent = "50%";
      $("simFeaMin").textContent = "0%";
    }
  }

  function renderSimProbe(partKey) {
    const host = $("simProbeBody");
    const res = state.simData;
    if (!host || !res || !state.dims) return;
    state.simProbePart = partKey;
    if (state.sim3d) {
      state.sim3d.selectedPart = partKey;
      state.sim3d.render();
    }
    document.querySelectorAll("[data-probe-part]").forEach((b) => {
      const active = b.dataset.probePart === partKey || (partKey === "disc2" && b.dataset.probePart === "disc1");
      b.classList.toggle("on", active);
    });

    const d = state.dims;
    const byId = Object.fromEntries((res.checks || []).map((c) => [c.id, c]));
    const fr = res.forces, pw = res.power, dy = res.dynamics, inp = res.inputs;
    const infoMap = {
      pins: {
        name: `Pines de corona (${d.pins_Z}×Ø${fmt(d.pin_diameter_Dr_mm, 2)} mm)`,
        mat: inp.pin_material?.name || "Acero 52100",
        chk: byId.hertz_ring,
        extra: [
          ["Fuerza máx. en pin", `${fmt(fr.f_ring_max_n, 1)} N`],
          ["Flexión + cortante VM", `${fmt(byId.pin_ring_vm?.stress, 1)} MPa`],
          ["Ángulo presión máx.", `${fmt(fr.pressure_angle_max_deg, 1)}°`],
          ["Contacto Hertz", `${fmt(byId.hertz_ring?.stress, 1)} / ${fmt(byId.hertz_ring?.limit, 0)} MPa`],
        ],
      },
      outputPins: {
        name: `Pines de salida (${d.output_pin_count}×Ø${fmt(d.output_pin_diameter_mm, 2)} mm)`,
        mat: inp.pin_material?.name || "Acero 52100",
        chk: byId.hertz_out,
        extra: [
          ["Fuerza máx. en pin", `${fmt(fr.f_out_max_n, 1)} N`],
          ["Flexión + cortante VM", `${fmt(byId.pin_out_vm?.stress, 1)} MPa`],
          ["Deflexión elástica", `${fmt(fr.defl_pin_out_mm, 4)} mm`],
          ["Deslizamiento / PV", `${fmt(dy.slide_vel_out_ms, 2)} m/s · ${fmt(dy.pv_out_mpa_ms, 1)}`],
        ],
      },
      disc1: {
        name: `Disco cicloidal 1 (N=${d.lobes_N}, t=${fmt(d.disc_thickness_mm, 1)} mm)`,
        mat: inp.disc_material?.name || "Acero 4140",
        chk: (byId.hertz_out?.fs ?? 99) < (byId.hertz_ring?.fs ?? 99) ? byId.hertz_out : byId.hertz_ring,
        extra: [
          ["Par por disco", `${fmt(pw.torque_per_disc_nm, 2)} N·m`],
          ["Esfuerzo pared crítica", `${fmt(byId.disc_web?.stress, 1)} MPa (FS ${fmt(byId.disc_web?.fs, 1)})`],
          ["Masa unitaria", `${fmt(dy.disc_mass_g, 0)} g`],
          ["Fuerza desbalanceo", `${fmt(dy.unbalance_force_n, 1)} N`],
        ],
      },
      disc2: {
        name: `Disco cicloidal 2 (180°, t=${fmt(d.disc_thickness_mm, 1)} mm)`,
        mat: inp.disc_material?.name || "Acero 4140",
        chk: (byId.hertz_out?.fs ?? 99) < (byId.hertz_ring?.fs ?? 99) ? byId.hertz_out : byId.hertz_ring,
        extra: [
          ["Par por disco", `${fmt(pw.torque_per_disc_nm, 2)} N·m`],
          ["Momento cabeceo", `${fmt(dy.rocking_moment_nm, 2)} N·m`],
          ["Masa unitaria", `${fmt(dy.disc_mass_g, 0)} g`],
          ["Frecuencia engrane", `${fmt(dy.mesh_freq_hz, 0)} Hz`],
        ],
      },
      bearings: {
        name: `Rodamiento excéntrico (Ø${fmt(d.eccentric_bearing_id_mm, 1)}×${fmt(d.eccentric_bearing_od_mm, 1)} mm)`,
        mat: inp.pin_material?.name || "Acero 52100",
        chk: { stress: fr.f_ecc_radial_n, limit: fr.bearing_c_est_n, unit: "N", fs: fr.bearing_l10h >= 5000 ? 4.0 : fr.bearing_l10h >= 1500 ? 1.8 : 0.9, status: fr.bearing_l10h >= 5000 ? "ok" : fr.bearing_l10h >= 1500 ? "warn" : "fail" },
        extra: [
          ["Carga radial F_ecc", `${fmt(fr.f_ecc_radial_n, 1)} N`],
          ["Capacidad dinámica C", `${Math.round(fr.bearing_c_est_n)} N`],
          ["Vida nominal L10h", fr.bearing_l10h >= 999999 ? "> 1,000,000 h" : `${Math.round(fr.bearing_l10h).toLocaleString()} h`],
          ["RPM entrada", `${fmt(inp.input_rpm, 0)} rpm`],
        ],
      },
      inputShaft: {
        name: `Eje de entrada (Ø${fmt(d.input_shaft_diameter_mm, 1)} mm)`,
        mat: inp.shaft_material?.name || "Acero 4140",
        chk: byId.shaft_in,
        extra: [
          ["Torque de entrada", `${fmt(inp.input_torque_nm, 2)} N·m`],
          ["Potencia entrada", `${fmt(pw.power_in_w, 1)} W`],
          ["Torsión Von Mises", `${fmt(byId.shaft_in?.stress, 1)} MPa`],
          ["Velocidad entrada", `${fmt(inp.input_rpm, 0)} rpm`],
        ],
      },
      eccentric: {
        name: `Levas excéntricas (e=${fmt(d.eccentricity_e_mm, 3)} mm)`,
        mat: inp.shaft_material?.name || "Acero 4140",
        chk: byId.shaft_in,
        extra: [
          ["Excentricidad e / 2e", `${fmt(d.eccentricity_e_mm, 3)} / ${fmt(d.eccentricity_e_mm * 2, 3)} mm`],
          ["Carga radial F_ecc", `${fmt(fr.f_ecc_radial_n, 1)} N`],
          ["Torque entrada", `${fmt(inp.input_torque_nm, 2)} N·m`],
          ["Ø Leva exterior", `Ø${fmt(d.eccentric_bearing_id_mm, 2)} mm`],
        ],
      },
      outputCarrier: {
        name: `Plato y eje de salida (P=${fmt(d.output_carrier_thickness_mm, 1)} · Ø${fmt(d.output_shaft_diameter_mm, 1)} mm)`,
        mat: inp.shaft_material?.name || "Acero 4140",
        chk: (byId.shaft_out?.fs ?? 99) < (byId.carrier_bearing?.fs ?? 99) ? byId.shaft_out : byId.carrier_bearing,
        extra: [
          ["Torque salida", `${fmt(pw.output_torque_nm, 2)} N·m`],
          ["Torsión eje salida", `${fmt(byId.shaft_out?.stress, 1)} MPa (FS ${fmt(byId.shaft_out?.fs, 1)})`],
          ["Aplastamiento plato", `${fmt(byId.carrier_bearing?.stress, 1)} MPa (FS ${fmt(byId.carrier_bearing?.fs, 1)})`],
          ["RPM salida", `${fmt(pw.output_rpm, 1)} rpm`],
        ],
      },
      housing: {
        name: `Carcasa principal (Ø${fmt(d.housing_outer_radius_mm * 2, 1)} × ${fmt(d.total_housing_width_mm, 1)} mm)`,
        mat: "Aluminio 6061-T6 / Acero 1045",
        chk: byId.hertz_ring,
        extra: [
          ["Espesor pared radial", `${fmt(d.housing_wall_mm, 1)} mm`],
          ["Fuerza reacción pin", `${fmt(fr.f_ring_max_n, 1)} N`],
          ["Pérdidas térmicas", `${fmt(pw.power_loss_w, 1)} W`],
          ["Eficiencia global η", `${fmt(pw.efficiency_pct, 1)} %`],
        ],
      },
    };

    const info = infoMap[partKey] || infoMap.outputPins;
    const chk = info.chk || { stress: 0, limit: 1, unit: "MPa", fs: 99, status: "ok" };
    const utilPct = chk.limit > 0 ? Math.min(100, (chk.stress / chk.limit) * 100) : 0;

    host.innerHTML = `
      <div class="probe-part-head">
        <div>
          <div class="probe-part-name">${info.name}</div>
          <div class="probe-part-mat">Material: ${info.mat}</div>
        </div>
        <span class="sim-fs-pill ${chk.status} mono">FS ${chk.fs >= 99 ? ">99" : fmt(chk.fs, 2)}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:3px;">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;">
          <span style="color:var(--text-muted);">Utilización estructural</span>
          <strong class="mono">${fmt(utilPct, 1)}% (${fmt(chk.stress, 1)} / ${fmt(chk.limit, 0)} ${chk.unit})</strong>
        </div>
        <div class="sim-bar-bg"><div class="sim-bar-fill ${chk.status}" style="width:${utilPct.toFixed(1)}%"></div></div>
      </div>
      <div class="probe-kv-grid mono">
        ${info.extra.map(([k, v]) => `<div class="probe-kv"><span>${k}</span><strong>${v}</strong></div>`).join("")}
      </div>`;
  }

  function openSimulationModal() {
    if (!state.params || !state.dims) return;
    $("simRpm").value = String(state.params.input_rpm ?? 1000);
    $("simTorque").value = String(state.params.input_torque_nm ?? 2);
    const modeLabel = state.dims.output_mode === "housing" ? "Salida carcasa" : "Salida flecha";
    $("simSubhead").textContent = `i_ef=${state.dims.effective_ratio}:1 (${modeLabel}) · ${state.dims.disc_count} disco(s) t=${fmt(state.dims.disc_thickness_mm, 1)} mm · Rp=${fmt(state.dims.pitch_radius_Rp_mm, 1)} mm · Rr=${fmt(state.dims.pin_radius_Rr_mm, 2)} mm`;
    $("simBackdrop").classList.remove("hidden");
    ensureSim3D();
    executeSimulation();
  }

  function renderBarChart(svgId, values, prefix, colorVar, fixedMax = null) {
    const svg = $(svgId);
    if (!svg) return;
    svg.innerHTML = "";
    const W = 420, H = 132, padL = 38, padR = 12, padT = 14, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxV = Math.max(1, fixedMax || 0, ...values), n = Math.max(1, values.length);
    [0, 0.5, 1].forEach((f) => {
      const y = padT + plotH * (1 - f);
      el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "var(--border)", "stroke-width": 1, "stroke-dasharray": f > 0 ? "3 3" : "" }, svg);
      el("text", { x: padL - 5, y: y + 3.5, "text-anchor": "end", fill: "var(--text-dim)", "font-size": 9.5, class: "svg-dim-text" }, svg).textContent = (maxV * f).toFixed(maxV >= 100 ? 0 : 1);
    });
    const slotW = plotW / n, barW = Math.max(4, Math.min(28, slotW * 0.68));
    values.forEach((v, i) => {
      const h = (v / maxV) * plotH;
      const x = padL + i * slotW + (slotW - barW) * 0.5, y = padT + plotH - h;
      el("rect", { x, y, width: barW, height: Math.max(1, h), rx: 2, fill: v > 0 ? `var(${colorVar})` : "var(--bg-elevated)", "fill-opacity": v > 0 ? 0.85 : 0.45 }, svg);
      el("text", { x: x + barW * 0.5, y: H - 8, "text-anchor": "middle", fill: "var(--text-muted)", "font-size": 9, class: "svg-dim-text" }, svg).textContent = `${prefix}${i + 1}`;
      if (v >= maxV * 0.85 && v > 0) {
        el("text", { x: x + barW * 0.5, y: Math.max(10, y - 3), "text-anchor": "middle", fill: "var(--text)", "font-size": 8.5, class: "svg-dim-text" }, svg).textContent = v.toFixed(0);
      }
    });
  }

  async function executeSimulation() {
    if (!hasBridge() || !state.params) return;
    const rpm = Math.max(0, parseFloat($("simRpm").value) || 0);
    const torque = Math.max(0, parseFloat($("simTorque").value) || 0);
    const targetFs = Math.max(1.0, parseFloat($("simTargetFs").value) || 1.5);
    state.params.input_rpm = rpm;
    state.params.input_torque_nm = torque;
    syncDisplayedValues();

    const res = await window.pywebview.api.simulate_design({
      params: state.params,
      input_rpm: rpm,
      input_torque_nm: torque,
      disc_material: $("simMatDisc").value || "steel_4140",
      pin_material: $("simMatPin").value || "steel_52100",
      shaft_material: $("simMatShaft").value || "steel_4140",
      target_fs: targetFs,
    });
    if (!res || !res.ok) {
      showToast("Error en simulación: " + ((res && res.error) || "desconocido"), "err");
      return;
    }

    const vBox = $("simVerdict");
    vBox.className = `sim-verdict ${res.verdict}`;
    vBox.innerHTML = `
      <div class="sim-verdict-main">
        <span class="sim-verdict-badge">${res.verdict_label}</span>
        <span class="sim-verdict-fs mono">FS mínimo: ${fmt(res.min_fs, 2)} (objetivo ≥ ${fmt(res.target_fs, 1)})</span>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);">Punto crítico: <strong style="color:var(--text);">${res.bottleneck}</strong></div>`;

    const pw = res.power, fr = res.forces, dy = res.dynamics;
    $("simKpis").innerHTML = [
      { label: "Potencia ent. / sal.", val: `${fmt(pw.power_in_w, 1)} / ${fmt(pw.power_out_w, 1)} W`, sub: `Pérdidas: ${fmt(pw.power_loss_w, 1)} W` },
      { label: "Eficiencia estimada (η)", val: `${fmt(pw.efficiency_pct, 1)} %`, sub: `Par sal.: ${fmt(pw.output_torque_nm, 2)} N·m` },
      { label: "RPM salida / i efectivo", val: `${fmt(pw.output_rpm, 1)} rpm`, sub: `i_ef = ${res.inputs.effective_ratio}:1 · ${fmt(pw.torque_per_disc_nm, 2)} N·m/d` },
      { label: "Vida rod. excéntrico (L10h)", val: fr.bearing_l10h >= 999999 ? "> 1,000,000 h" : `${Math.round(fr.bearing_l10h).toLocaleString()} h`, sub: `C est. ${Math.round(fr.bearing_c_est_n)} N · F_rad ${fmt(fr.f_ecc_radial_n, 0)} N`, cls: fr.bearing_l10h < 1000 ? "err" : fr.bearing_l10h < 5000 ? "warn" : "" },
      { label: "Fuerza máx. corona / salida", val: `${fmt(fr.f_ring_max_n, 0)} / ${fmt(fr.f_out_max_n, 0)} N`, sub: `Áng. presión máx.: ${fmt(fr.pressure_angle_max_deg, 1)}°`, cls: fr.pressure_angle_max_deg > 50 ? "warn" : "" },
      { label: "Deflexión pin salida", val: `${fmt(fr.defl_pin_out_mm, 4)} mm`, sub: `Holgura perfil: ${fmt(state.dims.profile_clearance_mm, 2)} mm`, cls: fr.defl_pin_out_mm > state.dims.profile_clearance_mm ? "warn" : "" },
      { label: "Desbalanceo / Masa disco", val: `${fmt(dy.unbalance_force_n, 1)} N`, sub: dy.rocking_moment_nm > 0 ? `Cabeceo: ${fmt(dy.rocking_moment_nm, 2)} N·m · ${fmt(dy.disc_mass_g, 0)} g/d` : `Masa: ${fmt(dy.disc_mass_g, 0)} g`, cls: dy.unbalance_force_n > 25 ? "warn" : "" },
      { label: "Deslizamiento / PV / f_mesh", val: `${fmt(dy.slide_vel_out_ms, 2)} m/s`, sub: `PV=${fmt(dy.pv_out_mpa_ms, 1)} MPa·m/s · ${fmt(dy.mesh_freq_hz, 0)} Hz` },
    ].map((k) => `<div class="kpi-card ${k.cls || ""}"><div class="kpi-label">${k.label}</div><div class="kpi-val mono">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`).join("");

    $("simChecks").innerHTML = res.checks.map((c) => {
      const utilPct = Math.min(100, c.limit > 0 ? (c.stress / c.limit) * 100 : 0);
      return `<div class="sim-check-row">
        <div class="sim-check-top">
          <strong>${c.label}</strong>
          <div class="sim-check-vals mono">
            <span>${fmt(c.stress, 1)} / ${fmt(c.limit, 0)} ${c.unit}</span>
            <span class="sim-fs-pill ${c.status}">FS ${c.fs >= 99 ? ">99" : fmt(c.fs, 2)}</span>
          </div>
        </div>
        <div class="sim-bar-bg"><div class="sim-bar-fill ${c.status}" style="width:${utilPct.toFixed(1)}%"></div></div>
      </div>`;
    }).join("");

    renderBarChart("svgChartRing", fr.ring_forces, "P", "--cad-pin-stroke");
    renderBarChart("svgChartOut", fr.out_forces, "S", "--cad-out-stroke");
    $("simRecs").innerHTML = res.recommendations.map((r) => `<li>${r}</li>`).join("");

    state.simData = res;
    ensureSim3D();
    if (state.sim3d && state.sim3d.ok) {
      state.sim3d.setCaeMode(res, state.simMapMode);
    }
    updateSim3DLegend(res);
    updateSimLiveDynamic();
    renderSimProbe(state.simProbePart || "outputPins");
  }

  // ------------------------------------------------------------------
  // Animation & Draggable Splitters
  // ------------------------------------------------------------------
  function getMaxTurnDeg() {
    return state.dims ? Math.max(360, Math.round(360 * state.dims.effective_ratio)) : 3600;
  }

  function updateSimLiveDynamic() {
    const simOpen = $("simBackdrop") && !$("simBackdrop").classList.contains("hidden");
    if (!simOpen || !state.sim3d || !state.sim3d.ok || !state.simData) return;
    state.sim3d.angleDeg = state.angleDeg;
    state.sim3d.render();
    const dyn = state.sim3d.computeDynamicPinLoads(state.angleDeg);
    if (dyn) {
      renderBarChart("svgChartRing", dyn.ringForces, "P", "--cad-pin-stroke", dyn.ringScaleMax);
      renderBarChart("svgChartOut", dyn.outForces, "S", "--cad-out-stroke", dyn.outScaleMax);
    }
  }

  function setAngle(newDeg, skipInputId = null) {
    const val = Number.isFinite(Number(newDeg)) ? Number(newDeg) : 0;
    state.angleDeg = val;
    const maxDeg = getMaxTurnDeg();
    const sliderVal = Math.max(0, Math.min(maxDeg, val));
    if ($("angleSlider") && skipInputId !== "angleSlider") $("angleSlider").value = String(Math.round(sliderVal));
    if ($("angleInput") && skipInputId !== "angleInput") $("angleInput").value = String(Math.round(val * 10) / 10);
    if ($("angleTurnsInfo")) $("angleTurnsInfo").textContent = `${(val / 360).toFixed(2)} rev`;
    if ($("simAngleSlider") && skipInputId !== "simAngleSlider") $("simAngleSlider").value = String(Math.round(sliderVal));
    if ($("simAngleInput") && skipInputId !== "simAngleInput") $("simAngleInput").value = String(Math.round(val * 10) / 10);
    document.querySelectorAll("[data-sim-angle]").forEach((b) => {
      b.classList.toggle("on", Math.abs(Number(b.dataset.simAngle) - val) < 0.5);
    });
    renderViews();
    updateSimLiveDynamic();
  }

  function togglePlay() {
    state.playing = !state.playing;
    $("playIcon").innerHTML = state.playing
      ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
      : '<polygon points="6 4 20 12 6 20 6 4"/>';
    if ($("btnSimPlay")) $("btnSimPlay").textContent = state.playing ? "⏸ Pausar" : "▶ Animar";
    if (state.playing) {
      state.lastFrameTime = performance.now();
      const tick = (now) => {
        if (!state.playing) return;
        const dt = (now - state.lastFrameTime) / 1000;
        state.lastFrameTime = now;
        const maxDeg = getMaxTurnDeg();
        let next = state.angleDeg + dt * 110 * state.speed;
        if (next > maxDeg) next = next % maxDeg;
        setAngle(next);
        state.animRaf = requestAnimationFrame(tick);
      };
      state.animRaf = requestAnimationFrame(tick);
    } else if (state.animRaf) {
      cancelAnimationFrame(state.animRaf);
      state.animRaf = null;
    }
  }

  function bindSplitters() {
    const root = document.documentElement;
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const save = (k, v) => { try { localStorage.setItem("drivecad_" + k, v); } catch { /* ignore */ } };
    const load = (k, cssVar) => { try { const v = localStorage.getItem("drivecad_" + k); if (v) root.style.setProperty(cssVar, v); } catch { /* ignore */ } };
    load("sidebarW", "--sidebar-w");
    load("drawerH", "--drawer-h");
    load("vpColFrac", "--vp-col-frac");
    load("vpRowFrac", "--vp-row-frac");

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
        const move = (mEv) => { onMove(mEv, ctx); renderViews(); };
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

    makeDrag("splitSidebar", false, null, (ev) => {
      const val = `${Math.round(clamp(ev.clientX, 230, Math.min(560, window.innerWidth * 0.45)))}px`;
      root.style.setProperty("--sidebar-w", val);
      save("sidebarW", val);
    });
    makeDrag("splitDrawer", true, null, (ev) => {
      const val = `${Math.round(clamp(window.innerHeight - 25 - ev.clientY, 72, Math.min(460, window.innerHeight * 0.56)))}px`;
      root.style.setProperty("--drawer-h", val);
      save("drawerH", val);
    });
    makeDrag("splitVpCol", false, () => $("viewportsGrid").getBoundingClientRect(), (ev, r) => {
      const val = `${clamp(((ev.clientX - r.left) / Math.max(1, r.width)) * 100, 22, 78).toFixed(1)}%`;
      root.style.setProperty("--vp-col-frac", val);
      save("vpColFrac", val);
    });
    makeDrag("splitVpRow", true, () => $("viewportsGrid").getBoundingClientRect(), (ev, r) => {
      const val = `${clamp(((ev.clientY - r.top) / Math.max(1, r.height)) * 100, 22, 78).toFixed(1)}%`;
      root.style.setProperty("--vp-row-frac", val);
      save("vpRowFrac", val);
    });
  }

  // ------------------------------------------------------------------
  // Event Wiring
  // ------------------------------------------------------------------
  function openDrawerTab(name) {
    $("mainArea").classList.remove("drawer-collapsed");
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
  }

  function wireEvents() {
    $("btnToggleSidebar").addEventListener("click", () => {
      $("workspace").classList.toggle("sidebar-collapsed");
      setTimeout(fitAllViews, 60);
    });
    $("btnToggleDrawer").addEventListener("click", () => {
      $("mainArea").classList.toggle("drawer-collapsed");
      setTimeout(fitAllViews, 40);
    });

    // Undo / Redo
    $("btnUndo").addEventListener("click", () => stepHistory(-1));
    $("btnRedo").addEventListener("click", () => stepHistory(1));

    // Module Hub
    $("btnModuleHub").addEventListener("click", () => {
      renderModuleHub();
      $("moduleHubBackdrop").classList.remove("hidden");
    });
    $("btnCloseHub").addEventListener("click", () => $("moduleHubBackdrop").classList.add("hidden"));
    $("moduleHubBackdrop").addEventListener("click", (ev) => {
      if (ev.target === $("moduleHubBackdrop")) $("moduleHubBackdrop").classList.add("hidden");
    });

    // Leader Note Prompt Modal
    const closeNoteModal = () => {
      $("notePromptBackdrop").classList.add("hidden");
      state.pendingNoteCallback = null;
    };
    $("btnCancelNote").addEventListener("click", closeNoteModal);
    $("btnCancelNote2").addEventListener("click", closeNoteModal);
    document.querySelectorAll("[data-quick-note]").forEach((b) => {
      b.addEventListener("click", () => { $("noteInputText").value = b.dataset.quickNote; });
    });
    $("btnConfirmNote").addEventListener("click", () => {
      const txt = $("noteInputText").value.trim();
      const cb = state.pendingNoteCallback;
      closeNoteModal();
      if (cb && txt) cb(txt);
    });

    // Ribbon & Browser Tabs
    document.querySelectorAll("[data-ribbon-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.ribbonTab;
        document.querySelectorAll("[data-ribbon-tab]").forEach((b) => b.classList.toggle("active", b.dataset.ribbonTab === t));
        document.querySelectorAll("[data-ribbon-pane]").forEach((p) => p.classList.toggle("active", p.dataset.ribbonPane === t));
      });
    });
    document.querySelectorAll("[data-browser-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.browserTab;
        document.querySelectorAll("[data-browser-tab]").forEach((b) => b.classList.toggle("active", b.dataset.browserTab === t));
        $("browserPaneTree").classList.toggle("hidden", t !== "tree");
        $("browserPaneParams").classList.toggle("hidden", t !== "params");
        $("browserPaneFx").classList.toggle("hidden", t !== "fx");
        if (t === "fx") renderFxTable();
      });
    });
    if ($("fxFilterInput")) $("fxFilterInput").addEventListener("input", renderFxTable);

    // Design Accelerators
    $("btnAutoOptimize").addEventListener("click", () => {
      if (!state.params) return;
      state.params.pin_radius_Rr_mm = null;
      state.params.output_pitch_radius_mm = null;
      syncDisplayedValues();
      requestCompute(true);
      showToast("Rr y Rsal equilibrados automáticamente");
    });
    $("btnFlipArrangement").addEventListener("click", () => {
      if (!state.params) return;
      state.params.output_mode = state.params.output_mode === "housing" ? "shaft" : "housing";
      syncDisplayedValues();
      requestCompute(true);
      showToast(state.params.output_mode === "housing" ? "Arreglo: Salida por carcasa (discos fijos)" : "Arreglo: Salida por flecha (carcasa fija)");
    });

    // 2D CAD Tools & AutoCAD Status Toggles
    document.querySelectorAll("[data-cad-tool]").forEach((btn) => {
      btn.addEventListener("click", () => activateCadTool(btn.dataset.cadTool));
    });
    document.querySelectorAll('[data-vp-tool="zoom_win"]').forEach((btn) => {
      btn.addEventListener("click", () => activateCadTool("zoom_win"));
    });
    document.querySelectorAll("[data-max-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.maxView;
        setLayout(state.layout === target ? state.prevMultiLayout : target);
      });
    });

    const toggleGrid = () => {
      state.cad2d.grid = !state.cad2d.grid;
      $("stGrid").classList.toggle("on", state.cad2d.grid);
      renderViews();
    };
    const toggleOrtho = () => {
      state.cad2d.ortho = !state.cad2d.ortho;
      $("stOrtho").classList.toggle("on", state.cad2d.ortho);
      showToast(state.cad2d.ortho ? "ORTHO activado (F8)" : "ORTHO desactivado");
    };
    const toggleLwt = () => {
      state.cad2d.lwt = !state.cad2d.lwt;
      $("stLwt").classList.toggle("on", state.cad2d.lwt);
      renderViews();
    };
    const toggleContact = () => {
      state.cad2d.showContact = !state.cad2d.showContact;
      $("stContact").classList.toggle("on", state.cad2d.showContact);
      $("btnMeshContact").classList.toggle("on", state.cad2d.showContact);
      renderViews();
    };
    $("stGrid").addEventListener("click", toggleGrid);
    $("stOrtho").addEventListener("click", toggleOrtho);
    $("stLwt").addEventListener("click", toggleLwt);
    $("stContact").addEventListener("click", toggleContact);
    $("btnMeshContact").addEventListener("click", toggleContact);

    const syncSnapBtns = () => {
      $("btnSnap").classList.toggle("on", state.cad2d.snap);
      $("btnSnapArrow").classList.toggle("on", state.cad2d.snap);
    };
    const toggleOsnap = () => {
      state.cad2d.snap = !state.cad2d.snap;
      syncSnapBtns();
      showToast(state.cad2d.snap ? "OSNAP activado (F3)" : "OSNAP desactivado");
    };
    $("btnSnap").addEventListener("click", toggleOsnap);
    $("btnSnapArrow").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const menu = $("snapMenu");
      const open = menu.classList.contains("hidden");
      closeCadContextMenu();
      if (!open) { menu.classList.add("hidden"); return; }
      const rect = $("snapSplit").getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 208, rect.left - 60))}px`;
      menu.style.top = `${Math.max(8, rect.top - 224)}px`;
      menu.classList.remove("hidden");
    });
    $("snapMenu").addEventListener("click", (ev) => ev.stopPropagation());
    document.querySelectorAll("[data-osnap]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.cad2d.osnap[cb.dataset.osnap] = cb.checked;
        if (cb.checked && !state.cad2d.snap) { state.cad2d.snap = true; syncSnapBtns(); }
      });
    });
    $("btnSnapAll").addEventListener("click", () => {
      Object.keys(state.cad2d.osnap).forEach((k) => { state.cad2d.osnap[k] = true; });
      document.querySelectorAll("[data-osnap]").forEach((cb) => { cb.checked = true; });
      state.cad2d.snap = true;
      syncSnapBtns();
    });
    $("btnSnapNone").addEventListener("click", () => {
      Object.keys(state.cad2d.osnap).forEach((k) => { state.cad2d.osnap[k] = false; });
      document.querySelectorAll("[data-osnap]").forEach((cb) => { cb.checked = false; });
    });
    document.addEventListener("click", () => { $("snapMenu").classList.add("hidden"); closeCadContextMenu(); });
    window.addEventListener("blur", closeCadContextMenu);

    $("btnClearUser2D").addEventListener("click", () => state.cad2d.clearAll());
    $("btnClearMeasuresPanel").addEventListener("click", () => state.cad2d.clearAll());

    // Theme, Wizard, Presets, Layout, 3D Visual Style
    $("btnTheme").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", state.theme);
      renderViews();
    });
    $("btnOpenWizard").addEventListener("click", () => openWizard(1));
    $("wizSkip").addEventListener("click", closeWizard);
    $("wizBack").addEventListener("click", () => { if (state.wizStep > 1) renderWizardStep(state.wizStep - 1); });
    $("wizNext").addEventListener("click", () => { if (state.wizStep < 3) renderWizardStep(state.wizStep + 1); else closeWizard(); });
    document.querySelectorAll(".wiz-step-ind").forEach((b) => b.addEventListener("click", () => renderWizardStep(Number(b.dataset.wizStep))));
    $("presetSelect").addEventListener("change", (ev) => applyPreset(ev.target.value));

    document.querySelectorAll("[data-layout]").forEach((b) => b.addEventListener("click", () => setLayout(b.dataset.layout)));
    document.querySelectorAll("[data-stage]").forEach((b) => b.addEventListener("click", () => setStage(Number(b.dataset.stage))));
    document.querySelectorAll("[data-layer]").forEach((b) => {
      b.addEventListener("click", () => setGlobalVis(b.dataset.layer, !isVisibleIn(b.dataset.layer)));
    });
    document.querySelectorAll("[data-vstyle]").forEach((b) => {
      b.addEventListener("click", () => {
        const st = b.dataset.vstyle;
        document.querySelectorAll("[data-vstyle]").forEach((x) => x.classList.toggle("on", x.dataset.vstyle === st));
        if (state.iso3d) {
          state.iso3d.visualStyle = st;
          updateIsoStyleBadge();
          state.iso3d.render();
        }
      });
    });

    $("btnShowAllAll").addEventListener("click", showAllEverywhere);
    $("btnModelShowAll").addEventListener("click", showAllEverywhere);
    $("btnModelCutHousing").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.entries(state.iso3d.parts).forEach(([k, p]) => { p.cut = k === "housing" || k === "bearings"; });
      if (state.iso3d.globalCutType === 0) {
        state.iso3d.globalCutType = 1;
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
      }
      syncTreeAndLayersUI();
      updateIsoStyleBadge();
      state.iso3d.render();
    });
    if ($("btnModelCutAll")) $("btnModelCutAll").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => { p.cut = true; });
      if (state.iso3d.globalCutType === 0) {
        state.iso3d.globalCutType = 1;
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === 1));
      }
      syncTreeAndLayersUI();
      updateIsoStyleBadge();
      state.iso3d.render();
    });
    if ($("btnModelCutNone")) $("btnModelCutNone").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => { p.cut = false; });
      syncTreeAndLayersUI();
      updateIsoStyleBadge();
      state.iso3d.render();
    });

    // Zoom & Animation
    document.querySelectorAll("[data-zoom-view]").forEach((b) => {
      b.addEventListener("click", () => {
        const v = b.dataset.zoomView, dir = b.dataset.zoomDir;
        if (dir === "fit") fitView(v);
        else {
          state.cam[v].zoom = Math.max(0.30, Math.min(28, state.cam[v].zoom * (dir === "in" ? 1.25 : 0.8)));
          renderViews();
        }
      });
    });
    $("btnFitAll").addEventListener("click", fitAllViews);
    $("btnPlay").addEventListener("click", togglePlay);
    $("angleSlider").addEventListener("input", (ev) => setAngle(Number(ev.target.value), "angleSlider"));
    if ($("angleInput")) {
      $("angleInput").addEventListener("input", (ev) => {
        const v = parseFloat(ev.target.value);
        if (Number.isFinite(v)) setAngle(v, "angleInput");
      });
    }
    const syncSpeedUI = () => {
      $("btnSpeed").textContent = `${state.speed}×`;
      if ($("simSpeedSelect")) $("simSpeedSelect").value = String(state.speed);
    };
    syncSpeedUI();
    $("btnSpeed").addEventListener("click", () => {
      state.speed = state.speeds[(state.speeds.indexOf(state.speed) + 1) % state.speeds.length];
      syncSpeedUI();
    });
    if ($("simSpeedSelect")) {
      $("simSpeedSelect").addEventListener("change", (ev) => {
        const v = parseFloat(ev.target.value);
        if (Number.isFinite(v) && v > 0) {
          state.speed = v;
          syncSpeedUI();
        }
      });
    }

    // Drawer Tabs & Quick Jumps
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => openDrawerTab(b.dataset.tab)));
    $("topStatusPill").addEventListener("click", () => openDrawerTab("diagnostics"));
    $("btnRibbonBom").addEventListener("click", () => openDrawerTab("bom"));
    $("btnGoBom").addEventListener("click", () => openDrawerTab("bom"));
    $("btnGoEquations").addEventListener("click", () => openDrawerTab("equations"));
    $("btnGoAssembly").addEventListener("click", () => openDrawerTab("assembly"));
    if ($("btnGoTitleblock")) $("btnGoTitleblock").addEventListener("click", () => openDrawerTab("titleblock"));
    $("btnCopyBom").addEventListener("click", copyBomCsv);

    // Simulation Modal
    $("btnQuickSim").addEventListener("click", openSimulationModal);
    $("btnRibbonSim").addEventListener("click", openSimulationModal);
    $("btnCloseSim").addEventListener("click", () => $("simBackdrop").classList.add("hidden"));
    $("simBackdrop").addEventListener("click", (ev) => { if (ev.target === $("simBackdrop")) $("simBackdrop").classList.add("hidden"); });
    $("btnRunSim").addEventListener("click", executeSimulation);
    ["simMatDisc", "simMatPin", "simMatShaft"].forEach((id) => $(id).addEventListener("change", executeSimulation));
    document.querySelectorAll("[data-cae-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.simMapMode = btn.dataset.caeMode;
        document.querySelectorAll("[data-cae-mode]").forEach((b) => b.classList.toggle("on", b.dataset.caeMode === state.simMapMode));
        if (state.sim3d && state.simData) state.sim3d.setCaeMode(state.simData, state.simMapMode);
        updateSim3DLegend(state.simData);
      });
    });
    document.querySelectorAll("[data-probe-part]").forEach((btn) => {
      btn.addEventListener("click", () => renderSimProbe(btn.dataset.probePart));
    });
    $("btnSimHousing").addEventListener("click", () => {
      if (!state.sim3d) return;
      state.sim3d.parts.housing.visible = !state.sim3d.parts.housing.visible;
      $("btnSimHousing").classList.toggle("on", state.sim3d.parts.housing.visible);
      state.sim3d.render();
    });
    $("btnSimCut").addEventListener("click", () => {
      if (!state.sim3d) return;
      state.sim3d.globalCutType = state.sim3d.globalCutType === 1 ? 0 : 1;
      $("btnSimCut").classList.toggle("on", state.sim3d.globalCutType === 1);
      state.sim3d.render();
    });
    $("simExplodeSlider").addEventListener("input", (ev) => {
      if (!state.sim3d) return;
      state.sim3d.explode = Number(ev.target.value) / 100;
      state.sim3d.render();
    });
    $("btnSimPlay").addEventListener("click", togglePlay);
    $("simAngleSlider").addEventListener("input", (ev) => setAngle(Number(ev.target.value), "simAngleSlider"));
    $("simAngleInput").addEventListener("input", (ev) => {
      const v = parseFloat(ev.target.value);
      if (Number.isFinite(v)) setAngle(v, "simAngleInput");
    });
    document.querySelectorAll("[data-sim-angle]").forEach((btn) => {
      btn.addEventListener("click", () => setAngle(Number(btn.dataset.simAngle)));
    });
    document.querySelectorAll("[data-sim-step]").forEach((btn) => {
      btn.addEventListener("click", () => setAngle(state.angleDeg + Number(btn.dataset.simStep)));
    });
    $("btnSimStep90").addEventListener("click", () => setAngle(state.angleDeg + 90));

    // Equations & Exports (DXF, XYZ, CSV, SVG, JSON)
    $("btnCopyReadable").addEventListener("click", async () => {
      if (state.equations) { await window.pywebview.api.copy_text(state.equations.readable); showToast("Ecuaciones copiadas"); }
    });
    $("osFormatSelect").addEventListener("change", renderOnshapeBox);
    $("btnCopyOnshape").addEventListener("click", async () => {
      const s = getSelectedOnshape();
      if (s) { await window.pywebview.api.copy_text(`Min parameter: ${s.min} | Max parameter: ${s.max}\nX = ${s.x}\nY = ${s.y}\nZ = ${s.z}`); showToast("Bloque Onshape copiado"); }
    });
    $("btnCopyOsX").addEventListener("click", async () => { const s = getSelectedOnshape(); if (s) { await window.pywebview.api.copy_text(s.x); showToast("X copiada"); } });
    $("btnCopyOsY").addEventListener("click", async () => { const s = getSelectedOnshape(); if (s) { await window.pywebview.api.copy_text(s.y); showToast("Y copiada"); } });
    $("btnCopyOsZ").addEventListener("click", async () => { const s = getSelectedOnshape(); if (s) { await window.pywebview.api.copy_text(s.z); showToast(`Z (${s.z}) copiada`); } });

    const dd = $("dxfDropdown");
    $("btnDxfMenu").addEventListener("click", (ev) => { ev.stopPropagation(); dd.classList.toggle("open"); });
    document.addEventListener("click", () => dd.classList.remove("open"));

    document.querySelectorAll("[data-dxf-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        dd.classList.remove("open");
        const res = await window.pywebview.api.export_dxf_dialog(state.params, btn.dataset.dxfMode);
        if (res.ok) showToast(`DXF exportado: ${res.path}`);
        else if (!res.cancelled) showToast("Error DXF: " + res.error, "err");
      });
    });
    document.querySelectorAll("[data-xyz-fmt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        dd.classList.remove("open");
        const res = await window.pywebview.api.export_xyz_dialog(state.params, btn.dataset.xyzFmt);
        if (res.ok) showToast(`Coordenadas XYZ guardadas (${res.points} pts): ${res.path}`);
        else if (!res.cancelled) showToast("Error XYZ: " + res.error, "err");
      });
    });
    $("btnExportSvg").addEventListener("click", async () => {
      if (!state.dims) return;
      const res = await window.pywebview.api.export_svg_dialog(buildExportSvgSheet(), state.dims.ratio);
      if (res.ok) showToast(`Lámina SVG guardada: ${res.path}`);
      else if (!res.cancelled) showToast("Error SVG: " + res.error, "err");
    });
    $("btnSaveJson").addEventListener("click", async () => {
      const res = await window.pywebview.api.save_project_dialog(state.params);
      if (res.ok) showToast(`Proyecto guardado: ${res.path}`);
      else if (!res.cancelled) showToast("Error al guardar: " + res.error, "err");
    });
    $("btnLoadJson").addEventListener("click", async () => {
      const res = await window.pywebview.api.load_project_dialog();
      if (res.ok) {
        state.params = res.params;
        state.dims = res.dims;
        state.profile = res.profile;
        state.bom = res.bom || null;
        state.equations = res.equations;
        recordHistorySnapshot(false);
        syncDisplayedValues();
        updateAllUI();
        fitAllViews();
        showToast(`Proyecto cargado: ${res.path}`);
      } else if (!res.cancelled) {
        showToast("Error al abrir: " + res.error, "err");
      }
    });

    // 3D Controls & ViewCube
    document.querySelectorAll("[data-iso-preset]").forEach((b) => {
      b.addEventListener("click", () => { if (state.iso3d) state.iso3d.resetView(b.dataset.isoPreset); });
    });
    document.querySelectorAll("[data-cut-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = Number(btn.dataset.cutType);
        document.querySelectorAll("[data-cut-type]").forEach((b) => b.classList.toggle("on", Number(b.dataset.cutType) === t));
        if (state.iso3d) {
          state.iso3d.globalCutType = t;
          updateIsoStyleBadge();
          state.iso3d.render();
        }
      });
    });
    $("isoExplodeSlider").addEventListener("input", (ev) => {
      const val = Number(ev.target.value);
      $("isoExplodeVal").textContent = `${val}%`;
      if (state.iso3d) { state.iso3d.explode = val / 100; state.iso3d.render(); }
    });

    bindViewport2D("front", $("svgFront"));
    bindViewport2D("side", $("svgSide"));
    window.addEventListener("resize", renderViews);
    bindSplitters();

    // Professional CAD Keyboard Shortcuts (AutoCAD / Inventor / SolidWorks)
    window.addEventListener("keydown", (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (ev.key === "Enter" && ev.target.id === "noteInputText") $("btnConfirmNote").click();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === "z" || ev.key === "Z")) {
        ev.preventDefault();
        stepHistory(ev.shiftKey ? 1 : -1);
      } else if ((ev.ctrlKey || ev.metaKey) && (ev.key === "y" || ev.key === "Y")) {
        ev.preventDefault();
        stepHistory(1);
      } else if ((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")) {
        ev.preventDefault();
        $("btnSaveJson").click();
      } else if (ev.key === "F3") {
        ev.preventDefault();
        toggleOsnap();
      } else if (ev.key === "F7") {
        ev.preventDefault();
        toggleGrid();
      } else if (ev.key === "F8") {
        ev.preventDefault();
        toggleOrtho();
      } else if (ev.code === "Space") {
        ev.preventDefault();
        togglePlay();
      } else if (ev.key === "f" || ev.key === "F") {
        fitAllViews();
      } else if (ev.key === "w" || ev.key === "W") {
        activateCadTool("zoom_win");
      } else if (ev.key === "d" || ev.key === "D") {
        setGlobalVis("dims", !isVisibleIn("dims"));
      } else if (ev.key === "t" || ev.key === "T") {
        $("btnTheme").click();
      } else if (ev.key === "Escape") {
        closeCadContextMenu();
        if (state.cad2d.tool !== "select") activateCadTool("select");
        else if (state.selectedElem) selectElement(null);
      }
    });
  }

  // ------------------------------------------------------------------
  // Bootstrap
  // ------------------------------------------------------------------
  async function initApp() {
    state.cad2d = new window.Cad2DEngine({
      getSnapPoints,
      addDimLabel,
      drawLinearDimH,
      drawLinearDimV,
      drawLeaderCallout,
      onZoomRect: zoomToRect,
      onRequestNoteText: (cb) => {
        state.pendingNoteCallback = cb;
        $("notePromptBackdrop").classList.remove("hidden");
        setTimeout(() => $("noteInputText").focus(), 40);
      },
      onToast: showToast,
      onChanged: () => {
        renderAnnotationsList();
        if (state.cad2d.items.length > 0 && state.cad2d.tool !== "select") {
          openDrawerTab("annotations");
        }
        renderViews();
      },
    });

    buildSidebar();
    buildModelTree();
    wireEvents();

    if (window.Iso3DViewer && $("canvasIso3D")) {
      state.iso3d = new window.Iso3DViewer($("canvasIso3D"));
      if (state.iso3d.ok) {
        state.iso3d.onSelectPart = (k3) => selectElement(k3 ? (PART_3D_TO_2D[k3] || null) : null);
        state.iso3d.onContextMenu = (k3, cx, cy) => {
          const k2 = k3 ? (PART_3D_TO_2D[k3] || null) : null;
          if (k2) selectElement(k2);
          openCadContextMenu(k2, cx, cy, "iso");
        };
        state.iso3d.onCameraChange = (yaw, pitch) => renderTriad3D(yaw, pitch);
        renderTriad3D(state.iso3d.yaw, state.iso3d.pitch);
        updateIsoStyleBadge();
      }
    }

    const data = await window.pywebview.api.get_presets();
    state.presets = data.presets;
    state.activePreset = data.default_key;
    state.transmissions = data.transmissions || [];
    state.activeTransmission = data.active_transmission || "cycloidal";

    const sel = $("presetSelect");
    sel.innerHTML = Object.entries(state.presets)
      .map(([k, p]) => `<option value="${k}">${p.label}</option>`)
      .join("");
    sel.value = state.activePreset;

    state.params = data.initial.params;
    state.dims = data.initial.dims;
    state.profile = data.initial.profile;
    state.bom = data.initial.bom || null;
    state.equations = data.initial.equations;
    recordHistorySnapshot(false);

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

    renderContextualProps();
    renderAnnotationsList();
    syncDisplayedValues();
    updateAllUI();
    fitAllViews();
  }

  window.addEventListener("pywebviewready", initApp);
})();

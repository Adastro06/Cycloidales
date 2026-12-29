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
    angleDeg: 0,
    playing: false,
    speed: 1,
    speeds: [0.5, 1, 2],
    wizStep: 1,
    wizOpen: true,
    cam: {
      front: { cx: 0, cy: 0, zoom: 1, userMoved: false },
      side: { cx: 0, cy: 0, zoom: 1, userMoved: false },
    },
    pendingCompute: false,
    computeTimer: null,
    animRaf: null,
    lastFrameTime: 0,
  };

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
    const kpis = [
      { label: "Relación efectiva (i)", val: `${d.effective_ratio}:1`, sub: `${d.output_mode === "housing" ? "Carcasa gira (+)" : "Flecha gira (-)"} · N=${d.lobes_N} / Z=${d.pins_Z}` },
      { label: "Excentricidad (e)", val: `${fmt(d.eccentricity_e_mm, 3)} mm`, sub: `K1 = ${fmt(d.k1_factor, 2)}` },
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
      if (ev.button !== 0) return;
      dragging = true;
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
      if (!dragging) return;
      const cam = state.cam[viewName];
      cam.userMoved = true;
      cam.cx = startCx - (ev.clientX - startX) / lastPxPerMm;
      cam.cy = startCy - (ev.clientY - startY) / lastPxPerMm;
      renderViews();
    });

    svg.addEventListener("pointerup", () => {
      dragging = false;
    });
    svg.addEventListener("dblclick", () => fitView(viewName));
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
    const g = el("g", {}, parent);
    el("rect", { x: x - w * 0.5, y: y - h * 0.5, width: w, height: h, rx: 2.5 * inv, fill: "var(--cad-dim-bg)" }, g);
    const t = el("text", { x, y: y + fs * 0.34, "text-anchor": "middle", fill: color, "font-size": fs, class: "svg-dim-text" }, g);
    t.textContent = text;
  }

  function drawLinearDimH(parent, x1, x2, yObj, yDim, text, inv, labelX = null) {
    const ext = 3.5 * inv;
    const dir = yDim >= yObj ? 1 : -1;
    el("line", { x1, y1: yObj, x2: x1, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv }, parent);
    el("line", { x1: x2, y1: yObj, x2: x2, y2: yDim + dir * ext, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv }, parent);
    el("line", { x1, y1: yDim, x2: x2, y2: yDim, stroke: "var(--cad-dim)", "stroke-width": 1.0 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)" }, parent);
    addDimLabel(parent, labelX !== null ? labelX : (x1 + x2) * 0.5, yDim, text, inv);
  }

  function drawLinearDimV(parent, y1, y2, xObj, xDim, text, inv, labelY = null) {
    const ext = 3.5 * inv;
    const dir = xDim >= xObj ? 1 : -1;
    el("line", { x1: xObj, y1, x2: xDim + dir * ext, y2: y1, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv }, parent);
    el("line", { x1: xObj, y1: y2, x2: xDim + dir * ext, y2, stroke: "var(--cad-dim-muted)", "stroke-width": 0.9 * inv }, parent);
    el("line", { x1: xDim, y1, x2: xDim, y2, stroke: "var(--cad-dim)", "stroke-width": 1.0 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)" }, parent);
    addDimLabel(parent, xDim, labelY !== null ? labelY : (y1 + y2) * 0.5, text, inv);
  }

  function drawLeaderCallout(parent, ax, ay, tx, ty, text, inv, color = "var(--cad-dim)", alignRight = false, fontSizePx = 9.0) {
    const fs = fontSizePx * inv;
    const shoulder = 10 * inv;
    const sx = alignRight ? tx - shoulder : tx + shoulder;
    el("circle", { cx: ax, cy: ay, r: 1.7 * inv, fill: color }, parent);
    el("polyline", {
      points: `${ax},${ay} ${tx},${ty} ${sx},${ty}`,
      fill: "none",
      stroke: color,
      "stroke-width": 0.85 * inv,
    }, parent);
    const w = Math.max(text.length * fs * 0.62 + 6 * inv, 22 * inv);
    const h = fs * 1.40;
    const bx = alignRight ? sx - w - 1.5 * inv : sx + 1.5 * inv;
    const g = el("g", {}, parent);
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
    if (state.layers.housing) {
      const hOuter = d.housing_outer_radius_mm;
      const hInner = d.housing_inner_radius_mm;
      const ringD = `M ${-hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${hOuter} 0 A ${hOuter} ${hOuter} 0 1 0 ${-hOuter} 0 Z M ${-hInner} 0 A ${hInner} ${hInner} 0 1 1 ${hInner} 0 A ${hInner} ${hInner} 0 1 1 ${-hInner} 0 Z`;
      el("path", { d: ringD, fill: "var(--cad-housing-fill)", "fill-rule": "evenodd", stroke: "var(--cad-housing-stroke)", "stroke-width": 1.5 * inv }, svg);
      if (isHousingOut) {
        const mx = (hOuter - 1.5) * Math.cos(ringAng);
        const my = -(hOuter - 1.5) * Math.sin(ringAng);
        el("circle", { cx: mx, cy: my, r: 2.6 * inv, fill: "var(--cad-pin-stroke)", stroke: "var(--bg-canvas)", "stroke-width": 0.9 * inv }, svg);
      }
    }

    // Centerlines & pitch circle
    if (state.layers.axes) {
      const ext = d.housing_outer_radius_mm + 9;
      const dash = `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`;
      el("line", { x1: -ext, y1: 0, x2: ext, y2: 0, stroke: "var(--cad-centerline)", "stroke-width": 0.95 * inv, "stroke-dasharray": dash }, svg);
      el("line", { x1: 0, y1: -ext, x2: 0, y2: ext, stroke: "var(--cad-centerline)", "stroke-width": 0.95 * inv, "stroke-dasharray": dash }, svg);
      el("circle", { cx: 0, cy: 0, r: d.pitch_radius_Rp_mm, fill: "none", stroke: "var(--cad-pitch)", "stroke-width": 0.95 * inv, "stroke-dasharray": dash }, svg);
    }

    // Stage >= 2: Disc 2 (180° out of phase)
    const pStr = profilePathD(state.profile);
    if (state.stage >= 2 && d.disc_count === 2 && state.layers.disc2) {
      // Exact kinematics for Disc 2 shifted by (-ex, -ey):
      // For any N, rotating by (pi - (theta + pi)/N) or exact phase keeps tangency with all Z pins.
      // Disc 2 center is at (-e cos θ, -e sin θ). Using exact local angle phi2 = (Math.PI - theta) / d.lobes_N ?
      // Wait: check in math: at θ=0, center is (-e, 0). Rotating disc1 by π gives valley at (-Rp+e+Rr) -> shifted (-e) = (-Rp+Rr).
      // That's exact when Z is even; when Z is odd, phase = π + π/Z? We use exact formula from verification:
      // phi2_math = -(theta + pi)/N + pi (equivalent to shifting t -> t + pi/N when N is even).
      // Specifically: disc2_rot_math = Math.PI - (theta + Math.PI) / d.lobes_N + Math.PI / d.lobes_N -> Math.PI - theta/N for even Z,
      // and generally rotating disc1 profile by (theta_2 = theta + pi) -> local rotation = -theta_2 / N = -(theta + pi)/N,
      // WAIT: at t=0, disc valley is at angle 0. Moving eccentric to theta_2=pi requires the valley pointing at pi!
      // Valley points at pi if disc rotation = pi - pi/N? No: valley rotates by phi, so valley points at theta_2 when phi = (N*theta_2)/N...
      // In fact, an N-lobed disc rotated by phi has valleys at phi + 2*pi*m/N. Setting valley at pi = phi + 2*pi*m/N gives phi = pi - 2*pi*m/N.
      // For exact tangency with stationary pins at 2*pi*k/Z when eccentric is at theta + pi:
      //   phi2 = -(theta + pi) / N + pi * 0 (wait, checked directly with Python!).
      // We verify the exact angle in Python after writing this file.
      const disc2DegSvg = (-disc2Phi * 180) / Math.PI;
      const g2 = el("g", { transform: `translate(${-ex}, ${-ey}) rotate(${disc2DegSvg})` }, svg);
      el("path", {
        d: pStr,
        fill: "var(--cad-disc2-fill)",
        stroke: "var(--cad-disc2-stroke)",
        "stroke-width": 1.3 * inv,
        "stroke-dasharray": `${4.5 * inv} ${2.5 * inv}`,
      }, g2);
      if (state.stage >= 3) {
        for (let m = 0; m < d.output_pin_count; m++) {
          // Desfase +pi/N para alinear los barrenos del Disco 2 con los mismos pines de salida del Disco 1
          const ang = (2 * Math.PI * m) / d.output_pin_count + Math.PI / d.lobes_N;
          el("circle", {
            cx: d.output_pitch_radius_mm * Math.cos(ang),
            cy: -d.output_pitch_radius_mm * Math.sin(ang),
            r: d.output_hole_diameter_mm * 0.5,
            fill: "none",
            stroke: "var(--cad-disc2-stroke)",
            "stroke-width": 0.9 * inv,
            "stroke-dasharray": `${3 * inv} ${2 * inv}`,
          }, g2);
        }
      }
    }

    // Stage >= 2: Disc 1 (with cutouts for bearing & output holes using evenodd fill!)
    if (state.stage >= 2) {
      let disc1D = pStr;
      if (state.stage >= 4) {
        const rb = d.eccentric_bearing_od_mm * 0.5;
        disc1D += ` M ${-rb} 0 A ${rb} ${rb} 0 1 1 ${rb} 0 A ${rb} ${rb} 0 1 1 ${-rb} 0 Z`;
      }
      if (state.stage >= 3) {
        const rh = d.output_hole_diameter_mm * 0.5;
        for (let m = 0; m < d.output_pin_count; m++) {
          const ang = (2 * Math.PI * m) / d.output_pin_count;
          const cx = d.output_pitch_radius_mm * Math.cos(ang);
          const cy = -d.output_pitch_radius_mm * Math.sin(ang);
          disc1D += ` M ${cx - rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx + rh} ${cy} A ${rh} ${rh} 0 1 1 ${cx - rh} ${cy} Z`;
        }
      }

      const g1 = el("g", { transform: `translate(${ex}, ${ey}) rotate(${phiDeg})` }, svg);
      el("path", {
        d: disc1D,
        fill: "var(--cad-disc1-fill)",
        "fill-rule": "evenodd",
        stroke: "var(--cad-disc1-stroke)",
        "stroke-width": 1.65 * inv,
      }, g1);

      if (state.layers.axes && state.stage >= 3) {
        el("circle", {
          cx: 0,
          cy: 0,
          r: d.output_pitch_radius_mm,
          fill: "none",
          stroke: "var(--cad-out-stroke)",
          "stroke-opacity": 0.45,
          "stroke-width": 0.85 * inv,
          "stroke-dasharray": `${4 * inv} ${3 * inv}`,
        }, g1);
      }

      // Eccentric bearing outer/inner rings (rigid ring concentric with Disc 1)
      if (state.stage >= 4) {
        const rb = d.eccentric_bearing_od_mm * 0.5;
        const rCam = d.eccentric_bearing_id_mm * 0.5;
        const brgRingD = `M ${-rb} 0 A ${rb} ${rb} 0 1 0 ${rb} 0 A ${rb} ${rb} 0 1 0 ${-rb} 0 Z M ${-rCam} 0 A ${rCam} ${rCam} 0 1 1 ${rCam} 0 A ${rCam} ${rCam} 0 1 1 ${-rCam} 0 Z`;
        el("path", { d: brgRingD, fill: "var(--cad-bearing-fill)", "fill-rule": "evenodd", stroke: "var(--cad-bearing-stroke)", "stroke-width": 1.2 * inv }, g1);
      }
    }

    // Crown roller pins (Stage >= 1; rotate with housing when output_mode === "housing")
    for (let k = 0; k < d.pins_Z; k++) {
      const ang = (2 * Math.PI * k) / d.pins_Z + ringAng;
      const px = d.pitch_radius_Rp_mm * Math.cos(ang);
      const py = -d.pitch_radius_Rp_mm * Math.sin(ang);
      el("circle", {
        cx: px,
        cy: py,
        r: d.pin_radius_Rr_mm,
        fill: "var(--cad-pin-fill)",
        stroke: "var(--cad-pin-stroke)",
        "stroke-width": 1.35 * inv,
      }, svg);
      if (state.layers.axes) {
        const cr = Math.min(d.pin_radius_Rr_mm * 0.55, 2.5);
        el("line", { x1: px - cr, y1: py, x2: px + cr, y2: py, stroke: "var(--cad-pin-stroke)", "stroke-width": 0.6 * inv }, svg);
        el("line", { x1: px, y1: py - cr, x2: px, y2: py + cr, stroke: "var(--cad-pin-stroke)", "stroke-width": 0.6 * inv }, svg);
      }
    }

    // Output carrier pins (Stage >= 3)
    if (state.stage >= 3) {
      for (let m = 0; m < d.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / d.output_pin_count + phiOut;
        const px = d.output_pitch_radius_mm * Math.cos(ang);
        const py = -d.output_pitch_radius_mm * Math.sin(ang);
        el("circle", {
          cx: px,
          cy: py,
          r: d.output_pin_diameter_mm * 0.5,
          fill: "var(--cad-out-fill)",
          stroke: "var(--cad-out-stroke)",
          "stroke-width": 1.25 * inv,
        }, svg);
      }
    }

    // Input shaft & solid eccentric cam (Stage >= 4)
    if (state.stage >= 4) {
      const rSh = d.input_shaft_diameter_mm * 0.5;
      const rCam = d.eccentric_bearing_id_mm * 0.5;
      // Leva excéntrica real: círculo exterior en (ex, ey) menos agujero del eje en (0, 0)
      const camD = `M ${ex - rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex + rCam} ${ey} A ${rCam} ${rCam} 0 1 0 ${ex - rCam} ${ey} Z M ${-rSh} 0 A ${rSh} ${rSh} 0 1 1 ${rSh} 0 A ${rSh} ${rSh} 0 1 1 ${-rSh} 0 Z`;
      el("path", { d: camD, fill: "rgba(234, 179, 8, 0.28)", "fill-rule": "evenodd", stroke: "#eab308", "stroke-width": 1.3 * inv }, svg);
      el("circle", { cx: 0, cy: 0, r: rSh, fill: "var(--cad-shaft-fill)", stroke: "var(--cad-shaft-stroke)", "stroke-width": 1.35 * inv }, svg);
      // Eccentricity vector from housing center to disc 1 center
      el("line", { x1: 0, y1: 0, x2: ex, y2: ey, stroke: "var(--cad-bearing-stroke)", "stroke-width": 1.5 * inv }, svg);
      el("circle", { cx: ex, cy: ey, r: 2.0 * inv, fill: "var(--cad-bearing-stroke)" }, svg);
      // Keyway tick on shaft rotating with theta
      el("line", {
        x1: rSh * 0.5 * Math.cos(theta),
        y1: -rSh * 0.5 * Math.sin(theta),
        x2: rSh * Math.cos(theta),
        y2: -rSh * Math.sin(theta),
        stroke: "var(--cad-shaft-stroke)",
        "stroke-width": 1.6 * inv,
      }, svg);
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
    }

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
    const useHatch = state.layers.hatch;

    const drawRect = (x, y, w, h, fill, stroke, strokeW = 1.35, hatchId = null) => {
      el("rect", { x, y, width: w, height: h, fill, stroke, "stroke-width": strokeW * inv }, svg);
      if (useHatch && hatchId) {
        el("rect", { x, y, width: w, height: h, fill: `url(#${hatchId})`, stroke: "none" }, svg);
      }
    };

    // Housing section (top + bottom cylinder, rear wall, front flange)
    if (state.layers.housing) {
      drawRect(0, -rHOut, wTot, rHOut - rHIn, "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.4, "hatchHousing");
      drawRect(0, rHIn, wTot, rHOut - rHIn, "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.4, "hatchHousing");
      // Rear wall with bore for input shaft
      drawRect(0, -rHIn, rearT, rHIn - (rShIn + 0.8), "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.3, "hatchHousing");
      drawRect(0, rShIn + 0.8, rearT, rHIn - (rShIn + 0.8), "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.3, "hatchHousing");
      // Front flange with bore for output shaft
      if (state.stage >= 4) {
        drawRect(flangeX0, -rHIn, flangeT, rHIn - (rShOut + 1.2), "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.3, "hatchHousing");
        drawRect(flangeX0, rShOut + 1.2, flangeT, rHIn - (rShOut + 1.2), "var(--cad-housing-fill)", "var(--cad-housing-stroke)", 1.3, "hatchHousing");
      }
    }

    // Center axis (ISO dash-dot)
    const shInExt = Math.max(12, rShIn * 2.1);
    const shOutExt = Math.max(14, rShOut * 1.9);
    if (state.layers.axes) {
      const dash = `${8 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`;
      el("line", { x1: -shInExt - 5, y1: 0, x2: wTot + shOutExt + 5, y2: 0, stroke: "var(--cad-centerline)", "stroke-width": 0.95 * inv, "stroke-dasharray": dash }, svg);
    }

    // Crown roller pins spanning cavity up to carrier clearance (Stage >= 1)
    const pinX0 = rearT;
    const pinLen = Math.max(1, carrierX0 - clr - pinX0);
    drawRect(pinX0, -(d.pitch_radius_Rp_mm + d.pin_radius_Rr_mm), pinLen, d.pin_diameter_Dr_mm, "var(--cad-pin-fill)", "var(--cad-pin-stroke)", 1.2);
    drawRect(pinX0, d.pitch_radius_Rp_mm - d.pin_radius_Rr_mm, pinLen, d.pin_diameter_Dr_mm, "var(--cad-pin-fill)", "var(--cad-pin-stroke)", 1.2);

    // Input shaft extending through discs (Stage >= 4)
    if (state.stage >= 4) {
      const shaftLen = shInExt + rearT + clr + d.disc_stack_width_mm;
      drawRect(-shInExt, -rShIn, shaftLen, 2 * rShIn, "var(--cad-shaft-fill)", "var(--cad-shaft-stroke)", 1.35);
      // Support bearing hint in rear wall
      el("rect", { x: 1, y: -rShIn - 0.8, width: Math.max(2, rearT - 2), height: rShIn * 2 + 1.6, fill: "none", stroke: "var(--cad-bearing-stroke)", "stroke-width": 0.9 * inv, "stroke-dasharray": `${2.5 * inv} ${2 * inv}` }, svg);
    }

    // Cycloidal Disc 1 (Stage >= 2)
    if (state.stage >= 2) {
      const drawDiscSection = (x0, offsetY, fill, stroke, hatchId, topIsLobe) => {
        const rTop = topIsLobe ? rLobe : rVal;
        const rBot = topIsLobe ? rVal : rLobe;
        // Upper section
        drawRect(x0, offsetY - rTop, discT, rTop - rBrg, fill, stroke, 1.45, hatchId);
        // Lower section
        drawRect(x0, offsetY + rBrg, discT, rBot - rBrg, fill, stroke, 1.45, hatchId);

        // Show output hole cut-through slots inside disc section
        if (state.stage >= 3) {
          const rh = d.output_hole_diameter_mm * 0.5;
          const rOut = d.output_pitch_radius_mm;
          el("rect", { x: x0, y: offsetY - rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke, "stroke-width": 0.85 * inv }, svg);
          el("rect", { x: x0, y: offsetY + rOut - rh, width: discT, height: 2 * rh, fill: "var(--bg-canvas)", stroke, "stroke-width": 0.85 * inv }, svg);
        }

        // Eccentric cam lobe (anchored to FIXED shaft at y=±rShIn, outer edge moves with disc at offsetY±rCam!)
        // -> Top lobe expands and bottom lobe shrinks cleanly during rotation!
        if (state.stage >= 4) {
          const topCamY0 = offsetY - rCam;
          const topCamH = Math.max(0, -rShIn - topCamY0);
          if (topCamH > 0.05) {
            drawRect(x0, topCamY0, discT, topCamH, "rgba(234, 179, 8, 0.30)", "#eab308", 1.15, "hatchHousing");
          }
          const botCamY0 = rShIn;
          const botCamH = Math.max(0, (offsetY + rCam) - botCamY0);
          if (botCamH > 0.05) {
            drawRect(x0, botCamY0, discT, botCamH, "rgba(234, 179, 8, 0.30)", "#eab308", 1.15, "hatchHousing");
          }

          // Bearing outer/inner rings (rigid constant radial thickness, moves concentrically with disc!)
          const brgThick = Math.max(0.8, rBrg - rCam);
          drawRect(x0, offsetY - rBrg, discT, brgThick, "var(--cad-bearing-fill)", "var(--cad-bearing-stroke)", 1.15);
          drawRect(x0, offsetY + rCam, discT, brgThick, "var(--cad-bearing-fill)", "var(--cad-bearing-stroke)", 1.15);
          // Crossed X bearing symbol (classic ISO mechanical drafting!)
          el("line", { x1: x0, y1: offsetY - rBrg, x2: x0 + discT, y2: offsetY - rCam, stroke: "var(--cad-bearing-stroke)", "stroke-width": 0.8 * inv }, svg);
          el("line", { x1: x0 + discT, y1: offsetY - rBrg, x2: x0, y2: offsetY - rCam, stroke: "var(--cad-bearing-stroke)", "stroke-width": 0.8 * inv }, svg);
          el("line", { x1: x0, y1: offsetY + rCam, x2: x0 + discT, y2: offsetY + rBrg, stroke: "var(--cad-bearing-stroke)", "stroke-width": 0.8 * inv }, svg);
          el("line", { x1: x0 + discT, y1: offsetY + rCam, x2: x0, y2: offsetY + rBrg, stroke: "var(--cad-bearing-stroke)", "stroke-width": 0.8 * inv }, svg);
          // Local disc centerline
          if (state.layers.axes) {
            el("line", { x1: x0 - 2.5, y1: offsetY, x2: x0 + discT + 2.5, y2: offsetY, stroke: stroke, "stroke-width": 0.8 * inv, "stroke-dasharray": `${3 * inv} ${2 * inv}` }, svg);
          }
        }
      };

      drawDiscSection(stackX0, ey1, "var(--cad-disc1-fill)", "var(--cad-disc1-stroke)", "hatchDisc1", Math.sin(theta) < 0);

      // Disc 2 + spacer ring
      if (d.disc_count === 2 && state.layers.disc2) {
        const d2X0 = stackX0 + discT + discSp;
        if (discSp > 0.2 && state.stage >= 4) {
          drawRect(stackX0 + discT, -rBrg * 0.9, discSp, rBrg * 0.35, "var(--cad-shaft-fill)", "var(--cad-shaft-stroke)", 0.9);
          drawRect(stackX0 + discT, rBrg * 0.55, discSp, rBrg * 0.35, "var(--cad-shaft-fill)", "var(--cad-shaft-stroke)", 0.9);
        }
        drawDiscSection(d2X0, ey2, "var(--cad-disc2-fill)", "var(--cad-disc2-stroke)", "hatchDisc2", Math.sin(theta) >= 0);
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
      drawRect(pinOutX0, -rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, "var(--cad-out-fill)", "var(--cad-out-stroke)", 1.25);
      drawRect(pinOutX0, rOp - rPinOut, pinOutLen, d.output_pin_diameter_mm, "var(--cad-out-fill)", "var(--cad-out-stroke)", 1.25);

      if (state.stage >= 4) {
        // Carrier plate with exact independent thickness output_carrier_thickness_mm
        drawRect(carrierX0, -rCarrier, carrierT, rCarrier * 2, "var(--cad-out-fill)", "var(--cad-out-stroke)", 1.35, "hatchCarrier");
        // Output shaft
        const outStartX = carrierX0 + carrierT;
        const outLen = (wTot + shOutExt) - outStartX;
        drawRect(outStartX, -rShOut, outLen, rShOut * 2, "var(--cad-shaft-fill)", "var(--cad-shaft-stroke)", 1.4);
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
    $("btnToggleSidebar").addEventListener("click", () => {
      $("workspace").classList.toggle("sidebar-collapsed");
      setTimeout(fitAllViews, 190);
    });

    $("btnToggleDrawer").addEventListener("click", () => {
      const main = $("mainArea");
      main.classList.toggle("drawer-collapsed");
      $("btnToggleDrawer").textContent = main.classList.contains("drawer-collapsed") ? "▴" : "▾";
      setTimeout(fitAllViews, 40);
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
        b.classList.toggle("on", state.layers[k]);
        renderViews();
      });
    });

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
    const openTab = (name) => {
      $("mainArea").classList.remove("drawer-collapsed");
      $("btnToggleDrawer").textContent = "▾";
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
    };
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
    $("btnOpenSim").addEventListener("click", openSimulationModal);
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
    $("btnIsoPartsToggle").addEventListener("click", () => {
      const panel = $("isoPartsPanel");
      const splitIso = $("splitIsoPanel");
      const hidden = panel.classList.toggle("hidden");
      if (splitIso) splitIso.classList.toggle("hidden", hidden);
      $("btnIsoPartsToggle").classList.toggle("active", !hidden);
      $("canvasIso3D").closest(".vp-iso").querySelector(".iso-footer").style.right = hidden
        ? "10px"
        : `calc(var(--iso-panel-w) + 18px)`;
      if (state.iso3d) state.iso3d.render();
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
    $("btnIsoShowAll").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => (p.visible = true));
      syncIsoPartButtons();
      state.iso3d.render();
    });
    $("btnIsoCutHousing").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.entries(state.iso3d.parts).forEach(([k, p]) => (p.cut = k === "housing" || k === "bearings"));
      syncIsoPartButtons();
      if (state.iso3d.globalCutType === 0) {
        document.querySelector('[data-cut-type="1"]').click();
      } else {
        state.iso3d.render();
      }
    });
    $("btnIsoCutAll").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => (p.cut = true));
      syncIsoPartButtons();
      if (state.iso3d.globalCutType === 0) {
        document.querySelector('[data-cut-type="1"]').click();
      } else {
        state.iso3d.render();
      }
    });
    $("btnIsoCutNone").addEventListener("click", () => {
      if (!state.iso3d) return;
      Object.values(state.iso3d.parts).forEach((p) => (p.cut = false));
      syncIsoPartButtons();
      state.iso3d.render();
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
    wireEvents();

    // Init WebGL 3D isometric viewer
    if (window.Iso3DViewer && $("canvasIso3D")) {
      state.iso3d = new window.Iso3DViewer($("canvasIso3D"));
      if (state.iso3d.ok) buildIsoPartsUI();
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
    openWizard(1);
  }

  window.addEventListener("pywebviewready", initApp);
})();

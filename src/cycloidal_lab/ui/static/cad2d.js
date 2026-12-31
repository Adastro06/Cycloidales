(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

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

  const TOOL_PROMPTS = {
    select: "Listo — Clic para seleccionar pieza · Clic derecho: menú CAD · Rueda: Zoom · Doble clic central: Encuadrar",
    zoom_win: "ZOOM VENTANA — Haz clic en la primera esquina y arrastra el rectángulo de ampliación (Esc para salir)",
    dim_linear: "COTA LINEAL — [1/3] Selecciona primer punto de referencia con OSNAP (F8 para ORTHO)",
    dim_radial: "COTA Ø / RADIO — [1/2] Selecciona el centro del arco o círculo (ej. pin o barreno)",
    dim_angle: "COTA ANGULAR — [1/3] Selecciona punto en la primera línea",
    leader_note: "DIRECTRIZ / NOTA — [1/2] Haz clic en el punto de la pieza donde apunta la flecha",
    xline: "LÍNEA GUÍA (XLINE) — [1/2] Selecciona punto de paso de la línea de construcción",
    ccircle: "CÍRCULO GUÍA — [1/2] Selecciona centro del círculo auxiliar de construcción",
    measure_dist: "MEDIR DISTANCIA — [1/2] Selecciona primer punto a medir",
  };

  class Cad2DEngine {
    constructor(opts) {
      this.getSnapPoints = opts.getSnapPoints;
      this.addDimLabel = opts.addDimLabel;
      this.drawLinearDimH = opts.drawLinearDimH;
      this.drawLinearDimV = opts.drawLinearDimV;
      this.drawLeaderCallout = opts.drawLeaderCallout;
      this.onZoomRect = opts.onZoomRect;
      this.onRequestNoteText = opts.onRequestNoteText;
      this.onChanged = opts.onChanged;
      this.onToast = opts.onToast;

      this.tool = "select";
      this.snap = true;
      this.ortho = false;
      this.grid = true;
      this.lwt = true;
      this.showContact = false;
      this.osnap = {
        endpoint: true,
        midpoint: true,
        center: true,
        quadrant: true,
        intersection: true,
        nearest: false,
      };

      this.activeView = null;
      this.draftPts = [];
      this.hoverPt = null;
      this.zoomDrag = null; // { view, x0, y0, x1, y1 }
      this.items = []; // user annotations, construction geometry & measurements
      this.nextId = 1;
    }

    setTool(tool) {
      this.tool = tool || "select";
      this.draftPts = [];
      this.activeView = null;
      this.zoomDrag = null;
      this.hideTooltip();
      this.updatePrompt();
      if (this.onChanged) this.onChanged();
    }

    clearAll() {
      this.items = [];
      this.draftPts = [];
      this.activeView = null;
      this.zoomDrag = null;
      this.updatePrompt();
      if (this.onChanged) this.onChanged();
    }

    removeItem(id) {
      this.items = this.items.filter((x) => x.id !== id);
      if (this.onChanged) this.onChanged();
    }

    applyOrtho(basePt, rawPt) {
      if (!this.ortho || !basePt) return rawPt;
      const dx = Math.abs(rawPt.x - basePt.x);
      const dy = Math.abs(rawPt.y - basePt.y);
      return dx >= dy
        ? { ...rawPt, y: basePt.y, orthoLocked: "H" }
        : { ...rawPt, x: basePt.x, orthoLocked: "V" };
    }

    resolvePoint(viewName, wx, wy, pxPerMm) {
      let pt = { x: wx, y: wy, snapped: false, kind: "", label: "" };
      if (this.snap && typeof this.getSnapPoints === "function") {
        const maxDistMm = 12 / Math.max(0.25, pxPerMm);
        let best = null;
        let bestD = maxDistMm;
        const candidates = this.getSnapPoints(viewName, this.osnap);
        for (let i = 0; i < candidates.length; i++) {
          const c = candidates[i];
          const d = Math.hypot(c.x - wx, c.y - wy);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        if (best) {
          pt = { x: best.x, y: best.y, snapped: true, kind: best.kind, label: best.label };
        }
      }
      if (!pt.snapped && this.draftPts.length > 0 && this.activeView === viewName) {
        pt = this.applyOrtho(this.draftPts[this.draftPts.length - 1], pt);
      }
      return pt;
    }

    updatePrompt(extra = "") {
      const pEl = document.getElementById("cadPromptText");
      const hEl = document.getElementById("measureStatusHint");
      let msg = TOOL_PROMPTS[this.tool] || TOOL_PROMPTS.select;
      const n = this.draftPts.length;
      if (this.tool === "dim_linear") {
        if (n === 1) msg = "COTA LINEAL — [2/3] Selecciona el segundo punto de extensión";
        else if (n === 2) msg = "COTA LINEAL — [3/3] Mueve el cursor para elegir cota Horizontal, Vertical o Alineada y haz clic para fijarla";
      } else if (this.tool === "dim_radial" && n === 1) {
        msg = "COTA Ø / RADIO — [2/2] Haz clic sobre el borde del círculo para fijar radio y diámetro";
      } else if (this.tool === "dim_angle") {
        if (n === 1) msg = "COTA ANGULAR — [2/3] Selecciona el vértice del ángulo";
        else if (n === 2) msg = "COTA ANGULAR — [3/3] Selecciona un punto en la segunda línea";
      } else if (this.tool === "leader_note" && n === 1) {
        msg = "DIRECTRIZ / NOTA — [2/2] Haz clic donde deseas colocar el texto de la nota";
      } else if ((this.tool === "xline" || this.tool === "ccircle" || this.tool === "measure_dist") && n === 1) {
        msg = `${this.tool.toUpperCase()} — [2/2] Selecciona el segundo punto (Esc para cancelar)`;
      }
      if (extra) msg += ` · ${extra}`;
      if (pEl) pEl.textContent = msg;
      if (hEl) hEl.textContent = msg;
    }

    updateStatusCoords(viewName, wx, wy, clientX, clientY, ptInfo) {
      const cEl = document.getElementById("cadCoordReadout");
      const mathY = -wy;
      const r = Math.hypot(wx, mathY);
      const ang = (Math.atan2(mathY, wx) * 180) / Math.PI;
      const vTag = viewName === "front" ? "FRONTAL" : "CORTE A-A";
      if (cEl) {
        cEl.textContent = `${vTag} · X: ${wx.toFixed(2)}  Y: ${mathY.toFixed(2)} mm  |  R: ${r.toFixed(2)}  ∠ ${ang.toFixed(1)}°`;
      }

      // Dynamic cursor tooltip while a drafting/measurement tool is active
      const tip = document.getElementById("cadDynTooltip");
      if (!tip) return;
      if (this.tool === "select") {
        tip.classList.add("hidden");
        return;
      }
      let txt = `X:${wx.toFixed(2)} Y:${mathY.toFixed(2)}`;
      if (this.draftPts.length > 0 && this.activeView === viewName) {
        const last = this.draftPts[this.draftPts.length - 1];
        const dx = wx - last.x;
        const dy = -(wy - last.y);
        const dist = Math.hypot(dx, dy);
        const a = (Math.atan2(dy, dx) * 180) / Math.PI;
        txt = `L=${dist.toFixed(2)} mm · ∠${a.toFixed(1)}°`;
      }
      if (ptInfo && ptInfo.snapped && ptInfo.label) {
        txt += ` [${ptInfo.label}]`;
      } else if (this.ortho) {
        txt += " [ORTHO]";
      }
      tip.textContent = txt;
      tip.style.left = `${Math.min(window.innerWidth - 220, clientX + 16)}px`;
      tip.style.top = `${Math.min(window.innerHeight - 40, clientY + 14)}px`;
      tip.classList.remove("hidden");
    }

    hideTooltip() {
      const tip = document.getElementById("cadDynTooltip");
      if (tip) tip.classList.add("hidden");
    }

    startZoomWindow(viewName, pt) {
      this.zoomDrag = { view: viewName, x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    }

    moveZoomWindow(viewName, pt) {
      if (!this.zoomDrag || this.zoomDrag.view !== viewName) return false;
      this.zoomDrag.x1 = pt.x;
      this.zoomDrag.y1 = pt.y;
      return true;
    }

    finishZoomWindow() {
      if (!this.zoomDrag) return false;
      const zd = this.zoomDrag;
      this.zoomDrag = null;
      const minX = Math.min(zd.x0, zd.x1), maxX = Math.max(zd.x0, zd.x1);
      const minY = Math.min(zd.y0, zd.y1), maxY = Math.max(zd.y0, zd.y1);
      if (maxX - minX > 0.5 && maxY - minY > 0.5 && this.onZoomRect) {
        this.onZoomRect(zd.view, { minX, maxX, minY, maxY });
      }
      this.setTool("select");
      return true;
    }

    handleClick(viewName, pt) {
      if (this.draftPts.length > 0 && this.activeView !== viewName) {
        this.draftPts = [];
      }
      this.activeView = viewName;
      this.draftPts.push({ x: pt.x, y: pt.y });
      const pts = this.draftPts;

      // 3-click tools: dim_linear (P1, P2, Offset), dim_angle (A, Vertex, C)
      if (this.tool === "dim_linear" && pts.length >= 3) {
        const [p1, p2, p3] = pts;
        const orient = this._detectLinearDimMode(p1, p2, p3);
        const val = orient === "H"
          ? Math.abs(p2.x - p1.x)
          : orient === "V"
            ? Math.abs(p2.y - p1.y)
            : Math.hypot(p2.x - p1.x, p2.y - p1.y);
        this.items.push({
          id: this.nextId++,
          view: viewName,
          kind: "dim_linear",
          orient,
          pts: [p1, p2, p3],
          label: `${fmt(val, 2)} mm`,
          sub: orient === "H" ? "Cota Horizontal" : orient === "V" ? "Cota Vertical" : "Cota Alineada",
        });
        this._finishDraft(`Cota creada: ${fmt(val, 2)} mm`);
        return;
      }

      if (this.tool === "dim_angle" && pts.length >= 3) {
        const [a, b, c] = pts;
        const v1x = a.x - b.x, v1y = -(a.y - b.y);
        const v2x = c.x - b.x, v2y = -(c.y - b.y);
        const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / ((Math.hypot(v1x, v1y) || 1) * (Math.hypot(v2x, v2y) || 1))));
        const deg = (Math.acos(dot) * 180) / Math.PI;
        this.items.push({
          id: this.nextId++,
          view: viewName,
          kind: "dim_angle",
          pts: [a, b, c],
          label: `${fmt(deg, 2)}°`,
          sub: `Suplementario: ${fmt(360 - deg, 2)}°`,
        });
        this._finishDraft(`Cota angular: ${fmt(deg, 2)}°`);
        return;
      }

      // 2-click tools
      if (pts.length >= 2) {
        const [p1, p2] = pts;
        if (this.tool === "dim_radial") {
          const r = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          this.items.push({
            id: this.nextId++,
            view: viewName,
            kind: "dim_radial",
            pts: [p1, p2],
            label: `Ø${fmt(r * 2, 2)} (R${fmt(r, 2)})`,
            sub: `Centro (${fmt(p1.x, 1)}, ${fmt(-p1.y, 1)})`,
          });
          this._finishDraft(`Cota radial: Ø${fmt(r * 2, 2)} mm`);
          return;
        }
        if (this.tool === "measure_dist") {
          const dx = p2.x - p1.x, dy = -(p2.y - p1.y);
          const dist = Math.hypot(dx, dy);
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          this.items.push({
            id: this.nextId++,
            view: viewName,
            kind: "measure_dist",
            pts: [p1, p2],
            label: `${fmt(dist, 2)} mm`,
            sub: `ΔX=${fmt(Math.abs(dx), 2)} · ΔY=${fmt(Math.abs(dy), 2)} · ∠${fmt(ang, 1)}°`,
          });
          this._finishDraft(`Distancia medida: ${fmt(dist, 2)} mm`);
          return;
        }
        if (this.tool === "xline") {
          const dx = p2.x - p1.x, dy = p2.y - p1.y;
          const ang = (Math.atan2(-dy, dx) * 180) / Math.PI;
          this.items.push({
            id: this.nextId++,
            view: viewName,
            kind: "xline",
            pts: [p1, p2],
            label: `XLine ∠${fmt(ang, 1)}°`,
            sub: `Pasa por (${fmt(p1.x, 1)}, ${fmt(-p1.y, 1)})`,
          });
          this._finishDraft("Línea guía insertada");
          return;
        }
        if (this.tool === "ccircle") {
          const r = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          this.items.push({
            id: this.nextId++,
            view: viewName,
            kind: "ccircle",
            pts: [p1, p2],
            label: `Guía Ø${fmt(r * 2, 2)} mm`,
            sub: `R=${fmt(r, 2)} en (${fmt(p1.x, 1)}, ${fmt(-p1.y, 1)})`,
          });
          this._finishDraft(`Círculo guía Ø${fmt(r * 2, 2)} mm`);
          return;
        }
        if (this.tool === "leader_note") {
          const anchor = { ...p1 }, shoulder = { ...p2 };
          this.draftPts = [];
          this.activeView = null;
          this.updatePrompt();
          if (this.onRequestNoteText) {
            this.onRequestNoteText((noteText) => {
              if (!noteText) return;
              this.items.push({
                id: this.nextId++,
                view: viewName,
                kind: "leader_note",
                pts: [anchor, shoulder],
                label: noteText,
                sub: `Directriz en (${fmt(anchor.x, 1)}, ${fmt(-anchor.y, 1)})`,
              });
              if (this.onToast) this.onToast("Directriz agregada al plano");
              if (this.onChanged) this.onChanged();
            });
          }
          return;
        }
      }

      this.updatePrompt();
      if (this.onChanged) this.onChanged();
    }

    _finishDraft(toastMsg) {
      this.draftPts = [];
      this.activeView = null;
      this.updatePrompt();
      if (toastMsg && this.onToast) this.onToast(toastMsg);
      if (this.onChanged) this.onChanged();
    }

    _detectLinearDimMode(p1, p2, p3) {
      const minX = Math.min(p1.x, p2.x), maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y), maxY = Math.max(p1.y, p2.y);
      const outY = p3.y < minY - 2 || p3.y > maxY + 2;
      const outX = p3.x < minX - 2 || p3.x > maxX + 2;
      if (outY && !outX && Math.abs(p2.x - p1.x) > 0.2) return "H";
      if (outX && !outY && Math.abs(p2.y - p1.y) > 0.2) return "V";
      if (Math.abs(p2.y - p1.y) < 1.0) return "H";
      if (Math.abs(p2.x - p1.x) < 1.0) return "V";
      return "A";
    }

    _drawAlignedDim(parent, p1, p2, p3, text, inv, col) {
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const off = (p3.x - p1.x) * nx + (p3.y - p1.y) * ny;
      const d1x = p1.x + nx * off, d1y = p1.y + ny * off;
      const d2x = p2.x + nx * off, d2y = p2.y + ny * off;
      const ext = Math.sign(off || 1) * 3.2 * inv;
      el("line", { x1: p1.x, y1: p1.y, x2: d1x + nx * ext, y2: d1y + ny * ext, stroke: col, "stroke-opacity": 0.65, "stroke-width": 0.85 * inv }, parent);
      el("line", { x1: p2.x, y1: p2.y, x2: d2x + nx * ext, y2: d2y + ny * ext, stroke: col, "stroke-opacity": 0.65, "stroke-width": 0.85 * inv }, parent);
      el("line", { x1: d1x, y1: d1y, x2: d2x, y2: d2y, stroke: col, "stroke-width": 1.15 * inv, "marker-start": "url(#dimArrow)", "marker-end": "url(#dimArrow)" }, parent);
      this.addDimLabel(parent, (d1x + d2x) * 0.5, (d1y + d2y) * 0.5, text, inv, col, 9.6);
    }

    _drawItem(svg, vb, m, inv, isPreview = false) {
      const col = isPreview ? "#f59e0b" : "var(--cad-user-dim)";
      const cCol = isPreview ? "#f59e0b" : "var(--cad-construct)";
      const dash = isPreview ? `${4 * inv} ${2.5 * inv}` : "";
      const g = el("g", { "pointer-events": "none", opacity: isPreview ? 0.92 : 1 }, svg);

      if (m.kind === "xline" && m.pts.length >= 2) {
        const [p1, p2] = m.pts;
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const L = Math.hypot(dx, dy) || 1;
        const span = Math.max(vb.w, vb.h) * 2.5;
        const ux = (dx / L) * span, uy = (dy / L) * span;
        el("line", {
          x1: p1.x - ux, y1: p1.y - uy, x2: p1.x + ux, y2: p1.y + uy,
          stroke: cCol, "stroke-width": 0.95 * inv, "stroke-dasharray": `${7 * inv} ${3 * inv} ${1.5 * inv} ${3 * inv}`,
        }, g);
        el("circle", { cx: p1.x, cy: p1.y, r: 2.2 * inv, fill: cCol }, g);
        return;
      }

      if (m.kind === "ccircle" && m.pts.length >= 2) {
        const [c, p] = m.pts;
        const r = Math.hypot(p.x - c.x, p.y - c.y);
        el("circle", {
          cx: c.x, cy: c.y, r, fill: "none", stroke: cCol,
          "stroke-width": 1.0 * inv, "stroke-dasharray": `${6 * inv} ${3 * inv}`,
        }, g);
        el("circle", { cx: c.x, cy: c.y, r: 2.2 * inv, fill: cCol }, g);
        if (isPreview) this.addDimLabel(g, c.x + r * 0.7, c.y - r * 0.7, `Ø${fmt(r * 2, 2)}`, inv, cCol, 9.2);
        return;
      }

      if (m.kind === "dim_linear" && m.pts.length >= 2) {
        const p1 = m.pts[0], p2 = m.pts[1];
        const p3 = m.pts[2] || { x: (p1.x + p2.x) * 0.5, y: Math.min(p1.y, p2.y) - 18 * inv };
        const orient = m.orient || this._detectLinearDimMode(p1, p2, p3);
        if (orient === "H") {
          const val = Math.abs(p2.x - p1.x);
          this.drawLinearDimH(g, p1.x, p2.x, (p1.y + p2.y) * 0.5, p3.y, m.label || `${fmt(val, 2)} mm`, inv);
        } else if (orient === "V") {
          const val = Math.abs(p2.y - p1.y);
          this.drawLinearDimV(g, p1.y, p2.y, (p1.x + p2.x) * 0.5, p3.x, m.label || `${fmt(val, 2)} mm`, inv);
        } else {
          const val = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          this._drawAlignedDim(g, p1, p2, p3, m.label || `${fmt(val, 2)} mm`, inv, col);
        }
        return;
      }

      if (m.kind === "leader_note" && m.pts.length >= 2) {
        const [a, s] = m.pts;
        const alignRight = s.x < a.x;
        this.drawLeaderCallout(g, a.x, a.y, s.x, s.y, m.label || "Nota...", inv, col, alignRight, 9.2);
        return;
      }

      if (m.kind === "measure_dist" && m.pts.length >= 2) {
        const [p1, p2] = m.pts;
        el("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: col, "stroke-width": 1.5 * inv, "stroke-dasharray": dash }, g);
        el("circle", { cx: p1.x, cy: p1.y, r: 2.6 * inv, fill: col }, g);
        el("circle", { cx: p2.x, cy: p2.y, r: 2.6 * inv, fill: col }, g);
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        this.addDimLabel(g, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - 8 * inv, m.label || `${fmt(dist, 2)} mm`, inv, col, 9.6);
        return;
      }

      if (m.kind === "dim_radial" && m.pts.length >= 2) {
        const [c, p] = m.pts;
        const r = Math.hypot(p.x - c.x, p.y - c.y);
        el("circle", { cx: c.x, cy: c.y, r, fill: "none", stroke: col, "stroke-width": 1.1 * inv, "stroke-dasharray": `${5 * inv} ${3 * inv}` }, g);
        el("line", { x1: c.x, y1: c.y, x2: p.x, y2: p.y, stroke: col, "stroke-width": 1.45 * inv, "marker-end": "url(#dimArrow)" }, g);
        el("circle", { cx: c.x, cy: c.y, r: 2.5 * inv, fill: col }, g);
        this.addDimLabel(g, (c.x + p.x) * 0.5, (c.y + p.y) * 0.5 - 8 * inv, m.label || `Ø${fmt(r * 2, 2)} (R${fmt(r, 2)})`, inv, col, 9.4);
        return;
      }

      if (m.kind === "dim_angle" && m.pts.length >= 2) {
        const a = m.pts[0], b = m.pts[1];
        el("line", { x1: b.x, y1: b.y, x2: a.x, y2: a.y, stroke: col, "stroke-width": 1.4 * inv, "stroke-dasharray": dash }, g);
        el("circle", { cx: a.x, cy: a.y, r: 2.4 * inv, fill: col }, g);
        el("circle", { cx: b.x, cy: b.y, r: 2.9 * inv, fill: col }, g);
        if (m.pts.length >= 3) {
          const c = m.pts[2];
          el("line", { x1: b.x, y1: b.y, x2: c.x, y2: c.y, stroke: col, "stroke-width": 1.4 * inv, "stroke-dasharray": dash }, g);
          el("circle", { cx: c.x, cy: c.y, r: 2.4 * inv, fill: col }, g);
          const ang1 = Math.atan2(a.y - b.y, a.x - b.x);
          const ang2 = Math.atan2(c.y - b.y, c.x - b.x);
          let diff = ang2 - ang1;
          while (diff <= -Math.PI) diff += 2 * Math.PI;
          while (diff > Math.PI) diff -= 2 * Math.PI;
          const rArc = Math.min(24 * inv, Math.max(10 * inv, Math.min(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(c.x - b.x, c.y - b.y)) * 0.45));
          const sx = b.x + rArc * Math.cos(ang1), sy = b.y + rArc * Math.sin(ang1);
          const ex = b.x + rArc * Math.cos(ang1 + diff), ey = b.y + rArc * Math.sin(ang1 + diff);
          el("path", { d: `M ${sx} ${sy} A ${rArc} ${rArc} 0 0 ${diff >= 0 ? 1 : 0} ${ex} ${ey}`, fill: "none", stroke: col, "stroke-width": 1.25 * inv }, g);
          const midAng = ang1 + diff * 0.5;
          const deg = (Math.abs(diff) * 180) / Math.PI;
          this.addDimLabel(g, b.x + (rArc + 13 * inv) * Math.cos(midAng), b.y + (rArc + 13 * inv) * Math.sin(midAng), m.label || `${fmt(deg, 2)}°`, inv, col, 9.5);
        }
      }
    }

    renderOverlay(viewName, svg, vb, inv) {
      // Saved user items
      this.items.filter((m) => m.view === viewName).forEach((m) => this._drawItem(svg, vb, m, inv, false));

      // Zoom Window marquee box
      if (this.zoomDrag && this.zoomDrag.view === viewName) {
        const zd = this.zoomDrag;
        const x = Math.min(zd.x0, zd.x1), y = Math.min(zd.y0, zd.y1);
        const w = Math.abs(zd.x1 - zd.x0), h = Math.abs(zd.y1 - zd.y0);
        el("rect", {
          x, y, width: w, height: h,
          fill: "rgba(56, 189, 248, 0.14)", stroke: "#38bdf8",
          "stroke-width": 1.4 * inv, "stroke-dasharray": `${4 * inv} ${2.5 * inv}`,
          "pointer-events": "none",
        }, svg);
      }

      // Live draft preview + AutoCAD OSNAP glyph
      if (this.tool !== "select" && this.tool !== "zoom_win") {
        if (this.activeView === viewName && this.draftPts.length > 0) {
          const previewPts = this.hoverPt && this.hoverPt.view === viewName
            ? [...this.draftPts, { x: this.hoverPt.x, y: this.hoverPt.y }]
            : this.draftPts.slice();
          if (previewPts.length >= 2) {
            this._drawItem(svg, vb, { kind: this.tool, pts: previewPts }, inv, true);
          } else {
            el("circle", { cx: previewPts[0].x, cy: previewPts[0].y, r: 2.8 * inv, fill: "#f59e0b", "pointer-events": "none" }, svg);
          }
        }
        if (this.hoverPt && this.hoverPt.view === viewName) {
          this._drawOsnapGlyph(svg, this.hoverPt, inv);
        }
      }
    }

    _drawOsnapGlyph(svg, hp, inv) {
      const r = 4.4 * inv;
      if (!hp.snapped) {
        el("circle", { cx: hp.x, cy: hp.y, r: 2.0 * inv, fill: "#f59e0b", "pointer-events": "none" }, svg);
        return;
      }
      const k = hp.kind || "center";
      const col = "#22c55e";
      const sw = 1.65 * inv;
      if (k === "endpoint") {
        el("rect", { x: hp.x - r, y: hp.y - r, width: r * 2, height: r * 2, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      } else if (k === "midpoint") {
        el("polygon", { points: `${hp.x},${hp.y - r * 1.15} ${hp.x - r * 1.1},${hp.y + r * 0.9} ${hp.x + r * 1.1},${hp.y + r * 0.9}`, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      } else if (k === "quadrant") {
        el("polygon", { points: `${hp.x},${hp.y - r * 1.15} ${hp.x + r * 1.15},${hp.y} ${hp.x},${hp.y + r * 1.15} ${hp.x - r * 1.15},${hp.y}`, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      } else if (k === "intersection") {
        el("line", { x1: hp.x - r, y1: hp.y - r, x2: hp.x + r, y2: hp.y + r, stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
        el("line", { x1: hp.x - r, y1: hp.y + r, x2: hp.x + r, y2: hp.y - r, stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      } else if (k === "nearest") {
        el("polygon", { points: `${hp.x - r},${hp.y - r} ${hp.x + r},${hp.y - r} ${hp.x - r},${hp.y + r} ${hp.x + r},${hp.y + r}`, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      } else {
        el("circle", { cx: hp.x, cy: hp.y, r: r * 1.15, fill: "none", stroke: col, "stroke-width": sw, "pointer-events": "none" }, svg);
      }
    }

    /**
     * Live Mesh Contact, Normal Force Vectors & Instantaneous Pitch Point P (Front View)
     */
    renderMeshContactOverlay(svg, dims, angleDeg, inv) {
      if (!this.showContact || !dims) return;
      const g = el("g", { "pointer-events": "none" }, svg);
      const Z = dims.pins_Z;
      const N = dims.lobes_N;
      const Rp = dims.pitch_radius_Rp_mm;
      const Rr = dims.pin_radius_Rr_mm;
      const k1 = dims.k1_factor;
      const e = dims.eccentricity_e_mm;
      const theta = (angleDeg * Math.PI) / 180;
      const isHousingOut = dims.output_mode === "housing";
      const ringAng = isHousingOut ? theta / Z : 0;

      // Instantaneous pitch point P in world math coords: (Rp * k1 ? Wait: P is at distance e*Z = k1*Rp along eccentric line!)
      const rPitchInst = Rp - e * Z; // Wait: pitch circle of disc rolling inside ring: P sits at Rp along theta!
      void rPitchInst;
      const pxP = Rp * Math.cos(theta);
      const pyP = -Rp * Math.sin(theta);

      let maxArm = 0;
      const contacts = [];
      for (let k = 0; k < Z; k++) {
        const angWorld = (2 * Math.PI * k) / Z + ringAng;
        const rel = angWorld - theta;
        // Normal from pin center toward instantaneous pitch pole P=(Rp cos θ, Rp sin θ)
        const pinMathX = Rp * Math.cos(angWorld);
        const pinMathY = Rp * Math.sin(angWorld);
        const poleMathX = Rp * Math.cos(theta);
        const poleMathY = Rp * Math.sin(theta);
        let nx = poleMathX - pinMathX;
        let ny = poleMathY - pinMathY;
        const nl = Math.hypot(nx, ny);
        if (nl < 1e-6) continue;
        nx /= nl;
        ny /= nl;

        // Contact point on pin surface facing the disc
        const cx = pinMathX + Rr * nx;
        const cy = pinMathY + Rr * ny;
        // Lever arm about disc center (e cos θ, e sin θ)
        const rx = cx - e * Math.cos(theta);
        const ry = cy - e * Math.sin(theta);
        const cross = rx * ny - ry * nx; // >0 active torque-transmitting flank
        const arm = Math.max(0, cross);
        if (arm > maxArm) maxArm = arm;
        contacts.push({ cx, cy: -cy, nx, ny: -ny, arm, rel });
      }

      // Draw pitch pole P
      el("circle", { cx: pxP, cy: pyP, r: 3.2 * inv, fill: "#f43f5e", stroke: "#fff", "stroke-width": 0.8 * inv }, g);
      this.addDimLabel(g, pxP + 14 * inv * Math.cos(theta), pyP - 14 * inv * Math.sin(theta), "Polo P", inv, "#f43f5e", 8.6);

      // Draw contact points, lines of action to P, and scaled normal force vectors!
      const vecMaxLen = Math.max(12, Rp * 0.28);
      contacts.forEach((c) => {
        const ratio = maxArm > 1e-6 ? c.arm / maxArm : 0;
        if (ratio <= 0.02) {
          // Inactive (unloaded clearance side)
          el("circle", { cx: c.cx, cy: c.cy, r: 1.5 * inv, fill: "#64748b", opacity: 0.6 }, g);
          return;
        }
        // Line of action converging to Pitch Pole P
        el("line", {
          x1: c.cx, y1: c.cy, x2: pxP, y2: pyP,
          stroke: "#f43f5e", "stroke-opacity": 0.28,
          "stroke-width": 0.75 * inv, "stroke-dasharray": `${3 * inv} ${2.5 * inv}`,
        }, g);

        // Contact point dot (heat-colored green -> amber -> red by load share!)
        const col = ratio > 0.82 ? "#f43f5e" : ratio > 0.45 ? "#f59e0b" : "#22c55e";
        el("circle", { cx: c.cx, cy: c.cy, r: (1.8 + 1.6 * ratio) * inv, fill: col }, g);

        // Normal force arrow proportional to F_k
        const vLen = vecMaxLen * ratio;
        el("line", {
          x1: c.cx, y1: c.cy,
          x2: c.cx + c.nx * vLen, y2: c.cy + c.ny * vLen,
          stroke: col, "stroke-width": (1.1 + 0.9 * ratio) * inv,
          "marker-end": "url(#dimArrow)",
        }, g);
      });
    }
  }

  window.Cad2DEngine = Cad2DEngine;
})();

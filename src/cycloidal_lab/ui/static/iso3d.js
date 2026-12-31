(() => {
  "use strict";

  // ------------------------------------------------------------------
  // Minimal 4x4 Matrix Math (Column-Major for WebGL)
  // ------------------------------------------------------------------
  const Mat4 = {
    identity() {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    mul(a, b) {
      const out = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          out[c * 4 + r] =
            a[0 * 4 + r] * b[c * 4 + 0] +
            a[1 * 4 + r] * b[c * 4 + 1] +
            a[2 * 4 + r] * b[c * 4 + 2] +
            a[3 * 4 + r] * b[c * 4 + 3];
        }
      }
      return out;
    },
    perspective(fovRad, aspect, near, far) {
      const f = 1.0 / Math.tan(fovRad * 0.5);
      const nf = 1.0 / (near - far);
      const out = new Float32Array(16);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    },
    translate(x, y, z) {
      const out = Mat4.identity();
      out[12] = x;
      out[13] = y;
      out[14] = z;
      return out;
    },
    rotX(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
    },
    rotY(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    },
    rotZ(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    lookAt(eye, target, up) {
      let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
      let len = Math.hypot(zx, zy, zz) || 1;
      zx /= len; zy /= len; zz /= len;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      len = Math.hypot(xx, xy, xz) || 1;
      xx /= len; xy /= len; xz /= len;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
        -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
        -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
        1,
      ]);
    },
  };

  // ------------------------------------------------------------------
  // Geometry Builders (returning { pos: Float32Array, norm: Float32Array })
  // ------------------------------------------------------------------
  function pushTri(pos, norm, p1, p2, p3, n1, n2, n3) {
    pos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    if (!n1) {
      const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2];
      const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    } else {
      norm.push(n1[0], n1[1], n1[2], n2[0], n2[1], n2[2], n3[0], n3[1], n3[2]);
    }
  }

  function pushQuad(pos, norm, p1, p2, p3, p4, n1, n2, n3, n4) {
    pushTri(pos, norm, p1, p2, p3, n1, n2, n3);
    pushTri(pos, norm, p1, p3, p4, n1, n3, n4);
  }

  function buildCylinder(r, z0, z1, segs = 40, cx = 0, cy = 0) {
    const pos = [], norm = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const x0 = cx + r * c0, y0 = cy + r * s0;
      const x1 = cx + r * c1, y1 = cy + r * s1;
      // Side wall
      pushQuad(pos, norm,
        [x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      // Front cap (z1)
      pushTri(pos, norm, [cx, cy, z1], [x0, y0, z1], [x1, y1, z1], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
      // Back cap (z0)
      pushTri(pos, norm, [cx, cy, z0], [x1, y1, z0], [x0, y0, z0], [0, 0, -1], [0, 0, -1], [0, 0, -1]);
    }
    return { pos, norm };
  }

  function buildRing(rIn, rOut, z0, z1, segs = 56, cx = 0, cy = 0) {
    const pos = [], norm = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const ix0 = cx + rIn * c0, iy0 = cy + rIn * s0;
      const ix1 = cx + rIn * c1, iy1 = cy + rIn * s1;
      const ox0 = cx + rOut * c0, oy0 = cy + rOut * s0;
      const ox1 = cx + rOut * c1, oy1 = cy + rOut * s1;
      // Outer wall
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ox1, oy1, z0], [ox1, oy1, z1], [ox0, oy0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      // Inner wall
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [-c1, -s1, 0], [-c0, -s0, 0], [-c0, -s0, 0], [-c1, -s1, 0]
      );
      // Front face (z1)
      pushQuad(pos, norm,
        [ix0, iy0, z1], [ox0, oy0, z1], [ox1, oy1, z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      // Back face (z0)
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ix0, iy0, z0], [ix1, iy1, z0], [ox1, oy1, z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
    }
    return { pos, norm };
  }

  // Hollow eccentric cam: inner circle at (0,0) radius rIn, outer circle at (ox,oy) radius rOut
  function buildEccentricCam(rIn, rOut, ox, oy, z0, z1, segs = 48) {
    const pos = [], norm = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const ix0 = rIn * c0, iy0 = rIn * s0;
      const ix1 = rIn * c1, iy1 = rIn * s1;
      const ox0 = ox + rOut * c0, oy0 = oy + rOut * s0;
      const ox1 = ox + rOut * c1, oy1 = oy + rOut * s1;
      // Outer wall
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ox1, oy1, z0], [ox1, oy1, z1], [ox0, oy0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      // Inner wall
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [-c1, -s1, 0], [-c0, -s0, 0], [-c0, -s0, 0], [-c1, -s1, 0]
      );
      // Front face (z1)
      pushQuad(pos, norm,
        [ix0, iy0, z1], [ox0, oy0, z1], [ox1, oy1, z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      // Back face (z0)
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ix0, iy0, z0], [ix1, iy1, z0], [ox1, oy1, z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
    }
    return { pos, norm };
  }

  // Extruded cycloidal disc around inner bearing bore (rBore) + cylindrical inner walls for output holes
  function buildCycloidalDiscMesh(profilePts, rBore, z0, z1, holes, rHole) {
    const pos = [], norm = [];
    const n = profilePts.length;
    // Downsample profile smoothly to ~240 points for crisp 3D + fast rebuilds
    const step = Math.max(1, Math.floor(n / 240));
    const pts = [];
    for (let i = 0; i < n; i += step) pts.push(profilePts[i]);
    const m = pts.length;

    // Ensure CCW winding for outward normals
    let area = 0;
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      area += p0[0] * p1[1] - p1[0] * p0[1];
    }
    if (area < 0) pts.reverse();

    for (let i = 0; i < m; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % m];
      const a0 = Math.atan2(p0[1], p0[0]);
      const a1 = Math.atan2(p1[1], p1[0]);
      const ix0 = rBore * Math.cos(a0), iy0 = rBore * Math.sin(a0);
      const ix1 = rBore * Math.cos(a1), iy1 = rBore * Math.sin(a1);

      // Outer cycloidal wall (flat normal per edge gives crisp shaded teeth!)
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const dl = Math.hypot(dx, dy) || 1;
      const nx = dy / dl, ny = -dx / dl;
      pushQuad(pos, norm,
        [p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1],
        [nx, ny, 0], [nx, ny, 0], [nx, ny, 0], [nx, ny, 0]
      );
      // Inner bore wall
      const ic0 = -Math.cos(a0), is0 = -Math.sin(a0);
      const ic1 = -Math.cos(a1), is1 = -Math.sin(a1);
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [ic1, is1, 0], [ic0, is0, 0], [ic0, is0, 0], [ic1, is1, 0]
      );
      // Front cap (z1)
      pushQuad(pos, norm,
        [ix0, iy0, z1], [p0[0], p0[1], z1], [p1[0], p1[1], z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      // Back cap (z0)
      pushQuad(pos, norm,
        [p0[0], p0[1], z0], [ix0, iy0, z0], [ix1, iy1, z0], [p1[0], p1[1], z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
    }

    // Add cylindrical inner walls of output holes (so holes look truly machined through!)
    const holeWalls = { pos: [], norm: [] };
    const hSegs = 26;
    for (const [hx, hy] of holes) {
      for (let i = 0; i < hSegs; i++) {
        const a0 = (2 * Math.PI * i) / hSegs;
        const a1 = (2 * Math.PI * (i + 1)) / hSegs;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const x0 = hx + rHole * c0, y0 = hy + rHole * s0;
        const x1 = hx + rHole * c1, y1 = hy + rHole * s1;
        pushQuad(holeWalls.pos, holeWalls.norm,
          [x1, y1, z0], [x0, y0, z0], [x0, y0, z1], [x1, y1, z1],
          [-c1, -s1, 0], [-c0, -s0, 0], [-c0, -s0, 0], [-c1, -s1, 0]
        );
      }
    }

    return { body: { pos, norm }, holeWalls };
  }

  function mergeGeoms(list) {
    const pos = [], norm = [];
    for (const g of list) {
      for (let i = 0; i < g.pos.length; i++) pos.push(g.pos[i]);
      for (let i = 0; i < g.norm.length; i++) norm.push(g.norm[i]);
    }
    return { pos, norm };
  }

  // ------------------------------------------------------------------
  // WebGL Shaders (Phong + Per-Part Analytic Cutaway + Exact Hole Punch)
  // ------------------------------------------------------------------
  const VERT_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    varying vec3 vLocalPos;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vLocalPos = aPos;
      vWorldNorm = normalize(mat3(uModel) * aNorm);
      gl_Position = uProj * uView * wp;
    }
  `;

  const FRAG_SRC = `
    precision mediump float;
    uniform vec3 uColor;
    uniform vec3 uCutTint;
    uniform int uCutMode;     // 0=none, 1=quarter (x>0 && y>0), 2=half (y>0), 3=axial (z>uCutZ)
    uniform float uCutZ;
    uniform vec3 uEye;
    uniform int uHoleCount;
    uniform vec2 uHoles[16];
    uniform float uHoleR;
    uniform float uSkipHoles;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    varying vec3 vLocalPos;

    void main() {
      // Exact analytic cutaway discard in world coordinates
      if (uCutMode == 1) {
        if (vWorldPos.x > 0.0 && vWorldPos.y > 0.0) discard;
      } else if (uCutMode == 2) {
        if (vWorldPos.y > 0.0) discard;
      } else if (uCutMode == 3) {
        if (vWorldPos.z > uCutZ) discard;
      }

      // Exact analytic output-hole punch inside cycloidal discs
      if (uSkipHoles > 0.5 && uHoleCount > 0) {
        for (int i = 0; i < 16; i++) {
          if (i >= uHoleCount) break;
          if (distance(vLocalPos.xy, uHoles[i]) < uHoleR) discard;
        }
      }

      vec3 N = normalize(vWorldNorm);
      vec3 baseCol = uColor;
      if (!gl_FrontFacing) {
        N = -N;
        baseCol = mix(uColor, uCutTint, 0.35);
      }

      vec3 V = normalize(uEye - vWorldPos);
      vec3 L1 = normalize(vec3(0.55, 0.72, 0.90));
      vec3 L2 = normalize(vec3(-0.75, -0.30, 0.45));
      vec3 L3 = normalize(vec3(0.0, 0.25, -0.95));

      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0) * 0.38;
      float diff3 = max(dot(N, L3), 0.0) * 0.28;
      vec3 H = normalize(L1 + V);
      float spec = pow(max(dot(N, H), 0.0), 34.0) * 0.32;
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16;

      vec3 col = baseCol * (0.28 + 0.68 * diff1 + diff2 + diff3) + vec3(spec) + baseCol * rim;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "Shader compile error");
    }
    return sh;
  }

  // ------------------------------------------------------------------
  // Public Isometric3DViewer Class
  // ------------------------------------------------------------------
  class Iso3DViewer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true });
      this.ok = !!this.gl;

      this.yaw = -0.68;     // radians around Y
      this.pitch = 0.46;    // radians up/down
      this.distScale = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.explode = 0;     // 0..1
      this.globalCutType = 1; // 0=off, 1=quarter, 2=half, 3=axial
      this.theme = "dark";
      this.selectedPart = null;
      this.onSelectPart = null;
      this.onContextMenu = null;

      // Per-part visibility & cutaway state
      this.parts = {
        housing:       { label: "Carcasa",          color: "#64748b", visible: true, cut: true },
        pins:          { label: "Pines corona",     color: "#34d399", visible: true, cut: false },
        disc1:         { label: "Disco 1",          color: "#38bdf8", visible: true, cut: false },
        disc2:         { label: "Disco 2",          color: "#fb923c", visible: true, cut: false },
        eccentric:     { label: "Leva excéntrica",  color: "#eab308", visible: true, cut: false },
        bearings:      { label: "Rodamientos",      color: "#facc15", visible: true, cut: true },
        inputShaft:    { label: "Eje entrada",      color: "#cbd5e1", visible: true, cut: false },
        outputPins:    { label: "Pines salida",     color: "#c084fc", visible: true, cut: false },
        outputCarrier: { label: "Plato y eje sal.", color: "#a855f7", visible: true, cut: true },
      };

      this.meshes = {};
      this.dims = null;
      this.angleDeg = 0;
      this.boundRadius = 90;
      this.centerZ = 0;

      if (this.ok) {
        this._initGL();
        this._bindPointer();
      }
    }

    _initGL() {
      const gl = this.gl;
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "Program link error");
      }
      this.prog = prog;
      this.loc = {
        aPos: gl.getAttribLocation(prog, "aPos"),
        aNorm: gl.getAttribLocation(prog, "aNorm"),
        uProj: gl.getUniformLocation(prog, "uProj"),
        uView: gl.getUniformLocation(prog, "uView"),
        uModel: gl.getUniformLocation(prog, "uModel"),
        uColor: gl.getUniformLocation(prog, "uColor"),
        uCutTint: gl.getUniformLocation(prog, "uCutTint"),
        uCutMode: gl.getUniformLocation(prog, "uCutMode"),
        uCutZ: gl.getUniformLocation(prog, "uCutZ"),
        uEye: gl.getUniformLocation(prog, "uEye"),
        uHoleCount: gl.getUniformLocation(prog, "uHoleCount"),
        uHoles: gl.getUniformLocation(prog, "uHoles[0]"),
        uHoleR: gl.getUniformLocation(prog, "uHoleR"),
        uSkipHoles: gl.getUniformLocation(prog, "uSkipHoles"),
      };
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
    }

    _bindPointer() {
      let mode = null;
      let sx = 0, sy = 0, sYaw = 0, sPitch = 0, sPanX = 0, sPanY = 0;

      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
      this.canvas.addEventListener("pointerdown", (e) => {
        mode = e.button === 2 || e.shiftKey ? "pan" : "orbit";
        this.canvas.setPointerCapture(e.pointerId);
        sx = e.clientX; sy = e.clientY;
        sYaw = this.yaw; sPitch = this.pitch;
        sPanX = this.panX; sPanY = this.panY;
      });
      this.canvas.addEventListener("pointermove", (e) => {
        if (!mode) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (mode === "orbit") {
          this.yaw = sYaw - dx * 0.0085;
          this.pitch = Math.max(-1.45, Math.min(1.45, sPitch + dy * 0.0085));
        } else {
          const factor = this.boundRadius * this.distScale * 0.003;
          this.panX = sPanX - dx * factor;
          this.panY = sPanY + dy * factor;
        }
        this.render();
      });
      this.canvas.addEventListener("pointerup", (e) => {
        const wasMode = mode;
        mode = null;
        if (!wasMode) return;
        const moved = Math.hypot(e.clientX - sx, e.clientY - sy);
        if (moved < 5) {
          const picked = this.pickPart(e.clientX, e.clientY);
          if (e.button === 0 && typeof this.onSelectPart === "function") {
            this.onSelectPart(picked);
          } else if (e.button === 2 && typeof this.onContextMenu === "function") {
            this.onContextMenu(picked, e.clientX, e.clientY);
          }
        }
      });
      this.canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.distScale = Math.max(0.4, Math.min(4.0, this.distScale * (e.deltaY < 0 ? 0.89 : 1.12)));
        this.render();
      }, { passive: false });
      this.canvas.addEventListener("dblclick", () => this.resetView("iso"));
    }

    resetView(preset = "iso") {
      if (preset === "front") { this.yaw = 0; this.pitch = 0; }
      else if (preset === "side") { this.yaw = -Math.PI * 0.5; this.pitch = 0; }
      else { this.yaw = -0.68; this.pitch = 0.46; }
      this.distScale = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.render();
    }

    _uploadMesh(geom) {
      const gl = this.gl;
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.pos), gl.STATIC_DRAW);
      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.norm), gl.STATIC_DRAW);
      return { posBuf, normBuf, count: geom.pos.length / 3 };
    }

    _clearMeshes() {
      const gl = this.gl;
      const dispose = (m) => {
        if (!m) return;
        gl.deleteBuffer(m.posBuf);
        gl.deleteBuffer(m.normBuf);
      };
      for (const k of Object.keys(this.meshes)) {
        const entry = this.meshes[k];
        if (entry && entry.body) { dispose(entry.body); dispose(entry.holeWalls); }
        else dispose(entry);
      }
      this.meshes = {};
    }

    setDesign(dims, profilePts) {
      if (!this.ok || !dims || !profilePts || profilePts.length < 16) return;
      this.dims = dims;
      this._clearMeshes();

      const wTot = dims.total_housing_width_mm;
      const zCenter = wTot * 0.5;
      this.centerZ = zCenter;
      const rearT = dims.rear_wall_thickness_mm;
      const flangeT = dims.flange_thickness_mm;
      const clr = dims.axial_clearance_mm;
      const discT = dims.disc_thickness_mm;
      const discSp = dims.disc_spacing_mm;
      const carrierT = dims.output_carrier_thickness_mm;
      const stackZ0 = rearT + clr - zCenter;
      const flangeZ0 = wTot - flangeT - zCenter;
      const carrierZ0 = stackZ0 + dims.disc_stack_width_mm + clr;

      const rHIn = dims.housing_inner_radius_mm;
      const rHOut = dims.housing_outer_radius_mm;
      const rShIn = dims.input_shaft_diameter_mm * 0.5;
      const rShOut = dims.output_shaft_diameter_mm * 0.5;
      const rBrgOd = dims.eccentric_bearing_od_mm * 0.5;
      const rCam = dims.eccentric_bearing_id_mm * 0.5;
      const rOp = dims.output_pitch_radius_mm;
      const rPinOut = dims.output_pin_diameter_mm * 0.5;
      const rHole = dims.output_hole_diameter_mm * 0.5;
      const shInExt = Math.max(14, rShIn * 2.2);
      const shOutExt = Math.max(16, rShOut * 2.1);

      this.boundRadius = Math.max(rHOut, (wTot + shInExt + shOutExt) * 0.52) * 1.15;

      // 1. Housing (rear wall + outer cylinder + front flange)
      const hOuter = buildRing(rHIn, rHOut, -zCenter, wTot - zCenter, 56);
      const hRear = buildRing(rShIn + 0.6, rHIn, -zCenter, rearT - zCenter, 48);
      const hFront = buildRing(rShOut + 1.0, rHIn, flangeZ0, wTot - zCenter, 48);
      this.meshes.housingRear = this._uploadMesh(hRear);
      this.meshes.housingBody = this._uploadMesh(hOuter);
      this.meshes.housingFront = this._uploadMesh(hFront);

      // 2. Crown pins (Z)
      const pinZ0 = rearT - zCenter;
      const pinZ1 = carrierZ0 - clr;
      const pinGeoms = [];
      for (let k = 0; k < dims.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / dims.pins_Z;
        pinGeoms.push(buildCylinder(dims.pin_radius_Rr_mm, pinZ0, pinZ1, 18, dims.pitch_radius_Rp_mm * Math.cos(ang), dims.pitch_radius_Rp_mm * Math.sin(ang)));
      }
      this.meshes.pins = this._uploadMesh(mergeGeoms(pinGeoms));

      // 3. Disc 1 & holes (local frame)
      const holes1 = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count;
        holes1.push([rOp * Math.cos(ang), rOp * Math.sin(ang)]);
      }
      this.holes1Flat = new Float32Array(32);
      holes1.forEach((h, i) => { if (i < 16) { this.holes1Flat[i * 2] = h[0]; this.holes1Flat[i * 2 + 1] = h[1]; } });

      const d1 = buildCycloidalDiscMesh(profilePts, rBrgOd, -discT * 0.5, discT * 0.5, holes1, rHole);
      this.meshes.disc1 = { body: this._uploadMesh(d1.body), holeWalls: this._uploadMesh(d1.holeWalls) };
      this.d1ZMid = stackZ0 + discT * 0.5;

      // 4. Disc 2 & holes (+pi/N phase aligned with output pins!)
      const holes2 = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count + Math.PI / dims.lobes_N;
        holes2.push([rOp * Math.cos(ang), rOp * Math.sin(ang)]);
      }
      this.holes2Flat = new Float32Array(32);
      holes2.forEach((h, i) => { if (i < 16) { this.holes2Flat[i * 2] = h[0]; this.holes2Flat[i * 2 + 1] = h[1]; } });

      const d2 = buildCycloidalDiscMesh(profilePts, rBrgOd, -discT * 0.5, discT * 0.5, holes2, rHole);
      this.meshes.disc2 = { body: this._uploadMesh(d2.body), holeWalls: this._uploadMesh(d2.holeWalls) };
      this.d2ZMid = stackZ0 + discT + discSp + discT * 0.5;

      // 5. Eccentric cams (hollow: inner centered at 0, outer centered at +e in local frame, then rotated by theta!)
      this.meshes.cam1 = this._uploadMesh(buildEccentricCam(rShIn, rCam, dims.eccentricity_e_mm, 0, -discT * 0.5, discT * 0.5, 44));
      this.meshes.cam2 = this._uploadMesh(buildEccentricCam(rShIn, rCam, -dims.eccentricity_e_mm, 0, -discT * 0.5, discT * 0.5, 44));

      // 6. Bearings (annular rings concentric with each disc bore)
      this.meshes.bearing = this._uploadMesh(buildRing(rCam, rBrgOd, -discT * 0.5, discT * 0.5, 44));

      // 7. Input shaft
      const shLenEnd = stackZ0 + dims.disc_stack_width_mm;
      this.meshes.inputShaft = this._uploadMesh(buildCylinder(rShIn, -zCenter - shInExt, shLenEnd, 32));

      // 8. Output pins (in carrier frame)
      const pinOutZ0 = stackZ0 + 0.3;
      const pinOutZ1 = carrierZ0 + carrierT;
      const outPinGeoms = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count;
        outPinGeoms.push(buildCylinder(rPinOut, pinOutZ0, pinOutZ1, 18, rOp * Math.cos(ang), rOp * Math.sin(ang)));
      }
      this.meshes.outputPins = this._uploadMesh(mergeGeoms(outPinGeoms));

      // 9. Output carrier plate + output shaft
      const rCarrier = Math.min(rHIn - 1.2, rOp + dims.output_pin_diameter_mm * 1.45);
      const plate = buildCylinder(rCarrier, carrierZ0, carrierZ0 + carrierT, 52);
      const outShaft = buildCylinder(rShOut, carrierZ0 + carrierT, wTot - zCenter + shOutExt, 32);
      this.meshes.outputCarrier = this._uploadMesh(mergeGeoms([plate, outShaft]));

      this.render();
    }

    _hexToRgb(hex) {
      const h = hex.replace("#", "");
      return [
        parseInt(h.slice(0, 2), 16) / 255,
        parseInt(h.slice(2, 4), 16) / 255,
        parseInt(h.slice(4, 6), 16) / 255,
      ];
    }

    _pickColorForIndex(idx) {
      return [(idx * 25) / 255, 1.0 / 255, 1.0 / 255];
    }

    pickPart(clientX, clientY) {
      if (!this.ok || !this.dims) return null;
      const gl = this.gl;
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.floor((clientX - rect.left) * dpr);
      const py = Math.floor((rect.height - (clientY - rect.top)) * dpr);
      if (px < 0 || py < 0 || px >= this.canvas.width || py >= this.canvas.height) return null;

      const partKeys = ["housing", "pins", "inputShaft", "eccentric", "bearings", "disc1", "disc2", "outputPins", "outputCarrier"];
      const prevPickMode = this._picking;
      this._picking = true;
      this._pickIndexMap = {};
      partKeys.forEach((k, i) => { this._pickIndexMap[k] = i + 1; });

      // Render simple flat-colored pass for exact pixel picking
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this._renderScene(true);

      const pixel = new Uint8Array(4);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

      this._picking = prevPickMode;
      this.render();

      // Match closest R channel back to part index (accounting for shader lighting)
      if (pixel[0] === 0 && pixel[1] === 0 && pixel[2] === 0) return null;
      // Since shader modulates brightness, instead use unique RGB hue ratios
      // Exact fallback: draw with exact color via scissor or return best-matching part key using _pickColorRgb
      let bestKey = null;
      let bestDist = 1e9;
      partKeys.forEach((k, i) => {
        const c = this._pickColors[k];
        if (!c) return;
        const lumP = Math.max(1, pixel[0] + pixel[1] + pixel[2]);
        const lumC = Math.max(0.01, c[0] + c[1] + c[2]);
        const d =
          Math.abs(pixel[0] / lumP - c[0] / lumC) +
          Math.abs(pixel[1] / lumP - c[1] / lumC) +
          Math.abs(pixel[2] / lumP - c[2] / lumC);
        if (d < bestDist) {
          bestDist = d;
          bestKey = k;
        }
      });
      return bestDist < 0.28 ? bestKey : null;
    }

    _drawMesh(mesh, model, colorHex, cutEnabled, holeOpts = null, partKey = null) {
      if (!mesh || !mesh.count) return;
      const gl = this.gl;
      const loc = this.loc;
      gl.uniformMatrix4fv(loc.uModel, false, model);
      let rgb = this._hexToRgb(colorHex);
      if (this._picking && partKey && this._pickColors && this._pickColors[partKey]) {
        rgb = this._pickColors[partKey];
      } else if (!this._picking && this.selectedPart && this.selectedPart === partKey) {
        rgb = [Math.min(1, rgb[0] * 1.28 + 0.14), Math.min(1, rgb[1] * 1.28 + 0.14), Math.min(1, rgb[2] * 1.28 + 0.14)];
      }
      gl.uniform3fv(loc.uColor, rgb);
      gl.uniform1i(loc.uCutMode, cutEnabled ? this.globalCutType : 0);

      if (holeOpts) {
        gl.uniform1i(loc.uHoleCount, holeOpts.count);
        gl.uniform2fv(loc.uHoles, holeOpts.flat);
        gl.uniform1f(loc.uHoleR, holeOpts.radius);
        gl.uniform1f(loc.uSkipHoles, 1.0);
      } else {
        gl.uniform1f(loc.uSkipHoles, 0.0);
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    render() {
      if (!this.ok || !this.dims) return;
      const gl = this.gl;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(100, Math.floor(this.canvas.clientWidth * dpr));
      const ch = Math.max(100, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);

      const isLight = this.theme === "light";
      if (isLight) gl.clearColor(0.965, 0.976, 0.992, 1.0);
      else gl.clearColor(0.051, 0.075, 0.114, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this._renderScene(false);
    }

    _renderScene(isPickingPass) {
      const gl = this.gl;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const isLight = this.theme === "light";
      if (!this._pickColors) {
        this._pickColors = {
          housing:       [1.0, 0.0, 0.0],
          pins:          [0.0, 1.0, 0.0],
          inputShaft:    [0.0, 0.0, 1.0],
          eccentric:     [1.0, 1.0, 0.0],
          bearings:      [0.0, 1.0, 1.0],
          disc1:         [1.0, 0.0, 1.0],
          disc2:         [1.0, 0.45, 0.0],
          outputPins:    [0.5, 0.0, 1.0],
          outputCarrier: [0.0, 0.5, 1.0],
        };
      }

      const dist = this.boundRadius * 2.55 * this.distScale;
      const ex = dist * Math.cos(this.pitch) * Math.sin(this.yaw);
      const ey = dist * Math.sin(this.pitch);
      const ez = dist * Math.cos(this.pitch) * Math.cos(this.yaw);
      const eye = [ex + this.panX, ey + this.panY, ez];
      const target = [this.panX, this.panY, 0];

      const proj = Mat4.perspective(0.66, cw / ch, 1.0, dist * 10);
      const view = Mat4.lookAt(eye, target, [0, 1, 0]);

      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(this.loc.uProj, false, proj);
      gl.uniformMatrix4fv(this.loc.uView, false, view);
      gl.uniform3fv(this.loc.uEye, eye);
      gl.uniform3fv(this.loc.uCutTint, isLight ? [0.95, 0.35, 0.35] : [0.95, 0.45, 0.55]);
      gl.uniform1f(this.loc.uCutZ, 0.0);

      const d = this.dims;
      const isHousingOut = d.output_mode === "housing";
      const theta = (this.angleDeg * Math.PI) / 180;
      const ringAng = isHousingOut ? theta / d.pins_Z : 0;
      const phi1 = isHousingOut ? 0 : -theta / d.lobes_N;
      const phi2 = isHousingOut ? -Math.PI / d.lobes_N : -(theta + Math.PI) / d.lobes_N;
      const outAng = isHousingOut ? 0 : -theta / d.lobes_N;
      const e = d.eccentricity_e_mm;
      const ox1 = e * Math.cos(theta), oy1 = e * Math.sin(theta);
      const ox2 = -ox1, oy2 = -oy1;

      // Explode axial offsets (mm)
      const exp = this.explode * (d.total_housing_width_mm * 0.95 + 18);
      const zRear = -exp * 1.15;
      const zBody = -exp * 0.15;
      const zPins = -exp * 0.45;
      const zShIn = -exp * 1.45;
      const zD1 = -exp * 0.05;
      const zD2 = exp * 0.38;
      const zOutPins = exp * 0.85;
      const zCarrier = exp * 1.15;
      const zFront = exp * 1.65;

      const P = this.parts;
      const holeOpts1 = { count: d.output_pin_count, flat: this.holes1Flat, radius: d.output_hole_diameter_mm * 0.5 };
      const holeOpts2 = { count: d.output_pin_count, flat: this.holes2Flat, radius: d.output_hole_diameter_mm * 0.5 };

      // 1. Housing (rotates +theta/Z when output_mode === "housing")
      if (P.housing.visible) {
        this._drawMesh(this.meshes.housingRear, Mat4.mul(Mat4.translate(0, 0, zRear), Mat4.rotZ(ringAng)), P.housing.color, P.housing.cut, null, "housing");
        this._drawMesh(this.meshes.housingBody, Mat4.mul(Mat4.translate(0, 0, zBody), Mat4.rotZ(ringAng)), P.housing.color, P.housing.cut, null, "housing");
        this._drawMesh(this.meshes.housingFront, Mat4.mul(Mat4.translate(0, 0, zFront), Mat4.rotZ(ringAng)), P.housing.color, P.housing.cut, null, "housing");
      }

      // 2. Crown pins (rotate with housing!)
      if (P.pins.visible) {
        this._drawMesh(this.meshes.pins, Mat4.mul(Mat4.translate(0, 0, zPins), Mat4.rotZ(ringAng)), P.pins.color, P.pins.cut, null, "pins");
      }

      // 3. Input shaft
      if (P.inputShaft.visible) {
        this._drawMesh(this.meshes.inputShaft, Mat4.mul(Mat4.translate(0, 0, zShIn), Mat4.rotZ(theta)), P.inputShaft.color, P.inputShaft.cut, null, "inputShaft");
      }

      // 4. Eccentric cams (rotate rigidly with input shaft theta!)
      if (P.eccentric.visible) {
        this._drawMesh(this.meshes.cam1, Mat4.mul(Mat4.translate(0, 0, this.d1ZMid + zD1), Mat4.rotZ(theta)), P.eccentric.color, P.eccentric.cut, null, "eccentric");
        if (d.disc_count === 2) {
          this._drawMesh(this.meshes.cam2, Mat4.mul(Mat4.translate(0, 0, this.d2ZMid + zD2), Mat4.rotZ(theta)), P.eccentric.color, P.eccentric.cut, null, "eccentric");
        }
      }

      // 5. Bearings (concentric with each disc bore)
      if (P.bearings.visible) {
        this._drawMesh(this.meshes.bearing, Mat4.translate(ox1, oy1, this.d1ZMid + zD1), P.bearings.color, P.bearings.cut, null, "bearings");
        if (d.disc_count === 2) {
          this._drawMesh(this.meshes.bearing, Mat4.translate(ox2, oy2, this.d2ZMid + zD2), P.bearings.color, P.bearings.cut, null, "bearings");
        }
      }

      // 6. Disc 1
      if (P.disc1.visible && this.meshes.disc1) {
        const m1 = Mat4.mul(Mat4.translate(ox1, oy1, this.d1ZMid + zD1), Mat4.rotZ(phi1));
        this._drawMesh(this.meshes.disc1.body, m1, P.disc1.color, P.disc1.cut, holeOpts1, "disc1");
        this._drawMesh(this.meshes.disc1.holeWalls, m1, "#1e6f9f", P.disc1.cut, null, "disc1");
      }

      // 7. Disc 2
      if (d.disc_count === 2 && P.disc2.visible && this.meshes.disc2) {
        const m2 = Mat4.mul(Mat4.translate(ox2, oy2, this.d2ZMid + zD2), Mat4.rotZ(phi2));
        this._drawMesh(this.meshes.disc2.body, m2, P.disc2.color, P.disc2.cut, holeOpts2, "disc2");
        this._drawMesh(this.meshes.disc2.holeWalls, m2, "#b45309", P.disc2.cut, null, "disc2");
      }

      // 8. Output pins (fixed when output_mode === "housing")
      if (P.outputPins.visible) {
        this._drawMesh(this.meshes.outputPins, Mat4.mul(Mat4.translate(0, 0, zOutPins), Mat4.rotZ(outAng)), P.outputPins.color, P.outputPins.cut, null, "outputPins");
      }

      // 9. Output carrier plate & output shaft (fixed when output_mode === "housing")
      if (P.outputCarrier.visible) {
        this._drawMesh(this.meshes.outputCarrier, Mat4.mul(Mat4.translate(0, 0, zCarrier), Mat4.rotZ(outAng)), P.outputCarrier.color, P.outputCarrier.cut, null, "outputCarrier");
      }
    }
  }

  window.Iso3DViewer = Iso3DViewer;
})();

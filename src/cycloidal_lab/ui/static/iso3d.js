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
  // Geometry Builders (Triangles + Feature Edge Lines for CAD look!)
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

  function pushEdge(edges, a, b) {
    edges.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  }

  function buildCylinder(r, z0, z1, segs = 40, cx = 0, cy = 0) {
    const pos = [], norm = [], edges = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const x0 = cx + r * c0, y0 = cy + r * s0;
      const x1 = cx + r * c1, y1 = cy + r * s1;
      pushQuad(pos, norm,
        [x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      pushTri(pos, norm, [cx, cy, z1], [x0, y0, z1], [x1, y1, z1], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
      pushTri(pos, norm, [cx, cy, z0], [x1, y1, z0], [x0, y0, z0], [0, 0, -1], [0, 0, -1], [0, 0, -1]);
      pushEdge(edges, [x0, y0, z0], [x1, y1, z0]);
      pushEdge(edges, [x0, y0, z1], [x1, y1, z1]);
    }
    return { pos, norm, edges };
  }

  function buildRing(rIn, rOut, z0, z1, segs = 56, cx = 0, cy = 0) {
    const pos = [], norm = [], edges = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const ix0 = cx + rIn * c0, iy0 = cy + rIn * s0;
      const ix1 = cx + rIn * c1, iy1 = cy + rIn * s1;
      const ox0 = cx + rOut * c0, oy0 = cy + rOut * s0;
      const ox1 = cx + rOut * c1, oy1 = cy + rOut * s1;
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ox1, oy1, z0], [ox1, oy1, z1], [ox0, oy0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [-c1, -s1, 0], [-c0, -s0, 0], [-c0, -s0, 0], [-c1, -s1, 0]
      );
      pushQuad(pos, norm,
        [ix0, iy0, z1], [ox0, oy0, z1], [ox1, oy1, z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ix0, iy0, z0], [ix1, iy1, z0], [ox1, oy1, z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
      pushEdge(edges, [ox0, oy0, z0], [ox1, oy1, z0]);
      pushEdge(edges, [ox0, oy0, z1], [ox1, oy1, z1]);
      pushEdge(edges, [ix0, iy0, z0], [ix1, iy1, z0]);
      pushEdge(edges, [ix0, iy0, z1], [ix1, iy1, z1]);
    }
    return { pos, norm, edges };
  }

  function buildEccentricCam(rIn, rOut, ox, oy, z0, z1, segs = 48) {
    const pos = [], norm = [], edges = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (2 * Math.PI * i) / segs;
      const a1 = (2 * Math.PI * (i + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const ix0 = rIn * c0, iy0 = rIn * s0;
      const ix1 = rIn * c1, iy1 = rIn * s1;
      const ox0 = ox + rOut * c0, oy0 = oy + rOut * s0;
      const ox1 = ox + rOut * c1, oy1 = oy + rOut * s1;
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ox1, oy1, z0], [ox1, oy1, z1], [ox0, oy0, z1],
        [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], [c0, s0, 0]
      );
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [-c1, -s1, 0], [-c0, -s0, 0], [-c0, -s0, 0], [-c1, -s1, 0]
      );
      pushQuad(pos, norm,
        [ix0, iy0, z1], [ox0, oy0, z1], [ox1, oy1, z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      pushQuad(pos, norm,
        [ox0, oy0, z0], [ix0, iy0, z0], [ix1, iy1, z0], [ox1, oy1, z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
      pushEdge(edges, [ox0, oy0, z0], [ox1, oy1, z0]);
      pushEdge(edges, [ox0, oy0, z1], [ox1, oy1, z1]);
      pushEdge(edges, [ix0, iy0, z0], [ix1, iy1, z0]);
      pushEdge(edges, [ix0, iy0, z1], [ix1, iy1, z1]);
    }
    return { pos, norm, edges };
  }

  function buildCycloidalDiscMesh(profilePts, rBore, z0, z1, holes, rHole) {
    const pos = [], norm = [], edges = [];
    const n = profilePts.length;
    const step = Math.max(1, Math.floor(n / 240));
    const pts = [];
    for (let i = 0; i < n; i += step) pts.push(profilePts[i]);
    const m = pts.length;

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

      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const dl = Math.hypot(dx, dy) || 1;
      const nx = dy / dl, ny = -dx / dl;
      pushQuad(pos, norm,
        [p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1],
        [nx, ny, 0], [nx, ny, 0], [nx, ny, 0], [nx, ny, 0]
      );
      const ic0 = -Math.cos(a0), is0 = -Math.sin(a0);
      const ic1 = -Math.cos(a1), is1 = -Math.sin(a1);
      pushQuad(pos, norm,
        [ix1, iy1, z0], [ix0, iy0, z0], [ix0, iy0, z1], [ix1, iy1, z1],
        [ic1, is1, 0], [ic0, is0, 0], [ic0, is0, 0], [ic1, is1, 0]
      );
      pushQuad(pos, norm,
        [ix0, iy0, z1], [p0[0], p0[1], z1], [p1[0], p1[1], z1], [ix1, iy1, z1],
        [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]
      );
      pushQuad(pos, norm,
        [p0[0], p0[1], z0], [ix0, iy0, z0], [ix1, iy1, z0], [p1[0], p1[1], z0],
        [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]
      );
      pushEdge(edges, [p0[0], p0[1], z0], [p1[0], p1[1], z0]);
      pushEdge(edges, [p0[0], p0[1], z1], [p1[0], p1[1], z1]);
      pushEdge(edges, [ix0, iy0, z0], [ix1, iy1, z0]);
      pushEdge(edges, [ix0, iy0, z1], [ix1, iy1, z1]);
    }

    const holeWalls = { pos: [], norm: [], edges: [] };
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
        pushEdge(edges, [x0, y0, z0], [x1, y1, z0]);
        pushEdge(edges, [x0, y0, z1], [x1, y1, z1]);
      }
    }

    return { body: { pos, norm, edges }, holeWalls };
  }

  function mergeGeoms(list) {
    const pos = [], norm = [], edges = [];
    for (const g of list) {
      for (let i = 0; i < g.pos.length; i++) pos.push(g.pos[i]);
      for (let i = 0; i < g.norm.length; i++) norm.push(g.norm[i]);
      if (g.edges) {
        for (let i = 0; i < g.edges.length; i++) edges.push(g.edges[i]);
      }
    }
    return { pos, norm, edges };
  }

  // ------------------------------------------------------------------
  // WebGL Shaders (Phong + CAD Edges + X-Ray + Exact Unlit Pick Pass)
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
    uniform float uAlpha;
    uniform int uFlatMode;    // 0=lit CAD surface, 1=flat line/pick color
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
      if (uCutMode == 1) {
        if (vWorldPos.x > 0.0 && vWorldPos.y > 0.0) discard;
      } else if (uCutMode == 2) {
        if (vWorldPos.y > 0.0) discard;
      } else if (uCutMode == 3) {
        if (vWorldPos.z > uCutZ) discard;
      }

      if (uSkipHoles > 0.5 && uHoleCount > 0) {
        for (int i = 0; i < 16; i++) {
          if (i >= uHoleCount) break;
          if (distance(vLocalPos.xy, uHoles[i]) < uHoleR) discard;
        }
      }

      if (uFlatMode == 1) {
        gl_FragColor = vec4(uColor, uAlpha);
        return;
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
      float spec = pow(max(dot(N, H), 0.0), 38.0) * 0.35;
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.15;

      vec3 col = baseCol * (0.30 + 0.66 * diff1 + diff2 + diff3) + vec3(spec) + baseCol * rim;
      gl_FragColor = vec4(col, uAlpha);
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
  // Public Iso3DViewer Class
  // ------------------------------------------------------------------
  class Iso3DViewer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true });
      this.ok = !!this.gl;

      this.yaw = 0.62;
      this.pitch = 0.40;
      this.distScale = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.explode = 0;
      this.globalCutType = 1; // 0=off, 1=quarter, 2=half, 3=axial
      this.visualStyle = "shaded_edges"; // "shaded_edges" | "shaded" | "xray" | "wireframe"
      this.theme = "dark";
      this.selectedPart = null;
      this.onSelectPart = null;
      this.onContextMenu = null;
      this.onCameraChange = null;

      this.parts = {
        housing:       { label: "Carcasa",          color: "#6b7380", visible: true, cut: true },
        pins:          { label: "Pines corona",     color: "#5f9177", visible: true, cut: false },
        disc1:         { label: "Disco 1",          color: "#5482ad", visible: true, cut: false },
        disc2:         { label: "Disco 2",          color: "#b87a52", visible: true, cut: false },
        eccentric:     { label: "Leva excéntrica",  color: "#b3954d", visible: true, cut: false },
        bearings:      { label: "Rodamientos",      color: "#c4ab6a", visible: true, cut: true },
        inputShaft:    { label: "Eje entrada",      color: "#aeb6c2", visible: true, cut: false },
        outputPins:    { label: "Pines salida",     color: "#8875a8", visible: true, cut: false },
        outputCarrier: { label: "Plato y eje sal.", color: "#766694", visible: true, cut: true },
      };

      this.meshes = {};
      this.dims = null;
      this.angleDeg = 0;
      this.boundRadius = 90;
      this.centerZ = 0;
      this.caeData = null;     // latest simulation result dict
      this.caeMode = null;     // null | "stress" | "fs" | "load"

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
        uAlpha: gl.getUniformLocation(prog, "uAlpha"),
        uFlatMode: gl.getUniformLocation(prog, "uFlatMode"),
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

      // Tiny dummy normal buffer for edge-line pass
      this._zeroNormBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this._zeroNormBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1]), gl.STATIC_DRAW);
    }

    _notifyCam() {
      if (typeof this.onCameraChange === "function") {
        this.onCameraChange(this.yaw, this.pitch);
      }
    }

    _bindPointer() {
      let mode = null;
      let sx = 0, sy = 0, sYaw = 0, sPitch = 0, sPanX = 0, sPanY = 0;

      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
      this.canvas.addEventListener("pointerdown", (e) => {
        mode = e.button === 1 || e.button === 2 || e.shiftKey ? "pan" : "orbit";
        if (e.button === 1) e.preventDefault();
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
          this.pitch = Math.max(-1.50, Math.min(1.50, sPitch + dy * 0.0085));
          this._notifyCam();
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
        this.distScale = Math.max(0.35, Math.min(4.5, this.distScale * (e.deltaY < 0 ? 0.89 : 1.12)));
        this.render();
      }, { passive: false });
      this.canvas.addEventListener("dblclick", () => this.resetView("iso"));
    }

    resetView(preset = "iso") {
      if (preset === "front") { this.yaw = 0; this.pitch = 0; }
      else if (preset === "back") { this.yaw = Math.PI; this.pitch = 0; }
      else if (preset === "side" || preset === "right") { this.yaw = Math.PI * 0.5; this.pitch = 0; }
      else if (preset === "left") { this.yaw = -Math.PI * 0.5; this.pitch = 0; }
      else if (preset === "top") { this.yaw = 0; this.pitch = 1.48; }
      else if (preset === "bottom") { this.yaw = 0; this.pitch = -1.48; }
      else { this.yaw = 0.62; this.pitch = 0.40; }
      this.distScale = 1.0;
      this.panX = 0;
      this.panY = 0;
      this._notifyCam();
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
      let edgeBuf = null, edgeCount = 0;
      if (geom.edges && geom.edges.length > 0) {
        edgeBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.edges), gl.STATIC_DRAW);
        edgeCount = geom.edges.length / 3;
      }
      return { posBuf, normBuf, count: geom.pos.length / 3, edgeBuf, edgeCount };
    }

    _clearMeshes() {
      const gl = this.gl;
      const dispose = (m) => {
        if (!m) return;
        gl.deleteBuffer(m.posBuf);
        gl.deleteBuffer(m.normBuf);
        if (m.edgeBuf) gl.deleteBuffer(m.edgeBuf);
      };
      for (const k of Object.keys(this.meshes)) {
        const entry = this.meshes[k];
        if (Array.isArray(entry)) entry.forEach(dispose);
        else if (entry && entry.body) { dispose(entry.body); dispose(entry.holeWalls); }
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
      // Third-angle CAD projection: Input + Disc 1 toward +Z (FRONT), Disc 2 + Output toward -Z (BACK)
      // Matches 2D VISTA FRONTAL (Disc 1 in front, +X right, +Y up) and CORTE A-A (Input left, Output right) 1-to-1!
      const toZ = (xAxial) => zCenter - xAxial;
      const stackX0 = rearT + clr;
      const flangeX0 = wTot - flangeT;
      const carrierX0 = stackX0 + dims.disc_stack_width_mm + clr;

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

      const hOuter = buildRing(rHIn, rHOut, toZ(wTot), toZ(0), 56);
      const hRear = buildRing(rShIn + 0.6, rHIn, toZ(rearT), toZ(0), 48);
      const hFront = buildRing(rShOut + 1.0, rHIn, toZ(wTot), toZ(flangeX0), 48);
      this.meshes.housingRear = this._uploadMesh(hRear);
      this.meshes.housingBody = this._uploadMesh(hOuter);
      this.meshes.housingFront = this._uploadMesh(hFront);

      const pinZ0 = toZ(carrierX0 - clr);
      const pinZ1 = toZ(rearT);
      const pinGeoms = [];
      this.meshes.ringPinList = [];
      for (let k = 0; k < dims.pins_Z; k++) {
        const ang = (2 * Math.PI * k) / dims.pins_Z;
        const gPin = buildCylinder(dims.pin_radius_Rr_mm, pinZ0, pinZ1, 18, dims.pitch_radius_Rp_mm * Math.cos(ang), dims.pitch_radius_Rp_mm * Math.sin(ang));
        pinGeoms.push(gPin);
        this.meshes.ringPinList.push(this._uploadMesh(gPin));
      }
      this.meshes.pins = this._uploadMesh(mergeGeoms(pinGeoms));

      const holes1 = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count;
        holes1.push([rOp * Math.cos(ang), rOp * Math.sin(ang)]);
      }
      this.holes1Flat = new Float32Array(32);
      holes1.forEach((h, i) => { if (i < 16) { this.holes1Flat[i * 2] = h[0]; this.holes1Flat[i * 2 + 1] = h[1]; } });

      const d1 = buildCycloidalDiscMesh(profilePts, rBrgOd, -discT * 0.5, discT * 0.5, holes1, rHole);
      this.meshes.disc1 = { body: this._uploadMesh(d1.body), holeWalls: this._uploadMesh(d1.holeWalls) };
      this.d1ZMid = toZ(stackX0 + discT * 0.5);

      const holes2 = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count + Math.PI / dims.lobes_N;
        holes2.push([rOp * Math.cos(ang), rOp * Math.sin(ang)]);
      }
      this.holes2Flat = new Float32Array(32);
      holes2.forEach((h, i) => { if (i < 16) { this.holes2Flat[i * 2] = h[0]; this.holes2Flat[i * 2 + 1] = h[1]; } });

      const d2 = buildCycloidalDiscMesh(profilePts, rBrgOd, -discT * 0.5, discT * 0.5, holes2, rHole);
      this.meshes.disc2 = { body: this._uploadMesh(d2.body), holeWalls: this._uploadMesh(d2.holeWalls) };
      this.d2ZMid = toZ(stackX0 + discT + discSp + discT * 0.5);

      this.meshes.cam1 = this._uploadMesh(buildEccentricCam(rShIn, rCam, dims.eccentricity_e_mm, 0, -discT * 0.5, discT * 0.5, 44));
      this.meshes.cam2 = this._uploadMesh(buildEccentricCam(rShIn, rCam, -dims.eccentricity_e_mm, 0, -discT * 0.5, discT * 0.5, 44));
      this.meshes.bearing = this._uploadMesh(buildRing(rCam, rBrgOd, -discT * 0.5, discT * 0.5, 44));

      const shLenEnd = stackX0 + dims.disc_stack_width_mm;
      this.meshes.inputShaft = this._uploadMesh(buildCylinder(rShIn, toZ(shLenEnd), toZ(-shInExt), 32));

      const pinOutZ0 = toZ(carrierX0 + carrierT);
      const pinOutZ1 = toZ(stackX0 + 0.3);
      const outPinGeoms = [];
      this.meshes.outPinList = [];
      for (let m = 0; m < dims.output_pin_count; m++) {
        const ang = (2 * Math.PI * m) / dims.output_pin_count;
        const gOut = buildCylinder(rPinOut, pinOutZ0, pinOutZ1, 18, rOp * Math.cos(ang), rOp * Math.sin(ang));
        outPinGeoms.push(gOut);
        this.meshes.outPinList.push(this._uploadMesh(gOut));
      }
      this.meshes.outputPins = this._uploadMesh(mergeGeoms(outPinGeoms));

      const rCarrier = Math.min(rHIn - 1.2, rOp + dims.output_pin_diameter_mm * 1.45);
      const plate = buildCylinder(rCarrier, toZ(carrierX0 + carrierT), toZ(carrierX0), 52);
      const outShaft = buildCylinder(rShOut, toZ(wTot + shOutExt), toZ(carrierX0 + carrierT), 32);
      this.meshes.outputCarrier = this._uploadMesh(mergeGeoms([plate, outShaft]));

      this._notifyCam();
      this.render();
    }

    setCaeMode(simRes, mode = "stress") {
      this.caeData = simRes || null;
      this.caeMode = simRes ? mode : null;
      this.render();
    }

    computeDynamicPinLoads(angleDeg = this.angleDeg) {
      if (!this.dims || !this.caeData) return null;
      const d = this.dims;
      const Z = d.pins_Z;
      const N = d.lobes_N;
      const Rp = d.pitch_radius_Rp_mm;
      const k1 = d.k1_factor;
      const e = d.eccentricity_e_mm;
      const nOut = d.output_pin_count;
      const rOut = d.output_pitch_radius_mm;
      const tPerDiscNm = this.caeData.power?.torque_per_disc_nm ?? 0;
      const tMm = tPerDiscNm * 1000.0;
      const theta = (angleDeg * Math.PI) / 180;
      const isHousingOut = d.output_mode === "housing";
      const ringAng = isHousingOut ? theta / Z : 0;
      const outAng = isHousingOut ? 0 : -theta / N;

      // Smooth Malhotra / Shin & Kwon traveling load wave at input angle theta (no Z*psi flicker!)
      const lPos = new Array(Z).fill(0);
      let denomRing = 0;
      for (let k = 0; k < Z; k++) {
        const angWorld = (2 * Math.PI * k) / Z + ringAng;
        const phi = angWorld - theta;
        const s = Math.sin(phi);
        if (s > 0) {
          const arm = (Rp * s) / Math.sqrt(Math.max(1e-9, 1.0 + k1 * k1 - 2.0 * k1 * Math.cos(phi)));
          lPos[k] = arm;
          denomRing += arm * arm;
        }
      }
      const ringForces = lPos.map((l) => (denomRing > 1e-9 && tMm > 0 ? (tMm / denomRing) * l : 0));

      // Smooth sinusoidal output pin load wave at angle theta
      const sArr = new Array(nOut).fill(0);
      let denomOut = 0;
      for (let m = 0; m < nOut; m++) {
        const angWorld = (2 * Math.PI * m) / nOut + outAng;
        const psi = angWorld - theta;
        const sv = Math.max(0, Math.sin(psi));
        sArr[m] = sv;
        denomOut += sv * sv;
      }
      denomOut *= rOut;
      let outForces;
      if (denomOut > 1e-9 && tMm > 0) {
        const fScale = tMm / denomOut;
        outForces = sArr.map((sv) => fScale * sv);
      } else if (tMm > 0 && rOut > 0) {
        const fEach = tMm / (Math.max(1, Math.floor(nOut / 2)) * rOut);
        outForces = sArr.map((_, i) => (i === 0 ? fEach : 0));
      } else {
        outForces = new Array(nOut).fill(0);
      }

      // Constant reference peak scales so 3D colors & bar charts never jump vertically
      const fRingPeak = Math.max(1e-6, ...ringForces);
      const fOutPeak = Math.max(1e-6, ...outForces);
      const ringScaleMax = Math.max(fRingPeak, (tMm / Math.max(1, Z * 0.25 * Rp)) * 1.05);
      const outScaleMax = Math.max(fOutPeak, this.caeData.forces?.f_out_max_n || 0);

      return {
        ringForces,
        outForces,
        fRingMax: fRingPeak,
        fOutMax: fOutPeak,
        ringScaleMax,
        outScaleMax,
      };
    }

    _feaRainbowHex(t) {
      const x = Math.max(0, Math.min(1, t));
      const stops = [
        [0.00, [37, 99, 235]],   // #2563eb Blue (low stress / high FS)
        [0.25, [6, 182, 212]],   // #06b6d4 Cyan
        [0.50, [34, 197, 94]],   // #22c55e Green
        [0.75, [245, 158, 11]],  // #f59e0b Amber
        [1.00, [239, 68, 68]],   // #ef4444 Red (high stress / low FS)
      ];
      let a = stops[0], b = stops[stops.length - 1];
      for (let i = 0; i < stops.length - 1; i++) {
        if (x >= stops[i][0] && x <= stops[i + 1][0]) { a = stops[i]; b = stops[i + 1]; break; }
      }
      const u = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
      const r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * u);
      const g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * u);
      const bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * u);
      return "#" + [r, g, bl].map((v) => v.toString(16).padStart(2, "0")).join("");
    }

    _caePartColor(partKey, fallbackHex) {
      if (!this.caeData || !this.caeMode) return fallbackHex;
      const sim = this.caeData;
      const byId = Object.fromEntries((sim.checks || []).map((c) => [c.id, c]));
      const util = (id) => {
        const c = byId[id];
        return c && c.limit > 0 ? Math.min(1.0, c.stress / c.limit) : 0.05;
      };
      const fsOf = (id) => {
        const c = byId[id];
        return c ? c.fs : 10.0;
      };
      const fsToHeat = (fs) => {
        const tgt = Math.max(1.0, sim.target_fs || 1.5);
        if (fs <= 1.0) return 1.0;
        if (fs <= tgt) return 0.72 + 0.28 * ((tgt - fs) / Math.max(0.1, tgt - 1.0));
        if (fs <= tgt * 2.5) return 0.30 + 0.42 * (1 - (fs - tgt) / (tgt * 1.5));
        return Math.max(0.02, 0.30 * Math.exp(-(fs - tgt * 2.5) / 6));
      };

      if (partKey === "housing") return "#586273";
      if (this.caeMode === "load") {
        if (partKey === "disc1" || partKey === "disc2") return "#4a6580";
        if (partKey === "bearings") return this._feaRainbowHex(Math.min(1, (sim.forces?.f_ecc_radial_n || 0) / Math.max(1, (sim.forces?.bearing_c_est_n || 1000) * 0.35)));
        return "#475569";
      }

      const mapStress = {
        disc1: Math.max(util("hertz_ring"), util("hertz_out"), util("disc_web")),
        disc2: Math.max(util("hertz_ring"), util("hertz_out"), util("disc_web")),
        pins: Math.max(util("hertz_ring"), util("pin_ring_vm")),
        outputPins: Math.max(util("hertz_out"), util("pin_out_vm")),
        inputShaft: util("shaft_in"),
        eccentric: util("shaft_in") * 0.9,
        outputCarrier: Math.max(util("shaft_out"), util("carrier_bearing")),
        bearings: Math.min(1, Math.max(0.08, 1 - Math.log10(Math.max(10, sim.forces?.bearing_l10h || 10000)) / 5.5)),
      };
      const mapFs = {
        disc1: Math.min(fsOf("hertz_ring"), fsOf("hertz_out"), fsOf("disc_web")),
        disc2: Math.min(fsOf("hertz_ring"), fsOf("hertz_out"), fsOf("disc_web")),
        pins: Math.min(fsOf("hertz_ring"), fsOf("pin_ring_vm")),
        outputPins: Math.min(fsOf("hertz_out"), fsOf("pin_out_vm")),
        inputShaft: fsOf("shaft_in"),
        eccentric: fsOf("shaft_in"),
        outputCarrier: Math.min(fsOf("shaft_out"), fsOf("carrier_bearing")),
        bearings: (sim.forces?.bearing_l10h || 10000) >= 10000 ? 5.0 : (sim.forces?.bearing_l10h || 1000) >= 2000 ? 1.8 : 0.8,
      };
      const heat = this.caeMode === "fs" ? fsToHeat(mapFs[partKey] ?? 10) : (mapStress[partKey] ?? 0.05);
      return this._feaRainbowHex(heat);
    }

    _hexToRgb(hex) {
      const h = hex.replace("#", "");
      return [
        parseInt(h.slice(0, 2), 16) / 255,
        parseInt(h.slice(2, 4), 16) / 255,
        parseInt(h.slice(4, 6), 16) / 255,
      ];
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
      this._picking = true;
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this._renderScene();

      const pixel = new Uint8Array(4);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      this._picking = false;
      this.render();

      // Exact unlit ID encoded in R channel: idx * 25 (25, 50, 75, ..., 225)
      if (pixel[0] < 12) return null;
      const idx = Math.round(pixel[0] / 25) - 1;
      return idx >= 0 && idx < partKeys.length ? partKeys[idx] : null;
    }

    _drawMesh(mesh, model, colorHex, cutEnabled, holeOpts = null, partKey = null) {
      if (!mesh || !mesh.count) return;
      const gl = this.gl;
      const loc = this.loc;
      const style = this.visualStyle;
      const isWireOnly = !this._picking && style === "wireframe";
      const isXray = !this._picking && style === "xray";
      const showEdges = !this._picking && (style === "shaded_edges" || style === "wireframe" || style === "xray");

      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniform1i(loc.uCutMode, cutEnabled ? this.globalCutType : 0);

      if (holeOpts) {
        gl.uniform1i(loc.uHoleCount, holeOpts.count);
        gl.uniform2fv(loc.uHoles, holeOpts.flat);
        gl.uniform1f(loc.uHoleR, holeOpts.radius);
        gl.uniform1f(loc.uSkipHoles, 1.0);
      } else {
        gl.uniform1f(loc.uSkipHoles, 0.0);
      }

      // Surface pass
      if (!isWireOnly) {
        let rgb = this._hexToRgb(colorHex);
        if (this._picking && partKey && this._pickIds && this._pickIds[partKey]) {
          rgb = [this._pickIds[partKey] / 255, 0, 0];
          gl.uniform1i(loc.uFlatMode, 1);
          gl.uniform1f(loc.uAlpha, 1.0);
        } else {
          if (this.selectedPart && this.selectedPart === partKey) {
            rgb = [Math.min(1, rgb[0] * 1.25 + 0.16), Math.min(1, rgb[1] * 1.25 + 0.16), Math.min(1, rgb[2] * 1.25 + 0.16)];
          }
          gl.uniform1i(loc.uFlatMode, 0);
          const xrayAlpha = partKey === "housing" ? 0.24 : partKey === "outputCarrier" ? 0.38 : 0.62;
          gl.uniform1f(loc.uAlpha, isXray ? xrayAlpha : 1.0);
        }
        gl.uniform3fv(loc.uColor, rgb);

        if (showEdges) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(1.0, 1.0);
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
        gl.enableVertexAttribArray(loc.aPos);
        gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
        gl.enableVertexAttribArray(loc.aNorm);
        gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        if (showEdges) gl.disable(gl.POLYGON_OFFSET_FILL);
      }

      // Crisp CAD feature-edge pass (Inventor / SolidWorks Shaded-with-Edges)
      if (showEdges && mesh.edgeBuf && mesh.edgeCount > 0) {
        gl.uniform1i(loc.uFlatMode, 1);
        gl.uniform1f(loc.uSkipHoles, 0.0);
        const isSel = this.selectedPart && this.selectedPart === partKey;
        const baseRgb = this._hexToRgb(colorHex);
        const edgeCol = isSel
          ? [0.22, 0.78, 1.0]
          : isWireOnly
            ? baseRgb
            : this.theme === "light"
              ? [baseRgb[0] * 0.28, baseRgb[1] * 0.30, baseRgb[2] * 0.35]
              : [baseRgb[0] * 0.25, baseRgb[1] * 0.28, baseRgb[2] * 0.34];
        gl.uniform3fv(loc.uColor, edgeCol);
        gl.uniform1f(loc.uAlpha, isXray ? 0.55 : 0.92);

        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.edgeBuf);
        gl.enableVertexAttribArray(loc.aPos);
        gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

        gl.disableVertexAttribArray(loc.aNorm);
        gl.vertexAttrib3f(loc.aNorm, 0, 0, 1);

        gl.drawArrays(gl.LINES, 0, mesh.edgeCount);
      }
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
      if (isLight) gl.clearColor(0.955, 0.968, 0.985, 1.0);
      else gl.clearColor(0.106, 0.125, 0.157, 1.0);

      if (this.visualStyle === "xray") {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        this._renderScene();
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        this._renderScene();
      }
    }

    _renderScene() {
      const gl = this.gl;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const isLight = this.theme === "light";
      if (!this._pickIds) {
        this._pickIds = {
          housing: 25,
          pins: 50,
          inputShaft: 75,
          eccentric: 100,
          bearings: 125,
          disc1: 150,
          disc2: 175,
          outputPins: 200,
          outputCarrier: 225,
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

      const exp = this.explode * (d.total_housing_width_mm * 0.95 + 18);
      const zRear = exp * 1.15;
      const zBody = exp * 0.15;
      const zPins = exp * 0.45;
      const zShIn = exp * 1.45;
      const zD1 = exp * 0.05;
      const zD2 = -exp * 0.38;
      const zOutPins = -exp * 0.85;
      const zCarrier = -exp * 1.15;
      const zFront = -exp * 1.65;

      const P = this.parts;
      const holeOpts1 = { count: d.output_pin_count, flat: this.holes1Flat, radius: d.output_hole_diameter_mm * 0.5 };
      const holeOpts2 = { count: d.output_pin_count, flat: this.holes2Flat, radius: d.output_hole_diameter_mm * 0.5 };

      const colOf = (k) => this._caePartColor(k, P[k].color);

      // Draw internal parts first so X-Ray blending looks crisp from inside out
      if (P.inputShaft.visible) {
        this._drawMesh(this.meshes.inputShaft, Mat4.mul(Mat4.translate(0, 0, zShIn), Mat4.rotZ(theta)), colOf("inputShaft"), P.inputShaft.cut, null, "inputShaft");
      }
      if (P.eccentric.visible) {
        const eccCol = colOf("eccentric");
        this._drawMesh(this.meshes.cam1, Mat4.mul(Mat4.translate(0, 0, this.d1ZMid + zD1), Mat4.rotZ(theta)), eccCol, P.eccentric.cut, null, "eccentric");
        if (d.disc_count === 2) {
          this._drawMesh(this.meshes.cam2, Mat4.mul(Mat4.translate(0, 0, this.d2ZMid + zD2), Mat4.rotZ(theta)), eccCol, P.eccentric.cut, null, "eccentric");
        }
      }
      if (P.bearings.visible) {
        const brgCol = colOf("bearings");
        this._drawMesh(this.meshes.bearing, Mat4.translate(ox1, oy1, this.d1ZMid + zD1), brgCol, P.bearings.cut, null, "bearings");
        if (d.disc_count === 2) {
          this._drawMesh(this.meshes.bearing, Mat4.translate(ox2, oy2, this.d2ZMid + zD2), brgCol, P.bearings.cut, null, "bearings");
        }
      }
      if (P.disc1.visible && this.meshes.disc1) {
        const m1 = Mat4.mul(Mat4.translate(ox1, oy1, this.d1ZMid + zD1), Mat4.rotZ(phi1));
        const d1Col = colOf("disc1");
        this._drawMesh(this.meshes.disc1.body, m1, d1Col, P.disc1.cut, holeOpts1, "disc1");
        this._drawMesh(this.meshes.disc1.holeWalls, m1, this.caeMode ? d1Col : "#2f5f87", P.disc1.cut, null, "disc1");
      }
      if (d.disc_count === 2 && P.disc2.visible && this.meshes.disc2) {
        const m2 = Mat4.mul(Mat4.translate(ox2, oy2, this.d2ZMid + zD2), Mat4.rotZ(phi2));
        const d2Col = colOf("disc2");
        this._drawMesh(this.meshes.disc2.body, m2, d2Col, P.disc2.cut, holeOpts2, "disc2");
        this._drawMesh(this.meshes.disc2.holeWalls, m2, this.caeMode ? d2Col : "#965d3a", P.disc2.cut, null, "disc2");
      }
      const dynLoads = this.caeMode && this.caeData ? this.computeDynamicPinLoads(this.angleDeg) : null;

      if (P.pins.visible) {
        const mPins = Mat4.mul(Mat4.translate(0, 0, zPins), Mat4.rotZ(ringAng));
        if (this.caeMode && this.caeData && this.meshes.ringPinList && this.meshes.ringPinList.length === d.pins_Z) {
          const rf = dynLoads ? dynLoads.ringForces : (this.caeData.forces?.ring_forces || []);
          const maxF = Math.max(1e-6, dynLoads ? dynLoads.fRingMax : 0, ...rf);
          const baseCol = colOf("pins");
          const byId = Object.fromEntries((this.caeData.checks || []).map((c) => [c.id, c]));
          const maxUtil = byId.hertz_ring && byId.hertz_ring.limit > 0 ? Math.min(1, byId.hertz_ring.stress / byId.hertz_ring.limit) : 0.4;
          for (let k = 0; k < d.pins_Z; k++) {
            const frac = (rf[k] || 0) / maxF;
            const cHex = this.caeMode === "load"
              ? this._feaRainbowHex(frac)
              : this.caeMode === "stress"
                ? this._feaRainbowHex(Math.min(1, frac * Math.max(0.35, maxUtil)))
                : frac > 0.05 ? baseCol : "#2563eb";
            this._drawMesh(this.meshes.ringPinList[k], mPins, cHex, P.pins.cut, null, "pins");
          }
        } else {
          this._drawMesh(this.meshes.pins, mPins, colOf("pins"), P.pins.cut, null, "pins");
        }
      }
      if (P.outputPins.visible) {
        const mOut = Mat4.mul(Mat4.translate(0, 0, zOutPins), Mat4.rotZ(outAng));
        if (this.caeMode && this.caeData && this.meshes.outPinList && this.meshes.outPinList.length === d.output_pin_count) {
          const of = dynLoads ? dynLoads.outForces : (this.caeData.forces?.out_forces || []);
          const maxF = Math.max(1e-6, dynLoads ? dynLoads.fOutMax : 0, ...of);
          const baseCol = colOf("outputPins");
          const byId = Object.fromEntries((this.caeData.checks || []).map((c) => [c.id, c]));
          const maxUtil = byId.hertz_out && byId.hertz_out.limit > 0 ? Math.min(1, byId.hertz_out.stress / byId.hertz_out.limit) : 0.4;
          for (let m = 0; m < d.output_pin_count; m++) {
            const frac = (of[m] || 0) / maxF;
            const cHex = this.caeMode === "load"
              ? this._feaRainbowHex(frac)
              : this.caeMode === "stress"
                ? this._feaRainbowHex(Math.min(1, frac * Math.max(0.35, maxUtil)))
                : frac > 0.05 ? baseCol : "#2563eb";
            this._drawMesh(this.meshes.outPinList[m], mOut, cHex, P.outputPins.cut, null, "outputPins");
          }
        } else {
          this._drawMesh(this.meshes.outputPins, mOut, colOf("outputPins"), P.outputPins.cut, null, "outputPins");
        }
      }
      if (P.outputCarrier.visible) {
        this._drawMesh(this.meshes.outputCarrier, Mat4.mul(Mat4.translate(0, 0, zCarrier), Mat4.rotZ(outAng)), colOf("outputCarrier"), P.outputCarrier.cut, null, "outputCarrier");
      }
      if (P.housing.visible) {
        const hCol = colOf("housing");
        this._drawMesh(this.meshes.housingRear, Mat4.mul(Mat4.translate(0, 0, zRear), Mat4.rotZ(ringAng)), hCol, P.housing.cut, null, "housing");
        this._drawMesh(this.meshes.housingBody, Mat4.mul(Mat4.translate(0, 0, zBody), Mat4.rotZ(ringAng)), hCol, P.housing.cut, null, "housing");
        this._drawMesh(this.meshes.housingFront, Mat4.mul(Mat4.translate(0, 0, zFront), Mat4.rotZ(ringAng)), hCol, P.housing.cut, null, "housing");
      }
    }
  }

  window.Iso3DViewer = Iso3DViewer;
})();

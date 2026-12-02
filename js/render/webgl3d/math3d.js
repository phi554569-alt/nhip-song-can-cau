/**
 * Lightweight zero-dependency 3D Math & Procedural Low-Poly Mesh Builder for WebGL 1.0.
 * Vertex format (interleaved Float32Array, stride = 10 floats = 40 bytes):
 *   [x, y, z,  nx, ny, nz,  r, g, b,  emissive]
 */

export const VERTEX_STRIDE = 10;

export const Mat4 = {
  create() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },

  perspective(out, fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad * 0.5);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / Math.max(0.001, aspect);
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  },

  lookAt(out, eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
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

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },

  multiply(out, a, b) {
    for (let col = 0; col < 4; col++) {
      const b0 = b[col * 4];
      const b1 = b[col * 4 + 1];
      const b2 = b[col * 4 + 2];
      const b3 = b[col * 4 + 3];
      out[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  },

  invert(out, a) {
    const a00 = a[0],  a01 = a[1],  a02 = a[2],  a03 = a[3];
    const a10 = a[4],  a11 = a[5],  a12 = a[6],  a13 = a[7];
    const a20 = a[8],  a21 = a[9],  a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-12) return null;
    det = 1.0 / det;

    out[0]  = ( a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1]  = ( a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2]  = ( a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3]  = ( a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4]  = ( a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5]  = ( a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6]  = ( a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7]  = ( a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8]  = ( a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9]  = ( a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = ( a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = ( a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = ( a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = ( a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = ( a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = ( a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  },
};

export function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function shadeRgb(c, k) {
  return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural 3D flat-shaded & stylized geometry builder.
 */
export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  get vertexCount() {
    return this.data.length / VERTEX_STRIDE;
  }

  toFloat32Array() {
    return new Float32Array(this.data);
  }

  /** Appends a single triangle computing flat outward normal automatically. */
  addTri(p0, p1, p2, color, emissive = 0) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const r = color[0], g = color[1], b = color[2];
    this.data.push(
      p0[0], p0[1], p0[2], nx, ny, nz, r, g, b, emissive,
      p1[0], p1[1], p1[2], nx, ny, nz, r, g, b, emissive,
      p2[0], p2[1], p2[2], nx, ny, nz, r, g, b, emissive
    );
  }

  /** Appends a quad (p0, p1, p2, p3 in CCW order). */
  addQuad(p0, p1, p2, p3, color, emissive = 0) {
    this.addTri(p0, p1, p2, color, emissive);
    this.addTri(p0, p2, p3, color, emissive);
  }

  /** Oriented 3D box centered at (cx, cy, cz) with size (sx, sy, sz) rotated by rotY. */
  addBox(cx, cy, cz, sx, sy, sz, color, rotY = 0, emissive = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const pt = (lx, ly, lz) => [
      cx + lx * c + lz * s,
      cy + ly,
      cz - lx * s + lz * c,
    ];
    const v000 = pt(-hx, -hy, -hz), v100 = pt(hx, -hy, -hz);
    const v110 = pt(hx, hy, -hz),   v010 = pt(-hx, hy, -hz);
    const v001 = pt(-hx, -hy, hz),  v101 = pt(hx, -hy, hz);
    const v111 = pt(hx, hy, hz),    v011 = pt(-hx, hy, hz);

    this.addQuad(v001, v101, v111, v011, color, emissive); // +Z front
    this.addQuad(v100, v000, v010, v110, color, emissive); // -Z back
    this.addQuad(v101, v100, v110, v111, color, emissive); // +X right
    this.addQuad(v000, v001, v011, v010, color, emissive); // -X left
    this.addQuad(v011, v111, v110, v010, color, emissive); // +Y top
    this.addQuad(v000, v100, v101, v001, color, emissive); // -Y bottom
  }

  /** Cylinder or frustum/cone with base at y = cy and top at y = cy + height. */
  addCylinder(cx, cy, cz, rBot, rTop, height, segs, color, emissive = 0, capTop = true) {
    const y0 = cy;
    const y1 = cy + height;
    const topCenter = [cx, y1, cz];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const b0 = [cx + c0 * rBot, y0, cz + s0 * rBot];
      const b1 = [cx + c1 * rBot, y0, cz + s1 * rBot];
      const t0 = [cx + c0 * rTop, y1, cz + s0 * rTop];
      const t1 = [cx + c1 * rTop, y1, cz + s1 * rTop];

      if (rTop <= 0.001) {
        this.addTri(b0, b1, topCenter, color, emissive);
      } else {
        this.addQuad(b0, b1, t1, t0, color, emissive);
        if (capTop) this.addTri(t0, t1, topCenter, color, emissive);
      }
    }
  }

  /** Pitched triangular gable roof sitting on y = cy, spanning width W, depth D, ridge height H. */
  addGableRoof(cx, cy, cz, w, h, d, color, rotY = 0, emissive = 0) {
    const hw = w * 0.5, hd = d * 0.5;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const pt = (lx, ly, lz) => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];

    const fl = pt(-hw, 0, hd), fr = pt(hw, 0, hd);
    const bl = pt(-hw, 0, -hd), br = pt(hw, 0, -hd);
    const rf = pt(0, h, hd), rb = pt(0, h, -hd);

    this.addQuad(fl, rf, rb, bl, color, emissive); // Left slope
    this.addQuad(fr, br, rb, rf, color, emissive); // Right slope
    this.addTri(fl, fr, rf, shadeRgb(color, 0.85), emissive); // Front gable
    this.addTri(br, bl, rb, shadeRgb(color, 0.85), emissive); // Back gable
  }

  /** Pyramid / hipped pavilion roof. */
  addPyramidRoof(cx, cy, cz, w, h, d, color, rotY = 0, emissive = 0) {
    const hw = w * 0.5, hd = d * 0.5;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const pt = (lx, ly, lz) => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
    const fl = pt(-hw, 0, hd), fr = pt(hw, 0, hd);
    const bl = pt(-hw, 0, -hd), br = pt(hw, 0, -hd);
    const apex = pt(0, h, 0);

    this.addTri(fl, fr, apex, color, emissive);
    this.addTri(fr, br, apex, shadeRgb(color, 0.94), emissive);
    this.addTri(br, bl, apex, shadeRgb(color, 0.88), emissive);
    this.addTri(bl, fl, apex, shadeRgb(color, 0.96), emissive);
  }

  /** Faceted low-poly boulder / foliage crown / cloud / ice chunk using octahedron subdivision. */
  addRockBlob(cx, cy, cz, rx, ry, rz, color, rand, roughness = 0.22, emissive = 0) {
    const latSegs = 4;
    const lonSegs = 7;
    const rings = [];
    for (let lat = 0; lat <= latSegs; lat++) {
      const phi = (lat / latSegs) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const ring = [];
      for (let lon = 0; lon < lonSegs; lon++) {
        const theta = (lon / lonSegs) * Math.PI * 2;
        const jit = lat === 0 || lat === latSegs ? 1 : 1 + (rand() - 0.5) * roughness * 2;
        ring.push([
          cx + Math.cos(theta) * sinP * rx * jit,
          cy + cosP * ry * jit,
          cz + Math.sin(theta) * sinP * rz * jit,
        ]);
      }
      rings.push(ring);
    }

    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const nextLon = (lon + 1) % lonSegs;
        const p00 = rings[lat][lon];
        const p01 = rings[lat][nextLon];
        const p10 = rings[lat + 1][lon];
        const p11 = rings[lat + 1][nextLon];
        const col = shadeRgb(color, 0.92 + (rand() - 0.5) * 0.14);
        if (lat === 0) {
          this.addTri(p00, p11, p10, col, emissive);
        } else if (lat === latSegs - 1) {
          this.addTri(p00, p01, p10, col, emissive);
        } else {
          this.addQuad(p00, p01, p11, p10, col, emissive);
        }
      }
    }
  }

  /** Layered stylized 3D conifer / pine tree (optionally snow-dusted!). */
  addPineTree(x, y, z, scale, foliageColor, snow = false) {
    const trunkH = 1.6 * scale;
    this.addCylinder(x, y, z, 0.24 * scale, 0.16 * scale, trunkH, 5, [0.32, 0.22, 0.15]);
    const tiers = 3;
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const baseY = y + trunkH * 0.65 + t * 1.45 * scale;
      const rad = (1.65 - f * 0.55) * scale;
      const h = (2.25 - f * 0.25) * scale;
      this.addCylinder(x, baseY, z, rad, 0.0, h, 6, shadeRgb(foliageColor, 0.88 + f * 0.16), 0, false);
      if (snow) {
        this.addCylinder(x, baseY + h * 0.54, z, rad * 0.48, 0.0, h * 0.48, 6, [0.92, 0.96, 1.0], 0.05, false);
      }
    }
  }

  /** Stylized deciduous / autumn / willow broadleaf tree. */
  addLeafyTree(x, y, z, scale, crownColor, rand, drooping = false) {
    const trunkH = 2.4 * scale;
    this.addCylinder(x, y, z, 0.26 * scale, 0.16 * scale, trunkH, 5, [0.34, 0.24, 0.16]);
    this.addRockBlob(x, y + trunkH + 1.0 * scale, z, 1.9 * scale, 1.5 * scale, 1.8 * scale, crownColor, rand, 0.22);
    this.addRockBlob(x + 0.9 * scale, y + trunkH + 0.6 * scale, z + 0.4 * scale, 1.3 * scale, 1.1 * scale, 1.3 * scale, shadeRgb(crownColor, 1.08), rand, 0.2);
    if (drooping) {
      // Weeping willow hanging vine fronds
      const frondCol = shadeRgb(crownColor, 0.85);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const fx = x + Math.cos(a) * 1.55 * scale;
        const fz = z + Math.sin(a) * 1.45 * scale;
        this.addBox(fx, y + trunkH * 0.52, fz, 0.18 * scale, trunkH * 0.95, 0.18 * scale, frondCol, a);
      }
    }
  }

  /** Builds a faceted 3D heightfield terrain mesh (mountains, riverbanks, cliffs, islands). */
  addTerrain({ xMin, xMax, zMin, zMax, cols, rows, heightFn, colorFn }) {
    const grid = [];
    for (let r = 0; r <= rows; r++) {
      const fz = r / rows;
      const z = zMin + (zMax - zMin) * fz;
      const rowPts = [];
      for (let c = 0; c <= cols; c++) {
        const fx = c / cols;
        const x = xMin + (xMax - xMin) * fx;
        const y = heightFn(x, z, fx, fz);
        rowPts.push([x, y, z]);
      }
      grid.push(rowPts);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p00 = grid[r][c];
        const p10 = grid[r][c + 1];
        const p01 = grid[r + 1][c];
        const p11 = grid[r + 1][c + 1];
        const avgY = (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25;
        if (avgY < -1.8) continue;
        const colA = colorFn((p00[0] + p10[0] + p11[0]) / 3, (p00[1] + p10[1] + p11[1]) / 3, (p00[2] + p10[2] + p11[2]) / 3);
        const colB = colorFn((p00[0] + p11[0] + p01[0]) / 3, (p00[1] + p11[1] + p01[1]) / 3, (p00[2] + p11[2] + p01[2]) / 3);
        this.addTri(p00, p01, p11, colA);
        this.addTri(p00, p11, p10, colB);
      }
    }
  }

  /** Appends a single smooth-shaded triangle with explicit per-vertex normals & optional per-vertex colors. */
  addSmoothTri(p0, n0, p1, n1, p2, n2, c0, c1 = c0, c2 = c0, emissive = 0) {
    this.data.push(
      p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], c0[0], c0[1], c0[2], emissive,
      p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], c1[0], c1[1], c1[2], emissive,
      p2[0], p2[1], p2[2], n2[0], n2[1], n2[2], c2[0], c2[1], c2[2], emissive
    );
  }

  /**
   * Smooth-shaded anatomical 3D ellipsoid with exact analytical outward normals and optional
   * biological countershading (darker dorsal back blending smoothly to a lighter belly).
   */
  addEllipsoid(cx, cy, cz, rx, ry, rz, latSegs, lonSegs, color, rotY = 0, emissive = 0, rotX = 0, bellyColor = null) {
    const cyR = Math.cos(rotY);
    const syR = Math.sin(rotY);
    const cxR = Math.cos(rotX);
    const sxR = Math.sin(rotX);
    const irx = 1 / Math.max(1e-4, rx);
    const iry = 1 / Math.max(1e-4, ry);
    const irz = 1 / Math.max(1e-4, rz);

    const rings = [];
    for (let lat = 0; lat <= latSegs; lat++) {
      const phi = (lat / latSegs) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const ring = [];
      let vCol = color;
      if (bellyColor) {
        const tB = Math.max(0, Math.min(1, (-cosP + 0.15) * 0.85));
        vCol = mixRgb(color, bellyColor, tB);
      } else {
        // Gentle natural dorsal-to-ventral shading even without explicit belly color
        const shade = 0.88 + (cosP * 0.5 + 0.5) * 0.16;
        vCol = shadeRgb(color, shade);
      }

      for (let lon = 0; lon < lonSegs; lon++) {
        const theta = (lon / lonSegs) * Math.PI * 2;
        const ux = sinP * Math.cos(theta);
        const uy = cosP;
        const uz = sinP * Math.sin(theta);

        // Local position & exact analytical outward normal
        const lx = ux * rx;
        const ly = uy * ry;
        const lz = uz * rz;
        let lnx = ux * irx;
        let lny = uy * iry;
        let lnz = uz * irz;
        const nLen = Math.hypot(lnx, lny, lnz) || 1;
        lnx /= nLen; lny /= nLen; lnz /= nLen;

        // Rotate X then Y
        const y1 = ly * cxR - lz * sxR;
        const z1 = ly * sxR + lz * cxR;
        const ny1 = lny * cxR - lnz * sxR;
        const nz1 = lny * sxR + lnz * cxR;

        const p = [cx + lx * cyR + z1 * syR, cy + y1, cz - lx * syR + z1 * cyR];
        const n = [lnx * cyR + nz1 * syR, ny1, -lnx * syR + nz1 * cyR];
        ring.push({ p, n, c: vCol });
      }
      rings.push(ring);
    }

    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const nextLon = (lon + 1) % lonSegs;
        const a = rings[lat][lon];
        const b = rings[lat][nextLon];
        const c = rings[lat + 1][lon];
        const d = rings[lat + 1][nextLon];
        if (lat === 0) {
          this.addSmoothTri(a.p, a.n, d.p, d.n, c.p, c.n, a.c, d.c, c.c, emissive);
        } else if (lat === latSegs - 1) {
          this.addSmoothTri(a.p, a.n, b.p, b.n, c.p, c.n, a.c, b.c, c.c, emissive);
        } else {
          this.addSmoothTri(a.p, a.n, b.p, b.n, d.p, d.n, a.c, b.c, d.c, emissive);
          this.addSmoothTri(a.p, a.n, d.p, d.n, c.p, c.n, a.c, d.c, c.c, emissive);
        }
      }
    }
  }

  /**
   * Smooth-shaded tapered cylindrical limb / neck / horn / beak / tail segment between any two 3D points.
   */
  addLimb(p0, p1, r0, r1, segs, color, emissive = 0, capEnds = true) {
    let dx = p1[0] - p0[0];
    let dy = p1[1] - p0[1];
    let dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    dx /= len; dy /= len; dz /= len;

    // Build orthonormal basis (u, v) perpendicular to axis d
    const ref = Math.abs(dy) < 0.92 ? [0, 1, 0] : [1, 0, 0];
    let ux = dy * ref[2] - dz * ref[1];
    let uy = dz * ref[0] - dx * ref[2];
    let uz = dx * ref[1] - dy * ref[0];
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen; uy /= uLen; uz /= uLen;

    const vx = dy * uz - dz * uy;
    const vy = dz * ux - dx * uz;
    const vz = dx * uy - dy * ux;

    const slope = (r0 - r1) / len;
    const ring0 = [];
    const ring1 = [];
    const norms = [];

    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = ux * ca + vx * sa;
      const ry = uy * ca + vy * sa;
      const rz = uz * ca + vz * sa;
      let nx = rx + dx * slope;
      let ny = ry + dy * slope;
      let nz = rz + dz * slope;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      norms.push([nx / nLen, ny / nLen, nz / nLen]);
      ring0.push([p0[0] + rx * r0, p0[1] + ry * r0, p0[2] + rz * r0]);
      ring1.push([p1[0] + rx * r1, p1[1] + ry * r1, p1[2] + rz * r1]);
    }

    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      if (r1 <= 1e-4) {
        this.addSmoothTri(ring0[i], norms[i], ring0[j], norms[j], p1, [dx, dy, dz], color, color, color, emissive);
      } else if (r0 <= 1e-4) {
        this.addSmoothTri(p0, [-dx, -dy, -dz], ring1[j], norms[j], ring1[i], norms[i], color, color, color, emissive);
      } else {
        this.addSmoothTri(ring0[i], norms[i], ring0[j], norms[j], ring1[j], norms[j], color, color, color, emissive);
        this.addSmoothTri(ring0[i], norms[i], ring1[j], norms[j], ring1[i], norms[i], color, color, color, emissive);
      }
      if (capEnds) {
        if (r1 > 1e-4) this.addSmoothTri(ring1[i], [dx, dy, dz], ring1[j], [dx, dy, dz], p1, [dx, dy, dz], color, color, color, emissive);
        if (r0 > 1e-4) this.addSmoothTri(ring0[j], [-dx, -dy, -dz], ring0[i], [-dx, -dy, -dz], p0, [-dx, -dy, -dz], color, color, color, emissive);
      }
    }
  }

  /** Soft grounded contact shadow oval right above the grass/ground beneath a 3D animal. */
  addContactShadow(cx, cy, cz, rx, rz, rotY = 0, segs = 10, color = [0.1, 0.22, 0.1]) {
    const cyR = Math.cos(rotY);
    const syR = Math.sin(rotY);
    const center = [cx, cy, cz];
    const up = [0, 1, 0];
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lx = Math.cos(a) * rx;
      const lz = Math.sin(a) * rz;
      pts.push([cx + lx * cyR + lz * syR, cy, cz - lx * syR + lz * cyR]);
    }
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.addSmoothTri(center, up, pts[j], up, pts[i], up, color, color, color, 0);
    }
  }
}

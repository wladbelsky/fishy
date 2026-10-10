'use strict';
/* The sky is procedural, not an asset: it has to interpolate continuously across the day cycle,
 * and a texture would band or pop. One fullscreen quad at the back of bgScene.
 *
 * Sun and moon are drawn as two independent bodies, because around dawn and dusk both are in the
 * sky at once (see skyBodies() in core.js). Stars are hashed in the shader rather than spawned as
 * objects — at this resolution a star is one pixel, so geometry would cost more than it draws. */

const MOON_COL = 0xcfd8f0;

const SKY_FRAG = `
precision mediump float;
uniform vec3 uTop, uHor, uSunCol, uMoonCol;
uniform vec2 uSun, uMoon;      // body centres in uv space
uniform vec3 uSunP, uMoonP;    // x = visibility, y = radius, z = glow
uniform float uStar, uAspect;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

/* halo + hard disc, both scaled by how visible the body is */
vec3 body(vec2 uv, vec2 c, vec3 col, vec3 p) {
  if (p.x <= 0.001) return vec3(0.0);
  float r = length((uv - c) * vec2(uAspect, 1.0));
  vec3 glow = col * p.z * exp(-r * 9.0);
  return (glow + col * smoothstep(p.y, p.y * 0.72, r)) * p.x;
}

void main() {
  vec3 col = mix(uHor, uTop, pow(clamp(vUv.y, 0.0, 1.0), 0.75));

  if (uStar > 0.001) {
    vec2 g = floor(vUv * vec2(170.0 * uAspect, 170.0));
    float h = hash(g);
    float s = step(0.990, h) * smoothstep(0.0, 0.55, vUv.y);
    // squared, so a faint twilight star count fades in gently instead of speckling the dusk sky
    col += vec3(s * uStar * uStar * (0.6 + 0.4 * hash(g + 3.7)));
  }

  col += body(vUv, uSun, uSunCol, uSunP);
  col += body(vUv, uMoon, uMoonCol, uMoonP);
  // alpha 0 marks open sky: pass C lays the canvas-resolution clouds in only there (render.js)
  gl_FragColor = vec4(col, 0.0);
}`;

const SKY = {
  mesh: null, uni: null,

  init(bgScene) {
    this.uni = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() }, uMoonCol: { value: new THREE.Color(MOON_COL) },
      uSun: { value: new THREE.Vector2() }, uMoon: { value: new THREE.Vector2() },
      uSunP: { value: new THREE.Vector3() }, uMoonP: { value: new THREE.Vector3() },
      uStar: { value: 0 }, uAspect: { value: 16 / 9 },
    };
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: SKY_FRAG, uniforms: this.uni, depthWrite: false, depthTest: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2000;
    bgScene.add(this.mesh);
    return this;
  },

  /* Maps a body's arc (x in -1..1, up in -1..1) onto the sky quad's uv. */
  // 0.50, not 0.60: at the zenith up = 1 and the body must still sit inside the frame
  _place(b, out) { out.set(0.5 + b.x * 0.46, HORIZON_UV + b.up * 0.50); },

  /* pal: from dayPalette(). sk: from skyBodies(). */
  update(pal, sk, aspect) {
    const u = this.uni;
    u.uTop.value.copy(pal.skyTop);
    u.uHor.value.copy(pal.skyHor);
    u.uSunCol.value.copy(pal.sun);
    u.uStar.value = pal.star;
    u.uAspect.value = aspect;
    this._place(sk.sun, u.uSun.value);
    this._place(sk.moon, u.uMoon.value);
    u.uSunP.value.set(sk.sun.vis, 0.030, 0.30);
    u.uMoonP.value.set(sk.moon.vis, 0.021, 0.14);
  },
};

/* Where the waterline sits in the frame; bodies rise from it. Layers key off this too. */
const HORIZON_UV = 0.42;

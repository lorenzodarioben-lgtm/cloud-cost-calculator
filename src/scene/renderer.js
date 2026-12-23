/**
 * WebGL2 renderer for the cloudscape. Dependency-free.
 *
 * The towers are baked into a small volume whenever they change. The expensive
 * part (raymarching the sea and the towers) runs at a reduced, adaptive
 * resolution and is reprojected and accumulated over frames; one cheap full
 * resolution pass then composes sky, price, and vapour in depth order.
 */

import { CELL } from './distance.js';
import { GLYPHS } from './numerals.js';
import {
  BOLT_FRAGMENT,
  BOLT_VERTEX,
  CLOUD_FRAGMENT,
  COMPOSITE_FRAGMENT,
  FULLSCREEN_VERTEX,
  NOISE_FRAGMENT,
  RAIN_FRAGMENT,
  RAIN_VERTEX,
  SHAPE_FRAGMENT,
  TRAIL_FRAGMENT,
  VOLUME,
} from './shaders.js';

const NOISE_SIZE = 64;
const TRAIL_WIDTH = 160;
const TRAIL_HEIGHT = 90;
/** Above this the vapour covers the whole frame. */
export const MIST_HIDES = 0.998;

export class SkyRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is unavailable');
    }
    this.gl = gl;
    this.floats = Boolean(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.frame = 0;
    this.scale = 0.5;
    this.programs = {
      noise: this.link(FULLSCREEN_VERTEX, NOISE_FRAGMENT),
      trail: this.link(FULLSCREEN_VERTEX, TRAIL_FRAGMENT),
      shape: this.link(FULLSCREEN_VERTEX, SHAPE_FRAGMENT),
      cloud: this.link(FULLSCREEN_VERTEX, CLOUD_FRAGMENT),
      composite: this.link(FULLSCREEN_VERTEX, COMPOSITE_FRAGMENT),
      rain: this.link(RAIN_VERTEX, RAIN_FRAGMENT),
      bolt: this.link(BOLT_VERTEX, BOLT_FRAGMENT),
    };
  }

  /** Start compiling; completion is polled so the main thread never stalls. */
  link(vertexSource, fragmentSource) {
    const { gl } = this;
    const handle = gl.createProgram();
    const shaders = [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
      return shader;
    });
    gl.linkProgram(handle);
    return { handle, shaders, uniforms: null };
  }

  /** Resolve when every program is usable. */
  async ready() {
    const { gl, parallel } = this;
    const programs = Object.values(this.programs);
    if (parallel) {
      while (!programs.every((p) => gl.getProgramParameter(p.handle, parallel.COMPLETION_STATUS_KHR))) {
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
    }
    for (const program of programs) {
      if (!gl.getProgramParameter(program.handle, gl.LINK_STATUS)) {
        const log = program.shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n');
        throw new Error(`Shader failed: ${log || gl.getProgramInfoLog(program.handle)}`);
      }
      program.uniforms = {};
      const count = gl.getProgramParameter(program.handle, gl.ACTIVE_UNIFORMS);
      for (let index = 0; index < count; index += 1) {
        const { name } = gl.getActiveUniform(program.handle, index);
        program.uniforms[name.replace('[0]', '')] = gl.getUniformLocation(program.handle, name);
      }
      program.shaders.forEach((shader) => gl.deleteShader(shader));
    }
    this.bakeNoise();
    this.trail = [0, 1].map(() => this.target(TRAIL_WIDTH, TRAIL_HEIGHT, 1));
    this.trailIndex = 0;
    this.glyphs = gl.createTexture();
    this.setAtlas(new Float32Array(CELL * CELL * GLYPHS.length).fill(-0.2));
    this.volumes = [0, 1].map(() => this.volume());
    // One framebuffer per slice, wired once: re-shaping runs on every frame of
    // a transition, and rewiring a single one 52 times over costs more than drawing.
    this.slices = Array.from({ length: VOLUME.size[2] }, (_, slice) => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      this.volumes.forEach((volume, index) => {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, volume, 0, slice);
      });
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      return framebuffer;
    });
    this.boltBuffer = gl.createBuffer();
    this.boltVao = gl.createVertexArray();
    gl.bindVertexArray(this.boltVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boltBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(this.vao);
    // A speck off-screen, so the lightning program has something to warm up on.
    this.setBolt(new Float32Array([9, 9, 9.1, 9, 0.001]));
  }

  texture(width, height, internal, format, type, filter = this.gl.LINEAR) {
    const { gl } = this;
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return handle;
  }

  target(width, height, count) {
    const { gl } = this;
    const internal = this.floats ? gl.RGBA16F : gl.RGBA8;
    const type = this.floats ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const framebuffer = gl.createFramebuffer();
    const textures = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    for (let index = 0; index < count; index += 1) {
      const texture = this.texture(width, height, internal, gl.RGBA, type);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0);
      textures.push(texture);
    }
    gl.drawBuffers(textures.map((_, index) => gl.COLOR_ATTACHMENT0 + index));
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { framebuffer, textures, width, height };
  }

  /** Stretch one target's textures onto another's. */
  copy(from, to) {
    const { gl } = this;
    const all = to.textures.map((_, index) => gl.COLOR_ATTACHMENT0 + index);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.framebuffer);
    all.forEach((attachment) => {
      gl.readBuffer(attachment);
      gl.drawBuffers(all.map((other) => (other === attachment ? other : gl.NONE)));
      gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    });
    gl.drawBuffers(all);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Resolve once the graphics card has finished everything asked of it. */
  async settled(limit = 2500) {
    const { gl } = this;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const end = performance.now() + limit;
    while (performance.now() < end && !gl.isContextLost()) {
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 8));
    }
    gl.deleteSync(fence);
  }

  release(target) {
    const { gl } = this;
    target.textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteFramebuffer(target.framebuffer);
  }

  bakeNoise() {
    const { gl } = this;
    this.noise = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, this.noise);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);
    }
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
    const { handle, uniforms } = this.programs.noise;
    gl.useProgram(handle);
    gl.uniform1f(uniforms.uSize, NOISE_SIZE);
    for (let slice = 0; slice < NOISE_SIZE; slice += 1) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.noise, 0, slice);
      gl.uniform1f(uniforms.uSlice, (slice + 0.5) / NOISE_SIZE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.deleteFramebuffer(framebuffer);
    gl.deleteProgram(handle);
    delete this.programs.noise;
  }

  /** Match the canvas to its box. `scale` is the raymarch resolution factor. */
  resize(width, height, ratio, scale) {
    const fullWidth = Math.max(1, Math.round(width * ratio));
    const fullHeight = Math.max(1, Math.round(height * ratio));
    if (this.canvas.width !== fullWidth || this.canvas.height !== fullHeight) {
      this.canvas.width = fullWidth;
      this.canvas.height = fullHeight;
    }
    const lowWidth = Math.max(2, Math.round(width * scale));
    const lowHeight = Math.max(2, Math.round(height * scale));
    if (!this.history || this.history[0].width !== lowWidth || this.history[0].height !== lowHeight) {
      const before = this.history;
      this.history = [0, 1].map(() => this.target(lowWidth, lowHeight, 3));
      if (before && Math.abs(before[0].width / before[0].height - lowWidth / lowHeight) < 0.02) {
        // Same view at another resolution: carry it over, so nothing flickers.
        before.forEach((target, index) => this.copy(target, this.history[index]));
      } else {
        this.fresh = true;
      }
      before?.forEach((target) => this.release(target));
    }
  }

  /** Upload the glyph distance fields, one layer per character. */
  setAtlas(data) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.glyphs);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R16F, CELL, CELL, GLYPHS.length, 0, gl.RED, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  volume() {
    const { gl } = this;
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, handle);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, ...VOLUME.size);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
    }
    return handle;
  }

  /** Re-bake the towers. Cheap enough to run on every frame of a transition. */
  bakeShape({ balls, ballCount, cores, glow, towerCount, sun }) {
    const { gl } = this;
    const [width, height, depth] = VOLUME.size;
    const { handle, uniforms: u } = this.programs.shape;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, width, height);
    gl.useProgram(handle);
    gl.uniform2f(u.uSize, width, height);
    gl.uniform4fv(u.uBalls, balls);
    gl.uniform1i(u.uBallCount, ballCount);
    gl.uniform4fv(u.uCores, cores);
    gl.uniform4fv(u.uGlow, glow);
    gl.uniform1i(u.uTowerCount, towerCount);
    gl.uniform3fv(u.uSun, sun);
    for (let slice = 0; slice < depth; slice += 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.slices[slice]);
      gl.uniform1f(u.uSlice, (slice + 0.5) / depth);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  setBolt(segments) {
    const { gl } = this;
    this.boltCount = segments.length / 5;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boltBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, segments, gl.DYNAMIC_DRAW);
  }

  bind(unit, type, texture, location) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(type, texture);
    gl.uniform1i(location, unit);
  }

  /** The cloudscape, low resolution, reprojected and accumulated over time. */
  drawCloud(state, wake, current) {
    const { gl } = this;
    const { palette, camera } = state;
    const previous = this.history[this.frame % 2];
    const before = this.cameraBefore ?? camera;
    const program = this.programs.cloud;
    const u = program.uniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER, current.framebuffer);
    gl.viewport(0, 0, current.width, current.height);
    gl.useProgram(program.handle);
    this.bind(0, gl.TEXTURE_3D, this.noise, u.uNoise);
    this.bind(1, gl.TEXTURE_2D, wake.textures[0], u.uTrail);
    this.bind(2, gl.TEXTURE_2D, previous.textures[0], u.uPreviousFront);
    this.bind(3, gl.TEXTURE_2D, previous.textures[1], u.uPreviousBack);
    this.bind(4, gl.TEXTURE_3D, this.volumes[0], u.uShape);
    this.bind(5, gl.TEXTURE_3D, this.volumes[1], u.uGlowMap);
    gl.uniform2f(u.uResolution, current.width, current.height);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uFrame, this.frame % 1024);
    gl.uniform1f(u.uBlend, this.fresh ? 1 : state.blend);
    gl.uniform3fv(u.uEye, camera.eye);
    gl.uniformMatrix3fv(u.uView, false, camera.view);
    gl.uniform2fv(u.uShift, camera.shift);
    gl.uniform3fv(u.uEyeBefore, before.eye);
    gl.uniformMatrix3fv(u.uViewBefore, false, before.view);
    gl.uniform2fv(u.uShiftBefore, before.shift);
    gl.uniform1f(u.uPlane, state.price[2] + 0.3);
    gl.uniform1f(u.uSwell, state.swell);
    gl.uniform2fv(u.uDrift, state.drift);
    gl.uniform3fv(u.uSun, state.sun);
    gl.uniform3fv(u.uSunSky, state.sunSky);
    gl.uniform3fv(u.uLight, state.lightColor);
    gl.uniform3fv(u.uAmbient, palette.ambient);
    gl.uniform3fv(u.uShade, palette.shade);
    gl.uniform3fv(u.uHorizonColor, palette.horizon);
    gl.uniform1f(u.uStorm, state.storm);
    gl.uniform4fv(u.uFlash, state.flash);
    gl.uniform4fv(u.uLamp, state.lamp);
    gl.uniform3fv(u.uLampColor, state.lampColor);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.fresh = false;
    this.cameraBefore = camera;
  }

  render(state) {
    const { gl } = this;
    const aspect = this.canvas.width / this.canvas.height;
    this.frame += 1;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);

    // 1. Pointer wake
    const from = this.trail[this.trailIndex];
    this.trailIndex = 1 - this.trailIndex;
    const wake = this.trail[this.trailIndex];
    let program = this.programs.trail;
    let u = program.uniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER, wake.framebuffer);
    gl.viewport(0, 0, TRAIL_WIDTH, TRAIL_HEIGHT);
    gl.useProgram(program.handle);
    this.bind(0, gl.TEXTURE_2D, from.textures[0], u.uPrevious);
    gl.uniform2f(u.uSize, TRAIL_WIDTH, TRAIL_HEIGHT);
    gl.uniform2f(u.uAspect, aspect, 1);
    gl.uniform4fv(u.uPointer, state.pointer);
    gl.uniform1f(u.uDecay, state.trailDecay);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const current = this.history[(this.frame + 1) % 2];
    const { palette, camera } = state;
    // Inside the cloud nothing of the landscape shows, so it is not drawn.
    if (state.mist > MIST_HIDES) {
      this.fresh = true;
    } else {
      this.drawCloud(state, wake, current);
    }

    // 3. Composite at full resolution
    program = this.programs.composite;
    u = program.uniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(program.handle);
    this.bind(0, gl.TEXTURE_3D, this.noise, u.uNoise);
    this.bind(1, gl.TEXTURE_2D, wake.textures[0], u.uTrail);
    this.bind(2, gl.TEXTURE_2D, current.textures[0], u.uFront);
    this.bind(3, gl.TEXTURE_2D, current.textures[1], u.uBack);
    this.bind(4, gl.TEXTURE_2D_ARRAY, this.glyphs, u.uGlyphs);
    gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uLowResolution, current.width, current.height);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform3fv(u.uEye, camera.eye);
    gl.uniformMatrix3fv(u.uView, false, camera.view);
    gl.uniform2fv(u.uShift, camera.shift);
    gl.uniform4fv(u.uSlots, state.slots);
    gl.uniform4fv(u.uChars, state.characters);
    gl.uniform1i(u.uSlotCount, state.slotCount);
    gl.uniform4fv(u.uPrice, state.price);
    gl.uniform2f(u.uPriceBox, state.priceWidth, 1);
    gl.uniform1f(u.uPriceAlpha, state.priceAlpha);
    gl.uniform1f(u.uEmission, state.emission);
    gl.uniform3fv(u.uTint, state.tint);
    gl.uniform3fv(u.uTop, palette.top);
    gl.uniform3fv(u.uMid, palette.mid);
    gl.uniform3fv(u.uHorizonColor, palette.horizon);
    gl.uniform3fv(u.uLight, palette.light);
    gl.uniform3fv(u.uShade, palette.shade);
    gl.uniform3fv(u.uSunSky, state.sunSky);
    gl.uniform4fv(u.uSunScreen, state.sunScreen);
    gl.uniform1f(u.uSunDisc, state.sunDisc);
    gl.uniform2fv(u.uMoonAt, state.moonAt);
    gl.uniform1f(u.uMoonDisc, state.moonDisc);
    gl.uniform1f(u.uStars, state.stars);
    gl.uniform1f(u.uStorm, state.storm);
    gl.uniform1f(u.uFlashSky, state.flash[3]);
    gl.uniform2fv(u.uFlashAt, state.flashAt);
    gl.uniform1f(u.uFog, state.fog);
    gl.uniform1f(u.uScrim, state.scrim);
    gl.uniform1f(u.uMist, state.mist);
    gl.uniform1f(u.uScroll, state.scroll);
    gl.uniform3fv(u.uPaper, state.paper);
    gl.uniform2fv(u.uWind, state.wind);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    // Drivers finish compiling on first draw. Drawing rain and lightning once,
    // invisibly, during the opening keeps the first storm from stuttering.
    const warming = this.frame <= 2;

    // 4. Rain
    if (state.rain > 0.01 || warming) {
      program = this.programs.rain;
      u = program.uniforms;
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(program.handle);
      gl.uniform1f(u.uTime, state.time);
      gl.uniform1f(u.uSlant, state.slant);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform3f(u.uColor, 0.78, 0.88, 1);
      gl.uniform1f(u.uAlpha, warming ? 0 : 0.3);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.max(1, Math.round(state.rain * 750)));
    }
    // 5. Lightning: a wide soft halo, then the hot core
    if (this.boltCount > 0 && (state.bolt > 0.01 || warming)) {
      program = this.programs.bolt;
      u = program.uniforms;
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(program.handle);
      gl.bindVertexArray(this.boltVao);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform1f(u.uSpread, 14);
      gl.uniform1f(u.uSoft, 1);
      gl.uniform4f(u.uTint, 0.42, 0.6, 1, state.bolt * 0.2);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.boltCount);
      gl.uniform1f(u.uSpread, 1);
      gl.uniform1f(u.uSoft, 0);
      gl.uniform4f(u.uTint, 0.92, 0.97, 1, state.bolt);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.boltCount);
      gl.bindVertexArray(this.vao);
    }
  }
}

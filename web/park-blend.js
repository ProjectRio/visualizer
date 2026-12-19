// Two opaque fields share the same depth, so fading their individual
// materials would bring back the flicker on the clay and Toy Field panels.
// Save just the area around the diamond, draw the lightweight map there,
// then dissolve between the two finished views in display colour space.
import * as T from 'three';

export function parkBlend() {
  const size = new T.Vector2(),
    start = new T.Vector2(),
    center = new T.Vector3();
  const uniforms = {
    field: { value: null },
    origin: { value: start },
    weight: { value: 0 },
  };
  const overlay = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      uniform sampler2D field;
      uniform vec2 origin;
      uniform float weight;
      void main() {
        ivec2 pixel = ivec2(gl_FragCoord.xy - origin);
        gl_FragColor = vec4(texelFetch(field, pixel, 0).rgb, weight);
      }`,
    }),
  );
  overlay.frustumCulled = false;

  function draw(renderer, camera, group, mini, amount) {
    if (!mini || amount <= 0 || amount >= 1) return;
    const { x: w, y: h } = renderer.getDrawingBufferSize(size);
    // Keep allocation stable while zooming. At the closest blend distance
    // the whole stadium fits within 80% of the viewport height.
    const side = Math.ceil(h * 0.8),
      width = Math.min(w, side);
    const last = uniforms.field.value;
    if (!last || last.image.width !== width || last.image.height !== side) {
      last?.dispose();
      uniforms.field.value = new T.FramebufferTexture(width, side);
    }
    mini.getWorldPosition(center).project(camera);
    start.set(
      T.MathUtils.clamp(Math.round(((1 + center.x) * w) / 2 - width / 2), 0, w - width),
      T.MathUtils.clamp(Math.round(((1 + center.y) * h) / 2 - side / 2), 0, h - side),
    );
    renderer.copyFramebufferToTexture(uniforms.field.value, start);
    uniforms.weight.value = 1 - amount;
    const ratio = renderer.getPixelRatio();
    renderer.info.autoReset = false;
    renderer.setScissor(start.x / ratio, start.y / ratio, width / ratio, side / ratio);
    renderer.setScissorTest(true);
    mini.visible = true;
    try {
      renderer.render(group, camera);
      renderer.autoClear = false;
      renderer.render(overlay, camera);
    } finally {
      mini.visible = false;
      renderer.autoClear = true;
      renderer.setScissorTest(false);
      renderer.info.autoReset = true;
    }
  }
  return {
    draw,
    dispose() {
      uniforms.field.value?.dispose();
      overlay.geometry.dispose();
      overlay.material.dispose();
    },
  };
}

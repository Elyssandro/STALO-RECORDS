import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function detectWebGLSupport(): { available: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { available: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { available: true, isSoftwareGl };
  } catch {
    return { available: false, isSoftwareGl: true };
  }
}

export function attachStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();
  return envTexture;
}

export function scheduleAfterSoftwareDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        registerTimer(window.setTimeout(poll, 5));
      } else {
        if (sync) gl.deleteSync(sync);
        registerTimer(window.setTimeout(cb, 80));
      }
    };
    registerTimer(window.setTimeout(poll, 5));
  } else {
    registerTimer(window.setTimeout(cb, 80));
  }
}

export function createPopArtSignTexture(
  text: string,
  subtitle: string,
  bgHex: string,
  fgHex: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Base background
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Halftone comic dots
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.22;
  for (let y = 16; y < canvas.height; y += 22) {
    for (let x = 16; x < canvas.width; x += 22) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Bold neo-brutalist border
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, canvas.width - 22, canvas.height - 22);

  // Offset graphic title
  ctx.font = '800 104px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#111111';
  ctx.fillText(text, canvas.width / 2 + 7, 132 + 7);
  ctx.fillStyle = fgHex;
  ctx.fillText(text, canvas.width / 2, 132);

  if (subtitle) {
    ctx.fillStyle = '#111111';
    const pillW = Math.min(820, Math.max(360, subtitle.length * 26 + 70));
    ctx.fillRect((canvas.width - pillW) / 2, 214, pillW, 64);
    ctx.fillStyle = '#FFE34D';
    ctx.font = '700 36px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, canvas.width / 2, 248);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPopArtPosterTexture(
  headline: string,
  subtext: string,
  bgHex: string,
  burstHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 640);

  // Halftone background
  ctx.fillStyle = '#111111';
  ctx.globalAlpha = 0.14;
  for (let y = 12; y < 640; y += 18) {
    for (let x = 12; x < 512; x += 18) {
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Starburst
  ctx.save();
  ctx.translate(256, 280);
  ctx.beginPath();
  const spikes = 14;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 195 : 125;
    const angle = (i * Math.PI) / spikes;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = burstHex;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#111111';
  ctx.stroke();
  ctx.restore();

  // Text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 84px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillStyle = '#111111';
  ctx.fillText(headline, 262, 286);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(headline, 256, 280);

  // Bottom bar
  ctx.fillStyle = '#111111';
  ctx.fillRect(28, 520, 456, 78);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillText(subtext, 256, 561);

  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 494, 622);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPopArtFloorTexture(
  isDark: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const tileA = isDark ? '#181920' : '#F4FAFE';
  const tileB = isDark ? '#202430' : '#E2F2FC';

  ctx.fillStyle = tileA;
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = tileB;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillRect(256, 256, 256, 256);

  // Subtle halftone dots inside alternating tiles
  ctx.fillStyle = isDark ? 'rgba(162,217,247,0.14)' : 'rgba(17,17,17,0.08)';
  for (let y = 16; y < 256; y += 24) {
    for (let x = 16; x < 256; x += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 256, y + 256, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp grid seams
  ctx.strokeStyle = isDark ? '#2B2F3D' : '#111111';
  ctx.globalAlpha = isDark ? 0.55 : 0.14;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);
  ctx.strokeRect(256, 256, 256, 256);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createVinylSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, 512, 512);

  // Fine concentric record grooves
  for (let r = 92; r < 248; r += 2.6) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 18 < 2 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Specular anisotropic highlight wedges
  const grad = ctx.createConicGradient(0, 256, 256);
  grad.addColorStop(0, 'rgba(162,217,247,0.14)');
  grad.addColorStop(0.18, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, 'rgba(255,64,143,0.14)');
  grad.addColorStop(0.68, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(162,217,247,0.14)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 250, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createDefaultVinylLabelTexture(
  title: string,
  artist: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FF408F';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#A2D9F7';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.font = '800 38px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STALO RECORDS', 256, 130);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title.slice(0, 20), 256, 345);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FFE34D';
  ctx.fillText(artist.slice(0, 22), 256, 392);

  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(256, 256, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

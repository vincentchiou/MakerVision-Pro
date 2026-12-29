import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

export class ThumbnailGenerator {
  constructor() {
    this.cache = new Map();
    this.nativeQueue = [];
    this.gpuQueue = [];
    this.activeNative = 0;
    this.maxNativeConcurrency = 4;
    this.isProcessingGpu = false;
    this.offscreenRenderer = null;
    this.scene = null;
    this.camera = null;
    this.sharedMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.4,
      metalness: 0.2,
      side: THREE.DoubleSide
    });
  }

  _init3D() {
    if (this.offscreenRenderer) return;
    this.offscreenRenderer = new THREE.WebGLRenderer({
      antialias: false, // Faster thumbnail pass
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    this.offscreenRenderer.setSize(192, 144);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.camera = new THREE.PerspectiveCamera(42, 192 / 144, 0.01, 10000);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 1.3);
    dir.position.set(80, 120, 100);
    this.scene.add(dir);
  }

  enqueue(fileObj, imgEl) {
    const key = fileObj.path;
    if (this.cache.has(key)) {
      const cached = this.cache.get(key);
      if (cached) {
        imgEl.src = cached;
        imgEl.classList.add('loaded');
      }
      return;
    }

    const ext = fileObj.ext.toLowerCase();
    // SVG renders crisp directly via Chromium vector engine
    if (ext === '.svg') {
      const url = `file://${fileObj.path.replace(/\\/g, '/')}`;
      this.cache.set(key, url);
      imgEl.src = url;
      imgEl.classList.add('loaded');
      return;
    }

    // Images & Videos use Windows Shell native OS-cached thumbnails (100x faster!)
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif', '.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi'].includes(ext)) {
      this.nativeQueue.push({ fileObj, imgEl, key, ext });
      this._pumpNative();
      return;
    }

    // 3D & DXF use GPU/Canvas queue
    if (['.stl', '.obj', '.3mf', '.glb', '.ply', '.dxf'].includes(ext)) {
      this.gpuQueue.push({ fileObj, imgEl, key, ext });
      this._pumpGpu();
    }
  }

  _pumpNative() {
    while (this.activeNative < this.maxNativeConcurrency && this.nativeQueue.length > 0) {
      const job = this.nativeQueue.shift();
      this.activeNative++;
      this._runNativeJob(job).finally(() => {
        this.activeNative--;
        this._pumpNative();
      });
    }
  }

  async _runNativeJob({ fileObj, imgEl, key, ext }) {
    if (this.cache.has(key)) {
      const url = this.cache.get(key);
      if (url) { imgEl.src = url; imgEl.classList.add('loaded'); }
      return;
    }
    try {
      let url = await window.makerAPI.getNativeThumb(fileObj.path);
      if (!url && ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif'].includes(ext)) {
        url = `file://${fileObj.path.replace(/\\/g, '/')}`;
      }
      if (url) {
        this.cache.set(key, url);
        if (imgEl.isConnected) {
          imgEl.src = url;
          imgEl.classList.add('loaded');
        }
      }
    } catch {
      // Keep fallback icon
    }
  }

  async _pumpGpu() {
    if (this.isProcessingGpu || this.gpuQueue.length === 0) return;
    this.isProcessingGpu = true;
    const { fileObj, imgEl, key, ext } = this.gpuQueue.shift();

    try {
      if (!imgEl.isConnected) return; // Skip scrolled-away items if needed
      if (this.cache.has(key)) {
        const url = this.cache.get(key);
        if (url) { imgEl.src = url; imgEl.classList.add('loaded'); }
      } else {
        const st = await window.makerAPI.getFileStat(fileObj.path);
        if (st.size > 15 * 1024 * 1024) {
          this.cache.set(key, null);
          return;
        }
        let url = null;
        if (ext === '.dxf' && window.DxfParser) {
          const text = await window.makerAPI.readText(fileObj.path);
          url = this._renderDXFThumb(text);
        } else {
          const buf = await window.makerAPI.readBuffer(fileObj.path);
          url = await this._render3DThumb(ext, buf);
        }
        this.cache.set(key, url);
        if (url && imgEl.isConnected) {
          imgEl.src = url;
          imgEl.classList.add('loaded');
        }
      }
    } catch {
      this.cache.set(key, null);
    } finally {
      this.isProcessingGpu = false;
      if (this.gpuQueue.length > 0) {
        setTimeout(() => this._pumpGpu(), 16);
      }
    }
  }

  async _render3DThumb(ext, arrayBuffer) {
    this._init3D();
    const group = new THREE.Group();

    if (ext === '.stl') {
      const geom = new STLLoader().parse(arrayBuffer);
      geom.computeVertexNormals();
      group.add(new THREE.Mesh(geom, this.sharedMat));
    } else if (ext === '.obj') {
      const obj = new OBJLoader().parse(new TextDecoder().decode(arrayBuffer));
      obj.traverse(c => { if (c.isMesh && !c.material) c.material = this.sharedMat; });
      group.add(obj);
    } else if (ext === '.3mf') {
      group.add(new ThreeMFLoader().parse(arrayBuffer));
    } else if (ext === '.ply') {
      const geom = new PLYLoader().parse(arrayBuffer);
      geom.computeVertexNormals();
      group.add(new THREE.Mesh(geom, this.sharedMat));
    } else if (ext === '.glb') {
      const gltf = await new Promise((res, rej) => new GLTFLoader().parse(arrayBuffer, '', res, rej));
      group.add(gltf.scene);
    }

    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return null;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    group.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z, 1);
    const dist = maxDim * 1.65;
    this.camera.position.set(dist * 0.75, dist * 0.55, dist * 0.9);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(group);
    this.offscreenRenderer.render(this.scene, this.camera);
    const url = this.offscreenRenderer.domElement.toDataURL('image/jpeg', 0.72);
    this.scene.remove(group);
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
    });
    return url;
  }

  _renderDXFThumb(text) {
    const parser = new window.DxfParser();
    const dxf = parser.parseSync(text);
    const entities = dxf?.entities || [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expand = (x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    };
    for (const ent of entities) {
      if (ent.vertices) ent.vertices.forEach(v => expand(v.x, v.y));
      if (ent.center && ent.radius) {
        expand(ent.center.x - ent.radius, ent.center.y - ent.radius);
        expand(ent.center.x + ent.radius, ent.center.y + ent.radius);
      }
    }
    if (!Number.isFinite(minX)) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 192, 144);

    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const scale = Math.min(172 / spanX, 124 / spanY);
    const ox = (192 - spanX * scale) / 2 - minX * scale;
    const oy = (144 - spanY * scale) / 2 + maxY * scale;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    for (const ent of entities.slice(0, 600)) {
      if ((ent.type === 'LINE' || ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices?.length >= 2) {
        ctx.beginPath();
        ent.vertices.forEach((v, i) => {
          const px = v.x * scale + ox;
          const py = oy - v.y * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      } else if (ent.type === 'CIRCLE' && ent.center) {
        ctx.beginPath();
        ctx.arc(ent.center.x * scale + ox, oy - ent.center.y * scale, ent.radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return canvas.toDataURL('image/jpeg', 0.72);
  }
}

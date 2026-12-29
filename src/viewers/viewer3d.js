import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';

export class Maker3DViewer {
  constructor(container, onStats) {
    this.container = container;
    this.onStats = onStats;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d121c);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100000);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.gridHelper = new THREE.GridHelper(400, 40, 0x3b82f6, 0x1e293b);
    this.scene.add(this.gridHelper);

    this.axesHelper = new THREE.AxesHelper(60);
    this.scene.add(this.axesHelper);

    // Studio Lighting
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    this.keyLight.position.set(120, 220, 150);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x93c5fd, 0.6);
    this.fillLight.position.set(-150, 80, -120);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xfbbf24, 0.35);
    this.rimLight.position.set(0, -120, -150);
    this.scene.add(this.rimLight);

    this.currentGroup = null;
    this.mixer = null;
    this.clock = new THREE.Clock();
    this.autoRotate = false;
    this.wireframe = false;
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.occtInstance = null;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    this._animate();
  }

  getGPUInfo() {
    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      webglVersion: gl.getParameter(gl.VERSION),
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE)
    };
  }

  resize() {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const delta = this.clock.getDelta();
    if (this.mixer) this.mixer.update(delta);
    if (this.autoRotate && this.currentGroup) {
      this.currentGroup.rotation.y += delta * 0.6;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = now;
      if (this.onStats) this.onStats({ fps: this.fps });
    }
  }

  clear() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    if (this.currentGroup) {
      this.scene.remove(this.currentGroup);
      this.currentGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => m.dispose());
        }
      });
      this.currentGroup = null;
    }
  }

  setWireframe(enabled) {
    this.wireframe = enabled;
    if (!this.currentGroup) return;
    this.currentGroup.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { m.wireframe = enabled; });
      }
    });
  }

  setGridVisible(visible) {
    this.gridHelper.visible = visible;
    this.axesHelper.visible = visible;
  }

  setAutoRotate(enabled) {
    this.autoRotate = enabled;
  }

  fitCamera(object) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return { size: [0, 0, 0], center: [0, 0, 0] };
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Move object so bottom sits on Y=0 grid and centered on X/Z
    object.position.x -= center.x;
    object.position.z -= center.z;
    object.position.y -= box.min.y;

    const maxDim = Math.max(size.x, size.y, size.z, 1);
    const fov = this.camera.fov * (Math.PI / 180);
    const dist = Math.abs(maxDim / (2 * Math.tan(fov / 2))) * 1.65;

    this.controls.target.set(0, size.y / 2, 0);
    this.camera.position.set(dist * 0.8, size.y / 2 + dist * 0.55, dist * 0.95);
    this.camera.near = Math.max(0.01, maxDim / 1000);
    this.camera.far = Math.max(10000, maxDim * 50);
    this.camera.updateProjectionMatrix();
    this.controls.update();

    return {
      size: [size.x, size.y, size.z],
      triangles: this._countTriangles(object)
    };
  }

  _countTriangles(object) {
    let tris = 0;
    object.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        const geom = obj.geometry;
        tris += geom.index ? geom.index.count / 3 : geom.attributes.position.count / 3;
      }
    });
    return Math.round(tris);
  }

  async _getOCCT() {
    if (this.occtInstance) return this.occtInstance;
    const initFn = window.occtimportjs;
    if (!initFn) throw new Error('OCCT CAD 模組未載入');
    this.occtInstance = await initFn({
      locateFile: (file) => `./vendor/occt-import-js/dist/${file}`
    });
    return this.occtInstance;
  }

  async loadFile(filePath, ext, arrayBuffer) {
    this.clear();
    const group = new THREE.Group();
    const defaultMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.38,
      metalness: 0.18,
      side: THREE.DoubleSide
    });

    if (ext === '.stl') {
      const loader = new STLLoader();
      const geom = loader.parse(arrayBuffer);
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, defaultMat);
      group.add(mesh);
    } else if (ext === '.obj') {
      const text = new TextDecoder().decode(arrayBuffer);
      const loader = new OBJLoader();
      const obj = loader.parse(text);
      obj.traverse(c => { if (c.isMesh && !c.material) c.material = defaultMat; });
      group.add(obj);
    } else if (ext === '.ply') {
      const loader = new PLYLoader();
      const geom = loader.parse(arrayBuffer);
      geom.computeVertexNormals();
      if (geom.index || geom.attributes.normal) {
        const mat = geom.attributes.color
          ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide })
          : defaultMat;
        group.add(new THREE.Mesh(geom, mat));
      } else {
        const pMat = new THREE.PointsMaterial({ size: 0.5, vertexColors: Boolean(geom.attributes.color), color: 0x38bdf8 });
        group.add(new THREE.Points(geom, pMat));
      }
    } else if (ext === '.3mf') {
      const loader = new ThreeMFLoader();
      const obj = loader.parse(arrayBuffer);
      group.add(obj);
    } else if (ext === '.glb' || ext === '.gltf') {
      const loader = new GLTFLoader();
      const gltf = await new Promise((resolve, reject) => {
        loader.parse(arrayBuffer, `file://${filePath.replace(/\\/g, '/')}/`, resolve, reject);
      });
      group.add(gltf.scene);
      if (gltf.animations && gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(gltf.scene);
        this.mixer.clipAction(gltf.animations[0]).play();
      }
    } else if (ext === '.fbx') {
      const loader = new FBXLoader();
      const obj = loader.parse(arrayBuffer, '');
      group.add(obj);
      if (obj.animations && obj.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(obj);
        this.mixer.clipAction(obj.animations[0]).play();
      }
    } else if (ext === '.dae') {
      const text = new TextDecoder().decode(arrayBuffer);
      const loader = new ColladaLoader();
      const dae = loader.parse(text, '');
      group.add(dae.scene);
    } else if (['.step', '.stp', '.iges', '.igs', '.brep'].includes(ext)) {
      const occt = await this._getOCCT();
      const fileData = new Uint8Array(arrayBuffer);
      let result;
      if (ext === '.step' || ext === '.stp') {
        result = occt.ReadStepFile(fileData, null);
      } else if (ext === '.iges' || ext === '.igs') {
        result = occt.ReadIgesFile(fileData, null);
      } else {
        result = occt.ReadBrepFile(fileData, null);
      }
      if (!result || !result.success) {
        throw new Error(`CAD 解析失敗 (${ext})`);
      }
      for (const meshData of result.meshes) {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(meshData.attributes.position.array, 3));
        if (meshData.attributes.normal) {
          geom.setAttribute('normal', new THREE.Float32BufferAttribute(meshData.attributes.normal.array, 3));
        } else {
          geom.computeVertexNormals();
        }
        if (meshData.index) {
          geom.setIndex(new THREE.BufferAttribute(new Uint32Array(meshData.index.array), 1));
        }
        const color = meshData.color
          ? new THREE.Color(meshData.color[0], meshData.color[1], meshData.color[2])
          : new THREE.Color(0x94a3b8);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.35,
          metalness: 0.3,
          side: THREE.DoubleSide
        });
        group.add(new THREE.Mesh(geom, mat));
      }
    } else if (ext === '.gcode' || ext === '.nc' || ext === '.gco') {
      this._parseGcodeIntoGroup(new TextDecoder().decode(arrayBuffer), group);
    }

    this.currentGroup = group;
    this.scene.add(group);
    if (this.wireframe) this.setWireframe(true);
    const metrics = this.fitCamera(group);
    return metrics;
  }

  _parseGcodeIntoGroup(text, group) {
    const lines = text.split(/\r?\n/);
    const extrudePositions = [];
    const travelPositions = [];
    let x = 0, y = 0, z = 0, e = 0;

    for (const raw of lines) {
      const line = raw.split(';')[0].trim();
      if (!line.startsWith('G0') && !line.startsWith('G1')) continue;
      let nx = x, ny = y, nz = z, ne = e;
      let hasMove = false;
      const parts = line.split(/\s+/);
      for (const p of parts) {
        const code = p[0];
        const val = parseFloat(p.slice(1));
        if (Number.isNaN(val)) continue;
        if (code === 'X') { nx = val; hasMove = true; }
        else if (code === 'Y') { ny = val; hasMove = true; }
        else if (code === 'Z') { nz = val; hasMove = true; }
        else if (code === 'E') { ne = val; }
      }
      if (hasMove) {
        // Map CAD (X, Y, Z_up) -> Three.js (X, Z_up as Y, -Y)
        const target = ne > e ? extrudePositions : travelPositions;
        target.push(x, z, -y, nx, nz, -ny);
        x = nx; y = ny; z = nz; e = ne;
      }
    }

    if (extrudePositions.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(extrudePositions, 3));
      group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
    }
    if (travelPositions.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(travelPositions, 3));
      group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.3 })));
    }
  }

  captureScreenshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }
}

import * as THREE from 'three';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';

export class Maker2DViewer {
  constructor(container) {
    this.container = container;
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this.isDragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.stageEl = null;
    this.dxfData = null;
    this.canvas = null;

    this._setupEvents();
  }

  _setupEvents() {
    this.container.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.scale = Math.min(Math.max(this.scale * factor, 0.05), 40);
      this._applyTransform();
    }, { passive: false });

    this.container.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.container.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      this.panX += e.clientX - this.lastX;
      this.panY += e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this._applyTransform();
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
      this.container.style.cursor = 'grab';
    });
  }

  resetView() {
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyTransform();
  }

  _applyTransform() {
    if (this.stageEl) {
      this.stageEl.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.scale})`;
    }
  }

  clear() {
    this.container.innerHTML = '';
    this.stageEl = null;
    this.dxfData = null;
    this.canvas = null;
  }

  async loadImage(filePath, ext, arrayBuffer) {
    this.clear();
    this.resetView();

    const wrapper = document.createElement('div');
    wrapper.className = 'viewer-2d-stage';
    this.stageEl = wrapper;

    if (ext === '.tga') {
      const loader = new TGALoader();
      const tex = loader.parse(arrayBuffer);
      const canvas = document.createElement('canvas');
      canvas.width = tex.image.width;
      canvas.height = tex.image.height;
      const ctx = canvas.getContext('2d');
      ctx.putImageData(new ImageData(new Uint8ClampedArray(tex.image.data), tex.image.width, tex.image.height), 0, 0);
      canvas.className = 'viewer-2d-media';
      wrapper.appendChild(canvas);
      this.container.appendChild(wrapper);
      return { width: tex.image.width, height: tex.image.height, type: 'TGA 遊戲貼圖' };
    }

    if (ext === '.svg') {
      const text = new TextDecoder().decode(arrayBuffer);
      const blob = new Blob([text], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const img = document.createElement('img');
      img.src = url;
      img.className = 'viewer-2d-media';
      img.draggable = false;
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      wrapper.appendChild(img);
      this.container.appendChild(wrapper);
      return { width: img.naturalWidth || 'Vector', height: img.naturalHeight || 'Vector', type: 'SVG 向量圖形' };
    }

    const img = document.createElement('img');
    img.src = `file://${filePath.replace(/\\/g, '/')}`;
    img.className = 'viewer-2d-media';
    img.draggable = false;
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    wrapper.appendChild(img);
    this.container.appendChild(wrapper);
    return { width: img.naturalWidth, height: img.naturalHeight, type: `${ext.slice(1).toUpperCase()} 影像` };
  }

  async loadDXF(text) {
    this.clear();
    this.resetView();

    if (!window.DxfParser) {
      throw new Error('無法載入 DXF 解析模組');
    }
    const parser = new window.DxfParser();

    const dxf = parser.parseSync(text);
    this.dxfData = dxf;

    const canvas = document.createElement('canvas');
    const w = Math.max(this.container.clientWidth, 1200);
    const h = Math.max(this.container.clientHeight, 800);
    canvas.width = w * 2;
    canvas.height = h * 2;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.className = 'viewer-2d-media';

    const wrapper = document.createElement('div');
    wrapper.className = 'viewer-2d-stage';
    wrapper.appendChild(canvas);
    this.stageEl = wrapper;
    this.container.appendChild(wrapper);

    const info = this._renderDXFToCanvas(dxf, canvas);
    return info;
  }

  _renderDXFToCanvas(dxf, canvas) {
    const ctx = canvas.getContext('2d');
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
      if (ent.start && ent.end) { expand(ent.start.x, ent.start.y); expand(ent.end.x, ent.end.y); }
      if (ent.center && ent.radius) {
        expand(ent.center.x - ent.radius, ent.center.y - ent.radius);
        expand(ent.center.x + ent.radius, ent.center.y + ent.radius);
      }
      if (ent.position) expand(ent.position.x, ent.position.y);
    }

    if (!Number.isFinite(minX)) {
      minX = 0; minY = 0; maxX = 100; maxY = 100;
    }

    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const pad = 80;
    const scale = Math.min((canvas.width - pad * 2) / spanX, (canvas.height - pad * 2) / spanY);
    const offsetX = (canvas.width - spanX * scale) / 2 - minX * scale;
    const offsetY = (canvas.height - spanY * scale) / 2 + maxY * scale;

    const tx = (x) => x * scale + offsetX;
    const ty = (y) => offsetY - y * scale;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle CAD grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < canvas.width; gx += 80) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, canvas.height); ctx.stroke();
    }
    for (let gy = 0; gy < canvas.height; gy += 80) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(canvas.width, gy); ctx.stroke();
    }

    const palette = ['#38bdf8', '#22c55e', '#facc15', '#f472b6', '#a78bfa', '#fb923c', '#e2e8f0'];
    ctx.lineWidth = 2;

    for (const ent of entities) {
      const colorIdx = Math.abs((ent.colorIndex || 0)) % palette.length;
      ctx.strokeStyle = palette[colorIdx];
      ctx.fillStyle = palette[colorIdx];

      if (ent.type === 'LINE' && ent.vertices?.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(tx(ent.vertices[0].x), ty(ent.vertices[0].y));
        ctx.lineTo(tx(ent.vertices[1].x), ty(ent.vertices[1].y));
        ctx.stroke();
      } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices?.length) {
        ctx.beginPath();
        ent.vertices.forEach((v, i) => {
          if (i === 0) ctx.moveTo(tx(v.x), ty(v.y));
          else ctx.lineTo(tx(v.x), ty(v.y));
        });
        if (ent.shape) ctx.closePath();
        ctx.stroke();
      } else if (ent.type === 'CIRCLE' && ent.center) {
        ctx.beginPath();
        ctx.arc(tx(ent.center.x), ty(ent.center.y), ent.radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ent.type === 'ARC' && ent.center) {
        ctx.beginPath();
        ctx.arc(
          tx(ent.center.x),
          ty(ent.center.y),
          ent.radius * scale,
          -ent.endAngle,
          -ent.startAngle
        );
        ctx.stroke();
      } else if ((ent.type === 'TEXT' || ent.type === 'MTEXT') && (ent.startPoint || ent.position)) {
        const pt = ent.startPoint || ent.position;
        ctx.font = '22px "Segoe UI", sans-serif';
        ctx.fillText(ent.text || '', tx(pt.x), ty(pt.y));
      }
    }

    return {
      width: `${spanX.toFixed(1)}`,
      height: `${spanY.toFixed(1)}`,
      entities: entities.length,
      layers: Object.keys(dxf?.tables?.layer?.layers || {}).length,
      type: 'DXF 工業 CAD 圖紙'
    };
  }
}

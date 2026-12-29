import { Maker3DViewer } from './viewers/viewer3d.js';
import { Maker2DViewer } from './viewers/viewer2d.js';
import { MakerMediaViewer } from './viewers/viewerMedia.js';
import { ThumbnailGenerator } from './viewers/thumbnailer.js';

const EXT_CATEGORY = {
  image: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif', '.tga']),
  media: new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi', '.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac']),
  video: new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi']),
  audio: new Set(['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac']),
  '2d': new Set(['.svg', '.dxf']),
  '3d': new Set(['.stl', '.obj', '.3mf', '.glb', '.gltf', '.fbx', '.ply', '.dae', '.step', '.stp', '.iges', '.igs', '.brep', '.gcode', '.nc', '.gco'])
};

const el = (id) => document.getElementById(id);

const state = {
  files: [],
  filteredFiles: [],
  renderedCount: 0,
  batchSize: 80,
  currentCategory: 'all',
  currentFile: null,
  currentFolder: null,
  sidebarMode: 'grid',
  galleryMode: false
};

// Initialize Engines
const viewer3D = new Maker3DViewer(el('viewer3DContainer'), ({ fps }) => {
  el('fpsBadge').textContent = `${fps} FPS`;
});
const viewer2D = new Maker2DViewer(el('viewer2DContainer'));
const viewerMedia = new MakerMediaViewer(el('viewerMediaContainer'));
const thumbGen = new ThumbnailGenerator();

// Lazy observer for thumbnails
const thumbObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      const img = entry.target;
      const fileObj = img._fileObj;
      if (fileObj) {
        thumbGen.enqueue(fileObj, img);
        thumbObserver.unobserve(img);
      }
    }
  }
}, { rootMargin: '150px' });

// Display initial GPU info
const gpuInfo = viewer3D.getGPUInfo();
el('gpuBadge').textContent = `GPU: ${gpuInfo.renderer.slice(0, 42)}`;

function getCategory(ext) {
  if (EXT_CATEGORY['3d'].has(ext)) return '3d';
  if (EXT_CATEGORY['2d'].has(ext)) return '2d';
  if (EXT_CATEGORY.image.has(ext)) return 'image';
  if (EXT_CATEGORY.media.has(ext)) return 'media';
  return 'other';
}

function getIcon(ext) {
  if (EXT_CATEGORY['3d'].has(ext)) return '🧊';
  if (EXT_CATEGORY['2d'].has(ext)) return '📐';
  if (EXT_CATEGORY.image.has(ext)) return '🖼️';
  if (EXT_CATEGORY.video.has(ext)) return '🎬';
  if (EXT_CATEGORY.audio.has(ext)) return '🎵';
  return '📄';
}

function formatSize(bytes) {
  if (!bytes) return '--';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createThumbCard(fileObj, onClick) {
  const card = document.createElement('div');
  card.className = `thumb-card${state.currentFile?.path === fileObj.path ? ' active' : ''}`;
  card.dataset.path = fileObj.path;
  card.title = `${fileObj.name}\n${fileObj.path}`;

  const box = document.createElement('div');
  box.className = 'thumb-box';

  const img = document.createElement('img');
  img.className = 'thumb-img';
  img.decoding = 'async';
  img._fileObj = fileObj;

  const icon = document.createElement('span');
  icon.className = 'thumb-fallback-icon';
  icon.textContent = getIcon(fileObj.ext);

  const badge = document.createElement('span');
  badge.className = 'thumb-ext-badge';
  badge.textContent = fileObj.ext.slice(1).toUpperCase();

  box.appendChild(img);
  box.appendChild(icon);
  box.appendChild(badge);

  const title = document.createElement('div');
  title.className = 'thumb-title';
  title.textContent = fileObj.name;

  card.appendChild(box);
  card.appendChild(title);
  card.onclick = onClick;

  thumbObserver.observe(img);
  return card;
}

function updateActiveHighlight(filePath) {
  document.querySelectorAll('.thumb-card.active, .file-item.active').forEach(node => {
    node.classList.remove('active');
  });
  document.querySelectorAll(`[data-path="${CSS.escape(filePath)}"]`).forEach(node => {
    if (node.classList.contains('thumb-card') || node.classList.contains('file-item')) {
      node.classList.add('active');
    }
  });
}

function appendFileBatch(container, items, isGrid) {
  const frag = document.createDocumentFragment();
  for (const f of items) {
    if (isGrid) {
      frag.appendChild(createThumbCard(f, () => {
        state.galleryMode = false;
        el('btnToggleGallery').classList.remove('btn-primary');
        openMakerFile(f);
      }));
    } else {
      const li = document.createElement('li');
      li.className = `file-item${state.currentFile?.path === f.path ? ' active' : ''}`;
      li.dataset.path = f.path;
      li.innerHTML = `
        <div class="file-item-left">
          <span>${getIcon(f.ext)}</span>
          <span class="file-item-name" title="${f.path}">${f.name}</span>
        </div>
        <span class="file-ext-tag">${f.ext.slice(1).toUpperCase()}</span>
      `;
      li.onclick = () => {
        state.galleryMode = false;
        el('btnToggleGallery').classList.remove('btn-primary');
        openMakerFile(f);
      };
      frag.appendChild(li);
    }
  }
  container.appendChild(frag);
}

function renderFileList() {
  const query = el('searchInput').value.trim().toLowerCase();
  state.filteredFiles = state.files.filter(f => {
    const matchCat = state.currentCategory === 'all' || getCategory(f.ext) === state.currentCategory;
    const matchQuery = !query || f.name.toLowerCase().includes(query) || f.ext.includes(query);
    return matchCat && matchQuery;
  });

  el('fileCountLabel').textContent = `${state.filteredFiles.length} / ${state.files.length} 檔案`;
  const listEl = el('fileList');
  listEl.innerHTML = '';
  listEl.className = state.sidebarMode === 'grid' ? 'file-list side-grid-mode' : 'file-list';
  state.renderedCount = 0;

  const firstBatch = state.filteredFiles.slice(0, state.batchSize);
  appendFileBatch(listEl, firstBatch, state.sidebarMode === 'grid');
  state.renderedCount = firstBatch.length;

  if (state.galleryMode) {
    renderGallery();
  }
}

// Incremental scroll loading for huge folders
el('fileList').addEventListener('scroll', () => {
  const listEl = el('fileList');
  if (state.renderedCount >= state.filteredFiles.length) return;
  if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 200) {
    const next = state.filteredFiles.slice(state.renderedCount, state.renderedCount + state.batchSize);
    appendFileBatch(listEl, next, state.sidebarMode === 'grid');
    state.renderedCount += next.length;
  }
});

function renderGallery() {
  hideAllViewers();
  const gal = el('galleryContainer');
  gal.style.display = 'grid';
  gal.innerHTML = '';
  el('currentFileLabel').textContent = `🗂️ 縮圖總覽模式 — ${state.currentFolder || '已選檔案'} (${state.filteredFiles.length} 項)`;

  const firstBatch = state.filteredFiles.slice(0, 120);
  appendFileBatch(gal, firstBatch, true);
  gal._rendered = firstBatch.length;
}

el('galleryContainer').addEventListener('scroll', () => {
  const gal = el('galleryContainer');
  const rendered = gal._rendered || 0;
  if (rendered >= state.filteredFiles.length) return;
  if (gal.scrollTop + gal.clientHeight >= gal.scrollHeight - 300) {
    const next = state.filteredFiles.slice(rendered, rendered + 120);
    appendFileBatch(gal, next, true);
    gal._rendered = rendered + next.length;
  }
});

// Folder Tree Browsing
async function loadFolderPath(folderPath) {
  state.currentFolder = folderPath;
  document.querySelectorAll('.tree-row').forEach(r => {
    r.classList.toggle('active', r.dataset.path === folderPath);
  });
  el('fileCountLabel').textContent = '⚡ 極速掃描中...';
  state.files = await window.makerAPI.scanFolder(folderPath, el('chkRecursive').checked);
  renderFileList();
  if (state.galleryMode) {
    renderGallery();
  } else if (state.files.length > 0) {
    openMakerFile(state.files[0]);
  } else {
    hideAllViewers();
    el('emptyState').style.display = 'block';
    el('currentFileLabel').textContent = `📁 ${folderPath} (此資料夾無支援的創客檔案)`;
  }
}

function createTreeNode(item) {
  const wrap = document.createElement('div');
  const row = document.createElement('div');
  row.className = 'tree-row';
  row.dataset.path = item.path;
  row.title = item.path;

  const arrow = document.createElement('span');
  arrow.className = 'tree-arrow';
  arrow.textContent = '▶';

  const label = document.createElement('span');
  label.textContent = `${item.icon || '📁'} ${item.name}`;

  const childrenBox = document.createElement('div');
  childrenBox.className = 'tree-children';
  childrenBox.style.display = 'none';

  let loaded = false;
  arrow.onclick = async (e) => {
    e.stopPropagation();
    const isOpen = childrenBox.style.display === 'block';
    if (isOpen) {
      childrenBox.style.display = 'none';
      arrow.textContent = '▶';
    } else {
      childrenBox.style.display = 'block';
      arrow.textContent = '▼';
      if (!loaded) {
        loaded = true;
        const subdirs = await window.makerAPI.listSubdirs(item.path);
        if (subdirs.length === 0) {
          arrow.textContent = '•';
        } else {
          const frag = document.createDocumentFragment();
          subdirs.forEach(sub => frag.appendChild(createTreeNode(sub)));
          childrenBox.appendChild(frag);
        }
      }
    }
  };

  row.onclick = () => loadFolderPath(item.path);
  row.appendChild(arrow);
  row.appendChild(label);
  wrap.appendChild(row);
  wrap.appendChild(childrenBox);
  return wrap;
}

async function initFolderTree() {
  const treeEl = el('folderTree');
  treeEl.innerHTML = '';
  const quick = await window.makerAPI.getQuickFolders();
  const frag = document.createDocumentFragment();
  quick.forEach(item => frag.appendChild(createTreeNode(item)));
  treeEl.appendChild(frag);
}

function hideAllViewers() {
  el('emptyState').style.display = 'none';
  el('galleryContainer').style.display = 'none';
  el('viewer3DContainer').style.display = 'none';
  el('viewer2DContainer').style.display = 'none';
  el('viewerMediaContainer').style.display = 'none';
  el('controls3D').style.display = 'none';
  el('controls2D').style.display = 'none';
  viewerMedia.clear();
}

async function openMakerFile(fileObj) {
  state.currentFile = fileObj;
  updateActiveHighlight(fileObj.path);
  hideAllViewers();

  el('currentFileLabel').textContent = `${getIcon(fileObj.ext)} ${fileObj.name}`;
  el('btnShowInExplorer').style.display = 'inline-block';
  el('metaDims').textContent = '載入中...';
  el('metaExtra').textContent = '';

  window.makerAPI.getFileStat(fileObj.path).then(st => {
    if (state.currentFile?.path === fileObj.path) {
      el('currentFileLabel').textContent = `${getIcon(fileObj.ext)} ${fileObj.name} (${formatSize(st.size)})`;
    }
  });

  try {
    const ext = fileObj.ext.toLowerCase();

    if (EXT_CATEGORY['3d'].has(ext)) {
      el('viewer3DContainer').style.display = 'block';
      el('controls3D').style.display = 'flex';
      viewer3D.resize();
      const buf = await window.makerAPI.readBuffer(fileObj.path);
      const metrics = await viewer3D.loadFile(fileObj.path, ext, buf);
      const [sx, sy, sz] = metrics.size.map(v => v.toFixed(1));
      const a1Fit = (metrics.size[0] <= 180 && metrics.size[1] <= 180 && metrics.size[2] <= 180)
        ? '✅ A1 mini 可印'
        : '⚠️ 超過 180mm 需拆件';
      el('metaDims').textContent = `尺寸: ${sx} × ${sz} × ${sy} (W×D×H)`;
      el('metaExtra').textContent = `三角面: ${(metrics.triangles || 0).toLocaleString()} | ${a1Fit}`;
    } else if (ext === '.dxf') {
      el('viewer2DContainer').style.display = 'flex';
      el('controls2D').style.display = 'flex';
      const text = await window.makerAPI.readText(fileObj.path);
      const info = await viewer2D.loadDXF(text);
      el('metaDims').textContent = `CAD 範圍: ${info.width} × ${info.height}`;
      el('metaExtra').textContent = `圖元: ${info.entities} | 圖層: ${info.layers}`;
    } else if (EXT_CATEGORY.image.has(ext) || ext === '.svg') {
      el('viewer2DContainer').style.display = 'flex';
      el('controls2D').style.display = 'flex';
      const needsBuf = ext === '.tga' || ext === '.svg';
      const buf = needsBuf ? await window.makerAPI.readBuffer(fileObj.path) : null;
      const info = await viewer2D.loadImage(fileObj.path, ext, buf);
      el('metaDims').textContent = `解析度: ${info.width} × ${info.height}`;
      el('metaExtra').textContent = info.type;
    } else if (EXT_CATEGORY.video.has(ext)) {
      el('viewerMediaContainer').style.display = 'flex';
      const info = viewerMedia.loadVideo(fileObj.path, ext);
      el('metaDims').textContent = '硬體解碼播放中';
      el('metaExtra').textContent = info.type;
    } else if (EXT_CATEGORY.audio.has(ext)) {
      el('viewerMediaContainer').style.display = 'flex';
      const info = viewerMedia.loadAudio(fileObj.path, fileObj.name, ext);
      el('metaDims').textContent = '即時音訊頻譜 (60fps)';
      el('metaExtra').textContent = info.type;
    }
  } catch (err) {
    el('metaDims').textContent = '❌ 載入失敗';
    el('metaExtra').textContent = err.message;
  }
}

// =========================================================
// Resizable & Movable Panels (上下左右調整與移動對調 + 記憶)
// =========================================================
function initLayoutSystem() {
  const sidebar = el('sidebar');
  const workspace = el('workspace');
  const folderSection = el('folderTreeSection');
  const resizerV = el('resizerV');
  const resizerH = el('resizerH');

  // Restore saved layout
  const savedWidth = localStorage.getItem('mv_sidebar_w');
  if (savedWidth) sidebar.style.width = `${savedWidth}px`;
  const savedTreeH = localStorage.getItem('mv_tree_h');
  if (savedTreeH) folderSection.style.height = `${savedTreeH}px`;
  if (localStorage.getItem('mv_dock') === 'right') workspace.classList.add('dock-right');
  if (localStorage.getItem('mv_swap_v') === '1') sidebar.classList.add('swap-vertical');

  // Horizontal resize (Left <-> Right)
  let draggingV = false;
  resizerV.addEventListener('mousedown', () => {
    draggingV = true;
    resizerV.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
  });
  resizerV.addEventListener('dblclick', () => {
    sidebar.style.width = '340px';
    localStorage.setItem('mv_sidebar_w', '340');
    viewer3D.resize();
  });

  // Vertical resize (Up <-> Down)
  let draggingH = false;
  resizerH.addEventListener('mousedown', () => {
    draggingH = true;
    resizerH.classList.add('dragging');
    document.body.style.cursor = 'row-resize';
  });

  window.addEventListener('mousemove', (e) => {
    if (draggingV) {
      const isRight = workspace.classList.contains('dock-right');
      const newW = isRight ? window.innerWidth - e.clientX : e.clientX;
      const clamped = Math.min(Math.max(newW, 220), 760);
      sidebar.style.width = `${clamped}px`;
      localStorage.setItem('mv_sidebar_w', String(clamped));
      viewer3D.resize();
    } else if (draggingH) {
      const rect = sidebar.getBoundingClientRect();
      const isSwapped = sidebar.classList.contains('swap-vertical');
      const newH = isSwapped ? rect.bottom - e.clientY : e.clientY - rect.top;
      const clamped = Math.min(Math.max(newH, 75), rect.height - 150);
      folderSection.style.height = `${clamped}px`;
      localStorage.setItem('mv_tree_h', String(clamped));
    }
  });

  window.addEventListener('mouseup', () => {
    if (draggingV || draggingH) {
      draggingV = false;
      draggingH = false;
      resizerV.classList.remove('dragging');
      resizerH.classList.remove('dragging');
      document.body.style.cursor = '';
    }
  });

  // Move Sidebar Left <-> Right
  el('btnSwapDock').onclick = () => {
    const isRight = workspace.classList.toggle('dock-right');
    localStorage.setItem('mv_dock', isRight ? 'right' : 'left');
    viewer3D.resize();
  };

  // Swap Folder Tree <-> File List Up/Down
  el('btnSwapVertical').onclick = () => {
    const isSwapped = sidebar.classList.toggle('swap-vertical');
    localStorage.setItem('mv_swap_v', isSwapped ? '1' : '0');
  };

  // Thumbnail Size Control (Slider + Ctrl+Wheel)
  const applyThumbSize = (size) => {
    const clamped = Math.min(Math.max(Number(size) || 140, 90), 360);
    document.documentElement.style.setProperty('--thumb-size', `${clamped}px`);
    el('thumbSizeSlider').value = String(clamped);
    el('thumbSizeLabel').textContent = `${clamped}px`;
    localStorage.setItem('mv_thumb_size', String(clamped));
  };

  const savedThumbSize = localStorage.getItem('mv_thumb_size');
  applyThumbSize(savedThumbSize || 140);

  el('thumbSizeSlider').addEventListener('input', (e) => {
    applyThumbSize(e.target.value);
  });

  [el('fileList'), el('galleryContainer')].forEach(area => {
    area.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const cur = Number(el('thumbSizeSlider').value);
      applyThumbSize(cur + (e.deltaY < 0 ? 15 : -15));
    }, { passive: false });
  });
}

// Button Actions
async function handleOpenFolder() {
  const res = await window.makerAPI.openFolder();
  if (!res) return;
  await loadFolderPath(res.folderPath);
}

async function handleOpenFiles() {
  const files = await window.makerAPI.openFiles();
  if (!files || !files.length) return;
  state.files = files;
  renderFileList();
  openMakerFile(files[0]);
}

el('btnOpenFolder').onclick = handleOpenFolder;
el('btnWelcomeFolder').onclick = handleOpenFolder;
el('btnOpenFiles').onclick = handleOpenFiles;
el('btnWelcomeFiles').onclick = handleOpenFiles;
el('btnRefreshTree').onclick = initFolderTree;

el('btnToggleGallery').onclick = () => {
  state.galleryMode = !state.galleryMode;
  el('btnToggleGallery').classList.toggle('btn-primary', state.galleryMode);
  if (state.galleryMode) {
    renderGallery();
  } else if (state.currentFile) {
    openMakerFile(state.currentFile);
  } else {
    hideAllViewers();
    el('emptyState').style.display = 'block';
  }
};

el('btnSideGrid').onclick = () => {
  state.sidebarMode = 'grid';
  el('btnSideGrid').classList.add('active');
  el('btnSideList').classList.remove('active');
  renderFileList();
};

el('btnSideList').onclick = () => {
  state.sidebarMode = 'list';
  el('btnSideList').classList.add('active');
  el('btnSideGrid').classList.remove('active');
  renderFileList();
};

el('chkRecursive').onchange = async () => {
  if (!state.currentFolder) return;
  state.files = await window.makerAPI.scanFolder(state.currentFolder, el('chkRecursive').checked);
  renderFileList();
};

el('searchInput').oninput = renderFileList;
el('filterTabs').onclick = (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.currentCategory = btn.dataset.cat;
  renderFileList();
};

// 3D Controls
el('btnWireframe').onclick = () => {
  const next = !viewer3D.wireframe;
  viewer3D.setWireframe(next);
  el('btnWireframe').classList.toggle('active', next);
};
el('btnGrid').onclick = () => {
  const next = !el('btnGrid').classList.contains('active');
  viewer3D.setGridVisible(next);
  el('btnGrid').classList.toggle('active', next);
};
el('btnAutoRotate').onclick = () => {
  const next = !viewer3D.autoRotate;
  viewer3D.setAutoRotate(next);
  el('btnAutoRotate').classList.toggle('active', next);
};
el('btnResetCam').onclick = () => {
  if (viewer3D.currentGroup) viewer3D.fitCamera(viewer3D.currentGroup);
};
el('btnSnapshot').onclick = () => {
  const dataUrl = viewer3D.captureScreenshot();
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${state.currentFile?.name || 'model'}_preview.png`;
  a.click();
};

// 2D Controls
el('btnReset2D').onclick = () => viewer2D.resetView();
el('btnBackdrop2D').onclick = () => el('viewer2DContainer').classList.toggle('checkerboard');

el('btnShowInExplorer').onclick = () => {
  if (state.currentFile) window.makerAPI.showInExplorer(state.currentFile.path);
};

// Drag & Drop from Windows Explorer
const dropZone = el('dropZone');
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const dropped = Array.from(e.dataTransfer.files).map(f => {
    const fullPath = window.makerAPI.getPathForFile(f);
    const dot = f.name.lastIndexOf('.');
    return {
      name: f.name,
      path: fullPath,
      ext: dot >= 0 ? f.name.slice(dot).toLowerCase() : '',
      size: f.size
    };
  });
  if (dropped.length) {
    state.files = dropped;
    renderFileList();
    openMakerFile(dropped[0]);
  }
});

// Diagnostics Modal
async function showDiagnostics(runFreshPS = false) {
  el('diagModal').style.display = 'flex';
  el('diagBody').innerHTML = '<p>⏳ 正在檢測 Windows 版本、CPU、記憶體與 GPU 算力...</p>';

  if (runFreshPS) {
    await window.makerAPI.runSystemCheck();
  }
  const d = await window.makerAPI.getDiagnostics();
  const ps = d.psReport;
  const gpusHtml = (ps?.gpus || []).map(g =>
    `<div>${g.Name} <span class="${g.IsDiscrete ? 'diag-ok' : 'diag-warn'}">${g.IsDiscrete ? '[獨立顯卡加速]' : '[內顯]'}</span> (驅動 ${g.DriverVersion})</div>`
  ).join('') || `<div>${gpuInfo.renderer}</div>`;

  el('diagBody').innerHTML = `
    <div class="diag-grid">
      <div class="diag-label">作業系統</div>
      <div class="diag-ok">${ps?.os?.label || `Windows (${d.osRelease})`}</div>
      <div class="diag-label">處理器</div>
      <div>${ps?.cpu?.name || d.cpuModel} (${d.cpus} 執行緒)</div>
      <div class="diag-label">系統記憶體</div>
      <div>${d.totalMemGB} GB (可用 ${d.freeMemGB} GB)</div>
      <div class="diag-label">實體顯示卡</div>
      <div>${gpusHtml}</div>
      <div class="diag-label">WebGL2 渲染器</div>
      <div class="diag-ok">${gpuInfo.renderer} (Max Texture: ${gpuInfo.maxTextureSize}px)</div>
      <div class="diag-label">GPU 加速狀態</div>
      <div class="diag-ok">WebGL: ${d.gpuFeatures?.webgl || 'enabled'} | 視訊解碼: ${d.gpuFeatures?.video_decode || 'enabled'}</div>
      <div class="diag-label">Node / Electron</div>
      <div>Electron ${d.electronVersion} / Chromium ${d.chromiumVersion}</div>
    </div>
  `;
}

el('btnDiagnostics').onclick = () => showDiagnostics(false);
el('btnReRunDiag').onclick = () => showDiagnostics(true);
el('btnCloseDiag').onclick = () => { el('diagModal').style.display = 'none'; };
el('btnCloseDiag2').onclick = () => { el('diagModal').style.display = 'none'; };

// External File Open
window.makerAPI.onExternalFile((filePath) => {
  const name = filePath.split(/[\\/]/).pop();
  const dot = name.lastIndexOf('.');
  const fileObj = { name, path: filePath, ext: dot >= 0 ? name.slice(dot).toLowerCase() : '', size: 0 };
  state.files = [fileObj];
  renderFileList();
  openMakerFile(fileObj);
});

// Boot Layout & Folder Tree
initLayoutSystem();
initFolderTree();

const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

// Enable maximum GPU hardware acceleration on Windows 10/11
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('enable-accelerated-video-decode');

const SUPPORTED_EXTENSIONS = new Set([
  // Images & Game Textures
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif', '.tga',
  // Videos
  '.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi',
  // Audio & Game SFX/BGM
  '.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac',
  // 2D Maker / Vector / CAD / Toolpath
  '.svg', '.dxf', '.gcode', '.nc', '.gco',
  // 3D Models / Game Assets / Industrial CAD
  '.stl', '.obj', '.3mf', '.glb', '.gltf', '.fbx', '.ply', '.dae',
  '.step', '.stp', '.iges', '.igs', '.brep'
]);

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0b0f17',
    title: 'MakerVision Pro — 創客全能 GPU 圖影與 3D/CAD 檢視器',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false // Allow local file:// URLs for high-speed streaming video/audio/images
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));

  // If opened with a file argument from Windows Explorer
  mainWindow.webContents.on('did-finish-load', () => {
    const fileArg = process.argv.slice(1).find(arg => !arg.startsWith('-') && fs.existsSync(arg));
    if (fileArg) {
      mainWindow.webContents.send('open-external-file', path.resolve(fileArg));
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function scanDirectory(dirPath, recursive = false, maxFiles = 2000) {
  const results = [];
  function walk(currentDir) {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (recursive && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (SUPPORTED_EXTENSIONS.has(ext)) {
          results.push({
            name: entry.name,
            path: fullPath,
            ext
          });
        }
      }
    }
  }
  walk(dirPath);
  return results.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}

// IPC Handlers
ipcMain.handle('dialog:open-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  const folderPath = res.filePaths[0];
  return {
    folderPath,
    files: scanDirectory(folderPath, false)
  };
});

ipcMain.handle('dialog:open-files', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'All Maker, Media & CAD Files',
        extensions: Array.from(SUPPORTED_EXTENSIONS).map(e => e.slice(1))
      }
    ]
  });
  if (res.canceled || !res.filePaths.length) return [];
  return res.filePaths.map(fp => {
    const stat = fs.statSync(fp);
    return {
      name: path.basename(fp),
      path: fp,
      ext: path.extname(fp).toLowerCase(),
      size: stat.size,
      mtime: stat.mtimeMs
    };
  });
});

ipcMain.handle('fs:scan-folder', async (_evt, folderPath, recursive) => {
  if (!folderPath || !fs.existsSync(folderPath)) return [];
  return scanDirectory(folderPath, Boolean(recursive));
});

ipcMain.handle('fs:get-file-stat', async (_evt, filePath) => {
  try {
    const st = await fs.promises.stat(filePath);
    return { size: st.size, mtime: st.mtimeMs };
  } catch {
    return { size: 0, mtime: 0 };
  }
});

ipcMain.handle('fs:get-native-thumb', async (_evt, filePath) => {
  try {
    const img = await nativeImage.createThumbnailFromPath(filePath, { width: 240, height: 180 });
    if (img && !img.isEmpty()) {
      return img.toDataURL();
    }
  } catch {
    // Fallback to renderer
  }
  return null;
});

ipcMain.handle('fs:list-subdirs', async (_evt, dirPath) => {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries
      .filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules' && !e.name.startsWith('$'))
      .map(e => ({
        name: e.name,
        path: path.join(dirPath, e.name)
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
  } catch {
    return [];
  }
});

ipcMain.handle('fs:get-quick-folders', async () => {
  const home = os.homedir();
  const candidates = [
    { name: '桌面 (Desktop)', path: path.join(home, 'Desktop'), icon: '🖥️' },
    { name: '下載 (Downloads)', path: path.join(home, 'Downloads'), icon: '⬇️' },
    { name: '文件 (Documents)', path: path.join(home, 'Documents'), icon: '📁' },
    { name: '圖片 (Pictures)', path: path.join(home, 'Pictures'), icon: '🖼️' },
    { name: '影片 (Videos)', path: path.join(home, 'Videos'), icon: '🎬' }
  ];
  const folders = candidates.filter(c => fs.existsSync(c.path));

  // Add available Windows drives (C:\, D:\, H:\, etc.)
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const drive = `${letter}:\\`;
    try {
      if (fs.existsSync(drive)) {
        folders.push({ name: `磁碟 (${letter}:)`, path: drive, icon: '💾' });
      }
    } catch {
      // Ignore inaccessible drive
    }
  }
  return folders;
});

ipcMain.handle('fs:read-buffer', async (_evt, filePath) => {
  const buf = await fs.promises.readFile(filePath);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});

ipcMain.handle('fs:read-text', async (_evt, filePath) => {
  return fs.promises.readFile(filePath, 'utf8');
});

ipcMain.handle('fs:show-in-explorer', async (_evt, filePath) => {
  shell.showItemInFolder(filePath);
});

ipcMain.handle('system:get-diagnostics', async () => {
  let gpuInfo = null;
  try {
    gpuInfo = await app.getGPUInfo('complete');
  } catch {
    gpuInfo = null;
  }

  const gpuFeatures = app.getGPUFeatureStatus();
  const reportPath = path.join(__dirname, '..', 'system_report.json');
  let psReport = null;
  if (fs.existsSync(reportPath)) {
    try {
      psReport = JSON.parse(fs.readFileSync(reportPath, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      psReport = null;
    }
  }

  return {
    platform: process.platform,
    osRelease: os.release(),
    arch: os.arch(),
    cpus: os.cpus().length,
    cpuModel: os.cpus()[0]?.model || 'Unknown',
    totalMemGB: +(os.totalmem() / (1024 ** 3)).toFixed(1),
    freeMemGB: +(os.freemem() / (1024 ** 3)).toFixed(1),
    electronVersion: process.versions.electron,
    chromiumVersion: process.versions.chrome,
    gpuFeatures,
    gpuDevices: gpuInfo?.gpuDevice || [],
    psReport
  };
});

ipcMain.handle('system:run-ps-check', async () => {
  const scriptPath = path.join(__dirname, '..', 'scripts', 'system-check.ps1');
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-JsonOnly'],
      { windowsHide: true, timeout: 20000 },
      (err, stdout) => {
        if (err) {
          resolve({ error: err.message });
          return;
        }
        try {
          resolve(JSON.parse(stdout.replace(/^\uFEFF/, '')));
        } catch (parseErr) {
          resolve({ error: parseErr.message, raw: stdout });
        }
      }
    );
  });
});

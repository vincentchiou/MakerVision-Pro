import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve('.');

console.log('1. Checking required project files...');
const requiredFiles = [
  'package.json',
  'STATE.md',
  '一鍵環境檢測與安裝.bat',
  'scripts/system-check.ps1',
  'electron/main.js',
  'electron/preload.js',
  'src/index.html',
  'src/styles.css',
  'src/app.js',
  'src/viewers/viewer3d.js',
  'src/viewers/viewer2d.js',
  'src/viewers/viewerMedia.js'
];
for (const rel of requiredFiles) {
  assert.ok(fs.existsSync(path.join(root, rel)), `Missing required file: ${rel}`);
}
console.log('   All required files exist.');

console.log('2. Running PowerShell system-check.ps1 -JsonOnly...');
const psOut = execFileSync(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'system-check.ps1'), '-JsonOnly'],
  { encoding: 'utf8' }
);
const report = JSON.parse(psOut.replace(/^\uFEFF/, ''));
assert.ok(report.os && report.os.isSupported, 'OS should be supported Windows 10/11');
assert.ok(report.gpus && report.gpus.length >= 1, 'At least one GPU should be detected');
assert.ok(report.runtimes && report.runtimes.hasNode, 'Node.js should be detected');
console.log(`   OS: ${report.os.label}, GPUs: ${report.gpus.map(g => g.Name).join(', ')}`);

console.log('3. Checking syntax of Electron main & preload...');
execFileSync('node', ['--check', path.join(root, 'electron', 'main.js')]);
execFileSync('node', ['--check', path.join(root, 'electron', 'preload.js')]);
console.log('   Syntax checks passed.');

console.log('ALL QA CHECKS PASSED.');

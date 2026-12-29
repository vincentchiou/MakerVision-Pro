param(
    [switch]$JsonOnly,
    [switch]$AutoInstall
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "SilentlyContinue"

function Write-Section($title) {
    if (-not $JsonOnly) {
        Write-Host ""
        Write-Host "==================================================" -ForegroundColor Cyan
        Write-Host "  $title" -ForegroundColor White
        Write-Host "==================================================" -ForegroundColor Cyan
    }
}

# 1. OS Check (Windows 10 / Windows 11)
$os = Get-CimInstance Win32_OperatingSystem
$build = [int]$os.BuildNumber
$isWin11 = $build -ge 22000
$isWin10Or11 = $build -ge 10240
$osLabel = if ($isWin11) { "Windows 11 (Build $build)" } elseif ($isWin10Or11) { "Windows 10 (Build $build)" } else { "$($os.Caption) (Build $build)" }

# 2. CPU & RAM
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$ramGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$freeRamGB = [math]::Round($os.FreePhysicalMemory / 1MB, 1)

# 3. GPU & VRAM
$gpus = Get-CimInstance Win32_VideoController | ForEach-Object {
    $vramBytes = $_.AdapterRAM
    # WMI AdapterRAM is uint32 and caps at 4GB; handle gracefully
    $vramGB = if ($vramBytes -gt 0) { [math]::Round($vramBytes / 1GB, 2) } else { 0 }
    [PSCustomObject]@{
        Name          = $_.Name
        DriverVersion = $_.DriverVersion
        Status        = $_.Status
        VRAM_GB       = $vramGB
        IsDiscrete    = ($_.Name -match "NVIDIA|Radeon|RTX|GTX|RX |Arc")
    }
}

# 4. Runtimes (Node.js, npm, winget, FFmpeg)
$nodeVer = (& node -v 2>$null)
$npmVer = (& npm -v 2>$null)
$wingetVer = (& winget --version 2>$null)
$ffmpegVer = (& ffmpeg -version 2>$null | Select-Object -First 1)

$hasNode = [bool]$nodeVer
$hasWinget = [bool]$wingetVer
$hasFfmpeg = [bool]$ffmpegVer

# Auto-install missing Node.js if requested
if ($AutoInstall -and -not $hasNode) {
    Write-Section "自動安裝缺少的執行環境 (Node.js LTS)"
    if ($hasWinget) {
        Write-Host "[安裝中] 偵測到未安裝 Node.js，正透過 winget 自動安裝 OpenJS.NodeJS.LTS..." -ForegroundColor Yellow
        winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
        $nodeVer = (& node -v 2>$null)
        $npmVer = (& npm -v 2>$null)
        $hasNode = [bool]$nodeVer
    } else {
        Write-Host "[警告] 未偵測到 winget，請手動前往 https://nodejs.org/ 安裝 Node.js LTS。" -ForegroundColor Red
    }
}

# Check project dependencies in local AppData cache (avoids Cloud Drive lock) or local node_modules
$projectRoot = Split-Path -Parent $PSScriptRoot
$localRuntime = Join-Path $env:LOCALAPPDATA "MakerVisionPro"
$localElectron = Join-Path $localRuntime "node_modules\.bin\electron.cmd"
$projectElectron = Join-Path $projectRoot "node_modules\.bin\electron.cmd"
$hasDeps = (Test-Path $localElectron) -or (Test-Path $projectElectron)

if ($AutoInstall -and $hasNode -and -not $hasDeps) {
    Write-Section "自動安裝 MakerVision Pro 渲染與 GPU 套件至本機高速快取"
    New-Item -ItemType Directory -Force -Path $localRuntime | Out-Null
    Copy-Item -Force (Join-Path $projectRoot "package.json") (Join-Path $localRuntime "package.json")
    Push-Location $localRuntime
    & npm install
    Pop-Location
    $hasDeps = (Test-Path $localElectron) -or (Test-Path $projectElectron)
}

$report = [PSCustomObject]@{
    timestamp    = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    os           = [PSCustomObject]@{
        caption      = $os.Caption
        build        = $build
        label        = $osLabel
        isSupported  = $isWin10Or11
        architecture = $os.OSArchitecture
    }
    cpu          = [PSCustomObject]@{
        name    = $cpu.Name.Trim()
        cores   = $cpu.NumberOfCores
        threads = $cpu.NumberOfLogicalProcessors
    }
    memory       = [PSCustomObject]@{
        totalGB = $ramGB
        freeGB  = $freeRamGB
    }
    gpus         = @($gpus)
    runtimes     = [PSCustomObject]@{
        node       = $nodeVer
        npm        = $npmVer
        winget     = $wingetVer
        ffmpeg     = $ffmpegVer
        hasNode    = $hasNode
        hasWinget  = $hasWinget
        hasFfmpeg  = $hasFfmpeg
        hasAppDeps = $hasDeps
    }
    readyToLaunch = ($isWin10Or11 -and $hasNode -and $hasDeps)
}

$reportPath = Join-Path $projectRoot "system_report.json"
$report | ConvertTo-Json -Depth 5 | Set-Content -Path $reportPath -Encoding UTF8

if ($JsonOnly) {
    $report | ConvertTo-Json -Depth 5
    exit 0
}

Write-Section "MakerVision Pro - 電腦硬體與 GPU 算力診斷報告"
Write-Host ("  作業系統 : {0} [{1}]" -f $osLabel, $(if ($isWin10Or11) { "相容 OK" } else { "版本過舊" })) -ForegroundColor $(if ($isWin10Or11) { "Green" } else { "Red" })
Write-Host ("  處理器   : {0} ({1} 核心 / {2} 執行緒)" -f $cpu.Name.Trim(), $cpu.NumberOfCores, $cpu.NumberOfLogicalProcessors)
Write-Host ("  記憶體   : {0} GB (可用 {1} GB)" -f $ramGB, $freeRamGB)
foreach ($g in $gpus) {
    $gpuTag = if ($g.IsDiscrete) { "[獨立顯卡 GPU 加速]" } else { "[內顯 / 基本顯示]" }
    Write-Host ("  顯示卡   : {0} {1} (驅動 {2})" -f $g.Name, $gpuTag, $g.DriverVersion) -ForegroundColor $(if ($g.IsDiscrete) { "Green" } else { "Yellow" })
}
Write-Host ("  Node.js  : {0}" -f $(if ($hasNode) { "$nodeVer (npm $npmVer)" } else { "未安裝" })) -ForegroundColor $(if ($hasNode) { "Green" } else { "Red" })
Write-Host ("  應用套件 : {0}" -f $(if ($hasDeps) { "已安裝 (Electron / Three.js / OCCT CAD)" } else { "尚未安裝" })) -ForegroundColor $(if ($hasDeps) { "Green" } else { "Yellow" })
Write-Host ("  FFmpeg   : {0}" -f $(if ($hasFfmpeg) { "已安裝 (支援進階轉檔)" } else { "未安裝 (選配，不影響內建硬體解碼)" })) -ForegroundColor Gray
Write-Host ""
Write-Host "  診斷報告已儲存至: $reportPath" -ForegroundColor DarkCyan

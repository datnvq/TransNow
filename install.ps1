# Cài hoặc cập nhật TransNow bằng một dòng, trong PowerShell:
#   irm https://raw.githubusercontent.com/datnvq/TransNow/main/install.ps1 | iex
#
# Việc nó làm: cài Python nếu máy chưa có, tải mã nguồn từ GitHub, rồi chạy cai-dat.bat.
# Không cần quyền quản trị. Mọi thứ của TransNow nằm trong một thư mục, mặc định là
# %USERPROFILE%\TransNow. Đổi chỗ thì đặt $env:TRANSNOW_DIR trước khi chạy.
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'  # thanh tiến trình của PowerShell 5 làm tải rất chậm

    $folder = if ($env:TRANSNOW_DIR) { $env:TRANSNOW_DIR } else { Join-Path $env:USERPROFILE 'TransNow' }
    $source = if ($env:TRANSNOW_ZIP) { $env:TRANSNOW_ZIP } else { 'https://github.com/datnvq/TransNow/archive/refs/heads/main.zip' }

    function Test-Running {
        $client = New-Object Net.Sockets.TcpClient
        try { $client.Connect('127.0.0.1', 8765); $true } catch { $false } finally { $client.Dispose() }
    }

    # Thư viện có sẵn cho Python 3.12 đến 3.14, bản 64-bit.
    function Test-Python($exe) {
        $ErrorActionPreference = 'SilentlyContinue'  # python giả của Microsoft Store in lỗi thay vì chạy
        & $exe -c 'import sys; sys.exit(not ((3, 12) <= sys.version_info[:2] <= (3, 14) and sys.maxsize > 2**32))' 2>$null | Out-Null
        $LASTEXITCODE -eq 0
    }

    # Tìm cả trong registry: Python vừa cài chưa có trong PATH của cửa sổ này.
    function Find-Python {
        $found = foreach ($version in '3.13', '3.12', '3.14') {
            foreach ($root in 'HKCU:', 'HKLM:') {
                $key = "$root\Software\Python\PythonCore\$version\InstallPath"
                if (Test-Path $key) { (Get-ItemProperty $key).ExecutablePath }
            }
        }
        $found = @($found) + @(Get-Command python.exe -All -CommandType Application -ErrorAction SilentlyContinue | ForEach-Object Source)
        foreach ($exe in $found) {
            if ($exe -and (Test-Path -LiteralPath $exe) -and (Test-Python $exe)) { return $exe }
        }
    }

    function Install-Python {
        $byHand = 'Hãy cài Python 3.13 bản 64-bit từ https://www.python.org/downloads/ rồi chạy lại lệnh này.'
        if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw "Máy chưa có Python phù hợp. $byHand" }
        Write-Host 'Máy chưa có Python phù hợp. Đang cài Python 3.13 bằng winget...'
        winget install --exact --id Python.Python.3.13 --source winget --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Host
        $python = Find-Python
        if (-not $python) { throw "Chưa cài được Python. $byHand" }
        $python
    }

    function Assert-Folder {
        if (-not (Test-Path -LiteralPath $folder)) { return }
        if (-not (Get-ChildItem -LiteralPath $folder -Force | Select-Object -First 1)) { return }
        $manifest = Join-Path $folder 'extension\manifest.json'
        if (-not (Test-Path -LiteralPath $manifest) -or (Get-Content -LiteralPath $manifest -Raw) -notmatch '"name":\s*"TransNow"') {
            throw "Thư mục $folder đã có thứ khác, không phải TransNow. Hãy đặt `$env:TRANSNOW_DIR sang thư mục khác rồi chạy lại."
        }
        if (Test-Path -LiteralPath (Join-Path $folder '.git')) {
            throw "Thư mục $folder được tải bằng git. Hãy cập nhật bằng git pull, rồi mở lại TransNow."
        }
    }

    # Chỉ thay những mục có trong bản mới, nên data và .venv vẫn còn nguyên.
    function Copy-Source {
        $temp = Join-Path ([IO.Path]::GetTempPath()) ('transnow-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory $temp | Out-Null
        try {
            $zip = Join-Path $temp 'main.zip'
            Invoke-WebRequest $source -OutFile $zip -UseBasicParsing
            # Không dùng Expand-Archive: PowerShell 5 có thể nạp nhầm bản của PowerShell 7 và hỏng.
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            [IO.Compression.ZipFile]::ExtractToDirectory($zip, (Join-Path $temp 'moi'))
            $new = Get-ChildItem -LiteralPath (Join-Path $temp 'moi') -Directory | Select-Object -First 1
            if (-not (Test-Path -LiteralPath (Join-Path $new.FullName 'run.bat'))) { throw 'Gói tải về bị sai. Hãy thử lại sau.' }
            New-Item -ItemType Directory -Force $folder | Out-Null
            foreach ($item in Get-ChildItem -LiteralPath $new.FullName -Force) {
                $old = Join-Path $folder $item.Name
                if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
                Copy-Item -LiteralPath $item.FullName -Destination $folder -Recurse -Force
            }
        } finally {
            Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $path = $env:Path
    try {
        if (Test-Running) { throw 'TransNow đang chạy. Hãy bấm Tắt hẳn trong cửa sổ TransNow, rồi chạy lại lệnh này.' }
        Assert-Folder
        $python = Find-Python
        if (-not $python) { $python = Install-Python }
        Write-Host "Đang tải TransNow vào $folder"
        Copy-Source
        $env:Path = (Split-Path $python) + ';' + $path  # run.bat gọi python qua PATH
        & (Join-Path $folder 'run.bat') cai-dat
        if ($LASTEXITCODE) { throw 'Xem lỗi ở trên, sửa rồi chạy lại lệnh này. Phần đã tải không phải tải lại.' }
    } catch {
        Write-Host "`nChưa cài xong. $($_.Exception.Message)" -ForegroundColor Red
    } finally {
        $env:Path = $path
    }
}

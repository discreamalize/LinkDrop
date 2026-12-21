# Run in PowerShell 7 after npm run pack, from the repository root.
$ErrorActionPreference = 'Stop'
$version = (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).version
$root = (Resolve-Path -LiteralPath 'release/LinkDrop').Path
$manifest = Get-Content -LiteralPath "$root/resources/app/package.json" -Raw | ConvertFrom-Json
if ($manifest.version -ne $version) { throw 'Build version mismatch' }

# Include the licenses of the packages bundled into the application.
$licenses = New-Item -ItemType Directory -Force -Path "$root/licenses"
foreach ($module in 'vue','lucide-vue-next','qrcode','qrcode/node_modules/pngjs','dijkstrajs') {
    $license = Get-ChildItem -LiteralPath "node_modules/$module" -File -Filter 'LICENSE*' | Select-Object -First 1
    if (!$license) { throw "License not found for $module" }
    $name = Split-Path -Leaf $module
    Copy-Item -LiteralPath $license.FullName -Destination "$licenses/$name.txt"
}
Copy-Item -LiteralPath README.md -Destination $root
$assets = New-Item -ItemType Directory -Force -Path 'release/assets'
$file = "LinkDrop-v$version-Windows-x64.zip"
$zip = Join-Path $assets $file
[IO.Compression.ZipFile]::CreateFromDirectory($root, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($entry in '轻传.exe','resources/app/desktop.cjs','resources/app/preload.cjs',
        'resources/app/dist/index.html','resources/app/dist/folder.png','resources/app/package.json',
        'resources.pak','icudtl.dat','locales/zh-CN.pak') {
        if (!$archive.GetEntry("LinkDrop/$entry").Length) { throw "Missing $entry" }
    }
    $exe = [IO.BinaryReader]::new($archive.GetEntry('LinkDrop/轻传.exe').Open())
    try {
        $header = $exe.ReadBytes(4096)
        $offset = [BitConverter]::ToInt32($header, 60)
        if ([BitConverter]::ToUInt16($header, $offset + 4) -ne 0x8664) { throw 'Expected x64 executable' }
    } finally { $exe.Dispose() }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$assets/SHA256SUMS.txt", "$hash  $file`n")
Write-Output "$hash  $file"

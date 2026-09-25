Add-Type -AssemblyName System.IO.Compression.FileSystem

$jarPath = "C:\Users\tembu\AppData\Roaming\ModrinthApp\meta\versions\1.21.1-0.19.5\1.21.1-0.19.5.jar"
$outDir = "W:\javascript practice projects\Minecraft Themed weather app\public\textures\campfire_extracted"

if (!(Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir | Out-Null
}

$zip = [System.IO.Compression.ZipFile]::OpenRead($jarPath)
foreach ($entry in $zip.Entries) {
    if ($entry.FullName.StartsWith("assets/minecraft/textures/")) {
        $lName = $entry.FullName.ToLower()
        if ($lName.Contains("campfire") -or $lName.Contains("smoke") -or ($lName.Contains("fire") -and $lName.Contains("block"))) {
            if ($entry.Name -ne "") {
                $outPath = Join-Path $outDir $entry.Name
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $outPath, $true)
                Write-Host "Extracted $($entry.Name)"
            }
        }
    }
}
$zip.Dispose()

# Downloadt alle muntafbeeldingen van de ECB naar cache/img/.
# Leest cache/image_urls.tsv (kolommen: id, url), geschreven door build_images.py.
# PowerShell wordt hiervoor gebruikt omdat de Python-installatie op deze machine
# geen CA-bundel heeft; PowerShell gebruikt de certificaatopslag van Windows.

param(
    [string]$Root = (Split-Path -Parent $PSScriptRoot),
    [int]$Throttle = 8
)

$ProgressPreference = 'SilentlyContinue'
$list = Join-Path $Root 'cache\image_urls.tsv'
$dir = Join-Path $Root 'cache\img'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$rows = Get-Content $list | ForEach-Object {
    $p = $_ -split "`t"
    [pscustomobject]@{ Id = $p[0]; Url = $p[1]; Dest = Join-Path $dir ($p[0] + [IO.Path]::GetExtension(($p[1] -split '\?')[0])) }
} | Where-Object { -not (Test-Path $_.Dest) -or (Get-Item $_.Dest).Length -eq 0 }

"te downloaden: $($rows.Count)"
if ($rows.Count -eq 0) { return }

$failed = $rows | ForEach-Object -ThrottleLimit $Throttle -Parallel {
    $row = $_          # binnen catch verwijst $_ naar de fout, niet naar de rij
    try {
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri $row.Url -OutFile $row.Dest -UseBasicParsing -ErrorAction Stop
    } catch {
        "$($row.Id)`t$($row.Url)`t$($_.Exception.Message)"
    }
}

if ($failed) {
    "MISLUKT: $($failed.Count)"
    $failed | Select-Object -First 20
} else {
    "alles gelukt"
}

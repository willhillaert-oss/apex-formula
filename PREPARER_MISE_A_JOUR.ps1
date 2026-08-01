param(
  [string]$FichierHtml = "",
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$racine = Split-Path -Parent $MyInvocation.MyCommand.Path
$dossierParties = Join-Path $racine "game-parts"
$manifestPath = Join-Path $dossierParties "manifest.json"
$packagePath = Join-Path $racine "package.json"
$packageLockPath = Join-Path $racine "package-lock.json"

if (-not $FichierHtml) {
  Add-Type -AssemblyName System.Windows.Forms
  $dialogue = New-Object System.Windows.Forms.OpenFileDialog
  $dialogue.Title = "Choisir le moteur interne de la nouvelle version APEX FORMULA"
  $dialogue.Filter = "Moteur interne APEX FORMULA (*.html)|*.html"
  if ($dialogue.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
    Write-Host "Mise a jour annulee."
    exit 0
  }
  $FichierHtml = $dialogue.FileName
}

if (-not (Test-Path -LiteralPath $FichierHtml -PathType Leaf)) {
  throw "Le fichier HTML est introuvable : $FichierHtml"
}

if (-not $Version) {
  $Version = Read-Host "Numero de la nouvelle version, par exemple 0.45.0"
}
$Version = $Version.Trim().TrimStart("v")
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
  throw "La version doit avoir le format 0.45.0."
}

$packageAvant = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
if ([version]$Version -le [version]$packageAvant.version) {
  throw "La nouvelle version ($Version) doit etre superieure a la version actuelle ($($packageAvant.version))."
}

$infos = Get-Item -LiteralPath $FichierHtml
if ($infos.Length -lt 10000) {
  throw "Le fichier HTML semble incomplet."
}
$lecteur = [System.IO.File]::OpenText($infos.FullName)
try {
  $bufferTexte = New-Object char[] 4096
  $caracteresLus = $lecteur.Read($bufferTexte, 0, $bufferTexte.Length)
  $debut = -join $bufferTexte[0..([Math]::Max(0, $caracteresLus - 1))]
}
finally { $lecteur.Dispose() }
if ($debut -notmatch '(?i)<!doctype html|<html') {
  throw "Le fichier choisi n'est pas un document HTML valide."
}

$temp = Join-Path ([System.IO.Path]::GetTempPath()) ("apex-update-" + [Guid]::NewGuid().ToString("N"))
[System.IO.Directory]::CreateDirectory($temp) | Out-Null
$taillePartie = 20MB
$source = [System.IO.File]::OpenRead($infos.FullName)
$numero = 0
try {
  $buffer = New-Object byte[] $taillePartie
  while (($lus = $source.Read($buffer, 0, $buffer.Length)) -gt 0) {
    $nom = "APEX_FORMULA_CURRENT.html.part{0:D2}" -f $numero
    $destination = Join-Path $temp $nom
    $sortie = [System.IO.File]::Create($destination)
    try { $sortie.Write($buffer, 0, $lus) }
    finally { $sortie.Dispose() }
    $numero += 1
  }
}
finally { $source.Dispose() }

if ($numero -lt 1) { throw "Aucune partie n'a ete creee." }
$empreinte = (Get-FileHash -LiteralPath $infos.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
$manifest = [ordered]@{
  gameVersion = "V$($Version.Split('.')[1])"
  sourceName = $infos.Name
  assembledFile = "APEX_FORMULA_CURRENT.html"
  parts = $numero
  bytes = $infos.Length
  sha256 = $empreinte
}

Get-ChildItem -LiteralPath $dossierParties -Filter "APEX_FORMULA_CURRENT.html.part*" |
  Remove-Item -Force
Get-ChildItem -LiteralPath $temp -File |
  Move-Item -Destination $dossierParties -Force

$utf8SansBom = New-Object System.Text.UTF8Encoding($false)
$manifestJson = $manifest | ConvertTo-Json -Depth 10
[System.IO.File]::WriteAllText($manifestPath, $manifestJson + [Environment]::NewLine, $utf8SansBom)

$package = $packageAvant
$package.version = $Version
$packageJson = $package | ConvertTo-Json -Depth 100
[System.IO.File]::WriteAllText($packagePath, $packageJson + [Environment]::NewLine, $utf8SansBom)

if (Test-Path -LiteralPath $packageLockPath -PathType Leaf) {
  $packageLock = Get-Content -LiteralPath $packageLockPath -Raw | ConvertFrom-Json
  $packageLock.version = $Version
  $racineLock = $packageLock.packages.PSObject.Properties |
    Where-Object { $_.Name -eq "" } |
    Select-Object -First 1
  if ($racineLock) {
    $racineLock.Value.version = $Version
  }
  $packageLockJson = $packageLock | ConvertTo-Json -Depth 100
  [System.IO.File]::WriteAllText(
    $packageLockPath,
    $packageLockJson + [Environment]::NewLine,
    $utf8SansBom
  )
}

Write-Host ""
Write-Host "MISE A JOUR PREPAREE AVEC SUCCES" -ForegroundColor Green
Write-Host "Version : $Version"
Write-Host "Parties : $numero"
Write-Host "Taille  : $($infos.Length) octets"
Write-Host ""
Write-Host "Etape suivante : ouvre GitKraken, cree un commit puis clique sur Push."
Write-Host "Ensuite lance l'action GitHub avec exactement la version $Version."
Read-Host "Appuie sur Entree pour fermer"

param(
  [string]$FichierHtml = "",
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$racine = Split-Path -Parent $MyInvocation.MyCommand.Path
$jeuInterne = Join-Path $racine "game\APEX_FORMULA_CURRENT.html"
$packagePath = Join-Path $racine "package.json"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js est introuvable. Installe Node.js LTS avec npm avant d'utiliser cet outil de developpement."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw "npm est introuvable. Reinstalle Node.js LTS avec l'option npm."
}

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
  $Version = Read-Host "Numero de la nouvelle version, par exemple 0.52.4"
}
$Version = $Version.Trim().TrimStart("v")
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
  throw "La version doit avoir le format 0.52.4."
}

$packageAvant = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
if ([version]$Version -le [version]$packageAvant.version) {
  throw "La nouvelle version ($Version) doit etre superieure a la version actuelle ($($packageAvant.version))."
}

$infos = Get-Item -LiteralPath $FichierHtml
if ($infos.Length -lt 10000) {
  throw "Le fichier HTML semble incomplet."
}
$debut = (Get-Content -LiteralPath $infos.FullName -TotalCount 8) -join "`n"
if ($debut -notmatch '(?i)<!doctype html|<html') {
  throw "Le fichier choisi n'est pas un document HTML valide."
}

New-Item -ItemType Directory -Path (Split-Path -Parent $jeuInterne) -Force | Out-Null
if ([System.IO.Path]::GetFullPath($infos.FullName) -ne [System.IO.Path]::GetFullPath($jeuInterne)) {
  Copy-Item -LiteralPath $infos.FullName -Destination $jeuInterne -Force
}

Push-Location $racine
try {
  & node "scripts/set-version.cjs" $Version
  if ($LASTEXITCODE -ne 0) { throw "La version n'a pas pu etre configuree." }

  & npm run inject:patches
  if ($LASTEXITCODE -ne 0) { throw "Les modules de finition n'ont pas pu etre injectes." }

  & npm run externalize:assets
  if ($LASTEXITCODE -ne 0) { throw "Les ressources 3D n'ont pas pu etre preparees pour l'application." }

  & node "scripts/split-game.cjs"
  if ($LASTEXITCODE -ne 0) { throw "Le moteur n'a pas pu etre decoupe." }

  & node "scripts/assemble-game.cjs"
  if ($LASTEXITCODE -ne 0) { throw "Le controle d'assemblage a echoue." }

  & node "scripts/verify-package.cjs"
  if ($LASTEXITCODE -ne 0) { throw "La verification finale a echoue." }
}
finally {
  Pop-Location
}

$manifest = Get-Content -LiteralPath (Join-Path $racine "game-parts\manifest.json") -Raw | ConvertFrom-Json
Write-Host ""
Write-Host "MISE A JOUR PREPAREE ET VERIFIEE AVEC SUCCES" -ForegroundColor Green
Write-Host "Version : $Version"
Write-Host "Parties : $($manifest.parts)"
Write-Host "Taille  : $($manifest.bytes) octets"
Write-Host "SHA-256 : $($manifest.sha256)"
Write-Host ""
Write-Host "Etape suivante : ouvre GitKraken, cree un commit puis clique sur Push."
Write-Host "Ensuite lance l'action GitHub avec exactement la version $Version."
Read-Host "Appuie sur Entree pour fermer"

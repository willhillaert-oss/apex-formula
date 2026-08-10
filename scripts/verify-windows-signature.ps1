param(
  [Parameter(Mandatory = $true)]
  [string]$ExpectedPublisher,

  [string]$DistDirectory = "dist"
)

$ErrorActionPreference = "Stop"
$ExpectedPublisher = $ExpectedPublisher.Trim()

if ([string]::IsNullOrWhiteSpace($ExpectedPublisher)) {
  throw "Le nom d’éditeur attendu est vide."
}

$provenanceSource = Join-Path $PSScriptRoot "..\assets\build-provenance.json"
if (-not (Test-Path $provenanceSource)) {
  throw "Le manifeste de provenance est absent."
}
$provenance = Get-Content -Path $provenanceSource -Raw | ConvertFrom-Json
if ($provenance.publisher -cne $ExpectedPublisher -or
    $provenance.authenticode.expectedPublisher -cne $ExpectedPublisher) {
  throw "Le manifeste de provenance ne correspond pas à l’éditeur attendu."
}
if ($env:GITHUB_SHA -and $provenance.commit -cne $env:GITHUB_SHA) {
  throw "Le manifeste de provenance ne correspond pas au commit GitHub construit."
}

$installer = Get-ChildItem -Path $DistDirectory -File -Filter "APEX-FORMULA-Setup-*.exe" |
  Sort-Object LastWriteTimeUtc -Descending |
  Select-Object -First 1
$application = Get-ChildItem -Path $DistDirectory -File -Recurse -Filter "APEX FORMULA 2026.exe" |
  Where-Object { $_.FullName -match "win-unpacked" } |
  Select-Object -First 1

if (-not $installer) { throw "Installateur Windows introuvable dans $DistDirectory." }
if (-not $application) { throw "Exécutable installé introuvable dans $DistDirectory. Recherché : APEX FORMULA 2026.exe." }

$lines = New-Object System.Collections.Generic.List[string]
$hashLines = New-Object System.Collections.Generic.List[string]
$lines.Add("APEX FORMULA 2026 - CONTROLE AUTHENTICODE")
$lines.Add("Editeur attendu : $ExpectedPublisher")
$lines.Add("Construction GitHub : $env:GITHUB_SERVER_URL/$env:GITHUB_REPOSITORY/actions/runs/$env:GITHUB_RUN_ID")
$lines.Add("")

foreach ($target in @($installer, $application)) {
  $signature = Get-AuthenticodeSignature -FilePath $target.FullName
  if ($signature.Status -ne [System.Management.Automation.SignatureStatus]::Valid) {
    throw "Signature Authenticode invalide pour $($target.Name) : $($signature.Status) - $($signature.StatusMessage)"
  }
  if (-not $signature.SignerCertificate) {
    throw "Certificat signataire absent pour $($target.Name)."
  }
  $publisher = $signature.SignerCertificate.GetNameInfo(
    [System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName,
    $false
  )
  if ($publisher -cne $ExpectedPublisher) {
    throw "Mauvais éditeur pour $($target.Name) : « $publisher » au lieu de « $ExpectedPublisher »."
  }
  if (-not $signature.TimeStamperCertificate) {
    throw "Horodatage Authenticode absent pour $($target.Name)."
  }
  $hash = Get-FileHash -Algorithm SHA256 -Path $target.FullName
  $relative = [System.IO.Path]::GetRelativePath((Resolve-Path $DistDirectory), $target.FullName)
  $lines.Add("Fichier : $relative")
  $lines.Add("Statut : VALID")
  $lines.Add("Editeur : $publisher")
  $lines.Add("Sujet : $($signature.SignerCertificate.Subject)")
  $lines.Add("Empreinte certificat : $($signature.SignerCertificate.Thumbprint)")
  $lines.Add("Horodateur : $($signature.TimeStamperCertificate.Subject)")
  $lines.Add("SHA256 : $($hash.Hash)")
  $lines.Add("")
  $hashLines.Add("$($hash.Hash.ToLowerInvariant())  $relative")
}

$signatureReport = Join-Path $DistDirectory "SIGNATURES.txt"
$hashReport = Join-Path $DistDirectory "SHA256SUMS.txt"
$provenanceReport = Join-Path $DistDirectory "BUILD-PROVENANCE.json"
$buildStatusReport = Join-Path $DistDirectory "BUILD-STATUS.txt"
$lines | Set-Content -Path $signatureReport -Encoding utf8
$hashLines | Set-Content -Path $hashReport -Encoding ascii
Copy-Item -Path $provenanceSource -Destination $provenanceReport -Force
@(
  "APEX FORMULA 2026 - CONSTRUCTION WINDOWS"
  "Mode : SIGNE"
  "Editeur vérifié : $ExpectedPublisher"
  "Provenance GitHub : $env:GITHUB_SERVER_URL/$env:GITHUB_REPOSITORY/actions/runs/$env:GITHUB_RUN_ID"
) | Set-Content -Path $buildStatusReport -Encoding utf8
Write-Host "Signature Authenticode valide : installateur et application signés par « $ExpectedPublisher »."
Write-Host "Rapports créés : $signatureReport, $hashReport, $provenanceReport et $buildStatusReport"

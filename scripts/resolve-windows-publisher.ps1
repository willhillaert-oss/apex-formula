param(
  [string]$PublisherOverride = $env:WINDOWS_PUBLISHER_NAME
)

$ErrorActionPreference = "Stop"
$certificateValue = [string]$env:WIN_CSC_LINK
$certificatePassword = [string]$env:WIN_CSC_KEY_PASSWORD

if ([string]::IsNullOrWhiteSpace($certificateValue)) {
  throw "CERTIFICAT WINDOWS ABSENT : ajoute le secret GitHub WIN_CSC_LINK contenant le certificat .pfx encodé en Base64."
}
if ([string]::IsNullOrWhiteSpace($certificatePassword)) {
  throw "MOT DE PASSE ABSENT : ajoute le secret GitHub WIN_CSC_KEY_PASSWORD du certificat .pfx."
}

$encoded = $certificateValue.Trim()
if ($encoded -match '^data:[^,]+;base64,') {
  $encoded = $encoded.Substring($encoded.IndexOf(',') + 1)
}

try {
  $certificateBytes = [Convert]::FromBase64String($encoded)
} catch {
  throw "WIN_CSC_LINK n’est pas un certificat .pfx encodé en Base64. Recrée le secret sans espace ni guillemets."
}

try {
  $collection = [System.Security.Cryptography.X509Certificates.X509Certificate2Collection]::new()
  $flags = [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet
  $collection.Import($certificateBytes, $certificatePassword, $flags)
  $certificate = $collection |
    Where-Object { $_.HasPrivateKey } |
    Select-Object -First 1
} catch {
  throw "Impossible d’ouvrir le certificat .pfx. Vérifie WIN_CSC_KEY_PASSWORD et le contenu Base64 de WIN_CSC_LINK."
}

if (-not $certificate) {
  throw "Le fichier .pfx ne contient aucune clé privée utilisable pour signer l’application."
}

$now = Get-Date
if ($now -lt $certificate.NotBefore -or $now -gt $certificate.NotAfter) {
  throw "Le certificat de signature est expiré ou n’est pas encore valide."
}

$codeSigningOid = "1.3.6.1.5.5.7.3.3"
$eku = $certificate.Extensions |
  Where-Object { $_.Oid.Value -eq "2.5.29.37" } |
  Select-Object -First 1
if (-not $eku -or -not ($eku.EnhancedKeyUsages | Where-Object { $_.Value -eq $codeSigningOid })) {
  throw "Le certificat fourni n’est pas autorisé pour la signature de code Windows."
}

$publisher = $certificate.GetNameInfo(
  [System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName,
  $false
).Trim()
if ([string]::IsNullOrWhiteSpace($publisher) -or $publisher.Length -lt 2 -or $publisher -match '[\r\n<>]') {
  throw "Le nom d’éditeur (CN) ne peut pas être extrait du certificat."
}

$override = [string]$PublisherOverride
if (-not [string]::IsNullOrWhiteSpace($override) -and $override.Trim() -cne $publisher) {
  throw "WINDOWS_PUBLISHER_NAME ne correspond pas au certificat : supprime cette variable GitHub ou remplace-la par le CN exact."
}

if ([string]::IsNullOrWhiteSpace($env:GITHUB_ENV)) {
  $env:WINDOWS_PUBLISHER_NAME = $publisher
} else {
  "WINDOWS_PUBLISHER_NAME=$publisher" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
}

Write-Host "Éditeur Windows détecté automatiquement depuis le certificat : « $publisher »."

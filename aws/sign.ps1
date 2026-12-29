#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9-]+\.cloudfront\.net$')][string]$Domain,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9]+$')][string]$PublicKeyId,
    [Parameter(Mandatory)][string]$PrivateKey
)

$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..' 'private'
$page = Get-Content -LiteralPath (Join-Path $root 'index.html') -Raw
$key = (Resolve-Path -LiteralPath $PrivateKey).ProviderPath
$expiry = [DateTimeOffset]::UtcNow.AddHours(1).ToUnixTimeSeconds()
$media = [regex]'(?<=data-video="|src=")media/[a-zA-Z0-9_-]+\.(?:mp4|webp)(?=")'
if (!$media.IsMatch($page)) {
    throw 'Build the family catalogue with the local media/ prefix before signing.'
}

# Sign each resource independently. Only the resulting short-lived URLs
# belong in the local viewer. Never copy the key into the archive.
$signed = $media.Replace($page, {
    param($asset)
    $url = "https://$Domain/$($asset.Value)"
    $link = aws cloudfront sign --url $url --key-pair-id $PublicKeyId --private-key "fileb://$key" --date-less-than $expiry
    if ($LASTEXITCODE -ne 0 -or !$link -or !$link.StartsWith("${url}?") -or !$link.Contains('Signature=')) {
        throw "Could not sign $($asset.Value)"
    }
    [System.Net.WebUtility]::HtmlEncode($link)
})
Set-Content -LiteralPath (Join-Path $root 'viewer.html') -Value $signed -Encoding utf8
Write-Output 'Open private/viewer.html. The media links expire in an hour.'

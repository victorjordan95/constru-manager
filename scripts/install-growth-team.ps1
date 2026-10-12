[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory = $true)]
    [string]$Destination
)

# Supports the built-in -WhatIf switch through SupportsShouldProcess.
$source = Join-Path $PSScriptRoot '..\skills\growth-team'
$source = (Resolve-Path -LiteralPath $source -ErrorAction Stop).Path
$destinationRoot = [System.IO.Path]::GetFullPath($Destination)
$target = Join-Path $destinationRoot 'growth-team'

if (Test-Path -LiteralPath $target -PathType Leaf) {
    throw "The installation target exists as a file: $target"
}

if ($PSCmdlet.ShouldProcess($target, 'Install global growth team skill')) {
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    Copy-Item -Path (Join-Path $source '*') -Destination $target -Recurse -Force
}

Write-Output "Growth team installation target: $target"

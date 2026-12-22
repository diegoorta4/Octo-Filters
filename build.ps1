# Genera octo-filters-<version>.vsix sin necesidad de Node/vsce.
# Un .vsix es un zip con [Content_Types].xml, extension.vsixmanifest y la carpeta extension/.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$root = $PSScriptRoot
$pkg  = Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$files = @('package.json', 'extension.js', 'lineDates.js', 'treeColors.js', 'patcher.js', 'uninstall.js', 'media/octo-env.js', 'README.md', 'CHANGELOG.md', 'LICENSE.txt',
           'images/solutions.png', 'images/tasks.png',   # README images (made-up data)
           'images/icon.png',                            # extension icon (package.json "icon")
           'package.nls.json', 'package.nls.es.json')   # settings texts: English (default) and Spanish

# package.json texts are keys ("%description%") resolved from package.nls.json, as vsce does.
$nls = Get-Content (Join-Path $root 'package.nls.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($pkg.description -match '^%(.+)%$') { $pkg.description = $nls.($Matches[1]) }

function Get-XmlEscaped([string]$s) { [System.Security.SecurityElement]::Escape($s) }

$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="$($pkg.name)" Version="$($pkg.version)" Publisher="$($pkg.publisher)" />
    <DisplayName>$(Get-XmlEscaped $pkg.displayName)</DisplayName>
    <Description xml:space="preserve">$(Get-XmlEscaped $pkg.description)</Description>
    <Tags>$(($pkg.keywords) -join ',')</Tags>
    <Categories>Other</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="$($pkg.engines.vscode)" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/$($pkg.icon)</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/$($pkg.icon)" Addressable="true" />
  </Assets>
</PackageManifest>
"@

$contentTypes = @"
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".js" ContentType="application/javascript"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".txt" ContentType="text/plain"/>
  <Default Extension=".png" ContentType="image/png"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
</Types>
"@

$out = Join-Path $root ("{0}-{1}.vsix" -f $pkg.name, $pkg.version)
if (Test-Path $out) { Remove-Item $out }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$zip = [System.IO.Compression.ZipFile]::Open($out, 'Create')
try {
    function Add-Text($name, $text) {
        $e = $zip.CreateEntry($name)
        $w = New-Object System.IO.StreamWriter($e.Open(), $utf8)
        $w.Write($text); $w.Dispose()
    }
    Add-Text '[Content_Types].xml' $contentTypes
    Add-Text 'extension.vsixmanifest' $manifest
    foreach ($f in $files) {
        $src = Join-Path $root ($f -replace '/', '\')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $src, "extension/$f") | Out-Null
    }
} finally { $zip.Dispose() }
Write-Host "Generado: $out"

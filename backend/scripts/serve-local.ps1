param(
    [string]$ListenAddress = 'localhost',
    [ValidateRange(1, 65535)]
    [int]$Port = 8000,
    [string]$PhpExecutable = 'php'
)

$php = (Get-Command $PhpExecutable -CommandType Application -ErrorAction Stop).Source
$phpOptions = @()
$modules = & $php -m
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($modules -contains 'Zend OPcache') {
    $useOpcache = $true
} else {
    $extension = Join-Path (Split-Path -Parent $php) 'ext/php_opcache.dll'
    $useOpcache = Test-Path -LiteralPath $extension -PathType Leaf
    if ($useOpcache) { $phpOptions += @('-d', "zend_extension=$extension") }
}

if ($useOpcache) {
    $phpOptions += @(
        '-d', 'opcache.enable_cli=1',
        '-d', 'opcache.validate_timestamps=1',
        '-d', 'opcache.revalidate_freq=2',
        '-d', 'opcache.file_update_protection=0'
    )
}

Push-Location (Join-Path $PSScriptRoot '../public')
try {
    $router = '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'
    & $php @phpOptions -S "${ListenAddress}:$Port" -t . $router
    exit $LASTEXITCODE
} finally {
    Pop-Location
}

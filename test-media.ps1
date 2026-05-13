# Script de prueba multimodal — Función 2
# Uso:
#   .\test-media.ps1                          # corre los 3 escenarios incorporados
#   .\test-media.ps1 -Text "msg" -Image foto.png
#   .\test-media.ps1 -Audio nota.ogg
#
# Requiere: backend corriendo en http://localhost:3001 + curl.exe (incluido en Windows 10+)

param(
    [string]$Text  = '',
    [string]$Image = '',
    [string]$Audio = ''
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$base = 'http://localhost:3001'

function Send-Multimodal {
    param([string]$Label, [string]$T, [string]$Img, [string]$Aud)

    Write-Host "`n--- $Label ---" -ForegroundColor Cyan
    if ($T)   { Write-Host "Texto : $T"   -ForegroundColor Yellow }
    if ($Img) { Write-Host "Imagen: $Img" -ForegroundColor Yellow }
    if ($Aud) { Write-Host "Audio : $Aud" -ForegroundColor Yellow }

    $curlArgs = @('-s', '-X', 'POST', "$base/messages")
    if ($T)   { $curlArgs += @('-F', "text=$T") }
    if ($Img) { $curlArgs += @('-F', "image=@$Img") }
    if ($Aud) { $curlArgs += @('-F', "audio=@$Aud") }

    $raw = & curl.exe @curlArgs
    try {
        $resp = $raw | ConvertFrom-Json
        Write-Host "IA    : $($resp.reply)" -ForegroundColor Green
        Write-Host "meta  : tipo=$($resp.event.type)  monto=$($resp.event.amount)  merchant=$($resp.event.merchant)  categoria=$($resp.event.category)  source=$($resp.source)  guardado=$($resp.record.kind)" -ForegroundColor DarkGray
    } catch {
        Write-Host "RAW   : $raw" -ForegroundColor Red
    }
}

if ($Text -or $Image -or $Audio) {
    Send-Multimodal -Label 'Custom' -T $Text -Img $Image -Aud $Audio
    return
}

Write-Host "=== Probando Función 2: Soporte Multimodal ===" -ForegroundColor Cyan
Write-Host "Backend: $base  |  delay 13s entre llamadas (rate limit Gemini free)" -ForegroundColor DarkGray

$samples = Join-Path $PSScriptRoot 'samples'
$png = Join-Path $samples 'recibo-cafe.png'
$wav = Join-Path $samples 'gasto-gasolina.wav'

Send-Multimodal -Label '1/3 Texto puro (control)' -T 'gasté 12 en taxi'
Start-Sleep -Seconds 13

Send-Multimodal -Label '2/3 Imagen (recibo de cafetería)' -T 'mira esta factura' -Img $png
Start-Sleep -Seconds 13

Send-Multimodal -Label '3/3 Audio (nota de voz TTS)' -Aud $wav

Write-Host "`n=== Fin ===" -ForegroundColor Cyan

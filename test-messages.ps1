# Script de prueba para la Función 1 — Sistema de Mensajes Inteligente
# Uso: pwsh -File test-messages.ps1
# Requiere: backend corriendo en http://localhost:3001
#
# Nota: Gemini Flash en tier gratis limita a 5 requests por minuto.
# Por eso esperamos ~13s entre mensajes (= 4.6 RPM, dentro del límite).

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$base = 'http://localhost:3001'
$delaySeconds = 13

$messages = @(
    'gasté 20 en pizza',
    'me entraron 500',
    'pagué internet',
    'le presté 100 a Carlos',
    'gasté mucho esta semana',
    'compré ropa por 80',
    'invertí 300'
)

Write-Host "`n=== Probando Función 1: Sistema de Mensajes Inteligente ===" -ForegroundColor Cyan
Write-Host "Backend: $base  |  delay entre mensajes: ${delaySeconds}s (rate limit Gemini free)`n" -ForegroundColor DarkGray

for ($i = 0; $i -lt $messages.Count; $i++) {
    $msg = $messages[$i]
    Write-Host "[$($i + 1)/$($messages.Count)] Usuario: $msg" -ForegroundColor Yellow
    try {
        $body = @{ text = $msg } | ConvertTo-Json -Compress
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)
        $resp = Invoke-RestMethod -Uri "$base/messages" -Method Post -ContentType 'application/json; charset=utf-8' -Body $bodyBytes
        Write-Host "       IA   : $($resp.reply)" -ForegroundColor Green
        Write-Host "       meta : tipo=$($resp.event.type)  monto=$($resp.event.amount)  categoria=$($resp.event.category)  guardado=$($resp.record.kind)" -ForegroundColor DarkGray
    } catch {
        Write-Host "       ERROR: $($_.Exception.Message)" -ForegroundColor Red
    }
    if ($i -lt $messages.Count - 1) {
        Start-Sleep -Seconds $delaySeconds
    }
}

Write-Host "`n=== Fin ===" -ForegroundColor Cyan

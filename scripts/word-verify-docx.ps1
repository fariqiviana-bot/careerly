param(
  [Parameter(Mandatory=$true)][string]$InputDir,
  [Parameter(Mandatory=$true)][string]$OutJson
)

$ErrorActionPreference = "Stop"
$results = [System.Collections.Generic.List[object]]::new()
$word = $null

try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3 # msoAutomationSecurityForceDisable (macros off)

  $files = Get-ChildItem -LiteralPath $InputDir -Filter "*.docx" | Sort-Object Name
  foreach ($f in $files) {
    $pdfPath = [System.IO.Path]::ChangeExtension($f.FullName, ".pdf")
    $doc = $null
    try {
      $doc = $word.Documents.Open(
        $f.FullName, # FileName
        $false,      # ConfirmConversions
        $true,       # ReadOnly
        $false,      # AddToRecentFiles
        "",          # PasswordDocument
        "",          # PasswordTemplate
        $true,       # Revert
        "",          # WritePasswordDocument
        "",          # WritePasswordTemplate
        0,           # Format (wdOpenFormatAuto)
        0,           # Encoding
        $false,      # Visible
        $false,      # OpenAndRepair = FALSE (strict OOXML validation)
        0,           # DocumentDirection
        $true        # NoEncodingDialog
      )
      $pages = [int]$doc.ComputeStatistics(2) # wdStatisticPages
      $doc.ExportAsFixedFormat($pdfPath, 17)  # wdExportFormatPDF = 17
      $pdfSize = if (Test-Path -LiteralPath $pdfPath) { (Get-Item -LiteralPath $pdfPath).Length } else { 0 }

      $results.Add([pscustomobject]@{
        file    = $f.Name
        ok      = ($pdfSize -gt 1000)
        pages   = $pages
        pdfPath = $pdfPath
        pdfSize = $pdfSize
        error   = $null
      })
    } catch {
      $results.Add([pscustomobject]@{
        file    = $f.Name
        ok      = $false
        pages   = 0
        pdfPath = $null
        pdfSize = 0
        error   = $_.Exception.Message
      })
    } finally {
      if ($doc) {
        try { $doc.Close(0) } catch {}
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) | Out-Null
      }
    }
  }
}
finally {
  if ($word) {
    try { $word.Quit(0) } catch {}
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
  }
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}

$json = $results | ConvertTo-Json -Depth 4
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($OutJson, $json, $utf8NoBom)
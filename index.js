/**
 * Host half of the water-reminder bundle.
 *
 * The reminder itself is page-local: timers, persistence and the countdown all
 * live in the Client module, so this half owns the one thing a page cannot do
 * for itself — bringing the application window to the front when the card is
 * due. `window.focus()` inside a renderer only moves focus within the page, so
 * the browser half POSTs to `/dsh-water-reminder/raise` and this handler asks
 * Windows to restore and foreground the DSH window.
 *
 * Contract:
 * - `POST /dsh-water-reminder/raise` -> `{ ok, raised, flashed, reason? }`
 *
 * Nothing here stores data; the rules and the user's settings stay in
 * `localStorage` and are documented in docs/DETAIL.md.
 */

import { execFile } from 'node:child_process'

export const name = 'water-reminder'

/** The only Host capability this bundle needs is the route registrar. */
export const inject = ['webServer']

/** Route the browser half calls when a reminder becomes due. */
const ROUTE_PATH = '/dsh-water-reminder/raise'

/** How long the platform helper may run before the request is abandoned. */
const RAISE_TIMEOUT_MS = 8000

/**
 * PowerShell program that restores and foregrounds the DSH window.
 *
 * `SetForegroundWindow` is refused for a process that does not own the
 * foreground, which a background Host usually is; a refused call falls back to
 * `FlashWindow`, which Windows always honours, so the user still gets a hint.
 */
const WIN32_RAISE = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -TypeDefinition @"',
  'using System;',
  'using System.Runtime.InteropServices;',
  'public static class DshWin32 {',
  '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);',
  '  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);',
  '  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);',
  '  [DllImport("user32.dll")] public static extern bool FlashWindow(IntPtr hWnd, bool invert);',
  '}',
  '"@',
  '$targets = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match \'DeepSeek Harness\' })',
  'if ($targets.Count -eq 0) { Write-Output \'{"ok":true,"raised":false,"reason":"no-window"}\'; exit 0 }',
  '$handle = $targets[0].MainWindowHandle',
  'if ([DshWin32]::IsIconic($handle)) { [void][DshWin32]::ShowWindow($handle, 9) }',
  '$raised = [DshWin32]::SetForegroundWindow($handle)',
  '$flashed = $false',
  'if (-not $raised) {',
  '  for ($i = 0; $i -lt 3; $i++) {',
  '    [void][DshWin32]::FlashWindow($handle, $true)',
  '    Start-Sleep -Milliseconds 360',
  '    [void][DshWin32]::FlashWindow($handle, $false)',
  '    Start-Sleep -Milliseconds 260',
  '  }',
  '  $flashed = $true',
  '}',
  '$payload = \'{"ok":true,"raised\': + $raised.ToString().ToLower() + \',"flashed\': + $flashed.ToString().ToLower() + \'}\'',
  'Write-Output $payload',
].join('\n')

/**
 * Run the Windows helper and resolve with its parsed JSON answer.
 * @param script - the PowerShell program to run.
 * @returns the helper's answer, or a reason when it could not report one.
 */
function runRaiseScript(script) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { timeout: RAISE_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => {
        const text = String(stdout || '').trim()
        const line = text.split(/\r?\n/).filter(Boolean).pop()
        if (line) {
          try {
            resolve(JSON.parse(line))
            return
          } catch (parseError) {
            /* fall through to the reason below */
          }
        }
        resolve({ ok: false, raised: false, flashed: false, reason: error ? 'helper-failed' : 'no-output' })
      },
    )
  })
}

function respond(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.length),
    'cache-control': 'no-store',
  })
  response.end(body)
}

/**
 * Host entry point: claim the raise route when the platform can honour it.
 * @param ctx - the Host context.
 */
export function apply(ctx) {
  if (process.platform !== 'win32') return
  const webServer = typeof ctx.get === 'function' ? ctx.get('webServer') : ctx.webServer
  if (!webServer || typeof webServer.register !== 'function') return
  try {
    ctx.effect(() => webServer.register({
      kind: 'prefix',
      path: ROUTE_PATH,
      handler(request, response) {
        request.resume()
        if (request.method !== 'POST') {
          respond(response, 405, { ok: false, reason: 'method' })
          return
        }
        runRaiseScript(WIN32_RAISE).then((answer) => respond(response, 200, answer))
      },
    }), 'water-reminder: raise route')
  } catch (error) {
    /* A duplicate route means another copy of this plugin owns the path. */
  }
}

const { execFile } = require('node:child_process');

// Fixed script: nothing from the page is ever interpolated into it.
// shortcut: scans only the /24 around the wired adapter's address; widen if a site uses a larger subnet.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$wired = @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.PhysicalMediaType -eq '802.3' })
$own = $wired | ForEach-Object { Get-NetIPAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue } | Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
if (-not $own) { '{"error":"no-wired"}'; exit }
$prefix = ($own.IPAddress -split '\\.')[0..2] -join '.'
$pings = @(1..254 | ForEach-Object { $ip = "$prefix.$_"; [pscustomobject]@{ ip = $ip; task = (New-Object System.Net.NetworkInformation.Ping).SendPingAsync($ip, 1000) } })
try { [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$pings.task) } catch {}
$replied = @{}
$pings | Where-Object { $_.task.Status -eq 'RanToCompletion' -and $_.task.Result.Status -eq 'Success' } | ForEach-Object { $replied[$_.ip] = $true }
# Time for Windows to give up on cached neighbors that no longer answer.
Start-Sleep -Seconds 8
$found = @(Get-NetNeighbor -InterfaceIndex $own.InterfaceIndex -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "$prefix.*" -and $_.IPAddress -ne "$prefix.255" -and $_.LinkLayerAddress -match '^([0-9A-F]{2}-){5}[0-9A-F]{2}$' -and $_.LinkLayerAddress -notmatch '^(00-00-00-00-00-00|FF-FF-FF-FF-FF-FF)$' -and ($replied[$_.IPAddress] -or $_.State -eq 'Reachable') })
$names = @($found | ForEach-Object { [Net.Dns]::GetHostEntryAsync($_.IPAddress) })
if ($names.Count) { try { [void][Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$names, 3000) } catch {} }
$gateways = @(Get-NetRoute -InterfaceIndex $own.InterfaceIndex -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | ForEach-Object { $_.NextHop })
# Printing and telephony ports tell printers and phones apart from other devices.
$probes = @(foreach ($device in $found) { foreach ($port in 515, 631, 5060, 9100) { $client = New-Object Net.Sockets.TcpClient; [pscustomobject]@{ ip = $device.IPAddress; port = $port; client = $client; task = $client.ConnectAsync($device.IPAddress, $port) } } })
if ($probes.Count) { try { [void][Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$probes.task, 1500) } catch {} }
$open = @($probes | Where-Object { $_.task.Status -eq 'RanToCompletion' })
$devices = @(for ($i = 0; $i -lt $found.Count; $i++) { @{ ip = $found[$i].IPAddress; ports = @($open | Where-Object { $_.ip -eq $found[$i].IPAddress } | ForEach-Object { $_.port }); gateway = ($gateways -contains $found[$i].IPAddress); mac = $found[$i].LinkLayerAddress; name = $(if ($names[$i].Status -eq 'RanToCompletion') { $names[$i].Result.HostName } else { '' }) } })
$probes | ForEach-Object { $_.client.Close() }
ConvertTo-Json -Compress -Depth 3 @{ devices = $devices }
`;

function scanNetwork() {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('A varredura de rede funciona somente no Windows.'));
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      try {
        if (error) throw error;
        const result = JSON.parse(stdout.trim());
        if (result.error === 'no-wired') return reject(new Error('Nenhuma rede cabeada com endereço IP. Conecte o notebook ao switch (a rede precisa distribuir IP, ou configure um IP fixo).'));
        resolve(result.devices);
      } catch { reject(new Error('Não foi possível escanear a rede neste computador.')); }
    });
  });
}

module.exports = { scanNetwork };

param([Parameter(Mandatory=$true)][int]$AppProcessId)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WindowCheck {
 [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left,Top,Right,Bottom; }
 [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h,int index);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h,int command);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int cx,int cy,uint flags);
}
'@
$p=Get-Process -Id $AppProcessId
$p.Refresh()
$h=$p.MainWindowHandle
if ($h -eq [IntPtr]::Zero) { throw 'Native main window handle unavailable' }
$style=[WindowCheck]::GetWindowLong($h,-16)
foreach($mask in @(0x00C00000,0x00020000,0x00010000,0x00040000)) {
 if (($style -band $mask) -ne $mask) { throw ('Missing native window style: 0x{0:X}' -f $mask) }
}
function Wait-State([scriptblock]$Predicate,[string]$Label){
 for($i=0;$i -lt 30;$i++){
  if (& $Predicate) { return }
  Start-Sleep -Milliseconds 150
 }
 throw "Native window state not reached: $Label"
}
[WindowCheck]::ShowWindowAsync($h,6) | Out-Null
Wait-State { [WindowCheck]::IsIconic($h) } 'minimized'
[WindowCheck]::ShowWindowAsync($h,9) | Out-Null
Wait-State { ![WindowCheck]::IsIconic($h) } 'restored'
[WindowCheck]::ShowWindowAsync($h,3) | Out-Null
Wait-State { [WindowCheck]::IsZoomed($h) } 'maximized'
[WindowCheck]::ShowWindowAsync($h,9) | Out-Null
Wait-State { ![WindowCheck]::IsZoomed($h) } 'normal'
$r=New-Object WindowCheck+RECT
if (![WindowCheck]::GetWindowRect($h,[ref]$r)) { throw 'Cannot read window rectangle' }
if (![WindowCheck]::SetWindowPos($h,[IntPtr]::Zero,$r.Left+12,$r.Top+12,0,0,0x0015)) { throw 'Cannot move native window' }
$m=New-Object WindowCheck+RECT
[WindowCheck]::GetWindowRect($h,[ref]$m) | Out-Null
if ($m.Left -eq $r.Left -and $m.Top -eq $r.Top) { throw 'Native window did not move' }
[WindowCheck]::SetWindowPos($h,[IntPtr]::Zero,$r.Left,$r.Top,0,0,0x0015) | Out-Null
Write-Output 'PASS native window caption, resize styles, move, minimize, restore and maximize'

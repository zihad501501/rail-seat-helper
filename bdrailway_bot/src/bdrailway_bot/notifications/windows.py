"""Native Windows OS Toast, System Tray Balloon, and Taskbar Flash notifications.

Delivers immediate desktop notifications when a pre-selected booking holds seats
and reaches the OTP / Payment step. Uses built-in Windows WinRT Toast and WinForms
APIs via PowerShell so zero external dependencies are required.
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes
import os
import subprocess
import sys
import threading
from typing import Any

from bdrailway_bot.utils.logging import get_logger

_POWERSHELL_TOAST_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
$title = [System.Security.SecurityElement]::Escape($env:BDRAIL_TOAST_TITLE)
$body  = [System.Security.SecurityElement]::Escape($env:BDRAIL_TOAST_BODY)
try {
    $tMgr = 'Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications'
    $xDoc = 'Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument'
    [type]::GetType("$tMgr, ContentType = WindowsRuntime") | Out-Null
    [type]::GetType("$xDoc, ContentType = WindowsRuntime") | Out-Null
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $audio = "<audio src='ms-winsoundevent:Notification.Looping.Alarm2' loop='false'/>"
    $bind = "<binding template='ToastGeneric'><text>$title</text><text>$body</text></binding>"
    $toastXml = "<toast scenario='urgent'><visual>$bind</visual>$audio</toast>"
    $xml.LoadXml($toastXml)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $ni = New-Object System.Windows.Forms.NotifyIcon
    $ni.Icon = [System.Drawing.SystemIcons]::Information
    $ni.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]::Info
    $ni.BalloonTipTitle = $env:BDRAIL_TOAST_TITLE
    $ni.BalloonTipText = $env:BDRAIL_TOAST_BODY
    $ni.Visible = $true
    $ni.ShowBalloonTip(8000)
    Start-Sleep -Milliseconds 3500
    $ni.Dispose()
}
"""


class _FLASHWINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", ctypes.wintypes.UINT),
        ("hwnd", ctypes.wintypes.HANDLE),
        ("dwFlags", ctypes.wintypes.DWORD),
        ("uCount", ctypes.wintypes.UINT),
        ("dwTimeout", ctypes.wintypes.DWORD),
    ]


def flash_windows_taskbar(hwnd: int | None) -> None:
    """Flash the Windows taskbar icon until the user brings the window to the foreground."""
    if sys.platform != "win32" or not hwnd:
        return
    try:
        info = _FLASHWINFO(
            cbSize=ctypes.sizeof(_FLASHWINFO),
            hwnd=hwnd,
            dwFlags=0x00000003 | 0x0000000C,  # FLASHW_ALL | FLASHW_TIMERNOFG
            uCount=10,
            dwTimeout=0,
        )
        ctypes.windll.user32.FlashWindowEx(ctypes.byref(info))
    except Exception:
        pass


def format_payment_notification(context: dict[str, Any]) -> tuple[str, str]:
    """Build concise title and body for a pre-selected booking reaching payment."""
    simulated = bool(context.get("is_simulation"))
    prefix = "[Simulation] " if simulated else ""
    title = f"{prefix}Payment Ready — Pre-Selected Seats Held!"

    train = str(context.get("train_name") or "Selected Train").strip()
    cls_name = str(context.get("class_name") or "").strip()
    seats = str(context.get("seat_info") or "Held").strip()
    origin = str(context.get("from_station") or "").strip()
    dest = str(context.get("to_station") or "").strip()
    fare = context.get("fare")

    parts = [f"{train} ({cls_name})" if cls_name else train, f"Seats: {seats}"]
    if origin and dest:
        parts.append(f"{origin} -> {dest}")
    if fare:
        parts.append(f"BDT {float(fare):.0f}")
    summary = " | ".join(parts)
    body = f"{summary}. Everything is pre-selected — enter OTP (if asked) and complete payment now!"
    return title, body


class WindowsNotifier:
    """Sends native Windows desktop notifications for booking & payment checkpoints."""

    def __init__(self, enabled: bool = True) -> None:
        self.enabled = enabled
        self._logger = get_logger("notifications.windows")

    def send_toast(self, title: str, body: str, *, background: bool = True) -> bool:
        """Display a native Windows 10/11 Toast (or Balloon fallback)."""
        if not self.enabled or sys.platform != "win32":
            return False
        if os.getenv("PYTEST_CURRENT_TEST"):
            self._logger.debug(f"Suppressed OS toast under pytest: {title} - {body}")
            return True

        def _dispatch() -> bool:
            env = os.environ.copy()
            env["BDRAIL_TOAST_TITLE"] = title
            env["BDRAIL_TOAST_BODY"] = body
            create_no_window = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
            try:
                subprocess.run(
                    [
                        "powershell.exe",
                        "-NoProfile",
                        "-NonInteractive",
                        "-ExecutionPolicy",
                        "Bypass",
                        "-Command",
                        _POWERSHELL_TOAST_SCRIPT,
                    ],
                    env=env,
                    check=False,
                    timeout=12,
                    creationflags=create_no_window,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                return True
            except Exception as e:
                self._logger.warning(f"Windows toast notification failed: {e}")
                return False

        if background:
            threading.Thread(target=_dispatch, daemon=True).start()
            return True
        return _dispatch()

    def notify_armed(self, origin: str, dest: str, journey_date: str, open_time: str) -> bool:
        """Notify that pre-selection & early login are armed for opening time."""
        title = "Pre-Selection Armed & Signed In Early"
        body = (
            f"{origin} -> {dest} ({journey_date}) armed for {open_time} BD time. "
            "You will get an urgent notification as soon as payment is ready."
        )
        return self.send_toast(title, body, background=True)

    def notify_payment_ready(
        self, context: dict[str, Any], *, hwnd: int | None = None
    ) -> tuple[str, str]:
        """Fire urgent Windows Toast + Taskbar Flash when pre-selected booking hits payment."""
        title, body = format_payment_notification(context)
        if self.enabled:
            flash_windows_taskbar(hwnd)
            self.send_toast(title, body, background=True)
        return title, body

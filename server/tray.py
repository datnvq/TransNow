"""Biểu tượng cạnh đồng hồ, gọi thẳng Windows nên không cần thêm thư viện."""
import ctypes
import threading
from collections.abc import Callable
from ctypes import wintypes
from pathlib import Path

user32 = ctypes.WinDLL("user32", use_last_error=True)
shell32 = ctypes.WinDLL("shell32", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

WM_DESTROY, WM_CLOSE, WM_LBUTTONUP, WM_RBUTTONUP = 0x0002, 0x0010, 0x0202, 0x0205
WM_TRAY, WM_BALLOON = 0x8001, 0x8002
NIM_ADD, NIM_MODIFY, NIM_DELETE = 0, 1, 2
NIF_MESSAGE, NIF_ICON, NIF_TIP, NIF_INFO = 1, 2, 4, 16
IMAGE_ICON, LR_LOADFROMFILE = 1, 0x10
SM_CXSMICON = 49
TPM_RIGHTBUTTON, TPM_RETURNCMD = 0x0002, 0x0100

LRESULT = ctypes.c_ssize_t
WndProc = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)


class WNDCLASSW(ctypes.Structure):
    _fields_ = [
        ("style", wintypes.UINT), ("lpfnWndProc", WndProc), ("cbClsExtra", ctypes.c_int), ("cbWndExtra", ctypes.c_int),
        ("hInstance", wintypes.HINSTANCE), ("hIcon", wintypes.HICON), ("hCursor", wintypes.HANDLE),
        ("hbrBackground", wintypes.HBRUSH), ("lpszMenuName", wintypes.LPCWSTR), ("lpszClassName", wintypes.LPCWSTR),
    ]


class NOTIFYICONDATAW(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD), ("hWnd", wintypes.HWND), ("uID", wintypes.UINT), ("uFlags", wintypes.UINT),
        ("uCallbackMessage", wintypes.UINT), ("hIcon", wintypes.HICON), ("szTip", wintypes.WCHAR * 128),
        ("dwState", wintypes.DWORD), ("dwStateMask", wintypes.DWORD), ("szInfo", wintypes.WCHAR * 256),
        ("uVersion", wintypes.UINT), ("szInfoTitle", wintypes.WCHAR * 64), ("dwInfoFlags", wintypes.DWORD),
        ("guidItem", ctypes.c_byte * 16), ("hBalloonIcon", wintypes.HICON),
    ]


def _declare(function, result, *arguments):
    function.restype, function.argtypes = result, arguments


_declare(kernel32.GetModuleHandleW, wintypes.HMODULE, wintypes.LPCWSTR)
_declare(user32.DefWindowProcW, LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
_declare(user32.RegisterClassW, wintypes.ATOM, ctypes.POINTER(WNDCLASSW))
_declare(
    user32.CreateWindowExW, wintypes.HWND, wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
    ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.HWND, wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID,
)
_declare(user32.LoadImageW, wintypes.HANDLE, wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT)
_declare(user32.PostMessageW, wintypes.BOOL, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
_declare(user32.DestroyWindow, wintypes.BOOL, wintypes.HWND)
_declare(user32.SetForegroundWindow, wintypes.BOOL, wintypes.HWND)
_declare(user32.CreatePopupMenu, wintypes.HMENU)
_declare(user32.AppendMenuW, wintypes.BOOL, wintypes.HMENU, wintypes.UINT, ctypes.c_size_t, wintypes.LPCWSTR)
_declare(user32.TrackPopupMenu, ctypes.c_int, wintypes.HMENU, wintypes.UINT, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.HWND, wintypes.LPVOID)
_declare(user32.DestroyMenu, wintypes.BOOL, wintypes.HMENU)
_declare(shell32.Shell_NotifyIconW, wintypes.BOOL, wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW))


class Tray:
    """Các hàm được gọi từ luồng riêng của biểu tượng: chỉ nên xếp việc vào hàng đợi."""

    def __init__(self, icon: Path, title: str, on_open: Callable, menu: list[tuple[str, Callable]]):
        self._icon_file, self._title, self._on_open, self._menu = icon, title, on_open, menu
        self._balloon = ("", "")
        self.shown = False  # chưa hiện được thì đừng giấu cửa sổ, kẻo không còn đường mở lại
        self._hwnd = None
        self._ready = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()
        self._ready.wait(5)

    def notify(self, title: str, text: str) -> None:
        self._balloon = (title, text)
        user32.PostMessageW(self._hwnd, WM_BALLOON, 0, 0)

    def close(self) -> None:
        if self._hwnd:
            user32.PostMessageW(self._hwnd, WM_CLOSE, 0, 0)
            self._thread.join(2)

    def _run(self) -> None:
        try:
            self._proc = WndProc(self._on_message)  # giữ tham chiếu, nếu không Windows sẽ gọi vào vùng đã giải phóng
            instance = kernel32.GetModuleHandleW(None)
            name = f"TransNowTray{id(self)}"
            user32.RegisterClassW(ctypes.byref(WNDCLASSW(lpfnWndProc=self._proc, hInstance=instance, lpszClassName=name)))
            self._explorer_restarted = user32.RegisterWindowMessageW("TaskbarCreated")
            # Cửa sổ ẩn nhưng là cửa sổ thường: chỉ loại này nhận được tin explorer vừa khởi động lại.
            self._hwnd = user32.CreateWindowExW(0, name, name, 0, 0, 0, 0, 0, None, None, instance, None)
            size = user32.GetSystemMetrics(SM_CXSMICON)
            self._icon = user32.LoadImageW(None, str(self._icon_file), IMAGE_ICON, size, size, LR_LOADFROMFILE)
            self._add()
        finally:
            self._ready.set()
        message = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(message), None, 0, 0) > 0:
            user32.DispatchMessageW(ctypes.byref(message))

    def _data(self, flags: int) -> NOTIFYICONDATAW:
        title, text = self._balloon
        return NOTIFYICONDATAW(
            cbSize=ctypes.sizeof(NOTIFYICONDATAW), hWnd=self._hwnd, uID=1, uFlags=flags, uCallbackMessage=WM_TRAY,
            hIcon=self._icon, szTip=self._title, szInfo=text, szInfoTitle=title,
        )

    def _send(self, action: int, flags: int = 0) -> bool:
        return bool(shell32.Shell_NotifyIconW(action, ctypes.byref(self._data(flags))))

    def _add(self) -> None:
        self.shown = self._send(NIM_ADD, NIF_MESSAGE | NIF_ICON | NIF_TIP)

    def _on_message(self, hwnd, message, wparam, lparam):
        if message == WM_TRAY:
            if lparam == WM_LBUTTONUP:
                self._on_open()
            elif lparam == WM_RBUTTONUP:
                self._show_menu()
        elif message == WM_BALLOON:
            self._send(NIM_MODIFY, NIF_INFO)
        elif message == self._explorer_restarted:
            self._add()
        elif message == WM_CLOSE:
            self._send(NIM_DELETE)
            self.shown = False
            user32.DestroyWindow(hwnd)
        elif message == WM_DESTROY:
            user32.PostQuitMessage(0)
        else:
            return user32.DefWindowProcW(hwnd, message, wparam, lparam)
        return 0

    def _show_menu(self) -> None:
        menu = user32.CreatePopupMenu()
        for number, (label, _) in enumerate(self._menu, 1):
            user32.AppendMenuW(menu, 0, number, label)
        at = wintypes.POINT()
        user32.GetCursorPos(ctypes.byref(at))
        user32.SetForegroundWindow(self._hwnd)  # thiếu dòng này thì bấm ra ngoài menu không đóng
        chosen = user32.TrackPopupMenu(menu, TPM_RIGHTBUTTON | TPM_RETURNCMD, at.x, at.y, 0, self._hwnd, None)
        user32.DestroyMenu(menu)
        if chosen:
            self._menu[chosen - 1][1]()

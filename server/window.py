"""Cửa sổ nhỏ cho biết TransNow đang ra sao. Bấm X chỉ giấu cửa sổ, chương trình vẫn chạy."""
import ctypes
import os
import queue
import tkinter as tk
from collections.abc import Callable
from pathlib import Path

from .config import ROOT
from .tray import Tray

ICON = ROOT / "assets" / "transnow.ico"
BACK, CARD, TEXT, SOFT, GREEN = "#0f0f0f", "#1b1b1b", "#ffffff", "#a8a8a8", "#3ecf6a"
COLORS = {"ready": GREEN, "loading": "#f5c542", "error": "#ff5b5b", "off": "#777777"}
FONT = "Segoe UI"
MODES = [
    ("always", "Luôn sẵn sàng", "Nhanh nhất, luôn chiếm nhiều bộ nhớ"),
    ("auto", "Tự động", "Nghỉ 15 phút thì nhả, mở video thì nạp lại"),
    ("saver", "Tiết kiệm", "Nghỉ 15 phút thì nhả, mở bảng TransNow mới nạp lại"),
]
REFRESH_MS = 500
QUEUE_MS = 60


class Window:
    def __init__(self, view: Callable[[], dict], preloader, on_quit: Callable):
        self._view, self._preloader, self._on_quit = view, preloader, on_quit
        self._todo: queue.SimpleQueue[Callable] = queue.SimpleQueue()  # Tk chỉ được dùng từ luồng chính
        self._last = None
        self._told = False
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("TransNow")
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
        self.root = tk.Tk()
        self._scale = self.root.winfo_fpixels("1i") / 96
        self._build()
        self.tray = Tray(ICON, "TransNow", self.show, [("Mở TransNow", self.show), ("Tắt hẳn", self.quit)])
        self.root.protocol("WM_DELETE_WINDOW", self.hide)

    def _px(self, value: float) -> int:
        return round(value * self._scale)

    def _label(self, parent, size: int, color: str = TEXT, bold: bool = False, **options) -> tk.Label:
        return tk.Label(parent, bg=parent["bg"], fg=color, font=(FONT, size, "bold" if bold else "normal"), anchor="w", justify="left", **options)

    def _button(self, parent, text: str, command: Callable, back: str, color: str) -> tk.Button:
        return tk.Button(
            parent, text=text, command=command, bg=back, fg=color, activebackground=back, activeforeground=color,
            font=(FONT, 10, "bold"), relief="flat", bd=0, cursor="hand2", pady=self._px(7),
        )

    def _build(self) -> None:
        root, px = self.root, self._px
        root.title("TransNow")
        root.configure(bg=BACK)
        root.resizable(False, False)
        root.iconbitmap(default=str(ICON))
        main = tk.Frame(root, bg=BACK, padx=px(20), pady=px(18))
        main.pack(fill="both", expand=True)

        head = tk.Frame(main, bg=BACK)
        head.pack(fill="x")
        size = min((48, 72, 96), key=lambda s: abs(s - 48 * self._scale))
        self._logo = tk.PhotoImage(file=str(ROOT / "assets" / f"transnow-{size}.png"))
        tk.Label(head, image=self._logo, bg=BACK).pack(side="left", padx=(0, px(12)))
        names = tk.Frame(head, bg=BACK)
        names.pack(side="left")
        self._label(names, 15, bold=True, text="TransNow").pack(anchor="w")
        self._label(names, 9, SOFT, text="Thuyết minh tiếng Việt cho video").pack(anchor="w")

        self._title = self._label(main, 14, bold=True)
        self._title.pack(fill="x", pady=(px(18), 0))
        self._detail = self._label(main, 10, SOFT, wraplength=px(320))
        self._detail.pack(fill="x", pady=(px(2), px(14)))

        card = tk.Frame(main, bg=CARD, padx=px(14), pady=px(8))
        card.pack(fill="x")
        card.columnconfigure(1, weight=1, minsize=px(200))
        self._rows = []
        for line in range(4):
            name, value = self._label(card, 10, SOFT), self._label(card, 10)
            name.grid(row=line, column=0, sticky="w", padx=(0, px(16)), pady=px(4))
            value.grid(row=line, column=1, sticky="w", pady=px(4))
            self._rows.append((name, value))

        choices = tk.Frame(main, bg=CARD, padx=px(14), pady=px(8))
        choices.pack(fill="x", pady=(px(10), 0))
        self._label(choices, 10, SOFT, text="Nạp sẵn dịch và nghe").pack(fill="x", pady=(0, px(2)))
        self._mode = tk.StringVar(root, self._preloader.mode)
        for mode, name, hint in MODES:
            tk.Radiobutton(
                choices, text=name, value=mode, variable=self._mode, command=lambda: self._preloader.set_mode(self._mode.get()),
                bg=CARD, fg=TEXT, selectcolor=BACK, activebackground=CARD, activeforeground=TEXT, font=(FONT, 10),
                anchor="w", bd=0, highlightthickness=0, padx=0, pady=0, cursor="hand2",
            ).pack(fill="x", pady=(px(4), 0))
            self._label(choices, 8, SOFT, text=hint).pack(fill="x", padx=(px(20), 0))

        sites = tk.Frame(main, bg=BACK)
        sites.pack(fill="x", pady=(px(14), px(8)))
        sites.columnconfigure((0, 1), weight=1, uniform="b")
        for column, (text, url) in enumerate([("Mở YouTube", "https://www.youtube.com/"), ("Mở Udemy", "https://www.udemy.com/")]):
            button = self._button(sites, text, lambda url=url: open_in_edge(url), GREEN, "#06210f")
            button.grid(row=0, column=column, sticky="ew", padx=(0, px(4)) if column == 0 else (px(4), 0))
        ends = tk.Frame(main, bg=BACK)
        ends.pack(fill="x")
        ends.columnconfigure((0, 1), weight=1, uniform="b")
        for column, (text, command) in enumerate([("Giải phóng bộ nhớ", self._preloader.free), ("Tắt hẳn", self.quit)]):
            button = self._button(ends, text, command, "#2b2b2b", TEXT)
            button.grid(row=0, column=column, sticky="ew", padx=(0, px(4)) if column == 0 else (px(4), 0))
        self._label(main, 9, SOFT, text="Bấm X thì TransNow vẫn chạy ngầm, cạnh đồng hồ.").pack(fill="x", pady=(px(10), 0))

        root.update_idletasks()
        dark = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(ctypes.windll.user32.GetParent(root.winfo_id()), 20, ctypes.byref(dark), 4)

    # Gọi được từ luồng bất kỳ
    def show(self) -> None:
        self._todo.put(self._show)

    def quit(self) -> None:
        self._todo.put(self._quit)

    def _show(self) -> None:
        self.root.deiconify()
        self.root.attributes("-topmost", True)
        self.root.lift()
        self.root.focus_force()
        self.root.after(200, lambda: self.root.attributes("-topmost", False))

    def hide(self) -> None:
        if not self.tray.shown:
            self.root.iconify()
            return
        self.root.withdraw()
        if not self._told:
            self._told = True
            self.tray.notify("TransNow vẫn đang chạy", "Bấm biểu tượng cạnh đồng hồ để mở lại. Bấm chuột phải để tắt hẳn.")

    def _quit(self) -> None:
        self.root.withdraw()
        self.tray.close()
        self.root.quit()

    def _work(self) -> None:
        while not self._todo.empty():
            self._todo.get()()
        self.root.after(QUEUE_MS, self._work)

    def _refresh(self) -> None:
        view = self._view()
        if view != self._last:
            self._last = view
            self._title.configure(text=f"●  {view['title']}", fg=COLORS[view["kind"]])
            self._detail.configure(text=view["detail"])
            for (name, value), (label, text, kind) in zip(self._rows, view["rows"]):
                name.configure(text=label)
                value.configure(text=text, fg=TEXT if kind == "ready" else COLORS[kind])
        self.root.after(REFRESH_MS, self._refresh)

    def run(self) -> None:
        self._refresh()
        self._work()
        self.root.mainloop()
        self._on_quit()


def open_in_edge(url: str) -> None:
    try:
        os.startfile("msedge.exe", arguments=url)
    except OSError:
        os.startfile(url)

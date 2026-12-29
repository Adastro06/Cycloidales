import subprocess
import sys


def copy_to_clipboard(text: str) -> bool:
    try:
        import tkinter as tk

        root = tk.Tk()
        root.withdraw()
        root.clipboard_clear()
        root.clipboard_append(text)
        root.update()
        root.destroy()
        return True
    except Exception:
        pass

    if sys.platform == "win32":
        subprocess.run(["clip"], input=text.encode("utf-16le"), check=False)
        return True
    return False
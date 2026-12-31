from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..exporters.xyz_exporter import export_xyz_coordinates
from ..geometry import calculate_dimensions
from ..models import CycloidalInput
from ..simulation import MATERIALS
from ..transmissions.registry import CYCLOIDAL_PRESETS, get_active_plugin, list_transmissions
from ..utils.clipboard import copy_to_clipboard

STATIC_DIR = Path(__file__).parent / "static"

# Re-export PRESETS for backwards compatibility with scripts/tests
PRESETS = CYCLOIDAL_PRESETS


class CycloidalAppAPI:
    """Puente JavaScript <-> Python para la estación CAD/CAE de transmisiones."""

    def __init__(self) -> None:
        self._window = None
        self._plugin = get_active_plugin()
        self._project_dir = Path.cwd()

    def attach_window(self, window) -> None:
        self._window = window

    def get_transmissions(self) -> dict[str, Any]:
        return {
            "active_id": self._plugin.descriptor.id,
            "modules": list_transmissions(),
        }

    def get_presets(self) -> dict[str, Any]:
        presets = self._plugin.get_presets()
        def_key = self._plugin.default_preset_key()
        return {
            "presets": presets,
            "default_key": def_key,
            "transmissions": list_transmissions(),
            "active_transmission": self._plugin.descriptor.id,
            "initial": self.compute_design(presets[def_key]["params"]),
        }

    def compute_design(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            return self._plugin.compute(payload)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def get_materials(self) -> dict[str, Any]:
        return {"materials": [m.to_dict() for m in MATERIALS.values()]}

    def simulate_design(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            return self._plugin.simulate(payload)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def copy_text(self, text: str) -> dict[str, Any]:
        return {"ok": copy_to_clipboard(str(text))}

    def _save_dialog_type(self):
        import webview

        return getattr(getattr(webview, "FileDialog", None), "SAVE", getattr(webview, "SAVE_DIALOG", 30))

    def _open_dialog_type(self):
        import webview

        return getattr(getattr(webview, "FileDialog", None), "OPEN", getattr(webview, "OPEN_DIALOG", 10))

    def export_dxf_dialog(self, payload: dict[str, Any], mode: str = "drawing") -> dict[str, Any]:
        if self._window is None:
            return {"ok": False, "error": "Ventana no inicializada."}
        try:
            params = CycloidalInput.from_dict(payload)
            suffix = "plano_2d" if mode == "drawing" else "perfil_cnc"
            default_name = f"reductor_cicloidal_i{params.reduction_ratio}_{suffix}.dxf"

            result = self._window.create_file_dialog(
                self._save_dialog_type(),
                directory=str(self._project_dir),
                save_filename=default_name,
                file_types=("Archivos DXF (*.dxf)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}

            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            if not target.lower().endswith(".dxf"):
                target += ".dxf"

            self._plugin.export_dxf(target, payload, mode=mode)
            self._project_dir = Path(target).parent
            return {"ok": True, "path": target}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def export_xyz_dialog(self, payload: dict[str, Any], fmt: str = "sldcrv") -> dict[str, Any]:
        """Exporta nube de puntos XYZ para SolidWorks (.txt/.sldcrv), Inventor o CNC (.csv)."""
        if self._window is None:
            return {"ok": False, "error": "Ventana no inicializada."}
        try:
            params = CycloidalInput.from_dict(payload)
            dims = calculate_dimensions(params)
            is_csv = fmt == "csv"
            ext = ".csv" if is_csv else ".txt"
            default_name = f"curva_cicloidal_i{dims.ratio}_xyz{ext}"
            ftypes = (
                ("Tabla CSV (*.csv)", "Todos los archivos (*.*)")
                if is_csv
                else ("Puntos XYZ SolidWorks/Inventor (*.txt;*.sldcrv)", "Todos los archivos (*.*)")
            )
            result = self._window.create_file_dialog(
                self._save_dialog_type(),
                directory=str(self._project_dir),
                save_filename=default_name,
                file_types=ftypes,
            )
            if not result:
                return {"ok": False, "cancelled": True}

            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            if is_csv and not target.lower().endswith(".csv"):
                target += ".csv"
            elif not is_csv and not (target.lower().endswith(".txt") or target.lower().endswith(".sldcrv")):
                target += ".txt"

            count = export_xyz_coordinates(
                target,
                dims,
                num_points=max(720, params.num_curve_points),
                fmt="csv" if is_csv else "sldcrv",
            )
            self._project_dir = Path(target).parent
            return {"ok": True, "path": target, "points": count}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def export_svg_dialog(self, svg_markup: str, ratio: int = 10) -> dict[str, Any]:
        if self._window is None:
            return {"ok": False, "error": "Ventana no inicializada."}
        try:
            default_name = f"reductor_cicloidal_i{ratio}_lamina.svg"
            result = self._window.create_file_dialog(
                self._save_dialog_type(),
                directory=str(self._project_dir),
                save_filename=default_name,
                file_types=("Gráficos SVG (*.svg)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}
            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            if not target.lower().endswith(".svg"):
                target += ".svg"
            Path(target).write_text(svg_markup, encoding="utf-8")
            self._project_dir = Path(target).parent
            return {"ok": True, "path": target}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def save_project_dialog(self, payload: dict[str, Any]) -> dict[str, Any]:
        if self._window is None:
            return {"ok": False, "error": "Ventana no inicializada."}
        try:
            params = CycloidalInput.from_dict(payload)
            default_name = f"transmision_cicloidal_i{params.reduction_ratio}.json"
            result = self._window.create_file_dialog(
                self._save_dialog_type(),
                directory=str(self._project_dir),
                save_filename=default_name,
                file_types=("Proyectos CAD JSON (*.json)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}
            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            if not target.lower().endswith(".json"):
                target += ".json"
            doc = {
                "schema_version": "3.0",
                "transmission_id": self._plugin.descriptor.id,
                "params": params.to_dict(),
            }
            Path(target).write_text(json.dumps(doc, indent=2, ensure_ascii=False), encoding="utf-8")
            self._project_dir = Path(target).parent
            return {"ok": True, "path": target}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def load_project_dialog(self) -> dict[str, Any]:
        if self._window is None:
            return {"ok": False, "error": "Ventana no inicializada."}
        try:
            result = self._window.create_file_dialog(
                self._open_dialog_type(),
                directory=str(self._project_dir),
                allow_multiple=False,
                file_types=("Proyectos CAD JSON (*.json)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}
            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            raw = json.loads(Path(target).read_text(encoding="utf-8"))
            params_dict = raw.get("params", raw) if isinstance(raw, dict) else {}
            self._project_dir = Path(target).parent
            res = self.compute_design(params_dict)
            res["path"] = target
            return res
        except Exception as exc:
            return {"ok": False, "error": str(exc)}


def launch() -> None:
    import webview

    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        raise FileNotFoundError(f"No se encontró la interfaz en {index_path}")

    api = CycloidalAppAPI()
    window = webview.create_window(
        title="DriveCAD Studio — Estación de Diseño de Transmisiones Mecánicas",
        url=index_path.resolve().as_uri(),
        js_api=api,
        width=1480,
        height=920,
        min_size=(1120, 720),
        background_color="#11161d",
        text_select=True,
    )
    api.attach_window(window)
    webview.start(debug=False)


if __name__ == "__main__":
    launch()

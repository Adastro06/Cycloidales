from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np

from ..equations import build_equations
from ..exporters.dxf_exporter import export_dxf
from ..geometry import calculate_dimensions, generate_profile_array
from ..models import CycloidalInput
from ..simulation import MATERIALS, run_simulation
from ..utils.clipboard import copy_to_clipboard

STATIC_DIR = Path(__file__).parent / "static"

PRESETS: dict[str, dict[str, Any]] = {
    "compact_10": {
        "label": "Compacto i=10:1",
        "description": "Equilibrado para actuadores generales de tamaño medio.",
        "params": CycloidalInput(
            reduction_ratio=10,
            pitch_radius_Rp_mm=65.0,
            k1_factor=0.55,
            pin_radius_Rr_mm=None,
            roller_to_pitch_ratio_f=0.25,
            profile_clearance_mm=0.05,
            output_pin_diameter_mm=6.0,
            output_pin_count=6,
            output_pitch_radius_mm=None,
            output_carrier_thickness_mm=6.0,
            disc_count=2,
            disc_thickness_mm=10.0,
            disc_spacing_mm=2.0,
            input_shaft_diameter_mm=10.0,
            eccentric_bearing_od_mm=26.0,
            output_shaft_diameter_mm=14.0,
            housing_wall_mm=8.0,
            flange_thickness_mm=8.0,
            rear_wall_thickness_mm=8.0,
            axial_clearance_mm=1.0,
            input_rpm=1000.0,
            input_torque_nm=2.0,
        ).to_dict(),
    },
    "torque_19": {
        "label": "Alto par i=19:1",
        "description": "Alta reducción en una sola etapa con 2 discos balanceados.",
        "params": CycloidalInput(
            reduction_ratio=19,
            pitch_radius_Rp_mm=80.0,
            k1_factor=0.58,
            pin_radius_Rr_mm=None,
            roller_to_pitch_ratio_f=0.28,
            profile_clearance_mm=0.05,
            output_pin_diameter_mm=8.0,
            output_pin_count=8,
            output_pitch_radius_mm=None,
            output_carrier_thickness_mm=8.0,
            disc_count=2,
            disc_thickness_mm=12.0,
            disc_spacing_mm=2.5,
            input_shaft_diameter_mm=12.0,
            eccentric_bearing_od_mm=30.0,
            output_shaft_diameter_mm=18.0,
            housing_wall_mm=10.0,
            flange_thickness_mm=10.0,
            rear_wall_thickness_mm=9.0,
            axial_clearance_mm=1.2,
            input_rpm=1500.0,
            input_torque_nm=3.5,
        ).to_dict(),
    },
    "robotics_15": {
        "label": "Robótica i=15:1",
        "description": "Perfil compacto para juntas de brazo robótico.",
        "params": CycloidalInput(
            reduction_ratio=15,
            pitch_radius_Rp_mm=56.0,
            k1_factor=0.52,
            pin_radius_Rr_mm=None,
            roller_to_pitch_ratio_f=0.26,
            profile_clearance_mm=0.04,
            output_pin_diameter_mm=6.0,
            output_pin_count=6,
            output_pitch_radius_mm=None,
            output_carrier_thickness_mm=5.5,
            disc_count=2,
            disc_thickness_mm=8.0,
            disc_spacing_mm=1.5,
            input_shaft_diameter_mm=8.0,
            eccentric_bearing_od_mm=22.0,
            output_shaft_diameter_mm=12.0,
            housing_wall_mm=7.0,
            flange_thickness_mm=7.0,
            rear_wall_thickness_mm=7.0,
            axial_clearance_mm=0.8,
            input_rpm=2000.0,
            input_torque_nm=1.5,
        ).to_dict(),
    },
    "print3d_11": {
        "label": "Prototipo 3D i=11:1",
        "description": "Holgura amplia (0.20 mm) pensada para FDM/SLA.",
        "params": CycloidalInput(
            reduction_ratio=11,
            pitch_radius_Rp_mm=50.0,
            k1_factor=0.50,
            pin_radius_Rr_mm=None,
            roller_to_pitch_ratio_f=0.30,
            profile_clearance_mm=0.20,
            output_pin_diameter_mm=6.0,
            output_pin_count=5,
            output_pitch_radius_mm=None,
            output_carrier_thickness_mm=6.0,
            disc_count=1,
            disc_thickness_mm=10.0,
            disc_spacing_mm=0.0,
            input_shaft_diameter_mm=8.0,
            eccentric_bearing_od_mm=22.0,
            output_shaft_diameter_mm=10.0,
            housing_wall_mm=6.0,
            flange_thickness_mm=6.0,
            rear_wall_thickness_mm=6.0,
            axial_clearance_mm=1.0,
            min_pin_clearance_mm=1.2,
            min_wall_thickness_mm=2.5,
            input_rpm=300.0,
            input_torque_nm=0.8,
        ).to_dict(),
    },
}


class CycloidalAppAPI:
    """Puente JavaScript <-> Python para la interfaz nativa en pywebview."""

    def __init__(self) -> None:
        self._window = None
        self._last_params = CycloidalInput.from_dict(PRESETS["compact_10"]["params"])
        self._project_dir = Path.cwd()

    def attach_window(self, window) -> None:
        self._window = window

    def get_presets(self) -> dict[str, Any]:
        return {
            "presets": PRESETS,
            "default_key": "compact_10",
            "initial": self.compute_design(PRESETS["compact_10"]["params"]),
        }

    def compute_design(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            params = CycloidalInput.from_dict(payload)
            dims = calculate_dimensions(params)
            self._last_params = params

            # Generar perfil vectorizado optimizado para vista 2D fluida
            num_pts = min(max(int(params.num_curve_points), 360), 1080)
            pts_arr = generate_profile_array(
                N=dims.lobes_N,
                Z=dims.pins_Z,
                Rp=dims.pitch_radius_Rp_mm,
                Rr_eff=dims.pin_radius_Rr_mm + dims.profile_clearance_mm,
                e=dims.eccentricity_e_mm,
                k1=dims.k1_factor,
                num_points=num_pts,
            )
            pts_rounded = np.round(pts_arr, 3).tolist()
            readable, onshape = build_equations(dims)

            return {
                "ok": True,
                "params": params.to_dict(),
                "dims": dims.to_dict(),
                "profile": pts_rounded,
                "equations": {
                    "readable": readable,
                    "onshape": onshape.to_dict(),
                },
            }
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def get_materials(self) -> dict[str, Any]:
        return {"materials": [m.to_dict() for m in MATERIALS.values()]}

    def simulate_design(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            params = CycloidalInput.from_dict(payload.get("params", {}))
            return run_simulation(
                params,
                input_rpm=payload.get("input_rpm"),
                input_torque_nm=payload.get("input_torque_nm"),
                disc_material_id=str(payload.get("disc_material", "steel_4140")),
                pin_material_id=str(payload.get("pin_material", "steel_52100")),
                shaft_material_id=str(payload.get("shaft_material", "steel_4140")),
                target_fs=float(payload.get("target_fs", 1.5)),
            )
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def copy_text(self, text: str) -> dict[str, Any]:
        ok = copy_to_clipboard(str(text))
        return {"ok": ok}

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
            dims = calculate_dimensions(params)
            suffix = "plano_2d" if mode == "drawing" else "perfil_cnc"
            default_name = f"reductor_cicloidal_i{dims.ratio}_{suffix}.dxf"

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

            export_dxf(target, dims, num_points=max(1080, params.num_curve_points), mode=mode)
            self._project_dir = Path(target).parent
            return {"ok": True, "path": target}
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
            default_name = f"diseno_cicloidal_i{params.reduction_ratio}.json"
            result = self._window.create_file_dialog(
                self._save_dialog_type(),
                directory=str(self._project_dir),
                save_filename=default_name,
                file_types=("Proyectos JSON (*.json)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}
            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            if not target.lower().endswith(".json"):
                target += ".json"
            Path(target).write_text(json.dumps(params.to_dict(), indent=2, ensure_ascii=False), encoding="utf-8")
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
                file_types=("Proyectos JSON (*.json)", "Todos los archivos (*.*)"),
            )
            if not result:
                return {"ok": False, "cancelled": True}
            target = result[0] if isinstance(result, (list, tuple)) else str(result)
            data = json.loads(Path(target).read_text(encoding="utf-8"))
            self._project_dir = Path(target).parent
            res = self.compute_design(data)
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
        title="Cycloidal Lab — Diseñador Técnico 2D",
        url=index_path.resolve().as_uri(),
        js_api=api,
        width=1440,
        height=900,
        min_size=(1100, 700),
        background_color="#0d1117",
        text_select=True,
    )
    api.attach_window(window)
    webview.start(debug=False)


if __name__ == "__main__":
    launch()

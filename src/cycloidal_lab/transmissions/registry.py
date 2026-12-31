from __future__ import annotations

from typing import Any

import numpy as np

from ..bom import build_bom
from ..equations import build_equations
from ..exporters.dxf_exporter import export_dxf
from ..geometry import calculate_dimensions, generate_profile_array
from ..models import CycloidalInput
from ..simulation import run_simulation
from .base import TransmissionDescriptor


CYCLOIDAL_PRESETS: dict[str, dict[str, Any]] = {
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


class CycloidalTransmissionModule:
    descriptor = TransmissionDescriptor(
        id="cycloidal",
        name="Reductor Cicloidal",
        short_name="Cicloidal",
        category="Alta reducción coaxial",
        status="active",
        summary="Transmisión epitrocoidal excéntrica de 1 o 2 discos con salida por flecha o carcasa.",
        typical_ratio_range="8:1 – 89:1 (1 etapa)",
        typical_efficiency="85% – 93%",
        key_features=[
            "Perfil epitrocoidal exacto sin socavado",
            "Balanceo dinámico de doble disco (180°)",
            "Contacto Hertziano, flexión en pines y vida ISO 281 L10h",
            "Exportación DXF 2D, CNC 1:1, XYZ SolidWorks/Inventor y Onshape",
        ],
    )

    def get_presets(self) -> dict[str, dict[str, Any]]:
        return CYCLOIDAL_PRESETS

    def default_preset_key(self) -> str:
        return "compact_10"

    def compute(self, payload: dict[str, Any]) -> dict[str, Any]:
        params = CycloidalInput.from_dict(payload)
        dims = calculate_dimensions(params)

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
        bom = build_bom(dims)

        return {
            "ok": True,
            "transmission_id": self.descriptor.id,
            "params": params.to_dict(),
            "dims": dims.to_dict(),
            "profile": pts_rounded,
            "bom": bom,
            "equations": {
                "readable": readable,
                "onshape": onshape.to_dict(),
            },
        }

    def simulate(self, payload: dict[str, Any]) -> dict[str, Any]:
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

    def export_dxf(self, filepath: str, payload: dict[str, Any], mode: str = "drawing") -> None:
        params = CycloidalInput.from_dict(payload)
        dims = calculate_dimensions(params)
        export_dxf(filepath, dims, num_points=max(1080, params.num_curve_points), mode=mode)


ROADMAP_DESCRIPTORS: list[TransmissionDescriptor] = [
    TransmissionDescriptor(
        id="planetary",
        name="Tren Planetario (Epicicloidal)",
        short_name="Planetario",
        category="Coaxial de potencia",
        status="roadmap",
        summary="Sol, satélites, porta-satélites y corona interior con condiciones de ensamblaje y coaxialidad.",
        typical_ratio_range="3:1 – 12:1 por etapa",
        typical_efficiency="94% – 98%",
        key_features=[
            "Relación de Willis y verificación de montaje (Zs + Zr)/Np ∈ Z",
            "Perfiles evolventes con corrección de adendo (x1, x2)",
            "Esfuerzos de flexión y picadura ISO 6336 / AGMA 2001",
        ],
    ),
    TransmissionDescriptor(
        id="worm",
        name="Corona y Tornillo Sin Fin",
        short_name="Corona Sin Fin",
        category="Ejes ortogonales 90°",
        status="roadmap",
        summary="Reducción compacta a 90° con evaluación de ángulo de avance, autobloqueo y disipación térmica.",
        typical_ratio_range="5:1 – 100:1",
        typical_efficiency="45% – 90% (según γ)",
        key_features=[
            "Número de entradas z1, dientes z2 y factor de diámetro q",
            "Criterio de irreversibilidad / autobloqueo estático y dinámico",
            "Balance térmico y desgaste en bronce-acero (DIN 3996)",
        ],
    ),
    TransmissionDescriptor(
        id="spur_helical",
        name="Engranes Rectos y Helicoidales",
        short_name="Rectos / Helicoidales",
        category="Ejes paralelos",
        status="roadmap",
        summary="Pares y trenes multietapa con perfil evolvente exacto, ángulo de hélice β y empuje axial.",
        typical_ratio_range="1:1 – 8:1 por par",
        typical_efficiency="97% – 99%",
        key_features=[
            "Módulo normal mn, ángulo de presión α (20°/25°) y hélice β",
            "Relación de recubrimiento transversal y axial",
            "Cargas radiales, tangenciales y axiales sobre rodamientos",
        ],
    ),
]

_ACTIVE_PLUGINS: dict[str, CycloidalTransmissionModule] = {
    "cycloidal": CycloidalTransmissionModule(),
}


def get_plugin(transmission_id: str = "cycloidal") -> CycloidalTransmissionModule:
    if transmission_id not in _ACTIVE_PLUGINS:
        raise ValueError(f"El módulo '{transmission_id}' aún no está habilitado.")
    return _ACTIVE_PLUGINS[transmission_id]


def get_active_plugin() -> CycloidalTransmissionModule:
    return _ACTIVE_PLUGINS["cycloidal"]


def list_transmissions() -> list[dict[str, Any]]:
    items = [p.descriptor.to_dict() for p in _ACTIVE_PLUGINS.values()]
    items.extend(d.to_dict() for d in ROADMAP_DESCRIPTORS)
    return items

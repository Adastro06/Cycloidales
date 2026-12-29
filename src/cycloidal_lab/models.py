from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Literal


DiagnosticLevel = Literal["info", "warning", "error"]


@dataclass(frozen=True)
class Diagnostic:
    level: DiagnosticLevel
    code: str
    message: str


@dataclass(frozen=True)
class CycloidalInput:
    # Cinemática y corona principal
    reduction_ratio: int = 10
    pitch_radius_Rp_mm: float = 65.0
    k1_factor: float = 0.55
    pin_radius_Rr_mm: float | None = None
    roller_to_pitch_ratio_f: float = 0.25
    profile_clearance_mm: float = 0.05

    # Salida y discos
    output_pin_diameter_mm: float = 6.0
    output_pin_count: int = 6
    output_pitch_radius_mm: float | None = None
    output_carrier_thickness_mm: float = 6.0
    disc_count: int = 2
    disc_thickness_mm: float = 10.0
    disc_spacing_mm: float = 2.0

    # Ejes, rodamientos y carcasa (vista lateral / corte A-A)
    input_shaft_diameter_mm: float = 10.0
    eccentric_bearing_od_mm: float = 26.0
    output_shaft_diameter_mm: float = 14.0
    housing_wall_mm: float = 8.0
    flange_thickness_mm: float = 8.0
    rear_wall_thickness_mm: float = 8.0
    axial_clearance_mm: float = 1.0

    # Tolerancias y cálculo
    min_pin_clearance_mm: float = 1.5
    min_wall_thickness_mm: float = 2.5
    num_curve_points: int = 1080

    # Parámetros opcionales de operación y configuración mecánica
    output_mode: str = "shaft"  # "shaft" (carcasa fija) | "housing" (discos fijos, gira carcasa)
    input_rpm: float = 1000.0
    input_torque_nm: float = 2.0

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "CycloidalInput":
        valid_keys = {f.name for f in cls.__dataclass_fields__.values()}
        filtered = {}
        for k, v in data.items():
            if k not in valid_keys:
                continue
            if k == "output_mode":
                filtered[k] = "housing" if str(v).strip().lower() == "housing" else "shaft"
                continue
            if v == "" or v is None:
                if k in ("pin_radius_Rr_mm", "output_pitch_radius_mm"):
                    filtered[k] = None
                continue
            if k in ("reduction_ratio", "output_pin_count", "disc_count", "num_curve_points"):
                filtered[k] = int(round(float(v)))
            else:
                filtered[k] = float(v)
        return cls(**filtered)


@dataclass
class CycloidalDimensions:
    ratio: int
    effective_ratio: int
    output_mode: str
    output_direction: str
    lobes_N: int
    pins_Z: int
    pitch_radius_Rp_mm: float
    pin_radius_Rr_mm: float
    pin_diameter_Dr_mm: float
    eccentricity_e_mm: float
    k1_factor: float
    pin_chord_pitch_mm: float
    pin_clearance_mm: float
    disc_valley_radius_mm: float
    disc_lobe_radius_mm: float
    outer_envelope_radius_mm: float
    housing_inner_radius_mm: float
    housing_outer_radius_mm: float
    min_curvature_radius_mm: float
    undercut_margin_mm: float
    undercut_risk: bool

    output_pin_diameter_mm: float
    output_hole_diameter_mm: float
    output_pitch_radius_mm: float
    output_pin_count: int
    output_carrier_thickness_mm: float
    output_web_to_web_mm: float
    output_web_to_center_mm: float
    output_web_to_valley_mm: float

    disc_count: int
    disc_thickness_mm: float
    disc_spacing_mm: float
    disc_stack_width_mm: float
    input_shaft_diameter_mm: float
    eccentric_bearing_od_mm: float
    eccentric_bearing_id_mm: float
    output_shaft_diameter_mm: float
    housing_wall_mm: float
    flange_thickness_mm: float
    rear_wall_thickness_mm: float
    axial_clearance_mm: float
    total_housing_width_mm: float

    profile_clearance_mm: float
    input_rpm: float
    output_rpm: float
    input_torque_nm: float
    output_torque_nm: float
    est_max_pin_force_n: float
    disc_net_area_mm2: float
    suggested_Rr_mm: float
    suggested_output_pitch_radius_mm: float
    auto_pin_radius: bool
    auto_output_pitch_radius: bool

    diagnostics: list[Diagnostic] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def is_valid(self) -> bool:
        return len(self.warnings) == 0 and not self.has_errors

    @property
    def has_errors(self) -> bool:
        return any(d.level == "error" for d in self.diagnostics)

    def to_dict(self) -> dict:
        data = asdict(self)
        data["is_valid"] = self.is_valid
        data["has_errors"] = self.has_errors
        return data


@dataclass(frozen=True)
class OnshapeEquations:
    t_min: str
    t_max: str
    x_expr: str
    y_expr: str
    z_expr: str
    t_max_rad: str = "6.28318531"
    x_rad_expr: str = ""
    y_rad_expr: str = ""
    x_unitless_expr: str = ""
    y_unitless_expr: str = ""
    z_unitless_expr: str = "0"
    x_unitless_rad_expr: str = ""
    y_unitless_rad_expr: str = ""

    def as_copy_block(self) -> str:
        return (
            f"Min parameter: {self.t_min} | Max parameter: {self.t_max} | Number of Points: 300\n"
            f"X = {self.x_expr}\n"
            f"Y = {self.y_expr}\n"
            f"Z = {self.z_expr}"
        )

    def to_dict(self) -> dict:
        return {
            "t_min": self.t_min,
            "t_max": self.t_max,
            "x_expr": self.x_expr,
            "y_expr": self.y_expr,
            "z_expr": self.z_expr,
            "t_max_rad": self.t_max_rad,
            "x_rad_expr": self.x_rad_expr,
            "y_rad_expr": self.y_rad_expr,
            "x_unitless_expr": self.x_unitless_expr,
            "y_unitless_expr": self.y_unitless_expr,
            "z_unitless_expr": self.z_unitless_expr,
            "x_unitless_rad_expr": self.x_unitless_rad_expr,
            "y_unitless_rad_expr": self.y_unitless_rad_expr,
            "copy_block": self.as_copy_block(),
        }

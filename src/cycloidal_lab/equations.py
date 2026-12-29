from __future__ import annotations

import math
from .models import CycloidalDimensions, OnshapeEquations


def build_equations(dims: CycloidalDimensions) -> tuple[str, OnshapeEquations]:
    N = dims.lobes_N
    Z = dims.pins_Z
    Rp = dims.pitch_radius_Rp_mm
    Rr_eff = dims.pin_radius_Rr_mm + dims.profile_clearance_mm
    e = dims.eccentricity_e_mm
    k1 = dims.k1_factor

    readable = (
        f"N = {N} lóbulos | Z = {Z} pines | Rp = {Rp:.4f} mm | Rr_eff = {Rr_eff:.4f} mm\n"
        f"e = {e:.5f} mm | K1 = {k1:.6f} | Ø Barreno salida = {dims.output_hole_diameter_mm:.4f} mm\n"
        f"denom(t) = sqrt(1 - 2*{k1:.6f}*cos({N}*t) + {k1**2:.6f})\n"
        f"x(t) = {Rp:.4f}*cos(t) - {e:.5f}*cos({Z}*t) - {Rr_eff:.4f}*(cos(t) - {k1:.6f}*cos({Z}*t)) / denom(t)\n"
        f"y(t) = -{Rp:.4f}*sin(t) + {e:.5f}*sin({Z}*t) + {Rr_eff:.4f}*(sin(t) - {k1:.6f}*sin({Z}*t)) / denom(t)"
    )

    # Forma base limpia en grados (t in [0, 1] -> 0..360 deg)
    t_deg = "#t*360*deg"
    denom_deg = f"sqrt(1 - 2*{k1:.6f}*cos({N}*{t_deg}) + {k1**2:.6f})"
    x_bare_deg = (
        f"{Rp:.4f}*cos({t_deg}) - {e:.5f}*cos({Z}*{t_deg}) "
        f"- {Rr_eff:.4f}*(cos({t_deg}) - {k1:.6f}*cos({Z}*{t_deg}))/{denom_deg}"
    )
    y_bare_deg = (
        f"-{Rp:.4f}*sin({t_deg}) + {e:.5f}*sin({Z}*{t_deg}) "
        f"+ {Rr_eff:.4f}*(sin({t_deg}) - {k1:.6f}*sin({Z}*{t_deg}))/{denom_deg}"
    )

    # Forma con unidades (*mm) para scripts Parametric Curve que exigen longitud
    x_mm_deg = f"({x_bare_deg})*mm"
    y_mm_deg = f"({y_bare_deg})*mm"

    # Forma en radianes (t in [0, 2*pi])
    t_rad = "#t*rad"
    denom_rad = f"sqrt(1 - 2*{k1:.6f}*cos({N}*{t_rad}) + {k1**2:.6f})"
    x_bare_rad = (
        f"{Rp:.4f}*cos({t_rad}) - {e:.5f}*cos({Z}*{t_rad}) "
        f"- {Rr_eff:.4f}*(cos({t_rad}) - {k1:.6f}*cos({Z}*{t_rad}))/{denom_rad}"
    )
    y_bare_rad = (
        f"-{Rp:.4f}*sin({t_rad}) + {e:.5f}*sin({Z}*{t_rad}) "
        f"+ {Rr_eff:.4f}*(sin({t_rad}) - {k1:.6f}*sin({Z}*{t_rad}))/{denom_rad}"
    )

    onshape = OnshapeEquations(
        t_min="0",
        t_max="1",
        x_expr=x_mm_deg,
        y_expr=y_mm_deg,
        z_expr="0*mm",
        t_max_rad=f"{2 * math.pi:.8f}",
        x_rad_expr=f"({x_bare_rad})*mm",
        y_rad_expr=f"({y_bare_rad})*mm",
        x_unitless_expr=x_bare_deg,
        y_unitless_expr=y_bare_deg,
        z_unitless_expr="0",
        x_unitless_rad_expr=x_bare_rad,
        y_unitless_rad_expr=y_bare_rad,
    )
    return readable, onshape

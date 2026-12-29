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

    # Onshape Parametric Curve (FeatureScript):
    # - cos()/sin() REQUIEREN unidades angulares (*deg o *rad).
    # - X, Y y Z REQUIEREN unidades de longitud (*mm).
    # - Por defecto Min=0, Max=1 en "Parametric Curve 1", por eso usamos #t*360*deg.
    ang_deg = "(#t*360*deg)"
    denom_deg = f"sqrt(1 - 2*{k1:.6f}*cos({N}*{ang_deg}) + {k1**2:.6f})"
    x_deg = (
        f"({Rp:.4f}*cos({ang_deg}) - {e:.5f}*cos({Z}*{ang_deg}) "
        f"- {Rr_eff:.4f}*(cos({ang_deg}) - {k1:.6f}*cos({Z}*{ang_deg}))/({denom_deg}))*mm"
    )
    y_deg = (
        f"(-{Rp:.4f}*sin({ang_deg}) + {e:.5f}*sin({Z}*{ang_deg}) "
        f"+ {Rr_eff:.4f}*(sin({ang_deg}) - {k1:.6f}*sin({Z}*{ang_deg}))/({denom_deg}))*mm"
    )

    # Variante alternativa en radianes (si se cambia Max parameter = 6.28318531)
    ang_rad = "(#t*rad)"
    denom_rad = f"sqrt(1 - 2*{k1:.6f}*cos({N}*{ang_rad}) + {k1**2:.6f})"
    x_rad = (
        f"({Rp:.4f}*cos({ang_rad}) - {e:.5f}*cos({Z}*{ang_rad}) "
        f"- {Rr_eff:.4f}*(cos({ang_rad}) - {k1:.6f}*cos({Z}*{ang_rad}))/({denom_rad}))*mm"
    )
    y_rad = (
        f"(-{Rp:.4f}*sin({ang_rad}) + {e:.5f}*sin({Z}*{ang_rad}) "
        f"+ {Rr_eff:.4f}*(sin({ang_rad}) - {k1:.6f}*sin({Z}*{ang_rad}))/({denom_rad}))*mm"
    )

    onshape = OnshapeEquations(
        t_min="0",
        t_max="1",
        x_expr=x_deg,
        y_expr=y_deg,
        z_expr="0*mm",
        t_max_rad=f"{2 * math.pi:.8f}",
        x_rad_expr=x_rad,
        y_rad_expr=y_rad,
    )
    return readable, onshape

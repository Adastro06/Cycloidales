from __future__ import annotations

import math
from typing import Any

from .models import CycloidalDimensions


def build_bom(dims: CycloidalDimensions, steel_density_kg_m3: float = 7850.0) -> dict[str, Any]:
    """
    Genera la Lista de Materiales (BOM) técnica con cantidades, dimensiones en bruto
    y masa estimada por componente (asumiendo acero estándar para referencia rápida).
    """
    rho_g_mm3 = steel_density_kg_m3 * 1e-6  # kg/m^3 -> g/mm^3 (7850 -> 0.00785 g/mm^3)

    # 1. Carcasa + tapas
    w_tot = dims.total_housing_width_mm
    r_ho = dims.housing_outer_radius_mm
    r_hi = dims.housing_inner_radius_mm
    r_sh_in = dims.input_shaft_diameter_mm * 0.5
    r_sh_out = dims.output_shaft_diameter_mm * 0.5
    vol_shell = math.pi * (r_ho**2 - r_hi**2) * w_tot
    vol_rear = math.pi * (r_hi**2 - (r_sh_in + 0.6) ** 2) * dims.rear_wall_thickness_mm
    vol_front = math.pi * (r_hi**2 - (r_sh_out + 1.0) ** 2) * dims.flange_thickness_mm
    m_housing = max(0.0, (vol_shell + vol_rear + vol_front) * rho_g_mm3)

    # 2. Discos cicloidales
    vol_disc = dims.disc_net_area_mm2 * dims.disc_thickness_mm
    m_disc_each = vol_disc * rho_g_mm3

    # 3. Pines de corona
    l_pin_ring = max(1.0, dims.disc_stack_width_mm + dims.axial_clearance_mm)
    vol_pin_ring = math.pi * (dims.pin_radius_Rr_mm**2) * l_pin_ring
    m_pin_ring_each = vol_pin_ring * rho_g_mm3

    # 4. Eje de entrada + levas excéntricas
    sh_in_ext = max(12.0, r_sh_in * 2.1)
    l_sh_in = sh_in_ext + dims.rear_wall_thickness_mm + dims.axial_clearance_mm + dims.disc_stack_width_mm
    vol_sh_in = math.pi * (r_sh_in**2) * l_sh_in
    r_cam = dims.eccentric_bearing_id_mm * 0.5
    vol_cams = dims.disc_count * math.pi * max(0.0, r_cam**2 - r_sh_in**2) * dims.disc_thickness_mm
    m_in_assy = (vol_sh_in + vol_cams) * rho_g_mm3

    # 5. Rodamientos excéntricos
    r_brg_od = dims.eccentric_bearing_od_mm * 0.5
    vol_brg = math.pi * max(0.0, r_brg_od**2 - r_cam**2) * dims.disc_thickness_mm * 0.72
    m_brg_each = vol_brg * rho_g_mm3

    # 6. Pines de salida
    l_pin_out = dims.disc_stack_width_mm + dims.axial_clearance_mm + dims.output_carrier_thickness_mm - 0.4
    r_pin_out = dims.output_pin_diameter_mm * 0.5
    vol_pin_out = math.pi * (r_pin_out**2) * max(1.0, l_pin_out)
    m_pin_out_each = vol_pin_out * rho_g_mm3

    # 7. Plato portador y eje de salida
    r_carrier = min(r_hi - 1.2, dims.output_pitch_radius_mm + dims.output_pin_diameter_mm * 1.45)
    sh_out_ext = max(14.0, r_sh_out * 1.9)
    l_sh_out = dims.axial_clearance_mm + dims.flange_thickness_mm + sh_out_ext
    vol_carrier = math.pi * (r_carrier**2) * dims.output_carrier_thickness_mm + math.pi * (r_sh_out**2) * l_sh_out
    m_carrier = vol_carrier * rho_g_mm3

    items = [
        {
            "item": 1,
            "part_key": "housing",
            "code": "CAR-01",
            "name": "Carcasa principal y tapas",
            "qty": 1,
            "spec": f"Ø{r_ho * 2:.1f} × {w_tot:.1f} mm (Int. Ø{r_hi * 2:.1f})",
            "material": "Aluminio 6061-T6 / Acero 1045",
            "unit_mass_g": round(m_housing, 1),
            "total_mass_g": round(m_housing, 1),
        },
        {
            "item": 2,
            "part_key": "disc1",
            "code": "DSC-01",
            "name": f"Disco cicloidal (N={dims.lobes_N})",
            "qty": dims.disc_count,
            "spec": f"Øcr {dims.disc_lobe_radius_mm * 2:.2f} × t={dims.disc_thickness_mm:.1f} mm",
            "material": "Acero AISI 4140 / 52100",
            "unit_mass_g": round(m_disc_each, 1),
            "total_mass_g": round(m_disc_each * dims.disc_count, 1),
        },
        {
            "item": 3,
            "part_key": "pins",
            "code": "PIN-COR",
            "name": "Pines / rodillos de corona",
            "qty": dims.pins_Z,
            "spec": f"Ø{dims.pin_diameter_Dr_mm:.2f} × L={l_pin_ring:.1f} mm (PCD Ø{dims.pitch_radius_Rp_mm * 2:.2f})",
            "material": "Acero 52100 templado",
            "unit_mass_g": round(m_pin_ring_each, 2),
            "total_mass_g": round(m_pin_ring_each * dims.pins_Z, 1),
        },
        {
            "item": 4,
            "part_key": "shafts",
            "code": "EJE-ENT",
            "name": f"Eje de entrada + leva(s) e={dims.eccentricity_e_mm:.3f}",
            "qty": 1,
            "spec": f"Ø{dims.input_shaft_diameter_mm:.1f} × L={l_sh_in:.1f} mm (Leva Ø{dims.eccentric_bearing_id_mm:.2f})",
            "material": "Acero AISI 4140",
            "unit_mass_g": round(m_in_assy, 1),
            "total_mass_g": round(m_in_assy, 1),
        },
        {
            "item": 5,
            "part_key": "bearing",
            "code": "ROD-EXC",
            "name": "Rodamiento excéntrico",
            "qty": dims.disc_count,
            "spec": f"Øint {dims.eccentric_bearing_id_mm:.2f} × Øext {dims.eccentric_bearing_od_mm:.1f} × B={dims.disc_thickness_mm:.1f} mm",
            "material": "Acero 52100 (comercial)",
            "unit_mass_g": round(m_brg_each, 1),
            "total_mass_g": round(m_brg_each * dims.disc_count, 1),
        },
        {
            "item": 6,
            "part_key": "outputPins",
            "code": "PIN-SAL",
            "name": "Pines transmisores de salida",
            "qty": dims.output_pin_count,
            "spec": f"Ø{dims.output_pin_diameter_mm:.2f} × L={l_pin_out:.1f} mm (PCD Ø{dims.output_pitch_radius_mm * 2:.2f})",
            "material": "Acero 52100 templado",
            "unit_mass_g": round(m_pin_out_each, 2),
            "total_mass_g": round(m_pin_out_each * dims.output_pin_count, 1),
        },
        {
            "item": 7,
            "part_key": "carrier",
            "code": "PLT-SAL",
            "name": "Plato portador y flecha de salida",
            "qty": 1,
            "spec": f"Plato Ø{r_carrier * 2:.1f}×{dims.output_carrier_thickness_mm:.1f} · Eje Ø{dims.output_shaft_diameter_mm:.1f}",
            "material": "Acero AISI 4140",
            "unit_mass_g": round(m_carrier, 1),
            "total_mass_g": round(m_carrier, 1),
        },
    ]

    total_mass_g = sum(x["total_mass_g"] for x in items)
    total_parts = sum(x["qty"] for x in items)
    return {
        "items": items,
        "total_mass_g": round(total_mass_g, 1),
        "total_mass_kg": round(total_mass_g / 1000.0, 3),
        "total_parts_count": total_parts,
    }

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Any

import numpy as np

from .geometry import calculate_dimensions
from .models import CycloidalDimensions, CycloidalInput


@dataclass(frozen=True)
class MaterialSpec:
    id: str
    name: str
    young_modulus_gpa: float
    poisson: float
    density_kg_m3: float
    yield_strength_mpa: float
    contact_limit_mpa: float
    friction_coeff: float
    notes: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


MATERIALS: dict[str, MaterialSpec] = {
    "steel_4140": MaterialSpec(
        id="steel_4140",
        name="Acero AISI 4140 (T&R)",
        young_modulus_gpa=205.0,
        poisson=0.29,
        density_kg_m3=7850.0,
        yield_strength_mpa=655.0,
        contact_limit_mpa=1500.0,
        friction_coeff=0.07,
        notes="Estándar industrial para discos y ejes de alto par.",
    ),
    "steel_52100": MaterialSpec(
        id="steel_52100",
        name="Acero 52100 (Rodamiento)",
        young_modulus_gpa=210.0,
        poisson=0.30,
        density_kg_m3=7810.0,
        yield_strength_mpa=1000.0,
        contact_limit_mpa=1850.0,
        friction_coeff=0.05,
        notes="Máxima resistencia al contacto/fatiga para pines y rodillos.",
    ),
    "steel_1045": MaterialSpec(
        id="steel_1045",
        name="Acero AISI 1045",
        young_modulus_gpa=205.0,
        poisson=0.29,
        density_kg_m3=7850.0,
        yield_strength_mpa=310.0,
        contact_limit_mpa=900.0,
        friction_coeff=0.09,
        notes="Económico y fácil de mecanizar para cargas moderadas.",
    ),
    "alu_7075": MaterialSpec(
        id="alu_7075",
        name="Aluminio 7075-T6",
        young_modulus_gpa=71.7,
        poisson=0.33,
        density_kg_m3=2810.0,
        yield_strength_mpa=503.0,
        contact_limit_mpa=480.0,
        friction_coeff=0.12,
        notes="Ligero y resistente para robótica / actuadores móviles.",
    ),
    "alu_6061": MaterialSpec(
        id="alu_6061",
        name="Aluminio 6061-T6",
        young_modulus_gpa=68.9,
        poisson=0.33,
        density_kg_m3=2700.0,
        yield_strength_mpa=276.0,
        contact_limit_mpa=300.0,
        friction_coeff=0.14,
        notes="Prototipos mecanizados CNC de baja/media carga.",
    ),
    "nylon_pa12": MaterialSpec(
        id="nylon_pa12",
        name="Nylon PA12 / Delrin (POM)",
        young_modulus_gpa=2.8,
        poisson=0.39,
        density_kg_m3=1140.0,
        yield_strength_mpa=65.0,
        contact_limit_mpa=75.0,
        friction_coeff=0.18,
        notes="Polímero de ingeniería autolubricado y silencioso.",
    ),
    "petg_fdm": MaterialSpec(
        id="petg_fdm",
        name="PETG / PLA+ (Impresión 3D)",
        young_modulus_gpa=2.1,
        poisson=0.38,
        density_kg_m3=1270.0,
        yield_strength_mpa=45.0,
        contact_limit_mpa=50.0,
        friction_coeff=0.24,
        notes="Prototipos FDM (valores conservadores entre capas).",
    ),
}


def _reduced_modulus_mpa(m1: MaterialSpec, m2: MaterialSpec) -> float:
    e1 = m1.young_modulus_gpa * 1000.0
    e2 = m2.young_modulus_gpa * 1000.0
    return 1.0 / (((1.0 - m1.poisson ** 2) / e1) + ((1.0 - m2.poisson ** 2) / e2))


def _status_from_fs(fs: float, target_ok: float = 1.5, target_warn: float = 1.0) -> str:
    if fs >= target_ok:
        return "ok"
    if fs >= target_warn:
        return "warn"
    return "fail"


def _solve_ring_pin_loads(dims: CycloidalDimensions, torque_per_disc_nm: float) -> tuple[list[float], list[float], float, float, float]:
    """
    Distribución exacta de carga entre los Z pines de la corona (modelo Malhotra / Shin & Kwon).
    Devuelve: (fuerzas_N, brazos_mm, angulo_presion_max_deg, f_ecc_x_N, f_ecc_y_N)
    """
    Z = dims.pins_Z
    N = dims.lobes_N
    Rp = dims.pitch_radius_Rp_mm
    k1 = dims.k1_factor
    t_mm = torque_per_disc_nm * 1000.0  # N·mm

    # Para cada pin k, evaluamos ángulo de contacto y brazo de palanca respecto al centro del disco
    # (tomando la fase de mayor carga en θ=0).
    psi = np.linspace(0.0, 2.0 * math.pi, Z, endpoint=False)
    # Normal unitaria del contacto pin->disco usando la derivada exacta de la epitrocoide:
    # dx/dt = -Rp*(sin(t) - K1*sin(Zt)), dy/dt = -Rp*(cos(t) - K1*cos(Zt))
    tx = -(np.sin(psi) - k1 * np.sin(Z * psi))
    ty = -(np.cos(psi) - k1 * np.cos(Z * psi))
    tlen = np.hypot(tx, ty)
    tx /= np.maximum(tlen, 1e-12)
    ty /= np.maximum(tlen, 1e-12)
    # Normal hacia adentro (empujando desde el pin hacia el disco)
    nx = -ty
    ny = tx

    # Vector desde el centro del disco (+e, 0) hasta el punto de contacto sobre la corona
    rx = Rp * np.cos(psi) - dims.eccentricity_e_mm
    ry = -Rp * np.sin(psi)

    # Brazo de momento l_k = r x n (en mm). Solo los pines con l_k > 0 transmiten par en ese sentido.
    arms = np.abs(rx * ny - ry * nx)
    active = (rx * ny - ry * nx) > 0
    l_pos = np.where(active, arms, 0.0)

    denom = float(np.sum(l_pos * l_pos))
    if denom > 1e-9 and t_mm > 0:
        c = t_mm / denom
        forces = c * l_pos
    else:
        forces = np.zeros(Z)

    # Vector resultante sobre el rodamiento excéntrico por acción de pines de corona
    fx_res = float(np.sum(forces * nx))
    fy_res = float(np.sum(forces * ny))

    # Ángulo de presión aproximado para epitrocoide: atan(sin(N*psi) / (1/K1 - cos(N*psi)))
    pressure_angles = np.degrees(np.abs(np.arctan2(np.sin(N * psi), (1.0 / k1) - np.cos(N * psi))))
    alpha_max = float(np.max(pressure_angles))

    return (
        [round(float(v), 2) for v in forces],
        [round(float(v), 3) for v in l_pos],
        round(alpha_max, 2),
        fx_res,
        fy_res,
    )


def _solve_output_pin_loads(dims: CycloidalDimensions, torque_per_disc_nm: float) -> tuple[list[float], float]:
    """Distribución senoidal de carga en la mitad activa de los pines de salida."""
    n_out = dims.output_pin_count
    r_out = dims.output_pitch_radius_mm
    t_mm = torque_per_disc_nm * 1000.0
    if t_mm <= 0 or r_out <= 0:
        return [0.0] * n_out, 0.0

    ang = np.linspace(0.0, 2.0 * math.pi, n_out, endpoint=False)
    # Componente tangencial activa (sin > 0 -> mitad de pines cargados)
    s = np.maximum(0.0, np.sin(ang))
    denom = float(np.sum(s * s)) * r_out
    if denom <= 1e-9:
        # Si n_out == 2 y cae en ángulos 0/pi, usar distribución uniforme
        f_each = t_mm / (max(1, n_out // 2) * r_out)
        return [round(float(f_each if i == 0 else 0.0), 2) for i in range(n_out)], float(f_each)
    f_max = t_mm / denom
    forces = f_max * s
    return [round(float(v), 2) for v in forces], float(np.max(forces))


def _disc_min_curvature_radius_at_contact(dims: CycloidalDimensions, k_index: int) -> float:
    """Radio de curvatura local aproximado de la epitrocoide en la zona de contacto cargada."""
    # Usamos un promedio conservador entre la curvatura mínima convexa y la del flanco medio.
    Z = dims.pins_Z
    Rp = dims.pitch_radius_Rp_mm
    k1 = dims.k1_factor
    psi = (2.0 * math.pi * k_index) / Z
    xp = -Rp * (math.sin(psi) - k1 * math.sin(Z * psi))
    yp = -Rp * (math.cos(psi) - k1 * math.cos(Z * psi))
    xpp = -Rp * (math.cos(psi) - k1 * Z * math.cos(Z * psi))
    ypp = Rp * (math.sin(psi) - k1 * Z * math.sin(Z * psi))
    cross = abs(xp * ypp - yp * xpp)
    speed = math.hypot(xp, yp)
    rho_base = (speed ** 3) / max(cross, 1e-9)
    # Limitar al radio efectivo razonable de perfil
    return max(dims.min_curvature_radius_mm * 0.85, min(Rp * 2.5, rho_base))


def run_simulation(
    params: CycloidalInput,
    *,
    input_rpm: float | None = None,
    input_torque_nm: float | None = None,
    disc_material_id: str = "steel_4140",
    pin_material_id: str = "steel_52100",
    shaft_material_id: str = "steel_4140",
    target_fs: float = 1.5,
) -> dict[str, Any]:
    """Ejecuta simulación analítica completa de resistencia, contacto, fatiga, dinámica y térmica."""
    # Aplicar velocidad/torque de simulación sobre la geometría actual
    sim_rpm = float(params.input_rpm if input_rpm is None else input_rpm)
    sim_torque = float(params.input_torque_nm if input_torque_nm is None else input_torque_nm)
    updated_params = CycloidalInput.from_dict({
        **params.to_dict(),
        "input_rpm": max(0.0, sim_rpm),
        "input_torque_nm": max(0.0, sim_torque),
    })
    dims = calculate_dimensions(updated_params)

    mat_disc = MATERIALS.get(disc_material_id, MATERIALS["steel_4140"])
    mat_pin = MATERIALS.get(pin_material_id, MATERIALS["steel_52100"])
    mat_shaft = MATERIALS.get(shaft_material_id, MATERIALS["steel_4140"])

    # ---- Cinemática y potencia ----
    i_eff = dims.effective_ratio
    omega_in = sim_rpm * 2.0 * math.pi / 60.0
    omega_out = omega_in / i_eff if i_eff > 0 else 0.0
    out_rpm = sim_rpm / i_eff if i_eff > 0 else 0.0
    p_in_w = sim_torque * omega_in

    # Eficiencia mecánica estimada (basada en fricción del material, N y carga de salida)
    mu_mesh = 0.5 * (mat_disc.friction_coeff + mat_pin.friction_coeff)
    # Aproximación conservadora de eficiencia de etapa cicloidal (típicamente 82%–94% con acero/rodillos)
    loss_factor = min(0.45, mu_mesh * (1.2 + 0.035 * i_eff) * (1.0 + 0.12 * dims.k1_factor))
    eta = max(0.50, min(0.96, 1.0 - loss_factor))
    t_out_nm = sim_torque * i_eff * eta
    p_out_w = p_in_w * eta
    p_loss_w = p_in_w - p_out_w

    # Par por disco (en 2 discos asumimos factor de reparto real ~0.55 para contemplar holguras)
    share_factor = 1.0 if dims.disc_count == 1 else 0.55
    t_per_disc_nm = t_out_nm * share_factor

    # ---- Distribución de fuerzas ----
    ring_forces, ring_arms, alpha_max_deg, fx_ring, fy_ring = _solve_ring_pin_loads(dims, t_per_disc_nm)
    out_forces, f_out_max = _solve_output_pin_loads(dims, t_per_disc_nm)
    f_ring_max = max(ring_forces) if ring_forces else 0.0
    k_max = int(np.argmax(ring_forces)) if ring_forces else 0

    # Fuerza radial resultante en cada rodamiento excéntrico
    f_out_tot = float(sum(out_forces))
    f_ecc_radial = math.hypot(fx_ring, fy_ring + f_out_tot * 0.45)

    # ---- Esfuerzos de contacto Hertziano ----
    e_star_disc_pin = _reduced_modulus_mpa(mat_disc, mat_pin)
    b_mm = max(0.5, dims.disc_thickness_mm)

    # 1) Corona / Disco (contacto lineal cilindro-epitrocoide)
    rho_contact = _disc_min_curvature_radius_at_contact(dims, k_max)
    r_pin_c = max(0.25, dims.pin_radius_Rr_mm)
    r_star_ring = 1.0 / ((1.0 / r_pin_c) + (1.0 / max(1.0, rho_contact)))
    if f_ring_max > 0:
        sigma_h_ring = math.sqrt((f_ring_max * e_star_disc_pin) / (math.pi * b_mm * r_star_ring))
    else:
        sigma_h_ring = 0.0
    h_lim_ring = min(mat_disc.contact_limit_mpa, mat_pin.contact_limit_mpa)
    fs_h_ring = (h_lim_ring / sigma_h_ring) if sigma_h_ring > 1e-6 else 99.9

    # 2) Pin de salida / Barreno del disco (contacto interno conforme cilindro en cavidad)
    r_op = max(0.5, dims.output_pin_diameter_mm * 0.5)
    r_hole = max(r_op + 0.05, dims.output_hole_diameter_mm * 0.5)
    r_star_out = 1.0 / max(1e-4, (1.0 / r_op) - (1.0 / r_hole))
    if f_out_max > 0:
        sigma_h_out = math.sqrt((f_out_max * e_star_disc_pin) / (math.pi * b_mm * r_star_out))
    else:
        sigma_h_out = 0.0
    h_lim_out = min(mat_disc.contact_limit_mpa, mat_pin.contact_limit_mpa)
    fs_h_out = (h_lim_out / sigma_h_out) if sigma_h_out > 1e-6 else 99.9

    # ---- Flexión y cortante en pines (Von Mises) ----
    # Pin de corona (apoyado entre pared trasera y cavidad)
    d_r = max(0.5, dims.pin_diameter_Dr_mm)
    l_pin_ring = max(1.0, dims.disc_stack_width_mm + dims.axial_clearance_mm)
    m_ring = f_ring_max * (l_pin_ring / 6.0)
    sig_b_ring = (32.0 * m_ring) / (math.pi * d_r ** 3)
    tau_ring = (4.0 * f_ring_max) / (3.0 * math.pi * (d_r * 0.5) ** 2)
    vm_pin_ring = math.sqrt(sig_b_ring ** 2 + 3.0 * tau_ring ** 2)
    fs_pin_ring = (mat_pin.yield_strength_mpa / vm_pin_ring) if vm_pin_ring > 1e-6 else 99.9

    # Pin de salida (voladizo desde el plato de salida hacia el centro del stack de discos)
    d_o = max(0.5, dims.output_pin_diameter_mm)
    l_arm_out = dims.axial_clearance_mm + dims.disc_stack_width_mm * 0.5
    m_out = f_out_max * l_arm_out
    sig_b_out = (32.0 * m_out) / (math.pi * d_o ** 3)
    tau_out_pin = (4.0 * f_out_max) / (3.0 * math.pi * (d_o * 0.5) ** 2)
    vm_pin_out = math.sqrt(sig_b_out ** 2 + 3.0 * tau_out_pin ** 2)
    fs_pin_out = (mat_pin.yield_strength_mpa / vm_pin_out) if vm_pin_out > 1e-6 else 99.9

    # Deflexión elástica del pin de salida (mm)
    e_pin_mpa = mat_pin.young_modulus_gpa * 1000.0
    i_pin_out = (math.pi * d_o ** 4) / 64.0
    defl_pin_out_mm = (f_out_max * l_arm_out ** 3) / (3.0 * e_pin_mpa * i_pin_out) if f_out_max > 0 else 0.0

    # ---- Torsión en ejes de entrada y salida ----
    d_in = max(1.0, dims.input_shaft_diameter_mm)
    tau_sh_in = (16.0 * sim_torque * 1000.0) / (math.pi * d_in ** 3)
    vm_sh_in = math.sqrt(3.0) * tau_sh_in
    fs_sh_in = (mat_shaft.yield_strength_mpa / vm_sh_in) if vm_sh_in > 1e-6 else 99.9

    d_out_sh = max(1.0, dims.output_shaft_diameter_mm)
    tau_sh_out = (16.0 * t_out_nm * 1000.0) / (math.pi * d_out_sh ** 3)
    vm_sh_out = math.sqrt(3.0) * tau_sh_out
    fs_sh_out = (mat_shaft.yield_strength_mpa / vm_sh_out) if vm_sh_out > 1e-6 else 99.9

    # ---- Pared mínima del disco (cortante / aplastamiento en sección más delgada) ----
    min_web = max(0.05, min(dims.output_web_to_web_mm, dims.output_web_to_center_mm, dims.output_web_to_valley_mm))
    area_web = max(0.1, min_web * b_mm)
    sig_web = f_out_max / area_web
    if min(dims.output_web_to_web_mm, dims.output_web_to_center_mm, dims.output_web_to_valley_mm) <= 0:
        fs_web = 0.0
    else:
        fs_web = (mat_disc.yield_strength_mpa / sig_web) if sig_web > 1e-6 else 99.9

    # ---- Espesor del plato de salida (aplastamiento en alojamiento del pin) ----
    carrier_area = max(0.1, dims.output_carrier_thickness_mm * d_o)
    sig_carrier_brg = f_out_max / carrier_area
    fs_carrier = (mat_disc.yield_strength_mpa / sig_carrier_brg) if sig_carrier_brg > 1e-6 else 99.9

    # ---- Vida del rodamiento excéntrico L10h (ISO 281, estimación conservadora para agujas/rodillos) ----
    d_brg_id = max(4.0, dims.eccentric_bearing_id_mm)
    d_brg_od = max(d_brg_id + 2.0, dims.eccentric_bearing_od_mm)
    dw_est = max(1.5, 0.35 * (d_brg_od - d_brg_id))  # diámetro rodillo/aguja estimado
    dm_est = 0.5 * (d_brg_id + d_brg_od)
    # Estimación empírica conservadora de capacidad dinámica básica C (N) para rodamiento de rodillos/agujas
    z_rollers = max(6.0, math.pi * dm_est / max(1.8, dw_est * 1.15))
    c_dyn_n = 52.0 * (b_mm ** 0.78) * (z_rollers ** 0.75) * (dw_est ** 1.07)
    n_rel_rpm = max(1.0, sim_rpm * (1.0 + 1.0 / max(1, dims.lobes_N)))
    if f_ecc_radial > 1.0:
        l10h_raw = (1e6 / (60.0 * n_rel_rpm)) * ((c_dyn_n / f_ecc_radial) ** (10.0 / 3.0))
        l10h = min(1_000_000.0, l10h_raw)
    else:
        l10h = 1_000_000.0

    # ---- Dinámica, desbalanceo y desgaste ----
    vol_disc_m3 = (dims.disc_net_area_mm2 * 1e-6) * (dims.disc_thickness_mm * 1e-3)
    m_disc_kg = vol_disc_m3 * mat_disc.density_kg_m3
    f_centrifugal_1 = m_disc_kg * (dims.eccentricity_e_mm * 1e-3) * (omega_in ** 2)
    f_unbalance_n = f_centrifugal_1 if dims.disc_count == 1 else 0.0
    # Momento de cabeceo axial si son 2 discos (N·m)
    m_rocking_nm = (
        f_centrifugal_1 * ((dims.disc_thickness_mm + dims.disc_spacing_mm) * 1e-3)
        if dims.disc_count == 2
        else 0.0
    )
    v_slide_out_ms = (dims.eccentricity_e_mm * 1e-3) * omega_in
    v_pitch_ring_ms = (dims.pitch_radius_Rp_mm * 1e-3) * omega_out
    f_mesh_hz = (sim_rpm / 60.0) * dims.lobes_N
    # Presión media * velocidad (PV) en contacto pin de salida / barreno (MPa·m/s)
    p_avg_out = f_out_max / max(0.1, d_o * b_mm)
    pv_out = p_avg_out * v_slide_out_ms

    # ---- Tabla de verificaciones (Checks) ----
    checks = [
        {
            "id": "hertz_ring",
            "label": "Contacto Hertziano — Corona / Disco",
            "stress": round(sigma_h_ring, 1),
            "limit": round(h_lim_ring, 1),
            "unit": "MPa",
            "fs": round(fs_h_ring, 2),
            "status": _status_from_fs(fs_h_ring, target_fs, 1.0),
        },
        {
            "id": "hertz_out",
            "label": "Contacto Hertziano — Pin salida / Barreno",
            "stress": round(sigma_h_out, 1),
            "limit": round(h_lim_out, 1),
            "unit": "MPa",
            "fs": round(fs_h_out, 2),
            "status": _status_from_fs(fs_h_out, target_fs, 1.0),
        },
        {
            "id": "pin_ring",
            "label": "Flexión + cortante — Pines de corona",
            "stress": round(vm_pin_ring, 1),
            "limit": round(mat_pin.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_pin_ring, 2),
            "status": _status_from_fs(fs_pin_ring, target_fs, 1.0),
        },
        {
            "id": "pin_out",
            "label": "Flexión + cortante — Pines de salida",
            "stress": round(vm_pin_out, 1),
            "limit": round(mat_pin.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_pin_out, 2),
            "status": _status_from_fs(fs_pin_out, target_fs, 1.0),
        },
        {
            "id": "shaft_in",
            "label": "Torsión Von Mises — Eje de entrada",
            "stress": round(vm_sh_in, 1),
            "limit": round(mat_shaft.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_sh_in, 2),
            "status": _status_from_fs(fs_sh_in, target_fs, 1.0),
        },
        {
            "id": "shaft_out",
            "label": "Torsión Von Mises — Eje de salida",
            "stress": round(vm_sh_out, 1),
            "limit": round(mat_shaft.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_sh_out, 2),
            "status": _status_from_fs(fs_sh_out, target_fs, 1.0),
        },
        {
            "id": "disc_web",
            "label": "Pared crítica entre barrenos del disco",
            "stress": round(sig_web, 1),
            "limit": round(mat_disc.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_web, 2),
            "status": _status_from_fs(fs_web, target_fs, 1.0),
        },
        {
            "id": "carrier_brg",
            "label": "Aplastamiento en plato de salida",
            "stress": round(sig_carrier_brg, 1),
            "limit": round(mat_disc.yield_strength_mpa, 1),
            "unit": "MPa",
            "fs": round(fs_carrier, 2),
            "status": _status_from_fs(fs_carrier, target_fs, 1.0),
        },
    ]

    worst_check = min(checks, key=lambda c: c["fs"])
    min_fs = worst_check["fs"]

    geom_errors = dims.has_errors
    if geom_errors or min_fs < 1.0:
        verdict = "fail"
        verdict_label = "NO RESISTE / FALLA"
    elif min_fs < target_fs or l10h < 1000.0 or alpha_max_deg > 50.0:
        verdict = "warn"
        verdict_label = "PRECAUCIÓN (Margen justo)"
    else:
        verdict = "ok"
        verdict_label = "DISEÑO APROBADO"

    # ---- Recomendaciones automáticas inteligentes ----
    recs: list[str] = []
    if geom_errors:
        recs.append("Corrige primero los errores geométricos en Diagnósticos (socavado o interferencias).")
    if sim_torque <= 0:
        recs.append("Ingresa un par de entrada mayor a 0 N·m para evaluar esfuerzos reales.")
    if fs_h_ring < target_fs:
        recs.append(f"Contacto en corona crítico (FS={fs_h_ring:.2f}): aumenta el espesor del disco (t), el radio rodillo (Rr) o usa acero endurecido 52100.")
    if fs_h_out < target_fs:
        recs.append(f"Contacto en salida crítico (FS={fs_h_out:.2f}): aumenta Ø pin de salida, número de pines o espesor del disco.")
    if fs_pin_out < target_fs:
        recs.append(f"Pines de salida débiles a flexión (FS={fs_pin_out:.2f}): aumenta Ø pin de salida o reduce la holgura axial / separación entre discos.")
    if fs_pin_ring < target_fs:
        recs.append(f"Pines de corona con baja resistencia (FS={fs_pin_ring:.2f}): incrementa Rr o usa material de mayor fluencia.")
    if fs_sh_out < target_fs:
        recs.append(f"Eje de salida insuficiente (FS={fs_sh_out:.2f}): aumenta Ø Eje salida.")
    if fs_sh_in < target_fs:
        recs.append(f"Eje de entrada insuficiente (FS={fs_sh_in:.2f}): aumenta Ø Eje entrada.")
    if fs_web < target_fs:
        recs.append(f"Pared del disco delgada ({min_web:.2f} mm, FS={fs_web:.2f}): reduce pines de salida o Ø pin, o ajusta Rsal.")
    if fs_carrier < target_fs:
        recs.append(f"Plato de salida delgado ({dims.output_carrier_thickness_mm:.1f} mm, FS={fs_carrier:.2f}): aumenta 'Espesor plato salida'.")
    if defl_pin_out_mm > max(0.02, dims.profile_clearance_mm * 0.5) and sim_torque > 0:
        recs.append(f"Deflexión del pin de salida ({defl_pin_out_mm:.4f} mm) elevada respecto a la holgura radial ({dims.profile_clearance_mm:.2f} mm).")
    if dims.disc_count == 1 and f_unbalance_n > 25.0:
        recs.append(f"Con 1 disco hay {f_unbalance_n:.1f} N de fuerza centrífuga desbalanceada; cambia a 2 discos (180°) para eliminarla.")
    if l10h < 2000.0 and sim_torque > 0:
        recs.append(f"Vida estimada del rodamiento excéntrico baja ({l10h:.0f} h): aumenta Ø rodamiento excéntrico o espesor del disco.")
    if alpha_max_deg > 50.0:
        recs.append(f"Ángulo de presión máximo alto ({alpha_max_deg:.1f}° > 50°): reduce K1 para bajar carga radial y fricción.")
    if not recs:
        recs.append("Excelente margen estructural y cinemático para las condiciones de velocidad y torque ingresadas.")

    return {
        "ok": True,
        "verdict": verdict,
        "verdict_label": verdict_label,
        "min_fs": round(min_fs, 2),
        "target_fs": target_fs,
        "bottleneck": worst_check["label"],
        "inputs": {
            "input_rpm": round(sim_rpm, 1),
            "input_torque_nm": round(sim_torque, 3),
            "output_mode": dims.output_mode,
            "effective_ratio": i_eff,
            "disc_material": mat_disc.to_dict(),
            "pin_material": mat_pin.to_dict(),
            "shaft_material": mat_shaft.to_dict(),
        },
        "power": {
            "power_in_w": round(p_in_w, 2),
            "power_out_w": round(p_out_w, 2),
            "power_loss_w": round(p_loss_w, 2),
            "efficiency_pct": round(eta * 100.0, 1),
            "output_rpm": round(out_rpm, 2),
            "output_torque_nm": round(t_out_nm, 2),
            "torque_per_disc_nm": round(t_per_disc_nm, 2),
        },
        "forces": {
            "f_ring_max_n": round(f_ring_max, 1),
            "f_out_max_n": round(f_out_max, 1),
            "f_ecc_radial_n": round(f_ecc_radial, 1),
            "ring_forces": ring_forces,
            "out_forces": out_forces,
            "pressure_angle_max_deg": alpha_max_deg,
            "bearing_c_est_n": round(c_dyn_n, 0),
            "bearing_l10h": round(l10h, 0),
            "defl_pin_out_mm": round(defl_pin_out_mm, 5),
        },
        "dynamics": {
            "disc_mass_g": round(m_disc_kg * 1000.0, 1),
            "unbalance_force_n": round(f_unbalance_n, 2),
            "rocking_moment_nm": round(m_rocking_nm, 3),
            "slide_vel_out_ms": round(v_slide_out_ms, 3),
            "pitch_vel_ring_ms": round(v_pitch_ring_ms, 3),
            "mesh_freq_hz": round(f_mesh_hz, 1),
            "pv_out_mpa_ms": round(pv_out, 2),
        },
        "checks": checks,
        "recommendations": recs,
    }

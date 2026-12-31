from __future__ import annotations

import math
import numpy as np

from .models import CycloidalDimensions, CycloidalInput, Diagnostic


def _min_convex_curvature_radius(Rp: float, Z: int, k1: float) -> float:
    """
    Calcula el radio mínimo de curvatura convexa de la epitrocoide base
    (usado para detectar socavado / auto-intersección cuando Rr_eff >= rho_min).

    Ecuación analítica exacta para epitrocoide de Z pines y factor K1:
        rho(t) = Rp * (1 - 2*K1*cos(N*t) + K1^2)^(3/2) / (1 + K1^2*Z - K1*(Z+1)*cos(N*t))
    donde el lóbulo (parte convexa hacia afuera) ocurre alrededor de cos(N*t) = -1,
    y los puntos de inflexión/mínimo de radio convexo se obtienen muestreando densamente un periodo.
    """
    N = Z - 1
    theta = np.linspace(0.0, math.pi, 1024)
    c = np.cos(theta)
    s_term = 1.0 - 2.0 * k1 * c + k1 * k1
    denom = 1.0 + (k1 * k1) * Z - k1 * (Z + 1.0) * c

    # Solo nos interesa donde la curva es convexa hacia afuera (denom > 0)
    # y donde el offset hacia adentro puede formar un lazo.
    # Verificamos por evaluación numérica exacta con el mismo signo de normal que el perfil.
    # Normal unitaria (hacia afuera en el valle, hacia afuera en el lóbulo).
    t = theta / N
    x0_p = -Rp * (np.sin(t) - k1 * np.sin(Z * t))
    y0_p = -Rp * (np.cos(t) - k1 * np.cos(Z * t))
    x0_pp = -Rp * (np.cos(t) - k1 * Z * np.cos(Z * t))
    y0_pp = Rp * (np.sin(t) - k1 * Z * np.sin(Z * t))
    cross = x0_p * y0_pp - y0_p * x0_pp
    speed_sq = x0_p * x0_p + y0_p * y0_p

    # En nuestra parametrización horaria, cross < 0 corresponde a curvatura convexa (lóbulo)
    # donde el offset interior resta radio y puede generar cúspides.
    # Usamos abs(denom) en regiones convexas (cross < 0).
    convex_mask = cross < -1e-9
    if not np.any(convex_mask):
        return float("inf")
    rho = (speed_sq[convex_mask] ** 1.5) / (-cross[convex_mask])
    return float(np.min(rho))


def _estimate_disc_area(pts: np.ndarray, hole_count: int, hole_diameter: float, center_bore_d: float) -> float:
    """Área neta aproximada del disco cicloidal (shoelace menos barrenos y centro)."""
    x = pts[:, 0]
    y = pts[:, 1]
    outer_area = 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))
    holes_area = hole_count * math.pi * (hole_diameter * 0.5) ** 2
    center_area = math.pi * (center_bore_d * 0.5) ** 2
    return max(0.0, outer_area - holes_area - center_area)


def calculate_dimensions(params: CycloidalInput) -> CycloidalDimensions:
    if params.reduction_ratio < 2:
        raise ValueError("La relación de reducción (i) debe ser >= 2.")
    if params.pitch_radius_Rp_mm <= 0:
        raise ValueError("El radio primitivo Rp debe ser > 0.")
    if not (0.05 < params.k1_factor < 0.99):
        raise ValueError("El factor K1 debe cumplir 0.05 < K1 < 0.99.")
    if params.profile_clearance_mm < 0:
        raise ValueError("La holgura de perfil no puede ser negativa.")
    if params.output_pin_count < 2:
        raise ValueError("El número de pines de salida debe ser >= 2.")
    if params.disc_count not in (1, 2):
        raise ValueError("La cantidad de discos debe ser 1 o 2.")
    if params.disc_thickness_mm <= 0:
        raise ValueError("El espesor del disco debe ser > 0.")
    if params.output_carrier_thickness_mm <= 0:
        raise ValueError("El espesor del plato de salida debe ser > 0.")

    N = int(params.reduction_ratio)
    Z = N + 1
    Rp = float(params.pitch_radius_Rp_mm)
    k1 = float(params.k1_factor)
    c_prof = float(params.profile_clearance_mm)
    e = (k1 * Rp) / Z

    # Separación cordal entre centros de pines adyacentes de la corona
    pin_chord_pitch = 2.0 * Rp * math.sin(math.pi / Z)
    suggested_Rr = round(0.5 * params.roller_to_pitch_ratio_f * pin_chord_pitch, 3)

    auto_Rr = params.pin_radius_Rr_mm is None
    Rr = suggested_Rr if auto_Rr else float(params.pin_radius_Rr_mm)  # type: ignore[arg-type]
    if Rr <= 0:
        raise ValueError("El radio del rodillo Rr debe ser > 0.")

    Dr = 2.0 * Rr
    pin_clearance = pin_chord_pitch - Dr
    Rr_eff = Rr + c_prof

    # Radios teóricos del disco (valle y cresta de lóbulo) y envolvente
    disc_valley = Rp - e - Rr_eff
    disc_lobe = Rp + e - Rr_eff
    outer_env = Rp + Rr
    housing_inner = outer_env + max(0.5, c_prof * 2.0)
    housing_outer = housing_inner + params.housing_wall_mm

    # Curvatura mínima para control de socavado (undercut)
    rho_min = _min_convex_curvature_radius(Rp, Z, k1)
    undercut_margin = rho_min - Rr_eff
    undercut_risk = undercut_margin <= 0.0

    # Geometría de pines y barrenos de salida
    d_out_pin = float(params.output_pin_diameter_mm)
    n_out = int(params.output_pin_count)
    # Holgura radial c aplicada a ambos lados -> +2*c en diámetro
    d_hole = d_out_pin + 2.0 * e + 2.0 * c_prof

    # Radio sugerido centrado entre rodamiento excéntrico y valle del disco
    bearing_od = float(params.eccentric_bearing_od_mm)
    suggested_r_out = round(0.5 * ((bearing_od * 0.5) + max(bearing_od * 0.5 + 10.0, disc_valley)), 2)
    auto_r_out = params.output_pitch_radius_mm is None
    r_out = suggested_r_out if auto_r_out else float(params.output_pitch_radius_mm)  # type: ignore[arg-type]

    # Espesores de pared críticos en el disco
    out_chord = 2.0 * r_out * math.sin(math.pi / n_out)
    web_to_web = out_chord - d_hole
    web_to_center = (r_out - d_hole * 0.5) - (bearing_od * 0.5)
    web_to_valley = disc_valley - (r_out + d_hole * 0.5)

    # Dimensiones axiales (para vista lateral / corte A-A y vista isométrica 3D)
    disc_count = int(params.disc_count)
    disc_t = float(params.disc_thickness_mm)
    disc_spacing = float(params.disc_spacing_mm) if disc_count == 2 else 0.0
    disc_stack = disc_count * disc_t + (disc_spacing if disc_count == 2 else 0.0)
    axial_clr = float(params.axial_clearance_mm)
    carrier_t = float(params.output_carrier_thickness_mm)
    flange_t = float(params.flange_thickness_mm)
    rear_t = float(params.rear_wall_thickness_mm)
    # Secuencia axial real: pared trasera | holgura | discos | holgura | plato salida | holgura | tapa frontal
    total_housing_width = rear_t + axial_clr + disc_stack + axial_clr + carrier_t + axial_clr + flange_t

    # Diámetro interior del rodamiento excéntrico (= diámetro exterior de la leva excéntrica)
    r_sh_in = float(params.input_shaft_diameter_mm) * 0.5
    r_brg_od = bearing_od * 0.5
    r_cam_min = r_sh_in + e + 0.8
    r_brg_id = min(r_brg_od - 1.5, max(r_cam_min, r_sh_in + e + 0.25 * max(0.0, r_brg_od - r_sh_in - e)))
    eccentric_bearing_id = max(r_sh_in * 2.0 + 0.2, r_brg_id * 2.0)

    # Cinemática y estimación de cargas según el arreglo mecánico
    output_mode = "housing" if str(params.output_mode).strip().lower() == "housing" else "shaft"
    effective_ratio = Z if output_mode == "housing" else N
    output_direction = "Mismo sentido (+)" if output_mode == "housing" else "Sentido opuesto (-)"
    input_rpm = float(params.input_rpm)
    output_rpm = input_rpm / effective_ratio
    input_torque = float(params.input_torque_nm)
    # Estimación conservadora con eficiencia mecánica ~90% (1 etapa)
    output_torque = input_torque * effective_ratio * 0.90 if input_torque > 0 else 0.0
    # Fuerza máxima aproximada en pines de salida (distribución senoidal: ~0.4 * n_out cargados)
    if output_torque > 0 and r_out > 0:
        est_pin_force = (4.0 * output_torque * 1000.0) / (n_out * disc_count * r_out)
    else:
        est_pin_force = 0.0

    # Diagnósticos de ingeniería
    diagnostics: list[Diagnostic] = []
    warnings: list[str] = []

    def add_diag(level: str, code: str, msg: str) -> None:
        diagnostics.append(Diagnostic(level=level, code=code, message=msg))  # type: ignore[arg-type]
        if level in ("warning", "error"):
            warnings.append(msg)

    if disc_valley <= 0:
        add_diag("error", "VALLEY_NEG", "El radio de valle del disco es <= 0; revisa Rp, K1 y Rr.")
    if undercut_risk:
        add_diag(
            "error",
            "UNDERCUT",
            f"Socavado detectado: Rr_eff ({Rr_eff:.2f} mm) >= radio mínimo de curvatura ({rho_min:.2f} mm).",
        )
    elif undercut_margin < 0.8:
        add_diag(
            "warning",
            "UNDERCUT_NEAR",
            f"Margen contra socavado muy bajo ({undercut_margin:.2f} mm). Considera reducir K1 o Rr.",
        )

    if k1 > 0.85:
        add_diag("warning", "K1_HIGH", f"K1={k1:.2f} es alto (>0.85): lóbulos muy puntiagudos y mayor esfuerzo de contacto.")
    elif k1 < 0.30:
        add_diag("warning", "K1_LOW", f"K1={k1:.2f} es bajo (<0.30): disco muy circular, menor aprovechamiento de engrane.")

    if pin_clearance <= 0:
        add_diag("error", "PIN_OVERLAP", f"Los pines de la corona se traslapan (holgura={pin_clearance:.2f} mm).")
    elif pin_clearance < params.min_pin_clearance_mm:
        add_diag(
            "warning",
            "PIN_CLEARANCE",
            f"Holgura entre pines ({pin_clearance:.2f} mm) menor al mínimo ({params.min_pin_clearance_mm:.2f} mm).",
        )

    rr_min_typ = Rp / (1.5 * Z)
    rr_max_typ = Rp / Z
    if Rr < rr_min_typ or Rr > rr_max_typ:
        add_diag(
            "info",
            "RR_RANGE",
            f"Rr={Rr:.2f} mm está fuera del rango típico [{rr_min_typ:.2f}, {rr_max_typ:.2f}] mm.",
        )

    if web_to_web < 0:
        add_diag("error", "OUT_OVERLAP", f"Los barrenos de salida se interceptan entre sí ({web_to_web:.2f} mm).")
    elif web_to_web < params.min_wall_thickness_mm:
        add_diag(
            "warning",
            "OUT_WEB",
            f"Pared entre barrenos de salida delgada ({web_to_web:.2f} mm < {params.min_wall_thickness_mm:.2f} mm).",
        )

    if web_to_center < 0:
        add_diag(
            "error",
            "CENTER_INTERF",
            f"Los barrenos de salida interfieren con el rodamiento excéntrico ({web_to_center:.2f} mm).",
        )
    elif web_to_center < params.min_wall_thickness_mm:
        add_diag(
            "warning",
            "CENTER_WEB",
            f"Pared entre barreno de salida y rodamiento excéntrico delgada ({web_to_center:.2f} mm).",
        )

    if web_to_valley < 0:
        add_diag(
            "error",
            "VALLEY_INTERF",
            f"Los barrenos de salida invaden el valle del disco ({web_to_valley:.2f} mm).",
        )
    elif web_to_valley < params.min_wall_thickness_mm:
        add_diag(
            "warning",
            "VALLEY_WEB",
            f"Pared entre barreno de salida y valle del disco delgada ({web_to_valley:.2f} mm).",
        )

    if params.input_shaft_diameter_mm + 2.0 * e >= bearing_od:
        add_diag(
            "error",
            "ECCENTRIC_FIT",
            f"El eje de entrada + 2·e ({params.input_shaft_diameter_mm + 2.0 * e:.2f} mm) no cabe dentro del rodamiento excéntrico (Ø{bearing_od:.1f} mm).",
        )

    if params.output_shaft_diameter_mm >= 2.0 * (r_out - d_out_pin * 0.5) - 2.0:
        add_diag(
            "warning",
            "OUT_SHAFT_LARGE",
            "El diámetro del eje de salida es muy cercano al círculo de pines de salida.",
        )

    if disc_count == 2:
        phase_deg = 180.0 / N
        n_parity = "par" if N % 2 == 0 else "impar"
        z_parity = "impar" if Z % 2 == 1 else "par"
        extra_note = (
            " N es par y Z es impar: al girar el Disco 2 ±180°/N, corta sus barrenos de salida en el marco de los pines (no concéntricos con el Disco 1)."
            if N % 2 == 0
            else " N es impar y Z es par: 180° también coincide con un paso medio de lóbulo."
        )
        add_diag(
            "info",
            "DUAL_DISC_PHASE",
            (
                f"Doble disco (N={N} {n_parity}, Z={Z} {z_parity}): Disco 2 desplazado 180° excéntrico "
                f"(2·e={2.0 * e:.3f} mm entre centros) y rotado θ_fase=±{phase_deg:.2f}° sobre su propio eje."
                f"{extra_note}"
            ),
        )

    # Cálculo rápido vectorizado del área del disco
    preview_pts = generate_profile_array(
        N=N, Z=Z, Rp=Rp, Rr_eff=Rr_eff, e=e, k1=k1, num_points=360
    )
    disc_net_area = _estimate_disc_area(preview_pts, n_out, d_hole, bearing_od)

    return CycloidalDimensions(
        ratio=N,
        effective_ratio=effective_ratio,
        output_mode=output_mode,
        output_direction=output_direction,
        lobes_N=N,
        pins_Z=Z,
        pitch_radius_Rp_mm=Rp,
        pin_radius_Rr_mm=Rr,
        pin_diameter_Dr_mm=Dr,
        eccentricity_e_mm=e,
        k1_factor=k1,
        pin_chord_pitch_mm=pin_chord_pitch,
        pin_clearance_mm=pin_clearance,
        disc_valley_radius_mm=disc_valley,
        disc_lobe_radius_mm=disc_lobe,
        outer_envelope_radius_mm=outer_env,
        housing_inner_radius_mm=housing_inner,
        housing_outer_radius_mm=housing_outer,
        min_curvature_radius_mm=rho_min,
        undercut_margin_mm=undercut_margin,
        undercut_risk=undercut_risk,
        output_pin_diameter_mm=d_out_pin,
        output_hole_diameter_mm=d_hole,
        output_pitch_radius_mm=r_out,
        output_pin_count=n_out,
        output_carrier_thickness_mm=carrier_t,
        output_web_to_web_mm=web_to_web,
        output_web_to_center_mm=web_to_center,
        output_web_to_valley_mm=web_to_valley,
        disc_count=disc_count,
        disc_thickness_mm=disc_t,
        disc_spacing_mm=disc_spacing,
        disc_stack_width_mm=disc_stack,
        input_shaft_diameter_mm=float(params.input_shaft_diameter_mm),
        eccentric_bearing_od_mm=bearing_od,
        eccentric_bearing_id_mm=eccentric_bearing_id,
        output_shaft_diameter_mm=float(params.output_shaft_diameter_mm),
        housing_wall_mm=float(params.housing_wall_mm),
        flange_thickness_mm=flange_t,
        rear_wall_thickness_mm=rear_t,
        axial_clearance_mm=axial_clr,
        total_housing_width_mm=total_housing_width,
        profile_clearance_mm=c_prof,
        input_rpm=input_rpm,
        output_rpm=output_rpm,
        input_torque_nm=input_torque,
        output_torque_nm=output_torque,
        est_max_pin_force_n=est_pin_force,
        disc_net_area_mm2=disc_net_area,
        suggested_Rr_mm=suggested_Rr,
        suggested_output_pitch_radius_mm=suggested_r_out,
        auto_pin_radius=auto_Rr,
        auto_output_pitch_radius=auto_r_out,
        diagnostics=diagnostics,
        warnings=warnings,
    )


def generate_profile_array(
    *,
    N: int,
    Z: int,
    Rp: float,
    Rr_eff: float,
    e: float,
    k1: float,
    num_points: int = 1080,
) -> np.ndarray:
    """Genera el perfil cicloidal vectorizado con NumPy como arreglo (num_points, 2)."""
    t = np.linspace(0.0, 2.0 * math.pi, num_points, endpoint=False)
    cos_t = np.cos(t)
    sin_t = np.sin(t)
    cos_zt = np.cos(Z * t)
    sin_zt = np.sin(Z * t)
    denom = np.sqrt(np.maximum(1e-12, 1.0 - 2.0 * k1 * np.cos(N * t) + k1 * k1))

    x = Rp * cos_t - e * cos_zt - Rr_eff * (cos_t - k1 * cos_zt) / denom
    y = -Rp * sin_t + e * sin_zt + Rr_eff * (sin_t - k1 * sin_zt) / denom
    return np.column_stack((x, y))


def generate_profile_points(
    dims: CycloidalDimensions,
    num_points: int = 1080,
) -> list[tuple[float, float]]:
    """Devuelve lista de tuplas (x, y) del perfil cicloidal (compatibilidad DXF)."""
    arr = generate_profile_array(
        N=dims.lobes_N,
        Z=dims.pins_Z,
        Rp=dims.pitch_radius_Rp_mm,
        Rr_eff=dims.pin_radius_Rr_mm + dims.profile_clearance_mm,
        e=dims.eccentricity_e_mm,
        k1=dims.k1_factor,
        num_points=num_points,
    )
    return arr.tolist()

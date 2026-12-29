from __future__ import annotations

import math
import ezdxf
from ezdxf import enums

from ..geometry import generate_profile_points
from ..models import CycloidalDimensions


def _ensure_linetypes(doc: ezdxf.document.Drawing) -> None:
    if "CENTER" not in doc.linetypes:
        doc.linetypes.add("CENTER", pattern=[14.0, 8.0, -2.5, 1.0, -2.5], description="ISO Center")
    if "DASHED" not in doc.linetypes:
        doc.linetypes.add("DASHED", pattern=[6.0, 4.0, -2.0], description="ISO Dashed")


def _add_rect(msp, x0: float, y0: float, w: float, h: float, layer: str, hatch_angle: float | None = None, hatch_scale: float = 2.0) -> None:
    pts = [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
    msp.add_lwpolyline(pts, close=True, dxfattribs={"layer": layer})
    if hatch_angle is not None:
        hatch = msp.add_hatch(color=8, dxfattribs={"layer": "RAYADO"})
        hatch.set_pattern_fill("ANSI31", scale=hatch_scale, angle=hatch_angle)
        hatch.paths.add_polyline_path(pts, is_closed=True)


def export_dxf(
    filepath: str,
    dims: CycloidalDimensions,
    num_points: int = 1080,
    mode: str = "drawing",
) -> None:
    """
    Exporta la transmisión cicloidal a formato DXF (unidades: mm).

    mode:
      - "profile": Solo geometría 1:1 para CAD/CNC/Corte láser (disco + barrenos + corona).
      - "drawing": Plano técnico 2D completo con Vista Frontal y Corte Lateral A-A con ejes y cotas.
    """
    doc = ezdxf.new("R2018", setup=True)
    doc.header["$INSUNITS"] = 4  # Milímetros
    _ensure_linetypes(doc)
    msp = doc.modelspace()

    # Capas estándar
    doc.layers.add("DISCO_CICLOIDAL", color=1)       # Rojo
    doc.layers.add("DISCO_2", color=30)              # Naranja
    doc.layers.add("PINES_CORONA", color=3)          # Verde
    doc.layers.add("CIRCULO_PRIMITIVO", color=5, linetype="CENTER")  # Azul
    doc.layers.add("BARRENOS_SALIDA", color=6)       # Magenta
    doc.layers.add("CARCASA", color=7)               # Blanco/Negro
    doc.layers.add("EJES_RODAMIENTOS", color=4)      # Cian
    doc.layers.add("LINEAS_EJE", color=2, linetype="CENTER")  # Amarillo
    doc.layers.add("RAYADO", color=8)                # Gris
    doc.layers.add("COTAS_TEXTO", color=7)           # Texto

    # ---------------- VISTA FRONTAL ----------------
    pts = generate_profile_points(dims, num_points=num_points)
    msp.add_lwpolyline(pts, close=True, dxfattribs={"layer": "DISCO_CICLOIDAL"})

    # Agujero central (rodamiento excéntrico)
    msp.add_circle(
        (0.0, 0.0),
        radius=dims.eccentric_bearing_od_mm * 0.5,
        dxfattribs={"layer": "EJES_RODAMIENTOS"},
    )

    # Barrenos de salida
    for k in range(dims.output_pin_count):
        ang = 2.0 * math.pi * k / dims.output_pin_count
        cx = dims.output_pitch_radius_mm * math.cos(ang)
        cy = dims.output_pitch_radius_mm * math.sin(ang)
        msp.add_circle((cx, cy), radius=dims.output_hole_diameter_mm * 0.5, dxfattribs={"layer": "BARRENOS_SALIDA"})

    # Pines de la corona (referencia fija en su posición de engrane con desplazamiento -e)
    for k in range(dims.pins_Z):
        ang = 2.0 * math.pi * k / dims.pins_Z
        cx = dims.pitch_radius_Rp_mm * math.cos(ang) - dims.eccentricity_e_mm
        cy = dims.pitch_radius_Rp_mm * math.sin(ang)
        msp.add_circle((cx, cy), radius=dims.pin_radius_Rr_mm, dxfattribs={"layer": "PINES_CORONA"})

    # Círculo primitivo de pines y de salida
    msp.add_circle(
        (-dims.eccentricity_e_mm, 0.0),
        radius=dims.pitch_radius_Rp_mm,
        dxfattribs={"layer": "CIRCULO_PRIMITIVO"},
    )
    msp.add_circle(
        (0.0, 0.0),
        radius=dims.output_pitch_radius_mm,
        dxfattribs={"layer": "CIRCULO_PRIMITIVO"},
    )

    if mode == "profile":
        # Centro del eje de salida/disco
        msp.add_line((-dims.outer_envelope_radius_mm * 0.15, 0), (dims.outer_envelope_radius_mm * 0.15, 0), dxfattribs={"layer": "LINEAS_EJE"})
        msp.add_line((0, -dims.outer_envelope_radius_mm * 0.15), (0, dims.outer_envelope_radius_mm * 0.15), dxfattribs={"layer": "LINEAS_EJE"})
        doc.saveas(filepath)
        return

    # En modo plano técnico completo agregamos carcasa, ejes, segundo disco, vista lateral y texto
    e = dims.eccentricity_e_mm
    r_in_h = dims.housing_inner_radius_mm
    r_out_h = dims.housing_outer_radius_mm
    cx_front = -e  # Origen del conjunto/carcasa desplazado -e respecto al centro del disco 1

    msp.add_circle((cx_front, 0.0), radius=r_in_h, dxfattribs={"layer": "CARCASA"})
    msp.add_circle((cx_front, 0.0), radius=r_out_h, dxfattribs={"layer": "CARCASA"})

    # Pines de salida concéntricos con la carcasa
    for k in range(dims.output_pin_count):
        ang = 2.0 * math.pi * k / dims.output_pin_count
        px = cx_front + dims.output_pitch_radius_mm * math.cos(ang)
        py = dims.output_pitch_radius_mm * math.sin(ang)
        msp.add_circle((px, py), radius=dims.output_pin_diameter_mm * 0.5, dxfattribs={"layer": "EJES_RODAMIENTOS"})

    # Disco 2 (desfasado excéntricamente 180°, rotación exacta -pi/N para cualquier N par o impar)
    if dims.disc_count == 2:
        phi2 = -math.pi / dims.lobes_N
        c2 = math.cos(phi2)
        s2 = math.sin(phi2)
        pts_d2 = [(px * c2 - py * s2 - 2.0 * e, px * s2 + py * c2) for (px, py) in pts]
        msp.add_lwpolyline(
            pts_d2,
            close=True,
            dxfattribs={"layer": "DISCO_2", "linetype": "DASHED"},
        )

    # Eje de entrada
    msp.add_circle((cx_front, 0.0), radius=dims.input_shaft_diameter_mm * 0.5, dxfattribs={"layer": "EJES_RODAMIENTOS"})

    # Líneas de centro vista frontal
    ext_f = r_out_h + 10.0
    msp.add_line((cx_front - ext_f, 0.0), (cx_front + ext_f, 0.0), dxfattribs={"layer": "LINEAS_EJE"})
    msp.add_line((cx_front, -ext_f), (cx_front, ext_f), dxfattribs={"layer": "LINEAS_EJE"})

    # Título vista frontal
    msp.add_text(
        "VISTA FRONTAL (A-A)",
        dxfattribs={"layer": "COTAS_TEXTO", "height": max(3.5, r_out_h * 0.065)},
    ).set_placement((cx_front, -r_out_h - 14.0), align=enums.TextEntityAlignment.TOP_CENTER)

    # ---------------- VISTA LATERAL / CORTE A-A ----------------
    side_x0 = cx_front + r_out_h + 40.0
    w_tot = dims.total_housing_width_mm
    rear_t = dims.rear_wall_thickness_mm
    flange_t = dims.flange_thickness_mm
    clr = dims.axial_clearance_mm
    disc_t = dims.disc_thickness_mm
    disc_sp = dims.disc_spacing_mm
    stack_x0 = side_x0 + rear_t + clr

    # Pared trasera carcasa (superior e inferior del eje de entrada)
    r_in_s = dims.input_shaft_diameter_mm * 0.5
    r_out_s = dims.output_shaft_diameter_mm * 0.5
    _add_rect(msp, side_x0, r_in_s, rear_t, r_out_h - r_in_s, "CARCASA", hatch_angle=0.0, hatch_scale=2.2)
    _add_rect(msp, side_x0, -r_out_h, rear_t, r_out_h - r_in_s, "CARCASA", hatch_angle=0.0, hatch_scale=2.2)

    # Anillo cilíndrico superior e inferior de la carcasa
    _add_rect(msp, side_x0, r_in_h, w_tot, r_out_h - r_in_h, "CARCASA", hatch_angle=0.0, hatch_scale=2.2)
    _add_rect(msp, side_x0, -r_out_h, w_tot, r_out_h - r_in_h, "CARCASA", hatch_angle=0.0, hatch_scale=2.2)

    # Tapa frontal de la carcasa (alrededor del eje de salida)
    flange_x0 = side_x0 + w_tot - flange_t
    _add_rect(msp, flange_x0, r_out_s + 1.5, flange_t, r_in_h - (r_out_s + 1.5), "CARCASA", hatch_angle=0.0, hatch_scale=2.2)
    _add_rect(msp, flange_x0, -r_in_h, flange_t, r_in_h - (r_out_s + 1.5), "CARCASA", hatch_angle=0.0, hatch_scale=2.2)

    # Pines de la corona (arriba y abajo en corte)
    Rp = dims.pitch_radius_Rp_mm
    Rr = dims.pin_radius_Rr_mm
    pin_len = dims.disc_stack_width_mm + 2.0 * clr
    _add_rect(msp, side_x0 + rear_t, Rp - Rr, pin_len, 2.0 * Rr, "PINES_CORONA")
    _add_rect(msp, side_x0 + rear_t, -Rp - Rr, pin_len, 2.0 * Rr, "PINES_CORONA")

    # Discos cicloidales (Disco 1 desplazado +e, Disco 2 desplazado -e)
    r_brg = dims.eccentric_bearing_od_mm * 0.5
    r_cam = dims.eccentric_bearing_id_mm * 0.5
    r_lobe = dims.disc_lobe_radius_mm
    r_val = dims.disc_valley_radius_mm

    d1_x0 = stack_x0
    _add_rect(msp, d1_x0, e + r_brg, disc_t, r_lobe - r_brg, "DISCO_CICLOIDAL", hatch_angle=90.0, hatch_scale=1.6)
    _add_rect(msp, d1_x0, e - r_val, disc_t, r_val - r_brg, "DISCO_CICLOIDAL", hatch_angle=90.0, hatch_scale=1.6)
    # Leva excéntrica disco 1 (anclada al eje en y=0, exterior en y=+e)
    _add_rect(msp, d1_x0, r_in_s, disc_t, max(0.2, (e + r_cam) - r_in_s), "EJES_RODAMIENTOS", hatch_angle=45.0, hatch_scale=1.4)
    _add_rect(msp, d1_x0, e - r_cam, disc_t, max(0.2, (-r_in_s) - (e - r_cam)), "EJES_RODAMIENTOS", hatch_angle=45.0, hatch_scale=1.4)
    # Rodamiento excéntrico disco 1 (anillo concéntrico al disco en y=+e)
    _add_rect(msp, d1_x0, e + r_cam, disc_t, r_brg - r_cam, "EJES_RODAMIENTOS")
    _add_rect(msp, d1_x0, e - r_brg, disc_t, r_brg - r_cam, "EJES_RODAMIENTOS")

    if dims.disc_count == 2:
        d2_x0 = stack_x0 + disc_t + disc_sp
        _add_rect(msp, d2_x0, -e + r_brg, disc_t, r_val - r_brg, "DISCO_2", hatch_angle=90.0, hatch_scale=1.6)
        _add_rect(msp, d2_x0, -e - r_lobe, disc_t, r_lobe - r_brg, "DISCO_2", hatch_angle=90.0, hatch_scale=1.6)
        # Leva excéntrica disco 2 (anclada al eje en y=0, exterior en y=-e)
        _add_rect(msp, d2_x0, r_in_s, disc_t, max(0.2, (-e + r_cam) - r_in_s), "EJES_RODAMIENTOS", hatch_angle=45.0, hatch_scale=1.4)
        _add_rect(msp, d2_x0, -e - r_cam, disc_t, max(0.2, (-r_in_s) - (-e - r_cam)), "EJES_RODAMIENTOS", hatch_angle=45.0, hatch_scale=1.4)
        # Rodamiento excéntrico disco 2 (concéntrico en y=-e)
        _add_rect(msp, d2_x0, -e + r_cam, disc_t, r_brg - r_cam, "EJES_RODAMIENTOS")
        _add_rect(msp, d2_x0, -e - r_brg, disc_t, r_brg - r_cam, "EJES_RODAMIENTOS")

    # Eje de entrada sobresaliendo atrás
    shaft_in_ext = max(12.0, r_in_s * 2.2)
    _add_rect(msp, side_x0 - shaft_in_ext, -r_in_s, shaft_in_ext + rear_t + clr + dims.disc_stack_width_mm, 2.0 * r_in_s, "EJES_RODAMIENTOS")

    # Plato portador (espesor independiente) y eje de salida
    carrier_x0 = stack_x0 + dims.disc_stack_width_mm + clr
    carrier_t = dims.output_carrier_thickness_mm
    r_carrier = min(r_in_h - 1.5, dims.output_pitch_radius_mm + dims.output_pin_diameter_mm * 1.4)
    _add_rect(msp, carrier_x0, -r_carrier, carrier_t, 2.0 * r_carrier, "BARRENOS_SALIDA", hatch_angle=0.0, hatch_scale=1.8)
    shaft_out_ext = max(14.0, r_out_s * 2.0)
    _add_rect(msp, carrier_x0 + carrier_t, -r_out_s, (flange_x0 + flange_t - (carrier_x0 + carrier_t)) + shaft_out_ext, 2.0 * r_out_s, "EJES_RODAMIENTOS")

    # Pines de salida atravesando los discos
    r_op = dims.output_pitch_radius_mm
    d_op = dims.output_pin_diameter_mm
    pin_out_x0 = stack_x0 + 0.5
    pin_out_len = (carrier_x0 + carrier_t) - pin_out_x0
    _add_rect(msp, pin_out_x0, r_op - d_op * 0.5, pin_out_len, d_op, "BARRENOS_SALIDA")
    _add_rect(msp, pin_out_x0, -r_op - d_op * 0.5, pin_out_len, d_op, "BARRENOS_SALIDA")

    # Línea de centro axial
    msp.add_line((side_x0 - shaft_in_ext - 6.0, 0.0), (side_x0 + w_tot + shaft_out_ext + 6.0, 0.0), dxfattribs={"layer": "LINEAS_EJE"})

    # Título vista lateral
    msp.add_text(
        "CORTE LATERAL A-A",
        dxfattribs={"layer": "COTAS_TEXTO", "height": max(3.5, r_out_h * 0.065)},
    ).set_placement((side_x0 + w_tot * 0.5, -r_out_h - 14.0), align=enums.TextEntityAlignment.TOP_CENTER)

    # ---- COTAS DE FABRICACIÓN REALES EN DXF (DIMENSION entities) ----
    dim_style = {"dimtxt": max(2.2, r_out_h * 0.036), "dimasz": max(1.8, r_out_h * 0.030)}
    dim_attrs = {"layer": "COTAS_TEXTO"}

    def _dim_h(x1: float, x2: float, base_y: float, text_override: str | None = None) -> None:
        d_ent = msp.add_linear_dim(
            base=((x1 + x2) * 0.5, base_y),
            p1=(x1, 0.0),
            p2=(x2, 0.0),
            angle=0,
            text=text_override or "<>",
            override=dim_style,
            dxfattribs=dim_attrs,
        )
        d_ent.render()

    def _dim_v(x_base: float, y1: float, y2: float, text_override: str | None = None) -> None:
        d_ent = msp.add_linear_dim(
            base=(x_base, (y1 + y2) * 0.5),
            p1=(x_base - (8.0 if x_base > side_x0 + w_tot * 0.5 else -8.0), y1),
            p2=(x_base - (8.0 if x_base > side_x0 + w_tot * 0.5 else -8.0), y2),
            angle=90,
            text=text_override or "<>",
            override=dim_style,
            dxfattribs=dim_attrs,
        )
        d_ent.render()

    # Cotas Vista Frontal
    _dim_h(cx_front - r_out_h, cx_front + r_out_h, -r_out_h - 22.0, f"%%C{r_out_h * 2:.1f} EXT")
    _dim_h(cx_front - r_in_h, cx_front + r_in_h, -r_out_h - 10.0, f"%%C{r_in_h * 2:.1f} INT")
    _dim_h(cx_front - Rp, cx_front + Rp, r_out_h + 12.0, f"%%C{Rp * 2:.1f} PCD CORONA ({dims.pins_Z}x%%C{dims.pin_diameter_Dr_mm:.2f})")
    _dim_h(-r_op, r_op, r_out_h + 24.0, f"%%C{r_op * 2:.2f} PCD SALIDA ({dims.output_pin_count}x%%C{dims.output_hole_diameter_mm:.2f})")

    # Cotas Vista Lateral (espesores axiales y diámetros)
    _dim_h(side_x0, side_x0 + rear_t, r_out_h + 10.0, f"{rear_t:.1f}")
    _dim_h(d1_x0, d1_x0 + disc_t, r_out_h + 10.0, f"t={disc_t:.1f}")
    if dims.disc_count == 2 and disc_sp > 0:
        _dim_h(d1_x0 + disc_t, d1_x0 + disc_t + disc_sp, r_out_h + 20.0, f"s={disc_sp:.1f}")
    _dim_h(carrier_x0, carrier_x0 + carrier_t, r_out_h + 10.0, f"P={carrier_t:.1f}")
    _dim_h(flange_x0, side_x0 + w_tot, r_out_h + 10.0, f"{flange_t:.1f}")
    _dim_h(side_x0, side_x0 + w_tot, -r_out_h - 24.0, f"ANCHO {w_tot:.1f}")
    _dim_h(side_x0 - shaft_in_ext, side_x0 + w_tot + shaft_out_ext, -r_out_h - 36.0, f"LARGO TOTAL {shaft_in_ext + w_tot + shaft_out_ext:.1f}")
    _dim_v(side_x0 + w_tot + shaft_out_ext + 12.0, -r_out_s, r_out_s, f"%%C{dims.output_shaft_diameter_mm:.1f}")
    _dim_v(side_x0 + w_tot + shaft_out_ext + 24.0, -r_op, r_op, f"PCD %%C{r_op * 2:.1f}")
    _dim_v(side_x0 + w_tot + shaft_out_ext + 36.0, -r_out_h, r_out_h, f"%%C{r_out_h * 2:.1f}")
    _dim_v(side_x0 - shaft_in_ext - 12.0, -r_in_s, r_in_s, f"%%C{dims.input_shaft_diameter_mm:.1f}")

    # Cajetín / tabla completa de fabricación
    notes_y = -r_out_h - 50.0
    txt_h = max(2.4, r_out_h * 0.036)
    mode_txt = "Salida por carcasa (discos fijos)" if dims.output_mode == "housing" else "Salida por flecha (carcasa fija)"
    notes = [
        f"REDUCTOR CICLOIDAL i_ef={dims.effective_ratio}:1 ({dims.output_direction}) | {mode_txt}",
        f"GEOMETRIA: N={dims.lobes_N} lobulos | Z={dims.pins_Z} pines | {dims.disc_count} disco(s) | K1={dims.k1_factor:.3f}",
        f"CORONA: PCD %%C{Rp * 2:.2f} mm | Z={dims.pins_Z} x %%C{dims.pin_diameter_Dr_mm:.2f} mm (paso cordal={dims.pin_chord_pitch_mm:.2f}, L={pin_len:.1f}, holg.={dims.pin_clearance_mm:.2f} mm)",
        f"DISCO: %%C cresta={dims.disc_lobe_radius_mm * 2:.2f} | %%C valle={dims.disc_valley_radius_mm * 2:.2f} | t={disc_t:.1f} | sep={disc_sp:.1f} | e={e:.3f} | holg. perfil={dims.profile_clearance_mm:.2f} mm",
        f"SALIDA: PCD %%C{r_op * 2:.2f} mm | {dims.output_pin_count} barr. %%C{dims.output_hole_diameter_mm:.2f} | {dims.output_pin_count} pines %%C{d_op:.2f} (L={pin_out_len:.1f}) | plato={carrier_t:.1f} mm",
        f"EJES / ROD.: Eje ent. %%C{dims.input_shaft_diameter_mm:.1f} | Leva/Rod. ID %%C{dims.eccentric_bearing_id_mm:.2f} | Aloj. Rod. OD %%C{dims.eccentric_bearing_od_mm:.1f} | Eje sal. %%C{dims.output_shaft_diameter_mm:.1f} mm",
        f"CARCASA: %%C ext={r_out_h * 2:.1f} | %%C int={r_in_h * 2:.1f} | pared={dims.housing_wall_mm:.1f} | tras={rear_t:.1f} | tapa={flange_t:.1f} | holg. axial={clr:.1f} | ancho={w_tot:.1f} mm",
    ]
    for i, line in enumerate(notes):
        msp.add_text(line, dxfattribs={"layer": "COTAS_TEXTO", "height": txt_h}).set_placement(
            (cx_front - r_out_h, notes_y - i * txt_h * 1.65)
        )

    doc.saveas(filepath)

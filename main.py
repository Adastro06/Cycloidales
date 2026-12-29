from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))


def run_cli(ratio: int, rp: float, k1: float, dxf_mode: str) -> None:
    from cycloidal_lab.equations import build_equations
    from cycloidal_lab.exporters.dxf_exporter import export_dxf
    from cycloidal_lab.geometry import calculate_dimensions
    from cycloidal_lab.models import CycloidalInput
    from cycloidal_lab.utils.clipboard import copy_to_clipboard

    params = CycloidalInput(
        reduction_ratio=ratio,
        pitch_radius_Rp_mm=rp,
        k1_factor=k1,
        pin_radius_Rr_mm=None,
        profile_clearance_mm=0.05,
        output_pin_diameter_mm=6.0,
        output_pin_count=6,
    )

    dims = calculate_dimensions(params)
    dxf_path = f"reductor_cicloidal_i{dims.ratio}.dxf"
    export_dxf(dxf_path, dims, num_points=params.num_curve_points, mode=dxf_mode)

    _, onshape = build_equations(dims)

    print(f"i={dims.ratio}:1 | N={dims.lobes_N} | Z={dims.pins_Z} | {dims.disc_count} disco(s)")
    print(f"Rp={dims.pitch_radius_Rp_mm:.2f} mm | Rr={dims.pin_radius_Rr_mm:.3f} mm | e={dims.eccentricity_e_mm:.3f} mm")
    print(f"Curvatura min={dims.min_curvature_radius_mm:.2f} mm | Margen socavado={dims.undercut_margin_mm:.2f} mm")
    print(
        f"Barrenos salida: {dims.output_pin_count} x Ø{dims.output_hole_diameter_mm:.2f} mm "
        f"en R={dims.output_pitch_radius_mm:.2f} mm"
    )
    print(f"Ancho total carcasa: {dims.total_housing_width_mm:.2f} mm")
    print(f"DXF generado ({dxf_mode}): {dxf_path}")
    for d in dims.diagnostics:
        print(f"  [{d.level.upper()}] {d.message}")

    print("\n--- Onshape Parametric curve ---")
    block = onshape.as_copy_block()
    print(block)

    if copy_to_clipboard(block):
        print("\n[OK] Ecuaciones de Onshape copiadas al portapapeles.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Cycloidal Lab — Diseñador de transmisiones cicloidales")
    parser.add_argument("--cli", action="store_true", help="Ejecutar en modo consola sin ventana gráfica.")
    parser.add_argument("--ratio", type=int, default=10, help="Relación de reducción i (modo --cli).")
    parser.add_argument("--rp", type=float, default=65.0, help="Radio primitivo Rp en mm (modo --cli).")
    parser.add_argument("--k1", type=float, default=0.55, help="Factor K1 (modo --cli).")
    parser.add_argument("--mode", choices=["drawing", "profile"], default="drawing", help="Modo DXF (modo --cli).")
    args = parser.parse_args()

    if args.cli:
        run_cli(args.ratio, args.rp, args.k1, args.mode)
    else:
        from cycloidal_lab.ui.app import launch

        launch()


if __name__ == "__main__":
    main()

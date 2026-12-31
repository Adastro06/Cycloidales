from __future__ import annotations

import csv
from pathlib import Path

from ..geometry import generate_profile_points
from ..models import CycloidalDimensions


def export_xyz_coordinates(
    filepath: str,
    dims: CycloidalDimensions,
    num_points: int = 720,
    fmt: str = "sldcrv",
) -> int:
    """
    Exporta coordenadas exactas (X, Y, Z) en mm del perfil del disco cicloidal
    para importación directa en SolidWorks (Curve Through XYZ Points),
    Autodesk Inventor (Import Points) o control CNC.

    fmt:
      - "sldcrv" / "txt": X Y Z separados por tabulador, curva cerrada (primer punto repetido al final).
      - "csv": CSV con encabezado X_mm,Y_mm,Z_mm y resumen de centros de barrenos.
    """
    pts = generate_profile_points(dims, num_points=num_points)
    if not pts:
        raise ValueError("No se generaron puntos para exportar.")

    # Cerrar curva explícitamente para SolidWorks / Inventor
    closed_pts = list(pts) + [pts[0]]
    out_path = Path(filepath)

    if fmt == "csv":
        with out_path.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(["X_mm", "Y_mm", "Z_mm", "Entity"])
            for x, y in closed_pts:
                writer.writerow([f"{x:.6f}", f"{y:.6f}", "0.000000", "CYCLOID_PROFILE"])
    else:
        lines = [f"{x:.6f}\t{y:.6f}\t0.000000" for x, y in closed_pts]
        out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    return len(closed_pts)

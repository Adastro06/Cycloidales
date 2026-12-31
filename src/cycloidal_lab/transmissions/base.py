from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal, Protocol


ModuleStatus = Literal["active", "roadmap"]


@dataclass(frozen=True)
class TransmissionDescriptor:
    id: str
    name: str
    short_name: str
    category: str
    status: ModuleStatus
    summary: str
    typical_ratio_range: str
    typical_efficiency: str
    key_features: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class TransmissionPlugin(Protocol):
    """Contrato común para módulos de diseño de transmisiones mecánicas."""

    descriptor: TransmissionDescriptor

    def get_presets(self) -> dict[str, dict[str, Any]]: ...

    def default_preset_key(self) -> str: ...

    def compute(self, payload: dict[str, Any]) -> dict[str, Any]: ...

    def simulate(self, payload: dict[str, Any]) -> dict[str, Any]: ...

    def export_dxf(self, filepath: str, payload: dict[str, Any], mode: str = "drawing") -> None: ...

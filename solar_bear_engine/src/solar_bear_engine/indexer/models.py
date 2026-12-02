from dataclasses import dataclass, field
from typing import Literal

Language = Literal["python", "javascript"]
Tier = Literal["proven", "ambiguous"]


@dataclass(slots=True)
class ExtractedSymbol:
    name: str
    qualified_name: str
    kind: str
    line: int


@dataclass(slots=True)
class ExtractedImport:
    specifier: str
    line: int
    standard: bool = False


@dataclass(slots=True)
class ExtractedBinding:
    local: str
    imported: str
    specifier: str


@dataclass(slots=True)
class ExtractedCallSite:
    names: list[str] = field(default_factory=list)
    inherits: str | None = None


@dataclass(slots=True)
class FileExtraction:
    language: Language
    content_hash: str
    symbols: list[ExtractedSymbol] = field(default_factory=list)
    imports: list[ExtractedImport] = field(default_factory=list)
    bindings: list[ExtractedBinding] = field(default_factory=list)
    calls: list[ExtractedCallSite] = field(default_factory=list)
    error: str | None = None


@dataclass(slots=True)
class GraphNode:
    id: str
    type: str
    label: str
    confidence: float
    extractor: str
    content_hash: str
    kind: str | None = None
    name: str | None = None
    path: str | None = None
    line: int | None = None
    language: str | None = None
    ecosystem: str | None = None


@dataclass(slots=True)
class GraphEdge:
    type: str
    source: str
    target: str
    resolved: bool
    confidence: float
    extractor: str
    specifier: str | None = None
    line: int | None = None
    tier: str | None = None
    candidates: list[str] | None = None

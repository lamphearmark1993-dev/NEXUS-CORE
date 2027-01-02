#!/usr/bin/env python3
"""Structural validation for the NEXUS CORE OpenAPI contract.

This checks that the document parses, that internal $ref targets resolve, and
that documented error codes match the shared error envelope. It is a structural
check only: passing it is not evidence that a service implements the contract.
"""

from __future__ import annotations

import sys
from pathlib import Path

import yaml

SPEC_PATH = Path(__file__).resolve().parent.parent / "api" / "openapi" / "nexus-v1.yaml"
REQUIRED_ERROR_CODES = {
    "UNAUTHENTICATED",
    "FORBIDDEN",
    "NOT_FOUND",
    "VALIDATION_ERROR",
    "CONFLICT",
    "APPROVAL_REQUIRED",
    "APPROVAL_EXPIRED",
    "IDEMPOTENCY_CONFLICT",
    "RATE_LIMITED",
    "INTERNAL_ERROR",
}
HTTP_METHODS = {"get", "put", "post", "delete", "patch", "head", "options", "trace"}


def resolve_pointer(document: dict, pointer: str):
    node = document
    for raw in pointer.lstrip("#/").split("/"):
        token = raw.replace("~1", "/").replace("~0", "~")
        if not isinstance(node, dict) or token not in node:
            raise KeyError(pointer)
        node = node[token]
    return node


def collect_refs(node, found: list[str]) -> None:
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "$ref" and isinstance(value, str):
                found.append(value)
            else:
                collect_refs(value, found)
    elif isinstance(node, list):
        for value in node:
            collect_refs(value, found)


def main() -> int:
    errors: list[str] = []

    if not SPEC_PATH.exists():
        print(f"FAIL: spec missing at {SPEC_PATH}")
        return 1

    try:
        document = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:  # pragma: no cover - reported as a failure
        print(f"FAIL: YAML did not parse: {exc}")
        return 1

    if not isinstance(document, dict):
        print("FAIL: document root is not a mapping")
        return 1

    if not str(document.get("openapi", "")).startswith("3.1"):
        errors.append("info: openapi version must be 3.1.x")

    for field in ("info", "paths", "components"):
        if field not in document:
            errors.append(f"missing required section: {field}")

    paths = document.get("paths") or {}
    operation_count = 0
    for path, item in paths.items():
        if not path.startswith("/"):
            errors.append(f"path does not start with '/': {path}")
        if not isinstance(item, dict):
            errors.append(f"path item is not a mapping: {path}")
            continue
        operations = [m for m in item if m in HTTP_METHODS]
        if not operations:
            errors.append(f"path has no operations: {path}")
        for method in operations:
            operation_count += 1
            operation = item[method]
            for required in ("operationId", "responses"):
                if required not in operation:
                    errors.append(f"{method.upper()} {path} missing {required}")

    refs: list[str] = []
    collect_refs(document, refs)
    for ref in sorted(set(refs)):
        if not ref.startswith("#/"):
            errors.append(f"external $ref not allowed: {ref}")
            continue
        try:
            resolve_pointer(document, ref)
        except KeyError:
            errors.append(f"unresolved $ref: {ref}")

    codes = (
        document.get("components", {})
        .get("schemas", {})
        .get("ErrorEnvelope", {})
        .get("properties", {})
        .get("error", {})
        .get("properties", {})
        .get("code", {})
        .get("enum", [])
    )
    missing_codes = REQUIRED_ERROR_CODES - set(codes)
    if missing_codes:
        errors.append(f"error envelope missing codes: {', '.join(sorted(missing_codes))}")

    if operation_count == 0:
        errors.append("no operations defined")

    if errors:
        print("FAIL: OpenAPI contract failed structural validation")
        for error in errors:
            print(f"  - {error}")
        return 1

    print(
        f"OK: OpenAPI contract parsed, {len(paths)} paths, "
        f"{operation_count} operations, {len(set(refs))} internal refs resolved"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

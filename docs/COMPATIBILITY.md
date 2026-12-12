# Compatibility and release gates

| Core | Status |
|---|---|
| 2026.10.4 | Baseline used during development; real installation tests still required for 0.11.0 |
| 2026.12.2 | Upstream source reviewed, not runtime-certified |

Core 2026.12.2 ships ZHA 2.5.2 instead of 2.3.1; the managed radio adapter remains fail-closed until a real coordinator test validates the new combination.

GitHub runs unit tests with mocked HA objects, native UI adapter tests, syntax/version checks, Hassfest and HACS. These do not replace browser and hardware tests.

Before 1.0: clean installation, HACS upgrade, restart persistence, theme and iPhone review, translated UI review, controlled functional tests on supported Core versions.

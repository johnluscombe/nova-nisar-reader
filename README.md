<img src="public/icons/nova-nisar.png" alt="Nova NISAR icon" width="96" height="96" />

# NISAR Reader

[![CI](https://github.com/johnluscombe/nova-nisar-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/johnluscombe/nova-nisar-reader/actions/workflows/ci.yml)
[![Coverage](/../coverage/coverage.svg)](/../coverage/coverage-summary.json)

**From complex imagery to interferometric layers.**

Explore **NISAR imagery, covariance, interferometric, and offset products** in
[Nova](https://github.com/johnluscombe/nova). Select a science layer and inspect
its source values, units, coordinates, and metadata through one consistent UI.

![Product opened in Nova with scientific image tools](docs/images/reader.png)

A synthetic NISAR-layout GCOV product, showing layer selection and map axes.
This is a reader fixture, not a validated mission acquisition.

## What you can do

- Select LSAR/SSAR, frequency, polarization, and available science quantities.
- Preserve the meaning of stored phase, power, covariance, offsets, and mask codes.
- Explore layers with coordinate axes, slices, pixel readouts, and region statistics.

| Product                | What you can explore                                                        |
| ---------------------- | --------------------------------------------------------------------------- |
| **RSLC / GSLC**        | Complex polarization imagery, including supported half-precision encodings. |
| **GCOV**               | Real diagonal and complex upper-triangle covariance terms.                  |
| **RIFG / RUNW / GUNW** | Wrapped/unwrapped phase, coherence, quality, and offset layers.             |
| **ROFF / GOFF**        | Radar-grid and geocoded offset measurements, variances, and quality fields. |

## Add it to Nova

1. Obtain the built plugin directory (`dist/` when building from source).
2. In Nova, open **Home → Settings → Plugins → Open Plugins Folder**.
3. Copy the **entire directory** into its own subdirectory there, then restart Nova.
4. Use **Add Image** or drag a supported product into the workspace.

Nova manages the Python interpreter and this plugin's dependencies. The first
use may require network access to prepare them; users do not need to configure
a Python virtual environment. Advanced interpreter overrides are described in
the [development guide](docs/development.md).

## Scope

This viewer reads already formed products. It does not perform interferogram
formation, unwrapping, geocoding, or phase-to-displacement conversion. Ancillary
quality masks are viewable but not automatically applied to other layers.
Real-acquisition validation remains outstanding. See [supported layers and
limitations](docs/nisar.md) and [examples](examples/data/README.md).

## Build and try locally

Use Node.js 24 or newer:

```sh
npm ci
npm run build
```

Then, from a matching Nova checkout:

```sh
NOVA_DEV_PLUGINS_DIRECTORY=../nova-nisar-reader/dist npm run dev
```

Restart Nova after rebuilding a plugin. The vendored SDK archive allows a
standalone build without an adjacent SDK checkout.

## Learn more

- [Developer format guides: file structures and reader parsing](docs/formats/README.md)
- [Development, testing, coverage, and screenshot regeneration](docs/development.md)
- [Synthetic example products](examples/data/README.md)
- [Nova plugin documentation](https://github.com/johnluscombe/nova/blob/main/docs/image-plugins.md)

The coverage badge reports this repository's TypeScript and Python test coverage;
it does not measure format completeness or include Playwright GUI execution.

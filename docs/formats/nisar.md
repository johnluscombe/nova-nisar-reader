# NISAR: HDF5 products and science-layer discovery

## Container and product hierarchy

NISAR products use HDF5 groups, datasets, attributes, and coordinate vectors.
The extension alone is insufficient: this reader requires mission identity and a
recognized science hierarchy. It is not a generic HDF5 dataset browser.

```text
/science/{LSAR|SSAR}/
├── identification/
│   ├── missionId = "NISAR"
│   ├── productType = RSLC / GSLC / GCOV / RIFG / RUNW / GUNW / ROFF / GOFF
│   └── product/version, collection, orbit, and acquisition annotations
└── {productType}/{swaths|grids}/
    ├── frequencyA/
    └── frequencyB/
```

`swaths` is used for RSLC/RIFG/RUNW/ROFF; `grids` for GSLC/GCOV/GUNW/GOFF.
Each frequency can contain multiple polarization, covariance, or science layers.
HDF5 chunks/compression describe storage, not a new numerical interpretation.
The reader leaves decompression to h5py/HDF5; a small slice may still decode full
chunks. No TIFF byte-offset arithmetic is appropriate for these datasets.

## Detection and discovery path

[`provider.py`](../../backend/provider.py), `matches()`, opens HDF5 read-only and
checks `science/{instrument}/identification/missionId` for LSAR or SSAR.
`open_reader()` constructs [`NisarReader`](../../backend/readers/nisar.py) and
wraps it in the host `SourceAdapter`, choosing complex or detected/scalar behavior
from the selected quantity.

`NisarReader.__init__()` walks instruments LSAR then SSAR and frequencies A then B.
`_collect_instrument()` validates productType and requires the corresponding
science container. `_collect_frequency()` discovers explicit supported names;
it does not expose every numeric dataset it finds. Its products list retains
the dataset, owning coordinate group, container, identification group, quantity,
and interpretation for each entry. One-based selection chooses an entry and
`output_info()` supplies names/count/selection to Nova.

GCOV off-diagonal entries are stably appended **after all legacy layers** to
preserve existing band numbering. Other ordering is determined by explicit
section/measurement lists, sorted recognized polarization names, and numerical
estimation-layer order. Do not rely on HDF5's incidental object iteration order
or assume a band number is an HDF5 dataset index.

## Imagery and covariance datasets

| Product             | Recognized content under frequency group                    | Numerical interpretation  |
| ------------------- | ----------------------------------------------------------- | ------------------------- |
| RSLC / GSLC         | HH, HV, VH, VV, LH, LV, RH, RV when present                 | Complex scattering DN     |
| GCOV diagonals      | Repeated polarization names, e.g. HHHH or RHRH              | Stored real linear power  |
| GCOV upper triangle | HHHV, HHVH, HHVV, HVVH, HVVV, VHVV, LHLV, RHRV when present | Stored complex covariance |

Imagery/covariance layers must be nonempty 2D datasets. GCOV terms within one
frequency must share dimensions. Diagonals require float32/float64; complex
layers require native complex storage or a structured dtype with exactly `r`
and `i` floating fields (half/single/double precision components).

`complex_dtype()` checks the layout; `decode()` promotes components into
complex128 or real values into float64. This explicitly handles paired
half-precision complex samples without assuming NumPy has a native complex32
representation. Missing covariance terms are not synthesized by conjugation.

GCOV diagonal power is not squared again. For cross-covariance, magnitude,
phase, and squared-magnitude scaling describe the stored covariance element;
they are not normalized coherence or the channel's original backscatter power.
No calibration/noise LUT application or polarimetric decomposition is performed.

## Interferometric sections

[`nisar_insar.py`](../../backend/readers/nisar_insar.py), `sections()` and
`discover_layers()`, discover the following layouts:

```text
RIFG/RUNW: frequencyA/interferogram/{polarization}/{quantity}
           frequencyA/pixelOffsets/{polarization}/{quantity}
GUNW:      frequencyA/{unwrappedInterferogram|wrappedInterferogram|pixelOffsets}/
                     {polarization}/{quantity}
```

RIFG's interferogram section uses wrapped quantities; RUNW uses unwrapped
quantities; GUNW has distinct wrapped/unwrapped sections. Shared section-level
`mask` datasets are also recognized.

| Quantity                                                                  | Accepted representation               | Meaning                                          |
| ------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------ |
| wrappedInterferogram                                                      | Native or paired floating complex     | Complex interferogram; defaults to phase display |
| unwrappedPhase / ionospherePhaseScreen / ionospherePhaseScreenUncertainty | float32/float64                       | Stored radians, not wrapped or squared           |
| coherenceMagnitude / correlationSurfacePeak                               | float32/float64                       | Unitless stored measurement                      |
| alongTrackOffset / slantRangeOffset                                       | float32/float64                       | Signed meters                                    |
| connectedComponents / validDataMask / mask                                | Signed/unsigned integer up to 32 bits | Category IDs or bit codes                        |

`validate_layer()` checks dimensions, encoding, and any explicit physical units.
It accepts documented aliases for radians, meters, unitless quantities, and
square-meter variances; incompatible explicit units fail. Recognized quantities
within one polarization/grid must share shape. It does not apply atmospheric,
ionospheric, or geometry masks as corrections to another layer.

## Standalone offsets

[`nisar_offsets.py`](../../backend/readers/nisar_offsets.py), `discover_offsets()`,
looks under `frequencyA/pixelOffsets/{polarization}/layerN/`. Layer names must be
`layer` followed by a positive integer, are sorted numerically, and are limited
to 64 per polarization.

Supported measurements are along/slant-range offset, their variances,
`crossOffsetVariance`, `correlationSurfacePeak`, and `snr`. Offsets are meters;
variances and cross covariance are square meters; peak/SNR are unitless. Measurement
shapes must agree within an estimation layer. Polarization-level `validDataMask`
and section-level `mask` are separate entries. Offsets are not converted to
velocity, displacement time series, or three-dimensional motion.

## Source reads, missing data, and coordinates

`read()` requests `dataset[rows, columns]`, then decodes only that window. An
explicit scalar `_FillValue` attribute and nonfinite values become NaN. HDF5's
implicit default fill value is not treated as an instruction to remove every
zero. Other quality masks/flags remain separate viewable layers; they are not
automatically intersected with all numerical results. Numeric percentiles of
category codes are not continuous physical measurements.

`coordinate()` verifies the complete center-coordinate vector in bounded blocks,
fitting origin/spacing from endpoints and allowing spacing/rounding tolerance.
Invalid, irregular, missing, or dimensionally mismatched vectors return no
physical axes rather than being relabeled or borrowed from another layer.

| Selected family  | Coordinate owner                                                    |
| ---------------- | ------------------------------------------------------------------- |
| RSLC             | Frequency group's slantRange and swaths container's zeroDopplerTime |
| RIFG/RUNW/ROFF   | Selected science section's slantRange/zeroDopplerTime               |
| GSLC/GCOV        | Frequency group's xCoordinates/yCoordinates/projection              |
| GUNW             | Selected polarization section's map coordinates                     |
| GOFF measurement | Its own estimation layer's map coordinates                          |
| GOFF masks       | Their polarization/section group, respectively                      |

Radar axes are Slant range in meters and Zero-Doppler time in seconds; the epoch
is metadata context. Map axes use the EPSG projection through Rasterio: geographic
longitude/latitude in degrees, or projected easting/northing converted to meters
using the CRS unit factor. Coordinates already refer to sample centers, so no
half-pixel shift is added. Geolocation LUTs are not substituted for affine axes.

## Metadata and containment checks

[`hdf_sources.py`](../../backend/readers/hdf_sources.py), `local()`, walks accessed
paths using hard links only and rejects soft/external links, virtual datasets,
and externally stored datasets. `scalar()` reads only single-value datasets with
bounded item size and bounded output text. File handles close after failed
initialization and in `close()`.

Summary metadata explains the chosen dataset, quantity, source units, acquisition,
and coordinate interpretation. The provider's raw view inventories groups/datasets
and attributes; it includes small scalar/1D values (at most 10,000 elements), but
reports shape/dtype/attributes instead of loading image arrays or large datasets.
This is a readable metadata inventory, not a full HDF5 data dump.

Native cropping and NISAR writing are unavailable. A native export can copy the
whole source file; a display export represents only the chosen quantity's current
presentation. Neither creates a newly processed NISAR acquisition.

## Tests and references

- [Imagery/GCOV tests](../../tests/python/nisar-reader.test.py),
  [interferometric tests](../../tests/python/nisar-insar-reader.test.py), and
  [offset tests](../../tests/python/nisar-offset-reader.test.py).
- [Raw metadata](../../tests/python/raw-metadata.test.py),
  [worker tests](../../tests/python/worker.test.py),
  [examples](../../examples/data/README.md), and [user scope](../nisar.md).
- [ASF/NASA NISAR product guide](https://nisar-docs.asf.alaska.edu/products-overview/)
  and [ISCE3 reference product readers/writers](https://github.com/isce-framework/isce3/tree/develop/python/packages/nisar/products).

Level-0/Level-3, arbitrary ancillary datasets, legacy SLC-group sample layouts,
InSAR generation, phase unwrapping, terrain correction, and all-variant mission
validation are outside this implementation. Synthetic tests do not substitute
for outstanding real-acquisition validation.

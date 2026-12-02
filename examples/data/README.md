# NISAR example products

These synthetic HDF5 fixtures may be redistributed with Nova and contain no real
acquisitions. Install NISAR Reader before opening them. They exercise supported
layouts rather than proving full specification compliance.

## Synthetic NISAR layouts

`nisar/nisar-demo-rslc.h5`, `nisar/nisar-demo-gslc.h5`, and `nisar/nisar-demo-gcov.h5` demonstrate
complex imagery and real/complex covariance. RSLC and GSLC have three layers
across frequencies A/B. Full linear-polarization GCOV has 20 layers: eight
diagonal powers followed by 12 complex cross-terms across A/B.
`nisar/nisar-demo-gcov-compact.h5` adds six S-SAR RH/RV covariance layers. The RSLC example uses half-precision complex storage. GSLC/GCOV
include illustrative EPSG:32630 center coordinates; the upper-left sample is
NoData. These are synthetic NISAR-layout fixtures, not validated mission products.

Open a file and choose **Image → View → Metadata → NISAR layer**.
GCOV diagonals show stored power directly; off-diagonal terms offer complex
scaling, with power defined as squared covariance magnitude. RSLC/GSLC also offer
complex scaling modes. Legacy layer numbers are retained when cross-terms are
added to an otherwise unchanged source product.

Regenerate using the Scientific Imagery Python environment:

```sh
python examples/data/nisar/generate-nisar.py
```

## NISAR interferometric layouts

`nisar/nisar-demo-rifg.h5`, `nisar/nisar-demo-runw.h5`, and
`nisar/nisar-demo-gunw.h5` demonstrate wrapped interferograms, unwrapped phase,
coherence, masks, ionospheric estimates, and offset layers. Open a file and use
**Metadata → NISAR layer**. Wrapped interferograms default to phase in degrees;
unwrapped phase remains a real-valued raster in radians.

At source row 2, column 3, unwrapped phase is `-0.25` radians. The complex wrapped
sample has phase `0.8` radians (about `45.84` degrees). GUNW's wrapped, unwrapped,
and offset sections have deliberately different grids to exercise layer switching.
The first sample is explicit fill; zeros elsewhere remain valid. These are
synthetic fixtures, not real interferometric acquisitions.

Regenerate with `python examples/data/nisar/generate-nisar-interferometry.py` or
the generators in this repository. See [supported quantities and limitations](../../docs/nisar.md#interferometric-products-rifg-runw-and-gunw).

## Standalone offset products

`nisar/nisar-demo-roff.h5` and `nisar/nisar-demo-goff.h5` demonstrate radar-grid
and geocoded offsets with their quality measurements and estimation layers.
Use **NISAR layer** to select a frequency, polarization, and measurement.

Regenerate both with:

```sh
python examples/data/nisar/generate-nisar-offsets.py
```

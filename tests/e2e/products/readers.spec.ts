import {
    clickRibbon,
    selectRibbonFor,
    createWorkspace,
    chooseFile
} from "../support/helpers";
import { test, expect, python } from "../support/fixtures";
import { existsSync, readdirSync, copyFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execute = promisify(execFile);

for (const kind of ["RSLC", "GSLC", "GCOV"]) {
    test(`NISAR ${kind} layers preserve source values, exports and saved selection`, async ({
        application,
        profile
    }) => {
        try {
            await execute(python, ["-c", "import h5py, numpy, rasterio"]);
        } catch {
            test.skip(
                true,
                "NISAR integration requires Scientific Imagery's HDF5 dependencies."
            );
        }

        const file = path.join(
            profile,
            kind === "GSLC" ? "nisar.hdf5" : "nisar.h5"
        );
        const archive = path.join(profile, "nisar.zip");

        await execute(python, [
            "-B",
            "-c",
            `import pathlib,runpy,sys,zipfile
file=pathlib.Path(sys.argv[2])
runpy.run_path(sys.argv[1])['write_nisar'](file,sys.argv[3],half=sys.argv[3]=='RSLC',width=8,height=4)
if sys.argv[3]=='GSLC':
 with zipfile.ZipFile(sys.argv[4],'w') as archive: archive.write(file,file.name)
 file.unlink()`,
            path.resolve("examples/data/nisar/generate-nisar.py"),
            file,
            kind,
            archive
        ]);

        const page = await application.firstWindow();
        const workspace = await createWorkspace(application, page, profile);

        await chooseFile(application, kind === "GSLC" ? archive : file);
        await clickRibbon(page, "Add Image");

        const image = page.getByRole("article", {
            name: path.basename(file),
            exact: true
        });
        const preview = image.getByRole("img", {
            name: path.basename(file),
            exact: true
        });

        await expect(preview).toBeVisible();

        await clickRibbon(page, "Metadata");

        await expect(image).toContainText(`NISAR ${kind}`);

        await clickRibbon(page, "Axes");

        await expect(
            image.getByRole("img", {
                name:
                    kind === "RSLC"
                        ? "Y axis: Zero-Doppler time (s)"
                        : "Y axis: Northing (m)",
                exact: true
            })
        ).toBeVisible();

        const selector = image.getByRole("combobox", { name: "NISAR layer" });

        await selector.click();
        await page
            .getByRole("option", {
                name:
                    kind === "GCOV"
                        ? "LSAR / B / HHHH (3)"
                        : "LSAR / B / HH (3)",
                exact: true
            })
            .click();

        await expect(image).toContainText(
            kind === "GCOV" ? "3 of 4" : "3 of 3"
        );
        await expect(preview).toBeVisible();

        const source =
            kind === "GSLC"
                ? path.join(
                      profile,
                      "imports",
                      readdirSync(path.join(profile, "imports"))[0]!,
                      path.basename(file)
                  )
                : file;
        const scaling = kind === "GCOV" ? undefined : ("real" as const);

        expect(
            await page.evaluate(
                ({ source, scaling }) =>
                    window.images!.pixel(
                        source,
                        "nova.nisar-reader",
                        1,
                        3,
                        scaling,
                        3
                    ),
                { source, scaling }
            )
        ).toMatchObject({ value: 20 });

        const slice = await page.evaluate(
            ({ source, scaling }) =>
                window.images!.slice(
                    source,
                    "nova.nisar-reader",
                    "horizontal",
                    1,
                    scaling,
                    3
                ),
            { source, scaling }
        );

        expect(slice.points[3]?.value).toBe(20);

        if (kind !== "GCOV") {
            await clickRibbon(page, "Scaling");
            await page
                .getByRole("menuitemradio", { name: "Real", exact: true })
                .click();

            await expect(image).toContainText("Real component");
        }

        for (const action of ["Crop", "Form SICD", "Create SIDD"]) {
            if (action !== "Crop") {
                await selectRibbonFor(page, "Metadata");

                await expect(
                    page.getByRole("button", { name: action, exact: true })
                ).toHaveCount(0);

                continue;
            }

            await selectRibbonFor(page, action);

            await expect(
                page.getByRole("button", { name: action, exact: true })
            ).toBeDisabled();
        }

        // Reopen from disk to verify persistence beyond the current widget state.
        await clickRibbon(page, "Close");
        await chooseFile(application, workspace);
        await clickRibbon(page, "Open");

        await expect(preview).toBeVisible();

        await clickRibbon(page, "Metadata");

        await expect(
            image.getByRole("combobox", { name: "NISAR layer" })
        ).toHaveValue(
            kind === "GCOV" ? "LSAR / B / HHHH (3)" : "LSAR / B / HH (3)"
        );

        if (kind !== "GCOV") {
            await expect(image).toContainText("Real component");
        }

        const output = path.join(profile, "nisar-display.png");

        await application.evaluate(({ dialog }, filePath) => {
            dialog.showSaveDialog = async () => ({ canceled: false, filePath });
        }, output);
        await clickRibbon(page, "Save");

        await expect.poll(() => existsSync(output)).toBe(true);
    });
}

test("full NISAR GCOV switches between diagonal power and complex covariance and restores its term", async ({
    application,
    profile
}) => {
    const source = path.join(profile, "full-gcov.h5");

    await execute(python, [
        "-B",
        "-c",
        "import runpy,sys; runpy.run_path(sys.argv[1])['write_nisar'](sys.argv[2],'GCOV',width=8,height=4,full_covariance=True)",
        path.resolve("examples/data/nisar/generate-nisar.py"),
        source
    ]);

    const page = await application.firstWindow();
    const workspace = await createWorkspace(application, page, profile);

    await chooseFile(application, source);
    await clickRibbon(page, "Add Image");

    const image = page.getByRole("article", {
        name: "full-gcov.h5",
        exact: true
    });
    const preview = image.getByRole("img", {
        name: "full-gcov.h5",
        exact: true
    });

    await expect(preview).toBeVisible();

    await clickRibbon(page, "Metadata");

    const selector = image.getByRole("combobox", { name: "NISAR layer" });

    await selector.click();
    await page
        .getByRole("option", { name: "LSAR / A / HHHV (9)", exact: true })
        .click();

    await expect(image).toContainText(
        "Stored complex GCOV covariance cross-term"
    );

    await clickRibbon(page, "Scaling");
    await page
        .getByRole("menuitemradio", { name: "Real", exact: true })
        .click();

    await expect(image).toContainText("Real component");
    expect(
        await page.evaluate(
            source =>
                window.images!.pixel(
                    source,
                    "nova.nisar-reader",
                    2,
                    3,
                    "imaginary",
                    9
                ),
            source
        )
    ).toMatchObject({ value: -20 });
    expect(
        (
            await page.evaluate(
                source =>
                    window.images!.slice(
                        source,
                        "nova.nisar-reader",
                        "horizontal",
                        2,
                        "real",
                        9
                    ),
                source
            )
        ).points[3]?.value
    ).toBe(20);

    await selector.click();
    await page
        .getByRole("option", { name: "LSAR / A / HHHH (1)", exact: true })
        .click();

    await expect(image).toContainText("Stored GCOV diagonal power");
    expect(
        await page.evaluate(
            source =>
                window.images!.pixel(
                    source,
                    "nova.nisar-reader",
                    2,
                    3,
                    undefined,
                    1
                ),
            source
        )
    ).toMatchObject({ value: 20 });

    await selector.click();
    await page
        .getByRole("option", { name: "LSAR / A / HHHV (9)", exact: true })
        .click();
    await clickRibbon(page, "Scaling");
    await page
        .getByRole("menuitemradio", { name: "Real", exact: true })
        .click();

    await expect(image).toContainText("Real component");

    // Reopen from disk to verify persistence beyond the current widget state.
    await clickRibbon(page, "Close");
    await chooseFile(application, workspace);
    await clickRibbon(page, "Open");

    await expect(preview).toBeVisible();

    await clickRibbon(page, "Metadata");

    await expect(selector).toHaveValue("LSAR / A / HHHV (9)");
    await expect(image).toContainText("Real component");

    const output = path.join(profile, "covariance.png");

    await application.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, output);
    await clickRibbon(page, "Save");

    await expect.poll(() => existsSync(output)).toBe(true);
});

for (const kind of ["RIFG", "RUNW", "GUNW"]) {
    test(`NISAR ${kind} interferometric quantities and grid selections restore and export`, async ({
        application,
        profile
    }) => {
        const source = path.join(profile, `${kind.toLowerCase()}.h5`);

        await execute(python, [
            "-B",
            "-c",
            "import runpy,sys; runpy.run_path(sys.argv[1])['write_insar'](sys.argv[2],sys.argv[3],width=8,height=4)",
            path.resolve(
                "examples/data/nisar/generate-nisar-interferometry.py"
            ),
            source,
            kind
        ]);

        const page = await application.firstWindow();
        const workspace = await createWorkspace(application, page, profile);

        await chooseFile(application, source);
        await clickRibbon(page, "Add Image");

        const image = page.getByRole("article", {
            name: path.basename(source),
            exact: true
        });
        const preview = image.getByRole("img", {
            name: path.basename(source),
            exact: true
        });

        await expect(preview).toBeVisible();

        await clickRibbon(page, "Metadata");

        await expect(image).toContainText(`NISAR ${kind}`);
        await expect(image).toContainText(
            kind === "RIFG" ? "Phase (degrees)" : "Unwrapped phase (radians)"
        );

        const first = await page.evaluate(
            ({ source, scaling }) =>
                window.images!.pixel(
                    source,
                    "nova.nisar-reader",
                    2,
                    3,
                    scaling,
                    1
                ),
            {
                source,
                scaling: kind === "RIFG" ? ("phase" as const) : undefined
            }
        );

        expect(first.value).toBeCloseTo(
            kind === "RIFG" ? (0.8 * 180) / Math.PI : -0.25,
            5
        );

        const section =
            kind === "GUNW" ? "unwrappedInterferogram" : "interferogram";
        const selector = image.getByRole("combobox", { name: "NISAR layer" });

        await selector.click();
        await page
            .getByRole("option", {
                name: `LSAR / A / HH / ${section} / coherenceMagnitude (2)`,
                exact: true
            })
            .click();

        await expect(image).toContainText("Coherence magnitude (unitless)");
        expect(
            (
                await page.evaluate(
                    source =>
                        window.images!.pixel(
                            source,
                            "nova.nisar-reader",
                            2,
                            3,
                            undefined,
                            2
                        ),
                    source
                )
            ).value
        ).toBeCloseTo(0.4, 6);

        let label = `LSAR / A / HH / ${section} / ${kind === "RIFG" ? "wrappedInterferogram" : "unwrappedPhase"} (1)`;

        if (kind === "GUNW") {
            label =
                "LSAR / A / HH / wrappedInterferogram / wrappedInterferogram (14)";
        }

        await selector.click();
        await page.getByRole("option", { name: label, exact: true }).click();

        await expect(image).toContainText(
            kind === "RUNW" ? "Unwrapped phase (radians)" : "Phase (degrees)"
        );

        await clickRibbon(page, "Axes");

        await expect(
            image.getByRole("img", {
                name:
                    kind === "GUNW"
                        ? "X axis: Easting (m)"
                        : "X axis: Slant range (m)",
                exact: true
            })
        ).toBeVisible();

        for (const action of ["Crop", "Form SICD", "Create SIDD"]) {
            if (action !== "Crop") {
                await selectRibbonFor(page, "Metadata");

                await expect(
                    page.getByRole("button", { name: action, exact: true })
                ).toHaveCount(0);

                continue;
            }

            await selectRibbonFor(page, action);

            await expect(
                page.getByRole("button", { name: action, exact: true })
            ).toBeDisabled();
        }

        // Reopen from disk to verify persistence beyond the current widget state.
        await clickRibbon(page, "Close");
        await chooseFile(application, workspace);
        await clickRibbon(page, "Open");

        await expect(preview).toBeVisible();

        await clickRibbon(page, "Metadata");

        await expect(selector).toHaveValue(label);
        await expect(image).toContainText(
            kind === "RUNW" ? "Unwrapped phase (radians)" : "Phase (degrees)"
        );

        const output = path.join(profile, "interferogram.png");

        await application.evaluate(({ dialog }, filePath) => {
            dialog.showSaveDialog = async () => ({ canceled: false, filePath });
        }, output);
        await clickRibbon(page, "Save");

        await expect.poll(() => existsSync(output)).toBe(true);
    });
}

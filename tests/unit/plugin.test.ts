import { test } from "node:test";
import assert from "node:assert/strict";
import plugin from "../../dist/index.js";

test("NISAR reader uses injected services and retains selectable source layers", async () => {
    const requests = [];
    const progress = [];
    let identity = "nisar";
    plugin.initialize({
        directory: "/plugins/nisar",
        scientific: { backendDirectory: "/nova/scientific/backend" },
        python: {
            async run(script, args, options) {
                requests.push({ script, args, options });
                options.onStderr?.("NOVA_LOAD_PRO");
                options.onStderr?.("GRESS:42\n");
                return {
                    stdout: args.includes("--identify")
                        ? JSON.stringify(identity)
                        : '{"width":8,"height":4,"productType":"nisar","supportsCrop":false}',
                    stderr: ""
                };
            }
        }
    });
    assert.equal(await plugin.canOpen("/source.h5", {}), true);
    identity = "other-mission";
    assert.equal(await plugin.canOpen("/other.h5", {}), false);
    const image = await plugin.open(
        "/source.h5",
        {},
        undefined,
        undefined,
        value => progress.push(value)
    );
    assert.equal(image.sourceSelectorLabel, "NISAR layer");
    assert.equal(image.supportsCrop, false);
    assert.notEqual(image.supportsNativeSave, false);
    assert.equal(image.productType, "nisar");
    assert.deepEqual(progress, [42]);
    assert.ok(
        requests.every(
            request =>
                request.script === "backend/runtime.py" &&
                request.args[0] === "/nova/scientific/backend"
        )
    );
    assert.ok(
        requests.every(
            request => request.options.requirements === "requirements.txt"
        )
    );
    await plugin.readPixel(
        "/source.h5",
        1,
        2,
        { managedDependencies: false, rasterBand: 5 },
        "power"
    );
    assert.equal(requests.at(-1).options.requirements, undefined);
    assert.deepEqual(requests.at(-1).args.slice(-2), ["--tiff-band", "5"]);
    const controller = new AbortController();
    await plugin.exportNumerical(
        "/source.h5",
        "/samples.npz",
        { format: "npz", signal: controller.signal },
        {}
    );
    assert.equal(requests.at(-1).options.signal, controller.signal);
});

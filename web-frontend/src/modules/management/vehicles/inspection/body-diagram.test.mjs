import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { bodyDiagramForSeats, bodyDiagramForVehicleType } from "./body-diagram.ts";
import { VAN_ARTWORK } from "./panels/van-artwork-paths.ts";
import * as carPaths from "./panels/vehicle-artwork-paths.ts";

const exports = {};
vm.runInNewContext(ts.transpileModule(
  readFileSync(new URL("./panels/VehiclePanelArtwork.tsx", import.meta.url), "utf8"),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } },
).outputText, {
  exports,
  require(name) {
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name === "./van-artwork-paths") return { VAN_ARTWORK };
    if (name === "./vehicle-artwork-paths") return carPaths;
    throw new Error(`Unexpected artwork dependency: ${name}`);
  },
});

test("selects vans at 10 seats and keeps smaller vehicles on car diagrams", () => {
  for (const seats of [1, 5, 9, "9"]) assert.equal(bodyDiagramForSeats(seats), "car");
  for (const seats of [10, 11, 20, "10"]) assert.equal(bodyDiagramForSeats(seats), "van");
  for (const seats of ["", undefined, null]) assert.equal(bodyDiagramForSeats(seats), "car");
});

test("vehicle type takes priority over seats, with the legacy fallback for unclassified and custom types", () => {
  for (const vehicleType of ["Sedan", "SUV", " sedan ", "sUv"]) {
    assert.equal(bodyDiagramForVehicleType(vehicleType, 12), "car");
  }
  for (const vehicleType of ["Van", " van ", "VAN"]) {
    assert.equal(bodyDiagramForVehicleType(vehicleType, 5), "van");
  }
  for (const vehicleType of [null, undefined, "", "Pickup"]) {
    assert.equal(bodyDiagramForVehicleType(vehicleType, 9), "car");
    assert.equal(bodyDiagramForVehicleType(vehicleType, 10), "van");
  }
});

test("renders each van view and its matching silhouette from the standalone SVG source", () => {
  for (const panel of ["front", "left", "rear", "right"]) {
    const source = readFileSync(new URL(`../../../../../public/vehicle-inspection/van-${panel}.svg`, import.meta.url), "utf8");
    const artwork = VAN_ARTWORK[panel];
    assert.equal(source.match(/<path id="artwork" d="([^"]+)"/)[1], artwork.path);
    assert.equal(source.match(/<path id="hit-region" d="([^"]+)"/)[1], artwork.hitPath);
    assert.equal(source.match(/<g transform="([^"]+)"/)[1], artwork.transform);
    assert.doesNotMatch(source, /<image|data:image/);
    const markup = renderToStaticMarkup(React.createElement("svg", null,
      React.createElement(exports.VehiclePanelHitRegion, { panel, bodyDiagram: "van" }),
      React.createElement(exports.VehiclePanelArtwork, { panel, bodyDiagram: "van" }),
    ));
    assert.ok(markup.includes(`d="${artwork.path}"`));
    assert.ok(markup.includes(`d="${artwork.hitPath}"`));
    assert.equal(markup.match(/data-vehicle-hit-region="true"/g)?.length, 1);
  }
  assert.notEqual(VAN_ARTWORK.left.path, VAN_ARTWORK.right.path);
});

test("retains the existing car artwork for all four panels", () => {
  for (const panel of ["front", "left", "rear", "right"]) {
    const markup = renderToStaticMarkup(React.createElement("svg", null,
      React.createElement(exports.VehiclePanelArtwork, { panel, bodyDiagram: "car" }),
    ));
    assert.ok(markup.includes(`d="${carPaths[`${panel.toUpperCase()}_VEHICLE_PATH`]}"`));
    assert.ok(!markup.includes(`d="${VAN_ARTWORK[panel].path}"`));
  }
});

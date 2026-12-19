import * as managementPortal from '../../../services/management/portal.ts';
managementPortal.setManagementApiUser({ roles: ['owner'] });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadSource(path, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require(name) {
    if (name === '@/services/management/portal') return managementPortal;
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  } });
  return exports;
}

const { conditionFromSnapshot } = loadSource("./update-condition-defaults.ts", {
  "@/validations/vehicle/schemas": { createVehicleConditionDefaults: () => ({
    odometer: "", fuel_level: null, comments: "", checklist_version: "", signature_data: "",
    checklist: { exterior: {}, interior: {}, equipment: {} },
    checklist_definition: { exterior: {}, interior: {}, equipment: {} }, markers: [],
  }) },
});
const { toConditionRequest } = loadSource("../../../services/vehicle/vehicle.service.ts", {
  "@/services/http": {},
});

const baseline = {
  id: "1", bodyDiagram: "car", odometer: 1250, fuelLevel: 6, comments: "Existing notes",
  checklist: { exterior: [{ key: "body", label: "Body", value: true }] },
  markers: [{ id: "old-marker", sequenceNumber: 1, panel: "left", xPosition: 50, yPosition: 55, issueType: "scratch", description: "Old scratch" }],
  signatures: [{ id: "old-signature", signerName: "Synthetic inspector" }],
};

test("changing the body retains readings and checklist but requires fresh markers and signature", () => {
  const before = JSON.stringify(baseline);
  const next = conditionFromSnapshot(baseline, "van");
  assert.equal(next.body_diagram, "van");
  assert.equal(next.odometer, "1250");
  assert.equal(next.fuel_level, 6);
  assert.equal(next.comments, "Existing notes");
  assert.equal(next.checklist.exterior.body, true);
  assert.equal(next.checklist_definition.exterior.body, "Body");
  assert.equal(next.markers.length, 0);
  assert.equal(next.signature_data, "");
  assert.equal(JSON.stringify(baseline), before);
});

test("keeping the same body carries forward independent markers for review and requires a new signature", () => {
  const next = conditionFromSnapshot(baseline, "car");
  assert.equal(next.markers.length, 1);
  assert.notEqual(next.markers[0], baseline.markers[0]);
  next.markers[0].description = "Updated scratch";
  assert.equal(baseline.markers[0].description, "Old scratch");
  assert.equal(next.signature_data, "");
  assert.equal(conditionFromSnapshot({ ...baseline, bodyDiagram: "van" }, "car").markers.length, 0);
});

test("the shared update/maintenance mapper submits reviewed body context without marker record ids", () => {
  const request = toConditionRequest(conditionFromSnapshot(baseline, "car"));
  assert.equal(request.body_diagram, "car");
  assert.equal(request.odometer, 1250);
  assert.equal(request.markers[0].x_position, 50);
  assert.equal(request.markers[0].y_position, 55);
  assert.equal(request.markers[0].id, undefined);
  const oldClientValues = conditionFromSnapshot(baseline, "car");
  delete oldClientValues.body_diagram;
  assert.equal("body_diagram" in toConditionRequest(oldClientValues), false);
});

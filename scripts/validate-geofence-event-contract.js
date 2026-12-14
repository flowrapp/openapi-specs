#!/usr/bin/env node

// Usage: node scripts/validate-geofence-event-contract.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");

const root = path.resolve(__dirname, "..");

function readSpec(api) {
  return yaml.load(fs.readFileSync(path.join(root, `api/${api}/rest/open-api-rest.yml`), "utf8"));
}

function resolveRef(file, ref) {
  const [relative, pointer] = ref.split("#");
  const target = path.resolve(path.dirname(file), relative || path.basename(file));
  const document = yaml.load(fs.readFileSync(target, "utf8"));
  return {
    file: target,
    value: pointer.split("/").slice(1).reduce((node, key) => node[key], document),
  };
}

const apiCases = [
  {
    name: "main-api",
    schemaFile: "api/main-api/rest/v1/components/geofenceEvents/components.yml",
    schemaPointer: "#/components/schemas/GeofenceEventRequestDTO",
    rootFile: "api/main-api/rest/open-api-rest.yml",
    paths: [
      "/api/v1/businesses/{businessId}/geofence-events/{eventId}",
      "/api/v1/device/businesses/{businessId}/geofence-events/{eventId}",
    ],
  },
  {
    name: "bff-api",
    schemaFile: "api/bff-api/rest/v1/components/worker/components.yml",
    schemaPointer: "#/components/schemas/GeofenceEventRequestDTO",
    rootFile: "api/bff-api/rest/open-api-rest.yml",
    paths: [
      "/api/v1/worker/businesses/{businessId}/geofence-events/{eventId}",
      "/api/v1/device/businesses/{businessId}/geofence-events/{eventId}",
    ],
  },
];

const contractSchemas = [];
for (const api of apiCases) {
  const schemaFile = path.join(root, api.schemaFile);
  const schema = resolveRef(schemaFile, api.schemaPointer).value;
  assert.equal(schema.additionalProperties, false, `${api.name}: request remains closed to undeclared fields`);
  assert.deepEqual(schema.required, ["deviceId", "type", "occurredAt"], `${api.name}: zone id stays optional`);
  assert.deepEqual(Object.keys(schema.properties), ["deviceId", "geofenceZoneId", "type", "occurredAt"]);
  assert.deepEqual(
    {
      type: schema.properties.geofenceZoneId.type,
      format: schema.properties.geofenceZoneId.format,
      minimum: schema.properties.geofenceZoneId.minimum,
    },
    { type: "integer", format: "int64", minimum: 1 },
  );
  assert.match(schema.properties.geofenceZoneId.description, /Do not infer this identifier from coordinates/i);
  assert.match(schema.properties.occurredAt.description, /does not constrain\s+fractional-second precision/i);
  assert.deepEqual(schema.properties.type.enum, ["ENTER", "DWELL", "EXIT"]);
  assert.equal(schema.properties.occurredAt.format, "date-time");

  const rootFile = path.join(root, api.rootFile);
  const spec = readSpec(api.name);
  for (const route of api.paths) {
    const pathItem = resolveRef(rootFile, spec.paths[route].$ref).value;
    assert.ok(pathItem.put, `${api.name}: ${route} remains a PUT operation`);
    assert.equal(pathItem.put.parameters.find(parameter => parameter.name === "eventId")?.required, true);
    const requestBody = resolveRef(
      resolveRef(rootFile, spec.paths[route].$ref).file,
      pathItem.put.requestBody.content["application/json"].schema.$ref,
    ).value;
    assert.deepEqual(requestBody.required, schema.required, `${api.name}: ${route} uses the compatible event DTO`);
  }
  contractSchemas.push(schema);
}

assert.deepEqual(
  contractSchemas[0].properties.geofenceZoneId,
  contractSchemas[1].properties.geofenceZoneId,
  "Main and BFF must expose the same optional zone identifier",
);
assert.deepEqual(
  contractSchemas[0].required,
  contractSchemas[1].required,
  "Main and BFF must preserve the same required request fields",
);
console.log("Geofence event contracts remain aligned and compatible with requests that omit geofenceZoneId.");

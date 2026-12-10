// A small JSON Schema validator: just the keywords Division's schemas use,
// so the bridge stays dependency-free. Supported: type, const, enum,
// required, properties, additionalProperties, items, minimum, minLength,
// pattern, allOf, $ref (local "#/..." only). "format" is treated as an
// annotation (the schema pairs it with a pattern). Unknown keywords throw,
// so the schema can't silently use something this doesn't check.
//
// CI also validates the fixtures with a full validator (ajv) as a cross-check.

import { readFileSync } from "node:fs";

const ANNOTATIONS = new Set(["$schema", "$id", "$defs", "title", "description", "format", "$comment", "examples"]);
const KEYWORDS = new Set(["type", "const", "enum", "required", "properties", "additionalProperties", "items",
  "minimum", "minLength", "pattern", "allOf", "$ref"]);

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

function matchesType(v, t) {
  const actual = typeOf(v);
  return actual === t || (t === "number" && actual === "integer");
}

function resolveRef(root, ref) {
  if (!ref.startsWith("#/")) throw new Error(`Only local $ref is supported: ${ref}`);
  return ref.slice(2).split("/").reduce((node, key) => {
    if (!node || !(key in node)) throw new Error(`Unresolvable $ref: ${ref}`);
    return node[key];
  }, root);
}

function check(root, schema, value, at, errors) {
  if (schema === true) return;
  if (schema === false) { errors.push(`${at} is not allowed`); return; }
  for (const k of Object.keys(schema)) {
    if (!KEYWORDS.has(k) && !ANNOTATIONS.has(k)) throw new Error(`Unsupported schema keyword "${k}" at ${at}`);
  }

  if (schema.$ref) check(root, resolveRef(root, schema.$ref), value, at, errors);
  if (schema.allOf) for (const s of schema.allOf) check(root, s, value, at, errors);

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(value, t))) {
      errors.push(`${at} should be ${types.join(" or ")}, got ${typeOf(value)}`);
      return; // further checks would only repeat the problem
    }
  }
  if ("const" in schema && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push(`${at} should be ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    errors.push(`${at} should be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`);
  }
  if (typeof value === "number" && "minimum" in schema && value < schema.minimum) {
    errors.push(`${at} should be at least ${schema.minimum}`);
  }
  if (typeof value === "string") {
    if ("minLength" in schema && value.length < schema.minLength) errors.push(`${at} should not be empty`);
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) {
      errors.push(`${at} doesn't match the expected pattern (${JSON.stringify(value)})`);
    }
  }
  if (typeOf(value) === "object") {
    for (const r of schema.required || []) {
      if (!(r in value)) errors.push(`${at}.${r} is missing`);
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (k in props) check(root, props[k], v, `${at}.${k}`, errors);
      else if ("additionalProperties" in schema) check(root, schema.additionalProperties, v, `${at}.${k}`, errors);
    }
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach((item, i) => check(root, schema.items, item, `${at}[${i}]`, errors));
  }
}

// Returns a list of readable problems; empty means valid.
export function validate(schema, value) {
  const errors = [];
  check(schema, schema, value, "manifest", errors);
  return errors;
}

export const manifestSchemaV1 = JSON.parse(
  readFileSync(new URL("../schema/division-manifest-1.schema.json", import.meta.url), "utf8"),
);

export const manifestSchemaV2 = JSON.parse(
  readFileSync(new URL("../schema/division-manifest-2.schema.json", import.meta.url), "utf8"),
);

// Formats the bridge accepts, and the schema file for each. @2 is a draft
// (ADR-0006) made only when the exporter's experimental option is on.
export const SCHEMAS = {
  "division-manifest@1": { schema: manifestSchemaV1, file: "schema/division-manifest-1.schema.json" },
  "division-manifest@2": { schema: manifestSchemaV2, file: "schema/division-manifest-2.schema.json" },
};

// Schema (chosen by `format`) plus the one rule JSON Schema can't express:
// count matches components. Without a known format, @1 reports the problem.
export function validateManifest(manifest) {
  const known = manifest && SCHEMAS[manifest.format];
  const errors = validate(known ? known.schema : manifestSchemaV1, manifest);
  if (errors.length === 0 && manifest.count !== manifest.components.length) {
    errors.push(`manifest.count is ${manifest.count} but there are ${manifest.components.length} components`);
  }
  return errors;
}

"use strict";

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const ROOT_DIR = path.resolve(__dirname, "..");
const UIFACTORY_DIR = path.join(ROOT_DIR, "TSCore", "src", "com", "uifactory");
const SCHEMA_OUT = path.join(ROOT_DIR, "AIGuideKit", "uifactory-layout.schema.json");
const DEMO_LAYOUT_DIR = path.join(ROOT_DIR, "demo", "uifactory", "res", "layout");

// Collect all I*Config.ts files recursively under UIFACTORY_DIR + entity.d.ts for shared global types (e.g. ISkeletonPlay, PlaySkeletonFrame)
const ENTITY_DTS = path.join(ROOT_DIR, "TSCore", "src", "entity.d.ts");
function collectConfigFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectConfigFiles(fullPath, out);
    } else if (entry.isFile() && /^I.*Config\.ts$/.test(entry.name)) {
      out.push(fullPath);
    }
  }
  return out;
}
const configFiles = collectConfigFiles(UIFACTORY_DIR);
if (fs.existsSync(ENTITY_DTS)) {
  configFiles.push(ENTITY_DTS);
}

const program = ts.createProgram(configFiles, {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.CommonJS,
  strict: true,
  noEmit: true,
  skipLibCheck: true
});
const checker = program.getTypeChecker();

const interfaceMap = new Map();
const typeAliasMap = new Map();
const externalInterfaceMap = new Map();
const externalTypeAliasMap = new Map();
const referencedExternalTypes = new Set();

for (const sf of program.getSourceFiles()) {
  const norm = sf.fileName.replace(/\\/g, "/");
  if (norm.includes("/TSCore/src/com/uifactory/")) {
    ts.forEachChild(sf, (node) => {
      if (ts.isInterfaceDeclaration(node)) {
        interfaceMap.set(node.name.text, node);
      } else if (ts.isTypeAliasDeclaration(node)) {
        typeAliasMap.set(node.name.text, node);
      }
    });
  } else if (norm.endsWith("/TSCore/src/entity.d.ts")) {
    ts.forEachChild(sf, (node) => {
      if (ts.isInterfaceDeclaration(node)) {
        externalInterfaceMap.set(node.name.text, node);
      } else if (ts.isTypeAliasDeclaration(node)) {
        externalTypeAliasMap.set(node.name.text, node);
      }
    });
  }
}

function getJsDocComment(node) {
  const docs = ts.getJSDocCommentsAndTags(node);
  const parts = [];
  for (const d of docs) {
    if (ts.isJSDoc(d) && d.comment) {
      const text = typeof d.comment === "string"
        ? d.comment
        : d.comment.map((c) => c.text || "").join("");
      if (text.trim()) parts.push(text.trim());
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function typeNodeToSchema(typeNode, depth = 0) {
  if (!typeNode || depth > 12) return {};

  switch (typeNode.kind) {
    case ts.SyntaxKind.StringKeyword:
      return { type: "string" };
    case ts.SyntaxKind.NumberKeyword:
      return { type: "number" };
    case ts.SyntaxKind.BooleanKeyword:
      return { type: "boolean" };
    case ts.SyntaxKind.AnyKeyword:
    case ts.SyntaxKind.UnknownKeyword:
      return {};
    case ts.SyntaxKind.NullKeyword:
      return { type: "null" };
    case ts.SyntaxKind.UndefinedKeyword:
    case ts.SyntaxKind.VoidKeyword:
      return {};
  }

  if (ts.isLiteralTypeNode(typeNode)) {
    const lit = typeNode.literal;
    if (ts.isStringLiteral(lit)) return { type: "string", const: lit.text };
    if (ts.isNumericLiteral(lit)) return { type: "number", const: Number(lit.text) };
    if (lit.kind === ts.SyntaxKind.TrueKeyword) return { type: "boolean", const: true };
    if (lit.kind === ts.SyntaxKind.FalseKeyword) return { type: "boolean", const: false };
    if (lit.kind === ts.SyntaxKind.NullKeyword) return { type: "null" };
    if (ts.isPrefixUnaryExpression(lit) && ts.isNumericLiteral(lit.operand)) {
      const val = Number(lit.operand.text);
      return { type: "number", const: lit.operator === ts.SyntaxKind.MinusToken ? -val : val };
    }
  }

  if (ts.isParenthesizedTypeNode(typeNode)) {
    return typeNodeToSchema(typeNode.type, depth + 1);
  }

  if (ts.isArrayTypeNode(typeNode)) {
    return {
      type: "array",
      items: typeNodeToSchema(typeNode.elementType, depth + 1)
    };
  }

  if (ts.isTupleTypeNode(typeNode)) {
    return {
      type: "array",
      items: typeNode.elements.map((e) => typeNodeToSchema(e, depth + 1)),
      minItems: typeNode.elements.length,
      maxItems: typeNode.elements.length
    };
  }

  if (ts.isFunctionTypeNode(typeNode)) {
    return { $ignoreRuntime: true };
  }

  if (ts.isUnionTypeNode(typeNode)) {
    const branches = typeNode.types
      .filter((t) => t.kind !== ts.SyntaxKind.UndefinedKeyword)
      .map((t) => typeNodeToSchema(t, depth + 1))
      .filter((s) => Object.keys(s).length > 0);

    // Filter out runtime FGUI/Laya/Callback object references
    const jsonBranches = branches.filter((b) => !b.$ignoreRuntime);
    if (jsonBranches.length === 0) {
      return branches.length > 0 ? { $ignoreRuntime: true } : {};
    }
    if (jsonBranches.length === 1) return jsonBranches[0];

    // Collapse pure string/number const enums
    if (jsonBranches.every((b) => b.type === "string" && b.const !== undefined)) {
      return { type: "string", enum: jsonBranches.map((b) => b.const) };
    }
    if (jsonBranches.every((b) => b.type === "number" && b.const !== undefined)) {
      return { type: "number", enum: jsonBranches.map((b) => b.const) };
    }

    return { anyOf: jsonBranches };
  }

  if (ts.isTypeReferenceNode(typeNode)) {
    const name = typeNode.typeName.getText();
    if (name === "Array" && typeNode.typeArguments && typeNode.typeArguments.length === 1) {
      return {
        type: "array",
        items: typeNodeToSchema(typeNode.typeArguments[0], depth + 1)
      };
    }
    if (name === "Record" && typeNode.typeArguments && typeNode.typeArguments.length === 2) {
      return {
        type: "object",
        additionalProperties: typeNodeToSchema(typeNode.typeArguments[1], depth + 1)
      };
    }
    if (name === "Omit" && typeNode.typeArguments && typeNode.typeArguments.length === 2) {
      const omitKeys = extractLiteralKeys(typeNode.typeArguments[1]);
      const baseMembers = collectMembersFromTypeNode(typeNode.typeArguments[0]);
      const filteredMembers = baseMembers.filter((m) => {
        if (!ts.isPropertySignature(m) || !m.name) return true;
        const propName = ts.isIdentifier(m.name) ? m.name.text : m.name.getText().replace(/['"]/g, "");
        return !omitKeys.has(propName);
      });
      return membersToObjectSchema(filteredMembers, depth + 1);
    }
    if (
      name.startsWith("fgui.") ||
      name.startsWith("Laya.") ||
      name === "ParamHandler" ||
      name === "ProgressHandler" ||
      name === "Map" ||
      name === "Set"
    ) {
      return { $ignoreRuntime: true };
    }
    if (interfaceMap.has(name) || typeAliasMap.has(name)) {
      return { $ref: `#/$defs/${name}` };
    }
    if (externalInterfaceMap.has(name) || externalTypeAliasMap.has(name)) {
      referencedExternalTypes.add(name);
      return { $ref: `#/$defs/${name}` };
    }
    return {};
  }

  if (ts.isTypeLiteralNode(typeNode)) {
    return membersToObjectSchema(typeNode.members, depth + 1);
  }

  if (ts.isIntersectionTypeNode(typeNode)) {
    const mergedProps = {};
    const mergedReq = new Set();
    let mergedDesc = "";
    const unresolvedRefs = [];

    for (const part of typeNode.types) {
      const partSchema = typeNodeToSchema(part, depth + 1);
      if (partSchema.$ref) {
        unresolvedRefs.push(partSchema);
      } else if (partSchema.type === "object" && partSchema.properties) {
        Object.assign(mergedProps, partSchema.properties);
        if (Array.isArray(partSchema.required)) {
          partSchema.required.forEach((r) => mergedReq.add(r));
        }
      } else if (partSchema.allOf) {
        partSchema.allOf.forEach((sub) => unresolvedRefs.push(sub));
      }
      if (partSchema.description && !mergedDesc) {
        mergedDesc = partSchema.description;
      }
    }

    if (unresolvedRefs.length > 0 && Object.keys(mergedProps).length > 0) {
      const literalObj = { type: "object", properties: mergedProps };
      if (mergedReq.size > 0) literalObj.required = Array.from(mergedReq);
      return { allOf: [...unresolvedRefs, literalObj] };
    }
    if (unresolvedRefs.length > 0) {
      return unresolvedRefs.length === 1 ? unresolvedRefs[0] : { allOf: unresolvedRefs };
    }
    const obj = { type: "object", properties: mergedProps };
    if (mergedReq.size > 0) obj.required = Array.from(mergedReq);
    if (mergedDesc) obj.description = mergedDesc;
    return obj;
  }

  return {};
}

function membersToObjectSchema(members, depth = 0) {
  const properties = {};
  const required = new Set();
  let additionalProperties;

  for (const m of members) {
    if (ts.isIndexSignatureDeclaration(m)) {
      additionalProperties = typeNodeToSchema(m.type, depth + 1);
      continue;
    }
    if (!ts.isPropertySignature(m) || !m.name) continue;
    const propName = ts.isIdentifier(m.name) ? m.name.text : m.name.getText().replace(/['"]/g, "");
    const propSchema = typeNodeToSchema(m.type, depth + 1);
    if (propSchema.$ignoreRuntime) continue;

    const doc = getJsDocComment(m);
    if (doc) propSchema.description = doc;

    properties[propName] = propSchema;
    if (!m.questionToken) {
      required.add(propName);
    } else {
      required.delete(propName);
    }
  }

  const obj = { type: "object", properties };
  if (required.size > 0) obj.required = Array.from(required);
  if (additionalProperties !== undefined) obj.additionalProperties = additionalProperties;
  return obj;
}

function extractLiteralKeys(typeNode) {
  const keys = new Set();
  if (!typeNode) return keys;
  if (ts.isLiteralTypeNode(typeNode) && ts.isStringLiteral(typeNode.literal)) {
    keys.add(typeNode.literal.text);
  } else if (ts.isUnionTypeNode(typeNode)) {
    for (const t of typeNode.types) {
      for (const k of extractLiteralKeys(t)) keys.add(k);
    }
  }
  return keys;
}

function collectMembersFromTypeNode(typeNode, visited = new Set()) {
  if (!typeNode) return [];
  if (ts.isParenthesizedTypeNode(typeNode)) {
    return collectMembersFromTypeNode(typeNode.type, visited);
  }
  if (ts.isTypeLiteralNode(typeNode)) {
    return Array.from(typeNode.members);
  }
  if (ts.isIntersectionTypeNode(typeNode)) {
    let members = [];
    for (const part of typeNode.types) {
      members = members.concat(collectMembersFromTypeNode(part, visited));
    }
    return members;
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const name = typeNode.typeName.getText();
    if (name === "Omit" && typeNode.typeArguments && typeNode.typeArguments.length === 2) {
      const omitKeys = extractLiteralKeys(typeNode.typeArguments[1]);
      return collectMembersFromTypeNode(typeNode.typeArguments[0], visited).filter((m) => {
        if (!ts.isPropertySignature(m) || !m.name) return true;
        const propName = ts.isIdentifier(m.name) ? m.name.text : m.name.getText().replace(/['"]/g, "");
        return !omitKeys.has(propName);
      });
    }
    const baseIface = interfaceMap.get(name) || externalInterfaceMap.get(name);
    if (baseIface) {
      return collectAllMembers(baseIface, visited);
    }
    const baseAlias = typeAliasMap.get(name) || externalTypeAliasMap.get(name);
    if (baseAlias && !visited.has(name)) {
      visited.add(name);
      return collectMembersFromTypeNode(baseAlias.type, visited);
    }
  }
  return [];
}

function collectAllMembers(iface, visited = new Set()) {
  if (!iface || visited.has(iface.name.text)) return [];
  visited.add(iface.name.text);

  let members = [];
  if (iface.heritageClauses) {
    for (const hc of iface.heritageClauses) {
      if (hc.token === ts.SyntaxKind.ExtendsKeyword) {
        for (const t of hc.types) {
          const baseName = t.expression.getText();
          if (baseName === "Omit" && t.typeArguments && t.typeArguments.length === 2) {
            const omitKeys = extractLiteralKeys(t.typeArguments[1]);
            const omittedBaseMembers = collectMembersFromTypeNode(t.typeArguments[0], visited).filter((m) => {
              if (!ts.isPropertySignature(m) || !m.name) return true;
              const propName = ts.isIdentifier(m.name) ? m.name.text : m.name.getText().replace(/['"]/g, "");
              return !omitKeys.has(propName);
            });
            members = members.concat(omittedBaseMembers);
            continue;
          }
          const baseIface = interfaceMap.get(baseName) || externalInterfaceMap.get(baseName);
          if (baseIface) {
            members = members.concat(collectAllMembers(baseIface, visited));
          }
        }
      }
    }
  }
  members = members.concat(iface.members);
  return members;
}

// Build $defs
const defs = {};

for (const [name, aliasNode] of typeAliasMap.entries()) {
  const s = typeNodeToSchema(aliasNode.type, 0);
  const doc = getJsDocComment(aliasNode);
  if (doc) s.description = doc;
  defs[name] = s;
}

for (const [name, iface] of interfaceMap.entries()) {
  // Flatten inherited members for clean IDE autocomplete and validation
  const allMembers = collectAllMembers(iface);
  const obj = membersToObjectSchema(allMembers, 0);
  const doc = getJsDocComment(iface);
  if (doc) obj.description = doc;
  defs[name] = obj;
}

// Iteratively resolve referenced external types from entity.d.ts (e.g. ISkeletonPlay, PlaySkeletonFrame)
const processedExternal = new Set();
while (true) {
  const pending = Array.from(referencedExternalTypes).filter((n) => !processedExternal.has(n));
  if (pending.length === 0) break;
  for (const name of pending) {
    processedExternal.add(name);
    if (externalTypeAliasMap.has(name)) {
      const aliasNode = externalTypeAliasMap.get(name);
      const s = typeNodeToSchema(aliasNode.type, 0);
      const doc = getJsDocComment(aliasNode);
      if (doc) s.description = doc;
      defs[name] = s;
    } else if (externalInterfaceMap.has(name)) {
      const iface = externalInterfaceMap.get(name);
      const allMembers = collectAllMembers(iface);
      const obj = membersToObjectSchema(allMembers, 0);
      const doc = getJsDocComment(iface);
      if (doc) obj.description = doc;
      defs[name] = obj;
    }
  }
}

// Clean any temporary $ignoreRuntime markers recursively
function stripInternalFlags(obj) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach(stripInternalFlags);
    return;
  }
  delete obj.$ignoreRuntime;
  for (const k of Object.keys(obj)) {
    stripInternalFlags(obj[k]);
  }
}
stripInternalFlags(defs);

const rootSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://raw.githubusercontent.com/boge-mvp/TypeScriptLib/refs/heads/master/AIGuideKit/uifactory-layout.schema.json",
  title: "UIFactory Layout & Element Configuration Schema",
  description: "Auto-generated from TSCore/src/com/uifactory/config/I*Config.ts. Do not edit manually; run `node scripts/gen-uifactory-schema.js`.",
  $ref: "#/$defs/IElementConfig",
  $defs: defs
};

fs.writeFileSync(SCHEMA_OUT, JSON.stringify(rootSchema, null, 2) + "\n", "utf8");
console.log(`[PASS] Generated ${path.relative(ROOT_DIR, SCHEMA_OUT)} with ${Object.keys(defs).length} definitions.`);

// ============================================================================
// Built-in lightweight validator against demo/uifactory/res/layout/*.json
// ============================================================================
function resolveRef(schema, root) {
  if (!schema || !schema.$ref) return schema;
  const defName = schema.$ref.replace(/^#\/\$defs\//, "");
  return root.$defs[defName] || {};
}

function validateValue(val, schema, root, pathStr, errors) {
  if (!schema || Object.keys(schema).length === 0) return;
  if (schema.$ref) {
    validateValue(val, resolveRef(schema, root), root, pathStr, errors);
    return;
  }

  if (schema.allOf) {
    for (const part of schema.allOf) {
      validateValue(val, part, root, pathStr, errors);
    }
    return;
  }

  if (schema.anyOf) {
    const branchErrors = [];
    for (const branch of schema.anyOf) {
      const subErrs = [];
      validateValue(val, branch, root, pathStr, subErrs);
      if (subErrs.length === 0) return;
      branchErrors.push(subErrs);
    }
    // Report concise error from closest matching branch (e.g. matching `type` literal)
    const valType = val && typeof val === "object" && !Array.isArray(val) ? val.type : undefined;
    let bestErrs = branchErrors[0];
    if (valType !== undefined) {
      for (let i = 0; i < branchErrors.length; i++) {
        if (!branchErrors[i].some((e) => e.startsWith(`${pathStr}.type:`))) {
          bestErrs = branchErrors[i];
          break;
        }
      }
    }
    errors.push(...bestErrs);
    return;
  }

  if (schema.const !== undefined && val !== schema.const) {
    errors.push(`${pathStr}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(val)}`);
    return;
  }
  if (schema.enum !== undefined && !schema.enum.includes(val)) {
    errors.push(`${pathStr}: value ${JSON.stringify(val)} not in enum [${schema.enum.join(", ")}]`);
    return;
  }

  if (schema.type === "string" && typeof val !== "string") {
    errors.push(`${pathStr}: expected string, got ${typeof val}`);
  } else if (schema.type === "number" && typeof val !== "number") {
    errors.push(`${pathStr}: expected number, got ${typeof val}`);
  } else if (schema.type === "boolean" && typeof val !== "boolean") {
    errors.push(`${pathStr}: expected boolean, got ${typeof val}`);
  } else if (schema.type === "null" && val !== null) {
    errors.push(`${pathStr}: expected null, got ${typeof val}`);
  } else if (schema.type === "array") {
    if (!Array.isArray(val)) {
      errors.push(`${pathStr}: expected array, got ${typeof val}`);
      return;
    }
    if (Array.isArray(schema.items)) {
      for (let i = 0; i < Math.min(val.length, schema.items.length); i++) {
        validateValue(val[i], schema.items[i], root, `${pathStr}[${i}]`, errors);
      }
    } else if (schema.items) {
      for (let i = 0; i < val.length; i++) {
        validateValue(val[i], schema.items, root, `${pathStr}[${i}]`, errors);
      }
    }
  } else if (schema.type === "object") {
    if (!val || typeof val !== "object" || Array.isArray(val)) {
      errors.push(`${pathStr}: expected object, got ${Array.isArray(val) ? "array" : typeof val}`);
      return;
    }
    if (schema.required) {
      for (const req of schema.required) {
        if (val[req] === undefined) {
          errors.push(`${pathStr}: missing required property "${req}"`);
        }
      }
    }
    for (const k of Object.keys(val)) {
      if (schema.properties && schema.properties[k]) {
        validateValue(val[k], schema.properties[k], root, `${pathStr}.${k}`, errors);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        validateValue(val[k], schema.additionalProperties, root, `${pathStr}.${k}`, errors);
      }
    }
  }
}

function validatePanelLayoutSemantics(node, pathStr, errors) {
  if (!node || typeof node !== "object") return;
  if (node.type !== "flexbox" && Array.isArray(node.elements)) {
    for (let i = 0; i < node.elements.length; i++) {
      const child = node.elements[i];
      if (!child || typeof child !== "object") continue;
      const childPath = `${pathStr}.elements[${i}](${child.name || child.type || "unknown"})`;
      if (child.layout && typeof child.layout === "object") {
        const l = child.layout;
        const hasLeftPct = l.leftPercent !== undefined;
        const hasRightPct = l.rightPercent !== undefined;
        const hasAlignX = l.alignX !== undefined;
        if ((hasLeftPct || hasRightPct) && hasAlignX) {
          errors.push(`${childPath}.layout: horizontal percentage positioning and alignX cannot be used together`);
        }
        const hasTopPct = l.topPercent !== undefined;
        const hasBottomPct = l.bottomPercent !== undefined;
        const hasAlignY = l.alignY !== undefined;
        if ((hasTopPct || hasBottomPct) && hasAlignY) {
          errors.push(`${childPath}.layout: vertical percentage positioning and alignY cannot be used together`);
        }
        const needsParentW = hasLeftPct || hasRightPct || l.alignX === "center" || l.alignX === "right";
        if (needsParentW && node.width === undefined) {
          errors.push(`${childPath}.layout: requires parent width, but parent container at ${pathStr} has undefined width`);
        }
        const needsParentH = hasTopPct || hasBottomPct || l.alignY === "middle" || l.alignY === "bottom";
        if (needsParentH && node.height === undefined) {
          errors.push(`${childPath}.layout: requires parent height, but parent container at ${pathStr} has undefined height`);
        }
      }
      if (Array.isArray(child.elements)) {
        validatePanelLayoutSemantics(child, childPath, errors);
      }
    }
  }
}

const layoutFiles = fs.readdirSync(DEMO_LAYOUT_DIR).filter((f) => f.endsWith(".json"));
let failedCount = 0;
for (const file of layoutFiles) {
  const fullPath = path.join(DEMO_LAYOUT_DIR, file);
  const data = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  const errs = [];
  validateValue(data, rootSchema, rootSchema, file, errs);
  validatePanelLayoutSemantics(data, file, errs);
  if (errs.length > 0) {
    failedCount++;
    console.error(`[FAIL] ${file}:\n  - ${errs.slice(0, 10).join("\n  - ")}`);
  }
}

if (failedCount > 0) {
  process.exitCode = 1;
} else {
  console.log(`[PASS] Validated all ${layoutFiles.length} layout JSON files in demo/uifactory/res/layout/ against schema (0 errors).`);
}

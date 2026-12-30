'use strict';

const fs = require('fs');
const path = require('path');

/**
 * 计算 Levenshtein 最小编辑距离
 */
function levenshteinDistance(a, b) {
    const m = a.length;
    const n = b.length;
    const d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 0; j <= n; j++) d[0][j] = j;

    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(
                d[i - 1][j] + 1,        // deletion
                d[i][j - 1] + 1,        // insertion
                d[i - 1][j - 1] + cost  // substitution
            );
        }
    }
    return d[m][n];
}

/**
 * 在候选列表中查找最接近的拼写建议
 * @param {string} typo 
 * @param {string[]|Iterable<string>} candidates 
 * @param {number} maxDist 
 * @returns {string|null}
 */
function findClosestSuggestion(typo, candidates, maxDist = 3) {
    let bestCandidate = null;
    let minDist = maxDist + 1;
    for (const c of candidates) {
        if (c === typo) return c;
        const dist = levenshteinDistance(typo.toLowerCase(), c.toLowerCase());
        if (dist < minDist) {
            minDist = dist;
            bestCandidate = c;
        }
    }
    return bestCandidate;
}

/**
 * 轻量递归下降 JSON AST 行列号解析器
 * 在无第三方外部库依赖下，将 JSON 文本解析为 JS 对象，并记录每个属性 key 与 value 的行号与列号 (1-based)。
 * @param {string} text 
 * @returns {{ data: any, locMap: Map<string, { line: number, column: number }>, error?: string }}
 */
function parseJsonWithLoc(text) {
    let index = 0;
    const len = text.length;
    const locMap = new Map();

    function getLoc(pos) {
        let line = 1;
        let col = 1;
        for (let i = 0; i < pos; i++) {
            if (text[i] === '\n') {
                line++;
                col = 1;
            } else if (text[i] === '\r') {
                // skip
            } else {
                col++;
            }
        }
        return { line, column: col };
    }

    function skipWhitespace() {
        while (index < len) {
            const ch = text[index];
            if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
                index++;
            } else {
                break;
            }
        }
    }

    function parseString() {
        const startPos = index;
        if (text[index] !== '"') {
            throw new Error(`Expected '"' at index ${index} (${JSON.stringify(getLoc(index))})`);
        }
        index++; // skip '"'
        let str = '';
        while (index < len) {
            const ch = text[index];
            if (ch === '"') {
                index++;
                return { value: str, startPos };
            }
            if (ch === '\\') {
                index++;
                const esc = text[index++];
                if (esc === '"' || esc === '\\' || esc === '/') str += esc;
                else if (esc === 'b') str += '\b';
                else if (esc === 'f') str += '\f';
                else if (esc === 'n') str += '\n';
                else if (esc === 'r') str += '\r';
                else if (esc === 't') str += '\t';
                else if (esc === 'u') {
                    const u = text.substring(index, index + 4);
                    str += String.fromCharCode(parseInt(u, 16));
                    index += 4;
                } else {
                    str += esc;
                }
            } else {
                str += ch;
                index++;
            }
        }
        throw new Error(`Unterminated string at index ${startPos}`);
    }

    function parseNumber() {
        const startPos = index;
        const numRegex = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/;
        const match = text.slice(index).match(numRegex);
        if (!match) {
            throw new Error(`Invalid number at index ${index}`);
        }
        index += match[0].length;
        return { value: Number(match[0]), startPos };
    }

    function parseValue(currentPath) {
        skipWhitespace();
        if (index >= len) throw new Error("Unexpected end of input");

        const startPos = index;
        const ch = text[index];

        if (ch === '{') {
            return parseObject(currentPath);
        } else if (ch === '[') {
            return parseArray(currentPath);
        } else if (ch === '"') {
            const s = parseString();
            locMap.set(`val:${currentPath}`, getLoc(s.startPos));
            return s.value;
        } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
            const n = parseNumber();
            locMap.set(`val:${currentPath}`, getLoc(n.startPos));
            return n.value;
        } else if (text.startsWith("true", index)) {
            locMap.set(`val:${currentPath}`, getLoc(index));
            index += 4;
            return true;
        } else if (text.startsWith("false", index)) {
            locMap.set(`val:${currentPath}`, getLoc(index));
            index += 5;
            return false;
        } else if (text.startsWith("null", index)) {
            locMap.set(`val:${currentPath}`, getLoc(index));
            index += 4;
            return null;
        }
        throw new Error(`Unexpected character '${ch}' at index ${index} (${JSON.stringify(getLoc(index))})`);
    }

    function parseObject(currentPath) {
        index++; // skip '{'
        skipWhitespace();
        const obj = {};
        if (text[index] === '}') {
            index++;
            return obj;
        }

        while (index < len) {
            skipWhitespace();
            const keyToken = parseString();
            const key = keyToken.value;
            const propPath = currentPath ? `${currentPath}.${key}` : key;
            locMap.set(`key:${propPath}`, getLoc(keyToken.startPos));

            skipWhitespace();
            if (text[index] !== ':') {
                throw new Error(`Expected ':' at index ${index} (${JSON.stringify(getLoc(index))})`);
            }
            index++; // skip ':'

            const val = parseValue(propPath);
            obj[key] = val;

            skipWhitespace();
            if (text[index] === '}') {
                index++;
                break;
            } else if (text[index] === ',') {
                index++;
            } else {
                throw new Error(`Expected ',' or '}' at index ${index} (${JSON.stringify(getLoc(index))})`);
            }
        }
        return obj;
    }

    function parseArray(currentPath) {
        index++; // skip '['
        skipWhitespace();
        const arr = [];
        if (text[index] === ']') {
            index++;
            return arr;
        }

        let elemIdx = 0;
        while (index < len) {
            const itemPath = `${currentPath}[${elemIdx}]`;
            const val = parseValue(itemPath);
            arr.push(val);
            elemIdx++;

            skipWhitespace();
            if (text[index] === ']') {
                index++;
                break;
            } else if (text[index] === ',') {
                index++;
            } else {
                throw new Error(`Expected ',' or ']' at index ${index} (${JSON.stringify(getLoc(index))})`);
            }
        }
        return arr;
    }

    try {
        const data = parseValue("");
        return { data, locMap };
    } catch (err) {
        return { data: null, locMap, error: err.message };
    }
}

/**
 * UIFactory 布局多维静态语义校验器
 *
 * @class
 * @description
 * 零外部依赖的纯 Node.js JSON 布局校验器，随 `@boge-mvp/game-lib` 发布，供构建管线及下游工程/AI 离线验证布局配置：
 * - 精确行列号定位：内置 JSON AST 解析器定位错误至 `file.json:line:column`
 * - 未知字段与 Typo 纠错：结合 Schema 计算编辑距离给出 `Did you mean "..."?` 建议
 * - 语义与拓扑检查：ID 唯一/必填、非根节点限制、`group` 引用、`transitions.target`、`controllers.actions`、`gears` 与 `layout` 冲突检测
 *
 * @example
 * const { LayoutValidator } = require("@boge-mvp/game-lib");
 * const validator = new LayoutValidator();
 * const res = validator.validateFile("./res/layout/loginPanel.json");
 */
class LayoutValidator {
    /**
     * 创建布局校验器实例
     * @param {Object} [options] 配置项
     * @param {string} [options.schemaPath] Schema 文件路径（省略时自动探测包内 `docs/` 或源码 `AIGuideKit/` 下的 `uifactory-layout.schema.json`）
     * @param {boolean} [options.checkTypo=true] 是否开启未知字段检测与 Levenshtein 拼写纠错建议（默认 true）
     * @param {boolean} [options.color=true] 是否启用终端 ANSI 彩色输出（默认随终端 TTY 状态自动判断；CI/AI 捕获日志可设为 false）
     * @param {boolean} [options.forceInteger=true] 是否强制将坐标/宽高/字体大小的小数值截断抹零转为整型（true 时使用 Math.trunc 转为整型并产生 warning；false 时发现非整数直接报 error）
     */
    constructor(options = {}) {
        this.options = Object.assign({
            schemaPath: "",
            checkTypo: true,
            color: process.stdout.isTTY !== false,
            forceInteger: true
        }, options);
        if (this.options.forceInteger === undefined) {
            this.options.forceInteger = true;
        }

        this.schema = null;
        this.typePropertiesMap = new Map();
        this._srcTemplateCache = new Map();
        this.initSchema();
    }

    /**
     * 解析外部 src 引用模板配置（用于校验继承自模板的 layoutType 等属性）
     * @param {string} srcPath
     * @param {string} [currentFilePath]
     * @returns {Object|null}
     */
    resolveSrcTemplate(srcPath, currentFilePath = "") {
        if (!srcPath || typeof srcPath !== "string") return null;
        const cleanSrc = srcPath.replace(/\\/g, "/").replace(/^\/+/, "");
        if (!cleanSrc) return null;

        const baseDir = currentFilePath ? path.dirname(path.resolve(currentFilePath)) : process.cwd();
        const cacheKey = `${baseDir}::${cleanSrc}`;
        if (this._srcTemplateCache.has(cacheKey)) {
            return this._srcTemplateCache.get(cacheKey);
        }

        const candidateFiles = [];
        if (currentFilePath) {
            let dir = path.dirname(path.resolve(currentFilePath));
            for (let depth = 0; depth < 8; depth++) {
                candidateFiles.push(path.resolve(dir, cleanSrc));
                const parent = path.dirname(dir);
                if (parent === dir) break;
                dir = parent;
            }
        }
        candidateFiles.push(path.resolve(process.cwd(), cleanSrc));

        let resolved = null;
        for (const candidate of candidateFiles) {
            try {
                if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                    resolved = JSON.parse(fs.readFileSync(candidate, "utf8"));
                    break;
                }
            } catch (e) {
                // 忽略解析失败的候选路径
            }
        }

        this._srcTemplateCache.set(cacheKey, resolved);
        return resolved;
    }

    /**
     * 解析默认 Schema 路径（支持源码环境与 npm 包发布环境自愈）
     */
    resolveDefaultSchemaPath() {
        const candidatePaths = [
            path.resolve(__dirname, "..", "AIGuideKit", "uifactory-layout.schema.json"), // 本地源码开发环境
            path.resolve(__dirname, "..", "docs", "uifactory-layout.schema.json"),       // npm 包发布环境 (docs/ 随包发布)
            path.resolve(__dirname, "uifactory-layout.schema.json")                      // 同级备用
        ];
        for (const p of candidatePaths) {
            if (fs.existsSync(p)) return p;
        }
        return candidatePaths[0];
    }

    /**
     * 初始化 Schema 并预处理各组件类型的属性白名单
     */
    initSchema() {
        const targetPath = this.options.schemaPath || this.resolveDefaultSchemaPath();
        if (!fs.existsSync(targetPath)) {
            return;
        }
        try {
            this.schema = JSON.parse(fs.readFileSync(targetPath, "utf8"));
            this.buildTypePropertiesMap();
        } catch (e) {
            // schema 可能尚未生成
        }
    }

    /**
     * 从 Schema 中抽取各 type 的合法属性集合
     */
    buildTypePropertiesMap() {
        if (!this.schema || !this.schema.$defs) return;
        const defs = this.schema.$defs;

        // 通用齿轮和布局属性（适用于所有容器/元素）
        const commonProps = new Set([
            "id", "name", "type", "x", "y", "width", "height", "alpha", "rotation", "scaleX", "scaleY",
            "skewX", "skewY", "pivotX", "pivotY", "anchorX", "anchorY", "touchable", "visible", "grayed",
            "blendMode", "filter", "colorFilter", "tooltips", "customData", "layout", "gears", "src",
            "controllers", "transitions", "elements", "relations"
        ]);

        const extractPropsFromDef = (def, visited = new Set()) => {
            const props = new Set();
            if (!def || typeof def !== "object") return props;

            if (def.properties && typeof def.properties === "object") {
                for (const p of Object.keys(def.properties)) {
                    props.add(p);
                }
            }

            if (Array.isArray(def.allOf)) {
                for (const sub of def.allOf) {
                    if (sub.$ref && typeof sub.$ref === "string") {
                        const refName = sub.$ref.replace("#/$defs/", "");
                        if (!visited.has(refName) && defs[refName]) {
                            visited.add(refName);
                            const refProps = extractPropsFromDef(defs[refName], visited);
                            for (const p of refProps) props.add(p);
                        }
                    } else if (sub.properties) {
                        for (const p of Object.keys(sub.properties)) {
                            props.add(p);
                        }
                    }
                }
            }

            return props;
        };

        const findTypeConst = (def) => {
            if (!def || typeof def !== "object") return null;
            if (def.properties && def.properties.type && def.properties.type.const) {
                return def.properties.type.const;
            }
            if (Array.isArray(def.allOf)) {
                for (const sub of def.allOf) {
                    const t = findTypeConst(sub);
                    if (t) return t;
                }
            }
            return null;
        };

        for (const [defName, defObj] of Object.entries(defs)) {
            const elementTypeName = findTypeConst(defObj);
            if (elementTypeName) {
                const allowed = new Set(commonProps);
                const props = extractPropsFromDef(defObj);
                for (const p of props) {
                    allowed.add(p);
                }
                this.typePropertiesMap.set(elementTypeName, allowed);
            }
        }
    }

    /**
     * 格式化报错信息
     */
    formatMessage(filePath, line, col, severity, rule, message) {
        const fileStr = filePath ? path.relative(process.cwd(), filePath).replace(/\\/g, "/") : "unknown";
        const locStr = `${fileStr}:${line || 1}:${col || 1}`;
        if (!this.options.color) {
            return `${locStr} - [${severity}] ${rule}: ${message}`;
        }
        const colorPrefix = severity === "error" ? "\x1b[31m" : "\x1b[33m";
        const colorReset = "\x1b[0m";
        const gray = "\x1b[90m";
        const bold = "\x1b[1m";
        return `${gray}${locStr}${colorReset} - ${colorPrefix}${bold}[${severity}]${colorReset} ${gray}(${rule})${colorReset} ${message}`;
    }

    /**
     * 校验内存中的单个 JSON 布局文本内容（适合 AI 生成 JSON 字符串落盘前预检）
     *
     * @param {string} content JSON 文本内容
     * @param {string} [filePath=""] 仅用于错误提示中的路径显示（如 `"loginPanel.json"`），不执行磁盘读取
     * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
     *   - `valid`: 是否通过（仅当 `errors.length === 0` 为 `true`，`warnings` 不阻断通过）
     *   - `errors`: 阻断级错误消息数组（含 `file:line:column` 定位）
     *   - `warnings`: 警告级消息数组（如未知属性/Typo 建议、非根 panel 内联建议）
     *
     * @example
     * const res = validator.validateText(jsonString, "loginPanel.json");
     * if (!res.valid) throw new Error(res.errors.join("\n"));
     */
    validateText(content, filePath = "") {
        const errors = [];
        const warnings = [];

        // 1. JSON AST 行列号解析
        const { data, locMap, error: parseError } = parseJsonWithLoc(content);
        if (parseError) {
            errors.push(this.formatMessage(filePath, 1, 1, "error", "json-syntax", `JSON 语法解析失败: ${parseError}`));
            return { valid: false, errors, warnings, data: null, modified: false };
        }

        if (!data || typeof data !== "object" || Array.isArray(data)) {
            errors.push(this.formatMessage(filePath, 1, 1, "error", "root-type", "布局文件顶层必须为对象 (Panel Container)"));
            return { valid: false, errors, warnings, data: null, modified: false };
        }

        let modified = false;
        const checkOrTruncateInt = (container, key, fieldPath) => {
            if (!container || typeof container !== "object") return;
            const val = container[key];
            if (typeof val === "number" && Number.isFinite(val) && !Number.isInteger(val)) {
                const loc = locMap.get(`val:${fieldPath}`) || locMap.get(`key:${fieldPath}`) || { line: 1, column: 1 };
                if (this.options.forceInteger !== false) {
                    const truncated = Math.trunc(val) || 0;
                    container[key] = truncated;
                    modified = true;
                    warnings.push(this.formatMessage(filePath, loc.line, loc.column, "warning", "integer-truncated", `"${fieldPath}" 必须为整数，已强制抹去小数部分: ${val} -> ${truncated}`));
                } else {
                    errors.push(this.formatMessage(filePath, loc.line, loc.column, "error", "non-integer-value", `"${fieldPath}" 必须为整数，不允许包含小数: ${val}`));
                }
            }
        };

        const resolveRef = (s) => {
            if (!s || !s.$ref) return s;
            const name = s.$ref.replace(/^#\/\$defs\//, "");
            return (this.schema && this.schema.$defs && this.schema.$defs[name]) || {};
        };

        // 2. Schema 深度校验
        const validateAgainstSchema = (val, schema, pathStr, errList) => {
            if (!schema || Object.keys(schema).length === 0) return;
            if (schema.$ref) {
                validateAgainstSchema(val, resolveRef(schema), pathStr, errList);
                return;
            }
            if (schema.allOf) {
                for (const part of schema.allOf) {
                    validateAgainstSchema(val, part, pathStr, errList);
                }
                return;
            }
            if (schema.anyOf) {
                const branchErrors = [];
                for (const branch of schema.anyOf) {
                    const subErrs = [];
                    validateAgainstSchema(val, branch, pathStr, subErrs);
                    if (subErrs.length === 0) return; // 命中任一分支即可通过
                    branchErrors.push(subErrs);
                }
                // 联合类型未命中：若为组件节点，优先选取匹配 type 的分支报错
                const valType = val && typeof val === "object" && !Array.isArray(val) ? val.type : undefined;
                let bestBranch = branchErrors[0];
                if (valType !== undefined) {
                    for (let i = 0; i < branchErrors.length; i++) {
                        if (!branchErrors[i].some(e => e.includes(`"${pathStr}.type"`))) {
                            bestBranch = branchErrors[i];
                            break;
                        }
                    }
                }
                errList.push(...bestBranch);
                return;
            }
            if (schema.const !== undefined && val !== schema.const) {
                const loc = locMap.get(`val:${pathStr}`) || locMap.get(`val:${pathStr}.type`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-const", `"${pathStr}" 预期常量 ${JSON.stringify(schema.const)}，实际为 ${JSON.stringify(val)}`));
                return;
            }
            if (schema.enum !== undefined && !schema.enum.includes(val)) {
                const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-enum", `"${pathStr}" 枚举值非法: ${JSON.stringify(val)} (可选: ${schema.enum.join(", ")})`));
                return;
            }
            if (schema.type === "string" && typeof val !== "string") {
                const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 string，实际为 ${typeof val}`));
            } else if (schema.type === "number" && typeof val !== "number") {
                const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 number，实际为 ${typeof val}`));
            } else if (schema.type === "boolean" && typeof val !== "boolean") {
                const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 boolean，实际为 ${typeof val}`));
            } else if (schema.type === "null" && val !== null) {
                const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 null，实际为 ${typeof val}`));
            } else if (schema.type === "array") {
                if (!Array.isArray(val)) {
                    const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                    errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 array，实际为 ${typeof val}`));
                    return;
                }
                if (Array.isArray(schema.items)) {
                    for (let i = 0; i < Math.min(val.length, schema.items.length); i++) {
                        validateAgainstSchema(val[i], schema.items[i], `${pathStr}[${i}]`, errList);
                    }
                } else if (schema.items) {
                    for (let i = 0; i < val.length; i++) {
                        validateAgainstSchema(val[i], schema.items, `${pathStr}[${i}]`, errList);
                    }
                }
            } else if (schema.type === "object") {
                if (!val || typeof val !== "object" || Array.isArray(val)) {
                    const loc = locMap.get(`val:${pathStr}`) || { line: 1, column: 1 };
                    errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-type", `"${pathStr}" 预期 object，实际为 ${Array.isArray(val) ? "array" : typeof val}`));
                    return;
                }
                if (schema.required) {
                    for (const req of schema.required) {
                        if (val[req] === undefined) {
                            const loc = locMap.get(`key:${pathStr}`) || { line: 1, column: 1 };
                            errList.push(this.formatMessage(filePath, loc.line, loc.column, "error", "schema-required", `"${pathStr || 'root'}" 缺少必填属性 "${req}"`));
                        }
                    }
                }
                if (schema.properties) {
                    for (const k of Object.keys(val)) {
                        if (schema.properties[k]) {
                            validateAgainstSchema(val[k], schema.properties[k], pathStr ? `${pathStr}.${k}` : k, errList);
                        }
                    }
                }
            }
        };

        const rootDef = this.schema && this.schema.$ref ? resolveRef(this.schema) : (this.schema && this.schema.$defs && this.schema.$defs.IElementConfig);
        if (rootDef) {
            validateAgainstSchema(data, rootDef, "", errors);
        }

        // 3. 语义层与拓扑一致性校验
        const declaredIdsByScope = new Map(); // scopeKey -> Map(id -> { pathStr, loc })
        const validTargetsByScope = new Map(); // scopeKey -> Set(容器树中合法目标，支持 id 与 name)
        const declaredGroupsByScope = new Map(); // scopeKey -> Set(group id/name)

        const getScopeMap = (map, key) => {
            let inner = map.get(key);
            if (!inner) {
                inner = new Map();
                map.set(key, inner);
            }
            return inner;
        };
        const getScopeSet = (map, key) => {
            let inner = map.get(key);
            if (!inner) {
                inner = new Set();
                map.set(key, inner);
            }
            return inner;
        };
        const isListOrTreeType = (type) => type === "list" || type === "tree";
        const hasNodeItemTemplate = (node) =>
            isListOrTreeType(node.type) && typeof node.defaultItem === "string" && node.defaultItem.trim().length > 0;
        const deriveChildScopeKey = (node, idx, scopeKey, hasItemTemplate) =>
            hasItemTemplate ? `${scopeKey}::list_${node.id || "anon"}[${idx}]` : scopeKey;
        const rootControllers = new Set((data.controllers || []).map(c => c && c.name).filter(Boolean));
        const rootControllerPageMap = new Map(); // name -> Set of page id/names
        if (Array.isArray(data.controllers)) {
            for (const c of data.controllers) {
                if (!c || !c.name) continue;
                const pageSet = new Set();
                if (Array.isArray(c.pages)) {
                    for (const p of c.pages) {
                        if (typeof p === "string") pageSet.add(p);
                        else if (p && typeof p === "object") {
                            if (p.id) pageSet.add(p.id);
                            if (p.name) pageSet.add(p.name);
                        }
                    }
                }
                rootControllerPageMap.set(c.name, pageSet);
            }
        }

        const rootTransitions = new Set((data.transitions || []).map(t => t && t.name).filter(Boolean));

        // 遍历所有组件节点
        const traverseNode = (node, pathStr, isRoot = false, parentNode = null, scopeKey = "root", parentHasSrc = false) => {
            if (!node || typeof node !== "object") return;

            const declaredIds = getScopeMap(declaredIdsByScope, scopeKey);
            const validTargets = getScopeSet(validTargetsByScope, scopeKey);
            const declaredGroups = getScopeSet(declaredGroupsByScope, scopeKey);

            // ID 唯一性与必填校验
            if (node.id) {
                const idLoc = locMap.get(`key:${pathStr ? pathStr + '.id' : 'id'}`) || { line: 1, column: 1 };
                if (declaredIds.has(node.id)) {
                    const prev = declaredIds.get(node.id);
                    errors.push(this.formatMessage(filePath, idLoc.line, idLoc.column, "error", "duplicate-id", `检测到重复的组件 ID "${node.id}" (首次定义于 ${prev.loc.line} 行)`));
                } else {
                    declaredIds.set(node.id, { pathStr, loc: idLoc });
                }
                validTargets.add(node.id);
            } else if (!isRoot && node.type) {
                const nodeLoc = locMap.get(`key:${pathStr}`) || { line: 1, column: 1 };
                errors.push(this.formatMessage(filePath, nodeLoc.line, nodeLoc.column, "error", "missing-id", `组件节点缺少必填 "id" 属性 (${pathStr})`));
            }

            // 注册可寻址的目标名称 (FGUI 支持 getChildById 与 getChild 双模式)
            if (node.name) {
                validTargets.add(node.name);
            }

            if (node.type === "group") {
                if (node.id) declaredGroups.add(node.id);
                if (node.name) declaredGroups.add(node.name);
            }

            // Typo 与未知字段校验
            if (this.options.checkTypo && node.type && this.typePropertiesMap.has(node.type)) {
                const allowedProps = this.typePropertiesMap.get(node.type);
                for (const prop of Object.keys(node)) {
                    if (!allowedProps.has(prop)) {
                        const propLoc = locMap.get(`key:${pathStr ? pathStr + '.' + prop : prop}`) || { line: 1, column: 1 };
                        const suggestion = findClosestSuggestion(prop, allowedProps, 3);
                        const hint = suggestion ? ` (是否拼写错误？Did you mean "${suggestion}"?)` : "";
                        warnings.push(this.formatMessage(filePath, propLoc.line, propLoc.column, "warning", "unknown-property", `组件 [type: "${node.type}"] 包含未知或未受支持的属性 "${prop}"${hint}`));
                    }
                }
            }

            // 控制器齿轮 (Gears) 语义校验
            if (node.gears && typeof node.gears === "object") {
                for (const [gearKey, gearObj] of Object.entries(node.gears)) {
                    if (!gearObj || typeof gearObj !== "object") continue;
                    const gearLoc = locMap.get(`key:${pathStr}.gears.${gearKey}`) || { line: 1, column: 1 };
                    if (gearObj.controller) {
                        if (!rootControllers.has(gearObj.controller) && !(node.type === "button" && gearObj.controller === "button")) {
                            errors.push(this.formatMessage(filePath, gearLoc.line, gearLoc.column, "error", "invalid-gear-controller", `齿轮 "${gearKey}" 引用的控制器 "${gearObj.controller}" 不存在`));
                        } else if (Array.isArray(gearObj.pages) && rootControllerPageMap.has(gearObj.controller)) {
                            const validPages = rootControllerPageMap.get(gearObj.controller);
                            for (const p of gearObj.pages) {
                                if (p !== undefined && !validPages.has(p) && !validPages.has(String(p))) {
                                    errors.push(this.formatMessage(filePath, gearLoc.line, gearLoc.column, "error", "invalid-gear-page", `齿轮 "${gearKey}" 引用的页面 "${p}" 在控制器 "${gearObj.controller}" 中未定义`));
                                }
                            }
                        }
                    }
                }
            }

            // 根节点/非根节点规则
            if (!isRoot) {
                // 非根节点禁止定义全局 transitions
                if (Array.isArray(node.transitions) && node.transitions.length > 0 && !parentHasSrc) {
                    const transLoc = locMap.get(`key:${pathStr}.transitions`) || { line: 1, column: 1 };
                    errors.push(this.formatMessage(filePath, transLoc.line, transLoc.column, "error", "non-root-transitions", `非根节点不能定义 transitions (仅允许在根容器或独立布局中声明)`));
                }
                // 非根节点禁止定义 controllers（button 自身的 4 态/7 态 button 控制器除外）
                if (Array.isArray(node.controllers) && node.controllers.length > 0 && !parentHasSrc) {
                    const isButtonControllerOnly = node.type === "button" &&
                        node.controllers.length === 1 &&
                        node.controllers[0] && node.controllers[0].name === "button";
                    if (!isButtonControllerOnly) {
                        const ctrlLoc = locMap.get(`key:${pathStr}.controllers`) || { line: 1, column: 1 };
                        errors.push(this.formatMessage(filePath, ctrlLoc.line, ctrlLoc.column, "error", "non-root-controllers", `非根节点禁止定义非 "button" 的控制器 (应上移至根面板或通过 "src" 解耦独立组件)`));
                    }
                }
                // 非根 panel 禁止直接内联大量 elements (建议通过 src 或 group 扁平化)
                if (node.type === "panel" && !node.src && Array.isArray(node.elements) && node.elements.length > 0 && !parentHasSrc) {
                    const elLoc = locMap.get(`key:${pathStr}.elements`) || { line: 1, column: 1 };
                    warnings.push(this.formatMessage(filePath, elLoc.line, elLoc.column, "warning", "non-root-panel-elements", `非根 panel 内联了子元素 elements；在 UIFactory 架构中建议改用 "type: group" 保持深度为 1，或提取独立 JSON 并通过 "src" 引用`));
                }
            }

            // Flexbox 弹性流式容器强制绑定非 "none" 的 layoutType（支持本地优先覆盖与 src 模板继承校验）
            if (node.type === "flexbox") {
                const localLayoutType = node.layoutType;
                let effectiveLayoutType = localLayoutType;
                let srcTemplate = null;
                let srcResolved = false;

                if (localLayoutType === undefined && node.src) {
                    srcTemplate = this.resolveSrcTemplate(node.src, filePath);
                    srcResolved = Boolean(srcTemplate);
                    if (srcTemplate && typeof srcTemplate === "object") {
                        effectiveLayoutType = srcTemplate.layoutType;
                    }
                }

                const isValidFlowLayout = effectiveLayoutType === "vertical" || effectiveLayoutType === "horizontal";
                if (!isValidFlowLayout) {
                    const flexLoc = locMap.get(`key:${pathStr ? pathStr + ".layoutType" : "layoutType"}`)
                        || locMap.get(`key:${pathStr ? pathStr + ".type" : "type"}`)
                        || locMap.get(`val:${pathStr}`)
                        || { line: 1, column: 1 };
                    let reasonMsg;
                    if (localLayoutType === undefined && node.src) {
                        if (srcResolved) {
                            reasonMsg = `flexbox 是弹性流式布局容器，必须配置明确的非 "none" 排布方向（layoutType 为 "vertical" 或 "horizontal"）。当前节点与外部模板 "${node.src}" 均未声明有效流式方向，无法执行流式排版；请补充 layoutType，或改用 "panel" 等其他容器类型`;
                        } else {
                            reasonMsg = `flexbox 是弹性流式布局容器，必须配置明确的非 "none" 排布方向（layoutType 为 "vertical" 或 "horizontal"）。当前节点未声明 layoutType 且未能解析外部模板 "${node.src}"，无法确认有效流式方向；请显式补充 layoutType，或改用 "panel" 等其他容器类型`;
                        }
                    } else {
                        reasonMsg = `flexbox 是弹性流式布局容器，必须配置明确的非 "none" 排布方向（layoutType 为 "vertical" 或 "horizontal"）。当前未配置有效流式方向，无法执行弹性流式排版；若无需流式排版，请改用 "panel" 等其他容器类型`;
                    }
                    errors.push(this.formatMessage(filePath, flexLoc.line, flexLoc.column, "error", "flexbox-invalid-layout-type", reasonMsg));
                }
            }

            // 自适应文本缺少 relations 定位关联警告（覆盖 text / input，含 isUbb）
            if (!isRoot && (node.type === "text" || node.type === "input")) {
                const hasW = typeof node.width === "number" && node.width > 0;
                const hasH = typeof node.height === "number" && node.height > 0;
                if (!(hasW && hasH)) {
                    let parentEffectiveType = parentNode ? parentNode.type : undefined;
                    let parentEffectiveLayoutType = parentNode ? parentNode.layoutType : undefined;
                    if (parentNode && parentNode.src && (parentEffectiveType === undefined || parentEffectiveLayoutType === undefined)) {
                        const parentTpl = this.resolveSrcTemplate(parentNode.src, filePath);
                        if (parentTpl && typeof parentTpl === "object") {
                            if (parentEffectiveType === undefined) parentEffectiveType = parentTpl.type;
                            if (parentEffectiveLayoutType === undefined) parentEffectiveLayoutType = parentTpl.layoutType;
                        }
                    }
                    const inFlowFlexParent = parentEffectiveType === "flexbox" &&
                        (parentEffectiveLayoutType === "vertical" || parentEffectiveLayoutType === "horizontal") &&
                        node.position !== "absolute";

                    if (!inFlowFlexParent) {
                        const hasRelations = Array.isArray(node.relations) && node.relations.length > 0;
                        const hasLayoutPos = node.layout && typeof node.layout === "object" && [
                            "left", "right", "top", "bottom",
                            "leftPercent", "rightPercent", "topPercent", "bottomPercent",
                            "centerX", "centerY", "alignX", "alignY"
                        ].some(k => node.layout[k] !== undefined);

                        if (!hasRelations && !hasLayoutPos) {
                            const hasNonLeftAlign = node.align === "center" || node.align === "right";
                            const hasNonTopValign = node.valign === "middle" || node.valign === "bottom";
                            const hasNonLeftTopAlign = hasNonLeftAlign || hasNonTopValign;
                            const inScrollParent = parentNode && parentNode.overflow === "scroll";

                            const shouldWarn = hasW
                                ? hasNonLeftTopAlign
                                : (!inScrollParent || hasNonLeftTopAlign);

                            if (shouldWarn) {
                                const textLoc = locMap.get(`key:${pathStr ? pathStr + ".type" : "type"}`)
                                    || locMap.get(`val:${pathStr}`)
                                    || { line: 1, column: 1 };
                                const warnMsg = hasW
                                    ? `当前文本未设置有效 height，运行期将按字体与内容自适应高度；在缺少 relations 定位关联时，不同设备字体渲染差异可能导致位置偏移。建议补充 relations 锚定参照物，或显式设置 height 转为定宽定高文本`
                                    : `当前文本未设置有效 width/height，运行期将按内容自适应宽高；在缺少 relations 定位关联时，不同设备字体渲染差异可能导致位置偏移。建议补充 relations 锚定参照物，或显式设置固定宽高`;
                                warnings.push(this.formatMessage(filePath, textLoc.line, textLoc.column, "warning", "text-autosize-missing-relations", warnMsg));
                            }
                        }
                    }
                }
            }

            // 布局几何冲突排查
            if (node.layout && typeof node.layout === "object") {
                const l = node.layout;
                const hasLeftPct = l.leftPercent !== undefined;
                const hasRightPct = l.rightPercent !== undefined;
                const hasAlignX = l.alignX !== undefined;
                const lLoc = locMap.get(`key:${pathStr}.layout`) || { line: 1, column: 1 };

                if ((hasLeftPct || hasRightPct) && hasAlignX) {
                    errors.push(this.formatMessage(filePath, lLoc.line, lLoc.column, "error", "layout-conflict", `水平百分比定位 (left/rightPercent) 不能与 alignX 同时使用`));
                }
                const hasTopPct = l.topPercent !== undefined;
                const hasBottomPct = l.bottomPercent !== undefined;
                const hasAlignY = l.alignY !== undefined;
                if ((hasTopPct || hasBottomPct) && hasAlignY) {
                    errors.push(this.formatMessage(filePath, lLoc.line, lLoc.column, "error", "layout-conflict", `垂直百分比定位 (top/bottomPercent) 不能与 alignY 同时使用`));
                }
            }

            // 坐标/宽高/字体大小整型校验或强转抹零
            const fp = (sub) => (pathStr ? `${pathStr}.${sub}` : sub);
            for (const intKey of ["x", "y", "width", "height", "fontSize", "titleFontSize"]) {
                checkOrTruncateInt(node, intKey, fp(intKey));
            }
            if (node.layout && typeof node.layout === "object") {
                checkOrTruncateInt(node.layout, "offsetX", fp("layout.offsetX"));
                checkOrTruncateInt(node.layout, "offsetY", fp("layout.offsetY"));
            }
            if (node.gearXY && node.gearXY.pages && typeof node.gearXY.pages === "object") {
                for (const [pageKey, pageVal] of Object.entries(node.gearXY.pages)) {
                    checkOrTruncateInt(pageVal, "x", fp(`gearXY.pages.${pageKey}.x`));
                    checkOrTruncateInt(pageVal, "y", fp(`gearXY.pages.${pageKey}.y`));
                }
            }
            if (node.gearSize && node.gearSize.pages && typeof node.gearSize.pages === "object") {
                for (const [pageKey, pageVal] of Object.entries(node.gearSize.pages)) {
                    checkOrTruncateInt(pageVal, "width", fp(`gearSize.pages.${pageKey}.width`));
                    checkOrTruncateInt(pageVal, "height", fp(`gearSize.pages.${pageKey}.height`));
                }
            }
            if (node.gearFontSize && node.gearFontSize.pages && typeof node.gearFontSize.pages === "object") {
                for (const pageKey of Object.keys(node.gearFontSize.pages)) {
                    checkOrTruncateInt(node.gearFontSize.pages, pageKey, fp(`gearFontSize.pages.${pageKey}`));
                }
            }
            if (node.shaderConfig && Array.isArray(node.shaderConfig.shapes)) {
                for (let i = 0; i < node.shaderConfig.shapes.length; i++) {
                    const shape = node.shaderConfig.shapes[i];
                    if (shape && shape.shape === "text") {
                        checkOrTruncateInt(shape, "fontSize", fp(`shaderConfig.shapes[${i}].fontSize`));
                    }
                }
            }

            // 递归子元素
            if (Array.isArray(node.elements)) {
                const nodeHasSrc = typeof node.src === "string" && node.src.trim().length > 0;
                const hasItemTemplate = hasNodeItemTemplate(node);
                const childParentHasSrc = nodeHasSrc || hasItemTemplate;
                for (let i = 0; i < node.elements.length; i++) {
                    const child = node.elements[i];
                    const childPath = pathStr ? `${pathStr}.elements[${i}]` : `elements[${i}]`;
                    const childScopeKey = deriveChildScopeKey(node, i, scopeKey, hasItemTemplate);
                    traverseNode(child, childPath, false, node, childScopeKey, childParentHasSrc);
                }
            }
        };

        // 执行遍历
        traverseNode(data, "", true, null, "root", false);

        // 4. 第二阶段关联性校验（Group 引用、Transition Target 引用、Controller Actions 引用）
        const checkSecondPass = (node, pathStr, scopeKey = "root") => {
            if (!node || typeof node !== "object") return;

            const declaredGroups = getScopeSet(declaredGroupsByScope, scopeKey);
            const validTargets = getScopeSet(validTargetsByScope, scopeKey);

            // 校验 group 引用
            if (node.group) {
                if (!declaredGroups.has(node.group) && !validTargets.has(node.group)) {
                    const grpLoc = locMap.get(`val:${pathStr}.group`) || { line: 1, column: 1 };
                    errors.push(this.formatMessage(filePath, grpLoc.line, grpLoc.column, "error", "invalid-group", `组件引用的 group "${node.group}" 不存在`));
                }
            }

            if (Array.isArray(node.elements)) {
                const hasItemTemplate = hasNodeItemTemplate(node);
                for (let i = 0; i < node.elements.length; i++) {
                    const childScopeKey = deriveChildScopeKey(node, i, scopeKey, hasItemTemplate);
                    checkSecondPass(node.elements[i], pathStr ? `${pathStr}.elements[${i}]` : `elements[${i}]`, childScopeKey);
                }
            }
        };
        checkSecondPass(data, "", "root");

        const rootValidTargets = getScopeSet(validTargetsByScope, "root");

        // 校验根节点 transitions 中的 target 引用
        if (Array.isArray(data.transitions)) {
            for (let tIdx = 0; tIdx < data.transitions.length; tIdx++) {
                const trans = data.transitions[tIdx];
                if (!trans || !Array.isArray(trans.items)) continue;
                for (let iIdx = 0; iIdx < trans.items.length; iIdx++) {
                    const item = trans.items[iIdx];
                    if (item && item.target) {
                        if (!rootValidTargets.has(item.target)) {
                            const targetLoc = locMap.get(`val:transitions[${tIdx}].items[${iIdx}].target`) || { line: 1, column: 1 };
                            errors.push(this.formatMessage(filePath, targetLoc.line, targetLoc.column, "error", "invalid-transition-target", `动效 "${trans.name || tIdx}" 中的 target "${item.target}" 在当前容器树中不存在`));
                        }
                    }
                }
            }
        }

        // 校验根节点 controllers 中的 actions
        if (Array.isArray(data.controllers)) {
            for (let cIdx = 0; cIdx < data.controllers.length; cIdx++) {
                const ctrl = data.controllers[cIdx];
                if (!ctrl || !Array.isArray(ctrl.actions)) continue;
                for (let aIdx = 0; aIdx < ctrl.actions.length; aIdx++) {
                    const act = ctrl.actions[aIdx];
                    if (!act) continue;
                    if (act.type === "changePage" && act.objectId) {
                        if (!rootValidTargets.has(act.objectId)) {
                            const actLoc = locMap.get(`val:controllers[${cIdx}].actions[${aIdx}].objectId`) || { line: 1, column: 1 };
                            errors.push(this.formatMessage(filePath, actLoc.line, actLoc.column, "error", "invalid-action-target", `控制器动作 changePage 引用的 objectId "${act.objectId}" 不存在`));
                        }
                    } else if (act.type === "playTransition" && act.transitionName) {
                        if (!rootTransitions.has(act.transitionName)) {
                            const actLoc = locMap.get(`val:controllers[${cIdx}].actions[${aIdx}].transitionName`) || { line: 1, column: 1 };
                            errors.push(this.formatMessage(filePath, actLoc.line, actLoc.column, "error", "invalid-action-transition", `控制器动作 playTransition 引用的动效 "${act.transitionName}" 不存在`));
                        }
                    }
                }
            }
        }

        return {
            valid: errors.length === 0,
            errors,
            warnings,
            data,
            modified
        };
    }

    /**
     * 读取并校验单个 JSON 布局文件
     *
     * @param {string} filePath 目标布局 JSON 文件路径（绝对或相对工作目录路径）
     * @returns {{ valid: boolean, errors: string[], warnings: string[] }} 校验结果（文件不存在时返回 `valid: false` 与 `file-not-found` 错误）
     *
     * @example
     * const res = validator.validateFile("./res/layout/loginPanel.json");
     * if (!res.valid) console.error(res.errors.join("\n"));
     * if (res.warnings.length) console.warn(res.warnings.join("\n"));
     */
    validateFile(filePath) {
        if (!fs.existsSync(filePath)) {
            return {
                valid: false,
                errors: [this.formatMessage(filePath, 1, 1, "error", "file-not-found", `文件不存在: ${filePath}`)],
                warnings: []
            };
        }
        const text = fs.readFileSync(filePath, "utf8");
        return this.validateText(text, filePath);
    }

    /**
     * 扫描并校验指定目录下的所有 `.json` 布局文件
     *
     * @param {string} dirPath 目标布局目录路径
     * @param {Object} [options] 扫描选项
     * @param {boolean} [options.recursive=true] 是否递归扫描子目录（默认 true）
     * @returns {{ total: number, passed: number, failed: number, results: Array<{ filePath: string, valid: boolean, errors: string[], warnings: string[] }> }}
     *   汇总报告对象：包含文件总数、通过数、失败数及逐文件详细结果列表
     *
     * @example
     * const report = validator.validateDirectory("./res/layout", { recursive: true });
     * console.log(`通过 ${report.passed}/${report.total}，失败 ${report.failed}`);
     * report.results.filter(r => !r.valid).forEach(r => console.error(r.errors.join("\n")));
     */
    validateDirectory(dirPath, options = {}) {
        const recursive = options.recursive !== false;
        const results = [];
        let total = 0;
        let passed = 0;
        let failed = 0;

        const scan = (dir) => {
            if (!fs.existsSync(dir)) return;
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory() && recursive) {
                    scan(full);
                } else if (entry.isFile() && entry.name.endsWith(".json")) {
                    total++;
                    const res = this.validateFile(full);
                    results.push(Object.assign({ filePath: full }, res));
                    if (res.valid) passed++;
                    else failed++;
                }
            }
        };

        scan(dirPath);
        return { total, passed, failed, results };
    }
}

/**
 * 创建 UIFactory 布局校验器实例（推荐入口）
 *
 * @param {Object} [options] 配置项
 * @param {string} [options.schemaPath] Schema 文件路径（默认自动加载包内置 `uifactory-layout.schema.json`）
 * @param {boolean} [options.checkTypo=true] 是否开启未知属性检测与拼写纠错建议
 * @param {boolean} [options.color=true] 是否启用终端 ANSI 彩色输出
 * @param {boolean} [options.forceInteger=true] 是否强制将坐标/宽高/字体大小的小数值截断抹零转为整型（true 时使用 Math.trunc 转为整型并产生 warning；false 时发现非整数直接报 error）
 * @returns {LayoutValidator} 校验器实例，提供 `validateFile`、`validateDirectory`、`validateText` 方法
 *
 * @example
 * const { createValidator } = require("@boge-mvp/game-lib");
 * const validator = createValidator({ color: false });
 * const report = validator.validateDirectory("./res/layout");
 * if (report.failed > 0) process.exit(1);
 */
function createValidator(options) {
    return new LayoutValidator(options);
}

module.exports = {
    LayoutValidator,
    createValidator,
    parseJsonWithLoc,
    levenshteinDistance,
    findClosestSuggestion
};

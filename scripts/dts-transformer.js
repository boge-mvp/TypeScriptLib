'use strict';

const ts = require('typescript');

/**
 * 断言类型文本在 TypeScript 语法下合法
 * @param {string} typeText
 * @param {string} contextLabel
 */
function assertValidTypeText(typeText, contextLabel) {
    if (typeof typeText !== 'string' || !typeText.trim()) {
        throw new Error(`[dts-transformer] ${contextLabel} 必须是非空类型字符串`);
    }
    const probe = `type __DtsTypeCheck__ = ${typeText};`;
    const sf = ts.createSourceFile('__type_check__.d.ts', probe, ts.ScriptTarget.Latest, true);
    if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
        const msg = ts.flattenDiagnosticMessageText(sf.parseDiagnostics[0].messageText, '\n');
        throw new Error(`[dts-transformer] 非法类型片段 "${typeText}" (${contextLabel}): ${msg}`);
    }
}

/**
 * 断言泛型参数列表文本合法（不含外层 <>）
 * @param {string} typeParamsText
 * @param {string} contextLabel
 */
function assertValidTypeParamsText(typeParamsText, contextLabel) {
    const trimmed = typeParamsText.trim();
    if (!trimmed) return;
    const probe = `declare function __fn__<${trimmed}>(): void;`;
    const sf = ts.createSourceFile('__typeparam_check__.d.ts', probe, ts.ScriptTarget.Latest, true);
    if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
        const msg = ts.flattenDiagnosticMessageText(sf.parseDiagnostics[0].messageText, '\n');
        throw new Error(`[dts-transformer] 非法泛型参数 "<${trimmed}>" (${contextLabel}): ${msg}`);
    }
}

/**
 * 断言待插入成员或声明片段在目标容器上下文中合法
 * @param {string} snippet
 * @param {'class'|'interface'|'namespace'|'sourceFile'} containerKind
 * @param {string} contextLabel
 */
function assertValidSnippet(snippet, containerKind, contextLabel) {
    if (typeof snippet !== 'string' || !snippet.trim()) {
        throw new Error(`[dts-transformer] ${contextLabel} 插入片段不能为空`);
    }
    let probe = snippet;
    if (containerKind === 'class') {
        probe = `declare class __DtsClassCheck__ {\n${snippet}\n}`;
    } else if (containerKind === 'interface') {
        probe = `interface __DtsInterfaceCheck__ {\n${snippet}\n}`;
    } else if (containerKind === 'namespace') {
        probe = `declare namespace __DtsNsCheck__ {\n${snippet}\n}`;
    }
    const sf = ts.createSourceFile('__snippet_check__.d.ts', probe, ts.ScriptTarget.Latest, true);
    if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
        const msg = ts.flattenDiagnosticMessageText(sf.parseDiagnostics[0].messageText, '\n');
        throw new Error(`[dts-transformer] 非法声明片段 (${contextLabel}): ${msg}\n片段内容:\n${snippet}`);
    }
}

/**
 * 校验最终 .d.ts 文本语法零错误
 * @param {string} fileName
 * @param {string} content
 * @returns {ts.SourceFile}
 */
function parseAndValidateDts(fileName, content) {
    const sf = ts.createSourceFile(fileName, content, ts.ScriptTarget.Latest, true);
    const diagnostics = sf.parseDiagnostics || [];
    if (diagnostics.length > 0) {
        const preview = diagnostics.slice(0, 5).map(d => {
            const pos = d.start != null ? sf.getLineAndCharacterOfPosition(d.start) : {line: 0, character: 0};
            const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
            return `  - ${fileName}:${pos.line + 1}:${pos.character + 1} ${msg}`;
        }).join('\n');
        throw new Error(`[dts-transformer] 修改后的 ${fileName} 存在 ${diagnostics.length} 处语法错误:\n${preview}`);
    }
    return sf;
}

/**
 * 读取节点自身声明名称（支持 Identifier / StringLiteral / ComputedPropertyName 等）
 * @param {ts.Node} node
 * @param {ts.SourceFile} sf
 * @returns {string | null}
 */
function getNodeName(node, sf) {
    if (ts.isConstructorDeclaration(node)) return 'constructor';
    if (ts.isVariableStatement(node)) {
        const decl = node.declarationList && node.declarationList.declarations[0];
        return decl && decl.name ? decl.name.getText(sf) : null;
    }
    if (node.name) {
        if (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name)) {
            return node.name.text;
        }
        if (ts.isStringLiteral(node.name) || ts.isNumericLiteral(node.name)) {
            return node.name.text;
        }
        return node.name.getText(sf);
    }
    return null;
}

/**
 * 展开声明节点的内部语句体（支持 ModuleDeclaration 链式嵌套，如 declare namespace A.B）
 * @param {ts.Node} container
 * @returns {ts.NodeArray<ts.Node> | null}
 */
function getContainerChildren(container) {
    if (ts.isSourceFile(container)) {
        return container.statements;
    }
    if (ts.isModuleDeclaration(container)) {
        let body = container.body;
        while (body && ts.isModuleDeclaration(body)) {
            body = body.body;
        }
        if (body && ts.isModuleBlock(body)) {
            return body.statements;
        }
        return null;
    }
    if (ts.isClassDeclaration(container) || ts.isInterfaceDeclaration(container)) {
        return container.members;
    }
    if (ts.isEnumDeclaration(container)) {
        return container.members;
    }
    return null;
}

/**
 * 匹配路径的节点（支持链式 ModuleDeclaration，例如 declare module A.B）
 * @param {ts.Node} container
 * @param {string[]} segments
 * @param {ts.SourceFile} sf
 * @returns {ts.Node[]}
 */
function matchInContainer(container, segments, sf) {
    if (segments.length === 0) return [container];

    const children = getContainerChildren(container);
    if (!children) return [];

    const [head, ...rest] = segments;
    const results = [];

    for (const child of children) {
        if (ts.isModuleDeclaration(child)) {
            // 处理 declare module A.B { ... } 形式
            const chain = [];
            let curr = child;
            while (curr && ts.isModuleDeclaration(curr)) {
                chain.push(curr.name.text);
                if (curr.body && ts.isModuleDeclaration(curr.body)) {
                    curr = curr.body;
                } else {
                    break;
                }
            }
            const remaining = [head, ...rest];
            if (chain.length <= remaining.length && chain.every((seg, i) => seg === remaining[i])) {
                const tail = remaining.slice(chain.length);
                if (tail.length === 0) {
                    results.push(curr);
                } else {
                    results.push(...matchInContainer(curr, tail, sf));
                }
                continue;
            }
        }

        if (ts.isVariableStatement(child)) {
            for (const decl of child.declarationList.declarations) {
                if (getNodeName(decl, sf) === head) {
                    if (rest.length === 0) {
                        results.push(decl);
                    }
                }
            }
            continue;
        }

        const name = getNodeName(child, sf);
        if (name === head) {
            if (rest.length === 0) {
                results.push(child);
            } else {
                results.push(...matchInContainer(child, rest, sf));
            }
        }
    }

    return results;
}

/**
 * 按点分路径定位目标 AST 节点
 * @param {ts.SourceFile} sf
 * @param {string} targetPath 例如 "Laya.Node.getComponent"、"Config"、""(代表文件顶层)
 * @param {object} [rule]
 * @returns {ts.Node[]}
 */
function findTargets(sf, targetPath, rule = {}) {
    let candidates;
    if (!targetPath || targetPath === '$root') {
        candidates = [sf];
    } else {
        const segments = targetPath.split('.').map(s => s.trim()).filter(Boolean);
        candidates = matchInContainer(sf, segments, sf);
    }

    if (typeof rule.match === 'function') {
        candidates = candidates.filter((node, idx) => rule.match(node, sf, idx));
    }
    if (typeof rule.overloadIndex === 'number') {
        const target = candidates[rule.overloadIndex];
        candidates = target ? [target] : [];
    }
    return candidates;
}

/**
 * 应用互不重叠的文本编辑区间（按位置倒序应用）
 * @param {string} text
 * @param {Array<{start: number, end: number, newText: string}>} edits
 * @returns {string}
 */
function applyTextEdits(text, edits) {
    if (!edits || edits.length === 0) return text;
    const sorted = [...edits].sort((a, b) => {
        if (b.start !== a.start) return b.start - a.start;
        return b.end - a.end;
    });

    for (let i = 0; i < sorted.length - 1; i++) {
        const curr = sorted[i];
        const next = sorted[i + 1];
        if (curr.start < next.end) {
            throw new Error(`[dts-transformer] 编辑区间发生重叠: [${next.start}, ${next.end}] 与 [${curr.start}, ${curr.end}]`);
        }
    }

    let result = text;
    for (const edit of sorted) {
        result = result.slice(0, edit.start) + edit.newText + result.slice(edit.end);
    }
    return result;
}

/**
 * 构造参数列表中的参数修改补丁
 * @param {ts.SignatureDeclarationBase} node
 * @param {ts.SourceFile} sf
 * @param {object} rule
 * @returns {Array<{start: number, end: number, newText: string}>}
 */
function buildParamEdits(node, sf, rule) {
    const params = node.parameters;
    if (!params) {
        throw new Error(`[dts-transformer] 目标节点 "${getNodeName(node, sf)}" 不包含参数列表`);
    }

    const findParam = (selector) => {
        if (typeof selector === 'number') {
            return params[selector] || null;
        }
        return params.find(p => p.name && p.name.getText(sf) === selector) || null;
    };

    if (rule.action === 'setType') {
        const paramNode = findParam(rule.param !== undefined ? rule.param : rule.paramIndex);
        if (!paramNode) {
            throw new Error(`[dts-transformer] 未找到参数: ${rule.param !== undefined ? rule.param : rule.paramIndex}`);
        }
        assertValidTypeText(rule.type, `${rule.target}(param)`);
        if (paramNode.type) {
            return [{start: paramNode.type.getStart(sf), end: paramNode.type.getEnd(), newText: rule.type}];
        }
        const anchorEnd = paramNode.questionToken ? paramNode.questionToken.getEnd() : paramNode.name.getEnd();
        return [{start: anchorEnd, end: anchorEnd, newText: `: ${rule.type}`}];
    }

    if (rule.action === 'setOptional') {
        const paramNode = findParam(rule.param !== undefined ? rule.param : rule.paramIndex);
        if (!paramNode) {
            throw new Error(`[dts-transformer] 未找到参数: ${rule.param !== undefined ? rule.param : rule.paramIndex}`);
        }
        if (rule.optional) {
            if (paramNode.questionToken) return [];
            return [{start: paramNode.name.getEnd(), end: paramNode.name.getEnd(), newText: '?'}];
        } else {
            if (!paramNode.questionToken) return [];
            return [{start: paramNode.questionToken.getStart(sf), end: paramNode.questionToken.getEnd(), newText: ''}];
        }
    }

    return [];
}

/**
 * 计算容器内部成员的默认缩进以及换行符
 * @param {ts.Node} container
 * @param {ts.SourceFile} sf
 * @returns {{indent: string, eol: string}}
 */
function detectContainerFormatting(container, sf) {
    const text = sf.getFullText();
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const children = getContainerChildren(container);

    if (children && children.length > 0) {
        const firstStart = children[0].getStart(sf);
        const lineStart = text.lastIndexOf('\n', firstStart - 1) + 1;
        const prefix = text.slice(lineStart, firstStart);
        if (/^[ \t]+$/.test(prefix)) {
            return {indent: prefix, eol};
        }
    }

    if (ts.isSourceFile(container)) {
        return {indent: '', eol};
    }

    const containerStart = container.getStart(sf);
    const lineStart = text.lastIndexOf('\n', containerStart - 1) + 1;
    const baseIndentMatch = text.slice(lineStart, containerStart).match(/^[ \t]*/);
    const baseIndent = baseIndentMatch ? baseIndentMatch[0] : '';
    const unit = baseIndent.includes('\t') ? '\t' : (text.includes('\t') ? '\t' : '    ');
    return {indent: baseIndent + unit, eol};
}

/**
 * 格式化多行文本以适配目标缩进与换行符
 * @param {string} snippet
 * @param {string} indent
 * @param {string} eol
 * @returns {string}
 */
function formatIndentedSnippet(snippet, indent, eol) {
    const lines = snippet.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    while (lines.length > 0 && !lines[0].trim()) lines.shift();
    while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
    return lines.map(line => (line.trim() ? indent + line : '')).join(eol);
}

/**
 * 针对单条规则生成文本编辑补丁
 * @param {ts.SourceFile} sf
 * @param {object} rule
 * @returns {Array<{start: number, end: number, newText: string}>}
 */
function computeEditsForRule(sf, rule) {
    if (rule.action === 'custom' && typeof rule.transform === 'function') {
        const result = rule.transform(sf, ts, {
            findTargets: (p, r) => findTargets(sf, p, r),
            applyTextEdits
        });
        if (typeof result === 'string') {
            return [{start: 0, end: sf.getFullText().length, newText: result}];
        }
        return Array.isArray(result) ? result : [];
    }

    const targets = findTargets(sf, rule.target, rule);
    if (targets.length === 0) {
        if (rule.ignoreMissing) return [];
        throw new Error(`[dts-transformer] 未找到目标节点: "${rule.target}" (文件: ${sf.fileName})`);
    }

    const text = sf.getFullText();
    const edits = [];

    for (const node of targets) {
        switch (rule.action) {
            case 'setType': {
                if (rule.param !== undefined || rule.paramIndex !== undefined) {
                    edits.push(...buildParamEdits(node, sf, rule));
                    break;
                }
                assertValidTypeText(rule.type, rule.target);
                if (node.type) {
                    edits.push({
                        start: node.type.getStart(sf),
                        end: node.type.getEnd(),
                        newText: rule.type
                    });
                } else if (ts.isMethodDeclaration(node) || ts.isMethodSignature(node) ||
                    ts.isFunctionDeclaration(node) || ts.isGetAccessorDeclaration(node) ||
                    ts.isCallSignatureDeclaration(node) || ts.isConstructSignatureDeclaration(node)) {
                    const closeParenPos = text.indexOf(')', node.parameters.end);
                    if (closeParenPos === -1) {
                        throw new Error(`[dts-transformer] 无法定位函数参数右括号: ${rule.target}`);
                    }
                    edits.push({
                        start: closeParenPos + 1,
                        end: closeParenPos + 1,
                        newText: `: ${rule.type}`
                    });
                } else if (ts.isPropertyDeclaration(node) || ts.isPropertySignature(node) || ts.isVariableDeclaration(node)) {
                    const anchorEnd = node.questionToken ? node.questionToken.getEnd() : node.name.getEnd();
                    edits.push({
                        start: anchorEnd,
                        end: anchorEnd,
                        newText: `: ${rule.type}`
                    });
                } else {
                    throw new Error(`[dts-transformer] 节点类型不支持 setType: ${rule.target}`);
                }
                break;
            }

            case 'setTypeParameters': {
                const rawParams = Array.isArray(rule.typeParameters)
                    ? rule.typeParameters.join(', ')
                    : (rule.typeParameters || '');
                const cleaned = rawParams.trim().replace(/^<|>$/g, '').trim();

                if (cleaned) {
                    assertValidTypeParamsText(cleaned, rule.target);
                }

                if (node.typeParameters && node.typeParameters.length > 0) {
                    const ltPos = text.lastIndexOf('<', node.typeParameters.pos);
                    const gtPos = text.indexOf('>', node.typeParameters.end);
                    if (ltPos === -1 || gtPos === -1) {
                        throw new Error(`[dts-transformer] 无法定位泛型尖括号: ${rule.target}`);
                    }
                    edits.push({
                        start: ltPos,
                        end: gtPos + 1,
                        newText: cleaned ? `<${cleaned}>` : ''
                    });
                } else if (cleaned) {
                    const anchor = ts.isConstructorDeclaration(node)
                        ? node.getStart(sf) + 'constructor'.length
                        : (node.name ? node.name.getEnd() : null);
                    if (anchor == null) {
                        throw new Error(`[dts-transformer] 节点不支持挂载泛型参数: ${rule.target}`);
                    }
                    edits.push({
                        start: anchor,
                        end: anchor,
                        newText: `<${cleaned}>`
                    });
                }
                break;
            }

            case 'setOptional': {
                if (rule.param !== undefined || rule.paramIndex !== undefined) {
                    edits.push(...buildParamEdits(node, sf, rule));
                    break;
                }
                if (!node.name) {
                    throw new Error(`[dts-transformer] 节点缺少名称，无法调整可选性: ${rule.target}`);
                }
                if (rule.optional) {
                    if (!node.questionToken) {
                        edits.push({start: node.name.getEnd(), end: node.name.getEnd(), newText: '?'});
                    }
                } else if (node.questionToken) {
                    edits.push({start: node.questionToken.getStart(sf), end: node.questionToken.getEnd(), newText: ''});
                }
                break;
            }

            case 'setModifiers': {
                const existing = ts.canHaveModifiers(node) ? (ts.getModifiers(node) || []) : [];
                const toRemove = new Set(rule.remove || []);
                const toAdd = (rule.add || []).filter(m => !existing.some(e => e.getText(sf) === m));

                for (const mod of existing) {
                    if (toRemove.has(mod.getText(sf))) {
                        let end = mod.getEnd();
                        while (end < text.length && (text[end] === ' ' || text[end] === '\t')) {
                            end++;
                        }
                        edits.push({start: mod.getStart(sf), end, newText: ''});
                    }
                }
                if (toAdd.length > 0) {
                    const insertPos = existing.length > 0 ? existing[0].getStart(sf) : node.getStart(sf);
                    edits.push({start: insertPos, end: insertPos, newText: `${toAdd.join(' ')} `});
                }
                break;
            }

            case 'setSignature': {
                if (!node.parameters) {
                    throw new Error(`[dts-transformer] 节点不包含函数/方法签名: ${rule.target}`);
                }
                // 1. 泛型参数
                if (rule.typeParameters !== undefined) {
                    const tpEdits = computeEditsForRule(sf, {
                        action: 'setTypeParameters',
                        target: rule.target,
                        typeParameters: rule.typeParameters,
                        match: (n) => n === node
                    });
                    edits.push(...tpEdits);
                }
                // 2. 参数列表整体或逐个参数替换
                if (typeof rule.params === 'string') {
                    const openParen = text.lastIndexOf('(', node.parameters.pos);
                    const closeParen = text.indexOf(')', node.parameters.end);
                    if (openParen === -1 || closeParen === -1) {
                        throw new Error(`[dts-transformer] 无法定位参数括号: ${rule.target}`);
                    }
                    const probe = `declare function __p__(${rule.params}): void;`;
                    const checkSf = ts.createSourceFile('__params_check__.d.ts', probe, ts.ScriptTarget.Latest, true);
                    if (checkSf.parseDiagnostics && checkSf.parseDiagnostics.length > 0) {
                        const msg = ts.flattenDiagnosticMessageText(checkSf.parseDiagnostics[0].messageText, '\n');
                        throw new Error(`[dts-transformer] 非法参数列表 "${rule.params}" (${rule.target}): ${msg}`);
                    }
                    edits.push({start: openParen + 1, end: closeParen, newText: rule.params});
                } else if (Array.isArray(rule.params)) {
                    for (const pRule of rule.params) {
                        if (pRule.type !== undefined) {
                            edits.push(...buildParamEdits(node, sf, {
                                action: 'setType',
                                target: rule.target,
                                param: pRule.param,
                                paramIndex: pRule.paramIndex,
                                type: pRule.type
                            }));
                        }
                        if (pRule.optional !== undefined) {
                            edits.push(...buildParamEdits(node, sf, {
                                action: 'setOptional',
                                target: rule.target,
                                param: pRule.param,
                                paramIndex: pRule.paramIndex,
                                optional: pRule.optional
                            }));
                        }
                    }
                }
                // 3. 返回值类型
                if (rule.returnType !== undefined) {
                    edits.push(...computeEditsForRule(sf, {
                        action: 'setType',
                        target: rule.target,
                        type: rule.returnType,
                        match: (n) => n === node
                    }));
                }
                break;
            }

            case 'setHeritage': {
                if (!ts.isClassDeclaration(node) && !ts.isInterfaceDeclaration(node)) {
                    throw new Error(`[dts-transformer] setHeritage 仅支持 class/interface: ${rule.target}`);
                }
                const clauseKind = rule.clause === 'implements'
                    ? ts.SyntaxKind.ImplementsKeyword
                    : ts.SyntaxKind.ExtendsKeyword;
                const clauseKeyword = rule.clause === 'implements' ? 'implements' : 'extends';
                const newTypes = Array.isArray(rule.types) ? rule.types.join(', ') : (rule.types || '').trim();
                if (newTypes) {
                    parseAndValidateDts(`${rule.target}(heritage)`, `declare class __H__ ${clauseKeyword} ${newTypes} {}`);
                }
                const clauses = node.heritageClauses || [];
                const targetClause = clauses.find(c => c.token === clauseKind);

                if (targetClause) {
                    if (newTypes) {
                        edits.push({
                            start: targetClause.getStart(sf),
                            end: targetClause.getEnd(),
                            newText: `${clauseKeyword} ${newTypes}`
                        });
                    } else {
                        let start = targetClause.getStart(sf);
                        while (start > 0 && (text[start - 1] === ' ' || text[start - 1] === '\t')) start--;
                        edits.push({start, end: targetClause.getEnd(), newText: ''});
                    }
                } else if (newTypes) {
                    const headerEnd = node.heritageClauses && node.heritageClauses.length
                        ? node.heritageClauses[node.heritageClauses.length - 1].getEnd()
                        : (node.typeParameters ? node.typeParameters.end : (node.name ? node.name.getEnd() : node.getStart(sf)));
                    const openBracePos = text.indexOf('{', headerEnd);
                    if (openBracePos === -1) {
                        throw new Error(`[dts-transformer] 无法定位类/接口左大括号: ${rule.target}`);
                    }
                    let insertStart = openBracePos;
                    while (insertStart > 0 && (text[insertStart - 1] === ' ' || text[insertStart - 1] === '\t')) {
                        insertStart--;
                    }
                    edits.push({
                        start: insertStart,
                        end: openBracePos,
                        newText: ` ${clauseKeyword} ${newTypes} `
                    });
                }
                break;
            }

            case 'addMember': {
                let containerKind = 'sourceFile';
                if (ts.isClassDeclaration(node)) containerKind = 'class';
                else if (ts.isInterfaceDeclaration(node)) containerKind = 'interface';
                else if (ts.isModuleDeclaration(node)) containerKind = 'namespace';
                else if (!ts.isSourceFile(node)) {
                    throw new Error(`[dts-transformer] 目标不支持插入成员/声明: ${rule.target}`);
                }

                assertValidSnippet(rule.code, containerKind, rule.target || '$root');
                const {indent, eol} = detectContainerFormatting(node, sf);
                const formatted = formatIndentedSnippet(rule.code, indent, eol);

                if (ts.isSourceFile(node)) {
                    if (rule.position === 'start') {
                        edits.push({start: 0, end: 0, newText: `${formatted}${eol}${eol}`});
                    } else {
                        const prefix = text.length > 0 && !text.endsWith('\n') ? eol : '';
                        edits.push({start: text.length, end: text.length, newText: `${prefix}${eol}${formatted}${eol}`});
                    }
                } else {
                    const body = ts.isModuleDeclaration(node)
                        ? (() => {
                            let cur = node;
                            while (cur.body && ts.isModuleDeclaration(cur.body)) cur = cur.body;
                            return cur.body;
                        })()
                        : node;
                    if (!body) {
                        throw new Error(`[dts-transformer] 目标容器缺少声明体: ${rule.target}`);
                    }
                    if (rule.position === 'start') {
                        const headerEnd = body.heritageClauses && body.heritageClauses.length
                            ? body.heritageClauses[body.heritageClauses.length - 1].getEnd()
                            : (body.typeParameters ? body.typeParameters.end : (body.name ? body.name.getEnd() : body.getStart(sf)));
                        const openBrace = text.indexOf('{', headerEnd);
                        if (openBrace === -1) {
                            throw new Error(`[dts-transformer] 无法定位声明体左大括号: ${rule.target}`);
                        }
                        edits.push({start: openBrace + 1, end: openBrace + 1, newText: `${eol}${formatted}${eol}`});
                    } else {
                        const closeBrace = body.getEnd() - 1;
                        const lineStart = text.lastIndexOf('\n', closeBrace - 1) + 1;
                        const beforeClose = text.slice(lineStart, closeBrace);
                        if (/^[ \t]*$/.test(beforeClose)) {
                            edits.push({start: lineStart, end: lineStart, newText: `${formatted}${eol}${eol}`});
                        } else {
                            edits.push({start: closeBrace, end: closeBrace, newText: `${eol}${formatted}${eol}`});
                        }
                    }
                }
                break;
            }

            case 'remove': {
                const targetNode = ts.isVariableDeclaration(node) &&
                node.parent && node.parent.declarations.length === 1 &&
                node.parent.parent && ts.isVariableStatement(node.parent.parent)
                    ? node.parent.parent
                    : node;

                let start = rule.keepComments ? targetNode.getStart(sf) : targetNode.getFullStart();
                let end = targetNode.getEnd();

                // 吸收紧随其后的单个换行符，防止留下空洞
                if (text[end] === '\r' && text[end + 1] === '\n') {
                    end += 2;
                } else if (text[end] === '\n') {
                    end += 1;
                }
                // 如果从某行中间开始删除且前面仅有空白缩进，一并清理
                if (rule.keepComments) {
                    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
                    if (/^[ \t]*$/.test(text.slice(lineStart, start))) {
                        start = lineStart;
                    }
                }
                edits.push({start, end, newText: ''});
                break;
            }

            default:
                throw new Error(`[dts-transformer] 未知操作类型: ${rule.action}`);
        }
    }

    return edits;
}

/**
 * 对单个 .d.ts 文件依次应用规则并执行 TS 语法闭环校验
 * @param {string} fileName 文件标识（用于诊断信息展示）
 * @param {string} content 原始 .d.ts 文本
 * @param {Array<object>} rules 规则列表
 * @returns {{code: string, changed: boolean, appliedCount: number}}
 */
function transformDts(fileName, content, rules) {
    if (!Array.isArray(rules) || rules.length === 0) {
        return {code: content, changed: false, appliedCount: 0};
    }

    let current = content;
    let appliedCount = 0;
    let sf = ts.createSourceFile(fileName, current, ts.ScriptTarget.Latest, true);

    for (const rule of rules) {
        const edits = computeEditsForRule(sf, rule);
        if (edits.length > 0) {
            current = applyTextEdits(current, edits);
            appliedCount++;
            sf = ts.createSourceFile(fileName, current, ts.ScriptTarget.Latest, true);
        }
    }

    if (appliedCount > 0) {
        parseAndValidateDts(fileName, current);
    }

    return {
        code: current,
        changed: current !== content,
        appliedCount
    };
}

module.exports = {
    transformDts,
    parseAndValidateDts,
    findTargets
};

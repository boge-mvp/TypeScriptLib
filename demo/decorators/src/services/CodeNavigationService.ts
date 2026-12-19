import { ICodeJumpTarget } from "./ICodeJumpTarget";
import { ISourceFileEntry, ISourceFileManifestEntry } from "./ISourceFileEntry";

interface IImportRef {
    readonly filePath: string;
    readonly exportName: string;
}

interface IFileSemanticInfo {
    readonly importTargets: Map<string, IImportRef>;
    readonly symbolTypeMap: Map<string, string>;
    readonly memberLineMap: Map<string, number>;
    readonly boundLayoutPaths: string[];
}

/**
 * 离线静态符号与路径跳转解析服务（支持增量索引、Manifest 路径感知、多行导入与成员访问链跳转）
 */
@Component
export class CodeNavigationService {

    private static readonly EXPORT_DECL_REGEX = /^\s*export\s+(?:abstract\s+)?(?:class|interface|type|function|const|enum)\s+([A-Za-z_$][\w$]*)/;
    private static readonly JSON_NAME_REGEX = /"name"\s*:\s*"([^"]+)"/;
    private static readonly JSON_SRC_REGEX = /"src"\s*:\s*"([^"]+\.json)"/;
    private static readonly BOUND_LAYOUT_REGEX = /(?:@UIBindView\s*\(\s*["']([^"']+\.json)["']|createUi\s*:\s*["']([^"']+\.json)["'])/g;
    private static readonly FGUI_DECORATOR_REGEX = /@Fgui(?:\s*\(\s*\))?\s*$/;
    private static readonly IDENT_CHAR_REGEX = /[A-Za-z0-9_$]/;
    private static readonly IDENT_TOKEN_REGEX = /^[A-Za-z_$][\w$]*$/;
    private static readonly IMPORT_LINE_REGEX = /\b(?:import|from|require)\b/;
    private static readonly NAMED_IMPORT_REGEX = /import\s*\{([^}]+)\}/;
    private static readonly MULTILINE_NAMED_IMPORT_REGEX = /import\s+(?:type\s+)?\{([\s\S]*?)\}\s*from\s*["']([^"']+)["']/g;
    private static readonly IMPORT_FROM_PATH_REGEX = /\bfrom\s+["']([^"']+)["']/;
    private static readonly FIELD_TYPE_DECL_REGEX = /^\s*(?:public|private|protected|readonly|static|override|\s)*([A-Za-z_$][\w$]*)\s*[!?]?\s*:\s*([A-Za-z_$][\w$]*)/;
    private static readonly VAR_TYPE_DECL_REGEX = /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*([A-Za-z_$][\w$]*)/;
    private static readonly VAR_NEW_DECL_REGEX = /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*new\s+([A-Za-z_$][\w$]*)\s*\(/;
    private static readonly VAR_GETBEAN_DECL_REGEX = /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*getBean(?:<([A-Za-z_$][\w$]*)>)?\s*\(\s*([A-Za-z_$][\w$]*)?/;
    private static readonly VAR_ALIAS_FIELD_REGEX = /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*this\.([A-Za-z_$][\w$]*)\s*;?/;
    private static readonly LOCAL_TYPE_DECL_REGEX = /^\s*(?:export\s+)?(?:abstract\s+)?(?:class|interface|enum|type|function)\s+([A-Za-z_$][\w$]*)/;
    private static readonly LOCAL_METHOD_DECL_REGEX = /^\s*(?:(?:public|private|protected|static|readonly|async|override|abstract)\s+)*(?:(?:get|set)\s+)?([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(/;
    private static readonly LOCAL_FIELD_DECL_REGEX = /^\s*(?:(?:public|private|protected|static|readonly|override)\s+)+([A-Za-z_$][\w$]*)\s*(?:\?|!)?\s*(?::|=|;)/;
    private static readonly NON_METHOD_KEYWORDS: ReadonlySet<string> = new Set<string>([
        "if",
        "for",
        "while",
        "switch",
        "catch",
        "constructor",
        "return",
        "super",
        "typeof",
        "instanceof",
        "new",
        "throw"
    ]);

    private readonly _manifestPathSet: Set<string> = new Set<string>();
    private readonly _fileMap: Map<string, ISourceFileEntry> = new Map<string, ISourceFileEntry>();
    private readonly _exportSymbolMap: Map<string, ICodeJumpTarget> = new Map<string, ICodeJumpTarget>();
    private readonly _jsonNodeLineMap: Map<string, ICodeJumpTarget[]> = new Map<string, ICodeJumpTarget[]>();
    private readonly _jsonChildLayoutMap: Map<string, string[]> = new Map<string, string[]>();
    private readonly _localSymbolCache: Map<string, Map<string, number>> = new Map<string, Map<string, number>>();
    private readonly _semanticCache: Map<string, IFileSemanticInfo> = new Map<string, IFileSemanticInfo>();

    public initManifest(manifest: readonly ISourceFileManifestEntry[]): void {
        this._manifestPathSet.clear();
        this._fileMap.clear();
        this._exportSymbolMap.clear();
        this._jsonNodeLineMap.clear();
        this._jsonChildLayoutMap.clear();
        this._localSymbolCache.clear();
        this._semanticCache.clear();

        for (const entry of manifest) {
            this._manifestPathSet.add(entry.path);
        }
    }

    public getRelatedLayoutPaths(filePath: string): readonly string[] {
        const result: string[] = [];
        const visited = new Set<string>();
        const pushUnique = (path: string): void => {
            const norm = this._normalizeLayoutPath(path) || path;
            if (!visited.has(norm) && this._hasKnownPath(norm)) {
                visited.add(norm);
                result.push(norm);
            }
        };

        if (filePath.endsWith(".ts")) {
            const semantic = this._getOrBuildSemanticInfo(filePath);
            for (const boundPath of semantic.boundLayoutPaths) {
                pushUnique(boundPath);
                const children = this._jsonChildLayoutMap.get(boundPath);
                if (children !== undefined) {
                    for (const childPath of children) {
                        pushUnique(childPath);
                    }
                }
            }
        } else if (this._isLayoutJsonPath(filePath)) {
            const children = this._jsonChildLayoutMap.get(filePath);
            if (children !== undefined) {
                for (const childPath of children) {
                    pushUnique(childPath);
                }
            }
        }

        return result;
    }

    public indexLoadedFile(file: ISourceFileEntry): void {
        if (this._fileMap.has(file.path)) {
            return;
        }
        this._fileMap.set(file.path, file);
        this._manifestPathSet.add(file.path);

        if (file.path.endsWith(".ts")) {
            this._indexTypeScriptExports(file);
        } else if (this._isLayoutJsonPath(file.path)) {
            this._indexJsonNodes(file);
        }
    }

    public resolveClickTarget(
        currentFilePath: string,
        lineText: string,
        charOffset: number,
        preferredLayoutPaths: readonly string[]
    ): Nullable<ICodeJumpTarget> {
        if (!lineText || charOffset < 0 || charOffset >= lineText.length) {
            return null;
        }

        const mergedLayoutPaths = this._buildMergedLayoutPaths(currentFilePath, preferredLayoutPaths);
        const stringSpan = this._extractStringLiteralAt(lineText, charOffset);
        if (stringSpan !== null) {
            const target = this._resolveStringLiteralTarget(
                currentFilePath,
                lineText,
                stringSpan.value,
                mergedLayoutPaths
            );
            if (target !== null) {
                return {
                    filePath: target.filePath,
                    line: target.line,
                    label: target.label,
                    startOffset: stringSpan.startOffset,
                    endOffset: stringSpan.endOffset,
                    ...(target.symbolName !== undefined ? { symbolName: target.symbolName } : {})
                };
            }
            return null;
        }

        const identSpan = this._extractIdentifierAt(lineText, charOffset);
        if (identSpan === null) {
            return null;
        }

        const token = identSpan.token;
        const receiverChain = this._extractMemberReceiverChain(lineText, identSpan.startOffset);
        if (receiverChain !== null) {
            const memberTarget = this._resolveMemberAccessTarget(
                currentFilePath,
                receiverChain,
                token,
                identSpan.startOffset,
                identSpan.endOffset
            );
            if (memberTarget !== null) {
                return memberTarget;
            }
        }

        const exportTarget = this._exportSymbolMap.get(token);
        if (exportTarget !== undefined) {
            const isSameDeclLine = exportTarget.filePath === currentFilePath
                && this._isExportDeclarationLine(lineText, token);
            if (!isSameDeclLine) {
                return {
                    filePath: exportTarget.filePath,
                    line: exportTarget.line,
                    label: exportTarget.label,
                    startOffset: identSpan.startOffset,
                    endOffset: identSpan.endOffset
                };
            }
        }

        const unloadedImportTarget = this._resolveUnloadedNamedImportToken(currentFilePath, lineText, token);
        if (unloadedImportTarget !== null) {
            return {
                filePath: unloadedImportTarget.filePath,
                line: unloadedImportTarget.line,
                label: unloadedImportTarget.label,
                startOffset: identSpan.startOffset,
                endOffset: identSpan.endOffset,
                symbolName: token
            };
        }

        const semantic = this._getOrBuildSemanticInfo(currentFilePath);
        const importedRef = semantic.importTargets.get(token);
        if (importedRef !== undefined) {
            const loadedExport = this._exportSymbolMap.get(importedRef.exportName);
            if (loadedExport !== undefined && loadedExport.filePath === importedRef.filePath) {
                return {
                    filePath: loadedExport.filePath,
                    line: loadedExport.line,
                    label: loadedExport.label,
                    startOffset: identSpan.startOffset,
                    endOffset: identSpan.endOffset
                };
            }
            return {
                filePath: importedRef.filePath,
                line: 1,
                label: importedRef.exportName,
                startOffset: identSpan.startOffset,
                endOffset: identSpan.endOffset,
                symbolName: importedRef.exportName
            };
        }

        const localSymbols = this._getOrBuildLocalSymbols(currentFilePath);
        const localLine = localSymbols.get(token);
        if (localLine !== undefined && !this._isLocalDeclarationLine(lineText, token)) {
            return {
                filePath: currentFilePath,
                line: localLine,
                label: token,
                startOffset: identSpan.startOffset,
                endOffset: identSpan.endOffset
            };
        }

        if (this._isLocalDeclarationLine(lineText, token)
            && this._isFguiBoundField(currentFilePath, lineText, token)) {
            const jsonTarget = this._resolveJsonNodeTarget(token, mergedLayoutPaths);
            if (jsonTarget !== null) {
                return {
                    filePath: jsonTarget.filePath,
                    line: jsonTarget.line,
                    label: jsonTarget.label,
                    startOffset: identSpan.startOffset,
                    endOffset: identSpan.endOffset
                };
            }
        }

        return null;
    }

    public findSymbolLineInFile(file: ISourceFileEntry, symbolName: string): number {
        if (!symbolName || !file.content) {
            return 1;
        }

        if (file.path.endsWith(".ts")) {
            const semantic = this._getOrBuildSemanticInfo(file.path, file);
            const memberLine = semantic.memberLineMap.get(symbolName);
            if (memberLine !== undefined) {
                return memberLine;
            }
        }

        const lines = file.content.split(/\r?\n/);
        if (file.path.endsWith(".ts")) {
            for (let i = 0; i < lines.length; i++) {
                const exportMatch = CodeNavigationService.EXPORT_DECL_REGEX.exec(lines[i]);
                if (exportMatch !== null && exportMatch[1] === symbolName) {
                    return i + 1;
                }
            }
            for (let i = 0; i < lines.length; i++) {
                if (this._matchLocalDeclarationName(lines[i]) === symbolName) {
                    return i + 1;
                }
            }
            return 1;
        }

        if (file.path.endsWith(".json")) {
            const dotIndex = symbolName.lastIndexOf(".");
            const leafName = dotIndex !== -1 ? symbolName.slice(dotIndex + 1) : symbolName;
            for (let i = 0; i < lines.length; i++) {
                const jsonMatch = CodeNavigationService.JSON_NAME_REGEX.exec(lines[i]);
                if (jsonMatch !== null && (jsonMatch[1] === symbolName || jsonMatch[1] === leafName)) {
                    return i + 1;
                }
            }
        }

        return 1;
    }

    private _indexTypeScriptExports(file: ISourceFileEntry): void {
        const lines = file.content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const match = CodeNavigationService.EXPORT_DECL_REGEX.exec(lines[i]);
            if (match !== null) {
                const symbolName = match[1];
                if (!this._exportSymbolMap.has(symbolName)) {
                    this._exportSymbolMap.set(symbolName, {
                        filePath: file.path,
                        line: i + 1,
                        label: symbolName
                    });
                }
            }
        }
    }

    private _indexJsonNodes(file: ISourceFileEntry): void {
        const lines = file.content.split(/\r?\n/);
        const childLayouts: string[] = [];
        for (let i = 0; i < lines.length; i++) {
            const srcMatch = CodeNavigationService.JSON_SRC_REGEX.exec(lines[i]);
            if (srcMatch !== null) {
                const childPath = this._normalizeLayoutPath(srcMatch[1]);
                if (childPath !== null && childPath !== undefined && childLayouts.indexOf(childPath) === -1) {
                    childLayouts.push(childPath);
                }
            }
            const match = CodeNavigationService.JSON_NAME_REGEX.exec(lines[i]);
            if (match !== null) {
                const nodeName = match[1];
                const target: ICodeJumpTarget = {
                    filePath: file.path,
                    line: i + 1,
                    label: nodeName
                };
                const existing = this._jsonNodeLineMap.get(nodeName);
                if (existing !== undefined) {
                    existing.push(target);
                } else {
                    this._jsonNodeLineMap.set(nodeName, [target]);
                }
            }
        }
        if (childLayouts.length > 0) {
            this._jsonChildLayoutMap.set(file.path, childLayouts);
        }
    }

    private _isLayoutJsonPath(filePath: string): boolean {
        return filePath.startsWith("res/layout/") && filePath.endsWith(".json");
    }

    private _resolveStringLiteralTarget(
        currentFilePath: string,
        lineText: string,
        literal: string,
        preferredLayoutPaths: readonly string[]
    ): Nullable<ICodeJumpTarget> {
        if (!literal) {
            return null;
        }

        // (a) 命中布局路径（res/layout/xxx.json 或 ./xxx.json）
        const layoutPath = this._normalizeLayoutPath(literal);
        if (layoutPath !== null && layoutPath !== undefined && this._hasKnownPath(layoutPath)) {
            return {
                filePath: layoutPath,
                line: 1,
                label: layoutPath
            };
        }

        // (b) 命中相对模块导入路径
        if ((literal.startsWith("./") || literal.startsWith("../"))
            && CodeNavigationService.IMPORT_LINE_REGEX.test(lineText)) {
            const resolvedTarget = this._resolveRelativeImport(currentFilePath, lineText, literal);
            if (resolvedTarget !== null) {
                return resolvedTarget;
            }
        }

        // (c) 命中节点路径或节点名
        return this._resolveJsonNodeTarget(literal, preferredLayoutPaths);
    }

    private _hasKnownPath(filePath: string): boolean {
        return this._manifestPathSet.has(filePath) || this._fileMap.has(filePath);
    }

    private _normalizeLayoutPath(literal: string): Nullable<string> {
        if (!literal.endsWith(".json")) {
            return null;
        }
        if (literal.startsWith("res/layout/")) {
            return literal;
        }
        if (literal.startsWith("./")) {
            return "res/layout/" + literal.slice(2);
        }
        return null;
    }

    private _resolveImportFilePath(currentFilePath: string, importLiteral: string): Nullable<string> {
        const baseParts = currentFilePath.split("/");
        baseParts.pop();

        const relParts = importLiteral.split("/");
        for (const segment of relParts) {
            if (segment === "" || segment === ".") {
                continue;
            }
            if (segment === "..") {
                if (baseParts.length > 0) {
                    baseParts.pop();
                }
            } else {
                baseParts.push(segment);
            }
        }

        const resolvedBase = baseParts.join("/");
        const candidates = [
            resolvedBase,
            resolvedBase + ".ts",
            resolvedBase + ".js",
            resolvedBase + ".json"
        ];

        for (const candidate of candidates) {
            if (this._hasKnownPath(candidate)) {
                return candidate;
            }
        }

        return null;
    }

    private _resolveRelativeImport(
        currentFilePath: string,
        lineText: string,
        importLiteral: string
    ): Nullable<ICodeJumpTarget> {
        const targetPath = this._resolveImportFilePath(currentFilePath, importLiteral);
        if (targetPath === null) {
            return null;
        }

        const namedMatch = CodeNavigationService.NAMED_IMPORT_REGEX.exec(lineText);
        if (namedMatch !== null) {
            const specifiers = namedMatch[1].split(",");
            let firstSymbolName: Nullable<string> = null;
            for (const spec of specifiers) {
                const rawName = spec.trim().split(/\s+as\s+/)[0].trim();
                if (!rawName) {
                    continue;
                }
                if (firstSymbolName === null) {
                    firstSymbolName = rawName;
                }
                const symTarget = this._exportSymbolMap.get(rawName);
                if (symTarget !== undefined && symTarget.filePath === targetPath) {
                    return symTarget;
                }
            }
            if (firstSymbolName !== null) {
                return {
                    filePath: targetPath,
                    line: 1,
                    label: firstSymbolName,
                    symbolName: firstSymbolName
                };
            }
        }

        return {
            filePath: targetPath,
            line: 1,
            label: targetPath
        };
    }

    private _resolveUnloadedNamedImportToken(
        currentFilePath: string,
        lineText: string,
        token: string
    ): Nullable<ICodeJumpTarget> {
        if (!CodeNavigationService.IMPORT_LINE_REGEX.test(lineText)) {
            return null;
        }

        const namedMatch = CodeNavigationService.NAMED_IMPORT_REGEX.exec(lineText);
        const fromMatch = CodeNavigationService.IMPORT_FROM_PATH_REGEX.exec(lineText);
        if (namedMatch === null || fromMatch === null) {
            return null;
        }

        const importLiteral = fromMatch[1];
        if (!importLiteral.startsWith("./") && !importLiteral.startsWith("../")) {
            return null;
        }

        let matchedExportName: Nullable<string> = null;
        const specifiers = namedMatch[1].split(",");
        for (const spec of specifiers) {
            const parts = spec.trim().split(/\s+as\s+/);
            const rawName = parts[0].trim();
            const aliasName = parts.length > 1 ? parts[1].trim() : rawName;
            if (rawName === token || aliasName === token) {
                matchedExportName = rawName;
                break;
            }
        }

        if (matchedExportName === null) {
            return null;
        }

        const targetPath = this._resolveImportFilePath(currentFilePath, importLiteral);
        if (targetPath === null) {
            return null;
        }

        return {
            filePath: targetPath,
            line: 1,
            label: matchedExportName,
            symbolName: matchedExportName
        };
    }

    private _resolveJsonNodeTarget(
        literal: string,
        preferredLayoutPaths: readonly string[]
    ): Nullable<ICodeJumpTarget> {
        const candidates: string[] = [literal];
        const dotIndex = literal.lastIndexOf(".");
        if (dotIndex !== -1 && dotIndex + 1 < literal.length) {
            candidates.push(literal.slice(dotIndex + 1));
        }

        for (const name of candidates) {
            const targets = this._jsonNodeLineMap.get(name);
            if (targets === undefined || targets.length === 0) {
                continue;
            }

            for (const preferredPath of preferredLayoutPaths) {
                for (const target of targets) {
                    if (target.filePath === preferredPath) {
                        return target;
                    }
                }
            }

            return targets[0];
        }

        return null;
    }

    private _extractStringLiteralAt(
        lineText: string,
        charOffset: number
    ): Nullable<{ readonly value: string; readonly startOffset: number; readonly endOffset: number }> {
        let quoteChar = "";
        let startIndex = -1;

        for (let i = 0; i < lineText.length; i++) {
            const ch = lineText[i];
            if (quoteChar === "") {
                if (ch === "\"" || ch === "'") {
                    quoteChar = ch;
                    startIndex = i;
                }
            } else {
                if (ch === "\\") {
                    i += 1;
                    continue;
                }
                if (ch === quoteChar) {
                    const endIndex = i;
                    if (charOffset >= startIndex && charOffset <= endIndex) {
                        return {
                            value: lineText.slice(startIndex + 1, endIndex),
                            startOffset: startIndex + 1,
                            endOffset: endIndex
                        };
                    }
                    quoteChar = "";
                    startIndex = -1;
                }
            }
        }

        return null;
    }

    private _extractIdentifierAt(
        lineText: string,
        charOffset: number
    ): Nullable<{ readonly token: string; readonly startOffset: number; readonly endOffset: number }> {
        if (!CodeNavigationService.IDENT_CHAR_REGEX.test(lineText[charOffset])) {
            return null;
        }

        let start = charOffset;
        while (start > 0 && CodeNavigationService.IDENT_CHAR_REGEX.test(lineText[start - 1])) {
            start -= 1;
        }

        let end = charOffset + 1;
        while (end < lineText.length && CodeNavigationService.IDENT_CHAR_REGEX.test(lineText[end])) {
            end += 1;
        }

        const token = lineText.slice(start, end);
        if (!CodeNavigationService.IDENT_TOKEN_REGEX.test(token)) {
            return null;
        }
        return {
            token,
            startOffset: start,
            endOffset: end
        };
    }

    private _isExportDeclarationLine(lineText: string, token: string): boolean {
        const match = CodeNavigationService.EXPORT_DECL_REGEX.exec(lineText);
        return match !== null && match[1] === token;
    }

    private _isLocalDeclarationLine(lineText: string, token: string): boolean {
        return this._matchLocalDeclarationName(lineText) === token;
    }

    private _getOrBuildLocalSymbols(filePath: string): Map<string, number> {
        const cached = this._localSymbolCache.get(filePath);
        if (cached !== undefined) {
            return cached;
        }

        const symbolMap = new Map<string, number>();
        this._localSymbolCache.set(filePath, symbolMap);

        const file = this._fileMap.get(filePath);
        if (file === undefined || !filePath.endsWith(".ts")) {
            return symbolMap;
        }

        const lines = file.content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const name = this._matchLocalDeclarationName(lines[i]);
            if (name !== null && name !== undefined && !symbolMap.has(name)) {
                symbolMap.set(name, i + 1);
            }
        }

        return symbolMap;
    }

    private _matchLocalDeclarationName(lineText: string): Nullable<string> {
        const typeMatch = CodeNavigationService.LOCAL_TYPE_DECL_REGEX.exec(lineText);
        if (typeMatch !== null) {
            return typeMatch[1];
        }

        const fieldMatch = CodeNavigationService.LOCAL_FIELD_DECL_REGEX.exec(lineText);
        if (fieldMatch !== null) {
            return fieldMatch[1];
        }

        const methodMatch = CodeNavigationService.LOCAL_METHOD_DECL_REGEX.exec(lineText);
        if (methodMatch !== null) {
            const name = methodMatch[1];
            if (!CodeNavigationService.NON_METHOD_KEYWORDS.has(name)) {
                return name;
            }
        }

        return null;
    }

    private _extractMemberReceiverChain(lineText: string, identStart: number): Nullable<string[]> {
        let pos = identStart - 1;
        while (pos >= 0 && /\s/.test(lineText[pos])) {
            pos -= 1;
        }
        if (pos < 0 || lineText[pos] !== ".") {
            return null;
        }
        pos -= 1;
        if (pos >= 0 && lineText[pos] === "?") {
            pos -= 1;
        }
        while (pos >= 0 && /\s/.test(lineText[pos])) {
            pos -= 1;
        }

        const chain: string[] = [];
        while (pos >= 0) {
            if (!CodeNavigationService.IDENT_CHAR_REGEX.test(lineText[pos])) {
                break;
            }
            const end = pos + 1;
            let start = pos;
            while (start > 0 && CodeNavigationService.IDENT_CHAR_REGEX.test(lineText[start - 1])) {
                start -= 1;
            }
            const seg = lineText.slice(start, end);
            chain.unshift(seg);
            pos = start - 1;
            while (pos >= 0 && /\s/.test(lineText[pos])) {
                pos -= 1;
            }
            if (pos >= 0 && lineText[pos] === ".") {
                pos -= 1;
                if (pos >= 0 && lineText[pos] === "?") {
                    pos -= 1;
                }
                while (pos >= 0 && /\s/.test(lineText[pos])) {
                    pos -= 1;
                }
                continue;
            }
            break;
        }

        return chain.length > 0 ? chain : null;
    }

    private _resolveMemberAccessTarget(
        currentFilePath: string,
        receiverChain: readonly string[],
        memberName: string,
        startOffset: number,
        endOffset: number
    ): Nullable<ICodeJumpTarget> {
        if (receiverChain.length === 1 && receiverChain[0] === "this") {
            const localSymbols = this._getOrBuildLocalSymbols(currentFilePath);
            const localLine = localSymbols.get(memberName);
            if (localLine !== undefined) {
                return {
                    filePath: currentFilePath,
                    line: localLine,
                    label: `this.${memberName}`,
                    startOffset,
                    endOffset
                };
            }
            return null;
        }

        const semantic = this._getOrBuildSemanticInfo(currentFilePath);
        let receiverType: Nullable<string> = null;

        if (receiverChain.length >= 2 && receiverChain[0] === "this") {
            const fieldName = receiverChain[1];
            receiverType = semantic.symbolTypeMap.get(fieldName) || null;
        } else {
            const head = receiverChain[0];
            receiverType = semantic.symbolTypeMap.get(head) || head;
        }

        if (!receiverType) {
            return null;
        }

        let targetFilePath: Nullable<string> = null;
        const importedRef = semantic.importTargets.get(receiverType);
        if (importedRef !== undefined) {
            targetFilePath = importedRef.filePath;
        } else {
            const exportedTarget = this._exportSymbolMap.get(receiverType);
            if (exportedTarget !== undefined) {
                targetFilePath = exportedTarget.filePath;
            }
        }

        if (!targetFilePath) {
            return null;
        }

        const targetFile = this._fileMap.get(targetFilePath);
        if (targetFile !== undefined) {
            const targetSemantic = this._getOrBuildSemanticInfo(targetFilePath, targetFile);
            const memberLine = targetSemantic.memberLineMap.get(memberName);
            if (memberLine !== undefined) {
                return {
                    filePath: targetFilePath,
                    line: memberLine,
                    label: `${receiverType}.${memberName}`,
                    startOffset,
                    endOffset
                };
            }
            const exportFallback = this._exportSymbolMap.get(receiverType);
            return {
                filePath: targetFilePath,
                line: exportFallback ? exportFallback.line : 1,
                label: `${receiverType}.${memberName}`,
                startOffset,
                endOffset
            };
        }

        return {
            filePath: targetFilePath,
            line: 1,
            label: `${receiverType}.${memberName}`,
            startOffset,
            endOffset,
            symbolName: memberName
        };
    }

    private _getOrBuildSemanticInfo(filePath: string, explicitFile?: ISourceFileEntry): IFileSemanticInfo {
        const cached = this._semanticCache.get(filePath);
        if (cached !== undefined) {
            return cached;
        }

        const info: IFileSemanticInfo = {
            importTargets: new Map<string, IImportRef>(),
            symbolTypeMap: new Map<string, string>(),
            memberLineMap: new Map<string, number>(),
            boundLayoutPaths: []
        };

        const file = explicitFile ?? this._fileMap.get(filePath);
        if (file === undefined || !filePath.endsWith(".ts")) {
            return info;
        }
        this._semanticCache.set(filePath, info);

        const layoutRegex = new RegExp(CodeNavigationService.BOUND_LAYOUT_REGEX.source, "g");
        let layoutMatch: RegExpExecArray | null = layoutRegex.exec(file.content);
        while (layoutMatch !== null) {
            const rawLayout = layoutMatch[1] || layoutMatch[2];
            const normLayout = rawLayout ? this._normalizeLayoutPath(rawLayout) : null;
            if (normLayout !== null && normLayout !== undefined
                && info.boundLayoutPaths.indexOf(normLayout) === -1) {
                info.boundLayoutPaths.push(normLayout);
            }
            layoutMatch = layoutRegex.exec(file.content);
        }

        const importRegex = new RegExp(CodeNavigationService.MULTILINE_NAMED_IMPORT_REGEX.source, "g");
        let importMatch: RegExpExecArray | null = importRegex.exec(file.content);
        while (importMatch !== null) {
            const specBody = importMatch[1];
            const importPathLiteral = importMatch[2];
            if (importPathLiteral.startsWith("./") || importPathLiteral.startsWith("../")) {
                const resolvedPath = this._resolveImportFilePath(filePath, importPathLiteral);
                if (resolvedPath !== null) {
                    const parts = specBody.split(",");
                    for (const part of parts) {
                        const clean = part.trim().replace(/^type\s+/, "");
                        if (!clean) {
                            continue;
                        }
                        const segments = clean.split(/\s+as\s+/);
                        const exportName = segments[0].trim();
                        const localName = segments.length > 1 ? segments[1].trim() : exportName;
                        if (exportName && localName) {
                            info.importTargets.set(localName, {
                                filePath: resolvedPath,
                                exportName
                            });
                        }
                    }
                }
            }
            importMatch = importRegex.exec(file.content);
        }

        const lines = file.content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            const declName = this._matchLocalDeclarationName(line);
            if (declName !== null && declName !== undefined && !info.memberLineMap.has(declName)) {
                info.memberLineMap.set(declName, i + 1);
            }

            const fieldMatch = CodeNavigationService.FIELD_TYPE_DECL_REGEX.exec(line);
            if (fieldMatch !== null && fieldMatch[1] && fieldMatch[2]) {
                info.symbolTypeMap.set(fieldMatch[1], fieldMatch[2]);
                continue;
            }

            const varTypeMatch = CodeNavigationService.VAR_TYPE_DECL_REGEX.exec(line);
            if (varTypeMatch !== null && varTypeMatch[1] && varTypeMatch[2]) {
                info.symbolTypeMap.set(varTypeMatch[1], varTypeMatch[2]);
                continue;
            }

            const newMatch = CodeNavigationService.VAR_NEW_DECL_REGEX.exec(line);
            if (newMatch !== null && newMatch[1] && newMatch[2]) {
                info.symbolTypeMap.set(newMatch[1], newMatch[2]);
                continue;
            }

            const getBeanMatch = CodeNavigationService.VAR_GETBEAN_DECL_REGEX.exec(line);
            if (getBeanMatch !== null && getBeanMatch[1]) {
                const beanType = getBeanMatch[2] || getBeanMatch[3];
                if (beanType) {
                    info.symbolTypeMap.set(getBeanMatch[1], beanType);
                    continue;
                }
            }

            const aliasMatch = CodeNavigationService.VAR_ALIAS_FIELD_REGEX.exec(line);
            if (aliasMatch !== null && aliasMatch[1] && aliasMatch[2]) {
                const fieldType = info.symbolTypeMap.get(aliasMatch[2]);
                if (fieldType) {
                    info.symbolTypeMap.set(aliasMatch[1], fieldType);
                }
            }
        }

        return info;
    }

    private _buildMergedLayoutPaths(
        currentFilePath: string,
        preferredLayoutPaths: readonly string[]
    ): readonly string[] {
        const ownLayouts = this.getRelatedLayoutPaths(currentFilePath);
        if (ownLayouts.length === 0) {
            return preferredLayoutPaths;
        }
        const merged: string[] = [];
        const seen = new Set<string>();
        for (const p of ownLayouts) {
            if (!seen.has(p)) {
                seen.add(p);
                merged.push(p);
            }
        }
        for (const p of preferredLayoutPaths) {
            if (!seen.has(p)) {
                seen.add(p);
                merged.push(p);
            }
        }
        return merged;
    }

    private _isFguiBoundField(filePath: string, lineText: string, fieldName: string): boolean {
        if (CodeNavigationService.FGUI_DECORATOR_REGEX.test(lineText.slice(0, lineText.indexOf(fieldName)))) {
            return true;
        }
        const file = this._fileMap.get(filePath);
        if (file === undefined) {
            return false;
        }
        const lines = file.content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            if (lines[i] === lineText) {
                for (let j = i - 1; j >= 0; j--) {
                    const prev = lines[j].trim();
                    if (!prev) {
                        continue;
                    }
                    return CodeNavigationService.FGUI_DECORATOR_REGEX.test(prev);
                }
                break;
            }
        }
        return false;
    }
}

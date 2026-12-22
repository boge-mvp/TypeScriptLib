import { CodeNavigationService } from "../services/CodeNavigationService";
import { ICodeJumpTarget } from "../services/ICodeJumpTarget";
import { ISourceFileEntry, ISourceFileManifestEntry } from "../services/ISourceFileEntry";
import { SingletonCounterService } from "../services/SingletonCounterService";
import { SourceCodeService } from "../services/SourceCodeService";
import { IDecoratorTabMeta } from "./IDecoratorTabMeta";
import { ILogRecord } from "./ILogRecord";

interface IPrismGlobal {
    highlightElement(element: Element): void;
    highlight(text: string, grammar: Record<string, unknown>, language: string): string;
    languages?: Record<string, Record<string, unknown>>;
}

declare const Prism: IPrismGlobal | undefined;

interface ICaretPosition {
    readonly offsetNode: Node;
    readonly offset: number;
}

interface IDocumentWithCaretPosition extends Document {
    caretPositionFromPoint?(x: number, y: number): ICaretPosition | null;
}

interface IDecoratorWorkbenchGlobal {
    getSourceManifest: () => readonly ISourceFileManifestEntry[];
    loadSourceFile: (filePath: string) => Promise<Nullable<ISourceFileEntry>>;
    getSourceFile: (filePath: string) => Nullable<ISourceFileEntry>;
    resolveCodeClick: (
        currentFilePath: string,
        lineText: string,
        charOffset: number,
        preferredLayoutPaths: readonly string[]
    ) => Nullable<ICodeJumpTarget>;
    selectTab: (index: number) => void;
}

interface IWorkbenchWindow extends Window {
    __decoratorWorkbench?: IDecoratorWorkbenchGlobal;
}

const DIR_ORDER: readonly string[] = [
    "src/views",
    "src/experimental",
    "src/services",
    "src/bridge",
    "src",
    "res/layout",
    "工程与样式"
];

const TAB_DEFINITIONS: readonly IDecoratorTabMeta[] = [
    {
        index: 0,
        shortTitle: "1. @OnState",
        subtitle: "状态监听与谓词过滤",
        decorators: ["@OnState", "@ClickOn", "@Fgui"],
        sourceFiles: [
            "src/views/OnStateDemoPanel.ts",
            "res/layout/onStateDemoPanel.json",
            "res/layout/nestedBoxPanel.json"
        ]
    },
    {
        index: 1,
        shortTitle: "2. @ListRenderer & @OnListItemClick",
        subtitle: "列表绑定、可选模板与点击卸载清理",
        decorators: ["@ListRenderer", "@ListProvider", "@OnListItemClick", "@UIBindView"],
        sourceFiles: [
            "src/views/ListDemoPanel.ts",
            "res/layout/listDemoPanel.json",
            "src/views/ListCardItemView.ts",
            "res/layout/listCardItem.json",
            "src/views/ListBannerItemView.ts",
            "res/layout/listBannerItem.json",
            "src/views/ListHeroItemView.ts",
            "res/layout/listHeroItem.json",
            "src/views/DynamicSubPanel.ts",
            "res/layout/dynamicSubPanel.json"
        ]
    },
    {
        index: 2,
        shortTitle: "3. @ClickOn & @EventOn",
        subtitle: "点击防穿透、路径与悬停",
        decorators: ["@ClickOn", "@EventOn", "@Fgui"],
        sourceFiles: [
            "src/views/EventDemoPanel.ts",
            "res/layout/eventDemoPanel.json",
            "res/layout/nestedBoxPanel.json",
            "res/layout/hoverCardPanel.json"
        ]
    },
    {
        index: 3,
        shortTitle: "4. @AppMain & @Ready & @Bean",
        subtitle: "启动链、全局就绪与工厂",
        decorators: ["@AppMain", "@Bean", "@Ready", "@Resource"],
        sourceFiles: [
            "src/views/BootLifecyclePanel.ts",
            "res/layout/bootLifecyclePanel.json",
            "src/DecoratorTestApp.ts",
            "src/services/AppConfigBean.ts"
        ]
    },
    {
        index: 4,
        shortTitle: "5. @Component & @Resource",
        subtitle: "DI 单例、命名与大小写",
        decorators: ["@Component", "@Resource"],
        sourceFiles: [
            "src/views/DiContainerPanel.ts",
            "res/layout/diContainerPanel.json",
            "src/services/SingletonCounterService.ts",
            "src/services/KeyedCacheService.ts",
            "src/services/ManualWidgetService.ts"
        ]
    },
    {
        index: 5,
        shortTitle: "6. @Lazy & @BindThis",
        subtitle: "懒计算缓存与上下文锁定",
        decorators: ["@Lazy", "@BindThis"],
        sourceFiles: [
            "src/views/PropertyMethodPanel.ts",
            "res/layout/propertyMethodPanel.json"
        ]
    },
    {
        index: 6,
        shortTitle: "7. @TimerLoop & 延迟调度",
        subtitle: "定时轮询与合帧/延迟",
        decorators: ["@TimerLoop", "@TimerFrameLoop", "@CallLater", "@CallDelay", "@CallDelayByFrame"],
        sourceFiles: [
            "src/views/TimerDelayPanel.ts",
            "res/layout/timerDelayPanel.json"
        ]
    },
    {
        index: 7,
        shortTitle: "8. @Actions & @OnResize",
        subtitle: "消息总线排序与舞台适配",
        decorators: ["@Actions", "@OnResize"],
        sourceFiles: [
            "src/views/ActionsResizePanel.ts",
            "res/layout/actionsResizePanel.json",
            "src/views/MainView.ts",
            "res/layout/mainView.json"
        ]
    },
    {
        index: 8,
        shortTitle: "9. @HttpClient & @Store",
        subtitle: "声明式配置、网络请求与持久化缓存",
        decorators: ["@Config", "@HttpClient", "@Get", "@Post", "@Cache", "@Store", "@Persist"],
        sourceFiles: [
            "src/views/NetworkStoragePanel.ts",
            "res/layout/networkStoragePanel.json",
            "src/services/DemoNetworkConfig.ts",
            "src/services/UserApiService.ts",
            "src/services/PlayerStore.ts",
            "src/experimental/NetworkAnnotations.ts",
            "src/experimental/StorageAnnotations.ts"
        ]
    }
];

/**
 * HTML5 IDE 工作台壳层与 Laya/TSCore 沙盒双向桥接器
 */
export class WorkbenchBridge {

    private static _instance: Nullable<WorkbenchBridge> = null;

    public static get tabs(): readonly IDecoratorTabMeta[] {
        return TAB_DEFINITIONS;
    }

    public static mount(
        counterService: SingletonCounterService,
        sourceService: SourceCodeService,
        onSelectTab: (index: number) => void,
        onClearLogs: () => void,
        onRequestLayoutSync: () => void
    ): WorkbenchBridge {
        if (!WorkbenchBridge._instance) {
            WorkbenchBridge._instance = new WorkbenchBridge(
                counterService,
                sourceService,
                onSelectTab,
                onClearLogs,
                onRequestLayoutSync
            );
        }
        return WorkbenchBridge._instance;
    }

    private readonly _counterService: SingletonCounterService;
    private readonly _sourceService: SourceCodeService;
    private readonly _navService: CodeNavigationService;
    private readonly _onSelectTab: (index: number) => void;
    private readonly _onClearLogs: () => void;
    private readonly _onRequestLayoutSync: () => void;

    private _activeTabIndex: number = 0;
    private _openTabs: string[] = [];
    private _activeFilePath: string = "";
    private _activeLines: string[] = [];
    private _lineEls: HTMLDivElement[] = [];
    private _foldRanges: Map<number, number> = new Map();
    private _collapsedFolds: Set<number> = new Set();
    private _renderToken: number = 0;
    private _pendingJumpLine: number = 0;
    private _treeCollapsed: boolean = true;
    private _treeOnlyCurrentTopic: boolean = false;
    private _treeKeyword: string = "";
    private readonly _collapsedDirs: Set<string> = new Set();
    private _codeFontSize: number = 13;
    private _logsCollapsed: boolean = false;
    private _stageW: number = 460;
    private _stageH: number = 492;
    private _copyResetTimer: number = 0;
    private _highlightTimer: number = 0;

    private constructor(
        counterService: SingletonCounterService,
        sourceService: SourceCodeService,
        onSelectTab: (index: number) => void,
        onClearLogs: () => void,
        onRequestLayoutSync: () => void
    ) {
        this._counterService = counterService;
        this._sourceService = sourceService;
        this._navService = new CodeNavigationService();
        this._navService.initManifest(this._sourceService.getManifest());
        this._onSelectTab = onSelectTab;
        this._onClearLogs = onClearLogs;
        this._onRequestLayoutSync = onRequestLayoutSync;

        this.ensurePrismLanguages();
        this.exposeGlobalBridge();
        this.renderNavigation();
        this.bindControls();
        this.syncTabState(0);
        this.syncLogs(this._counterService.logHistory);
    }

    public getSourceManifest(): readonly ISourceFileManifestEntry[] {
        return this._sourceService.getManifest();
    }

    public async loadSourceFile(filePath: string): Promise<Nullable<ISourceFileEntry>> {
        const entry = await this._sourceService.loadFile(filePath);
        if (entry) {
            this._navService.indexLoadedFile(entry);
        }
        return entry;
    }

    public getSourceFile(filePath: string): Nullable<ISourceFileEntry> {
        return this._sourceService.getFileByPath(filePath);
    }

    public resolveCodeClick(
        currentFilePath: string,
        lineText: string,
        charOffset: number,
        preferredLayoutPaths: readonly string[]
    ): Nullable<ICodeJumpTarget> {
        return this._navService.resolveClickTarget(
            currentFilePath,
            lineText,
            charOffset,
            preferredLayoutPaths,
            this.getSourceManifest()
        );
    }

    private exposeGlobalBridge(): void {
        if (typeof window === "undefined") return;
        const win = window as IWorkbenchWindow;
        win.__decoratorWorkbench = {
            getSourceManifest: () => this.getSourceManifest(),
            loadSourceFile: (filePath: string) => this.loadSourceFile(filePath),
            getSourceFile: (filePath: string) => this.getSourceFile(filePath),
            resolveCodeClick: (
                currentFilePath: string,
                lineText: string,
                charOffset: number,
                preferredLayoutPaths: readonly string[]
            ) => this.resolveCodeClick(currentFilePath, lineText, charOffset, preferredLayoutPaths),
            selectTab: (index: number) => this._onSelectTab(index)
        };
    }

    public syncTabState(index: number): void {
        const clamped = Math.max(0, Math.min(index, TAB_DEFINITIONS.length - 1));
        this._activeTabIndex = clamped;
        const meta = TAB_DEFINITIONS[clamped];

        const navEl = document.getElementById("wb-nav-list");
        if (navEl) {
            const buttons = navEl.querySelectorAll<HTMLButtonElement>("[data-tab-index]");
            buttons.forEach(btn => {
                const idx = Number.parseInt(btn.dataset.tabIndex || "-1", 10);
                const isActive = idx === clamped;
                btn.classList.toggle("is-active", isActive);
                btn.setAttribute("aria-current", isActive ? "page" : "false");
            });
        }

        const stageBadge = document.getElementById("wb-stage-title");
        if (stageBadge && meta) {
            stageBadge.textContent = `${meta.shortTitle} · ${meta.subtitle}`;
        }

        const stageTags = document.getElementById("wb-stage-tags");
        if (stageTags && meta) {
            stageTags.innerHTML = "";
            for (const tag of meta.decorators) {
                const span = document.createElement("span");
                span.className = "wb-chip";
                span.textContent = tag;
                stageTags.appendChild(span);
            }
        }

        this._openTabs = meta ? [...meta.sourceFiles] : [];
        this._activeFilePath = this._openTabs.length > 0 ? this._openTabs[0] : "";

        this.syncStatusHint(`TAB ${clamped + 1}/${TAB_DEFINITIONS.length} ACTIVE`);
        this.renderCodeTabs();
        this.renderProjectTree();
        this.syncStats();

        if (this._activeFilePath && !this.getSourceFile(this._activeFilePath)) {
            void this.loadAndOpenFileInTab(this._activeFilePath);
        }

        if (meta) {
            this.schedulePrefetchLayoutJsons(meta);
        }
    }

    private schedulePrefetchLayoutJsons(meta: IDecoratorTabMeta): void {
        const jsonPaths = meta.sourceFiles.filter(
            p => p.endsWith(".json") && !this.getSourceFile(p)
        );
        if (jsonPaths.length === 0) return;

        const runPrefetch = (): void => {
            for (const jsonPath of jsonPaths) {
                if (!this.getSourceFile(jsonPath)) {
                    void this.loadSourceFile(jsonPath);
                }
            }
        };

        const winWithIdle = window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        };
        if (typeof winWithIdle.requestIdleCallback === "function") {
            winWithIdle.requestIdleCallback(runPrefetch, { timeout: 600 });
        } else {
            window.setTimeout(runPrefetch, 120);
        }
    }

    public syncStageSize(width: number, height: number): void {
        this._stageW = width;
        this._stageH = height;
        this.syncStats();
    }

    public syncStatusHint(text: string): void {
        const el = document.getElementById("wb-status-hint");
        if (el) {
            el.textContent = text;
        }
    }

    public syncLogs(records: readonly ILogRecord[]): void {
        this.syncStats();
        const countEl = document.getElementById("wb-log-count");
        if (countEl) {
            countEl.textContent = String(records.length);
        }

        const listEl = document.getElementById("wb-log-list");
        const emptyEl = document.getElementById("wb-log-empty");
        if (!listEl) return;

        listEl.innerHTML = "";
        if (records.length === 0) {
            if (emptyEl) emptyEl.classList.remove("is-hidden");
            return;
        }
        if (emptyEl) emptyEl.classList.add("is-hidden");

        const frag = document.createDocumentFragment();
        const maxRows = Math.min(records.length, 100);
        for (let i = 0; i < maxRows; i++) {
            const entry = records[i];
            const row = document.createElement("button");
            row.type = "button";
            row.className = "wb-log-row";

            const badge = document.createElement("span");
            badge.className = `wb-log-badge is-${entry.level === "ok" ? "ok" : entry.level === "warn" ? "warn" : "info"}`;
            badge.textContent = entry.tag;

            const msg = document.createElement("span");
            msg.className = "wb-log-msg";
            msg.textContent = entry.message;

            const time = document.createElement("span");
            time.className = "wb-log-time";
            time.textContent = entry.time;

            row.appendChild(badge);
            row.appendChild(msg);
            row.appendChild(time);
            row.addEventListener("click", () => {
                const summary = entry.message.length > 56 ? `${entry.message.slice(0, 56)}...` : entry.message;
                this.syncStatusHint(`[${entry.time}] ${entry.tag}: ${summary}`);
            });
            frag.appendChild(row);
        }
        listEl.appendChild(frag);
    }

    public syncStats(): void {
        const statsEl = document.getElementById("wb-stats");
        if (!statsEl) return;
        const instId = this._counterService.instanceId;
        const visits = this._counterService.visitCount;
        const logs = this._counterService.logHistory.length;
        statsEl.textContent = `Bean#${instId} · Visits ${visits} · Logs ${logs} · Stage ${this._stageW}×${this._stageH}`;
    }

    public openFileInTab(filePath: string, targetLine?: number, symbolName?: string): void {
        const cached = this.getSourceFile(filePath);
        if (!cached) {
            if (!this.findManifestEntry(filePath)) return;
            if (this._openTabs.indexOf(filePath) < 0) {
                this._openTabs.push(filePath);
            }
            this._activeFilePath = filePath;
            this._pendingJumpLine = typeof targetLine === "number" && targetLine > 0 ? targetLine : 0;
            this.renderCodeTabs();
            this.renderProjectTree();
            void this.loadAndOpenFileInTab(filePath, targetLine, symbolName);
            return;
        }

        const resolvedLine = symbolName && (!targetLine || targetLine <= 1)
            ? this._navService.findSymbolLineInFile(cached, symbolName)
            : targetLine;

        if (this._openTabs.indexOf(filePath) < 0) {
            this._openTabs.push(filePath);
        }
        this._activeFilePath = filePath;
        this._pendingJumpLine = typeof resolvedLine === "number" && resolvedLine > 0 ? resolvedLine : 0;
        this.renderCodeTabs();
        this.renderProjectTree();

        if (this._pendingJumpLine > 0) {
            const jumpTo = this._pendingJumpLine;
            window.requestAnimationFrame(() => {
                this.scrollToAndHighlightLine(jumpTo);
            });
        }
    }

    private async loadAndOpenFileInTab(filePath: string, targetLine?: number, symbolName?: string): Promise<void> {
        const loaded = await this.loadSourceFile(filePath);
        if (!loaded) return;
        const resolvedLine = symbolName && (!targetLine || targetLine <= 1)
            ? this._navService.findSymbolLineInFile(loaded, symbolName)
            : targetLine;
        if (this._activeFilePath === filePath) {
            this._pendingJumpLine = typeof resolvedLine === "number" && resolvedLine > 0 ? resolvedLine : 0;
            this.renderCodeTabs();
            this.renderProjectTree();
            if (this._pendingJumpLine > 0) {
                const jumpTo = this._pendingJumpLine;
                window.requestAnimationFrame(() => {
                    this.scrollToAndHighlightLine(jumpTo);
                });
            }
        }
    }

    private findManifestEntry(filePath: string): Nullable<ISourceFileManifestEntry> {
        const manifest = this.getSourceManifest();
        for (const entry of manifest) {
            if (entry.path === filePath) {
                return entry;
            }
        }
        return null;
    }

    private deriveDir(filePath: string): string {
        const normalized = filePath.replace(/\\/g, "/");
        const lastSlash = normalized.lastIndexOf("/");
        return lastSlash > 0 ? normalized.slice(0, lastSlash) : "";
    }

    private deriveFileName(filePath: string): string {
        const normalized = filePath.replace(/\\/g, "/");
        const lastSlash = normalized.lastIndexOf("/");
        return lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
    }

    private ensurePrismLanguages(): void {
        if (typeof Prism === "undefined" || !Prism.languages) return;
        if (!Prism.languages.json) {
            Prism.languages.json = {
                property: {
                    pattern: /(^|[^\\])"(?:\\.|[^\\"\r\n])*"(?=\s*:)/,
                    lookbehind: true,
                    greedy: true
                },
                string: {
                    pattern: /(^|[^\\])"(?:\\.|[^\\"\r\n])*"(?!\s*:)/,
                    lookbehind: true,
                    greedy: true
                },
                comment: {
                    pattern: /\/\/.*|\/\*[\s\S]*?(?:\*\/|$)/,
                    greedy: true
                },
                number: /-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b/i,
                punctuation: /[{}[\],]/,
                operator: /:/,
                boolean: /\b(?:false|true)\b/,
                null: {
                    pattern: /\bnull\b/,
                    alias: "keyword"
                }
            };
        }
        if (!Prism.languages.css) {
            Prism.languages.css = {
                comment: /\/\*[\s\S]*?\*\//,
                atrule: {
                    pattern: /@[\w-](?:[^;{\s]|\s+(?![\s{]))*(?:;|(?=\s*\{))/,
                    inside: {
                        rule: /^@[\w-]+/
                    }
                },
                selector: {
                    pattern: /(?:^|[{}\s])[^{}\s](?:[^{}]|\s+(?![\s{]))*(?=\s*\{)/,
                    lookbehind: true
                },
                property: /(?!\s)[-_a-z\xA0-\uFFFF](?:(?!\s)[-\w\xA0-\uFFFF])*(?=\s*:)/i,
                string: {
                    pattern: /"(?:\\.|[^\\"\r\n])*"|'(?:\\.|[^\\'\r\n])*'/,
                    greedy: true
                },
                number: /-?\b\d+(?:\.\d+)?(?:px|em|rem|%|vw|vh|ms|s|deg)?\b/i,
                punctuation: /[{}();:,]/
            };
        }
    }

    private renderNavigation(): void {
        const navEl = document.getElementById("wb-nav-list");
        if (!navEl) return;
        navEl.innerHTML = "";
        const frag = document.createDocumentFragment();
        for (const meta of TAB_DEFINITIONS) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "wb-nav-item";
            btn.dataset.tabIndex = String(meta.index);

            const title = document.createElement("span");
            title.className = "wb-nav-title";
            title.textContent = meta.shortTitle;

            const sub = document.createElement("span");
            sub.className = "wb-nav-sub";
            sub.textContent = meta.subtitle;

            btn.appendChild(title);
            btn.appendChild(sub);
            btn.addEventListener("click", () => {
                this._onSelectTab(meta.index);
            });
            frag.appendChild(btn);
        }
        navEl.appendChild(frag);
    }

    private renderProjectTree(): void {
        const treeEl = document.getElementById("wb-tree-list");
        if (!treeEl) return;

        const meta = TAB_DEFINITIONS[this._activeTabIndex];
        const topicSet = new Set<string>(meta ? meta.sourceFiles : []);
        const keyword = this._treeKeyword.trim().toLowerCase();

        const manifest = this.getSourceManifest();
        const sourceList = keyword
            ? manifest.filter(
                (entry) =>
                    entry.title.toLowerCase().includes(keyword) ||
                    entry.path.toLowerCase().includes(keyword) ||
                    entry.category.toLowerCase().includes(keyword)
            )
            : manifest;

        const filtered = this._treeOnlyCurrentTopic
            ? sourceList.filter(f => topicSet.has(f.path))
            : sourceList;

        treeEl.innerHTML = "";
        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.className = "wb-tree-empty";
            empty.textContent = keyword ? "未找到匹配的工程文件" : "当前筛选无文件";
            treeEl.appendChild(empty);
            return;
        }

        const grouped = new Map<string, ISourceFileManifestEntry[]>();
        for (const file of filtered) {
            const groupKey = file.category || this.deriveDir(file.path) || "工程与样式";
            const list = grouped.get(groupKey) || [];
            list.push(file);
            grouped.set(groupKey, list);
        }

        const sortedDirs = Array.from(grouped.keys()).sort((a, b) => {
            const ia = DIR_ORDER.indexOf(a);
            const ib = DIR_ORDER.indexOf(b);
            if (ia >= 0 && ib >= 0) return ia - ib;
            if (ia >= 0) return -1;
            if (ib >= 0) return 1;
            return a.localeCompare(b);
        });

        const frag = document.createDocumentFragment();
        for (const dir of sortedDirs) {
            const files = grouped.get(dir) || [];
            const isCollapsed = !keyword && this._collapsedDirs.has(dir);

            const group = document.createElement("div");
            group.className = "wb-tree-group";

            const head = document.createElement("button");
            head.type = "button";
            head.className = "wb-tree-group-head";

            const arrow = document.createElement("span");
            arrow.className = "wb-tree-arrow";
            arrow.textContent = isCollapsed ? "▸" : "▾";

            const name = document.createElement("span");
            name.className = "wb-tree-group-name";
            name.textContent = dir;

            const count = document.createElement("span");
            count.className = "wb-tree-group-count";
            count.textContent = String(files.length);

            head.appendChild(arrow);
            head.appendChild(name);
            head.appendChild(count);
            head.addEventListener("click", () => {
                if (this._collapsedDirs.has(dir)) {
                    this._collapsedDirs.delete(dir);
                } else {
                    this._collapsedDirs.add(dir);
                }
                this.renderProjectTree();
            });

            const itemsWrap = document.createElement("div");
            itemsWrap.className = `wb-tree-group-items${isCollapsed ? " is-collapsed" : ""}`;

            for (const file of files) {
                const item = document.createElement("button");
                item.type = "button";
                item.className = "wb-tree-item";
                if (file.path === this._activeFilePath) {
                    item.classList.add("is-active");
                }
                if (topicSet.has(file.path)) {
                    item.classList.add("is-topic");
                }
                item.title = file.path;
                item.dataset.filePath = file.path;

                const left = document.createElement("span");
                left.className = "wb-tree-item-left";

                const dot = document.createElement("span");
                dot.className = "wb-tree-topic-dot";
                dot.setAttribute("aria-hidden", "true");

                const label = document.createElement("span");
                label.className = "wb-tree-item-name";
                label.textContent = file.title || this.deriveFileName(file.path);

                left.appendChild(dot);
                left.appendChild(label);

                const badge = document.createElement("span");
                badge.className = `wb-tree-lang is-${file.language}`;
                badge.textContent = file.language === "typescript"
                    ? "TS"
                    : file.language === "javascript"
                        ? "JS"
                        : file.language.toUpperCase();

                item.appendChild(left);
                item.appendChild(badge);
                item.addEventListener("click", () => {
                    this.openFileInTab(file.path);
                });
                itemsWrap.appendChild(item);
            }

            group.appendChild(head);
            group.appendChild(itemsWrap);
            frag.appendChild(group);
        }

        treeEl.appendChild(frag);
    }

    private renderCodeTabs(): void {
        const tabsEl = document.getElementById("wb-file-tabs");
        if (!tabsEl) return;

        if (this._openTabs.length === 0) {
            this._activeFilePath = "";
            tabsEl.innerHTML = "";
            this.renderCodeContent("");
            return;
        }

        if (this._openTabs.indexOf(this._activeFilePath) < 0) {
            this._activeFilePath = this._openTabs[0];
        }

        tabsEl.innerHTML = "";
        const frag = document.createDocumentFragment();
        for (const filePath of this._openTabs) {
            const manifestEntry = this.findManifestEntry(filePath);
            const tabWrap = document.createElement("div");
            tabWrap.className = "wb-file-tab";
            if (filePath === this._activeFilePath) {
                tabWrap.classList.add("is-active");
            }
            tabWrap.title = filePath;
            tabWrap.dataset.filePath = filePath;

            const labelBtn = document.createElement("button");
            labelBtn.type = "button";
            labelBtn.className = "wb-file-tab-label";
            labelBtn.textContent = manifestEntry
                ? manifestEntry.title || this.deriveFileName(filePath)
                : this.deriveFileName(filePath);
            labelBtn.addEventListener("click", () => {
                this.openFileInTab(filePath);
            });

            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = "wb-file-tab-close";
            closeBtn.title = `关闭 ${labelBtn.textContent}`;
            closeBtn.setAttribute("aria-label", `关闭 ${labelBtn.textContent}`);
            closeBtn.textContent = "×";
            closeBtn.addEventListener("click", (evt: MouseEvent) => {
                evt.stopPropagation();
                this.closeTab(filePath);
            });

            tabWrap.appendChild(labelBtn);
            tabWrap.appendChild(closeBtn);
            frag.appendChild(tabWrap);
        }
        tabsEl.appendChild(frag);
        this.renderCodeContent(this._activeFilePath);
    }

    private closeTab(filePath: string): void {
        const idx = this._openTabs.indexOf(filePath);
        if (idx < 0) return;
        this._openTabs.splice(idx, 1);
        if (this._activeFilePath === filePath) {
            if (this._openTabs.length > 0) {
                const nextIdx = Math.min(idx, this._openTabs.length - 1);
                this._activeFilePath = this._openTabs[nextIdx];
            } else {
                this._activeFilePath = "";
            }
        }
        this.renderCodeTabs();
        this.renderProjectTree();
    }

    private renderCodeContent(filePath: string): void {
        const linesEl = document.getElementById("wb-code-lines");
        const scrollEl = document.getElementById("wb-code-scroll");
        const highlightEl = document.getElementById("wb-line-highlight");
        const underlineEl = document.getElementById("wb-jump-underline");
        if (!linesEl) return;

        this._renderToken += 1;
        const renderToken = this._renderToken;

        if (highlightEl) {
            highlightEl.classList.add("is-hidden");
        }
        if (underlineEl) {
            underlineEl.classList.add("is-hidden");
        }
        if (scrollEl) {
            scrollEl.classList.remove("is-jump-ready");
        }

        const file = filePath ? this.getSourceFile(filePath) : null;
        if (!file) {
            this._activeLines = [];
            this._lineEls = [];
            this._foldRanges.clear();
            this._collapsedFolds.clear();
            linesEl.className = "wb-code-lines language-typescript";
            linesEl.style.fontSize = `${this._codeFontSize}px`;
            linesEl.innerHTML = "";
            const placeholderLine = document.createElement("div");
            placeholderLine.className = "code-line";
            placeholderLine.dataset.line = "1";
            const gutter = document.createElement("div");
            gutter.className = "code-gutter";
            const num = document.createElement("span");
            num.className = "code-line-num";
            num.textContent = "1";
            const spacer = document.createElement("span");
            spacer.className = "code-fold-spacer";
            gutter.appendChild(num);
            gutter.appendChild(spacer);
            const textEl = document.createElement("div");
            textEl.className = "code-line-text";
            textEl.textContent = filePath
                ? `// 正在按需加载 ${filePath} ...`
                : "// 请从左侧工程文件列表选择文件，或切换装饰器专题";
            placeholderLine.appendChild(gutter);
            placeholderLine.appendChild(textEl);
            linesEl.appendChild(placeholderLine);
            this.updateCodeMeta(null, null);
            return;
        }

        const langClass = `language-${file.language}`;
        linesEl.className = `wb-code-lines ${langClass}`;
        linesEl.style.fontSize = `${this._codeFontSize}px`;
        linesEl.innerHTML = "";
        if (scrollEl) {
            scrollEl.scrollTop = 0;
            scrollEl.scrollLeft = 0;
        }

        const normalized = file.content.replace(/\r\n/g, "\n");
        const lines = normalized.split("\n");
        this._activeLines = lines;
        this._lineEls = new Array(lines.length);
        this._collapsedFolds.clear();
        this._foldRanges = this.computeFoldRanges(lines, file.language);

        const prismLang = file.language;
        const grammar = typeof Prism !== "undefined" && Prism.languages
            ? (Prism.languages[prismLang] || Prism.languages.javascript || null)
            : null;
        const canHighlight = typeof Prism !== "undefined"
            && typeof Prism.highlight === "function"
            && grammar !== null;

        const createLineElement = (lineIndex: number): HTMLDivElement => {
            const lineNum = lineIndex + 1;
            const lineText = lines[lineIndex];
            const row = document.createElement("div");
            row.className = "code-line";
            row.dataset.line = String(lineNum);

            const gutter = document.createElement("div");
            gutter.className = "code-gutter";

            const numSpan = document.createElement("span");
            numSpan.className = "code-line-num";
            numSpan.textContent = String(lineNum);
            gutter.appendChild(numSpan);

            if (this._foldRanges.has(lineNum)) {
                const foldBtn = document.createElement("button");
                foldBtn.type = "button";
                foldBtn.className = "code-fold-btn";
                foldBtn.textContent = "▾";
                foldBtn.title = "折叠/展开代码块";
                foldBtn.setAttribute("aria-label", `折叠第 ${lineNum} 行代码块`);
                foldBtn.addEventListener("click", (evt: MouseEvent) => {
                    evt.stopPropagation();
                    this.toggleFold(lineNum);
                });
                gutter.appendChild(foldBtn);
            } else {
                const spacer = document.createElement("span");
                spacer.className = "code-fold-spacer";
                gutter.appendChild(spacer);
            }

            const textEl = document.createElement("div");
            textEl.className = "code-line-text";
            if (lineText.length > 0) {
                if (canHighlight && grammar) {
                    textEl.innerHTML = Prism!.highlight(lineText, grammar, prismLang);
                } else {
                    textEl.textContent = lineText;
                }
            }

            row.appendChild(gutter);
            row.appendChild(textEl);
            this._lineEls[lineIndex] = row;
            return row;
        };

        const FIRST_CHUNK = 80;
        const CHUNK_SIZE = 120;
        const firstEnd = Math.min(lines.length, FIRST_CHUNK);
        const firstFrag = document.createDocumentFragment();
        for (let i = 0; i < firstEnd; i++) {
            firstFrag.appendChild(createLineElement(i));
        }
        linesEl.appendChild(firstFrag);

        this.updateCodeMeta(file, null);

        this.schedulePrefetchFileLayouts(filePath);

        if (firstEnd >= lines.length) {
            if (this._pendingJumpLine > 0) {
                const target = this._pendingJumpLine;
                this._pendingJumpLine = 0;
                window.requestAnimationFrame(() => this.scrollToAndHighlightLine(target));
            }
            return;
        }

        let cursor = firstEnd;
        const renderNextChunk = (): void => {
            if (renderToken !== this._renderToken) return;
            const end = Math.min(lines.length, cursor + CHUNK_SIZE);
            const frag = document.createDocumentFragment();
            for (let i = cursor; i < end; i++) {
                frag.appendChild(createLineElement(i));
            }
            linesEl.appendChild(frag);
            cursor = end;

            if (cursor < lines.length) {
                window.requestAnimationFrame(renderNextChunk);
            } else if (this._pendingJumpLine > 0) {
                const target = this._pendingJumpLine;
                this._pendingJumpLine = 0;
                window.requestAnimationFrame(() => this.scrollToAndHighlightLine(target));
            }
        };
        window.requestAnimationFrame(renderNextChunk);
    }

    private schedulePrefetchFileLayouts(filePath: string): void {
        const related = this._navService.getRelatedLayoutPaths(filePath);
        if (related.length === 0) return;

        const run = async (): Promise<void> => {
            for (const jsonPath of related) {
                if (!this.getSourceFile(jsonPath)) {
                    await this.loadSourceFile(jsonPath);
                }
                const nested = this._navService.getRelatedLayoutPaths(jsonPath);
                for (const childPath of nested) {
                    if (!this.getSourceFile(childPath)) {
                        await this.loadSourceFile(childPath);
                    }
                }
            }
        };

        const winWithIdle = window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        };
        if (typeof winWithIdle.requestIdleCallback === "function") {
            winWithIdle.requestIdleCallback(() => {
                void run();
            }, { timeout: 400 });
        } else {
            window.setTimeout(() => {
                void run();
            }, 80);
        }
    }

    private computeFoldRanges(
        lines: readonly string[],
        language: ISourceFileEntry["language"]
    ): Map<number, number> {
        const ranges = new Map<number, number>();
        const stack: Array<{ char: string; line: number }> = [];
        let inBlockComment = false;

        for (let i = 0; i < lines.length; i++) {
            const lineNum = i + 1;
            const line = lines[i];
            let quote = "";

            for (let j = 0; j < line.length; j++) {
                const ch = line[j];
                const next = j + 1 < line.length ? line[j + 1] : "";

                if (inBlockComment) {
                    if (ch === "*" && next === "/") {
                        inBlockComment = false;
                        j += 1;
                    }
                    continue;
                }

                if (quote !== "") {
                    if (ch === "\\") {
                        j += 1;
                        continue;
                    }
                    if (ch === quote) {
                        quote = "";
                    }
                    continue;
                }

                if (language !== "json" && ch === "/" && next === "/") {
                    break;
                }
                if (language !== "json" && ch === "/" && next === "*") {
                    inBlockComment = true;
                    j += 1;
                    continue;
                }

                if (ch === "\"" || (language !== "json" && (ch === "'" || ch === "`"))) {
                    quote = ch;
                    continue;
                }

                if (ch === "{" || ch === "[") {
                    stack.push({ char: ch, line: lineNum });
                } else if (ch === "}" || ch === "]") {
                    const expected = ch === "}" ? "{" : "[";
                    for (let k = stack.length - 1; k >= 0; k--) {
                        if (stack[k].char === expected) {
                            const opener = stack.splice(k, 1)[0];
                            if (lineNum > opener.line && !ranges.has(opener.line)) {
                                ranges.set(opener.line, lineNum);
                            }
                            break;
                        }
                    }
                }
            }
        }

        return ranges;
    }

    private toggleFold(startLine: number): void {
        if (!this._foldRanges.has(startLine)) return;
        if (this._collapsedFolds.has(startLine)) {
            this._collapsedFolds.delete(startLine);
        } else {
            this._collapsedFolds.add(startLine);
        }
        this.applyFoldVisibility();
    }

    private applyFoldVisibility(): void {
        let hiddenUntil = 0;
        for (let i = 0; i < this._lineEls.length; i++) {
            const lineNum = i + 1;
            const row = this._lineEls[i];
            if (!row) continue;

            if (lineNum <= hiddenUntil) {
                row.classList.add("is-folded-hidden");
            } else {
                row.classList.remove("is-folded-hidden");
            }

            const endLine = this._foldRanges.get(lineNum);
            const isCollapsed = endLine !== undefined && this._collapsedFolds.has(lineNum);

            const foldBtn = row.querySelector<HTMLButtonElement>(".code-fold-btn");
            if (foldBtn) {
                foldBtn.textContent = isCollapsed ? "▸" : "▾";
            }

            const existingPlaceholder = row.querySelector<HTMLElement>(".code-fold-placeholder");
            if (isCollapsed && endLine !== undefined) {
                const hiddenCount = endLine - lineNum;
                if (!existingPlaceholder) {
                    const placeholder = document.createElement("span");
                    placeholder.className = "code-fold-placeholder";
                    placeholder.textContent = `... ${hiddenCount} lines`;
                    placeholder.title = "点击展开代码块";
                    placeholder.addEventListener("click", (evt: MouseEvent) => {
                        evt.stopPropagation();
                        this.toggleFold(lineNum);
                    });
                    row.appendChild(placeholder);
                }
                hiddenUntil = Math.max(hiddenUntil, endLine);
            } else if (existingPlaceholder) {
                existingPlaceholder.remove();
            }
        }
    }

    private updateCodeMeta(file: Nullable<ISourceFileEntry>, jumpTarget: Nullable<ICodeJumpTarget>): void {
        const metaEl = document.getElementById("wb-code-meta");
        if (!metaEl) return;
        if (!file) {
            metaEl.textContent = "未打开文件 · 从左侧工程列表选择或切换专题";
            metaEl.classList.remove("is-jump-hint");
            return;
        }
        if (jumpTarget) {
            metaEl.textContent = `Ctrl+Click 跳转 → ${jumpTarget.filePath}:${jumpTarget.line} (${jumpTarget.label})`;
            metaEl.classList.add("is-jump-hint");
            return;
        }
        metaEl.classList.remove("is-jump-hint");
        const sizeKb = (file.content.length / 1024).toFixed(1);
        metaEl.textContent = `${file.path} · ${file.lineCount} lines · ${sizeKb} KB · ${file.language.toUpperCase()} · 按住 Ctrl + 点击符号或路径可跳转`;
    }

    private scrollToAndHighlightLine(lineNumber: number): void {
        const scrollEl = document.getElementById("wb-code-scroll");
        const highlightEl = document.getElementById("wb-line-highlight");
        if (!scrollEl) return;

        let expandedAny = false;
        this._collapsedFolds.forEach(startLine => {
            const endLine = this._foldRanges.get(startLine);
            if (endLine !== undefined && lineNumber > startLine && lineNumber <= endLine) {
                this._collapsedFolds.delete(startLine);
                expandedAny = true;
            }
        });
        if (expandedAny) {
            this.applyFoldVisibility();
        }

        const lineEl = this._lineEls[lineNumber - 1];
        if (!lineEl) return;

        const targetTop = lineEl.offsetTop;
        const lineHeight = lineEl.offsetHeight || Math.round(this._codeFontSize * 1.55);
        const centeredScrollTop = Math.max(0, targetTop - scrollEl.clientHeight * 0.38);

        scrollEl.scrollTo({
            top: centeredScrollTop,
            behavior: "smooth"
        });

        if (highlightEl) {
            if (this._highlightTimer) {
                window.clearTimeout(this._highlightTimer);
            }
            highlightEl.style.top = `${targetTop}px`;
            highlightEl.style.height = `${lineHeight}px`;
            highlightEl.classList.remove("is-hidden", "is-flashing");
            void highlightEl.offsetWidth;
            highlightEl.classList.add("is-flashing");
            this._highlightTimer = window.setTimeout(() => {
                highlightEl.classList.remove("is-flashing");
                highlightEl.classList.add("is-hidden");
            }, 1800);
        }
    }

    private resolveTargetAtPointer(clientX: number, clientY: number): Nullable<{
        target: ICodeJumpTarget;
        lineTextEl: HTMLElement;
    }> {
        if (!this._activeFilePath) return null;
        const file = this.getSourceFile(this._activeFilePath);
        const linesEl = document.getElementById("wb-code-lines");
        if (!file || !linesEl) return null;

        let targetNode: Nullable<Node> = null;
        let offset = 0;

        if (typeof document.caretRangeFromPoint === "function") {
            const range = document.caretRangeFromPoint(clientX, clientY);
            if (range) {
                targetNode = range.startContainer;
                offset = range.startOffset;
            }
        } else {
            const docCompat = document as IDocumentWithCaretPosition;
            if (typeof docCompat.caretPositionFromPoint === "function") {
                const pos = docCompat.caretPositionFromPoint(clientX, clientY);
                if (pos) {
                    targetNode = pos.offsetNode;
                    offset = pos.offset;
                }
            }
        }

        if (!targetNode || !linesEl.contains(targetNode)) {
            return null;
        }

        const hostElem = targetNode.nodeType === Node.TEXT_NODE
            ? targetNode.parentElement
            : (targetNode as Element);
        const lineTextEl = hostElem ? hostElem.closest<HTMLElement>(".code-line-text") : null;
        const lineEl = lineTextEl ? lineTextEl.closest<HTMLElement>(".code-line") : null;
        if (!lineTextEl || !lineEl) {
            return null;
        }

        const lineIndex = Number.parseInt(lineEl.dataset.line || "0", 10);
        if (lineIndex <= 0) return null;

        const prefixRange = document.createRange();
        prefixRange.setStart(lineTextEl, 0);
        prefixRange.setEnd(targetNode, offset);
        const charOffset = prefixRange.toString().length;

        const lineText = this._activeLines[lineIndex - 1] || "";
        const meta = TAB_DEFINITIONS[this._activeTabIndex];
        const preferredLayoutPaths = meta
            ? meta.sourceFiles.filter(p => p.endsWith(".json"))
            : [];

        const target = this.resolveCodeClick(
            file.path,
            lineText,
            charOffset,
            preferredLayoutPaths
        );
        if (!target) return null;
        return { target, lineTextEl };
    }

    private showJumpUnderline(
        lineTextEl: HTMLElement,
        startOffset: number,
        endOffset: number
    ): void {
        const scrollEl = document.getElementById("wb-code-scroll");
        const underlineEl = document.getElementById("wb-jump-underline");
        if (!scrollEl || !underlineEl || endOffset <= startOffset) return;

        const walker = document.createTreeWalker(lineTextEl, NodeFilter.SHOW_TEXT);
        let acc = 0;
        let startNode: Nullable<Node> = null;
        let startNodeOffset = 0;
        let endNode: Nullable<Node> = null;
        let endNodeOffset = 0;

        let current: Nullable<Node> = walker.nextNode();
        while (current) {
            const len = (current.textContent || "").length;
            if (!startNode && acc + len >= startOffset) {
                startNode = current;
                startNodeOffset = Math.max(0, startOffset - acc);
            }
            if (startNode && acc + len >= endOffset) {
                endNode = current;
                endNodeOffset = Math.max(0, endOffset - acc);
                break;
            }
            acc += len;
            current = walker.nextNode();
        }

        if (!startNode || !endNode) {
            underlineEl.classList.add("is-hidden");
            return;
        }

        const range = document.createRange();
        range.setStart(startNode, startNodeOffset);
        range.setEnd(endNode, endNodeOffset);
        const rects = range.getClientRects();
        if (!rects || rects.length === 0) {
            underlineEl.classList.add("is-hidden");
            return;
        }

        let minLeft = rects[0].left;
        let maxRight = rects[0].right;
        let maxBottom = rects[0].bottom;
        for (let i = 1; i < rects.length; i++) {
            minLeft = Math.min(minLeft, rects[i].left);
            maxRight = Math.max(maxRight, rects[i].right);
            maxBottom = Math.max(maxBottom, rects[i].bottom);
        }

        const scrollRect = scrollEl.getBoundingClientRect();
        const left = minLeft - scrollRect.left + scrollEl.scrollLeft;
        const top = maxBottom - scrollRect.top + scrollEl.scrollTop - 1;
        const width = Math.max(2, maxRight - minLeft);

        underlineEl.style.left = `${left}px`;
        underlineEl.style.top = `${top}px`;
        underlineEl.style.width = `${width}px`;
        underlineEl.classList.remove("is-hidden");
    }

    private bindControls(): void {
        const clearBtn = document.getElementById("wb-btn-clear-logs");
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                this._onClearLogs();
                this.syncLogs(this._counterService.logHistory);
                this.syncStatusHint("LOGS CLEARED");
            });
        }

        const toggleLogsBtn = document.getElementById("wb-btn-toggle-logs");
        const logDock = document.getElementById("wb-log-dock");
        if (toggleLogsBtn && logDock) {
            toggleLogsBtn.addEventListener("click", () => {
                this._logsCollapsed = !this._logsCollapsed;
                logDock.classList.toggle("is-collapsed", this._logsCollapsed);
                toggleLogsBtn.textContent = this._logsCollapsed ? "展开日志" : "收起日志";
                window.requestAnimationFrame(() => this._onRequestLayoutSync());
            });
        }

        const toggleTreeBtn = document.getElementById("wb-btn-toggle-tree");
        const treeDrawer = document.getElementById("wb-tree-drawer") || document.getElementById("wb-tree-pane");
        if (toggleTreeBtn && treeDrawer) {
            toggleTreeBtn.setAttribute("aria-expanded", String(!this._treeCollapsed));
            toggleTreeBtn.classList.toggle("is-active", !this._treeCollapsed);
            treeDrawer.classList.toggle("tree-collapsed", this._treeCollapsed);
            toggleTreeBtn.addEventListener("click", () => {
                this._treeCollapsed = !this._treeCollapsed;
                treeDrawer.classList.toggle("tree-collapsed", this._treeCollapsed);
                treeDrawer.classList.toggle("is-collapsed", this._treeCollapsed);
                toggleTreeBtn.classList.toggle("is-active", !this._treeCollapsed);
                toggleTreeBtn.setAttribute("aria-expanded", String(!this._treeCollapsed));
            });
        }

        const treeSearch = document.getElementById("wb-tree-search") as Nullable<HTMLInputElement>;
        if (treeSearch) {
            treeSearch.addEventListener("input", () => {
                this._treeKeyword = treeSearch.value || "";
                this.renderProjectTree();
            });
        }

        const treeFilterBtn = document.getElementById("wb-tree-filter");
        if (treeFilterBtn) {
            treeFilterBtn.addEventListener("click", () => {
                this._treeOnlyCurrentTopic = !this._treeOnlyCurrentTopic;
                treeFilterBtn.classList.toggle("is-active", this._treeOnlyCurrentTopic);
                treeFilterBtn.textContent = this._treeOnlyCurrentTopic ? "本专题" : "全部";
                this.renderProjectTree();
            });
        }

        const copyBtn = document.getElementById("wb-btn-copy-code");
        if (copyBtn) {
            copyBtn.addEventListener("click", async () => {
                const file = this._activeFilePath
                    ? this._sourceService.getFileByPath(this._activeFilePath)
                    : null;
                if (!file) return;
                const ok = await this._sourceService.copyText(file.content);
                if (this._copyResetTimer) {
                    window.clearTimeout(this._copyResetTimer);
                }
                copyBtn.textContent = ok ? "已复制 ✓" : "复制失败";
                copyBtn.classList.toggle("is-copied", ok);
                this._copyResetTimer = window.setTimeout(() => {
                    copyBtn.textContent = "复制源码";
                    copyBtn.classList.remove("is-copied");
                }, 1500);
            });
        }

        const decBtn = document.getElementById("wb-btn-font-dec");
        const incBtn = document.getElementById("wb-btn-font-inc");
        if (decBtn) {
            decBtn.addEventListener("click", () => {
                this._codeFontSize = Math.max(11, this._codeFontSize - 1);
                this.renderCodeContent(this._activeFilePath);
            });
        }
        if (incBtn) {
            incBtn.addEventListener("click", () => {
                this._codeFontSize = Math.min(18, this._codeFontSize + 1);
                this.renderCodeContent(this._activeFilePath);
            });
        }

        this.bindCodeNavigation();
        this.bindSplitter();
    }

    private bindCodeNavigation(): void {
        const scrollEl = document.getElementById("wb-code-scroll");
        const underlineEl = document.getElementById("wb-jump-underline");
        if (!scrollEl) return;

        const clearHint = (): void => {
            scrollEl.classList.remove("is-jump-ready");
            if (underlineEl) {
                underlineEl.classList.add("is-hidden");
            }
            const file = this._activeFilePath ? this.getSourceFile(this._activeFilePath) : null;
            this.updateCodeMeta(file, null);
        };

        scrollEl.addEventListener("mousemove", (evt: MouseEvent) => {
            if (!evt.ctrlKey && !evt.metaKey) {
                if (scrollEl.classList.contains("is-jump-ready")) {
                    clearHint();
                }
                return;
            }
            const resolved = this.resolveTargetAtPointer(evt.clientX, evt.clientY);
            if (resolved) {
                const { target, lineTextEl } = resolved;
                scrollEl.classList.add("is-jump-ready");
                const file = this._activeFilePath ? this.getSourceFile(this._activeFilePath) : null;
                this.updateCodeMeta(file, target);
                if (typeof target.startOffset === "number" && typeof target.endOffset === "number") {
                    this.showJumpUnderline(lineTextEl, target.startOffset, target.endOffset);
                } else if (underlineEl) {
                    underlineEl.classList.add("is-hidden");
                }
            } else {
                clearHint();
            }
        });

        scrollEl.addEventListener("mouseleave", () => {
            clearHint();
        });

        scrollEl.addEventListener("scroll", () => {
            if (underlineEl && !underlineEl.classList.contains("is-hidden")) {
                clearHint();
            }
        });

        window.addEventListener("keyup", (evt: KeyboardEvent) => {
            if (evt.key === "Control" || evt.key === "Meta") {
                clearHint();
            }
        });

        scrollEl.addEventListener("click", (evt: MouseEvent) => {
            if (!evt.ctrlKey && !evt.metaKey) return;
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed) {
                return;
            }
            const resolved = this.resolveTargetAtPointer(evt.clientX, evt.clientY);
            if (!resolved) return;
            const { target } = resolved;
            evt.preventDefault();
            this.openFileInTab(target.filePath, target.line, target.symbolName);
            this.syncStatusHint(`JUMP → ${target.filePath}:${target.line}`);
            clearHint();
        });
    }

    private bindSplitter(): void {
        const splitter = document.getElementById("wb-splitter");
        const stageCol = document.getElementById("wb-center-col");
        if (!splitter || !stageCol) return;

        let dragging = false;
        let startX = 0;
        let startWidth = 496;

        const onMove = (evt: MouseEvent): void => {
            if (!dragging) return;
            const delta = evt.clientX - startX;
            const nextWidth = Math.max(400, Math.min(720, startWidth + delta));
            stageCol.style.width = `${nextWidth}px`;
            stageCol.style.flexBasis = `${nextWidth}px`;
            this._onRequestLayoutSync();
        };

        const onUp = (): void => {
            if (!dragging) return;
            dragging = false;
            document.body.classList.remove("is-resizing");
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            this._onRequestLayoutSync();
        };

        splitter.addEventListener("mousedown", (evt: MouseEvent) => {
            dragging = true;
            startX = evt.clientX;
            startWidth = stageCol.getBoundingClientRect().width;
            document.body.classList.add("is-resizing");
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
            evt.preventDefault();
        });
    }
}

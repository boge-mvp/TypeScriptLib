import { SingletonCounterService } from "../services/SingletonCounterService";
import { SourceCodeService } from "../services/SourceCodeService";
import { IDecoratorTabMeta } from "./IDecoratorTabMeta";
import { ILogRecord } from "./ILogRecord";

declare const Prism: {
    highlightElement(element: Element): void;
} | undefined;

const TAB_DEFINITIONS: readonly IDecoratorTabMeta[] = [
    {
        index: 0,
        shortTitle: "1. @OnState",
        subtitle: "状态监听与谓词过滤",
        decorators: ["@OnState", "@ClickOn", "@Fgui"],
        sourceFiles: [
            "src/views/OnStateDemoPanel.ts"
        ]
    },
    {
        index: 1,
        shortTitle: "2. @ListRenderer & @OnListItem",
        subtitle: "列表绑定与组件卸载清理",
        decorators: ["@ListRenderer", "@OnListItem", "@UIBindView"],
        sourceFiles: [
            "src/views/ListDemoPanel.ts",
            "src/views/ListCardItemView.ts",
            "src/views/DynamicSubPanel.ts"
        ]
    },
    {
        index: 2,
        shortTitle: "3. @ClickOn & @EventOn",
        subtitle: "点击防穿透、路径与悬停",
        decorators: ["@ClickOn", "@EventOn", "@Fgui"],
        sourceFiles: [
            "src/views/EventDemoPanel.ts"
        ]
    },
    {
        index: 3,
        shortTitle: "4. @AppMain & @Ready & @Bean",
        subtitle: "启动链、全局就绪与工厂",
        decorators: ["@AppMain", "@Bean", "@Ready", "@Resource"],
        sourceFiles: [
            "src/views/BootLifecyclePanel.ts",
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
            "src/views/PropertyMethodPanel.ts"
        ]
    },
    {
        index: 6,
        shortTitle: "7. @TimerLoop & 延迟调度",
        subtitle: "定时轮询与合帧/延迟",
        decorators: ["@TimerLoop", "@TimerFrameLoop", "@CallLater", "@CallDelay", "@CallDelayByFrame"],
        sourceFiles: [
            "src/views/TimerDelayPanel.ts"
        ]
    },
    {
        index: 7,
        shortTitle: "8. @Actions & @OnResize",
        subtitle: "消息总线排序与舞台适配",
        decorators: ["@Actions", "@OnResize"],
        sourceFiles: [
            "src/views/ActionsResizePanel.ts",
            "src/views/MainView.ts"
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
    private readonly _onSelectTab: (index: number) => void;
    private readonly _onClearLogs: () => void;
    private readonly _onRequestLayoutSync: () => void;

    private _activeTabIndex: number = 0;
    private _activeFilePath: string = "";
    private _showAllFiles: boolean = false;
    private _codeFontSize: number = 13;
    private _logsCollapsed: boolean = false;
    private _stageW: number = 460;
    private _stageH: number = 492;
    private _copyResetTimer: number = 0;

    private constructor(
        counterService: SingletonCounterService,
        sourceService: SourceCodeService,
        onSelectTab: (index: number) => void,
        onClearLogs: () => void,
        onRequestLayoutSync: () => void
    ) {
        this._counterService = counterService;
        this._sourceService = sourceService;
        this._onSelectTab = onSelectTab;
        this._onClearLogs = onClearLogs;
        this._onRequestLayoutSync = onRequestLayoutSync;

        this.renderNavigation();
        this.bindControls();
        this.syncTabState(0);
        this.syncLogs(this._counterService.logHistory);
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

        this.syncStatusHint(`TAB ${clamped + 1}/${TAB_DEFINITIONS.length} ACTIVE`);
        this.renderCodeTabs();
        this.syncStats();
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

    private renderCodeTabs(): void {
        const tabsEl = document.getElementById("wb-file-tabs");
        if (!tabsEl) return;

        const meta = TAB_DEFINITIONS[this._activeTabIndex];
        const candidatePaths: string[] = this._showAllFiles
            ? this._sourceService.getAllFiles().map(f => f.path)
            : (meta ? [...meta.sourceFiles] : []);

        if (candidatePaths.length === 0) {
            this._activeFilePath = "";
            tabsEl.innerHTML = "";
            this.renderCodeContent("");
            return;
        }

        if (candidatePaths.indexOf(this._activeFilePath) < 0) {
            this._activeFilePath = candidatePaths[0];
        }

        tabsEl.innerHTML = "";
        const frag = document.createDocumentFragment();
        for (const filePath of candidatePaths) {
            const file = this._sourceService.getFileByPath(filePath);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "wb-file-tab";
            if (filePath === this._activeFilePath) {
                btn.classList.add("is-active");
            }
            btn.title = filePath;
            btn.textContent = file ? file.name : filePath.split("/").pop() || filePath;
            btn.addEventListener("click", () => {
                this._activeFilePath = filePath;
                this.renderCodeTabs();
            });
            frag.appendChild(btn);
        }
        tabsEl.appendChild(frag);
        this.renderCodeContent(this._activeFilePath);
    }

    private renderCodeContent(filePath: string): void {
        const codeEl = document.getElementById("wb-code-el");
        const preEl = document.getElementById("wb-code-pre");
        const metaEl = document.getElementById("wb-code-meta");
        if (!codeEl || !preEl) return;

        const file = filePath ? this._sourceService.getFileByPath(filePath) : null;
        if (!file) {
            codeEl.textContent = "// 正在加载源码或未找到匹配文件";
            if (metaEl) metaEl.textContent = "No source file";
            return;
        }

        if (metaEl) {
            const decos = file.decorators.length > 0 ? file.decorators.join(" ") : "无装饰器";
            metaEl.textContent = `${file.path} · ${file.lineCount} lines · ${decos}`;
        }

        preEl.style.fontSize = `${this._codeFontSize}px`;
        codeEl.textContent = file.content.replace(/\r\n/g, "\n");
        if (typeof Prism !== "undefined" && typeof Prism.highlightElement === "function") {
            Prism.highlightElement(codeEl);
        }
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

        const allFilesBtn = document.getElementById("wb-btn-all-files");
        if (allFilesBtn) {
            allFilesBtn.addEventListener("click", () => {
                this._showAllFiles = !this._showAllFiles;
                allFilesBtn.classList.toggle("is-active", this._showAllFiles);
                allFilesBtn.textContent = this._showAllFiles ? "仅当前专题" : "全部源码";
                this.renderCodeTabs();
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

        this.bindSplitter();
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

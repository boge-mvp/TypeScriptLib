'use strict'

const path = require('path')
const fs = require('fs')
const {rollupPack} = require("../../index")
const {log} = require("../../lib/util")

function copyDirRecursive(src, dest) {
    if (!fs.existsSync(src)) return
    if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, {recursive: true})
    }
    for (const item of fs.readdirSync(src)) {
        const s = path.join(src, item)
        const d = path.join(dest, item)
        if (fs.statSync(s).isDirectory()) {
            copyDirRecursive(s, d)
        } else {
            fs.copyFileSync(s, d)
        }
    }
}

async function buildDecorators() {
    log.info("========== 开始构建 TSCore 装饰器全量实验台 Demo ==========")

    const demoDir = __dirname
    const binDir = path.join(demoDir, "bin")
    const libsDir = path.join(binDir, "libs")

    if (!fs.existsSync(binDir)) {
        fs.mkdirSync(binDir, {recursive: true})
    }
    if (!fs.existsSync(libsDir)) {
        fs.mkdirSync(libsDir, {recursive: true})
    }

    const copyLibs = [
        {src: path.join(__dirname, "../../template/laya.core.js"), dest: path.join(libsDir, "laya.core.js")},
        {src: path.join(__dirname, "../../template/laya.ani.js"), dest: path.join(libsDir, "laya.ani.js")},
        {src: path.join(__dirname, "../../template/laya.html.js"), dest: path.join(libsDir, "laya.html.js")},
        {src: path.join(__dirname, "../../template/laya.debugtool.js"), dest: path.join(libsDir, "laya.debugtool.js")},
        {src: path.join(__dirname, "../../template/zlib/rawinflate.min.js"), dest: path.join(libsDir, "rawinflate.js")},
        {src: path.join(__dirname, "../../template/crypto/aes.min.js"), dest: path.join(libsDir, "aes.js")},
        {src: path.join(__dirname, "../../template/crypto/mode-ecb.min.js"), dest: path.join(libsDir, "mode-ecb.js")},
        {src: path.join(__dirname, "../../template/fairygui.js"), dest: path.join(libsDir, "fairygui.js")},
        {src: path.join(__dirname, "../../template/reflect.min.js"), dest: path.join(libsDir, "reflect.min.js")},
        {src: path.join(__dirname, "../../TSCore/bin/tsCore.js"), dest: path.join(libsDir, "tsCore.js")},
    ]

    for (const lib of copyLibs) {
        if (fs.existsSync(lib.src)) {
            fs.copyFileSync(lib.src, lib.dest)
        }
    }

    copyDirRecursive(path.join(demoDir, "libs", "prism"), path.join(libsDir, "prism"))

    const workbenchCssSrc = path.join(demoDir, "html", "workbench.css")
    if (fs.existsSync(workbenchCssSrc)) {
        fs.copyFileSync(workbenchCssSrc, path.join(binDir, "workbench.css"))
    }

    const resDir = path.join(demoDir, "res")
    const binResDir = path.join(binDir, "res")
    const srcDir = path.join(demoDir, "src")

    const collectProjectManifest = (baseDir) => {
        const entries = []

        const extractLayoutRef = (content) => {
            const fguiMatch = /@(?:Fgui|UIBindView)\s*\(\s*["']([^"']+\.json)["']/.exec(content)
            if (fguiMatch) {
                const raw = fguiMatch[1]
                if (raw.startsWith("res/layout/")) return raw
                if (raw.startsWith("./")) return `res/layout/${raw.slice(2)}`
                return raw
            }
            const pathMatch = /(res\/layout\/[A-Za-z0-9_.-]+\.json)/.exec(content)
            return pathMatch ? pathMatch[1] : undefined
        }

        const scanTsDir = (dir) => {
            if (!fs.existsSync(dir)) return
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
                const fullPath = path.join(dir, entry.name)
                if (entry.isDirectory()) {
                    scanTsDir(fullPath)
                } else if (entry.isFile() && entry.name.endsWith(".ts")) {
                    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/")
                    const content = fs.readFileSync(fullPath, "utf8")
                    const category = relPath.indexOf("/services/") >= 0
                        ? "服务与 Bean"
                        : relPath.indexOf("/views/") >= 0
                            ? "视图与面板"
                            : relPath.indexOf("/bridge/") >= 0
                                ? "工作台桥接"
                                : "应用入口"
                    const layoutRef = extractLayoutRef(content)
                    const item = {
                        path: relPath,
                        title: entry.name,
                        category,
                        language: "typescript"
                    }
                    if (layoutRef) {
                        item.layoutRef = layoutRef
                    }
                    entries.push(item)
                }
            }
        }

        scanTsDir(path.join(baseDir, "src"))

        const layoutDirPath = path.join(baseDir, "res", "layout")
        if (fs.existsSync(layoutDirPath)) {
            const excludedJson = new Set(["ui_bundle.json", "source_bundle.json", "source_manifest.json"])
            for (const entry of fs.readdirSync(layoutDirPath, {withFileTypes: true})) {
                if (!entry.isFile() || !entry.name.endsWith(".json") || excludedJson.has(entry.name)) {
                    continue
                }
                const fullPath = path.join(layoutDirPath, entry.name)
                const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/")
                entries.push({
                    path: relPath,
                    title: entry.name,
                    category: "res/layout 布局",
                    language: "json"
                })
            }
        }

        const configFiles = [
            {relPath: "build.js", language: "javascript"},
            {relPath: "tsconfig.json", language: "json"},
            {relPath: "html/workbench.css", language: "css"}
        ]
        for (const cfg of configFiles) {
            const fullPath = path.join(baseDir, cfg.relPath)
            if (!fs.existsSync(fullPath)) continue
            entries.push({
                path: cfg.relPath,
                title: path.posix.basename(cfg.relPath),
                category: "工程与样式",
                language: cfg.language
            })
        }

        return entries.sort((a, b) => a.category.localeCompare(b.category) || a.path.localeCompare(b.path))
    }

    const oldSourceBundle = path.join(resDir, "source_bundle.json")
    if (fs.existsSync(oldSourceBundle)) {
        fs.rmSync(oldSourceBundle, {force: true})
    }
    const oldBinSourceBundle = path.join(binResDir, "source_bundle.json")
    if (fs.existsSync(oldBinSourceBundle)) {
        fs.rmSync(oldBinSourceBundle, {force: true})
    }

    const sourceManifest = collectProjectManifest(demoDir)
    fs.writeFileSync(
        path.join(resDir, "source_manifest.json"),
        JSON.stringify(sourceManifest, null, 2),
        "utf8"
    )
    log.info(`[Decorators] 成功生成轻量工程清单: ${sourceManifest.length} 个文件 -> res/source_manifest.json`)

    const {bundleLayouts} = require("../../lib/bundle-layouts")
    const layoutDir = path.join(resDir, "layout")
    if (fs.existsSync(layoutDir)) {
        const bundleRes = bundleLayouts({
            inputDir: layoutDir,
            outputDir: resDir,
            baseDir: demoDir,
            bundleName: "ui_bundle",
            extension: "bin",
            outputBinary: true,
            outputJson: true
        })
        log.info(`[Decorators] 成功打包集中式布局数据包: ${bundleRes.count} 个页面 | 原始: ${(bundleRes.rawSize / 1024).toFixed(1)}KB -> 二进制: ${(bundleRes.binarySize / 1024).toFixed(1)}KB (压缩率 ${bundleRes.compressionRatio})`)
    }

    if (fs.existsSync(binResDir)) {
        fs.rmSync(binResDir, {recursive: true, force: true})
    }
    copyDirRecursive(resDir, binResDir)

    process.chdir(demoDir)

    await rollupPack("./src/DecoratorTestApp.ts", "decoratorTestApp", {
        outDir: "./bin",
        minify: false,
        sourcemap: "hidden",
        tsconfig: "./tsconfig.json",
        bundleTslib: ["__awaiter", "__metadata", "__decorate", "__param"]
    })

    const indexHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <title>TSCore 装饰器全量实验台 — HTML + Laya 混合工作台</title>
    <meta charset="utf-8" />
    <meta name="renderer" content="webkit" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge,chrome=1" />
    <link rel="stylesheet" href="libs/prism/prism-tomorrow.min.css" />
    <link rel="stylesheet" href="libs/prism/prism-line-numbers.min.css" />
    <link rel="stylesheet" href="workbench.css" />
</head>
<body>
    <div class="wb-app">
        <header class="wb-topbar">
            <div class="wb-brand">
                <span class="wb-brand-dot" aria-hidden="true"></span>
                <h1 class="wb-brand-title">TSCore 装饰器实验台</h1>
                <span class="wb-brand-sub">HTML5 工作台外壳 · 中央纯净 Laya/FGUI 沙盒 · Prism.js 实时源码</span>
            </div>
            <div class="wb-top-actions">
                <span id="wb-stats" class="wb-stats-pill">Bean#1 · Visits 0 · Logs 0 · Stage 460×492</span>
                <span id="wb-status-hint" class="wb-status-pill">TAB 1/8 ACTIVE</span>
            </div>
        </header>

        <main class="wb-workspace">
            <aside class="wb-sidebar" aria-label="装饰器专题导航">
                <div class="wb-section-head">
                    <span class="wb-section-title">装饰器专题 (8)</span>
                </div>
                <nav id="wb-nav-list" class="wb-nav-list"></nav>
            </aside>

            <section id="wb-center-col" class="wb-center-col" aria-label="Laya 沙盒与日志">
                <div class="wb-stage-card">
                    <div class="wb-stage-head">
                        <span id="wb-stage-title" class="wb-stage-title">1. @OnState · 状态监听与谓词过滤</span>
                        <div id="wb-stage-tags" class="wb-stage-tags"></div>
                    </div>
                    <div id="laya-stage-host" class="wb-stage-host"></div>
                </div>

                <section id="wb-log-dock" class="wb-log-dock" aria-label="实时事件日志">
                    <div class="wb-log-head">
                        <div class="wb-log-head-left">
                            <span class="wb-section-title">实时装饰器事件流</span>
                            <span id="wb-log-count" class="wb-log-count">0</span>
                        </div>
                        <div class="wb-log-head-actions">
                            <button id="wb-btn-clear-logs" type="button" class="wb-btn wb-btn-xs">清空日志</button>
                            <button id="wb-btn-toggle-logs" type="button" class="wb-btn wb-btn-xs">收起日志</button>
                        </div>
                    </div>
                    <div class="wb-log-body">
                        <div id="wb-log-empty" class="wb-log-empty">暂无事件记录，点击中央沙盒内控件即可实时触发装饰器日志</div>
                        <div id="wb-log-list" class="wb-log-list"></div>
                    </div>
                </section>
            </section>

            <div id="wb-splitter" class="wb-splitter" role="separator" aria-orientation="vertical" title="拖动调节中央画布与代码检查器宽度"></div>

            <section class="wb-code-panel" aria-label="工程源码与跳转检查器">
                <div class="wb-code-toolbar">
                    <div class="wb-code-tabs-wrap">
                        <button id="wb-btn-toggle-tree" type="button" class="wb-btn wb-btn-xs" aria-expanded="false" aria-controls="wb-tree-drawer" title="展开/收起工程文件树">工程树</button>
                        <div id="wb-file-tabs" class="wb-file-tabs"></div>
                    </div>
                    <div class="wb-code-actions">
                        <button id="wb-btn-font-dec" type="button" class="wb-btn wb-btn-xs" title="减小字号">A-</button>
                        <button id="wb-btn-font-inc" type="button" class="wb-btn wb-btn-xs" title="增大字号">A+</button>
                        <button id="wb-btn-copy-code" type="button" class="wb-btn wb-btn-xs">复制源码</button>
                    </div>
                </div>
                <div class="wb-code-body">
                    <aside id="wb-tree-drawer" class="wb-tree-drawer tree-collapsed" aria-label="完整工程文件列表">
                        <div class="wb-tree-head">
                            <input id="wb-tree-search" type="search" class="wb-tree-search" placeholder="筛选文件..." aria-label="筛选工程文件" />
                            <button id="wb-tree-filter" type="button" class="wb-btn wb-btn-xs" title="切换全部工程或仅当前专题">全部</button>
                        </div>
                        <div id="wb-tree-list" class="wb-tree-list"></div>
                    </aside>
                    <div class="wb-editor-pane">
                        <div id="wb-code-meta" class="wb-code-meta">src/views/OnStateDemoPanel.ts · 按住 Ctrl + 点击符号或路径可跳转</div>
                        <div id="wb-code-scroll" class="wb-code-scroll">
                            <div id="wb-line-highlight" class="wb-line-highlight is-hidden" aria-hidden="true"></div>
                            <div id="wb-jump-underline" class="code-jump-underline is-hidden" aria-hidden="true"></div>
                            <div id="wb-code-lines" class="wb-code-lines language-typescript"></div>
                        </div>
                    </div>
                </div>
            </section>
        </main>
    </div>

    <script>
        window.Prism = window.Prism || {};
        window.Prism.manual = true;
    </script>
    <script src="libs/prism/prism.js"></script>
    <script src="libs/prism/prism-clike.min.js"></script>
    <script src="libs/prism/prism-javascript.min.js"></script>
    <script src="libs/prism/prism-typescript.min.js"></script>
    <script src="libs/prism/prism-line-numbers.min.js"></script>

    <script src="libs/laya.core.js"></script>
    <script src="libs/laya.ani.js"></script>
    <script src="libs/laya.html.js"></script>
    <script src="libs/laya.debugtool.js"></script>
    <script src="libs/rawinflate.js"></script>
    <script src="libs/aes.js"></script>
    <script src="libs/mode-ecb.js"></script>
    <script src="libs/fairygui.js"></script>
    <script src="libs/reflect.min.js"></script>
    <script src="libs/tsCore.js"></script>

    <script src="decoratorTestApp.js"></script>
</body>
</html>`

    fs.writeFileSync(path.join(binDir, "index.html"), indexHtml, "utf8")
    log.info("========== TSCore 装饰器全量实验台 Demo 构建成功 ==========")
}

module.exports = {buildDecorators}

if (require.main === module) {
    buildDecorators().catch(e => {
        console.error(e)
        process.exitCode = 1
    })
}

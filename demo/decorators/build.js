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

    const collectSourceFiles = (dir) => {
        const entries = []
        if (!fs.existsSync(dir)) return entries
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
            const fullPath = path.join(dir, entry.name)
            if (entry.isDirectory()) {
                entries.push(...collectSourceFiles(fullPath))
            } else if (entry.isFile() && entry.name.endsWith(".ts")) {
                const relPath = path.relative(demoDir, fullPath).replace(/\\/g, "/")
                const content = fs.readFileSync(fullPath, "utf8")
                const lines = content.replace(/\r\n/g, "\n").split("\n")
                const decos = Array.from(new Set(content.match(/@[A-Za-z_]\w*/g) || []))
                const category = relPath.indexOf("/services/") >= 0
                    ? "服务与 Bean"
                    : relPath.indexOf("/views/") >= 0
                        ? "视图与面板"
                        : relPath.indexOf("/bridge/") >= 0
                            ? "工作台桥接"
                            : "应用入口"
                entries.push({
                    path: relPath,
                    name: entry.name,
                    category,
                    decorators: decos,
                    lineCount: lines.length,
                    content
                })
            }
        }
        return entries
    }

    const sourceFiles = collectSourceFiles(srcDir).sort((a, b) => a.path.localeCompare(b.path))
    fs.writeFileSync(
        path.join(resDir, "source_bundle.json"),
        JSON.stringify({generatedAt: new Date().toISOString(), files: sourceFiles}, null, 2),
        "utf8"
    )
    log.info(`[Decorators] 成功采集真实源码清单: ${sourceFiles.length} 个 TS 文件 -> res/source_bundle.json`)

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

            <section class="wb-code-panel" aria-label="TypeScript 源码检查器">
                <div class="wb-code-toolbar">
                    <div id="wb-file-tabs" class="wb-file-tabs"></div>
                    <div class="wb-code-actions">
                        <button id="wb-btn-all-files" type="button" class="wb-btn wb-btn-xs">全部源码</button>
                        <button id="wb-btn-font-dec" type="button" class="wb-btn wb-btn-xs" title="减小字号">A-</button>
                        <button id="wb-btn-font-inc" type="button" class="wb-btn wb-btn-xs" title="增大字号">A+</button>
                        <button id="wb-btn-copy-code" type="button" class="wb-btn wb-btn-xs">复制源码</button>
                    </div>
                </div>
                <div id="wb-code-meta" class="wb-code-meta">src/views/OnStateDemoPanel.ts</div>
                <div class="wb-code-scroll">
                    <pre id="wb-code-pre" class="language-typescript line-numbers"><code id="wb-code-el" class="language-typescript"></code></pre>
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

'use strict'

const path = require('path')
const fs = require('fs')
const {rollupPack} = require("../../index")
const {log} = require("../../lib/util")

const UI_PACK_CONFIG = {
    mode: "single",          // "bundle" = 单个合包 | "single" = 每个界面各自生成独立文件
    compress: true,          // 是否启用 deflate-raw 压缩
    encrypt: true,           // 是否启用 AES-256-ECB 加密
    extension: "bin",        // 输出文件后缀（如 "bin"）
    outputJson: false,       // bundle 模式是否输出 ui_bundle.json；single 模式是否拷贝/输出散装 .json 到 bin/res/layout
    bundleName: "ui_bundle", // bundle 模式下的合包名
    // key: "TypeScriptLib_UIFactory_2026_Key", // 如需自定义密钥可取消注释
};

function copyDirFiltered(src, dest, filterFn) {
    if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, {recursive: true})
    }
    for (const item of fs.readdirSync(src)) {
        const s = path.join(src, item)
        const d = path.join(dest, item)
        if (filterFn && !filterFn(s, d)) {
            continue
        }
        if (fs.statSync(s).isDirectory()) {
            copyDirFiltered(s, d, filterFn)
        } else {
            fs.copyFileSync(s, d)
        }
    }
}

async function buildUIFactory() {
    log.info("========== 开始构建 UIFactory 全功能检视测试台 Demo (单页 TabBar 架构) ==========")

    const demoDir = __dirname
    const binDir = path.join(demoDir, "bin")
    const srcDir = path.join(demoDir, "src")
    const libsDir = path.join(binDir, "libs")

    if (!fs.existsSync(binDir)) {
        fs.mkdirSync(binDir, {recursive: true})
    }
    if (!fs.existsSync(libsDir)) {
        fs.mkdirSync(libsDir, {recursive: true})
    }

    // 复制运行时依赖库 (与 demo/slot 严格保持一致，确保 tsCore 与 gameLib 完整运行时底座)
    const copyLibs = [
        {src: path.join(__dirname, "../../template/laya.core.js"), dest: path.join(libsDir, "laya.core.js")},
        {src: path.join(__dirname, "../../template/laya.ani.js"), dest: path.join(libsDir, "laya.ani.js")},
        {src: path.join(__dirname, "../../template/spine-core-3.8.js"), dest: path.join(libsDir, "spine-core-3.8.js")},
        {src: path.join(__dirname, "../../template/laya.spine.js"), dest: path.join(libsDir, "laya.spine.js")},
        {src: path.join(__dirname, "../../template/laya.html.js"), dest: path.join(libsDir, "laya.html.js")},
        {src: path.join(__dirname, "../../template/laya.debugtool.js"), dest: path.join(libsDir, "laya.debugtool.js")},
        {src: path.join(__dirname, "../../template/fairygui.js"), dest: path.join(libsDir, "fairygui.js")},
        {src: path.join(__dirname, "../../template/zlib/rawinflate.min.js"), dest: path.join(libsDir, "rawinflate.js")},
        {src: path.join(__dirname, "../../template/crypto/aes.min.js"), dest: path.join(libsDir, "aes.js")},
        {src: path.join(__dirname, "../../template/crypto/mode-ecb.min.js"), dest: path.join(libsDir, "mode-ecb.js")},
        {src: path.join(__dirname, "../../template/reflect.min.js"), dest: path.join(libsDir, "reflect.min.js")},
        {src: path.join(__dirname, "../../TSCore/bin/tsCore.js"), dest: path.join(libsDir, "tsCore.js")},
        {src: path.join(__dirname, "../../GameLib/bin/gameLib.js"), dest: path.join(libsDir, "gameLib.js")},
    ]

    for (const lib of copyLibs) {
        if (fs.existsSync(lib.src)) {
            fs.copyFileSync(lib.src, lib.dest)
        }
    }

    // 复制静态布局与资源配置目录 res/ -> bin/res/
    const resDir = path.join(demoDir, "res")
    const binResDir = path.join(binDir, "res")

    // 路径直驱：根据 UI_PACK_CONFIG.mode 分支处理合包或单文件打包，并拷贝静态资源到 bin/res/
    const { bundleLayouts } = require("../../lib/bundle-layouts");
    const layoutDir = path.join(resDir, "layout");
    const binLayoutDir = path.join(binResDir, "layout");
    const packMode = UI_PACK_CONFIG.mode || "bundle";
    const packExt = (UI_PACK_CONFIG.extension || "bin").replace(/^\./, "");
    const packBundleName = UI_PACK_CONFIG.bundleName || "ui_bundle";

    if (packMode === "bundle") {
        if (fs.existsSync(layoutDir)) {
            const bundleRes = bundleLayouts({
                inputDir: layoutDir,
                outputDir: resDir,
                baseDir: demoDir, // 生成如 "res/layout/header.json" 的标准相对路径
                ...UI_PACK_CONFIG
            });
            const rawKB = ((bundleRes.rawSize || 0) / 1024).toFixed(1);
            const binKB = ((bundleRes.binarySize || 0) / 1024).toFixed(1);
            log.info(`[UIFactory] 成功打包集中式布局数据包: ${bundleRes.count} 个页面 | 原始: ${rawKB}KB -> 二进制: ${binKB}KB (压缩率 ${bundleRes.compressionRatio || "0%"})`);
        }

        if (fs.existsSync(resDir)) {
            copyDirFiltered(resDir, binResDir);
        }
    } else if (packMode === "single") {
        // 1. 清理旧合包产物 (res/ 与 bin/res/)
        const staleBundleNames = new Set([
            "ui_bundle.bin",
            "ui_bundle.json",
            `${packBundleName}.${packExt}`,
            `${packBundleName}.json`
        ]);
        for (const dir of [resDir, binResDir]) {
            for (const fileName of staleBundleNames) {
                const target = path.join(dir, fileName);
                if (fs.existsSync(target)) {
                    fs.rmSync(target, { force: true });
                }
            }
        }

        // 2. 先清理 bin/res/layout/（避免残留旧 .json 或旧后缀文件）
        if (fs.existsSync(binLayoutDir)) {
            fs.rmSync(binLayoutDir, { recursive: true, force: true });
        }

        // 3. 拷贝 res/ 到 bin/res/，跳过 ui_bundle.* 以及（当 !outputJson 时）layout/ 下的 .json 源文件
        if (fs.existsSync(resDir)) {
            copyDirFiltered(resDir, binResDir, (srcPath) => {
                const relFromRes = path.relative(resDir, srcPath).replace(/\\/g, "/");
                const baseName = path.basename(srcPath);
                if (!relFromRes.includes("/") && (baseName.startsWith("ui_bundle.") || baseName.startsWith(`${packBundleName}.`))) {
                    return false;
                }
                if (!UI_PACK_CONFIG.outputJson && (relFromRes === "layout" || relFromRes.startsWith("layout/")) && baseName.endsWith(".json") && fs.statSync(srcPath).isFile()) {
                    return false;
                }
                return true;
            });
        }

        // 4. 将每个界面生成独立的 .<extension> 文件到 bin/res/layout/
        if (fs.existsSync(layoutDir)) {
            const singleRes = bundleLayouts({
                inputDir: layoutDir,
                outputDir: binLayoutDir,
                baseDir: demoDir,
                outputBinary: true,
                ...UI_PACK_CONFIG
            });
            const rawSize = singleRes.rawSize || 0;
            const outSize = singleRes.outSize || 0;
            const rawKB = (rawSize / 1024).toFixed(1);
            const outKB = (outSize / 1024).toFixed(1);
            const ratio = rawSize > 0 ? ((1 - outSize / rawSize) * 100).toFixed(1) + "%" : "0%";
            log.info(`[UIFactory] 成功打包独立界面布局 (.${packExt}): ${singleRes.count} 个页面 | 原始: ${rawKB}KB -> 二进制: ${outKB}KB (压缩率 ${ratio})`);
        }
    } else {
        throw new Error(`[buildUIFactory] 未知的 UI_PACK_CONFIG.mode: ${packMode}`);
    }

    process.chdir(demoDir)

    // 编译 UIFactoryTestApp.ts -> bin/uifactoryTestApp.js
    const {rollupPack} = require("../../lib/rollup-pack")
    await rollupPack("./src/UIFactoryTestApp.ts", "uifactoryTestApp", {
        outDir: "./bin",
        minify: false,
        sourcemap: "hidden",
        tsconfig: "./tsconfig.json",
        bundleTslib: ["__awaiter", "__metadata", "__decorate", "__param"]
    })

    // 生成单页宿主 HTML (index.html，严格对齐官方 demo E:/libs/FairyGUI-layabox/demo/bin/index.html 与标准)
    const indexHtml = `<!DOCTYPE html>
<html>
<head>
    <title>UIFactory 4.0 纯代码引擎 — 全原生组件全属性交互检视测试台</title>
    <meta charset="utf-8" />
    <meta name="renderer" content="webkit" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0,minimum-scale=1.0,maximum-scale=1.0,user-scalable=no" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="full-screen" content="true" />
    <meta name="x5-fullscreen" content="true" />
    <meta name="360-fullscreen" content="true" />
    <meta name="laya" screenorientation="landscape" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge,chrome=1" />
    <style>body{margin:0;background:#090d16;overflow:hidden}</style>
</head>
<body>
    <!-- LayaAir 2.x & FGUI 完整全量依赖 (与 demo/slot/bin/index.html 一致) -->
    <script src="libs/laya.core.js"></script>
    <script src="libs/laya.ani.js"></script>
    <script src="libs/spine-core-3.8.js"></script>
    <script src="libs/laya.spine.js"></script>
    <script src="libs/laya.html.js"></script>
    <script src="libs/laya.debugtool.js"></script>
    <script src="libs/rawinflate.js"></script>
    <script src="libs/aes.js"></script>
    <script src="libs/mode-ecb.js"></script>
    <script src="libs/fairygui.js"></script>
    <script src="libs/reflect.min.js"></script>
    <script src="libs/tsCore.js"></script>
    <script src="libs/gameLib.js"></script>

    <!-- 主测试应用 -->
    <script src="uifactoryTestApp.js"></script>
</body>
</html>`

    fs.writeFileSync(path.join(binDir, "index.html"), indexHtml, "utf8")
    log.info("========== UIFactory 全功能检视测试台 Demo (单页) 构建成功 ==========")
}

module.exports = {buildUIFactory}

if (require.main === module) {
    buildUIFactory().catch(e => {
        console.error(e)
        process.exitCode = 1
    })
}

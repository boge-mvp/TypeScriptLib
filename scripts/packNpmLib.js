'use strict';

const fs = require('fs');
const path = require('path');
const {transformDts} = require('./dts-transformer');
const dtsPatches = require('./dts-patches');

const rootDir = path.resolve(__dirname, '..');

// 定义源目录和目标目录（全部基于仓库根目录）
const tsCoreDir = path.join(rootDir, 'TSCore/bin');
const gameLibDir = path.join(rootDir, 'GameLib/bin');
const binDir = path.join(rootDir, 'bin');
const libsDir = path.join(rootDir, 'libs');
const distDir = path.join(rootDir, 'dist');
const templateDir = path.join(rootDir, 'template');
const aiGuideKitDir = path.join(rootDir, 'AIGuideKit');
const docsDir = path.join(rootDir, 'docs');

// 确保目标目录存在
function ensureDirectoryExistence(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, {recursive: true});
    }
}

// 删除目录及其内容
function removeDirectory(dirPath) {
    if (fs.existsSync(dirPath)) {
        const files = fs.readdirSync(dirPath);
        files.forEach(file => {
            const filePath = path.join(dirPath, file);
            const stats = fs.statSync(filePath);
            if (stats.isDirectory()) {
                removeDirectory(filePath);
            } else {
                fs.unlinkSync(filePath);
            }
        });
        fs.rmdirSync(dirPath);
        console.log('删除文件：' + dirPath);
    }
}

/**
 * 复制指定文件到目标目录
 * @param source {string}
 * @param destination {string}
 * @param files {string[]}
 */
function copyFiles(source, destination, ...files) {
    console.log(`正在将 ${source} 中的文件复制到 ${destination}`);
    ensureDirectoryExistence(destination);
    files.forEach(file => {
        const sourcePath = path.join(source, file);
        const destPath = path.join(destination, file);

        if (!fs.existsSync(sourcePath)) {
            console.log(`警告: 源文件不存在，跳过复制: ${sourcePath}`);
            return;
        }

        const stats = fs.statSync(sourcePath);
        if (stats.isDirectory()) {
            copyFiles(sourcePath, destPath);
        } else {
            fs.copyFileSync(sourcePath, destPath);
        }
    });
}

/**
 * 拷贝整个目录，支持排除特定文件
 * @param source {string} 源目录路径
 * @param destination {string} 目标目录路径
 * @param excludeFiles {string[]} 要排除的文件名数组
 */
function copyDirectory(source, destination, excludeFiles = []) {
    console.log(`正在将 ${source} 中的文件复制到 ${destination}`);
    ensureDirectoryExistence(destination);

    const items = fs.readdirSync(source);
    items.forEach(item => {
        if (excludeFiles.includes(item)) {
            console.log(`跳过排除的文件: ${item}`);
            return;
        }

        const sourcePath = path.join(source, item);
        const destPath = path.join(destination, item);
        const stats = fs.statSync(sourcePath);

        if (stats.isDirectory()) {
            copyDirectory(sourcePath, destPath, excludeFiles);
        } else {
            fs.copyFileSync(sourcePath, destPath);
            console.log(`已复制文件: ${item}`);
        }
    });
}

/**
 * 拷贝 libs 目录中的 .d.ts 文件到 bin 目录，并在写入前按配置执行 AST 类型修改
 * @param source {string}
 * @param destination {string}
 * @param patches {Record<string, Array<object>>}
 * @param baseSource {string}
 */
function copyLibsDts(source, destination, patches = dtsPatches, baseSource = source) {
    console.log(`正在处理并复制 ${source} 中的声明文件到 ${destination}`);
    ensureDirectoryExistence(destination);

    const items = fs.readdirSync(source);
    items.forEach(item => {
        const sourcePath = path.join(source, item);
        const destPath = path.join(destination, item);
        const stats = fs.statSync(sourcePath);

        if (stats.isDirectory()) {
            copyLibsDts(sourcePath, destPath, patches, baseSource);
            return;
        }

        const relPath = path.relative(baseSource, sourcePath).replace(/\\/g, '/');
        const rules = patches && patches[relPath];

        if (item.endsWith('.d.ts') && Array.isArray(rules) && rules.length > 0) {
            const raw = fs.readFileSync(sourcePath, 'utf-8');
            const result = transformDts(relPath, raw, rules);
            fs.writeFileSync(destPath, result.code, 'utf-8');
            console.log(`已应用 ${result.appliedCount} 项 AST 类型修改并写入: ${relPath}`);
        } else {
            fs.copyFileSync(sourcePath, destPath);
            console.log(`已复制文件: ${item}`);
        }
    });
}

// 主函数：执行复制与声明转换操作
function packResources() {
    console.log('打包资源');
    try {
        removeTemp();
        ensureDirectoryExistence(distDir);

        copyFiles(tsCoreDir, distDir, 'tsCore.js', 'tsCore.min.js', 'tsCore.min.js.map');
        copyFiles(gameLibDir, distDir, 'gameLib.js', 'gameLib.min.js', 'gameLib.min.js.map');

        copyFiles(tsCoreDir, binDir, 'tsCore.d.ts');
        copyFiles(gameLibDir, binDir, 'gameLib.d.ts');
        copyLibsDts(libsDir, binDir, dtsPatches);
        copyDirectory(templateDir, distDir);
        copyFiles(aiGuideKitDir, docsDir, 'UIFactory_AI_UI_Creation_Guide.md', 'uifactory-layout.schema.json');
        console.log('打包完成');
    } catch (error) {
        console.error('打包资源失败:', error);
        process.exitCode = 1;
        throw error;
    }
}

function removeTemp() {
    console.log('删除打包资源...');
    removeDirectory(distDir);
    removeDirectory(binDir);
    removeDirectory(docsDir);
}

module.exports = {
    packResources,
    removeTemp,
    copyLibsDts
};

if (require.main === module) {
    const methodName = process.argv[2];
    if (methodName && typeof module.exports[methodName] === 'function') {
        console.log(`执行方法: ${methodName}`);
        module.exports[methodName]();
    } else if (!methodName) {
        console.log('执行默认方法: packResources');
        packResources();
    } else {
        console.error(`方法 '${methodName}' 不存在或不是函数`);
        process.exitCode = 1;
    }
}

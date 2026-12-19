#!/usr/bin/env node
'use strict';

const path = require('path');
const { createValidator } = require('../../lib/layout-validator');

function parseArgs(argv) {
    const args = {
        dir: 'demo/uifactory/res/layout',
        file: null,
        schema: 'AIGuideKit/uifactory-layout.schema.json',
        checkTypo: true,
        color: process.stdout.isTTY !== false,
        quiet: false,
        forceInteger: true
    };

    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--dir' && i + 1 < argv.length) {
            args.dir = argv[++i];
        } else if (arg === '--file' && i + 1 < argv.length) {
            args.file = argv[++i];
        } else if (arg === '--schema' && i + 1 < argv.length) {
            args.schema = argv[++i];
        } else if (arg === '--no-typo') {
            args.checkTypo = false;
        } else if (arg === '--no-color') {
            args.color = false;
        } else if (arg === '--quiet' || arg === '-q') {
            args.quiet = true;
        } else if (arg === '--strict-int') {
            args.forceInteger = false;
        } else if (arg === '--help' || arg === '-h') {
            console.log(`
UIFactory Demo 布局校验工具 (UI Layout Validator)

用法:
  node demo/uifactory/validate-layouts.js [options]

选项:
  --dir <dir>       待校验的布局文件夹 (默认: demo/uifactory/res/layout)
  --file <file>     校验单个布局 JSON 文件
  --schema <file>   指定 Schema 路径 (默认: AIGuideKit/uifactory-layout.schema.json)
  --no-typo         禁用未知属性与 Levenshtein 拼写纠错诊断
  --no-color        禁用终端 ANSI 着色输出
  --quiet, -q       静默模式 (仅输出错误信息)
  --strict-int      严格整型检查（禁止坐标/宽高/字体大小包含小数，发现即报错）
  --help, -h        显示本帮助信息
`);
            process.exit(0);
        }
    }
    return args;
}

const options = parseArgs(process.argv);
const validator = createValidator({
    schemaPath: path.resolve(process.cwd(), options.schema),
    checkTypo: options.checkTypo,
    color: options.color,
    forceInteger: options.forceInteger
});

let total = 0;
let failed = 0;
let passed = 0;
let hasError = false;

if (options.file) {
    total = 1;
    const fullPath = path.resolve(process.cwd(), options.file);
    const res = validator.validateFile(fullPath);
    if (res.warnings.length > 0 && !options.quiet) {
        for (const w of res.warnings) console.warn(w);
    }
    if (!res.valid) {
        failed = 1;
        hasError = true;
        for (const e of res.errors) console.error(e);
    } else {
        passed = 1;
        if (!options.quiet) {
            console.log(`[PASS] ${options.file} 校验通过 (0 错误)`);
        }
    }
} else {
    const fullDir = path.resolve(process.cwd(), options.dir);
    const report = validator.validateDirectory(fullDir, { recursive: true });
    total = report.total;
    failed = report.failed;
    passed = report.passed;

    for (const item of report.results) {
        if (item.warnings.length > 0 && !options.quiet) {
            for (const w of item.warnings) console.warn(w);
        }
        if (!item.valid) {
            hasError = true;
            for (const e of item.errors) console.error(e);
        }
    }

    if (!options.quiet || hasError) {
        if (hasError) {
            console.error(`\n[FAIL] 校验未通过: ${failed}/${total} 个文件存在错误。`);
        } else {
            console.log(`[PASS] 成功校验 ${total} 个布局文件，全量通过 (0 错误)。`);
        }
    }
}

if (hasError) {
    process.exit(1);
}

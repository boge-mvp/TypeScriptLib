---
description: "GitHub Packages CI 发布流水线、版本标签规范与 IDEA 63342 Demo Web 测试约定"
keywords: [CI, publish.yml, tag, pnpm, demo, 63342, IDEA]
globs: [".github/**", "demo/**", "package.json", "pnpm-lock.yaml"]
---

# CI 发布、验证基线与 Demo Web 测试约定

## Demo 与 Web 页面测试约定

- **严禁私起外部 HTTP 服务**：禁止编写或通过终端拉起临时 Node.js / Python 等静态服务（如 `http-server`）。
- **强制复用 IDEA 内置 Web 服务**：Demo HTML 页面（如 `demo/uifactory/bin/index.html`、`demo/loader/bin/index.html` 或 `demo/slot/bin/index.html`）的测试与浏览器访问，必须 100% 依托 IntelliJ IDEA 原生内置 Web 服务（端口 `63342`），测试链接统一规范为：
  `http://localhost:63342/TypeScriptLib/<相对路径>`（例如 `http://localhost:63342/TypeScriptLib/demo/uifactory/bin/index.html`）。
- **IDE 源码打开**：优先通过 IDEA 原生打开功能（或 MCP `open_file_in_editor`）直接调起编辑器查看。

## 验证基线

- 无独立测试套件；**构建成功即唯一闭环标准**（`build:tscore` 输出 127 js / 127 dts 零报错为基线）。
- 构建日志的循环依赖警告（`eloader↔log↔configkit`、`uifactory` 配置组、`app↔eventcontroller`）为既有噪音，非错误，无需修复。

## 发布（CI）

- 仅 `v*` tag 触发 `.github/workflows/publish.yml`；**push master 不触发任何 CI**。
- tag 去 `v` 前缀作为版本号；版本含 `-` 发 `beta` tag，否则 `latest`。
- `package.json` 的 `version` 字段是过时的（CI 用 tag 覆盖），不要手动同步它。
- CI 环境：pnpm 10 + Node 24 + `pnpm install --frozen-lockfile` —— **改动根 `package.json` 依赖后必须本地 `pnpm install` 重新生成 `pnpm-lock.yaml` 并一并提交，否则 CI 必挂 `ERR_PNPM_OUTDATED_LOCKFILE`**。
- 最新 tag：`git tag --sort=-v:refname`。

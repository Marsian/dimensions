# 上架 DSH 插件市场调研

调研时间：2026-12-02。来源：`github.com/awesome-dsh-plugin/awesome-dsh-plugin` 的 README 与 `contributing.md`。

## 市场是什么

DSH 的插件市场不是一个中心化服务，而是**一个 JSON 索引**。DSH 在 **Plugins → Discover → Index sources** 里配置索引地址，拉到索引后本地搜索。当前默认配了两个源：

```
https://dshopen.org/index.json
https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json
```

后者是 npm 包 `dsh-plugin-catalog`（当前 14109 条），由 `awesome-dsh-plugin` 仓库的数据生成。

**关键**：索引内容来自 **npm 上已发布且版本可解析的包**。GitHub-only 的插件也能列，但要附安装命令。

## 收录的两条硬条件

来自 README：

> An entry is added when the plugin installs with `dsh plugin add`, does what its one-line description says, sits in the right category, and is maintained.

1. **能用 `dsh plugin add` 安装** —— 包必须声明 `dsh.bundle` manifest
2. **描述与实际行为一致** —— 评审会对着源码核对（README 原话：「if a description claims "46 tools", someone counts them」）

## 本插件的达标情况

| 条件 | 状态 |
|---|---|
| 声明 `dsh.bundle.patch` | ✅ `package.json` 里有 |
| `dsh plugin add` 可安装 | ✅ 已在本机验证 |
| 声明 `dsh.client` + `exports["./client"]` | ✅ 冒烟测试覆盖 |
| 描述与行为一致 | ✅ 见 `AUDIT.md` |
| **发布到 npm** | ❌ **未做** |
| **独立 GitHub 仓库** | ❌ **未做**（当前在 Astro 项目子目录里） |
| **图标是位图** | ⚠️ 需要用 `images/icon128.png`，不能提交 `icon.svg` |

## 上架步骤

### 第一步：发布 npm

```bash
cd audit/optimizer/tools/dsh-browser-element-dimensions
npm publish --access public
```

需要 npm 账号且已登录（`npm login`）。包名 `dsh-browser-element-dimensions` 当前未被占用（已在市场索引里查过，只有 `dsh-browser-element-picker` 同名邻居）。

**注意 `files` 字段**：当前包含 `smoke-test.mjs` 和 `AUDIT.md`，这两个对使用者无意义，发布前建议从 `files` 里去掉，只保留运行时需要的：

```json
"files": [
  "index.js", "client.js", "cordis.patch.yml",
  "locale/*.json", "icon.svg", "images", "README.md", "LICENSE"
]
```

### 第二步：建仓库

市场索引里 `url` 字段要指向插件自己的仓库。需要在 GitHub 上建一个独立仓库（或放进已有的 DSH 插件 monorepo 并指到子目录）。

### 第三步：提 PR 收录

在 `awesome-dsh-plugin` 仓库新增**一个文件**：

`data/plugins/<owner>__<repo>.yml`

```yaml
url: https://github.com/<owner>/<repo>
name: <owner>/<repo>
category: browser
description:
  en: A Dimensions-style pixel ruler for the DSH built-in browser; four crosshair arms snap to the nearest element boundary and show the pixel size.
  zh: DSH 内置浏览器的 Dimensions 式像素标尺：十字准星四臂自动吸附最近元素边界并显示像素尺寸。
icon: https://raw.githubusercontent.com/<owner>/<repo>/main/images/icon128.png
```

**字段要求**（来自 `contributing.md`）：

| 字段 | 要求 |
|---|---|
| `url` | GitHub 上显示的原样地址；monorepo 指到子目录 |
| `name` | `owner/repo`；monorepo 子包写 `owner/repo#subname` |
| `category` | 取值之一，本插件归 **`browser`** |
| `description.en` | 必填，单行，**以句号结尾**，说明做什么 |
| `description.zh` | 可选，不写维护者会补 |
| `icon` | 可选，**必须是位图**（png/jpg/jpeg/webp），**不接受矢量**；放 GitHub 图床 |

**图标**：`images/icon128.png` 已经是 128×128 PNG，符合要求。但 `contributing.md` 里示例用的是 180px（`icon-180.png`），建议额外导一张 180×180 的。

## 需要谁来做

| 步骤 | 谁能做 |
|---|---|
| 调元信息、清理 `files` | 我（已做） |
| 生成 180px 图标 | 我 |
| `npm publish` | **需要 npm 账号凭证** |
| 建 GitHub 仓库 | **需要 GitHub 账号** |
| 提交 PR | 仓库建好后我可以准备好 YAML 文件内容 |

**所以前两步的账号操作必须由你完成，之后我可以接着做入库 PR 的内容。**

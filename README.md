<div align="center">

<img src="public/plane.svg" width="68" alt="轻传纸飞机标志" />

# 轻传 LinkDrop

**手机扫码，和电脑互传照片、视频和文件**

局域网直传 · 无需注册 · 手机免安装

<a href="https://github.com/discreamalize/LinkDrop/releases/download/v0.3.0/LinkDrop-v0.3.0-Windows-x64.zip"><img src="docs/images/download-windows.svg" width="296" alt="直接下载轻传 v0.3.0 Windows x64 便携版 ZIP" /></a>

[**v0.3.0 ZIP**](https://github.com/discreamalize/LinkDrop/releases/download/v0.3.0/LinkDrop-v0.3.0-Windows-x64.zip) (141 MiB) · [所有版本](https://github.com/discreamalize/LinkDrop/releases) · [SHA-256](https://github.com/discreamalize/LinkDrop/releases/download/v0.3.0/SHA256SUMS.txt)

[快速上手](#快速上手) · [双向传输](#双向传输) · [功能一览](#功能一览) · [常见问题](#常见问题)

</div>

![Windows 客户端左侧显示扫码连接入口，右侧可拖放文件，下方列出双向传输记录](docs/images/windows.png)

<p align="center"><sub>图中的二维码打开 GitHub 发布页。连接手机时，请扫描自己电脑上显示的二维码。</sub></p>

## 快速上手

1. **在电脑上打开轻传。** [下载 Windows x64 便携包](https://github.com/discreamalize/LinkDrop/releases/download/v0.3.0/LinkDrop-v0.3.0-Windows-x64.zip)，完整解压，打开 `LinkDrop` 文件夹，双击 `轻传.exe`。请保留同目录的其他文件，无需安装 Node.js。
2. **用手机扫码。** 手机和电脑连到同一个允许设备互访的局域网，电脑也可以接网线。用手机相机扫描电脑窗口左侧的二维码，在系统浏览器打开。
3. **核对六位确认码。** 两端数字一致时，在电脑点击「允许连接」。手机出现「已连接电脑」后就能收发文件。

> [!IMPORTANT]
> 轻传使用未加密的 HTTP 传输。请只在可信局域网中使用，不要将服务暴露到公网。配对码用于确认设备，不能防止网络监听。

## 双向传输

<p align="center">
  <img src="docs/images/mobile-send.png" width="42%" alt="手机发送前核对两个文件的名称和总大小，点击发送 2 个文件" />
  &nbsp;&nbsp;
  <img src="docs/images/mobile-receive.png" width="42%" alt="手机显示本批已完成 2 个文件，并可在来自电脑中下载 PDF" />
</p>

### 手机发到电脑

1. 在手机点击「多选照片」或「选择文件」，核对已选数量和大小。点文件旁的 × 可以移除误选项。
2. 点击「发送 N 个文件」。在电脑确认文件清单和保存位置，点击「接收全部」。
3. 保持手机页面在前台，等到显示「本批 N 个文件已全部保存到电脑」。点击电脑「传输记录」右侧的文件夹图标即可打开接收目录。

**一次选了多张，页面只显示一张？** 清空误选项，点「从文件夹勾选照片」，选择照片所在目录，例如 `DCIM/Camera`。在网页里跨页勾选或「全选本页」，再点「添加 N 张照片」。网页在手机本地预览目录及子目录中的图片，只有勾选并确认发送的照片会传给电脑。

### 电脑发到手机

1. 在电脑把文件拖到蓝色区域，或点击「选择文件」。已配对时，文件会直接出现在手机上。如果配对前就选好了文件，连接后再点击「发送」。
2. 在手机「来自电脑」中点击对应文件旁的「下载」。想把图片存进相册，可在浏览器下载列表中打开图片，再使用系统的保存图片功能。
3. 确认下载完成后点击「断开连接」。当前会话内可重复下载已分享的文件，清空电脑端记录不会撤销分享。

## 功能一览

| 功能 | v0.3.0 支持范围 |
| --- | --- |
| 局域网直传 | Windows x64 电脑与手机浏览器互传，无需外网或云盘。一次连接一台手机。 |
| 批量传输 | 每批最多 100 个文件，每次连接累计最多 500 个。手机最多同时上传 3 个文件。 |
| 进度与重试 | 两端可看整批进度。单个文件上传失败后自动重试两次，仍未成功可在「发送记录」里重试。 |
| 文件保存 | 默认保存到 Windows「下载」目录下的 `LinkDrop` 文件夹。设置中可更改目录，同名文件自动编号。 |
| 本地记录 | 电脑保留最近 100 条已完成记录，包括文件名、大小、方向和时间，可在设置中清空。 |

## 常见问题

<details>
<summary><strong>扫码后打不开网页，或者二维码失效了？</strong></summary>

- 检查手机和电脑能否互访。访客 Wi-Fi 可能隔离设备。电脑有多张网卡时，点击右上角设置，选择实际联网的网卡。
- 检查 Windows 防火墙是否允许轻传在专用网络接收入站连接，无需关闭防火墙。轻传默认使用私有 IPv4 地址的 TCP 53581 端口，端口被占用时会改用其他可用端口。
- 二维码每 5 分钟更新。扫码后请在 2 分钟内确认配对。会话约 1 小时后过期，传输过程中会等当前任务结束。切换网络后请断开连接、刷新并重新扫码。

</details>

<details>
<summary><strong>手机没有文件夹入口，或者希望保留照片原文件？</strong></summary>

部分手机浏览器不支持选择目录。点「选择文件」进入系统文件管理器，长按第一张后勾选其余照片。相册选择器有时会转换照片格式，需要保留原文件时建议从文件管理器选取。

</details>

<details>
<summary><strong>传输中断后怎么恢复？</strong></summary>

先检查网络和电脑磁盘剩余空间，再从手机「发送记录」中重试失败项。请勿重复提交整批，以免成功的文件再保存一份。当前不支持断点续传，刷新网页后需要撤回失效的待发送项并重新选择文件。

</details>

<details>
<summary><strong>如何验证下载的 Windows 压缩包？</strong></summary>

当前便携版未做应用代码签名。请从本仓库的 [Releases](https://github.com/discreamalize/LinkDrop/releases/tag/v0.3.0) 下载 ZIP 和 `SHA256SUMS.txt`。在下载目录打开 PowerShell，运行以下命令，将输出与校验文件中的值逐位比较。

```powershell
Get-FileHash .\LinkDrop-v0.3.0-Windows-x64.zip -Algorithm SHA256
```

</details>

## 自动发布 Windows 版

在准备好发布的本地 `main` 分支上运行以下命令。请先提交本次功能改动，并确认工作区干净。

```powershell
npm version patch --no-git-tag-version
git add package.json package-lock.json README.md
git commit -m "发布轻传补丁版本"
git push origin main
```

`patch` 递增修订号，发布新功能可换成 `minor`，发布新主版本可换成 `major`。项目的 `version` 脚本同步更新 README 的版本号和下载链接。推送后到 [Windows Release](https://github.com/discreamalize/LinkDrop/actions/workflows/release.yml) 查看进度。构建成功前，新链接暂不可用，可从[所有版本](https://github.com/discreamalize/LinkDrop/releases)下载上一版。

- **正式发布**：`main` 的 `package.json` 版本号变更时，Actions 会在 Windows 上安装锁定的依赖、运行测试、构建 x64 便携包并生成 SHA-256。校验通过后为该提交创建版本标签和正式 Release，上传 ZIP 和 `SHA256SUMS.txt`。推送与项目版本匹配的 `v主版本.次版本.修订号` 标签也可触发发布，无需同时用两种方式。
- **只试打包**：在工作流页面点 **Run workflow**。手动运行只生成保留 14 天的构建产物，不创建标签或 Release。项目版本保持不变的依赖调整也不会发布。
- **失败处理**：查看失败步骤，临时网络问题可用 **Re-run failed jobs** 重试。若需要修复代码，提交修复后可为修复提交推送尚未使用的版本标签。已有 Release 不会被覆盖，若上传中断留下草稿，请先检查草稿和附件。

## 本地开发

<details>
<summary><strong>安装依赖、运行测试和打包 Windows 便携版</strong></summary>

使用 Windows x64、Node.js 24 或 26、npm 和 Git。首次构建需要联网下载依赖和 Electron 运行时。

```powershell
git clone https://github.com/discreamalize/LinkDrop.git
cd LinkDrop
npm ci
npm start
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 在回环地址测试配对权限、批量上传、重试、重名处理和文件一致性。 |
| `npm run pack` | 关闭已运行的轻传窗口后执行，生成 `release/LinkDrop/轻传.exe` 及配套文件。 |
| `npm run test:desktop` | 打包后运行。需要私有 IPv4 网卡和 Microsoft Edge。测试会识别二维码，并在手机尺寸的浏览器视口验证双向传输。 |

[桌面窗口](desktop.cjs) 通过 [预加载脚本](preload.cjs) 提供本机操作。[局域网服务](server.cjs) 处理配对、文件流和 SQLite 记录。桌面端与手机端共用 [Vue 界面](src/App.vue)，[选图组件](src/Album.vue) 负责本地图片预览。[打包脚本](pack.mjs) 组装 Windows 运行目录。

</details>

[反馈问题](https://github.com/discreamalize/LinkDrop/issues) 时，请附上 Windows 版本、手机型号、浏览器和复现步骤。公开截图前请遮挡二维码、确认码、IP 地址和个人文件名。

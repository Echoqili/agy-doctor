<div align="center">
  <img src="assets/logo.svg" width="84" alt="AGY Doctor logo" />
  <h1>AGY Doctor</h1>
  <p><b>面向 Google Antigravity 的跨平台一键故障体检插件</b></p>
  <p><a href="README.md">English</a> · 简体中文</p>
</div>

---

**AGY Doctor** 一键排查 **Google Antigravity**（Desktop 2.0、IDE 与 `agy` CLI）在 Windows、macOS、Linux 上最常见的高频故障——**零外部 `npm` 依赖，不修改 `app.asar`**。

## 9 项核心体检

| 检查项 | 精准定位的痛点故障 |
| :--- | :--- |
| **Node.js 运行时** | Node `< 20` 导致 `agy-fast`、`agent-guard` 等插件无法加载 |
| **Node GUI PATH** | macOS 从 Dock 启动时 GUI 进程找不到 Homebrew/NVM 的 `node`，钩子静默失效 |
| **客户端安装路径** | Windows 非系统盘安装导致后台自动更新异常、频发 *"Agent terminated due to error"* |
| **中文汉化状态** | 客户端升级覆盖汉化补丁（保留 `app.asar.bak` 但恢复英文），新开会话自动在顶部提示恢复命令 |
| **Git `worktreeConfig`** | 仓库开启 `extensions.worktreeConfig=true` 导致内置 Git 解析器丢失工作区或卡死 |
| **核心端点直连** | 并发探测 `cloudcode-pa.googleapis.com`、`oauth2.googleapis.com`、`github.com`、`npmjs.org` |
| **系统与本地代理对齐** | 自动比对系统代理（Windows 注册表 / macOS `scutil` / Linux `gsettings`）、本地代理端口（`7890`/`7897`/`10808` 等）与 `git http.proxy` |
| **终端 Profile 噪音** | PowerShell `$PROFILE` / `.zshrc` 启动报错污染每条命令输出、白白消耗上下文 Token |
| **插件清单冲突** | `plugin.json` / `mcp_config.json` / `hooks.json` 语法损坏或全局 `name` 重名覆盖 |

## 一键安装

**环境要求：** Node.js >= 20、Git。

**Windows (PowerShell)：**
```powershell
irm https://raw.githubusercontent.com/Echoqili/agy-doctor/main/install.ps1 | iex
```

**macOS / Linux：**
```bash
curl -fsSL https://raw.githubusercontent.com/Echoqili/agy-doctor/main/install.sh | sh
```

**npm / npx**（无需 Git，安装到 `~/.gemini/config/plugins` 并自动跑自测）：
```bash
npx -y @echoqili/agy-doctor
agy plugin enable agy-doctor
```

> **macOS 注意**：若从 Dock/Finder 启动客户端，GUI 进程的 PATH 里可能没有 Homebrew/NVM 的 `node`，钩子会静默失效。请从终端启动 Antigravity，或执行 `launchctl setenv PATH "/opt/homebrew/bin:/usr/local/bin:$PATH"` 后重启客户端。`agy-doctor` 会报告为“Node.js GUI PATH”。

## 使用方法

在 Antigravity 对话中直接说：
- *“给 Antigravity 做一次体检”*
- *“Agent 一直报 terminated due to error，帮我排查”*
- *“git clone 总失败，查查网络和代理”*

或在终端直接运行：
```bash
node ~/.gemini/config/plugins/agy-doctor/scripts/doctor.mjs --dir .
```

## 开源协议

[MIT](LICENSE)

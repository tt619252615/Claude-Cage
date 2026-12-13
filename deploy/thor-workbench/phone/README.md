# iPhone 接入 Cage 里的 Herdr

在 Safari 里看终端原文, 处理 Claude 审批, 翻译中文草稿, 或在当前项目后台新建 Claude 和 Shell. 手机和电脑使用同一个 Herdr 服务. 手机版只读当前可见屏幕并按需发送操作, 不附着 PTY, 不改变桌面行列数或焦点.

<img src="examples/terminal.png" width="260" alt="按屏幕宽度折行的终端"> <img src="examples/translate.png" width="260" alt="发送前编辑英文"> <img src="examples/create.png" width="260" alt="在当前项目后台新建终端">

## 先在同一局域网用起来

适用于本 fork 的 `thor-workbench` 分支和 Linux 容器后端. 如果刚开始部署, 先按[工作台说明](../README.md)完成 Cage, HTTPS 局域网入口和 Herdr 0.9.5. 已有 Herdr 服务无需重装标签图标补丁. 手机功能需要从源码安装, 旧版工作台更新包不包含此目录.

- 宿主机需要 systemd 用户服务, Go 1.26.3 或更新版本, OpenSSH, jq, OpenSSL 和 qrencode. 使用运行 Cage 的普通用户. `claude-cage` 需在 PATH 中, 也可用 `CAGE_CLI` 指定绝对路径.
- 桌面应已能从 `https://宿主私网IP:17777/` 登录. `~/.config/cage-launcher/lan.json` 的 `listen` 必须是私有 IPv4 加端口 17777, `allow_cidrs` 只填信任的私网网段, 包含宿主自己和直连手机. 证书和私钥沿用该目录下的 `tls/server.crt` 与 `tls/server.key`.
- 客机需要 `/usr/bin/python3` (3.9+), 正在运行的 Herdr, 以及在交互 Shell 里可用的 `claude`. 先用电脑完成 Claude 的登录和项目授权. 手机登录后可新建能执行命令的客机 Shell, 只给有权使用整个工作台的人配对.

在仓库根目录运行以下命令. 每次更新手机网页时重新运行安装脚本即可. 它只重启手机服务.

```sh
export PATH="$HOME/.local/bin:$PATH"
systemctl --user is-active cage-lan.service
ssh -T -o BatchMode=yes -F ~/.claude-cage/state/container/environment/ssh.config cage-container \
  'test -x /usr/bin/python3 && test -S "$HOME/.config/herdr/herdr.sock" && echo "Herdr ready"'
bash deploy/thor-workbench/phone/install.sh
systemctl --user is-active cage-phone.service
openssl x509 -in ~/.config/cage-launcher/tls/server.crt -noout -fingerprint -sha256
cage-phone
```

1. 确认看到两次 `active` 和 `Herdr ready`. 用 iPhone 系统相机扫描最后的二维码, 在 Safari 打开完整链接. 不要把票据或二维码发给别人.
2. 第一次连接时核对自签证书和宿主显示的 SHA-256 指纹. 无法确认身份时停止登录. 若票据已经过期, 再运行 `cage-phone`, 用相机重新扫或将完整链接粘贴到 "连接 Herdr" 页面. 票据约 60 秒有效且只能用一次.
3. 出现项目名和终端即已连通. 收藏不带票据的地址. 例如 [lan.json 示例](../examples/lan.json) 对应 `https://192.168.50.10:17779/`, 请换成自己的 IP. 若主屏幕应用与 Safari 的登录状态分开, 可在应用内粘贴新链接.

## 外网可选, 使用 WireGuard

需要宿主有可入站的非临时公网 IPv6, 路由器和主机允许该地址的 UDP 51879, 手机网络可访问 IPv6. 只有公网 IPv4 时不能直接使用这个桥接. 不要把 TCP 17777 或 17779 映射到公网.

宿主需要 iproute2. 默认从局域网地址所在网卡选取公网 IPv6. 多网卡时可将实际公网接口名写入 `~/.config/cage-phone/interface` (单行), 再安装或重启桥接服务.

```sh
bash deploy/thor-workbench/phone/bridge/install.sh
cage-phone-vpn endpoint
systemctl --user is-active cage-phone-vpn.service
cage-phone-vpn
```

1. 在 iPhone 安装 [WireGuard](https://www.wireguard.com/install/), 点 "+" 选择扫描二维码. 在宿主私密终端运行上面的最后一条命令. **配对码含长期设备私钥**, 只用于一台手机. 不要录屏, 截图或在共享终端展示.
2. 启用隧道, 关闭 Wi-Fi 测试蜂窝网络. 在 Safari 打开刚才收藏的同一个私网 HTTPS 地址. 到 "连接 Herdr" 表示网络已经连通. 需要登录时请用 `cage-phone` 的一次性链接, 无需再次配对.
3. 在宿主运行 `cage-phone-vpn status`. 有近期 `handshake` 且 `forwarded` 随新连接增加说明转发成功. 普通 Wi-Fi 与蜂窝网络都需要分别确认能访问宿主的 IPv6.

手机的 AllowedIPs 仅为宿主私网 IPv4 的 /32. 隧道只转发到该地址的 17779, 其他端口在隧道内不可用. 同一手机通过隧道访问该 IP 的其他服务也会受限. 桥接在用户态运行, 绑定配对地址, 不创建宿主网卡, 不修改默认路由, 防火墙或 Cage 代理配置. 宿主每分钟检查公网地址, 变化后由 systemd 重新绑定. 手机端需按 `cage-phone-vpn endpoint` 更新 Endpoint.

## 手机操作

- 左上角项目名打开窗格列表. 点 "+ 新建终端", 确认目录后点 "新建 Claude" 或 "普通 Shell". 手机进入新标签页, 电脑仍显示原标签页. 两边都能在 Herdr 中看到新标签. 没有可选窗格时在客机主目录创建工作区. 关闭网页不会结束终端.
- 默认显示终端可见文本, 去掉 ANSI 颜色. "适宽" 随屏幕宽度和字号自动折行, 长分隔线只占一行. 点一下恢复原始行宽, 适合对齐表格. A- 和 A+ 只影响手机. 这里不提供完整的终端回滚历史.
- Claude 下方输入中文, 点 "翻译" 后可编辑英文, 复制, 切回原文或发送. "仅填入" 后核对终端再按 Enter. 发送前需确认 Claude 输入框为空. 审批时回到终端按方向键和 Enter, 或按 Esc 取消.
- 桌面已有 Shell 只读. 手机创建的 Shell 可填入单行命令, **核对后按 Enter 执行**. 有前台任务时可用 Ctrl+C 中断. 不提供全交互式编辑器或密码输入. 未确认身份的 Claude 只读. 刷新或 iOS 回收页面会清空草稿, 断线后不会自动重发.
- "对话" 只展示当前已核实 Claude 进程对应的近期文字. 最多读取 JSONL 末尾 1 MiB, 60 条, 48000 字, 不含工具输出和图片.
- 默认跟随 Cage 保存的主题. 点 [换景](examples/gallery.png) 可单独选择手机主题和背景浓度. 只加载当前静态图片, 不运行桌面动效. 手机选择保存在本浏览器. 主题目录变化时可在此目录运行 `node sync-themes.mjs` 后重新安装.
- 翻译复用桌面服务. 若尚未配置, 参见 [web_translation.go](../lan/web_translation.go). 宿主 `~/.config/cage-translator/client-host.json` 权限设为 0600, 包含 `url` (固定为 `http://127.0.0.1:18089`) 和本地翻译服务的专用 `token`. 服务需接受带 Bearer 令牌的 `POST /v1/translate`, 请求体为 `{"text":"你好","target":"en"}`, 响应为 `{"ok":true,"translation":"Hello"}`. 无此服务时可直接发送原文.

## 流量和权限

```text
Safari -> [可选 WireGuard UDP 51879] -> 宿主 HTTPS 17779
  -> 宿主 HTTPS 17777 -> Cage 登录, 主题, 宿主本地翻译
  -> 宿主回环 SSH -> 客机 Python -> Herdr Unix socket
```

手机看屏和换景走宿主上行. 终端状态经宿主现有的容器 SSH 连接读取, 不使用 Cage 的外网代理. Claude 调用和在 Shell 运行的联网命令仍消耗原出口带宽. 宿主与客机可能共享同一物理上行. 新建进程会占用客机资源.

前台终端约每 1.5 秒刷新, 对话约每 3.5 秒刷新. 连续三次无变化后每 5 秒检查一次. 状态不变时只返回 `{"unchanged":true}`, 变化时浏览器可用 gzip 接收超过 1 KiB 的状态. 页面隐藏时停止轮询. 主题每分钟检查一次, 图片按需加载并允许浏览器私有缓存一天. HTTP 头, TLS, 隧道封装和保活另计.

17779 沿用私网白名单, 证书和 Cage 会话. 每次读取和输入都验证登录与锁定状态. 新建请求只接受固定类型, 工作目录来自 Herdr. 普通输入绑定终端和进程身份, Claude 还核对会话 ID. 手机 Shell 用创建时的环境标记识别. 这些操作具备客机用户的权限. 不要公开共享此入口或工作台账号.

## 常见问题与停用

| 现象 | 检查方法 |
| --- | --- |
| 局域网超时 | 核对宿主私网地址, 白名单, 防火墙和 `systemctl --user status cage-phone.service`. 确认访问 HTTPS 17779. |
| 外网超时 | 保持隧道开启并在 Safari 新标签访问. 对比两次 `cage-phone-vpn status`. 若 `udp_received` 不增, 检查 Endpoint, IPv6 和入站 UDP. 切换蜂窝网络排除 Wi-Fi 限制. |
| 有 UDP 但没有握手 | 检查配对是否仍有效, `send_errors` 是否增长, `ss -lun 'sport = :51879'` 监听地址是否匹配. |
| 已握手却一直打不开 | 核对 AllowedIPs 为宿主私网 IP 的 /32. 若 `web_connections` 增加但 `forwarded` 不增, 检查 17779 服务. |
| 看到登录页或锁定提示 | 用新的 `cage-phone` 链接登录, 必要时先在电脑解锁 Cage. |
| 没有窗格或只读 | 重跑前面的 SSH 检查. 在电脑确认 Herdr 正在运行, Claude 已登录, 正确项目已授权. 启动未确认时先检查新标签, 避免重复创建. |

停用时先关外网桥接 (若已安装), 再关手机服务. 电脑端继续运行.

```sh
systemctl --user disable --now cage-phone-vpn.service
systemctl --user disable --now cage-phone.service
```

手机遗失或配对码泄露时立即停用桥接, 同时在 Cage 撤销已有登录授权. 桥接密钥保存在宿主 `~/.config/cage-phone/wireguard.keys` (0600). 停止服务后将旧密钥移到受保护位置, 执行 `cage-phone-vpn init`, 再运行 `systemctl --user enable --now cage-phone-vpn.service` 并重新配对. 常规升级或重新显示二维码不会更换密钥.

## 验证

在本目录运行. 测试使用独立的 Herdr 和模拟 Claude, WireGuard 测试使用独立临时密钥. 浏览器测试需 Node.js, playwright-core 和对应浏览器, 通过 CHROME 和 WEBKIT 指定可执行文件路径.

```sh
go test ./... && go vet ./...
(cd bridge && go test ./... && go vet ./...)
python3 -B test_guest.py /path/to/herdr-0.9.5
node test_ui.cjs
node test_ui.cjs webkit
```

部署后可选运行 `python3 check_live.py` 记录实际状态响应体大小, 或运行 `node check_browser.cjs webkit` 检查排版. 这两项会申请真实一次性票据, 需要可用的 Claude 窗格和本地翻译服务. 后者还需要插画主题. 均不向真实终端输入命令. 已配对期间不要用 `cage-phone-vpn check` 模拟手机, 会影响现有连接.

# Thor 上的 Cage 工作台

这套部署以 Claude-Cage v0.2.7-rc (66c87e32b43f) 为基线. 标准 Cage 后端继续监听回环地址, 由独立 HTTPS 入口接入局域网. Herdr 0.9.5 继续管理终端和 Agent, 网页只负责渲染标签的图标与动效.

### 在 iPhone 上继续操作 Herdr

已能从局域网登录且客机正在运行 Herdr 时, 在仓库根目录执行 `bash deploy/thor-workbench/phone/install.sh`, 再运行 `cage-phone` 扫码登录. 入口使用独立的 17779 端口. [手机安装和外网接入指南](phone/README.md) 包含前置条件, 翻译输入, 后台新建终端, WireGuard 配对与超时排查.

### 从旧版 Thor 升级浏览器

从此分支同时构建 Cage 后端和 Thor LAN 入口. 首次启动已有环境时保持代理可用, 等待 Firefox ESR 安装完成. Cage 会尝试导入默认浏览器最近 500 条 Chromium 记录里的普通网页. 原资料和 Cage 收藏会保留, 网站 Cookie, 密码, 登录状态, 扩展和打开的标签页需要在 Firefox 中重新配置. [浏览历史与迁移细节](../../docs/guide/browser.md#从-chromium-升级到-firefox)

### 旧版 v0.1.8-thor.2 更新包

[下载更新包和 SHA256SUMS](https://github.com/tt619252615/Claude-Cage/releases/tag/v0.1.8-thor.2). 适用于已有 Cage 0.1.8 的 Linux x86_64 主机. 新部署请从第 1 节开始.

```sh
sha256sum -c SHA256SUMS
tar -xzf cage-0.1.8-thor.2-linux-amd64.tar.gz
cd cage-0.1.8-thor.2-linux-amd64
./cage version
./cage verify-web-assets
```

- 只更新网页样式时, 备份并替换工作台入口的 `cage-lan`, 重启 `cage-lan.service` 后刷新页面. Herdr 主题下的选中标签和图标使用相同底色, 侧栏突出当前项目, 翻译按钮避开底部状态栏.
- 更新资源限额时, 先阅读下方的停机与回滚说明. 备份后将 `cage` 安装到原后端位置, 保留同目录的原版 `mihomo`. 压缩包不含代理核心, 客机镜像或 Herdr 可执行文件.

## 1. 先搭好原版 Cage

用 [Cage 云端部署](../cloud/README.md) 在 Linux x86_64 准备 rootless 容器和 Cage 后端. NixOS 可参考同目录单元的依赖, 用本机实际的软件路径补齐 PATH. 先完成 Cage 自己的账号、网络出口和客机初始化, 验证原工作台可用.

不要把当前主机的整个 HOME 交给客机. 只共享项目目录和明确要用的网络盘子目录. 代理链、Nix 缓存地址、SSH 配置、证书和凭据由部署者单独配置. 这套外观不会修改 Cage 客机的出口或复用 Claude 订阅作为 API.

### 多 Agent 环境的进程和线程上限

运行这份 fork 编译的 Linux 容器后端才能使用下面的限额. 只安装工作台入口或替换 Herdr 不会改变容器资源.

| 范围 | 上限 | 生效时间 |
| --- | ---: | --- |
| 宿主为 Cage 创建的 slice 和容器 scope | 16384 | 创建容器或从停止状态启动 |
| 客机工作用户 `user-1000.slice` | 8192 | 每次冷启动时, 建立网络连接之前 |

上限统计进程和线程总数. 所有终端共用工作用户额度, 它计入容器总额. 这不会增加 CPU 或内存容量. 构建镜像仍使用原来的 512 上限.

容器迁移基于 [上游 #405](https://github.com/Lee-xeo/Claude-Cage/pull/405). 已有容器只更新与配置不符的项. 单独更新 PID 上限时保留 CPU, 内存和交换空间设置. 如果资源迁移失败或核验不通过, 启动会中止. 客机使用 `/run/systemd/system/user-1000.slice.d/90-cage-tasks.conf` 覆盖旧限额, 保留原有持久配置.

在仓库根目录运行 `make cage`, 然后运行 `_output/bin/cage verify-web-assets`. 这两步只生成和检查构建产物. 安排停机前记录原容器限额和出口 IP, 备份后端与配置. 保存工作并正常退出 Agent, 停止环境后再更换后端. 只刷新网页不会迁移限额.

启动后先核对工作台的容器资源, 再从客机终端运行以下命令. 确认容器显示 16384, 工作用户显示 8192, 网络核验和出口 IP 符合预期后再启动 Agent.

```sh
cat /sys/fs/cgroup/pids.max
systemctl show user-1000.slice -p TasksMax -p EffectiveTasksMax -p TasksCurrent
cat /sys/fs/cgroup/user.slice/user-1000.slice/pids.max
```

回滚时先停止环境, 用该环境专用的 rootless 引擎将已有容器的 PID 上限恢复到升级前记录的值, 再恢复原后端. 客机里的临时配置会随容器停止而清除. 保留原容器和数据卷.

## 2. 启用 HTTPS 局域网入口

在宿主安装 Go 1.26、jq 和 OpenSSH. 将 examples/lan.json 复制到 ~/.config/cage-launcher/lan.json, 把示例地址和网段改成自己的. 监听地址必须是宿主的私有 IPv4, 且包含在所允许的网段内.

```sh
install -d -m 700 ~/.config/cage-launcher
install -m 600 deploy/thor-workbench/examples/lan.json ~/.config/cage-launcher/lan.json
# Edit listen and allow_cidrs before continuing.
bash deploy/thor-workbench/lan/install.sh
systemctl --user enable --now cage-lan.service
cage-lan-entry
```

用另一台已放行设备打开打印的完整链接. 请私下传递一次性票据, 首次校验证书指纹. 用户接入仍需 Cage 自身的工作台票据和账户. 不需要改路由器的公网端口映射. 已有入口更新后只重启 cage-lan.service, 不必停 Cage 后端和容器.

### 插画主题和换景

在 "设置 > 外观 > 深色主题" 选择 "雨庭精绘". 切换插画预设时, 浏览器图标, 侧栏, 首页, 设置和 Herdr 会同步换景. 没有上传头像时, 侧栏和账户设置使用当前场景的角色肖像. 自定义头像和界面字体优先. 切回普通主题即可恢复原来的外观.

点击侧栏左上角的 "换景", 可以在 "大小姐" 和 "AI 伙伴" 两组中预览插画. 在 "AI 伙伴" 里点角色名可以只看该角色的场景, 点 "全部" 恢复完整列表. 用方向键浏览缩略图, 或点 "换一张" 在当前列表内随机预览. 点 "应用主题" 保存主题和设置, 按 Esc 取消. GPT, Grok, Gemini, DeepSeek 和千问均为原创拟人插画, 只改变外观, 不切换模型或账号.

Claude 有 24 套插画, GPT, Grok, Gemini, DeepSeek 和千问各有 20 套, 共 124 套. "换一张" 和自动换景都会优先选择画风和色调都不同的场景.

"自动换景" 默认关闭. 在图览里打开开关, 选择 "当前角色" 或 "全部角色", 再点 "保存设置". 默认每使用 30 分钟更换一次, 也可选 5, 15, 60 或 120 分钟. 只累计网页在前台并获得焦点的时间. 阅读终端输出时无需操作键盘或鼠标. 打开换景图览可查看本轮剩余时间. 打开设置或对话框, 切到后台或失去焦点时暂停, 返回后继续计时. 同一轮会先看完范围内的场景再重复.

换景偏好和进度按账户保存在当前浏览器, 同一浏览器的标签页会同步. 自动切换只更新本地显示. 手动应用主题会重新计时, 关闭自动换景并保存会回到上次手动选择的主题.

如果不想再随机看到某张图, 选中它后点 "跳过此景". 点 "仅保存设置" 可保留正在用的主题. 该图会从 "换一张" 和自动换景中排除, 仍可手动选用或点 "恢复轮换". 若当前范围没有其他可选场景, 继续显示当前主题.

图览和 Herdr 的环境动效默认选 "轻柔", 也可选 "生动" 或 "关闭". 在图览中切换即可预览, 保存后生效. 轻触图览大图或工作台首页的插画可触发短暂的光点, 花瓣或气泡. 开启减少动态效果后停用. 在终端输入时环境动效暂时隐藏, 页面进入后台时暂停.

全部 124 套插画都支持人物动态. 在 "换景" 面板里点 "试播动作" 可以直接看歪头倾听, 低头阅读, 抬眼远望, 闭目小憩和点头回应, 不会修改当前主题. "轻柔" 和 "生动" 模式下, 前四个动作在待机时自动轮流出现. "轻柔" 的动作幅度较小, 间隔更长.

在 "换景 > 人物动作" 里可逐项勾选这五个动作, 默认全部开启. 取消勾选后, 该动作也会从试播列表中移除. 保存设置后, 当前浏览器的同一账号在所有插画中沿用这组选择. "全部关闭" 保留呼吸, 自然眨眼和视线跟随. 如需完全静止, 选择 "动效 > 关闭", 再次开启会保留之前的勾选.

在图览大图, 工作台首页或 Herdr 背景里将鼠标移近角色, 她会跟随视线并轻轻转头, 移开后回到原来的姿势. 点击图览大图或首页插画时, 角色会眨眼并点头回应. Herdr 中只观察指针移动, 不接管点击和选字. 输入时暂停人物动作, 停止输入 2.4 秒后恢复. 选 "关闭" 可切回静态插画.

"大小姐" 组中标注 "分层" 的 6 套有独立背景和透明人物. 其余 118 套按每张原画的轮廓在浏览器中分层, 以肩颈为轴小幅转头, 呼吸时肩部轻轻起伏, 两缕发丝错开摆动. 侧脸只绘制可见的眼睛. 这些主题的转头幅度较小, 无需加载额外的模型或背景图.

桌面宽屏的侧栏在角色头像下显示当前 Herdr 终端可见标签的运行, 等待和完成数量. 点击状态会定位下一个匹配的可见标签. 多个终端并排时只统计焦点所在的终端. 普通 shell, 滚动区域外未渲染的标签和其他会话不计入. 没有活跃状态时隐藏统计栏.

插画主题的网页终端和代码预览默认使用 [Cascadia Mono v2407.24](https://github.com/microsoft/cascadia-code/releases/tag/v2407.24). 网页入口内置原版 `woff2/CascadiaMono.woff2` 和 [SIL OFL 许可](lan/CascadiaMono-LICENSE.txt), 无需客户端安装或访问外部字体服务. 中文优先使用本机界面字体. 在 "设置 > 外观 > 深色主题 > 自定义" 修改代码字体可保留插画, 清空此项可恢复默认值. 字号仍由 "代码字号" 控制.

项目列表滚动时, 顶部保留会话记录开关. 聚焦项目名后, 用上下方向键移动焦点, Home 和 End 跳到首尾, Enter 展开或收起. 按 Tab 可访问编辑器和新建终端按钮, Esc 关闭终端菜单并返回按钮. 当前项目和触摸设备始终显示操作按钮.

这些改动已包含在本分支源码中. 已发布的 `v0.1.8-thor.2` 更新包仍使用上一版主题. 请按第 2 节从当前源码编译网页入口.

### 项目和会话记录

- 左侧项目按共享目录分组. 网页入口默认仅列出 Cage 终端, 包括直接打开的 Claude 终端. 点项目标题旁的 "会话记录" 可以查看或收起 Claude 记录. 选择保存在当前浏览器, 不会归档会话或结束进程.
- 机器人图标表示 Claude 会话, 可能来自本机终端, Herdr 或其他窗口. 同一终端可以产生多条记录. 记录数量不能用来判断运行中的 Agent 数量.
- 展开记录时每个项目先显示最多 5 条记录, 终端不占名额. 命令标题只显示命令名, 例如 `/clear`. 显示过滤不修改原始记录.

## 3. 加上 Herdr 标签图标

1. 下载 Herdr 0.9.5 正式发行二进制, 核对官方校验值, 放入客机的 ~/.local/lib/cage-herdr/herdr. 已安装同版本可直接沿用.
2. 在宿主准备 [Herdr v0.9.5 源码](https://github.com/herdrdev/herdr/tree/v0.9.5). 在源码根目录运行 `patch -p1 < /path/to/deploy/thor-workbench/herdr/tab-agent-status.patch`.
3. 用 Rust、Cargo 和 Zig 0.16.0 构建. 参照 Herdr 的 Linux 发行流水线使用 x86_64-unknown-linux-musl 静态目标, 或用与客机兼容的 glibc 工具链. 例如为 musl 目标准备 rust-std 和 musl-gcc 后, 用 `CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER=musl-gcc cargo build --offline --locked --release --bin herdr --target x86_64-unknown-linux-musl`. 第一次构建前应先获取 Cargo 锁定依赖和 Zig vendored libghostty-vt 依赖, 或省略 --offline. 在 Thor 完成编译, 不在 Cage 内构建.
4. 将编译出的二进制、herdr/install-guest.sh 和 lan/herdr-guest-launch 传入客机. 在客机运行 `bash install-guest.sh /path/to/patched-herdr /path/to/herdr-guest-launch`. 原版保留, 网页交互会话下次连接才使用新客户端.
5. 刷新工作台. 在现有 Herdr 界面按 Ctrl+B, 松开再按 q, 回到 shell 后执行 `herdr`. 这只替换前端界面, 不会停止后端或 Claude 会话.

网页使用 Claude Code 和 Codex 的程序图标. 正在运行显示小动环, 等待操作显示琥珀角标, 完成显示绿色角标直到下一轮. 多 Agent 标签优先显示等待操作, 其次正在运行, 然后已完成. 浏览器要求减少动态效果时不转动. 不支持网页适配的终端仍显示文本状态.

空闲标签之间用细线分隔, 当前选中的空闲标签显示 `>_`. 启动 Agent 后显示程序图标和状态. 以下标签栏使用隔离终端和模拟 Agent 状态验收.

![Claude Code 运行及等待, Codex 已完成](examples/verified-tabs.png)

## 4. 本机扩展怎么接

- Nix 构建、flake 求值、项目预览和 Playwright 放在宿主, 与客机共享对应项目路径. 客机保留编辑与 Agent 终端, 不需要为构建复制宿主 SSH 私钥.
- 预览和二进制缓存使用按需配置的本机服务或定向 SSH 转发. 工作台 HTTPS 入口不会自动公开任意服务端口.
- 网页翻译面板是可选项. 宿主按 web_translation.go 的输入格式配置本地翻译服务后才启用, 独立令牌只保存在主机. 没有配置可照常使用 Cage 和 Herdr.

这里只发布可复用的入口代码、外观和安装说明. 当前机器的容器数据、账户会话、代理订阅、密钥、私有项目、SSH 主机表、翻译服务配置和局域网映射不属于这个 fork.

## 验证与回滚

```sh
cd deploy/thor-workbench/lan
CGO_ENABLED=0 go test ./...
node --test *.test.cjs
```

升级 Cage 后需要核查 terminal_bundle.go 里的资产路径和补丁锚点. 有差异时不能把这个 Go 二进制当作新版本兼容层. 只想去掉网页动效时可移走客机的 workbench/herdr, 下次附着自动用原版. 要撤掉局域网扩展可停止 cage-lan.service, 回到 Cage 自带的工作台入口.

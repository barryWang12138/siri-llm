# Experimental adapter notice

The original offline review boundary below remains in effect for the legacy source. The separate experimental text-only adapter in magpie-hako is not the legacy deployment or a production verification; see its README for the limited scope, TLS trust, and client failure caveats.

# 安全整改边界

本分支不是部署版本。旨在保留原项目许可证和历史，进行离线防御性修正。未扩大或添加任何拦截域、规则或证书操作；没有可导入的 MITM 模块。

- 原远程浮动更新清单及 bundling artefacts 删除；构建器、原发布入口文件及直接代理 run 入口拒绝执行。
- 受支持的离线测试入口及代理 I/O 适配层不加载代理 SDK，只提供离线内存模拟，不访问真实网络、设备存储、系统完成回调或通知。保留的上游浏览器页面辅助源码包含 fetch 和主题存储，仅供静态审阅；未提供可访问页面，不能把这些源码单独启用或作为安全运行时。
- 功能必须显式启用，未知或冲突的分类均不归入任何模型功能。
- 面板模型地址必须为 HTTPS，不含 URL 凭据、查询参数或片段；拒绝图片响应中的外链。
- 去除持久化问答、照片、余额、图片缓存、异步任务和详细事件日志。请求统计只保留进程内非敏感计数；面板 Key 不回显，任意自定义 Header/Body 不回显。面板 token 需安全 RNG 且五分钟绝对失效。
- 原代理 App 中已经缓存的数据不会自动清除；如旧版曾使用过，应由本人在旧 App 删除该模块及其缓存，撤销并重新发行相应的专用 API key。不要仅因本分支存在就认为历史数据已清除。
- 本分支没有连接 NAS、真实 iPhone 或真实 Siri；无法证实 Hako、Magpie 或第三方客户端兼容性。原功能测试不代表本分支可运行。
- 推荐实际使用路径：用户主动调用具名快捷指令，仅把选择的输入发送至可信、专用 HTTPS NAS endpoint（低权限专用凭据）。不透明替换 Siri，不拦截其它流量；NAS 是否再调用云模型取决于其配置。

## 安全静态分流

唯一可导入配置是 `Magpie-NAS-Direct.sgmodule`。该文件不包含原接管项目的脚本、替换规则、证书等内容，只做用户自有 NAS 的精确主机分流。具体用法见 README；其 Hako 设备兼容性不在本次验证范围。

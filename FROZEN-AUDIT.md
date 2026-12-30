# Frozen resource audit / 固定资源审计

Upstream 1.7.0, a4e7673438c1e3d085c6305bd7bf123e621667e5. 本 fork 固定资源提交 e27856853581a4ddbc2e8db4eb318c972bd1f857 的整个源码树与上游审核基线一致。

## 本次变更
仅锁定五种原版模块的远程脚本与图标引用到上述完整 Git SHA；不变更业务 JS、默认功能、协议、原作者配置、依赖或 MITM 范围。SHA256SUMS-frozen.txt 列出固定资源的 SHA-256 摘要。不自动跟随 upstream/main；固定资源刷新仍应得到相同字节。更新版本时须重新审查并更换完整提交号。原构建生成器属上游开发流程，重新构建会生成上游配置，发布前应重新核查固定引用。

## 安全审查结论与边界
本固定快照静态阅读未发现专门向维护者私服上传问题或密钥的确凿证据。这不是无风险证明：HTTPS 解密授权、原请求认证信息在本地可见、密钥/对话/照片保留、失败放行、图片外联目标、自定义中转 HTTP 或 URL、错误日志与设置面板属于原功能的既有风险。代码固定不能消除这些风险；不宣称零外联、零存储、所有失败均不回退或完全离线。

- [原版模块与解密范围](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/Siri.LLM.sgmodule)
- [会话留存](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/src/session.mjs)
- [异常及放行](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/src/main.mjs#L265-L304)
- [模型地址](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/src/urls.mjs)
- [图片外部地址](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/src/image.mjs#L149-L179)
- [面板存储](https://github.com/SirilLM/siri-llm/blob/a4e7673438c1e3d085c6305bd7bf123e621667e5/src/settings.mjs)

仅使用自有设备、自有可信网关和独立低权限可撤销凭据；避免使用管理或上游账号凭据。不要分享带实际密钥的模块配置，不建议用于敏感材料。Hako 原作者未声明验证，固定现有资源不等于 Hako/iOS 真机功能通过。静态审计，无实际网络请求、账号授权或真实设备流量验证。

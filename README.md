# Rhine Steam OST · Steam 原声带

在 [Rhine Music Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database) 里浏览和播放 Steam 已下载的游戏原声带。切换到 **Steam 原声带**，就能按专辑浏览多个 Steam 库里的音乐，无需手动导入或登录 Steam。

**[下载 v1.0.0 安装包](https://github.com/Titus-163/Rhine-Steam-OST/releases/download/v1.0.0/Steam-OST-1.0.0.rhineplugin)** · [发布页](https://github.com/Titus-163/Rhine-Steam-OST/releases/tag/v1.0.0) · [校验值](./SHA256SUMS.txt) · [开发与测试](./DEVELOPMENT.md)

适用于 Windows 桌面版。已用 Rhine v2.1.0 的插件运行环境测试。这是独立第三方插件，与 Valve 和 Rhine 项目组均无隶属关系。

## 快速开始

1. 在 Steam 库中选择一张原声带，点击「下载专辑」。已有下载可以跳过这一步。
2. 点击上方下载链接，保留 `.rhineplugin` 扩展名，无需解压。如果下载失败，也可以打开[仓库中的安装包](./Steam-OST-1.0.0.rhineplugin)，点击 **Download raw file**。
3. 在 Rhine 的插件管理页导入文件，核对名称 **Steam 原声带**、发布者 **Local OST Tools** 和版本 **1.0.0**，然后确认安装并启用。
4. 将音乐来源切换到 **Steam 原声带**，打开「发现 → 已下载专辑」。也可以在当前来源搜索 `steam`，查看全部曲目。

## 浏览与音质

| 想做什么 | 操作或规则 |
| --- | --- |
| 查找原声带 | 搜索曲名、专辑名、艺术家或原声带的 Steam AppID |
| 听无损版本 | 同一专辑内文件名相同、扩展名不同的曲目优先选 FLAC，其次 WAV，再选其他格式 |
| 更新列表 | 在 Steam 完成下载或移除后，等约 30 秒，重新搜索或打开「发现」 |
| 移除插件 | 在插件管理页停用或卸载，Steam 原始文件不受影响 |

插件能识别常见的格式子目录。例如 `flac/01 Theme.flac` 和 `mp3/01 Theme.mp3` 只显示一首，`Disc 1` 和 `Disc 2` 中的同名曲目分别保留。不同版本文件名不一致时，可能仍会重复。MP3、WAV、FLAC 支持常用标签和时长读取，缺少标签时使用文件名，部分 MP3 时长为估算值。

## 常见问题

**为什么找不到某张原声带？**

插件通过 Windows 注册表定位 Steam，读取 `libraryfolders.vdf` 和 `appmanifest_*.acf`，扫描各本机盘符下的 `steamapps/music` 专辑文件夹。仅购买但未下载的专辑、网络共享和安装在游戏目录里的旧式 DLC 不在扫描范围内。旧式 DLC 可用 Rhine 内置的本地音乐功能单独导入。

**为什么本地音频也需要普通模式？**

Rhine 把第三方插件视为在线音源。插件在首次播放时启动仅监听本机 `127.0.0.1` 随机端口的服务，用随机临时地址和 HTTP Range 提供音频，支持拖动进度条。强制离线模式可能会拦截此类请求。服务随插件进程退出，无需额外安装。播放器自身的音频缓存设置仍生效。

**哪些数据会联网？**

音频在本机读取。插件无需 Steam 账号凭据，不向外发送音频文件或文件路径。显示封面时，Rhine 会按对应的 AppID 向 Steam 图片域名 `shared.fastly.steamstatic.com` 请求商店图片。未联网、图片失效或没有匹配的 AppID 时，封面可能为空。

**为什么聚合搜索里同一首有两个结果？**

如果之前用「本地音乐」导入过 Steam 文件夹，两个来源可能同时命中。切到「Steam 原声带」单独搜索即可。

# 版本说明

## v1.0.0 · Steam 原声带

首个 Windows 版本。通过 Rhine 的插件管理导入 `Steam-OST-1.0.0.rhineplugin`，启用后切换到「Steam 原声带」，在「发现」浏览已下载专辑。

- 自动发现本机多个 Steam 库，按专辑和曲目浏览。
- 支持曲名、艺术家、专辑名和原声带 AppID 搜索。
- 同名多格式音频优先选取 FLAC 和 WAV，保留不同盘号下的曲目。
- 通过本机音频服务播放，支持分段读取和进度跳转。

### 兼容性与限制

已在 Rhine Music Database v2.1.0 的 Windows 插件环境完成包校验、初始化、曲库查询、音频分段读取，以及 MP3、WAV 和 FLAC 的 FFmpeg 读取与跳转抽测。图形界面、联网封面和实际扬声器输出尚未验证。

仅扫描 Steam 已下载到 `steamapps/music` 的专辑。暂不支持游戏目录内的旧式 DLC。请使用 Rhine 普通模式。封面由播放器从 Steam 图片服务加载。

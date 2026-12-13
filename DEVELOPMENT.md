# 开发与测试

插件只依赖 Node.js 内置模块。开发时建议使用 Windows 和 Node.js 24 或 26。集成测试另需 Python 3.10 或更新版本、Windows 版 Rhine v2.1.0 以及至少一张已下载的 Steam 原声带。

## 目录

| 文件 | 职责 |
| --- | --- |
| `steam-ost/manifest.json` | 来源信息、宿主兼容范围、文件摘要和媒体策略 |
| `steam-ost/plugin.cjs` | 实现搜索、分页、专辑详情和播放等插件接口 |
| `steam-ost/library.cjs` | 发现 Steam 库，整理专辑和曲目并去重 |
| `steam-ost/tags.cjs` | 读取 ID3、FLAC、WAV 元数据 |
| `steam-ost/stream.cjs` | 仅面向本机的 HTTP 音频服务和 Range 处理 |

## 测试和构建

在仓库根目录运行以下 PowerShell 命令。构建使用 [Rhine v2.1.0](https://github.com/Rhine-Music-Database/Rhine-Music-Database/tree/v2.1.0) 自带的打包模块，无需编译 Qt 客户端。

```powershell
node --test test.cjs
git clone --depth 1 --branch v2.1.0 --filter=blob:none --sparse https://github.com/Rhine-Music-Database/Rhine-Music-Database.git .inspect/rmd
git -C .inspect/rmd sparse-checkout set MusicBridge/core MusicBridge/plugins
node build.cjs
Get-FileHash .\dist\Steam-OST-1.0.0.rhineplugin -Algorithm SHA256
```

如果已有官方源码，在 `node build.cjs` 后附上源码根目录即可跳过克隆。构建脚本更新 manifest 中各文件的大小和 SHA-256，调用官方 `packPlugin` 并回读校验。首次构建后可以对照根目录的 `SHA256SUMS.txt`。修改源文件或换行符都会改变摘要。

## 集成测试

将下方示例路径替换成包含 `resources/MusicBridge` 和 FFmpeg 63 动态库的播放器安装目录。先执行上面的构建步骤。

```powershell
python verify.py "D:\Apps\RhineMusicDatabase"
```

脚本在临时目录加载构建产物，使用播放器随附的 Node 和 worker 检查插件注册与实际曲库查询，逐首读取前 16 字节，并抽测发现页首批专辑第一首的音频流和进度跳转。测试不写入正式插件目录，也不会通过扬声器播放声音。若提交问题反馈，请先移除日志中的本机路径、曲库信息和临时播放地址。

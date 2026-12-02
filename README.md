# wndfz · 温暖的房子

浏览器版电影式点云交互。仓库根目录包含网站入口和运行资源，可由静态 HTTP 服务直接提供。

Cloudflare Pages 可使用 Git 集成连接本仓库，生产分支设为 `main`，框架选 None，构建命令留空，输出目录设为 `.`。项目名优先使用 `wndfz`。是否获得 `wndfz.pages.dev` 由 Cloudflare 创建项目时确认。

两份 GLB 分成不超过 20 MiB 的文件。浏览器依据 `scene-assets/model-parts.json` 在内存中按原顺序拼回模型。

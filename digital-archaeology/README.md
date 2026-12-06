# 数字考古学 · Digital Archaeology

2187 年，一台封存多年的雾岬站私人电脑被重新启动。查看 16 份虚构档案，解决 3 道相连的谜题，再用收集到的证据作出归档决定。设计体验时长约 10–20 分钟，含两个结局。

[在线试玩](https://inspector-ran.github.io/Funny-Project/digital-archaeology/)

## 运行

下载本目录并打开 index.html 即可试玩。若浏览器限制本地文件存档，可从本目录运行 `python3 -m http.server 8080`，然后打开 `http://localhost:8080/`。游戏由静态 HTML、CSS、JavaScript 和随附图片组成，无需第三方 API、账号或构建工具。

## 代码结构

| 文件 | 职责 |
| --- | --- |
| story.js | 虚构目录、档案内容和故事数据 |
| state.js | 前置条件、解锁状态、结局及浏览器存档 |
| desktop.js | 桌面、窗口、模拟终端和声音 |
| style.css | 复古界面和窄屏布局 |
| assets/ | 游戏壁纸和像素图标 |

改动游戏时，将玩家运行文件同步到 Pages 分支的同名目录。站点路径使用相对资源链接。

# Funny Project

收录安卓小应用、网页游戏和交互实验。下面两个安卓应用分别安装，数据各自保存在手机上。

| 项目 | 版本 | 用途 |
| --- | --- | --- |
| [东南消息站](seu-message-station/README.md) | 1.0.5 | 汇总东南大学教务处及公开公众号通知，支持搜索、收藏、多选整理、置顶、回收站和待办。 |
| [小诗历](daily-poetry/README.md) | 1.1.0 | 离线日历每天安排一首唐诗或宋词，支持往日补读和本机收藏。633 篇排完再循环。 |

两个目录都包含源码、构建脚本和涉及的第三方许可。东南消息站首次打开时通过联网刷新获取通知，仓库不复制历史通知正文。小诗历的诗库和 [来源说明](daily-poetry/诗库来源.md) 随源码提供。

安卓构建使用 JDK 17、Android SDK Platform 35 和 Build Tools。用各项目的 `build.ps1` 并传入所需路径。签名材料应保存在仓库外；首次自行构建的安装包要使用自己的签名，覆盖已安装的版本时需沿用原签名。

小诗历「每日一句」是后续想法；会与「每日一首」分开，计划收录有明确出处的古今中外书摘。

## 毛毛雨小镇

可以捏小人、安排见面、观察居民交朋友的网页生活模拟游戏。在线试玩使用共享存档，大家打开网页就能看到同一个小镇。每个浏览器存档可以创建一个小人，并继续编辑自己的小人。

[在线试玩](https://inspector-ran.github.io/Funny-Project/) · [项目源码](little-rain-town/) · [共享版配置](little-rain-town/backend/README.md)

## 卡塞尔见习录

以卡塞尔学院为背景的《龙族》同人网页文字冒险。包含四项任务、39 章和 17 个结局，支持章节插画和浏览器本地存档。线上试玩使用原名《雨夜入学》。

[在线试玩](https://cassell-rain-night.deed.page/) · [项目源码](cassell-field-notes/)

## 数字考古学

原创复古桌面解谜短篇。打开一台在 2187 年重新启动的电脑，通过邮件、照片和旧记录追查一次失联。包含 16 份档案、3 道相连的谜题和 2 个结局，支持浏览器本地存档。

[在线试玩](https://inspector-ran.github.io/Funny-Project/digital-archaeology/) · [项目源码](digital-archaeology/)

## 不可能的房间

原创 3D 空间解谜游戏。转动视角让门框重合，切换重力沿墙壁和天花板行走。包含六个固定关卡和无尽模式，进度保存在浏览器中。

[在线试玩](https://inspector-ran.github.io/Funny-Project/impossible-room/) · [项目源码](impossible-room/)

## 从沙子到计算机

交互式数字电路实验室。从开关和小灯开始，跟做 AND 接线，再挑战半加器。工作台支持六种基本逻辑门、实时真值表、信号追踪和本地存档。

[在线体验](https://inspector-ran.github.io/Funny-Project/from-sand-to-computer/) · [项目源码](from-sand-to-computer/)

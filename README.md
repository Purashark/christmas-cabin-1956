# 🎄 Elm Street · 1956 圣诞小屋 3D 交互体验（开源复刻模板）

> [!CAUTION]
> **非商用与防倒卖严正声明（CC BY-NC-SA 4.0）**  
> 本项目**完全免费开源**，仅供个人学习研究与免费制作礼物赠予亲友。  
> **严禁任何个人或机构在闲鱼、淘宝、拼多多、小红书、抖音等任何平台出售源码、收费代改文案/照片、有偿部署或用于任何商业变现！**  
> 若你是花钱买到本项目的，请立即申请退款并举报倒卖商家。详情见 [LICENSE](./LICENSE)。

一款 1950–1960 年代复古美式电影暖调风格的 **3D 可交互圣诞小屋网页**，基于 **Vite + TypeScript + Three.js** 构建，纯静态前端、零后端、全本地同源资产（连手势识别 WASM 模型也已本地化，国内打开无需梯子）。

---

## ✨ 核心体验亮点

- **三大可切换 3D 空间**
  1. **冬夜雪街户外**：1956 红砖圣诞小屋、门廊灯笼、堆雪人与打雪仗彩蛋、圣诞雪橇空投互动、推门进入室内转场。
  2. **1956 复古圣诞客厅**：橡木壁炉动态暖火与光影、可点亮/装饰的室内主圣诞树、绕树蒸汽小火车、复古钢琴弹奏、黑胶唱片机、立体绘本、小橘猫撸猫互动、圣诞拉炮幸运签、平安夜终章长信与长图导出。
  3. **复古照相机 3D 画廊 & 水晶球手势粒子圣诞树**：展示你的专属回忆照片，支持本地离线 MediaPipe 手势识别隔空操控粒子圣诞树与星河祝福词。
- **隐藏「平安夜惊喜定制台」**：在页面中连续点击左上角 `1956` 徽章 **5 次**（或按快捷键 `Ctrl + Shift + L`），可在浏览器内实时编辑称呼、长信、弹幕与幸运签，并支持 JSON 导入/导出。
- **全端自适应优化**：自动识别桌面独显 / 轻薄本核显 / 手机端（兼容微信内置浏览器），动态调节画质、阴影、后处理与贴图内存，避免移动端闪退与黑屏。

---

## 🚀 零基础 10 分钟复刻教程（无需安装代码环境）

只要你有一个 GitHub 账号，全程在浏览器里就能改出属于自己的圣诞小屋并拿到免费在线网址！

### 第 1 步：复制本模板到你的 GitHub

1. 点击本页面右上角的绿色按钮 **`Use this template`** → **`Create a new repository`**（如果没有看到该按钮，也可以点击右上角的 **`Fork`**）。
2. 给新仓库起一个英文名字（例如 `my-christmas-cabin`）。
3. 权限选择 **`Public`**（公开，GitHub Pages 免费版需要公开仓库；如果你不想公开照片，推荐看下方「方案 B：Cloudflare Pages」配合私有仓库使用）。
4. 点击 **`Create repository`** 创建完成。

---

### 第 2 步：改成你的专属文案、称呼与终章长信

1. 在你刚创建的仓库网页中，依次点开文件：  
   `src` → `config` → **`surpriseConfig.ts`**
2. 点击文件右上角的 **铅笔图标（Edit this file）** 进入编辑模式。
3. 找到 `DEFAULT_SURPRISE_CONFIG`（文件里已有清晰中文注释），按需修改：
   - `recipientName` / `recipientPetName` / `senderName`：收信人称呼、昵称与寄信人落款
   - `galaxyWords`：水晶球粒子星河拼出的英文祝福词（建议 1~3 个短语，每条不超过 14 个字符）
   - `snowmanTaunts`：户外打雪仗击中雪人时的吐槽弹幕
   - `catQuips`：点击客厅小橘猫时的可爱台词
   - `letter`：最终平安夜终章长信的标题、正文段落、附言和落款
   - `vouchers`：12 张圣诞拉炮幸运签（也可以改成专属心愿券 / 兑换券）
4. （可选）如果想改“圣诞老人手写感谢纸条”的称呼，可打开 `src/ui/HudController.ts` 搜索 `亲爱的朋友` 修改。
5. 改完后点击右上角绿色按钮 **`Commit changes...`** 保存。

---

### 第 3 步：替换成你自己的合照 / 照片

1. 在仓库网页中依次进入：`public` → `assets` → **`photos`**。
2. 仓库默认自带 6 张示例明信片（`memory_01.jpg` ~ `memory_06.jpg`）。
3. 准备好你自己的照片（**强烈建议先将单张图片压缩到 300 KB 以内、长边约 1200px，手机端打开会快很多**）：
   - **最简单做法（只改照片不改代码）**：把你的 6 张照片改名为 `memory_01.jpg` ~ `memory_06.jpg`（其中 `01~05` 为竖图 3:4，`06` 为横图 4:3），点击页面右上角 **`Add file` → `Upload files`** 拖进去覆盖并点击 `Commit changes`。
   - **自由增减照片数量 / 修改横竖比例**：
     1. 先把所有照片上传到 `public/assets/photos/`（建议使用纯英文/数字文件名，如 `photo_01.jpg`）。
     2. 再编辑 `src/storage/PhotoStore.ts`，修改 `PRESET_PHOTO_SPECS` 列表中的文件名和 `aspect` 宽高比（竖屏 3:4 填 `0.75`，横屏 4:3 填 `1.3333`，16:9 填 `1.7778`，正方形填 `1`），保存提交即可。

> 💡 **隐私提示**：如果你把私人合照放进了 **Public 公开仓库**，任何人都能通过仓库地址看到这些照片。  
> 若希望**保护照片隐私**，建议将你自己的仓库设为 **`Private（私有）`**，然后使用下方 **方案 B（Cloudflare Pages）** 绑定私有仓库部署——别人只能通过你发出去的网址访问，无法看到你的源码和仓库文件！

---

### 第 4 步：一键生成免费在线网址（二选一）

#### 方案 A：GitHub Pages（最省事，全自动构建）

本仓库已内置 `.github/workflows/deploy.yml` 自动部署脚本：
1. 进入你仓库顶部的 **`Settings`** → 左侧栏 **`Pages`**。
2. 在 **Build and deployment → Source** 下拉菜单中，选择 **`GitHub Actions`**。
3. 点击仓库顶部的 **`Actions`** 标签页，点开 `Deploy to GitHub Pages` → 点击右侧 **`Run workflow`** 手动触发一次（以后每次你修改文案或照片提交，都会自动重新打包部署）。
4. 等待约 1~2 分钟显示绿色对勾 ✅ 后，回到 `Settings → Pages` 即可看到你的专属网址：  
   `https://<你的GitHub用户名>.github.io/<你的仓库名>/`

#### 方案 B：Cloudflare Pages（推荐！国内打开更快，且支持私有仓库保护隐私）

1. 访问 [Cloudflare Dashboard](https://dash.cloudflare.com/) 注册/登录（免费）。
2. 左侧进入 **Workers & Pages** → **`Create`** → **`Pages`** → **`Connect to Git`**。
3. 授权并选择你的 GitHub 仓库（**支持 Private 私有仓库**）。
4. 构建配置填写：
   - **Framework preset**：`Vite`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
5. 点击 **`Save and Deploy`**，等待约 1~2 分钟即可拿到永久 HTTPS 链接（如 `https://xxx.pages.dev`），直接发到微信里也能流畅打开！

---

## 💻 开发者本地运行与二次开发

环境要求：**Node.js >= 20**（推荐 Node 22 LTS）

```bash
# 1. 克隆仓库
git clone https://github.com/<你的用户名>/<你的仓库名>.git
cd <你的仓库名>

# 2. 安装依赖
npm install

# 3. 启动本地开发预览（默认 http://127.0.0.1:5173）
npm run dev

# 4. 类型检查与生产环境打包（输出到 dist/）
npm run build

# 5. 本地预览打包后的成品
npm run preview
```

---

## 📁 核心目录说明

```text
├── .github/workflows/
│   └── deploy.yml                  # GitHub Pages 自动构建部署脚本
├── public/
│   ├── assets/
│   │   ├── hdri/                   # 室外/室内环境光贴图
│   │   ├── models/                 # Draco 压缩 3D 场景与道具模型 (.glb)
│   │   ├── photos/                 # 👈 预置相册照片目录（替换这里）
│   │   ├── textures/               # 材质贴图、立体书与迎宾插画
│   │   └── video/                  # 窗外圣诞雪橇动画素材
│   ├── draco/                      # 本地 Draco 解码器
│   └── mediapipe/                  # 本地化手势识别模型与 WASM（免梯子）
├── src/
│   ├── config/surpriseConfig.ts    # 👈 称呼、弹幕、终章长信与幸运签主配置
│   ├── storage/PhotoStore.ts       # 👈 预置照片清单与本地 IndexedDB 照片存储
│   ├── core/                       # 渲染引擎、多端画质自适应、后处理与资源加载
│   ├── scene/                      # 室外雪街与室内圣诞客厅 3D 场景模块
│   ├── spaces/                     # 复古照相机画廊 & 水晶球手势粒子圣诞树空间
│   ├── effects/                    # 壁炉火焰、雪花、粒子特效
│   ├── gesture/                    # MediaPipe 手势识别控制
│   ├── audio/                      # 圣诞音乐与交互音效合成引擎
│   └── ui/                         # HUD、定制台、幸运签册、终章长信导出
├── LICENSE                         # CC BY-NC-SA 4.0 非商用开源协议
├── index.html
├── package.json
└── vite.config.ts
```

---

## ❓ 常见问题排查（FAQ）

1. **为什么我改完 `surpriseConfig.ts` 后刷新网页还是旧文案？**
   - 因为浏览器会把你之前在「惊喜定制台」里保存过的文案缓存到 `localStorage`。在定制台点击「恢复默认配置」，或清除浏览器站点缓存 / 用无痕窗口打开即可看到最新代码默认文案。
2. **手机上无法打开摄像头手势识别怎么办？**
   - 浏览器要求 **HTTPS 网址**（或 `localhost`）才允许调用摄像头。部署到 GitHub Pages / Cloudflare Pages 后会自动拥有 HTTPS；部分内置浏览器（如微信）若限制摄像头权限，可在右上角选择“在默认浏览器中打开”体验手势功能，不开启摄像头也完全支持触控交互。
3. **部署后页面打开速度偏慢？**
   - 完整 3D 场景 + 本地离线手势识别模型约 `85 MB`，首次访问需要加载资源（后续会被浏览器缓存）。建议优先使用 **Cloudflare Pages**（或腾讯云 EdgeOne Pages）托管，并确保自己替换的照片每张不超过 `300 KB`。
4. **如何临时把网页发给别人但又不想暴露照片在公开 GitHub 仓库里？**
   - 把你的 GitHub 仓库权限设为 **Private（私有）**，通过 **Cloudflare Pages** 连接私有仓库自动构建，或者本地运行 `npm run build` 后把生成的 `dist/` 文件夹直接拖拽上传到 Cloudflare Pages / EdgeOne Pages。

---

## 📜 开源协议

本项目基于 **[CC BY-NC-SA 4.0](./LICENSE)** 协议发布：
- **署名（BY）**：二次分发或基于本项目修改时，请保留原仓库链接与协议说明。
- **非商业性使用（NC）**：**严禁任何形式的商用、倒卖源码、收费代改/代部署或广告引流变现。**
- **相同方式共享（SA）**：如果你对本项目进行二次开发并公开发布，必须继续采用相同的 CC BY-NC-SA 4.0 协议。

祝你和重要的人圣诞快乐，冬夜常暖！🎄✨

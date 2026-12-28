# 拾叶 · 期末复习

安静、本地优先、可选云同步的期末复习 PWA。把 PDF、PPTX、DOCX、表格、文本或图片资料交给 AI 整理成题目、知识点总结和可导出的复习文档；在「拾叶 · 无限长桌」的蓝墨纸面桌面上整理卡片、翻卡复习。登录账号后，手机和电脑不需要连接同一个 Wi-Fi，也会同步同一份学习记录和 API 设置。

应用没有自建服务器：未登录时学习数据只保存在当前浏览器的 IndexedDB 中；登录后通过 Supabase（Auth + Postgres）保存账号数据。

## 功能

- **多格式资料导入**：PDF、PPTX、DOCX、XLSX / XLS / CSV、TXT / MD，以及 JPG / PNG / WebP / BMP 图片（Tesseract.js OCR）；也可以直接粘贴文字或讲义。导入后可预览提取出的文字。
- **AI 解析原题库**：识别已有题干、选项、答案，保留原题并补充知识点、解析、详细总结、简略总结和「重点记忆」。简略总结要求逐项说明每个选项为什么对 / 错；判断题说明原命题为什么对 / 错以及怎样改才成立；原文缺失答案时会标记「待核对」。
- **AI 按讲义出题**：按简单 / 中等 / 困难三档难度，自选题量（选择题、判断题、填空题、简答题各 0–12 道）。填空题和简答题会先总结知识点并标注「重点记忆」。
- **卡片复习**：选择题、判断题、填空题、简答题统一用卡片堆叠复习；支持单选、多选、判断、主观题自评；先选答案再翻面查看答案与解析；评价「未掌握 / 模糊 / 掌握」后自动进入下一张；支持左右滑动、键盘 `1 / 2 / 3` 评分、`Space / Enter` 查看答案；结束时可以只练本轮未掌握的题。
- **可恢复的复习会话**：每轮复习的题目顺序、当前题号和已作答结果都会保存。中途退出或关闭应用后，「今日灯下」的卡堆会显示「继续复习」以及上次停下的知识点；主动退出不会在下次打开时强行弹回，复习中直接关闭应用则下次自动回到同一张卡。
- **拾叶 · 无限长桌界面**：没有传统导航栏和页面。整张书桌横向无限延伸，顶部刻度尺就是科目索引；「今日灯下」桌面摆放今日卡堆、蓝色 25:00 专注刻度盘、笔记纸、资料夹和 AI 誊印机；索引 / 资料 / 笔记是卡片夹层，设置藏在桌边落款「拾叶 / STUDY ROOM」的 `05 设置` 印章里。手机端是单科目桌面，左右滑动换科目，双指缩远或点刻度尺右侧按钮展开整张长桌总览。长按长桌总览里的科目卡堆、刻度尺科目或今日卡堆标题，会弹出带统计的确认面板，确认后删除整个科目（至少保留一科）。
- **题库选题**：新增「题库」页，可按掌握程度（待巩固 / 新题 / 模糊 / 未掌握 / 错题 / 已掌握）、题型、知识点筛选和搜索；题目按知识点分组、可折叠，支持逐题勾选、全选当前筛选，未勾选时默认练习当前筛选结果。
- **知识点手册**：按题目自动汇总考点，也可以让 AI 根据资料生成手册；支持详细总结 / 简略总结切换、重点记忆标签、展开关联题目、编辑题目并保存，以及按知识点直接练习。
- **导出 Word / PDF**：可勾选导出范围（全部题目、选择判断、填空简答、各题型、错题、未掌握、知识点手册）和包含内容（题目、参考答案、解析、详细总结、简略总结、重点记忆），提供「填空简答 · 题目 + 答案」「错题 · 含解析」「知识点手册」快捷方案。同时勾选 Word 和 PDF 时分两步下载：先导出 `.docx`，再点一次导出 `.pdf`，避免浏览器拦截连续下载。
- **账号与跨设备同步**：用户名 + 密码注册 / 登录；同一账号的资料集、题目、复习进度、当前复习会话、知识点和 API 设置自动同步。首次登录会把本机已有的学习数据合并到账号。
- **多资料集与备份**：按课程建立多个资料集，支持重命名、切换、删除；可导出 / 导入 JSON 备份，备份不包含 API Key。
- **PWA**：可安装到桌面或手机主屏幕，自动更新 Service Worker，离线也能打开应用外壳。

## 快速开始

需要 Node.js 20 及以上（推荐 22 LTS）和 npm。

```bash
npm install
npm run dev
```

打开终端提示的本地地址（默认是 `http://localhost:5173`）。

其他命令：

```bash
npm run typecheck   # TypeScript 类型检查
npm run build       # 类型检查并生成 dist/
npm run preview     # 本地预览构建产物
```

不配置 Supabase 时应用仍可完全离线使用，只是「账号与同步」会提示云同步尚未配置。

## 配置云同步（Supabase）

账号和跨设备同步使用 Supabase 免费套餐，大约 5 分钟可以配置好。

### 1. 创建 Supabase 项目

在 [supabase.com](https://supabase.com) 注册并新建一个项目（区域选离你较近的即可）。

### 2. 建表并开启行级权限

打开 Supabase 控制台的 **SQL Editor**，新建查询，把仓库里的 [`supabase/schema.sql`](supabase/schema.sql) 全文粘贴进去并运行。脚本会创建：

- `profiles`：用户名档案
- `user_state`：每个账号的学习数据（资料集、题目、知识点、复习进度、删除墓碑）和版本号
- `user_settings`：每个账号的 AI 接口设置（含 API Key）
- Row Level Security 策略：每个登录用户只能读写自己的行
- 注册触发器：新用户注册时自动初始化上述三张表的行

### 3. 关闭邮箱确认

本项目用「用户名 + 密码」登录，内部会把用户名映射成一个不会发信的地址，因此不需要邮箱验证：

打开 **Authentication → Providers → Email**（或 **Sign In / Providers**），关闭 **Confirm email**，并确认允许新用户注册（Allow new users to sign up）。

> 如果忘记关闭，注册后会提示「云服务仍要求邮箱确认」，此时在 Supabase 删除该测试用户、关闭 Confirm email 后重新注册即可。

### 4. 填写环境变量

在 **Project Settings → API** 复制 **Project URL** 和 **anon public key**。在项目根目录复制示例文件并填入：

```bash
cp .env.example .env.local
```

```dotenv
VITE_SUPABASE_URL=https://你的项目.supabase.co
VITE_SUPABASE_ANON_KEY=你的 anon public key
```

重新运行 `npm run dev` 后，设置页就会出现登录 / 注册入口；全新设备首次打开会自动弹出登录面板（也可以选择「暂不登录，先在本机使用」）。

## 账号与同步说明

- **登录方式**：用户名 2–20 位，支持中文、字母、数字、下划线，不区分大小写；密码至少 6 位。当前版本不支持邮件找回密码，请自己妥善保存。
- **登录后**：学习数据与 API 设置会同步到 Supabase 账号。API 设置按用户选择同步（包括 API Key），保存在只有账号本人可读写的 `user_settings` 行中；请妥善保管账号密码。
- **同步时机**：登录后立即同步；本地学习数据变化后约 1 秒自动上传；切回标签页、重新联网时以及每 20 秒自动拉取。设置页可查看同步状态、手动「立即同步」。
- **合并规则**：每个资料集按 `updatedAt` 做「后写入者胜出」合并；删除资料集记录删除墓碑，防止被另一台设备重新带回来；若同一资料集在两台离线设备上同时修改，较新的整个资料集版本生效（不是逐题合并）。
- **冲突重试**：云端 `user_state.revision` 采用乐观锁，上传时如果发现其他设备刚更新过，会自动重新拉取、合并再上传，最多重试 3 次。
- **首次登录**：本机已有的资料集会合并进账号；新设备上自动生成的空「我的复习」不会覆盖账号里已有的数据。
- **退出登录**：会先尽量同步，然后清除本机缓存和 API 设置，云端记录保留；下次登录同一账号会重新拉回。网络不可用时未同步的本机修改可能丢失。
- **清空全部学习数据**：登录状态下清空后，云端账号里的学习数据也会同步清空（API 设置保留）。

## 配置 AI

第一次使用前进入「设置」，填写 API Key 并点击「保存设置」，可以先用「测试连接」检查配置。登录后这项设置会同步到账号；未登录或更换设备时也可以手动填写。

| 服务商 | API 地址（Base URL） | 默认模型 | 说明 |
| --- | --- | --- | --- |
| DeepSeek（默认） | `https://api.deepseek.com` | `deepseek-chat` | 推荐；也可以换成 `deepseek-reasoner`（更慢、费用更高） |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 可改成账号可用的任意模型 |
| 自定义 | 任意 OpenAI 兼容地址 | 自填 | 例如通义、Kimi、硅基流动或本地网关 |

请求会发送到「API 地址 + `/chat/completions`」，使用 `Authorization: Bearer <API Key>`，并优先启用 JSON 模式；如果服务端不支持 `response_format`，会自动回退到普通请求。自定义接口需要允许浏览器跨域（CORS）调用。

## 复习与题库

- **「今日灯下」卡堆**：主按钮会按状态显示「翻面核对」「继续复习」或「去资料页」；旁边可以「重新开始」或「去索引选题」。
- **「索引」层**：按知识点分组展示题目，可按掌握程度、题型、知识点和关键词组合筛选。勾选若干题后开始「自选题目」；不勾选则直接开始「筛选题目」。
- **「长桌总览」**：点顶部刻度尺右侧的按钮（或手机双指缩远）可以看到所有科目的卡堆、每科线稿符号与待复习数量，底部三个抽屉直达资料夹、题库索引和知识点笔记。
- **进度如何保存**：复习会话保存在资料集的 `reviewSession` 字段中（包含题目 ID、当前题号、每题评分结果和是否主动暂停），随 IndexedDB 保存并随账号同步，因此刷新页面、重新打开 PWA 或换设备登录后都能续上。
- **如何结束**：答完最后一张卡后显示本轮总结，可以「只练本轮未掌握的 N 题」或「返回书桌」；返回书桌后清除本轮会话，掌握程度已经写入每道题，不会丢。
- **同步粒度**：复习会话和题目掌握程度在同一个资料集里保存；如果两台设备同时复习同一个资料集，较新的资料集版本整体生效（不是逐题合并）。

## 数据与隐私

- 资料原文、题目、知识点、复习记录和资料集（未登录或离线缓存）：IndexedDB 数据库 `shiye-db`，对象仓库 `sets`。
- 删除墓碑：localStorage 键 `shiye.tombstones.v1`。
- API 设置：localStorage 键 `shiye.api.v1`（包含本机保存时间 `updatedAt`）。
- 当前资料集和总结模式：localStorage 键 `shiye.currentSet.v1`、`shiye.summaryMode.v1`。
- 登录会话：Supabase 客户端保存在 localStorage 键 `shiye.auth.v1`。
- 登录后云端数据：Supabase 表 `user_state` 和 `user_settings`，通过 Row Level Security 限制为账号本人可读写；`supabase/schema.sql` 没有给 `anon` 角色任何表权限。
- 只有点击 AI 功能时，当前资料集的资料才会发送到你配置的模型服务商；Supabase 只保存你的学习数据和接口设置，不参与 AI 请求转发。
- 「导出全部学习数据」生成的 JSON 不包含 API Key；「清空全部学习数据」会删除资料集并保留 API 设置。
- 清除浏览器网站数据会丢失本机缓存，登录账号的云端记录不受影响；重要内容仍建议定期导出备份。

## 导出说明

- **Word（`.docx`）**：由 `docx` 在浏览器本地生成，使用 `PingFang SC` 字体，标题与正文按题型分节。
- **PDF（`.pdf`）**：由 `html2canvas-pro` 把排版块渲染成画布，再用 `jsPDF` 切片写入 A4 页面；页码使用 ASCII 文本，避免额外嵌入中文字体。
- 导出知识点手册时，如果 AI 尚未生成手册，会从题目已有的知识点总结中自动聚合。
- 导出内容只包含当前资料集；资料集标题和日期会写入文件名。

## 部署到 GitHub Pages

项目使用相对路径（`base: './'`），可以部署在 `https://<用户名>.github.io/<仓库名>/` 这样的子路径下。仓库已包含 `.github/workflows/deploy.yml`：

1. 在 GitHub 新建仓库并推送代码（默认分支为 `main`）：

   ```bash
   git init
   git add .
   git commit -m "feat: 拾叶期末复习 PWA（iOS 蓝色主题与云同步）"
   git branch -M main
   git remote add origin https://github.com/<用户名>/<仓库名>.git
   git push -u origin main
   ```

2. 在 GitHub 仓库打开 **Settings → Secrets and variables → Actions → Variables**，新增两个仓库变量（Repository variables）：

   - `VITE_SUPABASE_URL`：你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY`：你的 Supabase anon public key

   anon public key 本来就是给浏览器用的公开配置，放 Variables 即可；构建工作流会把它们注入 `npm run build`。

3. 打开 **Settings → Pages**，把 **Source** 设为 **GitHub Actions**。
4. 之后每次推送到 `main`，工作流都会执行 `npm ci`、`npm run build`，并把 `dist/` 发布到 GitHub Pages。首次部署完成后，Actions 页面会给出访问地址。

如果使用自定义域名或部署到其他静态托管平台，直接上传带环境变量执行 `npm run build` 生成的 `dist/` 目录即可。

## 目录结构

```text
src/
  App.tsx                 应用状态、路由、账号同步、复习与导出装配
  components/              通用页面与弹窗（资料、知识点、设置、导出、编辑等）
    AuthSheet.tsx          用户名 + 密码登录 / 注册面板
  features/
    desk/
      TodayDesk.tsx          今日灯下桌面：今日卡堆、笔记纸、资料夹、AI 誊印机与手势
      DeskRuler.tsx          顶部科目刻度尺（切换资料集、新建、打开长桌总览）
      DeskLayerTabs.tsx      卡片夹层页签与「拾叶 / STUDY ROOM」落款、设置印章
      DeskOverview.tsx       整张长桌总览与桌下抽屉
      FocusDial.tsx          25:00 专注刻度盘与专注模式
      SubjectMark.tsx        每科线稿符号
    review/
      session.ts           复习会话纯逻辑（创建、推进、暂停、总结、水合、对账）
      Review.tsx           受控的卡片复习界面
    questions/
      filters.ts           题库筛选、计数与知识点分组纯逻辑
      QuestionBankPage.tsx 题库筛选与选题界面
  lib/
    ai.ts                  OpenAI 兼容接口调用与错误提示
    cloud.ts               Supabase 登录、学习数据与 API 设置读写
    sync.ts                资料集合并、删除墓碑与数据比较
    tasks.ts               分段解析 / 出题 / 生成知识点手册
    prompts.ts             AI 提示词
    normalize.ts           返回结果规范化与去重
    parsers.ts             PDF / Office / 表格 / 图片 OCR 解析
    exportModel.ts         导出内容组装
    exportWord.ts          Word 导出
    exportPdf.ts           PDF 导出
    storage.ts             IndexedDB / localStorage / 备份
    decks.ts               题目统计与复习队列
  styles/
    app.css                基础布局与组件结构
    ios.css                iOS 蓝色主题与响应式覆盖
    export.css             导出文档排版样式
supabase/
  schema.sql               云同步建表、RLS 策略与注册触发器
docs/
  ARCHITECTURE.md          模块职责、数据流与后续扩展指南
public/
  icons/                   PWA 图标
  favicon.svg
.env.example               Supabase 环境变量示例
```

## 已知限制

- **图片 OCR 的中文识别精度有限**：OCR 使用 Tesseract.js，首次识别会从 jsDelivr 下载 `chi_sim + eng` 模型（需要联网）。清晰印刷体英文一般可用，中文复杂排版可能出现错字，建议导入后展开「提取的文字预览」核对；对精度要求高时直接粘贴文字更可靠。
- **扫描版 PDF 不会自动 OCR**：PDF 解析只提取文本层。扫描件会提示没有提取到文字，可以把页面截图后按图片导入，或直接粘贴文字。
- **旧格式与特殊格式**：暂不支持 `.doc`、`.ppt`、`.heic`，也不解析表格公式、批注、图片内文字或加密文档；请先另存为 `.docx` / `.pptx` / JPG / PNG。
- **AI 输出并非总是准确**：题干、答案、解析和知识点由模型生成，可能存在疏漏或格式偏差；导入后可以在「知识点」中展开关联题目手动编辑。真实模型服务的返回质量取决于你使用的服务商与模型。
- **API 需要浏览器直连**：自定义服务如果未开放 CORS，或网络无法访问服务商，前端会提示连接失败。
- **大文件与生成数量**：资料会按长度自动分段调用 AI，分段或截断时可能提示部分内容未完成；一次生成题量越大，耗时越长，也越容易触发接口限流。
- **账号相关**：用户名账号目前没有邮箱验证和密码找回；密码由 Supabase Auth 管理。账号数据存在你配置的 Supabase 项目中，需要遵守 Supabase 免费套餐的额度和休眠策略。
- **同步粒度**：以「整个资料集」为单位做最后写入者胜出；两台离线设备同时修改或复习同一个资料集时，较新的版本整体覆盖较旧版本，不会逐题合并。同步轮询间隔约 20 秒，切回页面时会立即拉取。复习时每评价一张卡都会保存一次本机进度，切到后台时会立即尝试同步。
- **API Key 云同步**：按当前产品选择，API Key 会保存到账号的 `user_settings` 表；数据库行级权限只允许本人读写，但拥有项目 service role key 的管理员或数据库控制台仍可查看，请使用专门的低额度 Key。
- **离线状态**：离线时可以继续打开应用外壳和使用已有本地数据，改动会在重新联网后同步；离线退出登录会清除本机缓存，未同步的修改可能丢失。
- **兼容性**：需要支持 ES2022、IndexedDB、Canvas 与 Service Worker 的现代浏览器（如近两年的 iOS Safari、Android Chrome、桌面 Chrome / Edge / Safari）；PDF 导出依赖本地字体与 Canvas 渲染，低版本浏览器可能需要更新。

## 验证说明

- 账号登录、注册校验、错误密码提示、重复用户名提示、跨设备同步（资料集与题目、复习进度、当前复习会话、删除墓碑、API 设置）、退出登录与重新登录恢复，均已使用本地 mock 的 Supabase Auth / PostgREST 服务以及真实 Supabase 项目在 `localhost` 与 `127.0.0.1` 两个独立来源之间验证。
- 复习会话续练已验证：主动退出后「今日灯下」卡堆显示「继续复习」、刷新后保留当前题号、复习中刷新自动回到同一张卡、完成后清除会话并支持只练本轮未掌握题目。
- AI 流程使用本地 mock 的 OpenAI 兼容服务验证过请求协议、分段、解析、出题、知识点生成和错误提示。
- 真实 Supabase 项目需要你按上面的步骤创建并填写环境变量；真实 DeepSeek / OpenAI 接口需要填写你自己的 API Key 后使用。

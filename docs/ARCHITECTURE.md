# 拾页架构说明

这份文档说明各模块的职责边界，方便后续继续加功能而不牵一发而动全身。

## 设计原则

1. **纯逻辑与界面分离**：筛选、排序、会话推进、数据合并等规则放在纯 TypeScript 模块里，不依赖 React、DOM 或云服务；界面组件只拿数据、渲染和回调。
2. **功能按领域放在 `src/features/`**：一个功能一个目录，自己的纯逻辑、类型和界面放在一起，不跨功能直接读写对方内部状态。
3. **`App.tsx` 只做组合根**：持有当前资料集与账号状态，把页面回调接到持久化、复习会话和云同步上；不在页面组件里偷偷写数据库或请求接口。
4. **服务层集中在 `src/lib/`**：存储（IndexedDB / localStorage）、AI 调用、文件解析、导出、Supabase 和同步合并都在这里，可单独测试和替换。

## 目录与职责

```text
src/
  App.tsx                      组合根：路由、资料集操作、复习会话编排、云同步编排
  types.ts                     跨模块共享的数据结构

  features/
    review/
      session.ts               复习会话纯逻辑：创建、评分推进、暂停、总结、对账、水合
      Review.tsx               受控的卡片复习界面：接收 session/questions/回调
    questions/
      filters.ts               题库筛选纯逻辑：掌握程度/题型/知识点/搜索、计数、分组
      QuestionBankPage.tsx     题库页面：筛选、勾选、折叠分组、开始复习

  components/                  通用页面与弹窗（资料、知识点、设置、导出、编辑等）
    HomePage.tsx               首页展示：进度、继续复习入口、快捷操作
    SettingsPage.tsx           账号、AI 设置、备份、隐私说明
    AuthSheet.tsx              登录 / 注册表单
    ...
  lib/
    cloud.ts                   Supabase 客户端、用户名映射、认证、REST 读写
    sync.ts                    资料集合并、删除墓碑、稳定比较、云端数据规范化
    storage.ts                 IndexedDB、localStorage、备份导入导出、数据水合
    decks.ts                   题目统计、客观题判定、评分更新、复习队列
    ai.ts / tasks.ts / prompts.ts / normalize.ts
    parsers.ts                 各类文件解析与 OCR
    export*.ts                 Word / PDF 导出
  styles/
    ios.css                    iOS 蓝色主题，所有新组件样式都加在这里
```

## 复习会话的数据流

```
HomePage / QuestionBankPage / KnowledgePage
        │  onStartReview(ids, title, source) / onContinueReview()
        ▼
App.startReviewWithIds / startReview
        │  createReviewSession()  →  StudySet.reviewSession
        ▼
Review（受控组件）
        │  onRate(questionId, rating, correct)
        ▼
App.handleReviewRate
        │  recordSessionResult() + applyRating()
        ▼
StudySet（IndexedDB 保存，登录后随资料集同步到 Supabase）
```

- 会话状态保存在资料集的 `reviewSession` 字段里（`questionIds / index / results / paused`），所以刷新页面、关闭应用或换设备登录后都能接着上次的题继续。
- `paused` 只表示“用户主动退出了复习界面”。应用启动时只自动恢复 `paused = false` 的进行中会话；主动离开的会话显示为首页的「继续上次复习」。
- 一轮结束并点击「返回书桌」后清除 `reviewSession`；完成后不满意本轮结果时可以直接进入“只练本轮未掌握的题目”，会创建一个新的会话（`source: 'retry'`）。
- 题目被删除时，`reconcileReviewSession()` 会把会话收缩到仍存在的题目，避免卡在已删除的卡片上。

### 想新增复习模式时

1. 在 `ReviewSource` 里加新的来源类型。
2. 在 `App.tsx` 写一个构造 `ids` 和 `title` 的函数，调用 `startReviewWithIds(ids, title, source)`。
3. 如需新的顺序，把排序逻辑加到 `lib/decks.ts` 或 `features/review/`，不要写进 `Review.tsx`。

### 想新增题库筛选项时

1. 在 `features/questions/filters.ts` 扩展 `QuestionFilters`、对应匹配函数和计数函数。
2. 在 `QuestionBankPage.tsx` 加控件，复用 `.bank-chip` 样式。
3. 若需要新的分组方式，新增 `groupQuestionsByXxx()` 并在页面替换调用，不修改已有筛选函数。

## 持久化与同步边界

- `StudySet.reviewSession` 是可选字段。旧数据、旧备份没有该字段时 `hydrateReviewSession()` 返回 `undefined`，完全兼容。
- Supabase 的 `user_state.data` 是 JSONB，不需要为新增字段改表；读取云端数据统一走 `hydrateSet()` 水合。
- 复习评分会同时更新题目的 `mastery / correctCount / ...` 和会话的 `results / index`，两者在同一个 `StudySet` 里一次保存，不会出现进度和掌握度不一致。
- 同步合并仍以资料集为最小粒度（后写入者胜出）；删除资料集用墓碑记录。两台设备同时复习同一资料集时，较新的资料集版本生效，包括其中的复习会话进度。

## 样式与交互约定

- 新样式统一追加到 `src/styles/ios.css`，沿用现有 CSS 变量（`--accent`、`--ink`、`--line` 等），避免在组件里写硬编码颜色。
- 有固定底部操作栏的页面不要使用带 `transform` 的入场动画（祖先的 transform 会成为 `position: fixed` 的包含块）；题库页面已显式关闭页面入场动画。
- 移动端底部固定栏要避开底部导航：`bottom: calc(61px + env(safe-area-inset-bottom, 0px))`；桌面端侧栏宽度为 `260px`。

## 云同步模块速查

- 登录：`lib/cloud.ts` 中 `signUpWithUsername / signInWithUsername / getSessionUser / signOutCloud`。
- 用户名映射：内部把规范化用户名哈希成 `u_<hash>@user.shiye.app` 作为 Supabase Auth 的邮箱标识，用户界面上只出现用户名。
- 数据读取：`fetchCloudState / pushCloudState` 带 `revision` 乐观锁，冲突时 `App.syncNow` 重新拉取合并（最多 3 次）。
- API 设置：`fetchCloudSettings / pushCloudSettings`，按 `updatedAt` 做后写入者胜出。
- 构建配置：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`；建表与 RLS 在 `supabase/schema.sql`。

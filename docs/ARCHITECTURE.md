# 拾叶架构说明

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
    desk/                       「拾叶 · 无限长桌」界面外壳
      TodayDesk.tsx             今日灯下桌面：今日卡堆、笔记纸、资料夹、AI 誊印机、触屏手势
      DeskRuler.tsx             顶部科目刻度尺：切换资料集、新建、打开总览
      DeskLayerTabs.tsx         卡片夹层（今日卡 / 索引 / 资料 / 笔记）与落款、设置印章
      DeskOverview.tsx          缩远后的整张长桌与桌下抽屉
      FocusDial.tsx             25:00 专注刻度盘与专注遮罩（状态提升到 App，切层不中断）
      SubjectMark.tsx           按科目名称生成的线稿符号
      LongPressButton.tsx       指针长按手势（触屏/鼠标）+ 按压提示，位移或取消指针会中止
      DeleteSetSheet.tsx        长按删除科目的确认面板（题目/资料/笔记统计与不可恢复提示）
    review/
      session.ts               复习会话纯逻辑：创建、评分推进、暂停、总结、对账、水合
      Review.tsx               受控的卡片复习界面：接收 session/questions/回调
    questions/
      filters.ts               题库筛选纯逻辑：掌握程度/题型/知识点/搜索、计数、分组
      QuestionBankPage.tsx     题库页面：筛选、勾选、折叠分组、开始复习

  components/                  通用页面与弹窗（资料、知识点、设置、导出、编辑等）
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
    app.css / ios.css          基础布局与旧版 iOS 蓝色主题（保留被复用页面依赖的类名）
    leaf.css                   「拾叶 · 无限长桌」视觉系统：纸面、蓝墨、刻度尺、桌面物件、弹窗与移动端单科目桌面
```

## 复习会话的数据流

```
TodayDesk / QuestionBankPage / KnowledgePage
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
- `paused` 只表示“用户主动退出了复习界面”。应用启动时只自动恢复 `paused = false` 的进行中会话；主动离开的会话显示为「今日灯下」卡堆的「继续复习」。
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

- 「拾叶」的视觉 token（冷调纸白 `--card`、墨黑 `--ink`、钴蓝 `--accent`、宋体标题、等宽编号与时间）定义在 `src/styles/leaf.css`，它在 `main.tsx` 中最后加载，覆盖旧主题；新组件样式继续加在这里，沿用 CSS 变量，避免硬编码颜色。
- 旧页面（题库、资料、知识点、设置、复习和各类弹窗）仍复用 `app.css` / `ios.css` 的类名与结构，只通过 `leaf.css` 换肤；修改这些页面的结构时同时检查 `leaf.css` 里的对应覆盖规则。
- 有固定底部操作栏的页面不要使用带 `transform` 的入场动画（祖先的 transform 会成为 `position: fixed` 的包含块）；题库页面已显式关闭页面入场动画；在长桌上它被重排为页面内的纸张操作条。
- 桌面端没有侧栏：内容顶部让出 `46px` 刻度尺（`--desk-ruler-h`），左下是卡片夹层，右下是落款与设置印章；移动端底部是纸张式夹层条（约 46px 高，距底部 8px + 安全区），提示文字在 `calc(60px + env(safe-area-inset-bottom, 0px))` 之上。今日桌面在移动端会压缩为单列卡堆 + 小型桌面物件，并支持左右滑动换科目、双指缩远打开长桌总览。
- 长桌状态（当前资料集、路由、专注计时器、总览开关、待删除科目）都在 `App.tsx` 中编排；`features/desk/*` 只接收数据和回调，不直接读写存储。科目删除入口：长桌总览的科目卡堆、顶部刻度尺科目、今日卡堆标题均使用 `LongPressButton`，触发后由 `App.requestDeleteSet` 统一校验（至少保留一科）并打开 `DeleteSetSheet`，确认后走原有 `deleteSet`（本地 IndexedDB、墓碑和云同步逻辑不变）。

## 云同步模块速查

- 登录：`lib/cloud.ts` 中 `signUpWithUsername / signInWithUsername / getSessionUser / signOutCloud`。
- 用户名映射：内部把规范化用户名哈希成 `u_<hash>@user.shiye.app` 作为 Supabase Auth 的邮箱标识，用户界面上只出现用户名。
- 数据读取：`fetchCloudState / pushCloudState` 带 `revision` 乐观锁，冲突时 `App.syncNow` 重新拉取合并（最多 3 次）。
- API 设置：`fetchCloudSettings / pushCloudSettings`，按 `updatedAt` 做后写入者胜出。
- 构建配置：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`；建表与 RLS 在 `supabase/schema.sql`。

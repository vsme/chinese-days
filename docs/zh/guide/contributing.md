# 贡献代码

1. Fork + Clone 项目到本地；
2. 节假日: 修改 [节假日定义](https://github.com/vsme/chinese-days/blob/main/src/holidays/generate.ts)；
3. 农历定义: 修改 [农历定义](https://github.com/vsme/chinese-days/blob/main/src/solar_lunar/constants.ts)；
4. 其他修改...；
5. 提交PR。

## 自动生成新年份

年份配置继续使用 `arrangement.y(...)` 和 `.r()`、`.w()`、`.i()`，每个节日一行。

自动化每次新增已收录最大年份的下一年。指定已有年份会直接跳过，不抓取公告、不调用 AI、不修改日期或记录。

### 跨年元旦

元旦安排按公告完整提取，先对整段假期判断调休，再按日期所属年份写入。只有公告明确涉及的上一年 12 月元旦安排可以补入已有年份。即使只有补班落在上一年，也会单独记录。已有相同记录会跳过，日期或分类冲突时停止写入。

例如，2019 年元旦公告要求 2018 年 12 月 29 日上班，12 月 30 日至 2019 年 1 月 1 日放假。程序在 2018 年配置末尾补入 `.ny().r(12, 30).to(12, 31).w(12, 29).i(12, 31)`，保留年初的元旦配置，在 2019 年配置中写入 `.ny().r(1, 1)`。

### AI 判断调休，程序校验

AI 根据官方公告提取放假区间、补班日、原文证据，并生成 `inLieu` 日期和判断理由 `basis`。程序校验通过后直接生成新年份配置和普通 PR，**不需要人工填写规则或逐项确认调休日期**。

标准天数统一复用 `src/holidays/arrangement.ts` 中已有的 `holidayDays`，由 `Arrangement.getHolidayDays(year, holiday)` 按年份读取，自动化不再维护另一份天数表。`scripts/holidays/policy.ts` 只负责将节日对应到具体法定日期：春节、端午、中秋使用项目的农历转换，清明使用节气计算，并区分春节从初一还是除夕开始。法定日期区间长度同样使用上述天数定义。

历史回归测试也支持 2024 年，按当时的[旧版办法](https://xzfg.moj.gov.cn/mobile/law/detail?LawID=6)使用春节 3 天（初一至初三）、劳动节 1 天；测试在临时副本中进行，正式流程仍然只追加新年份。

`.i()` 不包含正常周末、法定假日，以及法定假日遇周末或节日重叠产生的补假。合并假期的放假日期去重，但各节日的法定天数分别累加，避免中秋与国庆重叠时少计算一天假期权益。

**项目分类约定：** 公告没有逐日说明补假与调休的归属时，将假期内按日期排序的非周末、非法定假日日期优先用于补假，剩余日期记为 `.i()`。这是保证结果稳定的项目约定，不代表官方逐日认定。该规则与现有 2025、2026 年数据做了回归核对。

自动校验包含：

- 日期真实，符合公告年份及跨年元旦的范围限制，全年节日完整，原文摘录存在于来源公告。
- 跨年元旦的放假区间、天数和补班日须与公告原文一致。多份公告中的元旦安排有冲突时，校验失败。
- 法定假日包含在放假区间，放假与补班不冲突。
- `.i()` 位于放假区间，且不是周末、法定假日或补班日。
- 调休数量及具体日期符合标准天数、周末补假与合并假期的计算规则。
- 除上一年 12 月缺少的元旦安排外，所有已有年份的注释及代码保持不变。

校验不通过会将错误反馈给 AI，最多生成 3 轮。仍失败则退出报错且不写入新年份，不生成等待人工填写的半成品。网络错误、限流及服务端错误另有最多 3 次请求尝试。规则文件是公共政策配置，不是每年需要填写的人工清单；以后法规变化时需相应更新代码中的政策定义。

### 本地运行

```sh
npm ci
npm run auto-update -- --check-year
# 以下以 2027 年为例，在公告发布后运行：
npm run fetch -- 2027
npm run auto-update -- 2027 --source-file cache/holiday-notices-2027.json
```

调用 AI 需要 `AI_API_KEY`，可通过 `AI_API_URL`、`AI_MODEL` 覆盖服务与模型。服务需支持 Chat Completions 的严格 JSON Schema 输出及 `max_completion_tokens`。拒绝或截断的结果不会写入。

新年份尚未入库、公告与政策均未变时，会复用并重新校验已有提案的 AI 结果。也可用 `--input extraction.json` 离线验证包含 `inLieu` 和 `basis` 的 JSON，此模式不调用 AI 修复输入。完整格式见 `scripts/auto-update-holidays.ts` 的 `extractionSchema`。跨年提取使用第 3 版缓存，旧版提案会重新提取。

生成记录保存在 `data/holiday-reviews/公告年份.json`。跨年日期与当年日期共用一份记录，上一年的审核文件保持不变。PR 正文展示来源、AI 判断理由及逐日表，没有额外的调休人工确认步骤。

```sh
npm run check:scripts
npm run lint:check
npm test -- --runInBand
npm run build
```

### GitHub Actions

默认处理已收录最大年份加一（当前为 2027）；`workflow_dispatch` 的 `year` 优先于仓库变量 `HOLIDAYS_YEAR`。指定已有年份则跳过，跳过中间年份则报错。推荐清空 `HOLIDAYS_YEAR` 以自动跟随最新收录年份。

工作流串行执行，在类型检查、lint、测试和构建通过后创建或更新普通 PR；邮件仅在 PR 实际变化时发送并包含链接。保留仓库原有的 PR 合并流程，没有开启自动合并。创建 PR 的令牌需要相应权限；使用默认 `GITHUB_TOKEN` 时，仓库设置也需允许 Actions 创建 PR。

### 在 CI 回归测试已有年份

`AI Holiday Regression` 工作流会抓取指定年份的公告，在临时副本中移除该公告涉及的上一年 12 月元旦记录，调用真实 AI 重新生成，再逐日核对两个年份。目标年 12 月属于下次元旦公告的日期由下一次回归核对。出现差异时工作流会失败并上传报告，不会修改仓库数据、创建 PR 或发送邮件。

在 Actions 中手动运行该工作流，可选择 2026、2025 或 2024。向 `main` 推送自动化相关修改时，也可在最后一条提交消息中加入 `[ai-regression]`，显式触发一次 2026 年真实 API 回归；普通推送只运行离线测试。需要仓库已有的 `AI_API_KEY`、`AI_API_URL`、`AI_MODEL` Secrets。

本地可通过环境变量运行 `npm run test:ai -- 2026`。使用根目录 `.env` 时，Node.js 22 可直接加载：

```sh
node --env-file=.env -r ts-node/register scripts/test-ai-holidays.ts 2026
```

### 测试真实 PR 和邮件通知

`Send Email on Holidays Update` 提供显式的 `test_mode` 输入。手动启用时，`year` 指定已有年份（默认 2026）：先抓取公告并执行真实 AI 回归，再使用与正式流程相同的令牌、创建 PR Action 和 SMTP 配置，创建带 `[TEST]` 标记的草稿 PR 并发送测试邮件。

测试仅在 `data/holiday-e2e/运行编号.json` 中新增测试记录，不修改正式日历。测试 PR 请勿合并，验证完成后关闭。定时运行不会启用测试模式；推送相关测试脚本或本工作流时，可在最后一条提交消息加入 `[holiday-e2e]` 显式触发一次端到端测试。

## 节假日 PR 合并后自动发布 npm

正式节假日 PR 合并到 `main` 后，`Node.js Package` 工作流自动执行：

1. 校验来源为本仓库的 `auto-update-holidays-年份` 分支，且仅修改 `src/holidays/generate.ts` 并新增对应的 `data/holiday-reviews/年份.json`。
2. 按公告核对新增年份，以合并前的日历为基准确认历史数据只包含允许的跨年补充。通过后将 `package.json`、`package-lock.json` 的 patch 版本加一（例如 `1.5.9 → 1.5.10`），更新 `CHANGELOG.md`。
3. 写入 `data/holiday-releases/年份.json` 发布记录，运行类型检查、测试、构建及 npm 打包预检。
4. 使用现有 `PAT_TOKEN` 将版本提交与 `v版本号` 标签一起原子推送。推送冲突会失败，不能只推送标签或覆盖并发的 `main` 更新。
5. 标签触发同一个 `publish.yml` 的发布运行，使用 npm OIDC 认证发布；npm 成功后再创建 GitHub Release，并自动刷新 jsDelivr 缓存、部署文档网站。

合并视为审核完成信号；仅审批但尚未合并不会发布。测试 PR、未合并就关闭的 PR、其他分支和夹带其他文件修改的 PR 都不会自动升版本。测试模式不会发布 npm。

`PAT_TOKEN` 必须具有仓库内容写权限，并满足 `main` 的分支规则。使用它推送标签是为了让标签事件正常触发发布；普通 `GITHUB_TOKEN` 推送不会触发后续 push 工作流。npm 继续使用已有的可信发布配置，工作流文件名保持 `publish.yml`，运行时为 Node.js 22 与 npm 11，无需新增 npm token。

同一年、同一个 PR 重跑会读取已提交的发布记录，不会再次增加 patch。已存在的标签必须对应相同提交；已发布 npm 版本也必须具有相同的 `gitHead`，否则停止。还会阻止将 npm `latest` 指回更旧的版本。

如果标签已创建而 npm 发布失败，直接重跑失败的标签工作流；也可以手动运行 `Node.js Package` 并填写已有标签（如 `v1.5.10`）。手动推送 `v*` 标签的原有发布方式仍然保留。

发布逻辑的测试使用临时 Git 仓库，验证版本号/锁文件同步、幂等重试、标签冲突、并发推送失败，以及 npm registry 的重复版本和 `latest` 保护。CI 的 `npm pack --dry-run` 仅检查打包内容，不发布测试版本。


发布成功后，两个独立任务会分别刷新 jsDelivr 和更新文档，缓存刷新失败不会阻止文档部署。刷新范围包括无版本号与 `@latest` 的包入口、`package.json` 和所有 `dist` 文件（含各年份 JSON、ICS）；固定版本链接不需要刷新。先等待 npm 可读取确切版本（最多 10 次、间隔 30 秒），再等待 60 秒刷新 CDN；接口异常会重试，刷新后还会核对 CDN 的包版本（最多 5 次、间隔 60 秒）。持续失败会将刷新任务标记为失败，可单独重跑。

文档工作流安装本次发布的确切 npm 版本后重新构建，部署到 `chinese-days.yaavi.me`，避免沿用锁文件中的旧版本；npm 同步延迟导致安装失败时最多重试 10 次、间隔 30 秒。仍可手动运行 `Deploy GitHub Pages`，此时安装 npm `latest`。更改工作流后，需要推送到 GitHub 才会生效；修改缓存刷新或文档部署工作流并推送到 `main` 时，会自动按仓库版本补跑对应任务。也可以手动运行 `Refresh jsDelivr` 或 `Deploy GitHub Pages` 并填写已发布版本。

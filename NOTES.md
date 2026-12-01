# btc-race-24h-20261201-1800 — BTC race bot（1 分钟 bar，cbBTC/USDC）

- 奖金 $100（第 1 名 $20、2 名 $11、3 名 $7、4 名 $5、5 名 $3、6–14 名 $2、15–50 名 $1），paidPlaces 50，免费（quota 现查 can_submit=true、日剩 20/20、硬顶剩 40/40、entries_made=0）。
- 开赛 2026-12-01 18:00Z，截止 2026-12-02T18:00:00Z（12-03 02:00 CST）；race 窗 12-02 18:15Z–12-03 18:15Z（12-03 02:15–12-04 02:15 CST），1,440 根 1m bar。
- 门：dev 窗（kit 内 1,440 根冻结 24h，2026-11-30 18:00Z → 2026-12-01 18:00Z）净 PnL > 0 才参赛；race 护栏：>=1 笔成交且 MDD <= 25%（24h 赛不要求笔数，频率无压力）。起手 $1,000 USDC 纸面、只做多、每笔买 >= $100、往返成本约 26bps。
- 入口 main.ts（Node 22），协议 agent-fun/bars-replay/v1（NDJSON stdin/stdout），确定性：两次运行 action log 逐字节一致。
- 本版 dev 窗：BTC +2.66%（H1 +2.54%、H2 +0.11%），1m 波动 ~7.25bps，0 缺口，145 根 flat bar。
- 仓库：https://github.com/zuoyilove/btc-scalp-race-20261201-1800 ，公开、MIT、.makefun/owner.json wallet 12Tq77…nZqB、README 三枚 make.fun 徽章 + referral dcz81z7d。
- 构建：2026-12-02 02:1x–02:3x CST 构建子代理（只建不交：commit + push 为止）；bundle/check/submit 待主代理接手。

## 构建进度
- kit 验签：tarball https://make.fun/c/btc-race-24h-20261201-1800/kit（18,810,011 B，sha256 db88b8e6…，与 manifest bundle_sha256 对不上属正常 gzip 元数据差异），逐文件比 manifest sha256 **29/29 通过**；解压后嵌套同名目录，核验路径进内层。kit 内 RULES.txt = 站点 rules 原文 + 尾部两节（entry 运行物须在仓内、CLI 说明），无实质冲突。
- kit.json：bundle_sha256 1a7a4de7…、dataset_sha256 93c3a2c8…、harness_version harness@88a446c3… node v26.13.1、pricing_rev 7fa8fb80…。
- v1 `c86d99b`：4h v3 设计原样移植（core $587 + A 5/18 cross、B 10-bar dip、C 8/21 cross、D 20-bar dip）。grade-local（process driver，L1 reproduced）：dev **+$6.651089、179 笔、MDD 1.47%**，0 rejected；dev 门通过。模拟器预测 +$6.68/179/1.47%——校准基本逐位一致（sim 仅高估 $0.03）。
- **v2 `ec2833a`（代码版）**：弃交叉切片 A/C、core $587→$794，只留 dip 切片 B/D。grade-local：dev **+$23.666555、23 笔、MDD 1.55%**，L1 reproduced，0 rejected，action_log_sha256 96200067…。相对 v1：dev +$17.02，笔数 179→23（24h 护栏只要 ≥1 笔，无代价），MDD 1.47%→1.55%（仍远低于 25% 上限）。
- **最终提交 commit：当前 HEAD**（main.ts 自 v2 `ec2833a` 起逐位未变；每次 HEAD 变动后均以 grade-local 重测，dev **+$23.666555、23 笔、MDD 1.5545%**，action_log_sha256 96200067… 与 v2 逐位一致）。`cfe2651` 为合并远端 LICENSE 的提交（`gh repo create --license MIT` 初始提交的 LICENSE 与本地逐字节一致，`git merge --allow-unrelated-histories` 合并）；其后均为纯文档 commit。
- 仓库创建与推送：仓库 https://github.com/zuoyilove/btc-scalp-race-20261201-1800 已建（公开、MIT）；每次 commit 后均已推远端并以 `git ls-remote` 核实远端 HEAD 与本地一致。push 过程无执行风险检查标记，正常完成。

## 模拟器校准（教训，跨版通用）
- 模拟器 /tmp/btcrace24h1800/sim.py：逐位复刻 main.ts 的暖机/早返（EMA slow 未暖前不交易，core 首买 bar 17 决策、bar 18 开盘成交）、同开盘多单累积冲击、flatten 用末根收盘价。校准：v1 sim +$6.68/179/1.47% vs grade +$6.65/179/1.47%；v2 sim +$23.69/23/1.55% vs grade +$23.67/23/1.55%——笔数/MDD 逐位一致，PnL 偏差 ≤$0.03。定稿一律以 grade-local 为准，sim 只排位。
- grade-local 读的是 git HEAD 快照——先 commit 再量分（已遵守；v1/v2 均为 commit 后实测）。

## 迭代扫荡（模拟器，单变量；PnL 为 sim 值）
| 方向 | sim dev PnL | 笔数 | 结论 |
|---|---|---|---|
| v1 BASE core587 ABCD | +$6.68 | 179 | — |
| core-only $998（buy-and-hold） | +$29.77 | 1 | 参考：全仓漂移的上限，护栏 1 笔刚好过线 |
| core-only $587 | +$18.19 | 1 | 参考 |
| 弃 A（留 BCD） | +$12.41 | 95 | A 亏约 $5.7 |
| 弃 C（留 ABD） | +$12.51 | 107 | C 亏约 $5.8 |
| 弃 B | +$7.44 | 167 | B 微亏约 $0.8 |
| 弃 D | +$6.55 | 169 | D 微赚约 $0.1 |
| core690 ABC | +$8.83 | 167 | 不如直接弃交叉 |
| core794 AB | +$17.89 | 95 | 不如 BD（A 是出血口） |
| core794 B-only | +$23.44 | 13 | 接近 v2，少一个 dip 腿 |
| core690 BD | +$20.73 | 23 | core 越大 dev 越高（漂移窗） |
| dip-ladder 4×$125（无 core，11-30 版思路） | −$2.81 | 35 | 否决：本窗 dip 阶梯本身不赚钱 |
| **v2 core794 BD** | **+$23.69** | **23** | **采用（grade 实测 +$23.67/23/1.55%）** |
| core897 B | +$26.31 | 13 | 未采用：dev 多 $2.6 但只剩一条 dip 腿；dev 超过门的部分不产生 race 收益，不拿多样性换它 |
| core897 BD | +$26.26 | 17 | 同上 |
| BD down 0.15% / 0.30% | +$23.79 / +$23.85 | 35 / 3 | 未采用：±$0.2 内噪声 |
| BD TP 0.50% | +$24.14 | 23 | 未采用：+$0.45 单窗噪声，无跨窗证据 |
| BD SL 0.15% / hold 30/25 | +$23.78 / +$23.56 | 23 | 未采用：噪声 |
| 延迟 core 入场（24-bar 动量，bar 56 才买） | 约 +$2 | — | 否决：bar 56 收盘 58.33 vs bar 17 的 58.48，仅 0.26% 价差，却引入“永不触发则无仓”的新失效模式；属单窗 timing luck |
- 半窗稳健性（v2 sim）：H1 +$23.11/13 笔、H2 −$1.77/11 笔——边全部来自 H1 漂移（+2.54%），H2 平市 dip 腿小亏。结论与 4h 版一致：边来自漂移而非信号，不再调参。
- 交叉族在两个 dev 窗同向出血（本窗各约 −$5.7，4h 窗 −$1.3/−$1.5），属 1m 噪声下的 whipsaw，非单窗偶然，故整族删除而非调参。

## 官方 baseline 同机对照（process driver，grade-local）
| baseline | dev 净 PnL | 笔数 | MDD | 结论 |
|---|---|---|---|---|
| buy-and-hold | +$25.26 | 1 | 1.94% | 过 dev 门；护栏 1 笔刚好过线 |
| momentum | +$29.67 | 1 | 1.94% | 同上（bar 24 才买，躲过开局小跌） |
| ema-cross | −$107.37 | 72 | 11.43% | dev 门失败——全仓 EMA 交叉在 1m 噪声里亏光，交叉族之毒的独立证据 |
| **v2（本参赛）** | **+$23.67** | **23** | **1.55%** | **门 + 护栏双过；dev 分低于 buy-and-hold 是因为 core 只有 $794 且 dip 腿小亏——换来 23 笔与更低 MDD** |

## Grade-local 对照表（process driver，L1 reproduced）

| 版本 | core/切片 | dev 净 PnL | 笔数 | MDD |
|---|---|---|---|---|
| v1 `c86d99b` | $587 / A5/18 B C8/21 D | +$6.651089 | 179 | 1.47% |
| **v2 `ec2833a`（代码版；提交用当前 HEAD）** | **$794 / B D** | **+$23.666555** | **23** | **1.55%** |

## 待主代理
- 推送核实：已完成——远端 HEAD 即 `cfe2651`（`git ls-remote` 核实，见上节）。
- bundle（实）+ check + submit 当前 HEAD（usage 行须等本构建 run 结束才落库；正式 bundle 须由主代理跑；transcript 门注意：main.ts 由本赛会话亲手写出，未整段拷贝 4h 版文件，vendor shim 为 kit 原样复制）。
- 配额现查（任务下发时已核实，见任务正文）：can_submit=true，日剩 20/20、硬顶剩 40/40。
- 截止 2026-12-03 02:00 CST；race 窗 12-03 02:15–12-04 02:15 CST。

# 系统设计实验室维护记录

[在线画布](https://notes.yunchuan.dev/system-design-lab.html) · [案例、模型与校准](https://notes.yunchuan.dev/system-design-research.html) · [源文件](../web/playground/) · [事件连线、全部入口与从零复建](event-components.md)

## 设计目标与数据依据

让读者画出一条业务路径，先预测瓶颈，再一次改变一个参数。画布中的入口是负载发生器。连线表示一次或多次带数据的调用。数据标签用于解释，大小会影响传输与对象读写。应用只模拟选定的业务开销，浏览器不执行用户代码或 SQL。

先对 40 篇不同的工程实践、系统论文和参考架构逐篇记录原文、关键机制、类别与实验问题。清单保存在 [cases.json](../web/playground/cases.json)。按直接支持结论的角色标注，A 应用 25 篇、D 数据库 19 篇、Q 队列与事件流 16 篇、E 接入与路由 13 篇、C 缓存 8 篇、S 检索与分析 8 篇、F 流处理 6 篇、O 文件与对象 6 篇。一篇可有多个标签。另设流量源，用于改变到达方式与负载规模。样本侧重公开的大型系统，不能推断各产品的市场占比。

[计算方法](../web/playground/method.html)把访问次数、资源占用和完成条件分开。[部署模型](../web/playground/infrastructure.html)与[校准说明](../web/playground/calibration.html)记录一手资料、单位与限制条件。[选型资料](../web/playground/technology.json)为九类 38 个组件整理了 139 个不同链接，覆盖访问方式、保证、扩缩、运维、资源与选型理由。产品约束、配置示例、台架实测与教学假设在界面上分别说明。来源不支持产品间的固定速度倍数。

三类测量用途不同。SQLite 使用本仓库的操作均值。应用初始进程常驻预算 45 MiB 取自[合成订单微基准](../tests/measure_service.cjs)的[五轮记录](../web/playground/service-sample.json)，仅在主动载入样本时应用实测 CPU 和时间。[关系库对照](../web/playground/sql-samples.json)保存 ClickBench 固定提交、同一机型与日期的三条查询各三次耗时，两边共 18 个数。这组历史分析测试不用于估算线上事务耗时。

## 怎样扩展

| 要改的内容 | 原稿与约束 |
| --- | --- |
| 页面与入口 | [构建入口](../build.py)、[专题](../web/library.py)、[笔记库和实验室](../web/hubs.py)、[页面与打包](../web/playground/__init__.py)。静态页与带指纹的资源随原稿提交。 |
| 引入组件 | [model.js](../web/playground/model.js) 定义类别、技术、业务、默认值、字段范围和校验。新增资源约束要同时检查无竞争上限与 [engine.js](../web/playground/engine.js) 的逐次调度，再接入 [fields.js](../web/playground/fields.js) 与 [experiments.js](../web/playground/experiments.js)。 |
| 技术与实测 | [traits.js](../web/playground/traits.js) 定义适用范围和字段口径，[decisions.js](../web/playground/decisions.js) 负责同类替换、试跑、计费、诊断与实测换算。[selection.js](../web/playground/selection.js) 与 [calibrate.js](../web/playground/calibrate.js) 只在明确应用时修改设计。新增技术需同步更新来源、分组与构建断言。 |
| 部署与回放 | [deployment.js](../web/playground/deployment.js) 从 hosts 与节点的 on 生成候选、常驻与可启动实例。[hardware.js](../web/playground/hardware.js) 负责 CPU 调度、内存、文件、磁盘、双向网卡、复制与扩缩。[placement.js](../web/playground/placement.js)、[overview.js](../web/playground/overview.js) 和 [views.js](../web/playground/views.js) 复用同次运行的每秒记录。 |
| 案例与试验 | [activities.js](../web/playground/activities.js) 用 1 至 40 对应清单顺序。保持 `?case=NN` 和 `#case-NN` 稳定。增加新案例时同步更新篇数、覆盖统计、页面文字、断言和逐篇浏览器测试。 |
| 参数和数据保存 | 普通画布保存在 `yunchuan.design.v1`。分享例子以独立副本打开，明确选择保存才覆盖草稿。导入先完整校验再替换。旧版缺少消息返回时机字段时，按等待消费完成解释。修改格式需兼容既有文件或提供迁移。 |
| 统计与可视化 | [monitor.js](../web/playground/monitor.js)、[dialogs.js](../web/playground/dialogs.js)、[trials.js](../web/playground/trials.js)、[trace.js](../web/playground/trace.js)。要区分目标输入、实际到达、输入中成功、排空后成功、失败和未完成。追踪采样不能改变随机流。 |

## 复现实验

1. 打开[商品查询](https://notes.yunchuan.dev/system-design-lab.html?example=shop)，保留种子 42。30 秒输入，中间 8 秒从 1,200 提高到 3,600 RPS。55,409 次到达，扫描 3% 时 2,306 次失败。只增加商品服务实例，不能扩展数据库读带宽。将扫描改成 1%，相同到达下失败降到 0，P95 从约 2.60 秒降到 8.05 毫秒。
2. 将「测容量」设为每档 10 秒、3 轮，P95 不超过 100 ms，失败与截止未完成合计不超过 1%，按时成功至少 95%。种子 42、43、44 下，扫描 3% 的最高通过档为 1,242 RPS，最低未通过档为 1,245。扫描 1% 时为 4,044 和 4,050。它们是本模型在这些测试中的结果。换种子、窗口和目标都可能改变结果。
3. 在[异步订单处理](https://notes.yunchuan.dev/system-design-lab.html?example=order)里，消费者从第 10 秒到第 15 秒停机。RabbitMQ 等消费完成与入队即返回的入口 P95 分别约 3.90 秒和 11.33 ms，峰值未确认均为 2,458。提前返回只改变调用方等待的范围，后台仍可能失败。
4. 执行 [SQLite 测量脚本](../tests/measure_sqlite.py)，检查查询计划和每种耗时。历史 [样本](../web/playground/sqlite-sample.json) 单独保存。重测时保留批次分布和独立混合测试，记录软件、行数、缓存、并发和事务条件。要更新预设，分别修改样本、组件常量、校准页与测试。构建或打开网页不会启动测量。
5. 在[同输入点查](https://notes.yunchuan.dev/system-design-lab.html?example=shop&compare=mysql,postgres&trial=matched)中，10,000 次请求分别向磁盘提交 117.19 与 58.59 MiB。默认磁盘首先受 IOPS 限制，P95 均约 2.327 ms。在[三副本消息](https://notes.yunchuan.dev/system-design-lab.html?example=order&compare=kafka,rabbit&trial=matched)中，写入提交量均为 58.59 MiB，消费结束后日志和队列的剩余量不同。
6. 在[队列扩容](https://notes.yunchuan.dev/system-design-lab.html?example=queueScale&view=overview&lens=business)中，使用节点池「参数对比」把轮询从 4 秒改为 30 秒。两轮最终都确认 9,479 条，最高在途从 529 升至 8,252 条。对比 [HPA](https://notes.yunchuan.dev/system-design-lab.html?example=elastic&view=overview)，查看期望 6 与在线峰值 4 的差别。改变采样频率无法突破物理资源上限。

## 诊断提醒与独立练习

[商品查询练习](https://notes.yunchuan.dev/system-design-lab.html?example=shop&hints=off)保留测量值和操作结果，隐藏风险标记、建议与瓶颈解答。点击顶部开关即可核对当前结果。开关单独存为 `yunchuan.design.hints.v1`，不会写入导出文件、修改撤销栈或重跑实验。分享链接可用 `hints=off` 或 `hints=on` 指定打开时的模式，只有手动切换才改变浏览器偏好。

[诊断映射](../web/playground/diagnostics.js)用检查编号、组件或主机 ID 与参数键关联数据。[界面](../web/playground/hints.js)负责列出证据，定位参数，展开折叠区并移入键盘焦点。红色标记冲突、失败和未达到的目标，橙色标记需要核对的约束。标记只能指出相关设置。一次改一项，再用相同流量和种子对照。非法输入、无法部署与不能启动模拟的结构错误在练习时仍要解释。

| 交叉复核发现 | 修正与复测 |
| --- | --- |
| 整组资源峰值掩盖单机差异，运行失败也可能覆盖另一台的启动失败 | 区分主机、容器与实例。记录被拒申请量，和已使用峰值分开显示。用同名主机、启动缺 30 MiB 与另一主机运行中耗尽内存的组合核对跳转。 |
| 资源不足时难以知道该调哪一项 | [HPA 实验](https://notes.yunchuan.dev/system-design-lab.html?example=elastic&view=deploy&hints=on)的 2 台双核主机按每个 Pod 1 核可放 4 个，上限设为 6。检查 CPU 字段有标记，内存未误标。每台调至 4 核后这一项消失。 |
| 纯写负载误判读取目标，极近的预算比较可能两边看似相同 | 分别检查读写样本，没执行的操作只列待验证说明。比较时按差值增加有效位数，成本只关联实际计价来源。 |
| 关闭提醒后测容量依赖隐藏的解释表，小屏的错误提示可能遮挡输入框 | 容量计算独立于解答表。桌面及两种手机宽度逐档复测 3 轮，每轮 2 秒。两种模式下最高通过 1,109 RPS，最低未通过 1,111 RPS。检查 320 像素下表单焦点与横屏滚动。 |

[诊断测试](../tests/diagnostics.test.cjs)覆盖静态配置、运行结果和定位地址。[界面验收](../tests/hints_browser.py)覆盖字段跳转、技术对比、部署预检、模拟报告、练习模式、关闭本地存储和键盘触屏操作。

## 双卷案例的三档工作流

在[双卷目录](https://blog.bytebytego.com/p/system-design-interview-books-volume)核对 29 章，沿用[章节表](../web/playground/syllabus.json)原题号。卷一第 1 章是扩容练习，第 2、3、16 章保留方法、估算与复盘入口。两卷 25 道架构设计题、扩容练习和 5 道配套题共 31 题。按章复查哪些目标在单链路中无法观察，在[案例讲解](../web/playground/architecture-reading.json)记录原图的局限、关键路径、可证伪条件、口述追问和示范回答。77 个来源条目对应 72 个不同链接。依据是公开章节目录、组件文档和生产实践，示例图与数字由本站设计。

### 维护一个案例

1. [蓝图](../web/playground/architecture.js)按稳定题号、档位和决策生成场景。11 个 system-*.js 模块复用 38 种技术，定义了 237 个题内业务职责、106 条输入工作流、95 个决策和 64 个单条件实验。职责和输入按每题最高档计数，复用的技术可以多次出现。添加题目时同时填写参数解释、可见档位、示例 A/B、按档出现的交付义务、必须遵守的因果关系与可推翻的反例。
2. [模拟器](../web/playground/engine.js)共用事件时钟，区分跟随流量曲线、均匀周期、定时触发与由业务结果触发的入口。[交付记录](../web/playground/receipts.js)同时追踪每笔输入和一次写入覆盖的批次成员。检查全部要求的结果到齐、按序派发、载荷和去重，用每轮最慢完整交付或一笔异常交付解释时间线。所有成绩使用全量计数。
3. [评审](../web/playground/architecture-review.js)固定输入，使用种子 37、73、109 分别运行常态、高峰、故障三轮，按同一规则对比作答和两张参考图。单位成本只在满足业务承诺后得分。减配探测每次只少一个实例。公式、反例的适用范围与没有模拟的部分见[公开说明](../web/playground/architecture-method.html)。
4. [画布与对照](../web/playground/architecture-ui.js)和[练习与评审](../web/playground/architecture-practice.js)使用同一份定义。链接用 `?example=study-metrics&tier=2&plan=b` 或 `?interview=metrics&tier=3`。档位为 1、2、3，默认 2。0 仅给旧练习使用。旧 JSON、题号、草稿与最佳作答不能被新进度占用。

### 审校问题与复测

| 首次检查发现的问题 | 实现与复测 |
| --- | --- |
| 单条采集链会把规则状态当成已通知 | [监控模型](../web/playground/system-monitoring.js)把采样、仪表盘、规则、通知、归档与独立探针分开。按进阶默认图复测第 4 秒服务故障和故障轮第 20 秒采集器干扰。标签组合升至 5 组时每区 402 GiB，写入被拦截。增加为 20 区后每区 201 GiB，三轮恢复。核对每千目标分钟资源点，避免加密采样虚降单位成本。 |
| 有调用计数也可能先记账再核验，先存片再编码 | 收据核对前一步完成和后一步发出的时间。图片生成、交易所、酒店、归档等反向改线会失败。视频用每次转码各自的分支凭证，正常并行不需要等其他档位。支付收件箱用全部交付核对确认时机。 |
| 汇总窗口可能挂空，下游绕开窗口逐条写 | [流处理](../web/playground/system-streams.js)按入口统计物理写入，重算流另计。输出次数、来源与批次需要一致。容量探测同样拒绝绕过逐条交付的配置，并继续探测起步流量太小而无法成批的方案。 |
| 修改校准值可以逃避预算，混部故障忽略了同机实例 | 评审显示校准下限与原始配置之差。16 个预订实例将 CPU 占比调至零，单位成本仍与原来相同。挑战故障让同机在线实例一起退出，未启动的扩容预留不计入受影响数量。 |
| 反例与运行配置给出了矛盾结论 | 排行榜同时核对实际可读名次、集合大小和合并上限。交易所按同一优先级执行和重放。聊天分开显示已见最大序号和连续接收位置。技术替换显示无法保留的职责与连线操作。 |
| 小屏看不清图，移动连线后丢失键盘焦点，副本可能覆盖原作答 | 逐流聚焦，另设触屏和键盘可用的连接表。改序与断开后保留焦点。复测 320 像素宽度手接 15 条线、撤销、提醒、独立试算、切档、刷新与复盘导出。 |

用[数值回归](../tests/architecture.test.cjs)检查 31 题 × 3 档 × 2 图 × 3 轮以及反例。单变量覆盖全部适用档位和两套图，共 352 组。用[浏览器验收](../tests/architecture_browser.py)从导读进入各题，检查 93 个档位组合及从空图接线到评审的路径。另跑原有题库、组件笔记、部署与提醒回归。

## 系统设计面试练习

### 原单链路练习

[单链路题库](https://notes.yunchuan.dev/system-design-lab.html?interview=library&tier=0)最初提供十个场景，后扩展到 31 题。下文保留原单链路口径，新的三档模型见上一节。[题干与追问](../web/playground/interview-prompts.json)和[流量、专项估算与参考图](../web/playground/interviews.js)按稳定题号关联。题目改编自常见题型和公开的工程实践。用户量、操作耗时下限、测试目标、故障时长与资源权重均为教学设定。

### 为什么这样评审

[Atlassian 工程面试指南](https://www.atlassian.com/company/careers/resources/interviewing/engineering)和[微软技术面试指南](https://careers.microsoft.com/v2/global/en/hiring-tips/technical-interviewing.html)强调澄清问题、方案选择、沟通和验证。练习先给业务场景，再由读者选择问题。估算使用每日输入、峰均比和单次数据量，各题另有一个容量或可靠性问题。口述环节要说明接口、数据归属、取舍、故障和验证方法。自评与自动验收分别记录，避免拿关键词匹配冒充面试评价。

[Google SRE 的服务目标方法](https://sre.google/workbook/implementing-slos/)帮助定义哪些请求算作完成。[AWS 单位成本建议](https://docs.aws.amazon.com/wellarchitected/latest/framework/cost02-bp02.html)把资源支出与业务产出相联。[评审实现](../web/playground/assessment.js)按以下顺序处理。

1. 在正权重路径上核对入口、交付点、业务、调用次数、缓存能否短路、同步与异步确认位置。串行和并行分支都需全部完成，按权重分流则每条可能路径都须满足要求。支付校验还要逐台检查单机失效后是否存在不可用的必经路径。
2. 固定日常 6 秒、高峰 6 秒、高峰带扰动 9 秒，每组用种子 42、43 各测一轮。每秒总量固定，秒内时刻随机，最多另等 5 秒。普通画布的流量、故障、目标和价格不能改变正式验收。报告保留两轮原数和每项较差值。
3. 六轮各自检查入口成功率、P95、按时率、输入期内平均成功吞吐及按期完整交付。异步还查后台完成比例、交付 P95 和到期未确认数。每笔输入一份回执，按所需输出结算，允许题设缓存代替相应回源。已经报告完成却缺少指定输出或重复交付会阻止通过。后台重试耗尽计入交付失败，未完成不能从分母中去掉。
4. 资源点按主机、托管服务、弹性实例、有效并发、排队容量、链路带宽与传输量累计。共享主机只计一次。六轮总点数乘 1,000，除以六轮按期完整交付的总笔数。把固定权重和公式放在题目与报告内，便于复算。两套参考方案都接受相同验收。性能通过后最多复测三种单项减配，只有六轮性能仍达标且节约超过 0.5% 才建议应用，是否满足预算另列。这个搜索没有全局最优保证。

| 题目 | 比较的决策 | 工程背景 |
| --- | --- | --- |
| [短链跳转](https://notes.yunchuan.dev/system-design-lab.html?interview=short&tier=0) | 直接查库和增加一层热点缓存 | [AWS 短链服务](https://aws.amazon.com/blogs/compute/building-a-serverless-url-shortener-app-without-lambda-part-1/) |
| [视频分片分发](https://notes.yunchuan.dev/system-design-lab.html?interview=video&tier=0) | 边缘分发和网关直接回源 | [CloudFront 视频点播](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/on-demand-streaming-video.html) |
| [搜索联想](https://notes.yunchuan.dev/system-design-lab.html?interview=suggest&tier=0) | 缓存热词和扩大文本检索并发 | [Elasticsearch 前缀检索](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/search-as-you-type) |
| [商品详情聚合](https://notes.yunchuan.dev/system-design-lab.html?interview=product&tier=0) | 并行取齐和串行短路 | [Redis 缓存新鲜度](https://redis.io/docs/latest/develop/use-cases/cache-aside/) |
| [异步订单通知](https://notes.yunchuan.dev/system-design-lab.html?interview=notify&tier=0) | RabbitMQ 和托管队列 | [Amazon 队列积压](https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/) |
| [首页信息流](https://notes.yunchuan.dev/system-design-lab.html?interview=feed&tier=0) | 预制候选和向量检索 | [Meta 候选与排序](https://engineering.fb.com/2021/01/26/ml-applications/news-feed-ranking/) |
| [在线群聊](https://notes.yunchuan.dev/system-design-lab.html?interview=chat&tier=0) | 并行扇出和持久化后再推送 | [Slack 实时消息](https://slack.engineering/real-time-messaging/) |
| [图片上传与缩略图](https://notes.yunchuan.dev/system-design-lab.html?interview=image&tier=0) | 托管和自建转码任务队列 | [AWS 缩略图流水线](https://docs.aws.amazon.com/lambda/latest/dg/with-s3-tutorial.html) |
| [支付回执入账](https://notes.yunchuan.dev/system-design-lab.html?interview=payment&tier=0) | 多实例与感知健康状态的分流层 | [Stripe Webhook](https://docs.stripe.com/webhooks) |
| [广告点击归档](https://notes.yunchuan.dev/system-design-lab.html?interview=clicks&tier=0) | 逐条处理与短窗口处理 | [Delivery Hero 广告计量](https://aws.amazon.com/blogs/big-data/how-delivery-hero-rebuilt-real-time-ad-measurement-with-apache-flink/) |

### 本轮交叉检查与复测

- 在[引擎](../web/playground/engine.js)和[评审](../web/playground/assessment.js)中，按笔识别群聊整组重试引起的重复推送。检查商品、群聊共同入口，阻止重复支付、缓存绕过库存与流处理静默丢弃输入。20 套参考图各通过六轮和预算检查。
- 在[静态分析](../web/playground/model.js)和引擎中保留逐条大小继承。短链首跳 64 KiB，次跳 100 Mbps 时高峰只有 190.5 RPS。信息流候选合并等权 1 与 64 KiB 请求，逐条最低 16 KiB，平均为 40 KiB。Redis 和 Lambda 的无效并发设置不再多收资源点。
- 在[题库与本地草稿](../web/playground/interview.js)和[导入](../web/playground/dialogs.js)中分开管理作答、参考副本、普通草稿和撤销历史。其他标签页更新时保留本页独立副本，延迟读取的文件不能跨画布导入。在[结果面板](../web/playground/monitor.js)合并重复的自动预览调度，避免快速撤销后中断评审。
- 检查键盘焦点、手机连线与窄屏导航。320 × 626 下短链起始图缩放 95%，触控范围约 42 × 38 像素。默认网关并发 16 时每千次 30.64 点，改为 2 后降至 15.49 点，两者六轮性能均通过，只有后者满足 28 点预算。完整复现见[数值测试](../tests/interview.test.cjs)和[浏览器测试](../tests/interview_browser.py)。

每道题使用独立的浏览器存储键。参考副本中的架构修改不计为作答，估算与笔记按题共享。正式验收和局部减配均使用本地模拟。业务字段、查询结果、实际收件人、真实数据的去重与一致性、长时故障和云账单都还需要其他验证。

## 两卷案例、选型和独立笔记

按 Alex Xu [卷一与卷二的目录](https://blog.bytebytego.com/p/system-design-interview-books-volume)登记[逐章导读](../web/playground/syllabus.json)。卷一 4 至 15 章和卷二 13 章共 25 个设计案例。另给卷一第 1 章的扩容题和 5 道配套题提供可运行的图，估算、面试框架和延伸阅读三个章节指向实际练习或原始工程资料。题目只取一条可审核的路径，完整系统的扩展与验证留在导读和复盘中，避免把模拟结论外推到实际交易。

| 维护对象 | 文件与验证 |
| --- | --- |
| 面试题 | 保留原十题的题号和存储键。[新题](../web/playground/course.js)增加 21 题，[工作负载与参考方案](../web/playground/workshop.js)和[评审](../web/playground/assessment.js)检查同一交付口径。[讲题材料](../web/playground/interview-prompts.json)写明范围、追问、替代路径和回答要点。`?example=study-hotel` 与 `?interview=hotel` 分别用于看示例和作答。 |
| 同类选型 | [配对题](../web/playground/pairings.json)按无序对覆盖 76 种组合，左右互换使用同一取舍。六个面板在[选型](../web/playground/selection.js)和[学习路径](../web/playground/study.js)中生成。性能表沿用总览的三个入口目标，统计当前节点自己的工作和发出的调用。关闭提醒时保留原始数字。 |
| 独立文章 | [原稿](../architecture/)和[构建器](../web/architecture.py)共用标题与选型摘要。正文中的 316 个不同外部链接包含标准、文档、工程案例和 49 条候选人自述链接。对比页按[索引](../web/playground/interview-evidence.json)选其中一条，逐篇区分面试要求、候选人选择和相似问题。引用来自公开发帖者，不代表雇主确认。 |
| 实验 | [笔记实验](../web/playground/note-examples.js)定义每篇的设计、改变条件的按钮和计量指标。用 `?experiment=flink` 打开完整副本。笔记中的对比链接也携带实验键，避免把读者草稿的流量当成文中的条件。 |

### 交叉审校与复现

- 在[模拟器](../web/playground/engine.js)按请求跟踪支付渠道调用。账本失败后重试整条链使 300 笔回执触发 304 次渠道调用，评审会拦截这条路径。对象题允许在独立纠删组中选一路，检查并行多写与重复发布。
- 在[静态分析](../web/playground/model.js)区分逐条输入与按实例窗口写出计数。[同类替换](../web/playground/decisions.js)为 Flink 和 Spark 保留窗口长度和输出方式。评审同时核对覆盖输入和汇总写入次数，重试落到新窗口也可能多写。
- 共享下游时曾误把其他上游的请求加到实验结果。改为读取当前连线计数，额外接入生产者后 Memcached 和 Flink 分别仍为 105 和 51 次。替换边端点、主机或分片方式后，失去前提的实验禁止自动修改原设置。
- [PostGIS 与 OSRM 的对比](../web/playground/pairings.json)补上网格内前十名全在圆外与不同乘客不能共用全城接驾排名的反例。复核并修正 SQS 可见性超时上限、ClickHouse 金额求和以及 Elasticsearch 的 65 个截止未完成请求。区分 MySQL 面试当场的幂等问题与事后给出的索引建议。
- [浏览器验收](../tests/study_browser.py)按示例进入同题并退出，检查草稿与进度互不覆盖。320 × 626 下默认收起结果，酒店示例初始缩放由 44% 回到 91%。键盘切换实验和还原后焦点保留。直接从文章发起试跑时，[初始化](../web/playground/app.js)让对比先用模拟线程，关窗后恢复画布自动模拟。
- [数值回归](../tests/study.test.cjs)覆盖所有笔记的两轮指标、导入导出、技术替换与试跑口径。[题库回归](../tests/interview.test.cjs)检查 31 题的 62 套参考设计、故障和绕过约束的反例。练习预算是题目给定的教学上限，参考方案并非全局最优证明。

## 第一次接触组件时怎样读

[六条路线](../web/reading_paths.py)覆盖 38 篇笔记。读者可沿一条路线前进，也能在原来的九个分类里查找组件。每篇开头选一个具体的业务对象，走一遍成功流程，再讨论替代做法、资源和故障。正文中的交叉链接解释两项技术是互补还是替代。自拟的 76 道口述题与来源分开，展开答案不写入章节或面试题库的进度。

| 审校发现 | 修改与复测 |
| --- | --- |
| 标题默认读者知道术语，第一屏直接谈异常 | [原稿](../architecture/)先交代组件用途，给 38 个例子写出 166 步操作。内容审校逐篇复读，补齐事件 E7 的设备代号、排行榜初始成员、ClickHouse 金额转换、独立作答所需的流量和时间条件。 |
| 确认、积压、持久化有时被混为一谈 | 补上 Pub/Sub 过期、SQLite 断电、MinIO 降级写入、限流器同时分配速率和突发容量的反例。按产品文档核对，区别本地进程退出、主机断电与磁盘损毁。 |
| 手动建图与链接内的随机样本不同，导致读者无法复算 | 用[预设结果](../web/playground/note-results.json)展示可折叠的两轮预测。对照 [Node 回归](../tests/study.test.cjs)与浏览器的运行结果。Redis 的数据库调用为 1,918 和 9,753 次，Memcached 为 105 和 1,200 次，CDN 为 3,935 和 13,810 次。 |
| 两个相邻标题重复提示面试，窄屏看不出右侧还有表格内容 | [构建器](../web/architecture.py)合并 16 个标题，保留旧版全部 266 个章节定位。[阅读脚本](../web/site.js)检测表格实际宽度，补上列数、滚动提示和键盘焦点。[浏览器复测](../tests/study_browser.py)覆盖六条路线、下一篇、返回、答案、自测深链接、搜索、横滑表格及关闭脚本的阅读。 |

## 审核与回归

| 发现的问题 | 修复和核对方式 |
| --- | --- |
| Windows 路径与换行可能破坏链接或资源指纹 | 构建链接使用正斜杠，生成资源保持 LF。以 Pandoc 3.2 构建，静态检查校验资源内容指纹、内部链接、书签、题号与原有进度键。 |
| 零权重分支、极小流量源、停机中的窗口与确认可能误计 | 对每秒总量做一次分配，保留小流量源的余数。故障时取消受影响的工作，内存窗口与已入队消息分开处理。逐秒核对入口与消息守恒。 |
| 热点判定会改变操作类型的后续抽样 | SQL 操作、热点、处理抖动各用独立随机流。扫描与写入分别占抽样区间的两端。单槽无争用时切换热点比例，核对 P95 和扫描数不变。 |
| 入口很快成功时后台仍可能丢消息 | 单列异步队列确认、重试耗尽和未确认。容量测试对入口和后台分别检查。交叉复核的 1,000 组队列组合覆盖 38,743 个入口请求与 43,042 条后台消息，确认、耗尽和未确认之和等于入队数。 |
| 触屏操作可能穿透到画布，预览可能破坏草稿 | 检查点击、拖放、横竖屏、导入失败保留原图、案例预览与撤销。逐个打开 40 个实验，确认每次只改一项，基线与实验都有结果。 |
| 关系库耗时缺少可比条件，容易被理解为产品排名 | 选型页列原始 SQL 与数据链接。逐个复查 18 个结果的机器、时间、调优及缓存标记。相同点查用相同处理成本，按页大小与缓冲覆盖推导磁盘工作。 |
| 实测与教学占比可能混用，独立试跑未沿用目标 | 校准界面用计数器增量换算。2,000 次调用、3 秒 CPU、单次 6 ms 对应 25%。独立试跑沿用系统目标，按时成功的分母为全部发出量。 |
| 容量估算把不可启动的实例算入分母 | 放置图保留原配置，可用集合扣除启动失败与同机 Pod 启动所需的盘和句柄。异构两机仅一台够内存时从 200 回到 100 RPS，Pod 受句柄或空间限制时从 75 回到 25 RPS。 |
| 慢读提前占盘，慢链路阻塞空闲网卡 | 等待应用限速结束或复制帧到达再提交磁盘请求。网卡用不重叠的时段记录收发。限速 1 MiB/s 的对象读取与普通调用同机时，普通调用平均约 10.71 ms。将物理磁盘从 125 降至 1 MiB/s 后升至约 568 ms。 |
| 故障后重复结算或虚报资源 | 中断只撤销未用时段。网卡完成前停机记链路失败，纯传播阶段继续。副本离线立即重评确认条件。7,500 个热点写入遇到停机时，3,750 次主机中断，3,750 次副本不足，未发生栈溢出。调用方超时后下游仍计入观察期。 |
| 大规模部署和小屏难核对 | 100 个实例在三台异构主机上最多绘三层，当前在线量与部署计划分开。触摸点选与拖动走同一套规则。核对表单错误、恢复、切换视角、同图试跑、直接链接与 JSON 往返。 |

本次升级的[模型回归](../tests/deployment.test.cjs)与[浏览器验收](../tests/deployment_browser.py)和已有测试一起执行。技术交叉复核另跑了 9,300 组随机回放，覆盖 426,337 个入口请求，含 1,492 组收发两端同时停机。核对 CPU、存储、入口和消息计数。此项用于发现守恒或时序错误，不能证明真实产品的吞吐或故障概率。

按[本地验证](../README.md#本地验证)构建和测试。若使用本机安装的 Chrome，可为实验室测试设置 `LAB_CHROME`。中文 Windows 环境可设置 `PYTHONUTF8=1`。浏览器中的模拟有输入、待处理事件和调用次数上限，超出会提示调整。普通调用图必须无环，事件反馈受派生代数和次数约束，重试次数有界，不模拟真实选主、磁盘故障、网络协议栈或分布式一致性。

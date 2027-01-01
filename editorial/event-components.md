# 事件连线与案例复建

[读者操作指南](https://notes.yunchuan.dev/system-design-research.html#event-method) · [维护记录](system-design-lab.md) · [模型测试](../tests/events.test.cjs) · [浏览器测试](../tests/events_browser.py)

## 如何排查隐藏业务

逐条对照原型中的入口、时钟、请求派发、业务开销和评分。先从空白方案逐步放置，再去掉题号和角色重放。只要差异出现在请求、到达时间、队列、读写、资源或失败计数，就追到产生差异的组件或连接。评分可以读取观察记录，不应回调模拟器生成工作。

以下是 31 题挑战档 A 的入口清单。点击题名可打开对应的空白设计。70 条流跟随流量曲线，7 条有独立均匀时钟，22 个定时入口按批次启动，另外有 8 条跨流程的事件线。通知的两个渠道共享一个回执入口。表格便于审核不同的业务时钟，三档两种方案都另有测试。

| 案例 | 随流量输入 | 均匀输入 | 定时输入与周期 | 因果触发 | 设计取舍 |
| --- | --- | --- | --- | --- | --- |
| [服务监控与告警](https://notes.yunchuan.dev/system-design-lab.html?build=metrics&tier=3&plan=a) | 仪表盘 | 目标样本 | 规则时钟 5 s、归档时钟 15 s、外部探测 10 s | 规则评估 → 触发告警 | 每项指标的标签组合、采样周期、采集与存储分区、采集模式、目标消失后、持续异常 for、评估间隔、首次分组等待、路由与降噪、仪表盘查询跨度、历史查询粒度、热数据保留 |
| [支付请求与渠道确认](https://notes.yunchuan.dev/system-design-lab.html?build=charge&tier=3&plan=a) | 发起支付 | — | 对账批次 3 s | 渠道适配 → 渠道回调 | 渠道结果未知、回调归并、账本唯一约束、本地去重保留 |
| [账户转账与复式记账](https://notes.yunchuan.dev/system-design-lab.html?build=wallet&tier=3&plan=a) | 转账指令、查可用余额、转账冲正 | — | 核账时钟 3 s | — | 并发控制、分录提交、唯一键 |
| [支付回执入账](https://notes.yunchuan.dev/system-design-lab.html?build=payment&tier=3&plan=a) | 支付回执、交易查询 | — | 重放时钟 2 s | — | 回执去重键、状态冲突 |
| [单一交易对的撮合](https://notes.yunchuan.dev/system-design-lab.html?build=exchange&tier=3&plan=a) | 限价委托、撤单请求、成交查询 | — | — | 单对撮合 → 生成快照 | 同价委托优先级、快照恢复、快照间隔 |
| [抢订最后一间客房](https://notes.yunchuan.dev/system-design-lab.html?build=hotel&tier=3&plan=a) | 预订两晚、搜索可售 | — | 过期扫描 3 s | 预订编排 → 支付回调 | 扣减条件、多晚提交、过期后收到付款、预留有效期 |
| [实时游戏排行榜](https://notes.yunchuan.dev/system-design-lab.html?build=board&tier=3&plan=a) | 赛果上报、全服前十、个人名次 | — | 纠偏批次 3 s | — | 成绩更新、每个分榜候选、同分顺序 |
| [附近的营业门店](https://notes.yunchuan.dev/system-design-lab.html?build=places&tier=3&plan=a) | 附近门店、更新门店 | — | 索引核对 4 s | — | 空间复核、停业变更、每页候选、最多取页 |
| [附近好友的位置更新](https://notes.yunchuan.dev/system-design-lab.html?build=nearby&tier=3&plan=a) | 设备位置、关闭共享、重新上线 | — | — | — | 授权核验、设备时序、位置有效期 |
| [导航与到达时间矩阵](https://notes.yunchuan.dev/system-design-lab.html?build=maps&tier=3&plan=a) | 路线请求、地图显示、派单批次、行中定位 | 交通探针 | — | — | 配对策略、封路处理、重算时机 |
| [分布式队列的确认](https://notes.yunchuan.dev/system-design-lab.html?build=mq&tier=3&plan=a) | 发布事件、结果核对 | — | 进度检查 3 s | — | 提交进度、消费端去重、业务去重保留 |
| [按窗口汇总广告点击](https://notes.yunchuan.dev/system-design-lab.html?build=aggregate&tier=3&plan=a) | 广告点击、查看报表 | — | 重算时钟 3 s | — | 去重范围、账单时间、允许迟到、超窗事件 |
| [广告点击归档](https://notes.yunchuan.dev/system-design-lab.html?build=clicks&tier=3&plan=a) | 点击投递、明细查询 | — | 归档追补 3 s | — | 业务事件身份、原始分区命名 |
| [对象存储的写入路径](https://notes.yunchuan.dev/system-design-lab.html?build=objects&tier=3&plan=a) | 写入分块、读取对象 | 修复任务 | 回收时钟 3 s | — | 目录发布、回收依据 |
| [多端文件同步](https://notes.yunchuan.dev/system-design-lab.html?build=drive&tier=3&plan=a) | 版本上传、跨端拉取、删除请求 | — | 过期核对 3 s | — | 旧版本写入、游标失效、删除记录保留、传输块大小 |
| [图片上传与缩略图](https://notes.yunchuan.dev/system-design-lab.html?build=image&tier=3&plan=a) | 原图上传、预览头像 | — | 漏转复核 3 s | — | 派生文件发布、通知范围 |
| [视频上传与转码](https://notes.yunchuan.dev/system-design-lab.html?build=vod&tier=3&plan=a) | 上传原片段、首片播放 | — | 缺片核验 3 s | — | 清单发布、播放器缓存键 |
| [视频分片分发](https://notes.yunchuan.dev/system-design-lab.html?build=video&tier=3&plan=a) | 分片下载、清单读取 | 播放心跳 | — | — | 分片键、带宽下降、初始缓冲 |
| [跨域邮件投递](https://notes.yunchuan.dev/system-design-lab.html?build=mail&tier=3&plan=a) | 发送邮件、入站邮件、同步邮件 | — | 重试扫描 3 s | — | 重试粒度、正文提交后断线、邮箱游标 |
| [在线群聊](https://notes.yunchuan.dev/system-design-lab.html?build=chat&tier=3&plan=a) | 群聊消息、设备重连 | — | — | 设备推送 → 设备确认 | 同步位置、阅读与接收 |
| [异步订单通知](https://notes.yunchuan.dev/system-design-lab.html?build=notify&tier=3&plan=a) | 通知请求、用户退订 | — | — | 推送渠道 → 渠道回执、邮件渠道 → 渠道回执 | 供应商结果未知、偏好检查、消息寿命 |
| [首页信息流](https://notes.yunchuan.dev/system-design-lab.html?build=feed&tier=3&plan=a) | 作者发帖、首页刷新、撤回请求 | — | — | — | 扩散策略、可见性与分页 |
| [短链跳转](https://notes.yunchuan.dev/system-design-lab.html?build=short&tier=3&plan=a) | 短码跳转、创建短链、撤销短链 | — | — | — | 别名冲突、撤销校验、目标缓存时间 |
| [搜索联想](https://notes.yunchuan.dev/system-design-lab.html?build=suggest&tier=3&plan=a) | 键入前缀、词频变化、下架请求 | — | — | — | 下架传播、排序信号、候选池 |
| [公开文档抓取与归档](https://notes.yunchuan.dev/system-design-lab.html?build=crawler&tier=3&plan=a) | 许可地址 | — | 规则更新 3 s | 提取链接 → 下一轮地址 | 首次规则不可达、去重依据、同源最小间隔 |
| [百万用户的首页](https://notes.yunchuan.dev/system-design-lab.html?build=scale&tier=3&plan=a) | 首页访问、资料更新、用户登录、静态资源 | — | — | — | 会话位置、并发未命中、每实例连接预算 |
| [商品详情聚合](https://notes.yunchuan.dev/system-design-lab.html?build=product&tier=3&plan=a) | 商品详情、售出商品、更新资料 | — | — | — | 库存读取超时、库存依据 |
| [保护限额接口](https://notes.yunchuan.dev/system-design-lab.html?build=throttle&tier=3&plan=a) | 租户访问 | 用量核验 | 额度变更 3 s | — | 跨网关额度、额度服务失联 |
| [扩容时搬多少键](https://notes.yunchuan.dev/system-design-lab.html?build=partition&tier=3&plan=a) | 按键访问 | 迁移批次 | 路由变更 3 s | — | 迁移写入、旧任期请求 |
| [键值存储的写入确认](https://notes.yunchuan.dev/system-design-lab.html?build=kv&tier=3&plan=a) | 写入键值、写后读取 | 副本追赶 | — | — | 副本恢复、删除标记保留 |
| [批量分配订单 ID](https://notes.yunchuan.dev/system-design-lab.html?build=ids&tier=3&plan=a) | 申请一批 ID | — | 租约续期 3 s、时钟采样 2 s | — | 时钟回拨、机器号回收 |

监控、爬虫、支付请求、酒店预订在三档中都需要派发事件。交易快照、群聊确认、通知回执仅在进阶和挑战中存在。支付回执入账题从外部收到回执，不能与上游的渠道回调题混同。后台对账、更新、回补和重放样本有各自的时钟，即使没有新交易也会执行。需要做逐笔补偿时，可另从失败或消费耗尽事件连入对应的任务。

## 数据和评分的边界

- [触发器](../web/playground/triggers.js)校验声明式条件。观察一次本地处理、一次最终返回、一次缓存结果和一次消费确认是不同的时点。时间门槛以输入发起时刻为准，前置证据必须已成立。窗口按模拟零点对齐。一次观察只分派有限的后继，普通数据线保持无环。
- [调度器](../web/playground/engine.js)按真实模拟时间提交任务，事件不会延长上游的同步等待。直接调用会经过发送方网卡。事件输入会启动自己的请求与普通传输。用同一时间戳处理多个副本和主机故障后才判断服务是否恢复。恢复和等待结束相撞时先处理恢复。
- [案例装配](../web/playground/architecture.js)把业务角色、设备、时钟、读写、开销和连线拆成可选步骤。自由画布保留显式开销与事件条件。单独取出组件时没有相关的线，按当下的附加成本取值。旧图仅在缺少整个触发器字段时迁移一次，保存的空数组表示线已被删除。
- [业务验收](../web/playground/architecture-review.js)读取逐笔派发证据，额外核对前置写入、来源、交付顺序、时限和预算。固定的事务、乱序与故障反例仍属于题目。切到自由画布可重放请求和资源行为，题目评分及题目独有的反例随题目绑定移除。
- [编辑器](../web/playground/events-ui.js)和[搭建清单](../web/playground/builder-ui.js)都编辑同一份设计。连线存在、条件满足、实际派发、调用确认和业务按时交付分别展示。窗口开销模型把设定的 1 秒基准耗时除以窗口秒数，随所选组件的每次调用计费。用户可关闭或改写该教学假设。

## 审核和复测

| 复现问题 | 修改与验收方法 |
| --- | --- |
| 紫线没有可命中的图形，来源只能从案例推断 | 画布、连接表、组件和报告都能打开同一个事件对象。用桌面拖放、触屏点选、Enter、Tab、Delete、撤销和 JSON 往返核对。小屏从「设计取舍」进入后焦点落在启用框。 |
| 仅按输出总量判断会放过一次重发抵消一次漏发 | 记录每次上游处理派生的任务数。爬虫、渠道支付、酒店、群聊和通知都要拒绝一段重复、一段缺失的图。窗口未闭合和等待超时分别统计。 |
| 原采集写入失败时仍可能由时钟独立告警 | 以写入完成和已经发起的评估为证据，先后关系不倒推。分组等待从 3 秒调整至 5 秒时，首次告警由约 29.01 秒变为 31.01 秒。断开事件线后停止通知，保留规则读取。 |
| 交易快照使用预设间隔计算评分下限 | 评分以实际窗口核算最低开销。10 毫秒窗口低报开销时仍按 300 毫秒验收。换到自由画布再调整间隔，核对开销也随之变化。 |
| 同一时刻组件恢复、主机停机，会短暂发出一对错误状态 | 两种交接顺序都只在第 1 秒通知停机、第 5 秒通知恢复。对持续 2 秒的故障，等待 1,999 毫秒仍会派发，启用恢复取消后等待 2,000 或 2,001 毫秒不派发。 |
| 普通输入与事件争用导入的 CSV，独立时钟混入总量 | CSV 在跟随曲线的入口间分配。固定频率的独立工作与派生事件单独统计。容量搜索使用实际派发，触发保护上限、排空截断或未闭合窗口不能作为通过样本。 |

每个档位和方案都从空节点、空部署、空连线开始，按清单通过与 UI 相同的编辑和校验函数复建。核对 186 张结果和原图的结构，再将这些图转成无案例绑定的设计，比较全部模拟结果，略去题目观察与评分。旧版 40 个实验、38 个组件示例、31 个单链路参考和 12 个通用示例另做 121 次普通组件重建比对。浏览器测试选取典型路径实际操作，并按三个档位遍历题面。

设计时参考 [Prometheus 规则](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)、[Alertmanager 分组](https://prometheus.io/docs/alerting/latest/configuration/)、[Stripe 回调](https://docs.stripe.com/webhooks)、[Scrapy 调度](https://docs.scrapy.org/en/latest/topics/architecture.html)和 [EventBridge 回路提示](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-patterns-best-practices.html)。产品资料说明机制。倍率、延迟、阈值和成本是本题的可复现实验参数。

另从上一版提交 `7893c969` 的浏览器模拟包生成实际的两套参考图与练习起点。31 题 × 3 档 × 3 种图共 279 份旧 JSON 均可导入，事件线数与对应新设计相同。对旧版进阶监控图，在浏览器中改分组等待、保存、刷新，再删除事件线和刷新，确认显式删除得到保留。

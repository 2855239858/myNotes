(() => {
'use strict';
const L=globalThis.DesignLab;
const studyCases=[{"title": "分布式 Memcache", "question": "把 Memcached 命中率从 95% 降到 40%。数据库访问量会放大几倍？这里不模拟租约合并。"}, {"title": "TAO 社交图", "question": "第一级命中 80%，把第二级从 0% 提到 80%。预计只剩多少请求会到达数据库？"}, {"title": "Haystack 照片存储", "question": "把图片寻址开销从 2 ms 提到 16 ms。再放大图片，比较寻址与传输的影响。"}, {"title": "HydraBase 消息存储", "question": "先让两台存储中的一台停机，再中断整个组。比较中断请求数和停机期间的失败。"}, {"title": "动态消息排序", "question": "让每个入口请求从一次检索改为四次并行检索，看看瓶颈会从哪里移到哪里。"}, {"title": "万亿条消息的冷热分区", "question": "提高 A 分片的权重，使约 95% 的请求集中到它。总容量是否还能按两台机器相加？"}, {"title": "实时消息分发", "question": "每条消息从投递两次改为八次，比较入口消息数与推送调用量。"}, {"title": "用 Vitess 扩展数据存储", "question": "对照等权与九比一分流，观察最忙分片的占用和等待。"}, {"title": "Magic Pocket 文件块", "question": "保持请求数和分块数不变，把块从 512 KiB 增加到 2 MiB。最先受限的是网络还是存储？"}, {"title": "Blackbird 代码搜索", "question": "并行查询两个索引，让其中一个慢下来，观察端到端 P95。"}, {"title": "保险事件重试与死信", "question": "下游错误率为 15%。把重试从零次改为两次，比较失败和延迟。重试耗尽后记为失败，未单独存储死信。"}, {"title": "Kappa 实时与回填", "question": "逐步提高历史回填速率，查看与实时流共用的计算组件何时出现排队。"}, {"title": "Schemaless 行程存储", "question": "数据库短暂停机时，把消息缓冲从 200 条加到 5,000 条。比较丢弃量与完成时间。"}, {"title": "行程与配送履约平台", "question": "让通知服务短时离线。队列仍能接收多少条消息？何时才收到消费确认？"}, {"title": "M3 指标平台", "question": "把指标的输出比例降至 10%。核对数据库每秒到达量与等待队列。"}, {"title": "API 速率与并发保护", "question": "收紧网关的每秒放行上限，在报告中区分主动拒绝与服务队列满。"}, {"title": "不停机迁移", "question": "并行双写时，降低新表的写入并发。观察旧表正常时整条请求是否仍能成功。"}, {"title": "Pod 故障隔离", "question": "停掉分片 A，观察分片 B 的处理量。对照整个请求链的失败率。"}, {"title": "抢购结账的入口保护", "question": "给抢购入口设置每秒 1,000 次的上限，比较被拒绝数和数据库等待时间。"}, {"title": "事件投递到云端", "question": "将末端写入带宽调低，比较消息进入速度、确认速度和最终未完成数量。"}, {"title": "分层缓存的拓扑选择", "question": "在两层缓存间增加 40 ms 网络延迟。即使命中率不变，端到端延迟会怎样？"}, {"title": "分布式等候室", "question": "将两条限速路径从均分改为九比一，检查总放行量。此处只模拟准入，不模拟排队页面。"}, {"title": "Queues 横向扩展", "question": "在处理器并行度不变时增加消费者数，检查瓶颈何时移到处理器或发布端。"}, {"title": "HAProxy 与 MySQL 读池", "question": "把读副本 A 的权重设为零，模拟从读池摘除。此实验不判定副本数据的新旧。"}, {"title": "DGit 仓库复制", "question": "从一次只选一个存储改为同时写两份，比较带宽用量与请求完成时间。"}, {"title": "ATF 异步任务调度", "question": "执行器停机四秒，把队列加大，比较丢弃量、积压与追赶时间。"}, {"title": "Iguazu 实时事件处理", "question": "只把清洗分支的并发降到 1。两条分支共享确认窗口，哪一层会积压？"}, {"title": "直播聊天室", "question": "让广播投递数从两次增加到十二次，查看推送端的负载。实验没有模拟在线订阅的失联语义。"}, {"title": "任务队列过载", "question": "数据库暂时变慢，先看小队列的损失，再增大缓冲。失败与等待各有什么变化？"}, {"title": "个性化偏好的过滤路径", "question": "先在历史和偏好两条路径间分流，再改成每次两路都计算，比较运算量。"}, {"title": "Borg 集群调度", "question": "在近满载时下线一台实例。再预留一台，观察排队和长尾变化。"}, {"title": "Bigtable 的行范围", "question": "固定总并发，把扫描比例从 1% 增到 5%。再改变扫描行数，观察容量变化。"}, {"title": "大规模扇出的长尾", "question": "保持平均值不变，增加一个分支的耗时波动，比较两次完整请求的 P95。"}, {"title": "Dremel 交互分析", "question": "减少 ClickHouse 每行读取的字节，比较这项优化和单纯增加并发的效果。"}, {"title": "MillWheel 有状态计算", "question": "中断流处理四秒，查看积压和恢复。实验不保证水位、窗口重建或恰好一次语义。"}, {"title": "Dynamo 购物车", "question": "一个写入分支持续出错时，对比两路都必须成功与只选一路。两者均未实现仲裁写。"}, {"title": "订单履约事件", "question": "筛选后只转发 30% 的事件，核对履约记录的工作量和整个系统的失败率。"}, {"title": "视频点播", "question": "比较提升转码并发前后的排队，再增加文件大小，判断先受限于传输还是计算。"}, {"title": "物联网传感器链路", "question": "保持两个数据源不变，每条记录从查表一次改为三次，测算补充信息的额外成本。"}, {"title": "RabbitMQ 触发 Lambda", "question": "保持消费者数量不变，把每个消费者预取从 1 增加到 5，比较入队量、确认量和在途数。"}];
const technology={"http":{"purpose":"模拟用户打开页面或调用接口，观察请求集中到来时还能否按时拿到响应。","model":"一次操作可发出多次 HTTP 请求。按方法、路径和请求体大小分类，分别统计每秒到达量。","guarantees":"超时后服务端可能已经提交。GET、PUT 等方法具有幂等语义，重发创建订单的 POST 前应先核对操作标识。","scaling":"HTTP/2 一条连接可同时承载多个流。用 k6 按固定速率施压时，虚拟用户不足会漏发请求，先核实发压端能跟上。","ops":"分别记录目标速率、实际发出量和响应耗时。复用连接与每次新建连接的成本不同，应分开测量。","choose":"想知道同步接口何时超时，选请求流量。若关注一笔订单触发多少后续动作，还要统计它产生的事件。","resources":"HTTP/2 的每连接并发流上限由对端通告，初始不限，RFC 建议设置时至少为 100。按目标请求率乘平均响应秒数估计所需在途量。","sources":[["RFC 9110 · HTTP 语义与幂等方法","https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2"],["Grafana k6 · 固定到达率","https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/"],["RFC 9113 · HTTP/2 流与并发设置","https://www.rfc-editor.org/rfc/rfc9113.html#section-6.5.2"]]},"event":{"purpose":"把订单已支付、商品已更新等已经发生的事实送给下游，各订阅方可以独立处理。","model":"按 CloudEvents 表达事件。来源和标识共同区分事件，类型用于路由，数据部分承载本次变化。","guarantees":"事件格式本身不保证顺序或交付次数。重发可能产生重复，消费者可按来源与事件标识去重。","scaling":"同一事实供多个系统使用时，投递次数随订阅方数增长。若必须按订单排序，要留意单个热门订单的积压。","ops":"要让改库和记录待发事件同时成功，可用同一事务写业务表和发件箱。另需维护转发、重试和清理。","choose":"适合通知、统计和异步联动。若用户必须等库存扣减成功才收到确认，应另设返回结果的路径。","resources":"CloudEvents 1.0.2 规定中间方要能转发不超过 64 KB 的事件，这是互操作基线。按编码后事件大小乘事件速率估带宽。","sources":[["CloudEvents 1.0.2 · 事件标识与属性","https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md"],["AWS · 事务发件箱模式","https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html"]]},"iot":{"purpose":"模拟大量设备按周期上传温度、位置或状态，观察集中补报对入口和消费者的影响。","model":"以 AWS IoT Core 的 MQTT 为例，设备连到消息代理，按主题发布读数，订阅者按主题筛选。","guarantees":"QoS 0 无交付确认。QoS 1 在收到确认前可重发，可能重复。代理已确认也不能证明下游已入库。","scaling":"设备数影响连接数，上报频率影响消息量。整点齐发和断网后同时重连会把平均流量压缩成尖峰。","ops":"持久会话可暂存部分离线订阅消息，但有上限。设备自身断网期间的采样还需本地缓存、补传和去重。","choose":"适合连接多、单次读数小的遥测。若设备只偶尔上传大文件，可考虑直接写对象存储并另发通知。","resources":"AWS IoT Core 单条发布载荷上限 128 KB，每条连接每秒最多 100 次发布，包含收发两向。估算补报时要同时核对账户配额。","sources":[["AWS IoT Core · MQTT 交付与会话","https://docs.aws.amazon.com/iot/latest/developerguide/mqtt.html"],["AWS IoT Core · 消息与连接配额","https://docs.aws.amazon.com/general/latest/gr/iot-core.html"]]},"lb":{"purpose":"让多个后端共同接收流量。以 NGINX 为例，通常由它为每次请求选择一台后端。","model":"默认轮询，也可提高某台后端的权重，或优先选择活跃连接较少的后端。权重决定流量比例。","guarantees":"被动健康检查会暂时避开失败节点。请求发给后端后，默认不会把非幂等请求随意转给下一台重试。","scaling":"增加后端可以分担计算，但共享数据库和代理出口仍会受限。会话绑定还可能让部分节点长期过载。","ops":"要设置失败次数、超时与恢复窗口，并演练移除一台后端后剩余节点能否接住流量。代理本身也需要冗余。","choose":"适合同一接口有多台可互换实例的情况。多服务鉴权、按用户配额等需求还需单独制定入口策略。","resources":"NGINX 每个工作进程的 worker_connections 默认 512，客户端与上游连接都占名额，实际还受文件描述符上限约束。","sources":[["NGINX · HTTP 负载均衡","https://nginx.org/en/docs/http/load_balancing.html"],["NGINX · 并发连接与文件描述符","https://nginx.org/en/docs/ngx_core_module.html#worker_connections"],["NGINX · 代理重试与超时","https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_next_upstream"]]},"gateway":{"purpose":"以 Kong Gateway 为例，让多个 API 统一管理路由、身份验证和访问频率。","model":"按方法、主机和路径匹配路由，将请求转给对应服务。可在路由上配置密钥验证与限流插件。","guarantees":"限流插件达到阈值可返回 429。本地计数只覆盖当前节点，流量分散到多台网关时，同一用户的总量可能超过单机设定值。","scaling":"增加网关实例可分担转发压力。若必须共享计数，可用 Redis 等外部存储，同时要考虑新增的访问延迟和故障依赖。","ops":"分别跟踪路由匹配失败、身份验证失败、限流和后端错误。发布插件或规则前，用真实请求组合检查额外耗时。","choose":"多个接口共享身份与流量策略时有用。若只是把同类请求分给几台机器，先评估负载均衡是否已足够。","resources":"Kong 建议每个工作进程先预留约 500 MB 内存，另计共享缓存和插件队列。比较启用插件前后的 CPU 与内存峰值。","sources":[["Kong Gateway · 请求路由","https://developer.konghq.com/gateway/entities/route/"],["Kong Gateway · 限流与共享计数","https://developer.konghq.com/plugins/rate-limiting/"],["Kong Gateway · 资源规划","https://developer.konghq.com/gateway/resource-sizing-guidelines/"],["Kong Gateway · Key Auth","https://developer.konghq.com/plugins/key-auth/"]]},"socket":{"purpose":"在一条保持打开的连接上双向传送消息，适合聊天、行情推送和多人协作。","model":"以 NGINX 代理 WebSocket 为例，客户端经 HTTP 升级连接后双向收发帧。一次握手可以承载多条消息。","guarantees":"同一 TCP 连接内按序传输。断线重连后，协议不自动补回缺失的业务消息，可靠推送需另存序号和确认点。","scaling":"扩容时，新连接可分到新实例，旧连接仍留在原实例。跨实例广播还需找到每个订阅者所在的节点。","ops":"维护心跳、空闲超时和断线重连。滚动更新时要预留时间排空旧连接，并防止所有客户端同时重连。","choose":"适合服务器随时推送消息。只需低频查询时，短请求更容易部署，也无需持续维护空闲连接状态。","resources":"Python websockets 15 的 asyncio 实现默认每连接约 64 KiB，关闭压缩约 14 KiB。还要加上业务与网络缓冲，单测广播带宽。","sources":[["RFC 6455 · WebSocket 协议","https://www.rfc-editor.org/rfc/rfc6455.html"],["NGINX · WebSocket 反向代理","https://nginx.org/en/docs/http/websocket.html"],["websockets 15 · 单连接内存与缓冲","https://websockets.readthedocs.io/en/15.0/topics/memory.html"]]},"service":{"purpose":"把身份校验、价格计算、订单写入等业务逻辑封装成可独立部署的服务。","model":"以 Kubernetes Deployment 运行的无状态接口为例，一个副本可并行处理多个请求，也可串行或并行调用下游。","guarantees":"副本重启能补回进程，却不能判断上笔扣款是否完成。应保存请求标识和结果，让同一业务操作可安全重试。","scaling":"可把会话状态外移来增加副本。若等待数据库时仍占用工作线程，慢查询会先耗尽线程池，随后请求开始排队。","ops":"用就绪探针控制何时接收请求，用存活探针触发重启。发布时需要预留新旧副本并存的资源。","choose":"需要自定业务逻辑和长期复用连接池时适合。耗时长且用户无需等待的步骤可以拆给后台任务。","resources":"Tomcat 11 的 HTTP 连接器用内部线程池时默认最多 200 个处理线程、8,192 个连接。同步请求会占用线程，其他运行时要另测。","sources":[["Kubernetes · Deployment 副本与滚动发布","https://kubernetes.io/docs/concepts/workloads/controllers/deployment/"],["Kubernetes · 就绪与存活探针","https://kubernetes.io/docs/concepts/workloads/pods/probes/"],["AWS Builders’ Library · 安全重试与幂等接口","https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/"],["Tomcat 11 · HTTP 连接器","https://tomcat.apache.org/tomcat-11.0-doc/config/http.html"]]},"worker":{"purpose":"从队列领取待执行工作，在用户请求之外处理通知、转码或批量导入。","model":"以 Celery 为例，工作进程按可用并发槽和预取倍数保留任务，执行结束后可将结果写到外部存储。","guarantees":"默认在执行前确认。启用延迟确认可改为返回后确认，但子进程异常终止仍有例外。可重试任务应支持去重。","scaling":"增加消费者能提高处理量，直到耗尽 CPU、磁盘或下游配额。长任务预取过多，可能让其他空闲进程无法领取任务。","ops":"停止进程前留时间完成在跑任务。分别观察队列长度、最老任务等待时间和重试次数，排查持续积压。","choose":"适合可稍后完成、允许重试的工作。若调用方必须立即得知执行结果，需要额外的结果通道或同步接口。","resources":"Celery 默认预取倍数为 4，8 个并发槽对应 32 条预取额度。长任务可从倍数 1 开始测试，另看已确认但仍在执行的任务。","sources":[["Celery · 任务确认与重试","https://docs.celeryq.dev/en/stable/userguide/tasks.html"],["Celery · 并发与预取优化","https://docs.celeryq.dev/en/stable/userguide/optimizing.html"],["Celery · 工作进程与关停","https://docs.celeryq.dev/en/stable/userguide/workers.html"],["Celery · 工作进程预取倍数","https://docs.celeryq.dev/en/stable/userguide/configuration.html#worker-prefetch-multiplier"]]},"lambda":{"purpose":"把一次事件的处理写成独立函数，交由运行环境调用，例如解析一条上传通知。","model":"处理器接收事件和上下文并返回结果。以 AWS Lambda 的事件函数为例，环境可复用，业务状态应保存在外部。","guarantees":"调用方同步等待和平台异步投递的重试规则不同。Lambda 异步调用遇到函数错误默认再试两次，也可能重复投递。","scaling":"并发需求约为每秒调用次数乘平均执行秒数。突发扩容时，新环境初始化会增加延迟，数据库连接也可能激增。","ops":"将可复用客户端放在初始化阶段，同时测冷启动和热调用。预置并发能减少部分启动等待，但会产生额外费用。","choose":"适合间歇到达、可独立完成的短任务。需要持久会话或稳定长时间运行时，比较常驻服务的资源成本。","resources":"AWS Lambda 常规函数内存可配 128 到 10,240 MB，CPU 随内存调整。用相同事件逐档测执行时长、峰值内存和成本。","sources":[["AWS Lambda · 执行环境生命周期","https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html"],["AWS Lambda · 异步调用重试","https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html"],["AWS Lambda · 并发与扩容","https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html"],["AWS Lambda · 函数资源配额","https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html"]]},"redis":{"purpose":"用内存保存热门数据，减少反复查库的次数，也可直接处理计数和有序集合等操作。","model":"按键访问字符串、散列或集合。旁路缓存先查 Redis，未命中再读主库并回填，写入时要考虑失效顺序。","guarantees":"Redis Cluster 异步复制，主节点已确认的写入在切换时仍可能丢失。只做缓存时，要保留可重新加载的数据源。","scaling":"单实例常规命令主要串行执行，慢命令会拖住其他请求。集群按 16,384 个槽分片，单个热键仍落在一个主节点。","ops":"应给过期、淘汰和故障后的集中回源留容量。可把失效时间错开，避免大量缓存同时到期。","choose":"需要计数、排名或原子更新单个键时有用。若只缓存可丢弃的整块结果，也可比较更简单的键值缓存。","resources":"默认 maxclients 为 10,000，文件描述符不足会降低上限。分组抽测 MEMORY USAGE，乘各组键数后另留连接和复制开销。","sources":[["Redis · 客户端连接限制","https://redis.io/docs/latest/develop/reference/clients/"],["Redis · MEMORY USAGE","https://redis.io/docs/latest/commands/memory-usage/"],["Redis · 集群分片与复制","https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/"],["Redis · 延迟与命令执行","https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/"]]},"memcached":{"purpose":"在多台独立的内存服务器上缓存可重新生成的结果，例如商品详情页的序列化数据。","model":"客户端按键选择服务器，按键整块取回或替换值。CAS 操作可以在值未被他人改动时才完成更新。","guarantees":"服务器之间不自动复制或同步。条目会过期、被淘汰或随节点丢失，缓存缺失时应用必须能够回源。","scaling":"增加节点能扩充可用内存，实际分布取决于客户端哈希策略。扩缩容会改变部分键的位置，命中率可能短时下降。","ops":"各客户端应使用一致的节点列表和哈希规则。监控淘汰、连接等待和命中率，演练单机离线时的回源压力。","choose":"适合简单、可丢弃的对象缓存。若要维护排序、细粒度字段或依赖跨节点复制，需要另选数据结构和恢复机制。","resources":"1.6.39 默认给条目 64 MiB、4 个工作线程，最多 1,024 个并发连接。-m 只限制缓存条目占用，进程和网络缓冲还要额外内存。","sources":[["Memcached · 架构与设计原则","https://docs.memcached.org/"],["Memcached · 服务配置","https://docs.memcached.org/serverguide/configuring/"],["Memcached · 缓存协议","https://docs.memcached.org/protocols/basic/"],["Memcached 1.6.39 · 进程默认参数","https://github.com/memcached/memcached/blob/1.6.39/memcached.c"]]},"cdn":{"purpose":"把能重复使用的 HTTP 响应放到靠近用户的边缘节点，减少远距离传输和源站访问。","model":"以 Amazon CloudFront 为例，边缘节点按缓存键查找有效副本。未命中时可先查区域缓存，再向源站取回内容。","guarantees":"有效期内可能继续提供旧版本。源站出错时能否返回过期副本取决于缓存策略，必须按内容的新鲜度要求配置。","scaling":"区域分布和缓存键决定命中率。把无关请求参数放入缓存键会拆散同一内容，导致更多请求回源。","ops":"发布新版本时可更换资源路径或主动失效。个性化响应必须隔离用户差异，避免把一个用户的内容发给另一个人。","choose":"适合图片、下载和可共享的查询结果。若每个请求都要实时鉴权并生成专属内容，先估计可缓存的比例。","resources":"CloudFront 每个分发配置的默认可调配额为每秒 25 万次请求、150 Gbps，固定费率计划除外。另测冷缓存时的源站压力。","sources":[["Amazon CloudFront · 缓存键","https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/understanding-the-cache-key.html"],["Amazon CloudFront · 过期与缓存时长","https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html"],["Amazon CloudFront · 传输与请求配额","https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html"],["Amazon CloudFront · 边缘节点与区域缓存","https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html"]]},"mysql":{"purpose":"用 InnoDB 把订单、库存等结构化记录放进关系表，在事务中一起更新。","model":"通过主键或二级索引定位记录。缺少合适索引时，即使只返回一行，也可能先读完整张表。","guarantees":"MySQL 8.4 默认可重复读。普通一致性读使用快照，通常不加行锁。锁定读或更新会受到实际扫描索引范围的影响。","scaling":"副本可分担读取，但不会把同一行的并发更新拆开处理。热门库存行可能让许多写事务排队等锁。","ops":"检查慢查询的执行计划、锁等待和缓冲池命中情况。切换前核对副本进度，防止刚确认的订单暂时查不到。","choose":"适合以键查找、范围查询和短事务为主的业务。持续的大范围报表扫描会与在线请求争用带宽。","resources":"MySQL 8.4 常规默认缓冲池 128 MiB，max_connections 为 151。配置可能覆盖默认值，连接数也不能代替实际并行度。","sources":[["MySQL 8.4 · InnoDB 一致性读","https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html"],["MySQL 8.4 · InnoDB 索引与锁","https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html"],["MySQL 8.4 · InnoDB 缓冲池参数","https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_buffer_pool_size"],["MySQL 8.4 · 服务器连接上限","https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_max_connections"],["MySQL 8.4 · 页大小和表空间","https://dev.mysql.com/doc/refman/8.4/en/innodb-file-space.html"]]},"postgres":{"purpose":"用关系表、约束和 SQL 处理多表事务，也能在同一数据库内做连接、排序与聚合。","model":"以 PostgreSQL 18 为例，查询计划可组合索引访问、顺序扫描和多个排序或哈希操作，各步骤的资源开销不同。","guarantees":"默认读已提交。普通查询读取语句开始前已提交的数据，同一事务内两次查询可能看到不同结果。","scaling":"热备可处理只读查询。长报表若与日志回放冲突，可能被取消或拖慢回放，需要权衡查询完成和副本新鲜度。","ops":"更新与删除留下旧版本，要让自动清理及时回收空间。关注长事务、临时文件、磁盘空间和统计信息。","choose":"适合需要关联查询和事务约束的业务。高并发复杂查询会叠加内存需求，重型分析可考虑分开部署。","resources":"18 版 work_mem 默认 4 MB，通常按每个排序等操作计算，哈希可另有倍率。内存至少 1 GB 的专用机可从 25% 配给 shared_buffers。","sources":[["PostgreSQL 18 · 事务隔离","https://www.postgresql.org/docs/18/transaction-iso.html"],["PostgreSQL 18 · 内存与资源配置","https://www.postgresql.org/docs/18/runtime-config-resource.html"],["PostgreSQL 18 · 日常清理与统计","https://www.postgresql.org/docs/18/routine-vacuuming.html"],["PostgreSQL 18 · 热备查询与冲突","https://www.postgresql.org/docs/18/hot-standby.html"],["PostgreSQL · 页布局","https://www.postgresql.org/docs/current/storage-page-layout.html"]]},"mongo":{"purpose":"以文档保存一组常被一起读写的字段，例如一件商品的属性、规格和变体。","model":"集合内按键或字段索引查文档。把常用字段嵌在一起能减少往返，频繁改动的大数组则会增大单次操作成本。","guarantees":"单文档写入具有原子性。批量更新多份文档不会自动成为一个原子操作，跨文档约束可用事务并承担额外成本。","scaling":"按分片键分散数据。重复值过多会形成热点，单调递增的范围键可能把新增写入都压到最后一个分片。","ops":"副本集主节点失效后需要选主。要同时观察复制滞后、分片分布和索引大小，演练切换期间的写入重试。","choose":"适合字段经常变化、读写边界与单文档重合的业务。若关联和跨文档事务占多数，先比较关系模型。","resources":"WiredTiger 内部缓存默认取 0.256 GB 与「总内存减去 1 GB 后再除以 2」的较大值。进程、索引构建与文件缓存另需内存。","sources":[["MongoDB · WiredTiger 缓存与并发","https://www.mongodb.com/docs/manual/core/wiredtiger/"],["MongoDB · 原子性与事务","https://www.mongodb.com/docs/manual/core/write-operations-atomicity/"],["MongoDB · 选择分片键","https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/"],["MongoDB · 副本集复制","https://www.mongodb.com/docs/manual/replication/"],["MongoDB · 副本集选举","https://www.mongodb.com/docs/manual/core/replica-set-elections/"],["MongoDB · 副本集限制","https://www.mongodb.com/docs/manual/reference/limits/"]]},"objectdb":{"purpose":"直接持久化 Java 实体和对象间的引用，例如沿订单对象读取关联的订单项与商品。","model":"通过 JPA 按实体类型和主键取对象。先查持久化上下文，未加载的关联可能在访问时再发请求。","guarantees":"ObjectDB 默认使用乐观锁。实体版本变化可能使冲突事务提交失败，需重新读数据再决定是否重试。","scaling":"主节点负责读写，从节点提供只读副本。扩读无法消除单个主节点的写入压力，也难以抵消逐个加载关联的开销。","ops":"主从复制要求服务器模式并启用变更记录。已有数据库首次建立副本需复制数据，还要安排备份与恢复演练。","choose":"适合以 Java 实体导航为主要读写方式的系统。跨语言报表或大量临时关联查询应先验证工具支持与访问成本。","resources":"官方配置示例给文件页缓存 64 MB、查询结果缓存 32 MB。两者用途不同，还需测量 JVM 中活跃实体和关联对象的内存。","sources":[["ObjectDB · 按标识和关联读取对象","https://www.objectdb.com/java/jpa/persistence/retrieve"],["ObjectDB · 事务与并发控制","https://www.objectdb.com/java/jpa/persistence/lock"],["ObjectDB · 缓存配置","https://www.objectdb.com/java/jpa/setting/database"],["ObjectDB · 主从复制","https://www.objectdb.com/java/jpa/tool/replication"]]},"cassandra":{"purpose":"把大量持续写入的记录按键分布到多个节点，适合按设备和时间段读取遥测数据。","model":"先列查询再设计宽列表，分区键决定数据位置，聚簇列组织分区内顺序。为不同查询保存多份数据很常见。","guarantees":"每次读写可指定一致性级别。读写都要求多数副本响应能使两组副本相交，但故障时也可能凑不齐所需响应。","scaling":"增加节点可分担不同分区的流量。超大分区和单个热键仍会集中压到少数副本，可按时间分桶并限制每次读取范围。","ops":"定期修复副本差异，给压缩合并和数据迁移预留磁盘、网络和时间。并发更新按时间戳裁决，时钟偏差会影响结果。","choose":"适合查询路径明确、能按键分散的高写入场景。需要跨分区联表或随时增加访问维度时，往往要重新设计表。","resources":"Apache Cassandra 硬件指南给出的生产单节点起点是 2 核、8 GB 内存。容量规划还需计入副本数、数据增长和维护期间的负载。","sources":[["Cassandra · 硬件与容量规划","https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hardware.html"],["Cassandra · 面向查询的数据建模","https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/intro.html"],["Cassandra · 分区、复制与一致性","https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html"],["Cassandra · 副本修复","https://cassandra.apache.org/doc/latest/cassandra/managing/operating/repair.html"]]},"dynamo":{"purpose":"用托管键值与文档表存放会话、设备记录或订单状态，按已知的键直接访问。","model":"分区键确定数据分布，可再用排序键组织同组项目。其他查询路径可建二级索引，需要为索引维护预留写入容量。","guarantees":"默认最终一致。基表和本地二级索引可请求强一致读，全局二级索引只支持最终一致读，更新后立刻查可能读到旧值。","scaling":"服务会调整分区与热点容量，但单个热键仍有上限。把写入拆到多个键能缓解集中压力，读取时可能需要合并结果。","ops":"无需维护数据库进程，仍要监控限流、键分布及读写用量。出现热点时先检查访问模式，再评估是否增加表容量。","choose":"适合已知主键和少数范围查询的在线服务。若主要访问方式是临时过滤和全表扫描，先估计实际读取的数据量。","resources":"每个物理分区每秒最多 3,000 读单位、1,000 写单位。普通强一致读按每 4 KB、普通写按每 1 KB 计，项目越大消耗越多。","sources":[["DynamoDB · 分区键与容量单位","https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html"],["DynamoDB · 读取一致性","https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html"],["DynamoDB · 键、表和索引","https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.CoreComponents.html"],["DynamoDB · 突发与自适应容量","https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html"],["DynamoDB · 全表扫描分页","https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Scan.html"]]},"sqlite":{"purpose":"把 SQL 引擎嵌进应用进程，直接访问本地文件或内存里的关系表，无需单独部署数据库服务。","model":"本地调用执行 SQL。普通内存库由创建它的连接独占，再开连接会得到另一个数据库，关掉原连接后数据消失。","guarantees":"同一个数据库同时只有一个写者。文件库开启 WAL 后可让读者与写者并行，读事务仍看到开始时的快照。","scaling":"多加连接不会产生多个同时提交的写者。把互不相关的数据分成多个本地文件可分散写入，但要自行管理数据归属。","ops":"文件库需安排一致的备份与恢复。内存库应能从其他来源重建，重启时不能指望上次的内容还在。","choose":"适合本地工具、单机应用和可重建的临时数据。许多远程客户端需要同时写同一份数据时，优先评估独立数据库服务。","resources":"文件库默认建议页缓存约 2,048,000 字节，可在编译或运行时调整。内存库另算全部数据和索引，实测应区分两种存储。","sources":[["SQLite · 内存数据库","https://www.sqlite.org/inmemorydb.html"],["SQLite · 事务隔离与单写者","https://www.sqlite.org/isolation.html"],["SQLite · 适用场景","https://www.sqlite.org/whentouse.html"],["SQLite · 存储页与缓存","https://www.sqlite.org/pragma.html#pragma_cache_size"]]},"kafka":{"purpose":"把事件写入可保留、可重放的分区日志，让多个消费组独立计算各自的结果。","model":"同一分区的记录按偏移量顺序追加。消费组保存读到的位置，消费者取走记录后，其他组仍可从自己的位置读取。","guarantees":"处理完再提交偏移量，故障后可能重读。先提交再处理，则可能跳过未完成的工作。写外部系统还需幂等或事务配合。","scaling":"标准消费组内，一个分区同时分给一个消费者。逐分区顺序处理时，消费者数超过分区数无益，热键还会拖慢所在分区。","ops":"监控消费落后量和剩余保留时间，确保故障后能追上。增加分区前要检查按键路由变化会不会破坏原来的顺序要求。","choose":"适合事件回放、审计和多条分析流水线。若只需把任务交给一个空闲消费者并逐条确认，也可比较任务队列。","resources":"Kafka 4.2 启动脚本未设置堆时采用 1 GiB。可按每台代理的写入字节率乘 30 秒估算活跃页缓存。默认删除策略按 7 天保留，磁盘另计副本与压缩。","sources":[["Kafka 4.2 · 消费者与分区分配","https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html"],["Kafka 4.2 · 消息交付语义","https://kafka.apache.org/42/design/design/"],["Kafka 4.2 · 硬件与页缓存","https://kafka.apache.org/42/operations/hardware-and-os/"],["Kafka 4.2 · 主题保留策略","https://kafka.apache.org/42/configuration/topic-configs/"],["Apache Kafka 4.2 · 启动脚本中的堆配置","https://github.com/apache/kafka/blob/4.2/bin/kafka-server-start.sh"]]},"rabbit":{"purpose":"把任务送入队列，由消费者逐条确认完成。默认用 Classic。切到 Quorum 后才计入仲裁队列的 WAL 和多数派要求。","model":"发布者把消息交给代理，消费者订阅队列。手动确认时，预取值限制每个消费者尚未确认的投递数量。","guarantees":"发布确认只说明代理接收情况。手动确认前连接中断，未确认消息会重新入队。若副作用已经完成，重投可能重复执行。","scaling":"增加消费者能分担任务。预取太小会空等，过大会让慢消费者积压任务。仲裁队列还受多数副本写入和磁盘性能影响。","ops":"节点内存达到默认约 60% 水位时会触发告警，阻塞发布连接。恢复测试要检查排队、未确认量和反复重投的坏消息。","choose":"适合工作分派、确认与失败重投。若不同团队要反复读取长时间保存的同一段历史，可比较分区日志。","resources":"仲裁队列每个副本的索引每条消息至少约 32 B。预写日志默认上限 512 MiB，建议每节点内存至少为该上限的 3 倍。","sources":[["RabbitMQ 4.2 · 发布与消费确认","https://www.rabbitmq.com/docs/4.2/confirms"],["RabbitMQ 4.2 · 仲裁队列与资源配置","https://www.rabbitmq.com/docs/4.2/quorum-queues"],["RabbitMQ 4.2 · 预取限制","https://www.rabbitmq.com/docs/4.2/consumer-prefetch"],["RabbitMQ 4.2 · 内存水位","https://www.rabbitmq.com/docs/4.2/memory"]]},"sqs":{"purpose":"由 AWS 管理任务队列，让生产者提交后离开，消费者按自己的速度拉取和处理。","model":"以标准队列为例，接收消息后它会暂时对其他消费者隐藏。处理成功后删除消息，需要更长时间时可续期。","guarantees":"标准队列至少投递一次，只尽力保持顺序。任务未处理完就超过可见性超时，其他消费者可能再次取走同一条消息。","scaling":"可增加消费者和使用批量接口，但要看在途消息数和下游承载量。可见性时间过长会拖慢异常任务的再次投递。","ops":"按任务耗时设置可见性超时。多次失败后转入死信队列，先排查失败原因，再控制速度重新投递。","choose":"适合不想维护消息代理的异步任务。若业务依赖组内严格顺序，可评估 FIFO 队列，并重新核对吞吐限制。","resources":"SQS 单条消息最多 1 MiB，每批最多 10 条，合计也不超过 1 MiB。默认保留 4 天。按最久中断时长和恢复速度核对是否来得及清空积压。","sources":[["Amazon SQS · 标准队列","https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html"],["Amazon SQS · 可见性超时","https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html"],["Amazon SQS · 消息配额","https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html"],["Amazon SQS · 死信队列","https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html"],["Amazon SQS · 批量发送限制","https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html"]]},"pubsub":{"purpose":"把一份事件发布到 Google Cloud Pub/Sub 主题，供多个独立订阅分别处理。","model":"每个订阅单独记录确认状态。同一订阅可以由多个客户端分担，若两个系统都需要完整事件，各自建立订阅。","guarantees":"默认至少一次且不保证顺序。可为同区域发布的同键消息启用有序投递。恰好一次交付仅支持拉取订阅，要求订阅端同区域。","scaling":"不同排序键可以并行。某个键的消费者处理慢，会影响同键后续消息的送达或重投，加订阅端未必解决热点。","ops":"监控每个订阅最老未确认消息的年龄和确认期限。处理慢时控制在途量并适当续期，防止重投进一步放大负载。","choose":"适合通知、风控和分析分别消费同一事件。需要所有消息遵循唯一全局顺序时，单个排序键可能成为瓶颈。","resources":"单条消息的 data 字段上限 10 MB，每个排序键的发布速率上限为 1 MB/s。所有键的合计吞吐还受区域配额限制。","sources":[["Google Cloud Pub/Sub · 订阅模型","https://docs.cloud.google.com/pubsub/docs/subscription-overview"],["Google Cloud Pub/Sub · 按键排序","https://docs.cloud.google.com/pubsub/docs/ordering"],["Google Cloud Pub/Sub · 配额与限制","https://docs.cloud.google.com/pubsub/quotas"],["Google Cloud Pub/Sub · 恰好一次交付","https://docs.cloud.google.com/pubsub/docs/exactly-once-delivery"]]},"flink":{"purpose":"在持续到达的事件上做过滤、按键聚合和窗口计算，例如维护每家门店最近几分钟的订单量。","model":"把数据源、算子和输出端连成计算图。按键把相关事件送到同一个子任务，子任务会保留聚合所需的状态。","guarantees":"故障后从检查点恢复状态并回放输入。要让外部结果也只生效一次，需要输入可重放、输出支持事务或幂等写入。","scaling":"并行子任务可分担不同键。热门键和慢输出会造成反压。任务槽划分托管内存，没有为每个任务隔离 CPU。","ops":"为检查点配置可靠存储，观察保存时长、状态大小和恢复速度。下游中断后要确认输入保留时间足以完成回放。","choose":"适合持续更新且关心事件时间和迟到数据的工作。若允许按批次出结果，先比较微批方案的部署与维护成本。","resources":"Flink 2.1 的发行配置为 TaskManager 留出 1,728 MiB 进程内存。Flink 总内存不含 JVM 元空间和 JVM 额外开销，托管内存默认占 Flink 总内存 40%。","sources":[["Apache Flink · 并行度和任务槽","https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/flink-architecture/"],["Apache Flink · 状态与检查点","https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/"],["Apache Flink · 内存参数","https://nightlies.apache.org/flink/flink-docs-stable/docs/deployment/config/"],["Apache Flink · 端到端交付语义","https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/fault_tolerance/"],["Apache Flink 2.1 · 发行配置示例","https://github.com/apache/flink/blob/release-2.1/flink-dist/src/main/resources/config.yaml"]]},"spark":{"purpose":"用 Spark Structured Streaming 定期处理一小批新数据，适合把已有 SQL 分析持续更新。","model":"默认微批模式每次取一批新记录，以 DataFrame 或 SQL 执行转换、关联和聚合，再按输出模式写入结果。","guarantees":"恢复要依赖可回放的数据源和检查点。foreachBatch 默认至少写一次，可用批次标识让同一批结果重复写入也不多算。","scaling":"增加执行器可以分担不同分区。若处理一批的时间持续超过触发间隔，批次会落后，数据倾斜还会拖长最慢任务。","ops":"要持久化检查点并跟踪每批输入量、处理时长和状态大小。改变有状态查询前，应先验证旧检查点能否恢复。","choose":"适合已有批处理逻辑、允许按批出结果的分析。若单条事件必须尽快触发后续动作，需评估等待下一批的代价。","resources":"Spark 4.0.1 的执行器堆默认 1 GiB。YARN 或 Kubernetes 上的 JVM 作业默认额外预留堆的 10%，至少 384 MiB。","sources":[["Spark 4.0.1 · Structured Streaming 编程模型","https://spark.apache.org/docs/4.0.1/streaming/index.html"],["Spark 4.0.1 · 资源配置","https://spark.apache.org/docs/4.0.1/configuration.html"],["Spark 4.0.1 · 流查询与输出保证","https://spark.apache.org/docs/4.0.1/streaming/apis-on-dataframes-and-datasets.html"]]},"s3":{"purpose":"把图片、日志归档和分析文件存入托管对象存储，由多个应用通过对象键直接读写。","model":"对象放在存储桶里，按键上传和读取。大文件可以拆成多段并行上传，失败时只重传出错的部分。","guarantees":"成功写入或删除对象后，后续读取具有强一致性。覆盖同一键是原子的，多个不同键的更新没有统一提交点。","scaling":"按前缀和并发度分散请求，扩展过程可能短暂出现 503。大对象通常先受网络带宽限制，小对象更要关注请求数量。","ops":"需要恢复误删文件时可开启版本控制。旧版本和未完成的分段上传都会增加存储成本，应设置清理策略。","choose":"适合按对象整体读写、跨应用共享文件。若经常只修改一条记录里的几个字段，行式数据库通常更好管理。","resources":"每个已分区前缀每秒至少支持 3,500 次写类请求或 11,000 次 GET 或 HEAD。服务可逐步扩展，另测链路带宽。","sources":[["Amazon S3 · 一致性与对象访问","https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html"],["Amazon S3 · 按前缀扩展请求性能","https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html"],["Amazon S3 · 对象版本与恢复","https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html"],["Amazon S3 · 分段上传","https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html"]]},"minio":{"purpose":"以 MinIO AIStor 为例，在自管服务器和磁盘上提供对象存储，便于控制数据放置。","model":"把一个对象拆成数据分片和校验分片，分布在同一纠删组的多块盘上。读取时可用足够多的健康分片重建对象。","guarantees":"16 盘组配 4 个校验分片时，读写都至少要 12 个有效分片。失去读取所需的最少分片后，单靠本组无法重建对象。","scaling":"可添加服务器池扩容。新写入按剩余空间分配，旧对象不会自动重新均衡。单个池的热点要另查磁盘和网络。","ops":"团队负责故障盘替换、自愈进度与容量管理。恢复时仍要服务正常读写，应预留网络、磁盘和校验计算资源。","choose":"适合需要自行掌握存储硬件和部署位置的团队。若没有持续维护多机多盘集群的条件，先评估托管对象存储。","resources":"16 盘组有 12 个数据分片和 4 个校验分片时，每 12 TB 数据理论上要约 16 TB 原始空间，另留元数据和恢复余量。","sources":[["MinIO AIStor · 纠删码与读写仲裁","https://docs.min.io/aistor/operations/core-concepts/erasure-coding/"],["MinIO AIStor · 扩展服务器池","https://docs.min.io/aistor/operations/scaling/expansion/"],["MinIO AIStor · 硬盘恢复与自愈","https://docs.min.io/aistor/operations/core-concepts/healing/"]]},"elastic":{"purpose":"把文本建立成可搜索的索引，支持关键词匹配、相关性排序和条件过滤。","model":"分析器把文本拆成词项，倒排索引记录哪些文档包含这些词项。查询先定位候选文档，再计算相关性。","guarantees":"写入成功后，要等索引刷新才能从搜索中看到新文档。强制频繁刷新会增加工作量，读写路径应明确允许的延迟。","scaling":"主分片分散数据，副本提供冗余并分担搜索。分片过多时，一次查询需要协调更多请求，合并结果的开销也会上升。","ops":"要规划分片大小、磁盘余量和备份。调整分词规则后可能需要重建索引，恢复时还要预留副本迁移带宽。","choose":"适合商品关键词搜索和日志检索。若用户按订单编号查询必须立刻看到最新事务结果，应保留直接查主库的路径。","resources":"手动设置 JVM 堆时，建议不超过节点可用内存的 50%。同机或同容器运行多个节点时按堆总和计算，给文件缓存等留空间。","sources":[["Elasticsearch · 全文检索与倒排索引","https://www.elastic.co/docs/solutions/search/full-text/how-full-text-works"],["Elasticsearch · 近实时检索","https://www.elastic.co/docs/manage-data/data-store/near-real-time-search"],["Elasticsearch · 分片和副本","https://www.elastic.co/docs/deploy-manage/distributed-architecture/clusters-nodes-shards"],["Elasticsearch · JVM 堆内存配置","https://www.elastic.co/docs/reference/elasticsearch/jvm-settings"]]},"vector":{"purpose":"以 Qdrant 为例，根据向量间的距离找出相似内容，用于语义检索、相似商品和推荐。","model":"先把数据和查询表示成同一空间的向量。HNSW 图索引沿邻近节点寻找候选，扩大搜索范围通常有助于提高召回率。","guarantees":"近似检索可能漏掉真实近邻。副本写入确认数是另一项保证，Qdrant 集合默认要求 1 份副本确认，可按需提高。","scaling":"分片分散数据，增加副本改善可用性。向量维度、候选数量与查询涉及的分片数都会影响内存和检索耗时。","ops":"要维护向量与原文的对应关系。更换嵌入模型后通常要重新生成向量，并用一组已知近邻对照召回率与延迟。","choose":"适合语义相近但用词不同的结果。精确编号、稀有术语和强约束筛选宜结合键查找、关键词索引或过滤条件。","resources":"未压缩的 float32 向量按条数乘维度乘 4 字节计算。100 万条 768 维约 3.07 GB，另计图索引、元数据和副本。","sources":[["Qdrant · HNSW 搜索与召回率","https://qdrant.tech/course/essentials/day-2/what-is-hnsw/"],["Qdrant · 分布式部署与副本","https://qdrant.tech/documentation/scaling/distributed_deployment/"],["Qdrant · 容量规划","https://qdrant.tech/documentation/capacity-planning/"],["Qdrant · 一致性保证","https://qdrant.tech/documentation/scaling/consistency-guarantees/"]]},"click":{"purpose":"对大量日志、订单明细和指标做列式扫描、分组汇总与趋势分析，适合报表和监控。","model":"MergeTree 把每次写入的数据组织为按键排序的数据片段。查询只读需要的列，并利用稀疏索引跳过无关区间。","guarantees":"复制表默认异步复制，另一副本可能暂时读不到刚写入的数据。可要求多副本确认，但故障时更难满足写入条件。","scaling":"分布式表可并行读取多个分片并合并结果。分布不均或分组结果过大时，最慢的分片或汇总节点会限制速度。","ops":"大量零散写入会生成许多小片段。尽量成批写入，跟踪后台合并、复制延迟和磁盘空间，避免与报表查询争抢资源。","choose":"适合在很多行中读取少量列并做聚合。高频更新单笔订单、跨行事务或强制唯一约束应交给合适的事务库。","resources":"ClickHouse 开源版部署指南建议 32 GB 或更多内存，并非启动下限。按实际读取的列、同时运行的查询和分组数量测内存峰值。","sources":[["ClickHouse · 开源版部署建议","https://clickhouse.com/docs/guides/oss/best-practices/tips"],["ClickHouse · MergeTree 数据组织","https://clickhouse.com/docs/reference/engines/table-engines/mergetree-family/mergetree"],["ClickHouse · 数据复制","https://clickhouse.com/docs/reference/engines/table-engines/mergetree-family/replication"],["ClickHouse · 分布式查询","https://clickhouse.com/docs/reference/engines/table-engines/special/distributed"]]}};
const sqlSamples={"source":"ClickBench","ref":"37002d73d6697a3d5afd8eb4c341b93103ba1710","date":"2022-07-01","machine":"c6a.4xlarge","nodes":1,"tuned":false,"units":"s","paths":["mysql/results/20220701/c6a.4xlarge.json","postgresql/results/20220701/c6a.4xlarge.json","mysql/queries.sql","postgresql/queries.sql"],"queries":[{"id":1,"name":"对整表计数","mysql":[340.07,328.57,327.24],"postgres":[439.753,309.785,282.017]},{"id":4,"name":"计算用户编号的平均值","mysql":[378.64,372.17,372.63],"postgres":[32.421,5.31,5.06]},{"id":41,"name":"按站点和日期过滤后分组计数","mysql":[7.1,0.69,0.68],"postgres":[2.936,0.82,0.615]}]};
const prompts={"short":{"pitch":"运营把活动短链放进直播间。主持人刚念出优惠，大批观众就点了进来。请设计短链跳转服务，尽快把大家带到正确的活动地址。","scope":"短码已经分配，目标地址已有持久记录。只看浏览器带着短码来访，直到服务返回跳转地址。短码创建、访问统计和目标网页加载都不在本题内。","follow":"活动开始后商家临时换了落地页。有人点旧链接仍跳到原页面，你会怎样查出旧地址来自哪里，并控制它还会生效多久？","reply":"分别绕过浏览器缓存和边缘缓存，逐层比较短码对应的地址、版本与过期时间。对可能改址的跳转用可控的短缓存期限，更新时主动失效。检查旧版本的最长存活时间，已被客户端长期保存的跳转可能无法由服务器撤回。","answer":["按短码查持久映射。把热门映射放入缓存能减少查库次数，但目标变更后要处理服务端和浏览器可能保留的旧跳转。","热门短码的缓存刚好过期，大量请求同时查库。即使长期平均命中率很高，短时回源也可能把数据库的等待队列占满。","固定峰值流量，降低命中率，对照查库次数、等待和跳转成功率。真实系统再改一次目标，分别检查浏览器和服务端缓存。"],"alternative":"如果映射表不大且很少变化，可以把带版本的完整快照发到各个跳转实例，在本机查找。这样减少了访问共享缓存的网络开销，但每台机器都要留足内存，还要检测哪些实例没有及时换版。"},"video":{"pitch":"观众正在看热门赛事回放。精彩片段被分享后，很多人拖到同一处观看，画面却开始转圈。请设计点播服务，让播放器能及时拿到想看的内容。","scope":"播放器已经选好清晰度，按标识请求已编码的视频分片。源站保留原始分片，允许边缘缓存。只考察当前分片的读取，不涉及上传、转码或播放器选码率。","follow":"同样的观看人数，现在大家开始随意拖动进度条。哪些请求可能不再共享缓存，你会怎样评估源站要多留多少余量？","reply":"拖动使分片位置更分散，清晰度和内容版本也会拆开缓存键。按题设每秒 500 次请求，命中从 90% 降到 55%，每秒回源从约 50 份增到 225 份，即约 112.5 MiB/s。再留出突发、重试与协议开销的空间。","answer":["按视频、版本、清晰度和分片位置区分内容。边缘命中能省去回源，但每多一种清晰度，就可能多保存一份对应内容。","边缘节点刚上线，热门分片还没缓存。回源请求数看似不高，大分片却可能先耗尽源站带宽，导致播放器等不到下一段。","固定分片和请求率，降低命中率，核对回源量和等待。再单独放大分片检查带宽。模型未单算响应传输，实际播放还要测客户端下载速度与卡顿次数。"],"alternative":"若视频主要在固定地区播放，可以在开播前把预计热门的分片预先分发到当地节点。首批观众少等一次回源，但预测失误会浪费传输和存储，更新版本时还得处理旧内容。"},"product":{"pitch":"用户点开商品页，想同时看清商品信息和所选规格是否还有货。促销时经常出现介绍已经显示、库存却迟迟不来的情况。请设计这个详情接口。","scope":"按已选规格取商品资料与当前库存，齐全才算成功。商品资料允许复用，库存每次都要读当前值。只显示查询当时的状态，不创建订单、不预留库存。","follow":"库存服务偶尔很慢。产品团队希望先展示商品介绍，把库存位置留空。你会怎样改接口契约，才能让用户分清“暂时未知”和“已售罄”？","reply":"把库存状态明确分为有货、售罄、未知，返回查询时间和是否允许重试。库存超时先展示资料，在下单前再做权威校验。这改变了本题要求两项齐全的契约，应单独统计完整响应与降级响应。","answer":["商品与库存可以同时查询，等较慢的分支完成再组合结果。只缓存商品资料能减轻商品库压力，库存仍要承担每次查询。","若把整页结果放进同一份缓存，库存变动后，介绍仍然正确，库存却可能过期。页面返回得快也无法证明数据是当前值。","固定请求量，提高商品缓存命中率，核对库存访问量是否随之下降。再让库存查询变慢，跟踪完整响应的等待。数据新鲜度需另做并发读写测试。"],"alternative":"如果资料与库存原本就由同一个关系库维护，可以在查询中连接商品表和库存表，减少远程往返。代价是热门商品查询和库存更新共享数据库资源，拆分服务时还要重新划定访问边界。"},"notify":{"pitch":"订单状态变化后，商家希望尽快通知买家。活动开始时，很多订单会同时更新，负责发送通知的服务偶尔还会中断。请设计通知系统并说明如何判断它运转正常。","scope":"收到通知请求后，任务成功入队即可向调用方返回“已受理”。后台还要完成发送任务并确认。考察内部交付结果，不要求验证外部邮箱或手机是否实际收到通知。","follow":"营销提醒经常挤在验证码前面，导致验证码过期。怎样让紧急通知先得到处理，同时避免普通通知一直等下去？","reply":"将验证码和营销消息分队列，给两类任务各留最低消费容量，剩余容量按截止时间和等待时长调度。丢弃已过期的验证码并记录原因，分别监控两条队列最老任务的年龄。","answer":["把受理与后台发送分开计时。任务入队后调用方就能离开，积压却会占用缓冲空间，还要限定重试次数并安排失败后的处置。","发送动作已完成，消费者却在确认前中断。任务再次投递可能让同一买家收到重复通知，即使入口从未报错。","让消费者停机再恢复。把已确认、重试耗尽和截止时仍未确认的任务数相加，与入队量核对。真实系统再逐个核对通知标识，查找重复发送。"],"alternative":"可以把不同紧急程度的通知放进独立队列，各自保留最低处理能力。普通通知积压时验证码仍有机会及时发出，但闲置容量更难共享，运维也要分别制定限流和重试规则。"},"suggest":{"pitch":"用户在搜索框里刚打出几个字，页面就要给出可能想搜的词。热门节目播出时，许多人会输入相似的开头。请设计搜索联想服务，让建议跟得上输入。","scope":"只处理当前输入前缀，读取已有检索索引并返回候选词。相同条件下的候选可以缓存。不涉及建立索引、用户选词后执行的完整搜索或结果页渲染。","follow":"联想词开始按城市区分。不同地区输入相同的字，期望的建议也不同。你会怎样调整结果复用的范围，如何发现用户拿到了其他城市的建议？","reply":"把城市、语言、归一化前缀和词库版本放进缓存键。命中结果也附带城市，抽样和同城市的实时查询核对。若能跨城复用通用候选，可以只在第二阶段加入本地排序，分别测命中率和错城率。","answer":["按规范化后的前缀和必要的上下文检索候选。复用热门前缀能减少重复检索，但上下文越细，可共享的结果通常越少。","用户已经多输入了一个字，较短前缀的慢响应却最后到达。即使所有请求都成功，界面也可能把最新建议覆盖成旧结果。","固定输入速率，降低缓存命中率，查看检索次数与尾延迟。再在客户端故意颠倒响应到达顺序，检查是否只展示当前输入的候选。"],"alternative":"如果可选词表很小且更新不频繁，可以把按前缀组织的精简词表随应用下发，让设备本地查找。这样弱网下也能提示，但设备要多占内存，新热词还要等词表更新后才能出现。"},"feed":{"pitch":"用户打开首页，希望马上看到自己感兴趣的动态。大家都在讨论热门话题时，有人刷得很快，有人却长时间看着空白页。请设计首页信息流的读取服务。","scope":"用户的候选内容已经存好。收到首页请求后，先取出这位用户的候选，再按个人偏好排序并返回。发帖、候选生成和把新帖分发给关注者都不在本题内。","follow":"产品团队希望把刚刚点赞的内容立刻反映在下一次刷新里。你会怎样兼顾排序的新鲜度、重复计算和页面等待时间？","reply":"复用代价高的基础候选，按用户维护最近互动及其版本。刷新时先过滤刚看过的内容，再用新信号对有限候选重排。限定等待预算，超时回退到上版结果，并测点赞到生效的延迟。","answer":["先取得候选，再进行个性化排序。扩大候选范围可能给排序更多选择，也会增加读取量、传输量和计算工作。","候选库响应很快，排序服务却在高峰时忙不过来。此时增加读库副本无法消除排序积压，直接复用别人的排序结果还可能暴露本不该出现的内容。","固定候选读取成本，只提高排序耗时，观察排序前的等待和首页响应时间。真实试验还要评估候选覆盖和排序质量。"],"alternative":"可以预先为活跃用户计算候选的基础分数，请求到来后只结合最近行为重新排序。这样缩短在线计算路径，但要保存中间结果，用户兴趣变化时旧分数可能影响新内容的曝光。"},"chat":{"pitch":"大家在群里一起看球，进球时消息突然刷屏。发消息的人希望群友尽快看到内容，回看时也能找到原话。请设计在线群聊的消息发送服务。","scope":"从发送者通过已建立的长连接发来消息开始，服务要持久保存消息并向三位在线接收者分别转发。只核对服务端转发结果，不要求接收者已读或实现离线补发。","follow":"群友在转发途中断网，重连后既想补齐漏掉的消息，又不想看到重复内容。客户端该带回什么信息，服务端从哪里开始补发？","reply":"客户端提交会话标识和已连续收到的最后序号。服务端从持久历史补发后续消息，再衔接在线流。用稳定消息 ID 去重，有空洞时先补洞再推进游标，历史过期则重新同步快照。","answer":["每条群消息都要保存，并向所有在线接收者分别转发。并行转发能缩短等待，但服务端仍要为每份消息支付传输成本。","消息已经保存，部分接收者也收到转发，最后一条发送却失败。若直接重做整次群发，原先成功的接收者可能再次收到消息。","跟踪一条群消息，核对写入结果和转发次数。让转发环节变慢，观察等待全部完成的代价。真实系统还要对照接收者名单，防止把重复转发算作全员收到。"],"alternative":"也可以把同一网关上的接收者分成一组，群聊服务只向该网关发送一份消息，再由网关分别推送。跨机流量会减少，但网关要维护成员连接关系，还要处理某台网关失效后的重新分配。"},"image":{"pitch":"创作者上传照片后，希望尽快继续编辑相册。原图要留着供下载，相册列表还要有小图可看。假期结束时上传量会突然增加，请设计图片上传服务。","scope":"接收原图并保存，缩略图任务成功入队后即可响应。后台生成缩略图并另行保存，原图仍须可用。只处理当前图片，不涉及相册权限或后续展示。","follow":"原图已经保存，提交缩略图任务时服务却重启了。怎样找出这些缺少小图的原图，既能补做又不会覆盖用户后来替换的新图？","reply":"记录对象键和版本，定期比对原图清单与成功生成的小图清单，补投遗漏任务。按原图版本生成独立结果键并做条件写入。只有原图版本仍匹配时才更新当前缩略图指针。","answer":["先保存原图。本题原图随队列任务传给后台，缩略图写到独立位置。生产中可以改传原图位置和版本，但要补算后台回读的延迟、带宽和失败处理。","入队成功后，后台可能生成了缩略图却在保存时失败。上传接口已返回成功，若只看入口统计，就发现不了相册里的缺图。","让缩略图存储短暂停机，恢复后核对后台确认和失败量，对照原图与缩略图写入次数。实际系统再按图片标识检查两个对象都能读取。"],"alternative":"也可以把原图和缩略图任务记录写入同一个支持事务的数据库，用任务表作为队列。提交成功就能确认两者都已保存，但大图会推高日志和备份成本，后台领取任务也会占用数据库资源。"},"payment":{"pitch":"支付渠道会把订单处理结果发给商家。网络偶尔中断，渠道看不到商家的答复，客服却要知道这笔结果有没有入账。请设计商家接收回执的服务。","scope":"接收已发生的支付结果，校验事件与订单的对应关系并持久记账，提交成功后才回复渠道。这里不发起扣款。重复回执如何处理只需说明方案，另行验证。","follow":"同一笔结果被渠道重新发送，但这次带了新的投递编号。你会依据什么认定它是否已经入账，遇到金额不一致又该怎样处置？","reply":"按渠道、商户和稳定的业务交易标识核对账本，区分交易状态与投递编号。用唯一约束和原子提交避免重复入账。金额或币种冲突时保留证据、停止自动写入并发起对账。","answer":["先校验订单与事件，再提交账本，成功后才应答。可在同一事务内按稳定的业务标识检查唯一性并记账，代价是额外的索引维护和冲突处理。","记账已提交，成功回复在网络中丢失。渠道再发回执时，若只按本次请求编号判断，就可能给同一业务结果记两次账。","让记账节点停机，跟踪失败请求是否仍被当成成功。真实系统还要重放重复回执、并发提交并核对账本，模拟吞吐不能证明幂等。"],"alternative":"可以把校验通过的回执作为不可变的账本条目追加保存，提交后回复渠道，再异步生成查询视图。这样便于审计和重建，但查询结果可能落后，追加时仍要防止同一业务结果重复入账。"},"clicks":{"pitch":"广告投放团队想及时了解用户点击情况，事后还得拿原始明细核对异常。热门活动开始时点击量会猛增。请设计点击接收与处理服务，并说明怎样判断有没有漏记。","scope":"接收点击事件，入队成功即可返回。后台对事件流逐条处理，为每条点击保留归档明细。不做广告竞价、归因或结算，也不能通过丢掉部分事件来代替聚合。","follow":"报表已经发布，断网设备才补传了更早发生的点击。你会把它们算进哪个时间段，怎样让看过旧报表的人知道结果发生了变化？","reply":"按事件发生时间归入原窗口，另存接收时间。明确允许迟到的期限，期限内更新带版本的报表，超期则发布更正记录。用事件 ID 去重，向下游说明哪一期数据发生了变化。","answer":["把受理速度和归档速度分开看。流处理可以补充字段，仍要为每条输入保留明细。若等到窗口结束才一起输出，会增加等待并让写入集中到达。","归档端中断时，入口可能仍然成功。若恢复后处理速度只够应付新流量，旧积压就无法清空，最终仍可能超过保留期限。","关闭过滤，注入归档故障后查看入队、确认、重试耗尽与未确认量。实际系统按事件标识核对原始明细，避免重复和遗漏恰好抵消。"],"alternative":"可以把点击分批写入不可变文件，每条点击仍保留为一条独立记录，再从文件生成统计表。这样减少了小对象写入，但报表要等文件封存，重放时也要识别已经处理过的批次。"}};
const serviceSample={"node":"v24.22.3","platform":"win32","arch":"x64","bytes":929,"warm":50000,"batch":100000,"samples":[{"cpuUs":3.75,"elapsedUs":3.76,"rssMiB":44.08203125},{"cpuUs":3.28,"elapsedUs":3.3,"rssMiB":44.09765625},{"cpuUs":3.28,"elapsedUs":3.36,"rssMiB":44.10546875},{"cpuUs":4.06,"elapsedUs":3.93,"rssMiB":44.11328125},{"cpuUs":3.13,"elapsedUs":3.24,"rssMiB":44.140625}],"checksum":19800000};
// Monochrome line icons share the page's high-contrast palette.
const paths={
  cap:'M2 9 12 4 22 9 12 14ZM6 11v6q6 4 12 0v-6M22 9v7',
  receipt:'M5 4h4v3h6V4h4v17H5zM9 4a3 3 0 0 1 6 0M8 14l3 3 5-6',
  target:'M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4M12 12l9-9M21 3h-5M21 3v5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  server:'M3 3h18v7H3zM3 14h18v7H3zM6 6.5h.1M6 17.5h.1M11 6.5h7M11 17.5h7',
  dashboard:'M3 4h7v9H3zM14 4h7v5h-7zM3 17h7v3H3zM14 13h7v7h-7z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.3',
  people:'M9 12a4 4 0 1 1 .1 0M2 21v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 4a4 4 0 0 1 0 8M18 15a6 5 0 0 1 4 5v1',
  wallet:'M4 6l13-3v4M21 11V7H3v14h18v-5m-6-5h7v5h-7Z',
  chevron:'M6 9l6 6 6-6',next:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  undo:'M3 10l5-5m-5 5 5 5M3 10h11a6 6 0 0 1 0 12',redo:'M21 10l-5-5m5 5-5 5m5-5H10a6 6 0 0 0 0 12',
  cursor:'m4 3 16 9-7 1.5L10 21Z',hand:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-4-7a1.8 1.8 0 0 1 3-1l2 3',
  layout:'M3 4h7v6H3zm11 10h7v6h-7ZM6.5 10v5a2 2 0 0 0 2 2H14m0-13h7v6h-7zm3.5 6v4',
  connect:'M4.5 18a2.5 2.5 0 1 0 0 .1M19 3a2.5 2.5 0 1 0 .1 0M7 18h4q2 0 2-2V8q0-2 2-2h1.5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
  panel:'M3 4h18v16H3zM9 4v16',panelRight:'M3 4h18v16H3zM15 4v16',
  fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z',
  expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',shrink:'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  external:'M14 4h6v6m0-6-10 10M9 5H4v15h15v-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',upload:'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  play:'m7 4 13 8-13 8Z',pause:'M8 5v14m8-14v14',stop:'M5 5h14v14H5z',
  check:'m4 12 5 5L20 6',warning:'M12 3 2 21h20ZM12 9v5m0 3v.1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
  gauge:'M3 18a10 10 0 1 1 18 0ZM12 14l5-6M6 11l1 1M12 6v1',sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0m8 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  more:'M5 12h.2m6.7 0h.2m6.7 0h.2',book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  pulse:'M2 12h5l3-9 4 18 3-9h5',compare:'M3 6h12m-4-4 4 4-4 4m10 8H9m4-4-4 4 4 4M5 12v8M19 4v8',
  copy:'M9 9h12v12H9ZM5 15H3V3h12v2',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  edit:'m4 16 13-13 4 4-13 13-5 1zm10-10 4 4',time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  bolt:'M13 2 4 14h7l-1 8 10-13h-7z',steady:'M2 12h20',spike:'M2 17h6V6h8v11h6',
  ramp:'M3 18 21 6',wave:'M2 12q5-14 10 0t10 0',trace:'M3 15l4-7 4 8 4-12 6 14',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  radio:'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7q-5 5 0 10m10 0q5-5 0-10M4 4q-8 8 0 16m16 0q8-8 0-16',
  route:'M3 9h6v6H3zm12-6h6v6h-6zm0 12h6v6h-6zM9 12h3V6h3m-3 6v6h3',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  code:'M7 7l-5 5 5 5m10 0 5-5-5-5m-3-4-4 18',
  cpu:'M5 5h14v14H5zm4 4h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  lambda:'M4 20 10 8m-4-5h5l7 17h4M3 20h4l4-8',
  layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  cloud:'M7 19a5 5 0 1 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1 0 8Z',
  db:'M4 6a8 3 0 1 0 16 0A8 3 0 1 0 4 6M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  mysql:'M2 5Q6 3 11 6q6-1 8 6l3 3-4-1q-3-3-7-2l-3 4-1-4Q6 8 2 5ZM15 14q1 4 7 6-6 0-9-3M9 8h.1',
  postgres:'M8 16q-4 5-5-5T12 4q12-3 8 8l-2 3m-9-2Q5 5 12 5t3 9q-1 8-3 8t-1-9q-4 1-6 5 4 1 5-1M14 14q3 5 7 2m-11-7h.2m5-1h.2',
  leaf:'M12 22V8m0 11Q2 16 12 2q10 14 0 17Z',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10',
  ring:'M1 12Q12 1 23 12 12 23 1 12ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  queue:'M3 6v12m6-9v6m6-6v6m6-9v12M6 4h12M6 20h12',
  share:'M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0m0 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 11l6-5m-6 7 6 5',
  stream:'M2 7c7-8 13 8 20 0M2 12c7-8 13 8 20 0M2 17c7-8 13 8 20 0',
  spark:'M13 2l1 7 8 1-7 4 1 7-6-5-7 3 3-7-4-5 8 1Z',
  bucket:'M3 5a9 3 0 1 0 18 0A9 3 0 1 0 3 5M3 5l3 15q6 3 12 0l3-15M6 15q6 3 12 0',
  dots:'M4 7h.1M14 4h.1M10 12h.1M19 11h.1M5 19h.1M16 18h.1',bars:'M4 4v16m5-16v16m5-16v16m5-16v10'
};
const signs={
  kafka:'<g fill="var(--control)" stroke="currentColor" stroke-width="2"><path d="M9 5v14m1-7 8-5m-8 5 8 5"/><circle cx="9" cy="12" r="3.4"/><circle cx="9" cy="3.5" r="2.3"/><circle cx="9" cy="20.5" r="2.3"/><circle cx="18" cy="7" r="2.3"/><circle cx="18" cy="17" r="2.3"/></g>',
  redis:'<g fill="currentColor"><path d="M1 15l11 4 11-4v3l-11 4-11-4zm0-5 11 4 11-4v3l-11 4-11-4z"/><path d="m1 7 11-5 11 5-11 5z"/><path fill="#fff" d="m6 7 3-1 3 1-3 1zm7 0 4-1v2z"/></g>',
  rabbit:'<path fill="currentColor" fill-rule="evenodd" d="M3 2h4v8h4V2h4v8h5q2 0 2 2v8q0 2-2 2H5q-2 0-2-2zm12 11v4h4v-4z"/>'
};
function icon(key) {
  const w=['more','dots'].includes(key)?4:key==='pause'?3:1.8;
  return '<svg class="li" aria-hidden="true" viewBox="0 0 24 24" fill="none">'+(signs[key]||
    '<path d="'+paths[key]+'" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+
    (['play','stop'].includes(key)?' fill="currentColor"':'')+'/>')+'</svg>';
}
function emblem(type) {
  const c=L.catalog[type];
  return '<span class="emblem '+c.color+'">'+icon(c.icon)+'</span>';
}

const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=value=>JSON.parse(JSON.stringify(value));
const pretty=(v,max=1)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:max}):'—';
const percent=(v,places=1)=>v>0&&v<10**(-places)?'<'+10**(-places)+'%':pretty(v,places)+'%';
const short=v=>v>=1e6?pretty(v/1e6,2)+'M':v>=10000?pretty(v/1000,1)+'k':pretty(v,0);
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const storageKey='yunchuan.design.v1';
const query=new URLSearchParams(location.search).get('example');
const caseId=Number(new URLSearchParams(location.search).get('case'));
let exercise=Number.isInteger(caseId)&&caseId>=1&&caseId<=studyCases.length?L.activity(caseId):null;
if (exercise) exercise.design.name=studyCases[caseId-1].title;
const historyLimit=60, undo=[],redo=[];
let preview=!!exercise||L.own(L.examples,query),storageError=false;
function loadProject() {
  if (exercise) return L.validate(exercise.design);
  if (preview) return L.example(query);
  try {
    const raw=localStorage.getItem(storageKey);
    if (raw) return L.validate(JSON.parse(raw));
  } catch {storageError=true;}
  return L.example();
}
let design=loadProject(), analysis=L.analyze(design), modelIssues=L.preflight(design);
const defaultSelection=d=>d.nodes.find(n=>L.familyOf(n)==='db')?.id||d.nodes[0]?.id||null;
let selected=exercise?.target||defaultSelection(design);
let tab='node', mode='select', wireStart=null, result=null, baseline=null, simulation=null, simTimer, playTimer, cursor=null;
let sheetKind='', messageTimer, lastEdit=null, chartMode='rate', autoFit=true;
const stage=$('#viewport'), studio=$('#main'), sheet=$('#sheet');
const narrow=matchMedia('(max-width: 1050px)'),phone=matchMedia('(max-width: 660px)');
const compact=matchMedia('(max-width: 900px)'), landscape=matchMedia('(max-height: 560px)');
const getNode=id=>design.nodes.find(n=>n.id===id);
const getEdge=id=>design.edges.find(e=>e.id===id);
const outEdges=id=>design.edges.filter(e=>e.from===id);
const unique=prefix=>{let i=1;while(getNode(prefix+i)||getEdge(prefix+i))i++;return prefix+i;};
function toast(message,warning=false) {
  const bar=$('#message');
  bar.hidden=false;bar.classList.toggle('warn',warning);bar.textContent=message;
  clearTimeout(messageTimer);messageTimer=setTimeout(()=>bar.hidden=true,warning?5300:3100);
}
function save(persist=true) {
  const label=$('#save-state');
  if(interview){saveInterview(label,persist);return;}
  if(preview) {
    label.innerHTML='<button class="plain" data-action="save-preview" title="此示例独立于本机草稿，点击保存">'+icon('copy')+'保存为草稿</button>';
    return;
  }
  if(persist&&!storageError) {
    try {localStorage.setItem(storageKey,JSON.stringify(design));}
    catch {storageError=true;}
  }
  label.innerHTML=storageError?icon('warning')+'请导出保存':icon('check')+'已保存';
  label.title=storageError?'本地存储不可用或草稿损坏，请导出 JSON':'仅保存在当前浏览器';
}
function updateTop() {
  $('#project-name').textContent=design.name;
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
  const options=['steady','spike','ramp'];
  if(!options.includes(design.flow.mode)) options.push(design.flow.mode);
  $('#modes').innerHTML=options.map(key=>`<button type="button" data-flow-mode="${key}" class="plain" aria-pressed="${design.flow.mode===key}">${icon(key)}${L.modes[key]}</button>`).join('');
  $('#traffic span').textContent=design.flow.mode==='trace'?'流量设置':short(analysis.base)+' RPS';
  $('#traffic').title='配置输入流量，峰值 '+pretty(analysis.peak)+' RPS';
  updateExercise();
  paintInterviewBar();
}
function recompute() {analysis=L.analyze(design);modelIssues=L.preflight(design);}
function currentState(){return {design:clone(design),selected,tab};}
function change(next,{selection=selected,pane=tab,fit=false,visual=false,merge='',skipFields=false}={}) {
  let clean;
  try {clean=L.validate(next);}
  catch (e) {toast(e.message,true);renderFields();return false;}
  if(interview&&!allowsInterviewChange(clean))return false;
  const stamp=Date.now();
  if(!merge||!lastEdit||lastEdit.key!==merge||stamp-lastEdit.stamp>800) {
    undo.push(currentState());
    if(undo.length>historyLimit) undo.shift();
  }
  lastEdit={key:merge,stamp};redo.length=0;
  design=clean;selected=selection;tab=pane;
  applyChange(fit,visual,skipFields);
  return true;
}
function edit(fn,options={}) {const next=clone(design);fn(next);return change(next,options);}
function applyChange(fit,visual=false,skipFields=false,persist=true) {
  if(!visual) {stopPlay();cancelRun();result=null;}
  recompute();save(persist);updateTop();drawCanvas();
  if(fit) fitView();
  if(!skipFields) renderFields();
  if(!visual) queueSimulation();
  else updateNodeMetrics();
  refreshSurface();
}
function travel(back) {
  const src=back?undo:redo,dst=back?redo:undo;
  if(!src.length) return;
  dst.push(currentState());
  const state=src.pop();
  design=state.design;selected=state.selected;tab=state.tab;
  lastEdit=null;setMode('select');applyChange(true);
}
function choose(id,open=true) {
  selected=id;tab=id?'node':'flow';lastEdit=null;
  highlight();renderFields(true);
  if(open) showPanel('inspector');
}
function showPanel(which) {
  if(studio.classList.contains('wide'))$('#expand').click();
  studio.classList.remove(which+'-closed');
  if(which==='palette'?compact.matches:narrow.matches) {
    studio.classList.remove('show-palette','show-inspector');
    studio.classList.add('show-'+which);$('#veil').hidden=false;
  }
}
function hidePanels() {
  studio.classList.remove('show-palette','show-inspector');$('#veil').hidden=true;
}
function togglePanel(which) {
  const overlay=which==='palette'?compact.matches:narrow.matches;
  if (overlay) {
    if(studio.classList.contains('show-'+which)) hidePanels();
    else showPanel(which);
  } else studio.classList.toggle(which+'-closed');
}
function removeSelected() {
  if(!selected) return;
  if(isAnchor(selected)){toast('这是题目给定的端点。可以更换同类技术、配置部署或修改连线。',true);return;}
  const edge=getEdge(selected);
  edit(d=>{
    d.nodes=d.nodes.filter(n=>n.id!==selected);
    d.edges=d.edges.filter(e=>e.id!==selected&&e.from!==selected&&e.to!==selected);
  },{selection:null,pane:'node'});
  hidePanels();toast((edge?'连线':'组件及相关连线')+'已删除，可撤销');
}
function setProject(next,keepExercise=false) {
  if(interview&&!allowsInterviewChange(next))return;
  setMode('select');
  if(!keepExercise)exercise=null;
  const id=defaultSelection(next);
  if(change(next,{selection:id,pane:'node',fit:true})) {
    closeSheet();hidePanels();$('#fields').scrollTop=0;
    toast(next.name+' · 已载入，原设计可撤销');
  }
}
function savePreview() {
  let previous=null;
  try { const data=localStorage.getItem(storageKey);if(data)previous=L.validate(JSON.parse(data)); } catch {}
  if (previous) undo.push({design:previous,selected:previous.nodes[0]?.id,tab:'node'});
  preview=false;history.replaceState(null,'',location.pathname);save();updateTop();
  toast(storageError?'本地存储不可用，请导出设计':'已保存当前示例，原草稿可撤销',storageError);
}
function syncIcons(root=document) {
  for(const i of root.querySelectorAll('[data-icon]')) i.outerHTML=icon(i.dataset.icon);
}

const camera={x:0,y:0,z:1};
let gesture=null,spaceHeld=false,hoverTarget=null;
const world=$('#world'),lines=$('#lines'),cards=$('#cards');
const size=()=>phone.matches?{w:154,h:84}:{w:158,h:landscape.matches?78:100};
const point=n=>phone.matches?{x:n.y*.92,y:n.x*.54}:{x:n.x,y:n.y*(landscape.matches?.67:1)};
const modelPoint=(x,y)=>phone.matches?{x:y/.54,y:x/.92}:{x,y:y/(landscape.matches?.67:1)};
function toWorld(x,y) {
  const rect=stage.getBoundingClientRect();
  return {x:(x-rect.left-camera.x)/camera.z,y:(y-rect.top-camera.y)/camera.z};
}
function transform() {
  world.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;
  stage.style.backgroundPosition=`${camera.x}px ${camera.y}px`;
  stage.style.backgroundSize=`${Math.max(10,20*camera.z)}px ${Math.max(10,20*camera.z)}px`;
  $('#scale').textContent=Math.round(camera.z*100)+'%';
}
function fitView() {
  autoFit=true;
  if(!stage.clientWidth||!stage.clientHeight)return;
  const pts=design.nodes.map(point),{w,h}=size();
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const left=pts.length?Math.min(...xs)-w/2:-w/2,top=pts.length?Math.min(...ys)-h/2:-h/2;
  const width=pts.length?Math.max(...xs)+w/2-left:w,height=pts.length?Math.max(...ys)+h/2-top:h;
  const sw=stage.clientWidth,sh=stage.clientHeight;
  const pad=phone.matches?20:54;
  camera.z=clamp(Math.min((sw-pad)/width,(sh-(phone.matches?72:landscape.matches?62:100))/height),.12,phone.matches?1.04:1.23);
  camera.x=sw/2-(left+width/2)*camera.z;
  camera.y=(sh-24)/2-(top+height/2)*camera.z;
  transform();
}
function zoomTo(z,x=stage.clientWidth/2,y=stage.clientHeight/2) {
  autoFit=false;
  z=clamp(z,.12,2.4);
  camera.x=x-(x-camera.x)*z/camera.z;camera.y=y-(y-camera.y)*z/camera.z;
  camera.z=z;transform();
}
function ensureVisible(id) {
  const n=getNode(id);if(!n) return;
  const p=point(n),x=camera.x+p.x*camera.z,y=camera.y+p.y*camera.z;
  if(x<80||x>stage.clientWidth-80||y<60||y>stage.clientHeight-60) {
    camera.x=stage.clientWidth/2-p.x*camera.z;camera.y=stage.clientHeight/2-p.y*camera.z;
    autoFit=false;transform();
  }
}
function autoLayout() {
  const {order,out}=L.graph(design),columns=[],depth=new Map();
  for (const n of order) {
    const d=depth.get(n.id)||0;
    (columns[d]??=[]).push(n.id);
    for (const e of out.get(n.id)) depth.set(e.to,Math.max(depth.get(e.to)||0,d+1));
  }
  edit(d=>{
    for(const column of columns) column.sort((a,b)=>getNode(a).y-getNode(b).y);
    for(const n of d.nodes) {const x=depth.get(n.id)||0,items=columns[x];n.x=x*236;n.y=(items.indexOf(n.id)-(items.length-1)/2)*200;}
  },{fit:true,visual:true});
}
function nodeDetail(n) {
  const p=n.p;
  if(L.isSource(n)) return design.flow.mode==='trace'?pretty(p.rps/analysis.base*100)+'% 输入':pretty(p.rps)+' RPS';
  if(L.familyOf(n)==='cache')return pretty(p.hit,2)+'% 命中率';
  if(n.type==='kafka') return p.partitions+' 分区 · '+p.consumers+' 消费者';
  if(L.isBroker(n))return p.consumers+' 消费者 · 预取 '+(p.prefetch||'∞');
  if(L.familyOf(n)==='db')return p.copies+' 实例 · '+p.lanes+' 并发';
  if(n.type==='lb')return p.policy==='split'?'按权重分流':L.policies[p.policy];
  return p.copies+' 实例 · '+p.lanes+' 并发';
}
function nodeHTML(n) {
  const {w,h}=size(),pos=point(n),p=n.p;
  const input=L.isSource(n)?'':`<button class="pin inlet" data-pin="in" aria-label="连入${esc(n.name)}" title="连接到此组件"></button>`;
  return `<div class="block" data-node="${n.id}" style="left:${pos.x-w/2}px;top:${pos.y-h/2}px;width:${w}px;height:${h}px">
    <button class="node-face" title="${esc(n.name)} · ${esc(nodeDetail(n))} · ${esc(placementTitle(analysis.plan.nodes.get(n.id)))}">
      <span class="node-top">${stackedPart(n,analysis.plan.nodes.get(n.id).initial)}<span class="node-text"><strong>${esc(n.name)}</strong><small>${locationLabel(n)}</small></span></span>
      <span class="node-bottom"></span>
      ${isAnchor(n.id)?'<span class="drill-anchor">'+(L.isSource(n)?'输入':n.id==='original'?'原图':'交付')+'</span>':''}
      <span class="bottleneck node-alert" hidden></span>
      ${p.fault&&p.fault!=='off'?`<span class="fault-tag" title="${L.faults[p.fault]}">${icon('warning')} ${p.at}s</span>`:''}
    </button>${input}
    <button class="pin outlet" data-pin="out" aria-label="从${esc(n.name)}连线" title="拖到下一个组件，或点此再点下游"></button>
  </div>`;
}
function updateNodeMetrics() {
  for (const card of cards.children) {
    const n=getNode(card.dataset.node);if(!n) continue;
    const stat=result?.nodes[n.id],t=cursor==null?null:stat?.timeline[cursor];
    const c=analysis.plan.nodes.get(n.id);
    if(!c.source&&!c.managed){
      const workload=result?.resources.workloads[n.id];
      const count=t?.up??workload?.peakOnline??c.initial;
      const top=card.querySelector('.node-top');
      top.querySelector('.node-text small').innerHTML=locationLabel(n,count,t!=null,t?.hosts??workload?.peakHosts);
      const stack=top.querySelector('.replica-stack');
      if(stack&&+stack.dataset.size!==count)stack.outerHTML=stackedPart(n,count);
    }
    const value=t?t.usage:stat?.peakUsage;
    const isSource=L.isSource(n), offline=t&&!isSource&&!t.up;
    const key=!hintsOn?'safe':offline?'danger':value>=.97?'hot':value>=.8?'warm':'safe';
    card.classList.toggle('offline',hintsOn&&!!offline);
    const bottom=card.querySelector('.node-bottom');
    bottom.className='node-bottom '+key;
    const rate=t?t.in:stat?stat.arrived/design.flow.seconds:analysis.stat.get(n.id).ratio*analysis.base;
    if(isSource) {
      const f=design.flow;
      bottom.innerHTML=`<span class="origin">${icon(f.mode)} ${L.modes[f.mode]}</span><b>${cursor==null?f.seconds+' s':short(rate)+'/s'}</b>`;
    } else {
      const label=offline?'离线':t?.slow?'变慢':value==null?'—':percent(value*100,0);
      bottom.innerHTML=`<span class="rate">${short(rate)}<small> /s</small></span><i class="meter"><i style="width:${Math.min(100,(value||0)*100)}%"></i></i><b>${label}</b>`;
      bottom.title=t?`本秒到达 ${t.in} 次，待处理 ${t.q}，使用率 ${label}`:
        `${stat?'总到达量 ÷ 输入时长':'预计每秒到达量'}，右侧为峰值并发使用率。${stat?'最高等待 '+stat.peakWait+'，最高未确认 '+stat.peakBuffer:''}`;
    }
  }
}
function port(n,output) {
  const p=point(n),{w,h}=size(),side=output?1:-1;
  return phone.matches?{x:p.x,y:p.y+side*h/2}:{x:p.x+side*w/2,y:p.y};
}
// Edges normally exit right and enter left. Fold backwards links around
// cards. In portrait the same geometry is rotated with top/bottom ports.
function curve(a,b) {
  const rotate=phone.matches;
  const u=rotate?a.y:a.x,v=rotate?a.x:a.y,x=rotate?b.y:b.x,y=rotate?b.x:b.y;
  const xy=(m,n)=>rotate?`${n},${m}`:`${m},${n}`;
  let path,labelV=(v+y)/2;
  if (x-u>=28) {
    const gap=(x-u)*.54;
    path=`M${xy(u,v)}C${xy(u+gap,v)} ${xy(x-gap,y)} ${xy(x,y)}`;
  } else {
    const r=26;
    if(Math.abs(y-v)<(rotate?166:110)) labelV=Math.min(v,y)-(rotate?114:82);
    path=`M${xy(u,v)}C${xy(u+r*2,v)} ${xy(u+r*2,labelV)} ${xy(u,labelV)}L${xy(x,labelV)}C${xy(x-r*2,labelV)} ${xy(x-r*2,y)} ${xy(x,y)}`;
  }
  return {path,center:rotate?{x:labelV,y:(x+u)/2}:{x:(x+u)/2,y:labelV}};
}
function edgeTitle(e) {
  const n=getNode(e.from),p=n.p;
  if (p.policy==='split')return percent(100*analysis.links.get(e.id).share,1);
  if (e.calls>1) return '× '+e.calls;
  if (L.familyOf(n)==='cache')return '回源 '+percent(100-p.hit,1);
  if (L.familyOf(n)==='stream'&&p.keep<100)return '通过 '+percent(p.keep,1);
  return L.outName(n,e);
}
function drawLinks() {
  const vertical=phone.matches;
  const markup=design.edges.map(e=>{
    const from=getNode(e.from),to=getNode(e.to),a=port(from,true),b=port(to,false);
    if(vertical)b.y-=6;else b.x-=6;
    const {path,center:c}=curve(a,b);
    const raw=edgeTitle(e),label=[...raw].length>8?[...raw].slice(0,6).join('')+'…':raw;
    const length=[...label].reduce((l,c)=>l+(c.charCodeAt(0)<128?6.7:11.5),0)+10;
    const title=esc(from.name+' → '+to.name+' · '+raw+' · '+L.outName(from,e)+'，点选编辑');
    const arrow=vertical?`M${b.x-3.5} ${b.y-6}l3.5 6 3.5-6`:`M${b.x-6} ${b.y-3.5}l6 3.5-6 3.5`;
    return `<g data-edge="${e.id}" role="button" tabindex="0" aria-label="${title}" class="wire${hintsOn&&analysis.bottleneck?.id===e.id?' bound':''}">
      <title>${title}</title><path class="wire-hit" d="${path}"/><path class="road" d="${path}"/><path class="arrowhead" d="${arrow}"/>
      <circle r="3.2" class="packet"><animateMotion dur="1.65s" repeatCount="indefinite" path="${path}"/></circle>
      <g transform="translate(${c.x},${c.y})" class="edge-word"><rect x="${-length/2}" y="-10" width="${length}" height="20" rx="5"/><text y="4" text-anchor="middle">${esc(label)}</text></g></g>`;
  }).join('');
  lines.innerHTML=markup+'<path class="guide" d=""/>';
  paintGraph();
}
function highlight() {
  for(const card of cards.children) {
    card.classList.toggle('chosen',card.dataset.node===selected);
    card.classList.toggle('linking',card.dataset.node===wireStart);
    card.classList.toggle('target',card.dataset.node===hoverTarget);
  }
  for(const line of lines.querySelectorAll('[data-edge]')) line.classList.toggle('chosen',line.dataset.edge===selected);
}
function drawCanvas() {
  cards.innerHTML=design.nodes.map(nodeHTML).join('');drawLinks();highlight();updateNodeMetrics();
  const empty=!design.nodes.length;
  $('#blank').hidden=!empty;$('#canvas-help').hidden=empty;
  if(empty) $('#blank').innerHTML=`${icon('layout')}<h2>从一个输入开始</h2><p>添加组件，再从输出圆点连到下游。</p><button class="solid" data-action="first">${icon('plus')}添加 HTTP 请求</button> <button data-action="examples">选择示例</button>`;
}
function setMode(next,start=null) {
  mode=next;wireStart=start;hoverTarget=null;
  stage.dataset.mode=next;
  for(const el of all('[data-mode].mode'))el.setAttribute('aria-pressed',String(el.dataset.mode===next));
  const hint=$('#wire-prompt');
  hint.hidden=mode!=='connect';
  if(!hint.hidden) hint.innerHTML=`<span>${start?'点选下游组件':'先点选输出组件'}</span><button class="plain" data-action="cancel-wire" aria-label="取消连线">${icon('close')}</button>`;
  lines.querySelector('.guide')?.setAttribute('d','');
  highlight();
}
function connect(from,to) {
  const id=unique('e');setMode('select');
  if(edit(d=>d.edges.push(L.makeEdge(id,from,to)),{selection:id,pane:'node'}))toast('已连接，点选连线可调整数据和网络延迟');
}
// Preserve free placement, but separate adjacent ports so a newly dropped
// component cannot cover its neighbour's only connection handle.
function avoidOverlap(pos,except=null) {
  const rest=design.nodes.filter(n=>n.id!==except);
  const clear=p=>rest.every(n=>Math.abs(n.x-p.x)>=184||Math.abs(n.y-p.y)>=169);
  if(clear(pos))return pos;
  const candidates=rest.flatMap(n=>[
    {x:n.x-230,y:pos.y},{x:n.x+230,y:pos.y},
    {x:pos.x,y:n.y-188},{x:pos.x,y:n.y+188}
  ]).filter(clear);
  const dist=p=>Math.hypot(p.x-pos.x,p.y-pos.y);
  return candidates.sort((a,b)=>dist(a)-dist(b))[0]||pos;
}
function addComponent(type,pos,copyOf,on,changes) {
  if (!L.own(L.catalog,type)) return;
  const id=unique('n'),next=getNode(selected)||design.nodes.at(-1);
  let place=pos?modelPoint(pos.x,pos.y):next?{x:next.x+236,y:next.y}:{x:0,y:0};
  if(copyOf)place={x:copyOf.x,y:copyOf.y+182};
  const {x,y}=avoidOverlap(place);
  const item=copyOf?{...clone(copyOf),id,x,y,name:(copyOf.name.slice(0,43)+' 副本')}:
    L.makeNode(id,type,Math.round(x),Math.round(y));
  if(on)item.on=[on];
  if(changes){Object.assign(item.p,changes.p);if(changes.tune)item.tune=changes.tune;}
  if(!copyOf) {
    const count=design.nodes.filter(n=>n.type===type).length;
    if(count) item.name+=' '+(count+1);
  }
  setMode('select');
  if(edit(d=>d.nodes.push(item),{selection:id,fit:!pos,pane:'node'})) {
    $('#fields').scrollTop=0;hidePanels();if(surface==='map')ensureVisible(id);
    if(!pos&&!L.isSource(item)&&design.nodes.length>1)toast('已添加 '+item.name+'，从上游圆点拖到这里即可连线');
  }
}

function handleNode(id,action) {
  if(wireStart) {if(wireStart===id)setMode('select');else connect(wireStart,id);return;}
  if(action==='out'||mode==='connect') return setMode('connect',id);
  choose(id);
}
function initCanvas() {
  stage.addEventListener('wheel',e=>{
    if(e.target.closest('.floating')) return;
    e.preventDefault();
    const rect=stage.getBoundingClientRect();
    zoomTo(camera.z*Math.exp(-e.deltaY*.0016),e.clientX-rect.left,e.clientY-rect.top);
  },{passive:false});
  stage.addEventListener('pointerdown',e=>{
    if(gesture||e.button>1||e.target.closest('.floating'))return;
    const node=e.target.closest('[data-node]')?.dataset.node,edge=e.target.closest('[data-edge]')?.dataset.edge;
    const pin=e.target.closest('[data-pin]')?.dataset.pin;
    const pan=spaceHeld||mode==='hand'||e.button===1;
    const type=pan?'pan':pin==='out'?'wire':node?'move':edge?'edge':'pan';
    const n=getNode(node);
    gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,type,node,edge,pin,pan,moved:false,
      camera:{...camera},original:n?{x:n.x,y:n.y}:null};
    stage.setPointerCapture(e.pointerId);
    if(type==='pan') stage.classList.add('moving');
    if(type==='wire') setMode('connect',node);
  });
  stage.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.id) return;
    const g=gesture,dx=e.clientX-g.sx,dy=e.clientY-g.sy;
    if(!g.moved&&Math.hypot(dx,dy)<4)return;
    g.moved=true;
    if(g.type==='pan') {
      autoFit=false;camera.x=g.camera.x+dx;camera.y=g.camera.y+dy;transform();
    } else if(g.type==='move'&&mode!=='connect') {
      const n=getNode(g.node);if(!n)return;
      const d=modelPoint(dx/camera.z,dy/camera.z);
      n.x=Math.round(g.original.x+d.x);n.y=Math.round(g.original.y+d.y);
      const p=point(n),el=cards.querySelector('[data-node="'+g.node+'"]');
      el.style.left=(p.x-size().w/2)+'px';el.style.top=(p.y-size().h/2)+'px';
      el.classList.add('dragging');drawLinks();highlight();
    } else if(g.type==='wire') {
      const b=toWorld(e.clientX,e.clientY);
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node]')?.dataset.node;
      hoverTarget=over&&over!==g.node?over:null;highlight();
      const target=hoverTarget?port(getNode(hoverTarget),false):b;
      lines.querySelector('.guide')?.setAttribute('d',curve(port(getNode(g.node),true),target).path);
    }
  });
  function finish(e) {
    if(!gesture||e.pointerId!==gesture.id)return;
    const g=gesture;gesture=null;stage.classList.remove('moving');
    // Touch browsers may retarget the synthesized click to a newly opened
    // inspector or its backdrop. Never consume the next independent gesture.
    if(e.type==='pointerup'&&e.pointerType!=='mouse') {
      const guard=new AbortController();
      const clear=()=>guard.abort();
      document.addEventListener('click',ev=>{
        if(ev.detail!==0) {ev.preventDefault();ev.stopImmediatePropagation();}
        clear();
      },{capture:true,signal:guard.signal});
      document.addEventListener('pointerdown',clear,{capture:true,signal:guard.signal});
      setTimeout(clear,500);
    }
    if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
    const aborted=e.type!=='pointerup';
    if(g.type==='move'&&g.moved&&mode!=='connect') {
      const n=getNode(g.node);if(!n)return;
      const pos=avoidOverlap({x:n.x,y:n.y},n.id);Object.assign(n,g.original);
      if(aborted){drawCanvas();return;}
      autoFit=false;
      if(!edit(d=>Object.assign(d.nodes.find(node=>node.id===g.node),pos),{selection:g.node,pane:'node',visual:true}))drawCanvas();
      return;
    }
    if(aborted){setMode('select');return;}
    if(g.type==='wire') {
      if(g.moved&&hoverTarget) connect(g.node,hoverTarget);
      else if(g.moved) setMode('select');
      return;
    }
    if(g.moved||g.pan)return;
    if(g.node) handleNode(g.node,g.pin);
    else if(g.edge) {setMode('select');choose(g.edge);}
    else if(mode==='connect')setMode('select');
    else choose(null,false);
  }
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(evt,finish);
  cards.addEventListener('click',e=>{
    if(e.detail!==0)return;
    const block=e.target.closest('[data-node]');
    if(block)handleNode(block.dataset.node,e.target.closest('[data-pin]')?.dataset.pin);
  });
  stage.addEventListener('keydown',e=>{
    const edge=e.target.closest('[data-edge]');
    if(edge&&['Enter',' '].includes(e.key)){e.preventDefault();choose(edge.dataset.edge);}
  });
  stage.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-design-node')){e.preventDefault();e.dataTransfer.dropEffect='copy';stage.classList.add('receiving');}};
  stage.ondragleave=e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('receiving');};
  stage.ondrop=e=>{
    e.preventDefault();stage.classList.remove('receiving');
    const type=e.dataTransfer.getData('application/x-design-node');
    if(L.own(L.catalog,type))addComponent(type,toWorld(e.clientX,e.clientY));
  };
  $('#minus').onclick=()=>zoomTo(camera.z/1.2);
  $('#plus').onclick=()=>zoomTo(camera.z*1.2);
  $('#scale').onclick=()=>zoomTo(1);
  $('#fit').onclick=fitView;$('#arrange').onclick=autoLayout;
  $('#expand').onclick=()=>{
    const big=studio.classList.toggle('wide');
    $('#expand').innerHTML=icon(big?'shrink':'expand');$('#expand').title=big?'恢复面板':'展开画布';
    $('#expand').setAttribute('aria-label',$('#expand').title);
    requestAnimationFrame(fitView);
  };
  for(const button of all('.mode'))button.onclick=()=>setMode(button.dataset.mode);
  phone.addEventListener('change',()=>{hidePanels();drawCanvas();fitView();});
  landscape.addEventListener('change',()=>{drawCanvas();fitView();});
  narrow.addEventListener('change',hidePanels);
  compact.addEventListener('change',hidePanels);
  new ResizeObserver(()=>{if(autoFit)fitView();}).observe(stage);
}

const fields=$('#fields');
const openGroups=new Set(['source','app','db','broker']);
function drawPalette() {
  const search=$('#filter').value.trim().toLowerCase(),groups=Object.entries(L.groups);
  let num=0;
  $('#library').innerHTML=groups.map(([family,name])=>{
    const list=Object.values(L.catalog).filter(c=>c.family===family&&[name,c.title,c.type,c.aka,c.detail].join(' ').toLowerCase().includes(search));
    if(!list.length)return '';
    num+=list.length;
    return `<details data-kind="${family}" ${(search||openGroups.has(family))?'open':''}>
      <summary>${icon('next')}${name}<small>${list.length}</small></summary>
      ${list.map(c=>`<div class="part-row"><button draggable="true" class="part" data-type="${c.type}" title="${c.detail} · 点击或拖入画布">${emblem(c.type)}<span>${c.title}</span></button>
        <button class="plain part-preview" data-tech="${c.type}" aria-label="预览与对比 ${esc(c.title)}" title="预览与同类对比">${icon('info')}</button></div>`).join('')}
    </details>`;
  }).join('')||(`<p class="empty-filter">没有匹配的组件<br><button data-action="clear-filter">清空搜索</button></p>`);
  $('#component-count').textContent=num;
}
function initPalette() {
  drawPalette();
  const library=$('#library');
  library.addEventListener('toggle',e=>{
    if(!e.target.dataset.kind||$('#filter').value)return;
    if(e.target.open)openGroups.add(e.target.dataset.kind);else openGroups.delete(e.target.dataset.kind);
  },true);
  library.addEventListener('dragstart',e=>{
    const item=e.target.closest('[data-type]');if(!item)return;
    e.dataTransfer.setData('application/x-design-node',item.dataset.type);
    e.dataTransfer.effectAllowed='copy';
  });
  library.onclick=e=>{const btn=e.target.closest('[data-type]');if(btn)addComponent(btn.dataset.type);};
  $('#filter').oninput=drawPalette;
}
const dataField=(o,key)=>`data-owner="${o}" data-edit="${key}"`;
function control(o) {
  if(o==='flow')return design.flow;
  if(o==='title')return getNode(selected);
  return getNode(o)?.p||getEdge(o);
}
function number(o,key,label,unit='',opts={}) {
  const value=control(o)[key], [lo,hi,step=1]=L.ranges[key];
  const min=opts.min??lo,max=opts.max??hi;
  const field=`<input aria-label="${label}" type="number" min="${min}" max="${max}" step="${step===1?1:'any'}" inputmode="${step===1?'numeric':'decimal'}" value="${value}" ${dataField(o,key)}>`;
  const range=opts.bar?`<input class="slider" type="range" min="${min}" max="${opts.bar}" step="${opts.inc||1}" value="${value}" data-range="${key}" data-for="${o}" aria-label="调整${label}">`:'';
  return `<div class="field ${opts.step?'stepper':''} ${opts.tone||''}"><span>${label}</span>${range}
    <div class="val">${opts.step?'<button class="plain" data-step="-1" aria-label="减少'+label+'">'+icon('minus')+'</button>':''}${field}${unit?'<small>'+unit+'</small>':''}${opts.step?'<button class="plain" data-step="1" aria-label="增加'+label+'">'+icon('plus')+'</button>':''}</div></div>`;
}
function textField(o,key,label,placeholder='') {
  return `<label class="field text-input"><span>${label}</span><input type="text" maxlength="48" aria-label="${label}" placeholder="${esc(placeholder)}" value="${esc(control(o)[key])}" ${dataField(o,key)}></label>`;
}
function selectOpt(o,key,label,choices,value=control(o)?.[key]) {
  return `<label class="field"><span>${label}</span><select aria-label="${label}" ${dataField(o,key)}>${Object.entries(choices).map(([k,v])=>`<option value="${k}" ${value===k?'selected':''}>${esc(Array.isArray(v)?v[0]:v)}</option>`).join('')}</select></label>`;
}
const tip=msg=>`<p class="tip">${msg}</p>`;
const section=(heading,body)=>`<section class="controls"><h3>${heading}</h3>${body}</section>`;
const trialLink=title=>`<span class="trial-link">${title}<button type="button" class="plain" data-action="trials">${icon('bars')}参数对比</button></span>`;
const moreFields=(tag,heading,body,open=false)=>`<details class="controls" data-fold="${tag}" ${open?'open':''}><summary>${heading}${icon('chevron')}</summary>${body}</details>`;
const pair=(left,right)=>`<div class="pair">${left}${right}</div>`;
function smallEstimate(n) {
  const state=analysis.stat.get(n.id),isLimit=analysis.bottleneck?.id===n.id;
  const mean=L.cost(n,state.kb||1).ms;
  const rate=state.local?short(state.local)+'/s':'—';
  return `<div class="estimate${isLimit?' limiting':''}"><span>无竞争均值 <b>${timeText(mean,3)}</b></span><span>理想上限 <b>${rate}</b></span></div>`;
}
function distribution(n) {
  const {write,scan}=n.p,read=Math.max(0,100-write-scan);
  return `<div class="mix"><i style="flex:${read}"></i><i style="flex:${write}"></i><i style="flex:${scan}"></i></div>
    <div class="field regular"><span>按键点查</span><small>自动</small><b class="comp-read">${percent(read,2)}</b></div>`;
}
function database(n) {
  const id=n.id,p=n.p;
  return section('请求类型',`<div id="mix-summary">${distribution(n)}</div>`+
    number(id,'write','写入更新','%',{tone:'writes',bar:100,inc:1})+
    number(id,'scan','全表扫描','%',{tone:'scans',bar:100,inc:1})+
    (n.type==='objectdb'?number(id,'refs','关联对象数','',{step:true})+number(id,'identityHit','上下文命中率','%'):'')+
    tip(n.type==='mysql'?'普通快照读不加行锁。扫描成本取决于读取量和共享带宽。':
      n.type==='sqlite'?'预设取自十万行内存表的<a href="system-design-research.html#sqlite" target="_blank" rel="noopener">单连接实测</a>。默认按一个写入者串行处理。':
      '点查比例自动补足至 100%，其余按当前请求组合抽样。'))+
    moreFields('query','查询开销与数据量',
      number(id,'ms','单次点查','ms')+number(id,'writeMs','单次写入','ms')+
      number(id,'rows','扫描行数','行')+(n.type==='dynamo'?'':number(id,'rowBytes','每行读取','B'))+
      number(id,'readMB','单实例带宽','MiB/s')+number(id,'scanMs','实测扫描均值','ms')+
      tip('扫描均值填 0，按点查开销与扫描字节数估算。填入实测值后取代带宽模型。')+
      (n.type==='sqlite'?tip('模型假设共享同一个 SQLite 文件，所有写入均串行。'):
        number(id,'hot','写入中争用同一键','%')+tip('争用同一记录的写入串行执行。普通点查不参与这个锁。')));
}
function faultHint(p) {
  return p.at>=design.flow.seconds+design.flow.drain?'故障在模拟范围之外，请提前开始时刻。':`从第 ${p.at} 秒开始，第 ${p.at+p.down} 秒恢复。${p.fault==='one'&&p.copies===1?'当前只有一台实例。':''}`;
}
function faults(n) {
  const p=n.p,id=n.id;
  return moreFields('fault',`<span class="heading-icon">${icon('bolt')}故障注入${p.fault!=='off'?'<em>已启用</em>':''}</span>`,
    selectOpt(id,'fault','故障类型',L.faults)+(p.fault==='off'?
      `<button class="fault-btn" data-action="break">模拟停机 5 秒</button>`:
      number(id,'at','开始时刻','s')+number(id,'down','持续时长','s')+
      (p.fault==='slow'?number(id,'slow','耗时倍数','×'):'')+
      tip('<span id="fault-hint">'+faultHint(p)+'</span>')+
      `<button class="slim" data-action="repair">移除故障</button>`),p.fault!=='off');
}
function outputSettings(n) {
  const list=outEdges(n.id),source=L.isSource(n);
  const text=list.map((e,i)=>`<button class="row-link plain" data-pick="${e.id}"><span>${i+1} · ${esc(getNode(e.to).name)}</span>${icon('next')}</button>`).join('');
  return moreFields('output','输出与下游'+(list.length?' · '+list.length:''),
    (source?'':textField(n.id,'data','输出数据','沿用输入')+number(n.id,'kb','输出大小','KiB')+tip('大小为 0 时沿用输入，可在连线上单独覆盖。'))+
    selectOpt(n.id,'policy','分支方式',L.policies)+
    tip(n.p.policy==='parallel'?'所有分支同时开始，等待全部结束。':n.p.policy==='serial'?'按下方顺序依次调用，失败后停止。':'每次只选一路。在连线上修改相对权重。')+
    text+`<button class="slim" data-action="link">${icon('connect')}连接新下游</button>`,list.length>1);
}
function headerFor(n) {
  const c=L.catalog[n.type];
  return `<div class="component-head">${emblem(n.type)}<div><h3><button data-action="rename" class="plain" title="修改名称">${esc(n.name)}${icon('edit')}</button></h3>
    <small>${esc(c.detail)}</small></div>
    <button class="plain" data-action="duplicate" aria-label="复制组件" title="复制组件">${icon('copy')}</button>
    <button class="plain" data-action="remove" aria-label="删除组件" ${isAnchor(n.id)?'disabled title="本题给定的组件需保留"':'title="删除组件"'}>${icon('trash')}</button></div>`;
}
function sourceFields(n) {
  return section(trialLink('初始数据'),textField(n.id,'data','数据内容')+
    number(n.id,'rps',design.flow.mode==='trace'?'分流权重':'基础请求率',design.flow.mode==='trace'?'':'/s')+number(n.id,'kb','单条大小','KiB',{min:0.001})+
    tip('每个输入单独发生，多个输入共享同一时间曲线。'))+
    `<button class="jump-flow plain" data-tab="flow">${icon(design.flow.mode)}${L.modes[design.flow.mode]}流量 · ${design.flow.seconds} 秒 ${icon('next')}</button>`;
}
function nodeFields(n) {
  const p=n.p,id=n.id,kind=L.familyOf(n);
  const variants=Object.fromEntries(Object.values(L.catalog).filter(c=>c.family===kind).map(c=>[c.type,c.title]));
  const c=analysis.plan.nodes.get(id);
  let body=headerFor(n)+selectionActions(n);
  if(L.isSource(n))return body+sourceFields(n)+tuneFields(n)+outputSettings(n);
  let basic='';
  if(Object.keys(variants).length>1)basic+=selectOpt(id,'type','技术选型',variants,n.type);
  if(p.job)basic+=selectOpt(id,'job','业务预设',L.jobs);
  const cpuManaged=['run','lambda'].includes(c.type);
  if(c.dynamic){
    basic+=`<button class="row-link plain" data-place="${id}">${icon('layers')}${L.platforms[c.type][0]} · ${c.initial}–${c.max} 实例 ${icon('next')}</button>`;
    if(c.type!=='lambda')basic+=number(id,'lanes','应用并发','',{step:true});
    else basic+=tip('一个执行环境同时处理一次同步调用。可在部署中修改预热、扩容与内存。');
  }else{
    const lane=n.type==='redis'?tip('单线程执行命令，每实例 1 槽。连接另计。'):number(id,'lanes','单实例并发','',{step:true});
    basic+=pair(number(id,'copies',c.managed?'逻辑分片数':'实例数','',{step:true}),lane);
  }
  if(kind!=='db')basic+=number(id,'ms',kind==='broker'?'发布处理均值':kind==='store'?'固定开销':'平均处理耗时','ms');
  body+=section(trialLink('基础配置'),basic+'<div id="service-estimate">'+smallEstimate(n)+'</div>');
  if(kind==='db')body+=database(n);
  if(kind==='cache')body+=section('缓存行为',number(id,'hit','命中率','%',{bar:100})+
    tip('命中即返回，未命中才调用下游。容量、条目大小和绕过比例可能降低有效命中率。'));
  if(kind==='broker')body+=section('投递与确认',
    `<label class="toggle-line"><input type="checkbox" ${dataField(id,'early')} ${p.early?'checked':''}>入队成功就返回上游</label>`+
    tip(p.early?'入口响应不再等待本队列的消费者。报告中请同时看后台未确认和重试耗尽。':'入口响应会等待本队列的消费结果，包含排队和重试。')+
    (n.type==='kafka'?number(id,'partitions','分区数','',{step:true}):number(id,'prefetch','每消费者预取','条'))+
    number(id,'consumers','消费者数','',{step:true})+
    number(id,'buffer','未确认上限','条')+
    tip(n.type==='kafka'?'按一个消费组估算。每条通道等处理完成再取下一条，并行数受分区、消费者与未确认上限约束。':'下游处理完成才确认。预取为 0 时只受未确认上限约束。')+
    number(id,'retries','失败重试','次')+number(id,'backoff','重试间隔','ms')+
    tip('直接下游不可用时暂停投递。分流时只选在线且权重大于零的消费者。重试可能重复执行。'));
  if(kind==='stream')body+=section('流式计算',number(id,'keep','输出比例','%',{bar:100})+
    number(id,'windowMs','窗口长度','ms')+tip('过滤掉的事件视为处理完成。窗口为 0 时立即发出，否则在下一个窗口边界集中发出。'));
  if(kind==='app'&&cpuManaged)body+=section('执行方式',tip('托管请求在等待下游时仍占用一个并发槽，启动耗时与超时由部署环境控制。'));
  else if(kind==='app')body+=section('执行方式',`<label class="toggle-line"><input type="checkbox" ${dataField(id,'hold')} ${p.hold?'checked':''}>等待下游时占用并发槽</label>`+
    tip('关闭时本地处理完就释放并发槽。入口响应仍会等待需要确认的下游。'));
  if(kind==='edge')body+=section('入口保护',number(id,'limit','整组每秒放行','次')+tip('0 为不限速。到达整秒时额度刷新，超额立即拒绝。'));
  if(kind==='store'||n.type==='click')body+=section('存储开销',(n.type==='click'?number(id,'rows','扫描行数','行')+number(id,'rowBytes','每行读取','B'):'')+
    number(id,'readMB','单实例带宽','MiB/s')+tip(n.type==='click'?'每行只统计查询读取的列。':'本次操作的数据量由上游传入，用文件大小模拟完整读写。'));
  if(p.units)body+=section('查询开销',number(id,'units','单次查询工作量','倍')+tip('总耗时按工作量线性放大，多分片检索可另建并行分支。'));
  return body+tuneFields(n)+faults(n)+moreFields('common','排队与波动',number(id,'queue','等待上限','条')+
    number(id,'cv','耗时变异系数','%')+number(id,'error','处理错误率','%')+
    tip('等待上限是整组共享队列，设为 0 表示无空闲槽就拒绝。变异系数是标准差与平均值之比。'))+outputSettings(n);
}
function edgeFields(e) {
  const n=getNode(e.from),to=getNode(e.to),p=n.p,id=e.id;
  const label=L.outName(n,e),info=analysis.links.get(id),order=outEdges(n.id),index=order.indexOf(e);
  return `<div class="component-head"><span class="emblem teal">${icon('connect')}</span><div><h3>数据连线</h3><small>${esc(n.name)} → ${esc(to.name)}</small></div>
    <button class="plain" data-action="remove" aria-label="删除连线" title="删除连线">${icon('trash')}</button></div>`+
    section(trialLink('传递数据'),textField(id,'label','数据名称',label)+number(id,'kb','单条大小','KiB')+
      tip(`0 表示沿用上游，当前平均为 <span id="edge-size">${pretty(info.kb,3)}</span> KiB。大小影响链路与对象存储耗时，名称只作标注。`)+
      number(id,'calls','每次调用次数','',{step:true})+selectOpt(n.id,'policy','上游分支',L.policies)+
      (p.policy==='split'?number(id,'weight','相对权重')+tip('按权重随机选一路。权重为 0 时不再分配。'):
        p.policy==='serial'?`<button class="slim" data-action="earlier" ${index===0?'disabled':''}>提前一次 · 目前第 ${index+1} 位</button>`:
        tip('并行发出所有调用，最后一个分支完成才结算整条请求。')))+
    section('网络传输',number(id,'delay','额外网络延迟','ms')+number(id,'mbps','可用带宽','Mbit/s')+
      tip('每条连线独占一条串行传输通道。网络延迟只加一次，不额外模拟返回包。'))+
    section('两端组件',[n,to].map(node=>`<button class="plain row-link" data-pick="${node.id}">${emblem(node.type)}<span>${esc(node.name)}</span>${icon('next')}</button>`).join(''));
}
function flowGraph() {
  const values=analysis.offered,top=Math.max(1,...values),w=252,h=56;
  const line=values.map((v,i)=>`L${w*i/values.length} ${h-48*v/top}H${w*(i+1)/values.length}`).join('');
  return `<div class="mini-chart"><div><span>预计峰值</span><strong>${pretty(analysis.peak)} RPS</strong></div>
    <svg viewBox="0 0 252 60" aria-hidden="true" preserveAspectRatio="none"><path d="M0 ${h}${line}V${h}Z" fill="var(--tint)" stroke="none"/><path d="M0 ${h}${line}" stroke="var(--accent)" stroke-width="1.7" fill="none"/></svg>
    <div><small>0 s</small><small>${values.length} s</small></div></div>`;
}
function flowFields() {
  const f=design.flow,src=design.nodes.filter(L.isSource);
  const trace=f.mode==='trace',spike=f.mode==='spike';
  const curve=selectOpt('flow','mode','流量模式',L.modes)+
    (trace?`<label class="trace"><span>逐秒总请求数</span><textarea id="trace" rows="4" maxlength="6000">${f.trace.join(', ')}</textarea></label>
      <div class="inline-buttons"><button data-action="trace-load">导入 CSV</button><button class="solid" data-action="trace-apply">应用序列</button></div><input type="file" id="trace-file" accept=".csv,.txt" hidden>`+
      tip('每秒一个总数，用逗号、空格或换行分隔，最多 300 秒。导入后默认等间隔到达。'):
      number('flow','seconds','输入时长','s')+
      (f.mode!=='steady'?number('flow','factor','峰值倍数','×'):'')+
      (spike?number('flow','begin','突发开始','s'):'')+
      (spike||f.mode==='wave'?number('flow','length',spike?'持续时长':'波动周期','s',{min:spike?1:2}):''))+
    selectOpt('flow','arrival','到达间隔',L.keys.arrival);
  return '<div id="flow-preview">'+flowGraph()+'</div>'+
    section('流量曲线',curve+tip(f.arrival==='fixed'?'固定每秒总数，同一秒内均匀到达。':'按泊松过程独立到达，每秒实际数量有随机波动。'))+
    section(trace?'入口相对权重':'基础请求率',src.map(n=>number(n.id,'rps',esc(n.name),trace?'':'/s')).join('')||tip('请先添加流量源。'))+
    section('观察窗口',number('flow','drain','停发后最多等待','s')+number('flow','seed','随机种子')+
      tip('相同配置和种子可以复现结果。到观察截止仍未完成的请求会单独列出。'));
}
function renderFields(reset=false) {
  const prev=fields.scrollTop,n=getNode(selected),e=getEdge(selected),key=tab==='flow'?'flow':selected||'blank';
  const folds=Object.fromEntries([...fields.querySelectorAll('details[data-fold]')].map(el=>[el.dataset.fold,el.open]));
  for(const btn of all('.inspector-head [data-tab]')) {
    const node=btn.dataset.tab==='node';
    btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
    if(node)btn.textContent=e?'连线参数':'组件参数';
  }
  fields.innerHTML=tab==='flow'?flowFields():n?nodeFields(n):e?edgeFields(e):
    `<div class="pick-hint">${icon('cursor')}<h3>选择组件或连线</h3><p>选中后可调整处理方式、数据流与故障。</p><button data-tab="flow">设置输入流量</button></div>`;
  paintInspector();
  if(fields.dataset.key===key&&!reset) {
    for(const item of fields.querySelectorAll('details[data-fold]')) if(item.dataset.fold in folds)item.open=folds[item.dataset.fold];
    fields.scrollTop=prev;
  } else fields.scrollTop=0;
  fields.dataset.key=key;
}
function replaceType(d,id,type) {
  const before=getNode(id),next=L.substitute(d,id,type);
  if(before?.on?.length&&!next.on?.length)toast('目标技术与原部署不兼容，已使用默认环境。');
}
function setFlowMode(f,mode) {
  f.mode=mode;
  if(mode==='trace') {
    if (!f.trace.length) f.trace=analysis.offered.map(x=>clamp(Math.round(x),0,1000000));
    if(!f.trace.some(Boolean)) f.trace=[100,100,500,500,100];
    f.seconds=f.trace.length;f.arrival='fixed';
  }
  f.begin=Math.min(f.begin,f.seconds-1);
  if(mode==='spike')f.length=Math.min(f.length,f.seconds-f.begin);
  if(mode==='wave')f.length=Math.max(2,f.length);
}
function setValue(owner,key,value,preserve=false) {
  const n=getNode(owner);
  return edit(d=>{
    const current=d.nodes.find(a=>a.id===owner);
    if(owner==='flow') {
      if(key==='mode')setFlowMode(d.flow,value);
      else {
        d.flow[key]=value;
        if(d.flow.mode==='spike'){
          d.flow.begin=Math.min(d.flow.begin,d.flow.seconds-1);
          d.flow.length=Math.min(d.flow.length,d.flow.seconds-d.flow.begin);
        }
      }
    } else if(key==='type')replaceType(d,owner,value);
    else if(n) {
      const p=current.p;
      p[key]=value;
      if(key==='job'&&value!=='custom') {p.ms=L.jobs[value][1];p.data=L.jobs[value][2];}
      if(key==='fault'&&value!=='off'&&p.at>=d.flow.seconds)p.at=Math.floor(d.flow.seconds/3);
      if(key==='write'&&p.scan+value>100)p.scan=100-value;
      if(key==='scan'&&p.write+value>100)p.write=100-value;
    } else d.edges.find(x=>x.id===owner)[key]=value;
  },{merge:owner+'-'+key,skipFields:preserve});
}
function refreshNumbers() {
  for(const el of fields.querySelectorAll('input[data-edit][type=number]')) {
    if(el!==document.activeElement) el.value=control(el.dataset.owner)[el.dataset.edit];
  }
  for(const el of fields.querySelectorAll('[data-range]'))el.value=control(el.dataset.for)[el.dataset.range];
  const n=getNode(selected);
  if($('#mix-summary'))$('#mix-summary').innerHTML=distribution(n);
  if($('#service-estimate'))$('#service-estimate').innerHTML=smallEstimate(n);
  if($('#flow-preview'))$('#flow-preview').innerHTML=flowGraph();
  if($('#fault-hint'))$('#fault-hint').textContent=faultHint(n.p);
  if($('#edge-size'))$('#edge-size').textContent=pretty(analysis.links.get(selected).kb,3);
}
function parseTrace(value) {
  const entries=value.replace(/^\uFEFF/,'').trim().split(/[\s,，;]+/).filter(Boolean);
  if(['rps','requests','count'].includes(entries[0]?.toLowerCase()))entries.shift();
  const trace=entries.map(Number);
  if(!trace.length||trace.length>300||trace.some(t=>!Number.isInteger(t)||t<0||t>1000000)||!trace.some(Boolean)) {
    toast('请提供 1 至 300 个按秒排列的整数（0–1,000,000），不能全为零。',true);return;
  }
  edit(d=>Object.assign(d.flow,{mode:'trace',seconds:trace.length,trace,arrival:'fixed'}));
  toast('已应用 '+trace.length+' 秒流量');
}
function initFields() {
  fields.addEventListener('input',e=>{
    const el=e.target,{edit:key,owner,range,for:ref}=el.dataset;
    if(range){setValue(ref,range,Number(el.value),true);refreshNumbers();return;}
    if(!key||el.type!=='number')return;
    if(el.validity.valid&&el.value!=='') {
      setValue(owner,key,el.valueAsNumber,true);refreshNumbers();el.removeAttribute('aria-invalid');
    } else el.setAttribute('aria-invalid','true');
  });
  fields.addEventListener('focusout',e=>{
    const el=e.target,{edit:key,owner}=el.dataset;
    if(key&&el.type==='number'&&el.isConnected) {
      const v=control(owner)?.[key];
      if(el.hasAttribute('aria-invalid'))toast('请输入 '+el.min+' 至 '+el.max+' 范围内的有效数值。',true);
      if(v!=null)el.value=v;
      el.removeAttribute('aria-invalid');
    }
  });
  fields.addEventListener('change',async e=>{
    const el=e.target,{edit:key,owner}=el.dataset;
    if(el.id==='trace-file') {
      const file=el.files[0];
      if(file&&file.size<50000){try{parseTrace(await file.text());}catch{toast('无法读取文件。',true);}}
      else if(file)toast('流量文件不能超过 50 KB。',true);
      return;
    }
    if(!key||el.type==='number')return;
    const value=el.type==='checkbox'?el.checked:el.value;
    setValue(owner,key,value,el.type==='text');
  });
  fields.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')) e.target.blur();});
  fields.addEventListener('click',e=>{
    const step=e.target.closest('[data-step]');
    if(step) {
      const input=step.parentNode.querySelector('input');
      const val=clamp(input.valueAsNumber+Number(step.dataset.step),+input.min,+input.max);
      setValue(input.dataset.owner,input.dataset.edit,val,true);refreshNumbers();
    }
  });
}

const chart=$('#chart'),monitor=$('#monitor'),runButton=$('#run');
const timeText=(v,places=2)=>v==null?'—':v>=1000?pretty(v/1000,2)+' s':
  v>0&&v<0.1?pretty(v*1000,places)+' µs':pretty(v,places)+' ms';
const dimension=(value,unit)=>`<strong>${value} <small>${unit}</small></strong>`;
const metricDefinitions=[
  ['throughput','成功吞吐','输入期间完成的入口请求数 ÷ 输入时长，停发后完成的请求另计。','RPS'],
  ['p95','P95 延迟','全部成功请求中 95% 在此时间内完成，含排队、网络和所有必需分支。','ms'],
  ['failRate','失败率','明确失败 ÷ 发出总数。截止未完成的请求另计。','%'],
  ['capacity','稳态上限','根据访问比例、并行度、带宽等估算的理想上限，不保证满足延迟目标。','RPS']
];
function measures(r,a) {return {throughput:r.throughput,p95:r.p95,failRate:r.failRate,capacity:a.bottleneck?.cap};}
function delta(key,value,previous) {
  if(value==null||previous==null)return '—';
  const diff=value-previous;
  if(Math.abs(diff)<1e-6)return '<span>不变</span>';
  const good=key==='throughput'||key==='capacity'?diff>0:diff<0;
  const amount=key==='failRate'?pretty(Math.abs(diff),3)+' 个百分点':key==='p95'?timeText(Math.abs(diff)):pretty(Math.abs(diff),1)+' RPS';
  return `<span class="${good?'good':'bad'}">${diff>0?'+':'−'}${amount}</span>`;
}
function renderMetrics() {
  if(!result)return;
  const m=measures(result,analysis);
  $('#metrics').innerHTML=metricDefinitions.map(([key,label,title,unit])=>{
    const v=m[key],base=baseline?.values[key],seconds=key==='p95'&&v>=1000;
    const micros=key==='p95'&&v>0&&v<.1;
    const text=key==='capacity'?pretty(v,0):key==='failRate'?(v>0&&v<.01?'&lt;0.01':pretty(v,2)):pretty(seconds?v/1000:micros?v*1000:v,key==='p95'?2:1);
    const tone=!hintsOn?'':key==='throughput'?'good':key==='failRate'&&v?'bad':key==='capacity'?'limit':'';
    // A shortfall due solely to unfinished requests is not a failed call.
    const report=inspection(),overFailures=key==='failRate'&&v>100-report.g.success;
    const note=reminders(report.byMetric.get(overFailures?'success':key))[0];
    const info=note?title+' '+hintMessage(note):title;
    return `<button class="metric plain ${tone}" title="${esc(info)}" ${note?'data-signal="'+note.level+'"':''} data-action="${key==='capacity'?'capacity':'report'}">
      <span>${label}${note?icon('warning'):key==='capacity'?icon('gauge'):''}</span>${dimension(text,seconds?'s':micros?'µs':v==null?'':unit)}
      ${baseline?`<div class="delta">${delta(key,v,base)}</div>`:''}</button>`;
  }).join('');
  const baseButton=$('#baseline');
  baseButton.innerHTML=icon('compare')+'<span>'+(baseline?'对比基线':'设为基线')+'</span>';
  baseButton.classList.toggle('comparing',!!baseline);baseButton.title=baseline?'查看与基线的差异':'保留本次设计与结果';
  $('#monitor').classList.toggle('comparing',!!baseline);
}
const chartModes={rate:'吞吐',latency:'延迟',queues:'积压'};
function chartLines() {
  const entries=chartMode==='rate'?[['sent','输入','blue'],['ok','成功','green']]:
    chartMode==='latency'?[['p95','P95','violet']]:[['open','未结算','orange'],['waiting','等待与未确认','pink']];
  if(baseline)entries.push([entries.at(-1)[0],'基线','grey',true]);
  return entries;
}
let plot=null,hoverSecond=null;
function renderChart() {
  if(!result||!chart.clientWidth||!chart.clientHeight||$('#readout').hidden)return;
  const series=chartLines();
  $('#graph-options').innerHTML=`<button class="plain play-chart" data-action="replay" aria-label="${playTimer?'暂停':'回放'}" title="逐秒回放">${icon(playTimer?'pause':'play')}</button>`+
    Object.entries(chartModes).map(([key,title])=>`<button class="plain" data-chart="${key}" aria-pressed="${chartMode===key}">${title}</button>`).join('');
  $('#legend').innerHTML=series.map(([,label,color])=>`<span class="key-${color}">${label}</span>`).join('');
  const w=chart.clientWidth,h=chart.clientHeight;
  const left=44,right=w-14,bottom=h-21,top=11;
  const values=series.map(([name,,,base])=>(base?baseline.timeline:result.timeline).map(s=>s[name]));
  const length=Math.max(...values.map(x=>x.length),1);
  const high=Math.max(1,...values.flat().filter(Number.isFinite));
  const magnitude=10**Math.floor(Math.log10(high));
  const max=Math.ceil(high/magnitude*2)/2*magnitude;
  const x=i=>left+(right-left)*i/length, y=v=>bottom-(bottom-top)*v/max;
  plot={left,right,length,x};
  let svg=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs>`;
  for(const [,,color] of series)svg+=`<linearGradient id="area-${color}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--curve-${color})" stop-opacity=".18"/><stop offset="1" stop-color="var(--curve-${color})" stop-opacity=".015"/></linearGradient>`;
  svg+='</defs>';
  const rows=h<122?2:3;
  for(let i=0;i<=rows;i++){
    const val=max*i/rows,py=y(val);
    svg+=`<path d="M${left},${py}H${right}" class="gridline"/><text x="${left-8}" y="${py+3.5}" text-anchor="end">${val>=1000?pretty(val/1000,1)+'k':pretty(val,1)}</text>`;
  }
  const step=Math.max(1,Math.ceil(length/Math.max(2,Math.floor((w-42)/70))));
  for(let i=0;i<=length;i+=step){
    if(i<length&&(length-i)*(right-left)/length<34)break;
    svg+=`<text x="${x(i)}" y="${h-3}" text-anchor="middle">${i}s</text>`;
  }
  if(length%step)svg+=`<text x="${right}" y="${h-3}" text-anchor="end">${length}s</text>`;
  const end=design.flow.seconds;
  if(length>end)svg+=`<rect class="drain" x="${x(end)}" y="${top}" width="${right-x(end)}" height="${bottom-top}"/>`;
  for(const n of design.nodes) {
    const p=n.p;
    if(!hintsOn||!p.fault||p.fault==='off'||p.at>=length)continue;
    svg+=`<rect class="failure-zone" x="${x(p.at)}" y="${top}" width="${x(Math.min(length,p.at+p.down))-x(p.at)}" height="${bottom-top}"><title>${esc(n.name)} · ${L.faults[p.fault]}</title></rect>`;
  }
  series.forEach((entry,k)=>{
    const [,,color,base]=entry,vs=values[k];
    // Each sample is a count or percentile over [t,t+1). Do not imply
    // intermediate measurements by fitting a smooth spline through it.
    let i=0;
    while(i<vs.length) {
      if(vs[i]==null){i++;continue;}
      const initial=i;let path=`M${x(i)} ${y(vs[i])}`;
      while(i<vs.length&&vs[i]!=null) {
        const v=y(vs[i]),x0=x(i),x1=x(i+1);
        path+=(i===initial?'':`L${x0+Math.min(3,(x1-x0)*.16)} ${v}`)+`H${x1}`;
        i++;
      }
      if(!base)svg+=`<path d="${path}V${bottom}H${x(initial)}Z" fill="url(#area-${color})"/>`;
      svg+=`<path d="${path}" class="curve" stroke="var(--curve-${color})" ${base?'stroke-dasharray="4 4"':''}/>`;
    }
  });
  chart.innerHTML=svg+'<line id="playhead" y1="'+(top-3)+'" y2="'+bottom+'"/></svg><div class="chart-tip" hidden></div>';
  drawCursor();
}
function drawCursor() {
  const head=$('#playhead'),tip=$('.chart-tip');
  if(!head||!result||!plot)return;
  const i=hoverSecond??cursor;
  head.style.display=i==null?'none':'block';
  tip.hidden=i==null;
  if(i==null)return;
  const x=plot.x(i+.5);
  head.setAttribute('x1',x);head.setAttribute('x2',x);
  const r=result.timeline[i],b=baseline?.timeline[i];
  let text=`<strong>${i}–${i+1} s${i>=design.flow.seconds?' · 停发后':''}</strong>`;
  if(r)text+=`<span>输入 ${pretty(r.sent)}　成功 ${pretty(r.ok)}　失败 ${pretty(r.failed)}</span>
    <span>P95 ${timeText(r.p95)}　未结算 ${pretty(r.open)}</span>`;
  if(b)text+=`<span>基线 · 成功 ${pretty(b.ok)}　P95 ${timeText(b.p95)}</span>`;
  tip.innerHTML=text;
  tip.style.left=clamp(x>chart.clientWidth/2?x-tip.offsetWidth-12:x+12,0,Math.max(0,chart.clientWidth-tip.offsetWidth))+'px';
}
function showFrame(index) {
  cursor=index;
  stage.classList.toggle('playing',index!==null);
  updateNodeMetrics();drawCursor();
  const b=result?.background;
  const summary=result?.open?'尚有 '+pretty(result.open)+' 条未完成':
    b?.enabled?(b.failed||b.pending?'后台异常 '+pretty(b.failed+b.pending)+' 条':'入队即返 · 模拟值'):design.flow.seconds+' s · 模拟值';
  if(result)$('#run-state').textContent=cursor==null?summary:
    (cursor+1)+' / '+result.timeline.length+' s';
}
function stopPlay() {
  clearInterval(playTimer);playTimer=null;hoverSecond=null;
  if (cursor!==null)showFrame(null);
  runButton.innerHTML=icon('play')+'<span>运行模拟</span>';
  runButton.setAttribute('aria-label','运行模拟');
  const b=$('.play-chart');if(b){b.innerHTML=icon('play');b.setAttribute('aria-label','回放');}
}
function replay() {
  if(!result)return;
  if(playTimer) {
    clearInterval(playTimer);playTimer=null;
    runButton.innerHTML=icon('play')+'<span>继续回放</span>';runButton.setAttribute('aria-label','继续回放');
  } else {
    if(cursor==null||cursor>=result.timeline.length-1)showFrame(0);
    runButton.innerHTML=icon('pause')+'<span>暂停回放</span>';runButton.setAttribute('aria-label','暂停回放');
    playTimer=setInterval(()=>{
      if(cursor+1>=result.timeline.length) {stopPlay();return;}
      showFrame(cursor+1);
    },clamp(8200/result.timeline.length,60,450));
  }
  renderChart();
}
function cancelRun() {
  clearTimeout(simTimer);
  if(simulation) {simulation.terminate();simulation=null;}
}
function runJob(op,settings,done,error,progress) {
  cancelRun();
  const designCopy=clone(design);
  const isFile=location.protocol==='file:';
  if(typeof Worker==='function'&&!isFile) {
    try {
      const worker=new Worker(L.workerURL);
      simulation=worker;
      worker.onmessage=e=>{
        if(worker!==simulation)return;
        if(e.data.probe)return progress?.(e.data.probe);
        cancelRun();if(e.data.error)error(e.data.error);else done(e.data.result);
      };
      worker.onerror=()=>{if(simulation===worker){cancelRun();error('模拟线程加载失败，请刷新页面后重试。');}};
      worker.postMessage({op,design:designCopy,settings});return;
    } catch { /* Local-file previews may disallow workers. */ }
  }
  simTimer=setTimeout(()=>{
    try{done(L.execute(op,designCopy,settings,progress));}
    catch(e){error(e.message);}
  },10);
}
function showNotice(message,bad=false) {
  $('#notice').hidden=false;$('#readout').hidden=true;
  $('#notice').innerHTML=icon(bad?'warning':'pulse')+`<span>${esc(message)}</span>`;
  $('#run-state').textContent=bad?'待调整':'计算中';
  $('#report').disabled=$('#baseline').disabled=true;
  $('#trace-open').disabled=true;
  if($('#case-run'))$('#case-run').disabled=true;
  if(bad)refreshSurface();
}
function runSimulation(animate=false) {
  cancelRun();stopPlay();
  if(modelIssues.length){showNotice(modelIssues[0],true);if(animate)toast(modelIssues[0],true);return;}
  if(!result)showNotice('正在按当前设计模拟…');
  if(animate) {
    monitor.classList.remove('minimized');studio.classList.remove('min-monitor');
    $('#collapse').setAttribute('aria-label',landscape.matches?'展开结果':'折叠结果');
    $('#collapse').title=$('#collapse').getAttribute('aria-label');
    runButton.innerHTML=icon('stop')+'<span>停止计算</span>';runButton.setAttribute('aria-label','停止计算');
  }
  runJob('simulate',{},data=>{
    result=data;stopPlay();$('#run-state').textContent='';
    $('#notice').hidden=true;$('#readout').hidden=false;
    $('#report').disabled=$('#baseline').disabled=false;
    $('#trace-open').disabled=!result.sent;
    updateExercise();
    renderMetrics();renderChart();showFrame(null);
    if(!result.sent)$('#run-state').textContent='本轮无到达';
    refreshSurface();
    if(animate&&surface==='map')replay();
    else if(animate)toast('模拟完成 · '+pretty(result.sent)+' 次输入 · '+pretty(result.ok)+' 次成功');
  },message=>{stopPlay();showNotice(message,true);});
}
function queueSimulation() {
  // A change and closing its dialog can both schedule a preview. Keep just
  // one timer so a stale preview cannot terminate a subsequent review.
  clearTimeout(simTimer);
  if(modelIssues.length) {showNotice(modelIssues[0],true);return;}
  showNotice('正在更新模拟结果…');
  simTimer=setTimeout(()=>runSimulation(),200);
}
function comparisonFacts(r,a,d){
  const i=L.inspect(d,a,r);
  return {
    hosts:pretty(i.physical)+' 台',
    dynamic:pretty(i.services)+' 个',
    timely:r.sent?percent(r.timely*100/r.sent,2)+'（≤ '+timeText(r.deadline)+'）':'—',
    oom:pretty(r.resources.hosts.reduce((n,h)=>n+h.oom,0)),
    cost:i.amounts.priced?'¥'+pretty(i.amounts.amount,5)+(i.amounts.missing?' · 部分':''):'未定价'
  };
}
function captureBaseline() {
  if(!result)return;
  baseline={design:clone(design),values:measures(result,analysis),timeline:clone(result.timeline),
    sent:result.sent,failed:result.failed,open:result.open,ok:result.ok,p99:result.p99,background:clone(result.background),facts:comparisonFacts(result,analysis,design)};
  renderMetrics();renderChart();
  refreshSurface();
  toast('已固定本次结果。修改参数即可对比，本次基线仅在本页保留。');
}
function initMonitor() {
  new ResizeObserver(renderChart).observe(chart);
  function orient() {
    monitor.classList.remove('minimized','popped');
    studio.classList.remove('min-monitor');
    $('#collapse').title=landscape.matches?'展开结果':'折叠结果';
    $('#collapse').setAttribute('aria-label',$('#collapse').title);
  }
  orient();landscape.addEventListener('change',orient);
  $('#collapse').onclick=()=>{
    const small=landscape.matches?!monitor.classList.toggle('popped'):monitor.classList.toggle('minimized');
    studio.classList.toggle('min-monitor',small&&!landscape.matches);
    $('#collapse').setAttribute('aria-label',small?'展开结果':'折叠结果');
    $('#collapse').title=small?'展开结果':'折叠结果';
    if(!small)requestAnimationFrame(renderChart);
  };
  $('#graph-options').onclick=e=>{const t=e.target.closest('[data-chart]');if(t){chartMode=t.dataset.chart;renderChart();}};
  const index=e=>clamp(Math.floor((e.clientX-chart.getBoundingClientRect().left-plot.left)*plot.length/(plot.right-plot.left)),0,plot.length-1);
  chart.onpointermove=e=>{if(!plot||!result||e.pointerType==='touch')return;hoverSecond=index(e);drawCursor();};
  chart.onpointerleave=()=>{hoverSecond=null;drawCursor();};
  chart.onclick=e=>{if(!plot||!result)return;const i=index(e);if(playTimer)replay();hoverSecond=null;showFrame(cursor===i||i>=result.timeline.length?null:i);};
  chart.onkeydown=e=>{
    if(!result)return;
    if(e.key===' '){e.preventDefault();replay();}
    if(['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();if(playTimer)replay();showFrame(clamp((cursor??-1)+(e.key==='ArrowRight'?1:-1),0,result.timeline.length-1));
    }
    if(e.key==='Escape')stopPlay();
  };
  runButton.onclick=()=>{
    if(playTimer||cursor!==null)return replay();
    if(simulation&&runButton.getAttribute('aria-label')==='停止计算') {
      cancelRun();stopPlay();if(!result)showNotice('已停止，点击运行模拟重新计算。',true);return;
    }
    runSimulation(true);
  };
  $('#baseline').onclick=()=>baseline?showComparison():captureBaseline();
  $('#report').onclick=showReport;
  $('#trace-open').onclick=showTrace;
}

function openSheet(kind,title,body,wide=false) {
  sheet.dataset.kind=kind;
  $('#sheet-content').onchange=$('#sheet-content').onclick=null;
  sheetKind=kind;$('#sheet-title').textContent=title;
  $('#sheet-content').innerHTML=body;sheet.classList.toggle('broad',wide);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;$('#sheet-content').scrollTop=0;
}
function closeSheet(){if(sheet.open)sheet.close();}
function closeTask() {
  if(sheet.open)return;
  if(sheetKind==='interview')finishInterviewSheet();
  if(sheetKind==='capacity'||sheetKind==='trials'||sheetKind==='technology') {
    cancelRun();
    if(!result&&!modelIssues.length)queueSimulation();
  }
  sheetKind='';
}
function showProjects() {
  const items=Object.entries(L.examples).map(([key,[name,desc]],i)=>{
    const symbol=['layers','queue','stream','search','cloud','share','cube','db','server','layers','queue','lambda','plus'][i];
    return `<button class="example" data-example="${key}"><span class="emblem ${['teal','orange','pink','blue','green','slate','violet','blue','teal','blue','orange','violet','teal'][i]}">${icon(symbol)}</span>
      <span><b>${name}</b><small>${desc}</small></span></button>`;
  }).join('');
  openSheet('examples','示例与设计',`<div class="label-action"><strong>${esc(design.name)}</strong><button data-action="rename-project">${icon('edit')}重命名</button></div>
    <div class="examples">${items}</div>
    <a href="system-design-research.html#cases" target="_blank" rel="noopener">从 40 篇架构案例进入对照实验 ${icon('external')}</a>
    <p class="tip">载入示例会替换当前画布，可用撤销返回。需要长期保留多个方案时，请分别导出 JSON。</p>
    <div class="inline-buttons"><button data-action="import">${icon('upload')}导入设计</button><button data-action="export">${icon('download')}导出设计</button>${preview?'<button data-action="save-preview">保存为本机草稿</button>':''}</div>`,true);
}
function showRename(project) {
  const val=project?design.name:getNode(selected).name;
  openSheet('rename',project?'修改设计名称':'修改组件名称',`<form id="rename-form"><input maxlength="48" required type="text" aria-label="名称" id="new-name" value="${esc(val)}"><button class="solid">确定</button></form>`);
  $('#new-name').select();
  $('#rename-form').onsubmit=e=>{
    e.preventDefault();const value=$('#new-name').value.trim();if(!value)return;
    edit(d=>{(project?d:d.nodes.find(n=>n.id===selected)).name=value;},{visual:true});
    closeSheet();
  };
}
function showHelp() {
  openSheet('help','第一次使用',`<div class="guide-text">
    <h3>从一道面试题开始</h3>
    <p>在题库选择业务场景，向面试官确认范围、估算流量，再连接给定端点。提交评审可对照参考图，查看高峰、故障和每千次合格交付的资源开销。作答与自由画布分开保存。</p>
    <button class="solid" data-drill="library">${icon('cap')}面试题库</button>
    <h3>先自己判断，再打开提醒核对</h3>
    <p>顶部「提醒」旁的数字会列出本轮异常与风险。点击标记的参数名，页面会展开并定位对应设置。红色表示配置冲突、运行失败或目标未达成，橙色表示有待检查的限制。一次只改一个参数，用基线验证推测。</p>
    <p>关掉提醒进入「练习」，仍可看原始数据、回放和测容量。输入无效、无法保存或无法开始模拟时，页面仍会说明原因。开关保存在当前浏览器，不会修改设计。</p>
    <h3>先试一个只改一处的实验</h3>
    <p>在「商品详情查询」中，缓存未命中才会查 MySQL。先保留基线，把全表扫描从 3% 改到 1%，再看 P95 和失败率。预测一下，只加商品服务的实例会有效吗？</p>
    <button class="solid" data-action="lesson">${icon('play')}载入实验并固定基线</button>
    <p>想找变化的临界点，选中组件或连线，点「参数对比」。同一轮只改一个参数，可一次对比 2 至 7 个值。选「应用」才会更新画布。</p>
    <h3>自己拼一套系统</h3>
    <ol><li>点顶部设计名选择空白画布。从组件库点击或拖入流量源、服务和存储。</li>
    <li>从一个组件的输出圆点拖到下一个组件。也可进入连线模式后依次点选两个组件。连线可编辑数据、大小、带宽、延迟和调用次数。</li>
    <li>选择节点配置参数。分支可以并行等待全部返回、串行依次调用或按权重分流。画布只允许有向无环图，重试可在消息队列配置。</li>
    <li>选择「输入流量」或点画布空白处切换波形。自定义支持逐秒请求数和单列 CSV。修改后自动重算，运行按钮能逐秒回放。</li>
    <li>在「故障注入」选择下线范围和恢复时刻。点击图表某一秒检查节点，再点同一秒回到汇总。</li></ol>
    <h3>比较技术与部署</h3>
    <p>点组件库右侧的 ⓘ 查看资料。选择同类技术，在相同输入下并排试跑。应用替换之前，原设计保持不变。</p>
    <p>切到「部署」，新建服务器或托管环境，拖入组件。触屏可点组件选位置。常规实例默认一机一个，混部后共享资源。点主机的资源图查看逐秒压力和故障。</p>
    <p>在「总览」设定目标，从架构、用户和业务角度检查同一次运行。主机时价和每笔业务价值由你填写。已有实测数据时，选择组件，展开「实例资源预算」换算 CPU 时间和磁盘访问。</p>
    <h3>读图与保存</h3>
    <p>节点左下为总到达次数除以输入秒数，右下为最高一秒的并发使用率。回放时两项都对应当前秒。橙色「瓶颈」来自理想稳态估算，详细报告列出实际模拟中的损失和等待。</p>
    <p>每个入口请求只结算一次。入口延迟包含各必需分支。启用「入队成功就返回上游」后，该分支计时到入队为止，后台交付另计。组件预设用于学习，页面不连接真实服务。草稿只存本浏览器，导出 JSON 可跨设备恢复。</p>
    <p class="keys">V 选择　H 平移　C 连线　F 适应画布　Delete 删除　Ctrl / ⌘ Z 撤销　Esc 取消</p>
    <a target="_blank" rel="noopener" href="system-design-research.html">查看 40 篇架构案例、计算方法和实测校准 ${icon('external')}</a></div>`);
}
function showMore() {
  openSheet('more','设计工具',`<div class="menu-grid">
    <button data-action="examples">${icon('layout')}示例和空白画布</button>
    <button data-action="capacity">${icon('gauge')}测容量</button>
    <button data-action="import">${icon('upload')}导入设计</button><button data-action="export">${icon('download')}导出设计</button>
    <button data-action="arrange">${icon('layout')}自动布局</button>
    <button data-action="help">${icon('help')}操作说明</button>
    <button data-action="undo" ${undo.length?'':'disabled'}>${icon('undo')}撤销</button><button data-action="redo" ${redo.length?'':'disabled'}>${icon('redo')}重做</button>
    <button data-action="theme">${icon('sliders')}主题 · ${document.querySelector('.theme-picker [aria-pressed="true"]')?.title||'跟随系统'}</button>
    <a target="_blank" rel="noopener" href="system-design-research.html">${icon('book')}研究与模型</a>
    ${preview?'<button data-action="save-preview">保存为草稿</button>':''}
    <a href="system-design.html">返回系统设计笔记</a></div>`);
}
const table=(head,rows)=>`<div class="table-wrap" tabindex="0"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(cells=>`<tr>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const clickName=(id,name)=>`<button class="plain pick" data-pick="${id}">${esc(name)}${icon('next')}</button>`;
function diagnosis() {
  const b=analysis.bottleneck,n=getNode(b.id);
  let advice='';
  if(!n)advice='增大链路带宽，或缩小传递的数据量。';
  else if(b.kind==='读写带宽')advice='先试减少扫描行数、读取字节或扫描比例，再尝试提高单实例带宽。只加处理并发可能无法改善。';
  else if(b.kind==='分区消费')advice='比较分区和消费者数量，也检查下游处理时长。单独增加较大的一项没有收益。';
  else if(b.kind==='确认窗口')advice='增加消费者或预取窗口，观察积压是否转移到下游。';
  else if(b.kind==='热点写入')advice='试着降低争用同一条记录的写入比例。';
  else if(b.kind==='入口限速')advice='先检查限速保护了哪个下游，再比较放宽后的错误数。';
  else advice='试着增加该层实例数，并查看瓶颈是否转移到其他组件。';
  const over=analysis.peak>b.cap;
  const losses=design.nodes.map(n=>[n,result?.nodes[n.id]]).filter(([,s])=>s?.dropped).sort((a,b)=>b[1].dropped-a[1].dropped);
  const reason=L.reasons;
  return `<div class="explain"><h3>${esc(b.name)} · ${b.kind}</h3>
    <p>每个入口请求预计触发 ${pretty(b.ratio,5)} 次访问。该处上限约 ${pretty(b.local,1)} 次/秒，换算为入口约 <strong>${pretty(b.cap,1)} RPS</strong>。设置的峰值 ${pretty(analysis.peak)} RPS${over?' 高于该上限，持续过久会积压。':' 在上限内，随机波动、故障和排队仍会影响延迟。'}</p>
    ${result?.throughput>b.cap?'<p>短时成功吞吐超过了稳态上限。上限假设长期维持完整的请求组合，短时抽样和较慢路径的拒绝会改变成功样本的组成。请同时看失败与未完成。</p>':''}
    ${losses.length?`<p>${losses.map(([node,s])=>esc(node.name)+' 的本地失败中，'+Object.entries(s.faults).filter(([,v])=>v).map(([k,v])=>reason[k]+' '+pretty(v)+' 次').join('，')).join('。')}。</p>`:''}
    <p>${advice}</p></div>`;
}
function showReport() {
  if(!result)return;
  const r=result,flow=design.flow,b=r.background;
  const asyncInfo=b.enabled?`<div class="explain"><h3>入口响应与后台交付</h3>
    <p>启用「入队成功就返回」的分支只等发布成功。以下按各异步队列收到的消息合计，一次入口可能产生多条。</p>
    <p>入队 <b>${pretty(b.published)}</b>，消费确认 <b>${pretty(b.acked)}</b>，重试耗尽 <b class="${b.failed?'bad':''}">${pretty(b.failed)}</b>，截止未确认 <b class="${b.pending?'bad':''}">${pretty(b.pending)}</b>。最高同时未确认 ${pretty(b.peak)} 条。</p>
    ${b.acked?`<p>从入队到消费确认平均 ${timeText(b.totalDelay/b.acked)}，最慢 ${timeText(b.worstDelay)}。</p>`:''}
    ${b.pending||!b.published?'':`<p>停发后 ${timeText(Math.max(0,b.last-flow.seconds*1000))}，已入队的后台消息全部结算。</p>`}</div>`:'';
  const rows=design.nodes.map(n=>{
    const s=r.nodes[n.id];
    return [clickName(n.id,hintName(n)),pretty(s.arrived),pretty(s.served),reportValue(s.dropped,'本地失败',n.id,'fault'),
      isNaN(s.peakUsage)||L.isSource(n)?'—':percent(s.peakUsage*100),
      reportValue(s.peakWait,'峰值等待',n.id,'fault.full'),timeText(s.meanWait),timeText(s.meanService)];
  });
  const brokers=design.nodes.filter(L.isBroker).map(n=>{
    const s=r.nodes[n.id];
    return [clickName(n.id,hintName(n)),pretty(s.published),pretty(s.acked),reportValue(s.depth,'未确认',n.id,'backlog'),
      reportValue(s.peakBuffer,'峰值未确认',n.id,'fault.overflow'),pretty(s.retried),reportValue(s.exhausted,'重试耗尽',n.id,'backlog')];
  });
  const detail=design.nodes.map(n=>{
    const s=r.nodes[n.id];
    if(L.familyOf(n)==='db')return `<li>${esc(n.name)} 开始点查 ${pretty(s.reads)} 次，写入 ${pretty(s.writes)} 次，全表扫描 ${pretty(s.scans)} 次。</li>`;
    if(L.familyOf(n)==='cache')return `<li>${esc(n.name)} 命中 ${pretty(s.hits)} 次，下游访问以连线统计为准。</li>`;
    if(L.familyOf(n)==='stream')return `<li>${esc(n.name)} 过滤 ${pretty(s.filtered)} 条，窗口仍有 ${pretty(s.windows)} 条。</li>`;
    return '';
  }).join('');
  const failures=design.nodes.filter(n=>n.p.fault&&n.p.fault!=='off').map(n=>{
    const time=n.p.at+n.p.down;
    const after=r.timeline.slice(time);
    const before=r.timeline.slice(0,n.p.at);
    const usual=Math.max(0,...before.map(s=>s.waiting));
    const back=after.findIndex(s=>s.waiting<=usual);
    const clear=after.findIndex(s=>s.waiting===0);
    const peak=Math.max(0,...r.timeline.slice(n.p.at).map(s=>s.waiting));
    const recovery=before.length&&after.length?`故障前最高 ${pretty(usual)}。${back<0?'观察结束时仍未回落到该范围。':'恢复后 '+(back+1)+' 秒，计数首次回落至该范围。'}`:'';
    return `<li>${esc(n.name)} 在第 ${n.p.at} 秒${L.faults[n.p.fault]}，计划第 ${time} 秒恢复。故障开始后各秒末的等待与未确认合计最高 ${pretty(peak)}。${recovery}${!after.length?'观察结束前未看到恢复。':clear<0?'恢复后直到观察结束仍未见该计数归零。':'恢复后首次在第 '+(time+clear+1)+' 秒末归零。'}</li>`;
  }).join('');
  const linkRows=design.edges.map(e=>{
    const s=r.links[e.id];
    return [clickName(e.id,edgeName(e)),esc(L.outName(getNode(e.from),e)),pretty(s.count),
      pretty(s.bytes/1048576,2),reportValue(s.interrupted,'传输中断',e.id,'network'),timeText(s.meanWait),timeText(s.peak)];
  });
  openSheet('report','模拟报告 · '+design.name,`<div class="summary-strip">
    <span>发出 <b>${pretty(r.sent)}</b></span><span>成功 <b class="good">${pretty(r.ok)}</b></span>
    <span>失败 <b class="bad">${pretty(r.failed)}</b></span><span>截止未完成 <b>${pretty(r.open)}</b></span></div>
    <p>${L.modes[flow.mode]}输入 ${flow.seconds} 秒，输入期间成功 ${pretty(r.finished)}，停发后成功 ${pretty(r.ok-r.finished)}。${r.open?'再观察 '+flow.drain+' 秒仍有未完成请求。':'停发后 '+timeText(r.drainMs)+' 完成入口结算。'}</p>
    <p>成功请求的 P50 为 ${timeText(r.p50)}，P95 为 ${timeText(r.p95)}，P99 为 ${timeText(r.p99)}。最多同时有 ${pretty(r.openPeak)} 个入口请求未结算。</p>
    ${asyncInfo}${hintsOn?diagnosis()+reminderStrip(inspection().issues,'all'):''}
    ${failures?'<h3>停机与恢复</h3><ul>'+failures+'</ul>'+tip('该合计包含在途消息与窗口内待发数据，同一请求可能在多个节点计入。流量持续时不一定归零。'):''}
    <h3>组件工作量</h3>
    ${table(['组件','到达','处理结束','本地失败','峰值占用','峰值等待','平均等待','平均处理'],rows)}
    ${tip('本地失败包含拒绝和中断。处理结束包含发生模拟错误的操作。重试和多分支可能令组件计数大于入口数。平均处理含共享 I/O 与热点锁等待，不含后续分支。')}
    ${detail?'<ul>'+detail+'</ul>':''}
    ${brokers.length?'<h3>消息交接</h3>'+table(['队列','入队','已确认','未确认','峰值未确认','计划重试','重试耗尽'],brokers):''}
    <h3>链路传输</h3>${table(['路径','数据','调用','提交量 MiB','传输中断','平均等带宽','最长等带宽'],linkRows)}
    <div class="inline-buttons"><button data-action="trace" ${r.sent?'':'disabled'}>${icon('route')}追踪请求</button><button data-action="csv">${icon('download')}逐秒 CSV</button>
    <button data-action="capacity">${icon('gauge')}测容量</button>
    <button class="solid" data-action="compare">${baseline?'对比基线':'设为基线'}</button></div>
    <p class="tip">当前结果来自本地离散事件模拟，未发起真实请求。<a href="system-design-research.html#model" target="_blank" rel="noopener">查看假设与计算方法</a></p>`,true);
}
function showComparison() {
  if(!baseline||!result)return;
  const m=measures(result,analysis),a=baseline.design;
  const rows=metricDefinitions.map(([key,label,,unit])=>[
    label+' ('+unit+')',pretty(baseline.values[key],2),pretty(m[key],2),delta(key,m[key],baseline.values[key])]);
  const facts=comparisonFacts(result,analysis,design);
  const same=JSON.stringify(a.flow)===JSON.stringify(design.flow)&&JSON.stringify(a.nodes.filter(L.isSource).map(n=>[n.id,n.type,n.p.rps,n.p.kb,L.tune(n)]))===JSON.stringify(design.nodes.filter(L.isSource).map(n=>[n.id,n.type,n.p.rps,n.p.kb,L.tune(n)]));
  const returns=d=>JSON.stringify(d.nodes.filter(n=>n.p.early).map(n=>n.id).sort());
  const responseChange=returns(a)!==returns(design);
  openSheet('comparison','基线对比',`<p>基线为「${esc(a.name)}」，当前为「${esc(design.name)}」。${same?'输入设置和随机种子相同。':'输入条件发生了变化，不能只用组件改动解释差异。'}</p>
    ${responseChange?'<p class="explain">消息返回时机有变化。入口延迟的统计终点不同，请同时比较后台交付情况。</p>':''}
    ${table(['指标','基线','当前','变化'],rows)}
    ${baseline.background?.enabled||result.background.enabled?table(['后台消息','基线','当前'],
       Object.entries({published:'入队',acked:'消费确认',failed:'重试耗尽',pending:'未确认',peak:'最高在途',worstDelay:'最慢确认'}).map(([k,label])=>
         [label,...[baseline.background,result.background].map(b=>!b?.enabled?'—':k==='worstDelay'?b.acked?timeText(b[k]):'—':pretty(b[k]))])):''}
    ${table(['部署与业务','基线','当前'],Object.entries({hosts:'自管主机',dynamic:'弹性工作负载',oom:'内存超限次数',timely:'按时成功',cost:'已知成本'}).map(([k,label])=>[label,baseline.facts[k],facts[k]]))}
    <p>发出 ${pretty(baseline.sent)} → ${pretty(result.sent)}，成功 ${pretty(baseline.ok)} → ${pretty(result.ok)}，失败 ${pretty(baseline.failed)} → ${pretty(result.failed)}，截止未完成 ${pretty(baseline.open)} → ${pretty(result.open)}。</p>
    <div class="inline-buttons"><button data-action="restore">恢复基线设计</button><button data-action="capture">更新基线</button><button data-action="clear-base">移除基线</button></div>
    ${tip('差值为当前减去基线。对比保留至刷新页面，导出文件只保存当前设计。')}`,true);
}
let previousGoal={period:10,repeats:1},goalStamp='';
function showCapacity() {
  if(modelIssues.length){closeSheet();toast(modelIssues[0],true);return;}
  stopPlay();cancelRun();
  const hasAsync=design.nodes.some(n=>n.p.early);
  const g=design.goals||L.goalDefaults,stamp=[g.p95,g.slo,g.success].join('/');
  if(stamp!==goalStamp){
    goalStamp=stamp;
    Object.assign(previousGoal,{budget:g.p95,slo:g.slo,loss:Number((100-g.success).toFixed(8))});
  }
  const data=analysis.bounds.map(b=>[clickName(b.id,b.name),b.kind,pretty(b.ratio,4),pretty(b.local,1),pretty(b.cap,1)]);
  openSheet('capacity','容量测试',`<div class="capacity-start"><span>理想稳态上限</span><strong>${pretty(analysis.bottleneck.cap,0)} <small>RPS</small></strong>
    ${hintsOn?'<span>受限于 '+esc(analysis.bottleneck.name)+' · '+analysis.bottleneck.kind+'</span>':''}</div>
    <p>保留各入口比例和业务参数，切换为平稳流量并关闭计划故障。以总览中的目标为起点，寻找能通过的最高档位。调整下方目标仅影响容量测试。</p>
    <p class="tip">P95 只看成功响应。按时成功还要求全部发出请求中，有足够比例在同一时限内返回成功。填 0 可关闭这项检查。</p>
    ${hasAsync?'<p class="explain">P95 衡量入口响应。对入队就返回的分支，另算后台消息的重试耗尽和未确认比例。两个比例都要满足设定上限。</p>':''}
    <form id="sweep-form">
    ${[['budget','P95 上限 (ms)'],['loss','失败及未完成上限 (%)'],['period','每档输入 (秒)']].map(([key,name])=>`<label>${name}<input type="number" name="${key}" required min="${L.ranges[key][0]}" max="${L.ranges[key][1]}" step="${key==='period'?1:'any'}" value="${previousGoal[key]}"></label>`).join('')}
    <label>每档复测<select name="repeats">${[1,3,5].map(n=>`<option value="${n}" ${n===previousGoal.repeats?'selected':''}>${n} 轮</option>`).join('')}</select></label>
    <label>最低按时成功 (%)<input type="number" name="slo" required min="0" max="100" step="any" value="${previousGoal.slo}"></label>
    <button type="submit" class="solid" id="sweep-go">${icon('play')}开始测试</button></form>
    <div id="sweep-result" role="status"></div><div id="sweep-table"></div>
    ${hintsOn?`<details class="capacity-list" open><summary>各处上限如何换算？${icon('chevron')}</summary>
    ${table(['组件或连线','限制因素','每请求访问','本地上限 /s','入口上限 RPS'],data)}
    ${tip('按每个入口请求预计触发的访问次数换算，取组件、连线和硬件的最低上限。共享主机已合计各组件的资源需求。该估计忽略随机排队、故障、重试和扩容滞后。')}</details>`:''}
    <p class="tip">有限样本和短时模拟用于比较方案，不能证明生产环境的最大请求量。<a href="system-design-research.html#calibration" target="_blank" rel="noopener">如何校准</a></p>`,true);
  const form=$('#sweep-form'),target=$('#sweep-result'),button=$('#sweep-go');
  form.onsubmit=e=>{
    e.preventDefault();
    if(button.dataset.running) {
      cancelRun();target.textContent='本轮已停止。';reset();return;
    }
    const entries=Object.fromEntries(new FormData(form));
    previousGoal={budget:+entries.budget,loss:+entries.loss,slo:+entries.slo,period:+entries.period,repeats:+entries.repeats};
    if(!Number.isInteger(previousGoal.period))return;
    const records=[];
    const draw=()=>{
      $('#sweep-table').innerHTML=table(['目标 RPS','到达 RPS','成功 RPS','P95','按时成功','失败及未完成',...(hasAsync?['后台失败及未确认']:[]),'停发未结算','判定'],records.map(r=>[
        pretty(r.rate),pretty(r.sent/(previousGoal.period*r.runs.length)),pretty(r.throughput),timeText(r.p95),percent(r.onTime,3),percent(r.loss,3),...(hasAsync?[percent(r.backgroundLoss,3)]:[]),pretty(r.endOpen),
        r.pass?'<b class="good">通过</b>':'<span class="bad">'+(r.over?'超过上限':'未通过')+'</span>']));
    };
    function reset() {
      button.innerHTML=icon('play')+'重新测试';delete button.dataset.running;
      for(const input of form.querySelectorAll('input,select'))input.disabled=false;
    }
    button.dataset.running='true';button.innerHTML=icon('stop')+'停止';
    for(const input of form.querySelectorAll('input,select'))input.disabled=true;
    const list=$('.capacity-list');
    if(list)list.open=false;
    $('#sweep-table').innerHTML='';target.textContent='正在模拟各档流量…';
    runJob('sweep',previousGoal,r=>{
      reset();
      target.innerHTML=`<div class="explain"><h3>${r.low?'最高通过 '+pretty(r.low)+' RPS':'没有通过的测试档位'}</h3>
        ${r.limited?'达到本轮浏览器工作量限制，实际边界可能更高。':'最低未通过档位为 '+pretty(r.high)+' RPS。'}
        测试 ${r.records.length} 档，停发后每轮最多等待 ${Math.min(300,Math.max(5,Math.ceil(r.settings.budget/1000)+1))} 秒。到达 RPS 统计实际发出的请求，随机到达时会偏离目标值。
        ${r.seeds.length>1?`<p>每档用种子 ${r.seeds.join('、')} 分别模拟，全部通过才算达标。到达与成功 RPS 为各轮平均，其余列取最差一轮的数值。任一轮没有成功时，P95 记为 —。</p>`:''}</div>`;
      records.sort((a,b)=>a.rate-b.rate);draw();
    },err=>{target.textContent=err;reset();},row=>{records.push(row);target.textContent='已测试 '+records.length+' 档';draw();});
  };
}
function download(text,mime,suffix) {
  const url=URL.createObjectURL(new Blob([text],{type:mime}));
  const a=document.createElement('a');
  a.href=url;a.download=design.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+suffix;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6000);
}
function exportProject() {download(JSON.stringify(design,null,2),'application/json','.json');}
function exportMetrics() {
  if(!result)return;
  const keys=['sent','ok','failed','open','waiting','published','acked','p95'];
  const rows=result.timeline.map((r,i)=>[i,...keys.map(k=>r[k]??'')].join(','));
  rows.unshift('second_start,sent,success,failed,outstanding,waiting_plus_unacked,published,acknowledged,p95_ms');
  download(rows.join('\r\n'),'text/csv;charset=utf-8','-metrics.csv');
}
async function importProject(file) {
  if(!file)return;
  const target=design,session=interview,template=session?.template;
  try {
    if(file.size>L.limits.bytes)throw Error('设计文件不能超过 1 MiB。');
    const next=L.validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
    if(target!==design||session!==interview||template!==interview?.template){
      toast('读取文件时画布已变更。请在目标画布上重新导入。',true);return;
    }
    setProject(next);
  } catch(e) {toast('导入失败，保留原设计。'+(e instanceof SyntaxError?'文件不是有效 JSON。':e.message),true);}
}

/* Run the original graph at several settings before applying any change. */
function showTrials(id=selected) {
  if(modelIssues.length){toast(modelIssues[0],true);return;}
  const n=getNode(id),edge=getEdge(id),h=hostById(id);
  if(!n&&!edge&&!h)return;
  const title=h?h.name:n?n.name:getNode(edge.from).name+' → '+getNode(edge.to).name;
  const list=L.dimensions(design,id);
  stopPlay();cancelRun();
  openSheet('trials','参数对比 · '+title,`
    <p>每次只改一个参数，沿用当前流量曲线、随机种子和故障计划。最多比较 7 档，自动包含当前值。</p>
    <form id="trial-form">
      <label>选择参数<select id="trial-choice">${list.map(a=>`<option value="${a.key}">${a.title}${a.unit?' ('+a.unit+')':''}</option>`).join('')}</select></label>
      <label>取值，用逗号分隔<input type="text" id="trial-values" maxlength="155" autocomplete="off" required></label>
      <button type="submit" class="solid" id="trial-go"></button>
    </form>
    <div id="trial-hint" class="tip"></div>
    <div id="trial-status" role="status"></div>
    <div id="trial-rows"></div>
    <p class="tip">柱长按各列最大值分别缩放。延迟只统计成功请求。零成功时 P95 留空，需结合未完成与失败一起判断。</p>
    <p class="tip">点击「应用」将对应值带回画布，保留已有基线。若尚无基线且当前模拟已完成，会先固定当前结果。</p>`,true);
  const form=$('#trial-form'),choice=$('#trial-choice'),values=$('#trial-values'),go=$('#trial-go');
  const target=$('#trial-rows'),status=$('#trial-status');
  let rows=[],axis,busy=false;
  function indicate(running,message) {
    busy=running;status.textContent=message;
    go.innerHTML=running?icon('stop')+'停止':icon('play')+'开始对比';
  }
  function clear() {
    cancelRun();
    rows=[];target.innerHTML='';
    indicate(false,'');
  }
  function draw() {
    const scale=key=>Math.max(1e-12,...rows.map(r=>r[key]||0));
    const bar=(key,label,r)=>`<span class="trial-cell trial-${key}"><em>${label}</em><i><b style="width:${100*(r[key]||0)/scale(key)}%"></b></i></span>`;
    target.innerHTML=`<div class="trial-row trial-head"><span>${axis.title}</span><span>成功 RPS</span><span>P95 延迟</span><span>失败及未完成</span><span>稳态上限 RPS</span><span></span></div>`+
      rows.map((r,i)=>`<div class="trial-row ${r.current?'trial-now':''}">
        <strong>${r.value}${axis.unit}</strong>
        ${bar('throughput',pretty(r.throughput),r)}${bar('p95',timeText(r.p95),r)}
        ${bar('loss',percent(r.loss,2),r)}
        <span class="trial-bound">${pretty(r.cap,1)}${hintsOn?'<small title="'+esc(r.name+' · '+r.kind)+'">'+esc(r.name)+'</small>':''}</span>
        ${r.current?'<span class="trial-current">当前</span>':`<button type="button" class="plain" data-use="${i}" aria-label="应用 ${axis.title} ${r.value}${axis.unit}">应用</button>`}
        <small>发出 ${pretty(r.sent)}　失败 ${pretty(r.failed)}　截止未完成 ${pretty(r.open)}　峰值未结算 ${pretty(r.peak)}　按时成功 ${pretty(r.timely)}${r.oom?'　OOM '+r.oom+' 次':''}${hintsOn?'　·　'+esc(r.name)+' '+r.kind:''}
        ${r.background.enabled?'<br>后台入队 '+pretty(r.background.published)+'　最高在途 '+pretty(r.background.peak)+'　最慢确认 '+(r.background.acked?timeText(r.background.worstDelay):'—')+'　重试耗尽 '+pretty(r.background.failed)+'　未确认 '+pretty(r.background.pending):''}</small>
      </div>`).join('');
  }
  function run() {
    clear();
    const levels=values.value.trim().split(/[\s,，;；]+/).filter(Boolean).map(Number);
    const total=new Set([...levels,axis.current]).size;
    indicate(true,'正在模拟…');
    runJob('compare',{id,key:axis.key,values:levels},data=>{
      rows=data;draw();
      indicate(false,'已完成 '+rows.length+' 档 · 当前值 '+axis.current+axis.unit+' · 种子 '+design.flow.seed);
    },message=>indicate(false,message),row=>{
      rows.push(row);draw();status.textContent='已完成 '+rows.length+' / '+total+' 档';
    });
  }
  choice.onchange=()=>{
    axis=list.find(a=>a.key===choice.value);
    const hints={kb:'0 KiB 表示沿用输入大小。',scanMs:'0 ms 表示按读量和带宽估算扫描时间。',prefetch:'预取为 0 表示不设预取上限，仍受未确认上限约束。'};
    $('#trial-hint').textContent=axis.min===0&&hints[axis.key]||'';
    values.value=axis.values.join(', ');
    run();
  };
  values.oninput=clear;
  form.onsubmit=e=>{
    e.preventDefault();
    if(busy){cancelRun();indicate(false,'本次对比已停止。');}
    else run();
  };
  target.onclick=e=>{
    const button=e.target.closest('[data-use]');
    if(!button)return;
    const row=rows[+button.dataset.use];
    cancelRun();
    if(result&&!baseline)captureBaseline();
    closeSheet();change(L.applyAxis(design,id,axis.key,row.value));
    toast('已应用 '+axis.title+' '+row.value+axis.unit+'，可撤销');
  };
  choice.onchange();
}

// Waterfall for one sampled entry. An edge's callback includes its descendants,
// so the waiting and service columns use the local timestamps, not callback time.
function showTrace() {
  if(!result?.sent)return;
  if(playTimer)replay();
  const buckets=result.traces.map((row,sec)=>({row,sec})).filter(b=>Object.keys(b.row).length);
  const longest=buckets.reduce((best,b)=>{
    const delay=r=>r.slow?r.slow.end-r.slow.begin:-1;
    return delay(b.row)>delay(best.row)?b:best;
  });
  let initial=buckets.find(b=>b.sec===cursor)||longest;
  const choices={slow:'较慢成功',fast:'较快成功',failed:'失败',open:'截止未完成',scan:'全表扫描'};
  const reasons=L.reasons;
  openSheet('trace','追踪一条请求',`<div class="trace-pick"><label>到达时段<select id="trace-second">
    ${buckets.map(({sec})=>`<option value="${sec}" ${initial.sec===sec?'selected':''}>${sec}–${sec+1} s</option>`).join('')}</select></label>
    <label>抽样类型<select id="trace-kind"></select></label>
    <button class="plain" data-action="report">查看报告 ${icon('arrow')}</button></div>
    <div id="trace-detail"></div>
    <p class="tip">每秒最多跟踪前 ${result.sampleLimit} 个入口请求。较慢和较快分别选取该批成功样本中的最大和最小值。它们只用于观察路径，P95 仍由所有成功请求计算。单条记录最多展示 48 次调用。</p>`,true);
  const seconds=$('#trace-second'),kind=$('#trace-kind');
  function render() {
    const r=result.traces[Number(seconds.value)][kind.value];
    const rows=[],stages=[],nodes=r.spans;
    // If an aborted blocking parent left an active child behind, that child
    // can legitimately complete after the root's result was already known.
    const settlement=v=>v.early?v.confirmed:v.done;
    const last=Math.max(r.end,...nodes.map(v=>settlement(v)??result.stop)),length=Math.max(1e-7,last-r.begin);
    const position=t=>100*clamp((t-r.begin)/length,0,1);
    function bar(t1,t2,css,desc) {
      if(t1==null||t2==null||t1>=t2||t1>=last)return '';
      const width=position(t2)-position(t1);
      return `<i class="stage-${css}" style="left:${position(t1)}%;width:${width}%" title="${desc} ${timeText(Math.min(t2,last)-t1)}"></i>`;
    }
    for(const span of nodes) {
      const n=getNode(span.node),e=getEdge(span.edge),from=getNode(e.from);
      const end=settlement(span)??last,arrive=Math.min(span.arrival,last);
      const spanName=span.action||(L.isBroker(n)?'消息发布':n.p.job?L.jobs[n.p.job][0]:L.groups[L.familyOf(n)]);
      const waiting=span.start==null?Math.max(0,end-arrive):span.start-arrive;
      const processing=span.start==null?null:(span.finished??end)-span.start;
      const hold=span.finished!=null&&(span.release!=null||L.isBroker(n)||n.p.windowMs>0)?
        (span.release??end)-span.finished:0;
      const tag=span.early?(span.delivered==null?'后台未确认':span.delivered?'后台已确认':'后台失败'):
        span.fault?reasons[span.fault]:span.result===false?'下游失败':span.done==null?'未完成':spanName;
      const text=`${esc(n.name)}<small class="${span.result===false||span.delivered===false?'bad':''}">${tag}${span.attempts>1?' · '+span.attempts+' 次投递':''}</small>`;
      const bars=bar(span.sent,arrive,'wire','链路')+
        bar(arrive,span.start??end,'queue','排队')+
        bar(span.start,span.finished??end,'work','处理')+
        (hold?bar(span.finished,span.finished+hold,'buffer','等待发出'):'')+
        bar(span.release??span.finished,end,'child','下游与确认')+
        (span.fault?`<em style="left:${position(end)}%" title="${reasons[span.fault]}"></em>`:'');
      stages.push(`<div class="trace-stage"><div title="${esc(n.name)}">${text}</div><div class="stage-lane">${bars}</div></div>`);
      rows.push([clickName(n.id,n.name),esc(L.outName(from,e)),pretty(span.kb,3),
        timeText(arrive-span.sent),timeText(waiting),timeText(processing),timeText(hold),settlement(span)==null?'待定':timeText(end-r.begin)]);
    }
    const status=r.result===false?'失败':r.result?'成功':'截止未完成';
    $('#trace-detail').innerHTML=`<p><strong>${esc(getNode(r.source).name)} #${r.id}</strong> 在 ${pretty(r.begin/1000,4)} 秒发出，${status}，${r.result==null?'已观察':'端到端'} <strong>${timeText(r.end-r.begin)}</strong>。</p>
      <div class="waterfall"><div class="trace-key"><span class="stage-wire">链路</span><span class="stage-queue">排队</span><span class="stage-work">本地处理</span><span class="stage-buffer">等待发出</span><span class="stage-child">下游与确认</span></div>
      ${stages.join('')}<div class="trace-stage"><div></div><div class="trace-axis"><span>0</span><span>${timeText(length/2)}</span><span>${timeText(length)}</span></div></div></div>
      <p class="tip">同一时间段的横条表示并行或嵌套调用，不能直接相加。链路含带宽等待，处理含共享读写与热点锁竞争。最右列从入口发出时算起。${nodes.some(v=>v.early)?'入队成功就返回的队列按后台确认时刻绘制，下游可能在入口返回后继续运行。':last>r.end?'调用方已中断，发出的下游任务仍可能继续。':''}${r.clipped?'此请求还有未展示的分支。':''}</p>
      ${table(['组件','收到的数据','KiB','链路','排队','处理','待发','结算时刻'],rows)}`;
  }
  function selectSecond() {
    const previous=kind.value,row=result.traces[Number(seconds.value)];
    kind.innerHTML=Object.keys(row).map(key=>`<option value="${key}" ${key===previous?'selected':''}>${choices[key]}</option>`).join('');
    render();
  }
  seconds.onchange=selectSecond;kind.onchange=render;selectSecond();
}

// Preview a family without mutating the canvas or the user's saved design.
const byKind=type=>Object.values(L.catalog).filter(v=>v.family===L.catalog[type].family);
const sourceLink=(name,url)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(name)} ${icon('external')}</a>`;
const methodLink=(name='模型与依据',hash='infrastructure')=>sourceLink(name,'system-design-research.html#'+hash);
const sourceList=type=>`<ul class="sources">${technology[type].sources.map(([name,url])=>'<li>'+sourceLink(name,url)+'</li>').join('')}</ul>`;
const numbered=(f,v)=>f.options?f.options[v]:pretty(v,5)+(f.unit?' '+f.unit:'');
const chooser=(values,current)=>values.map(([v,label])=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(label)}</option>`).join('');
function placementTitle(c,brief=false){
  const ids=getNode(c.id)?.on;
  if(ids?.length>1)return brief?ids.length+' 个主机组':ids.map(id=>hostById(id).name).join('、');
  return c.managed?'供应商托管':c.source?'外部输入':c.h?c.h.name:'每实例独占';
}
function selectionActions(n) {
  const c=analysis.plan.nodes.get(n.id);
  return `<div class="node-tools">
    <button class="plain" data-tech="${n.type}" data-for="${n.id}">${icon('compare')}选型对比</button>
    ${c.source?'':`<button class="plain" data-place="${n.id}" title="${esc(placementTitle(c))}">${icon(c.managed?'cloud':'server')}<span>${esc(c.h?placementTitle(c,true):c.managed?'托管配额':'部署位置')}</span></button>`}
  </div>`;
}
function tuneFields(n) {
  const values=L.tune(n),fields=L.fields(n),c=analysis.plan.nodes.get(n.id);
  const row=([key,f])=>{
    const attrs=`data-tune="${key}" data-for="${n.id}" aria-label="${esc(f.name)}"`;
    const input=f.options?`<select ${attrs}>${chooser(Object.entries(f.options),values[key])}</select>`:
      `<span class="val"><input type="number" min="${f.min}" max="${f.max}" step="${f.integer?'1':'any'}" value="${values[key]}" ${attrs}>${f.unit?'<small>'+f.unit+'</small>':''}</span>`;
    return `<label class="field tune-row"><span>${esc(f.name)}</span>${input}</label>${tip(esc(f.note))}`;
  };
  const common=Object.entries(fields).filter(([k])=>L.common.includes(k));
  const tech=Object.entries(fields).filter(([k])=>!L.common.includes(k));
  const choices=moreFields('choices','选型与行为 · '+tech.length,
    tech.map(row).join('')+`<button class="slim" data-tech="${n.type}" data-for="${n.id}">${icon('book')}查看依据与同类对比</button>`);
  if(!common.length)return choices;
  const reserved=c.slots.map(r=>r.ram),min=Math.min(...reserved),max=Math.max(...reserved);
  return choices+moreFields('usage','实例资源预算',
    tip('单实例静态内存约 '+pretty(min,2)+(min===max?'':'–'+pretty(max,2))+' MiB。仅累计已配置项，零值可能代表尚未测量。')+
    `<button class="slim" data-measure="${n.id}">${icon('sliders')}用实测数据校准</button>`+
    common.map(row).join('')+tip(methodLink('资源计算与实测样本'))+
    `<button class="slim" data-place="${n.id}">${icon('server')}管理部署</button>`);
}
function checkTuning(el){
  const n=getNode(el.dataset.for);
  if(!n||el.type!=='number')return;
  const cfg={...L.tune(n),[el.dataset.tune]:el.valueAsNumber};
  const problem=L.tuningConflict(n,cfg);
  for(const input of fields.querySelectorAll('[data-tune][aria-invalid]')){
    input.removeAttribute('aria-invalid');input.removeAttribute('aria-errormessage');
  }
  $('#tune-error')?.remove();
  if(problem||!el.validity.valid||el.value===''){
    const note=document.createElement('p');
    note.id='tune-error';note.className='form-error';note.setAttribute('role','alert');
    note.textContent=problem?.message||el.getAttribute('aria-label')+' 需填 '+el.min+' 至 '+el.max+(el.step==='1'?' 的整数。':' 的数值。');
    for(const k of problem?.keys||[el.dataset.tune]){
      const input=fields.querySelector('[data-tune="'+k+'"]');
      input.setAttribute('aria-invalid','true');input.setAttribute('aria-errormessage',note.id);
    }
    el.closest('label').after(note);
    return note.textContent;
  }
}
function setTuning(el){
  const {tune:key,for:id}=el.dataset,n=getNode(id),v=el.type==='number'?el.valueAsNumber:el.value;
  if(!n)return;
  const error=checkTuning(el);
  if(error){
    toast(error+' 已还原。',true);
    el.value=L.tune(n)[key];checkTuning(el);return;
  }
  edit(d=>{
    const node=d.nodes.find(x=>x.id===id);
    (node.tune??={})[key]=v;
  },{merge:id+'-decision-'+key});
}
let peekTimer;
function hidePeek(){clearTimeout(peekTimer);$('#tech-peek').hidden=true;}
function peek(target) {
  hidePeek();if(phone.matches||sheet.open)return;
  const type=target.dataset.type||target.dataset.tech;
  peekTimer=setTimeout(()=>{
    if(!target.isConnected||sheet.open||surface!=='map')return;
    const c=L.catalog[type],info=technology[type],el=$('#tech-peek'),box=target.getBoundingClientRect();
    el.innerHTML=`<div class="tech-name">${emblem(type)}<strong>${esc(c.title)}</strong></div>
      <p>${esc(info.purpose)}</p><p>${esc(info.choose)}</p>
      <small>点 ${icon('info')} 查看特性、来源与 ${byKind(type).length-1} 种同类技术</small>`;
    el.hidden=false;
    el.style.left=Math.min(innerWidth-el.offsetWidth-10,$('#palette').getBoundingClientRect().right+6)+'px';
    el.style.top=clamp(box.top-10,10,innerHeight-el.offsetHeight-10)+'px';
  },420);
}
function initSelection(){
  const lib=$('#library');
  for(const evt of ['mouseover','focusin'])lib.addEventListener(evt,e=>{
    const item=e.target.closest('button');if(item&&!item.contains(e.relatedTarget)&&
      (item.dataset.type||item.dataset.tech))peek(item);
  });
  for(const evt of ['mouseout','focusout'])lib.addEventListener(evt,e=>{
    const item=e.target.closest('button');if(item&&!item.contains(e.relatedTarget))hidePeek();
  });
  for(const evt of ['dragstart','pointerdown'])lib.addEventListener(evt,hidePeek);
  $('.palette-scroll').addEventListener('scroll',hidePeek);
  fields.addEventListener('input',e=>{if(e.target.dataset.tune)checkTuning(e.target);});
  fields.addEventListener('change',e=>{if(e.target.dataset.tune)setTuning(e.target);});
}
function historical(left,right){
  if(![left,right].every(v=>v==='mysql'||v==='postgres'))return '';
  const sample=sqlSamples,root='https://github.com/ClickHouse/ClickBench/blob/'+sample.ref+'/';
  const series=a=>a.map(v=>pretty(v,3)).join(' / ');
  return `<section class="history-data"><h3>公开实测 · ClickBench</h3>
    <p>${sample.date}，两者均为 ${sample.machine} 单机、未调优。下表是每条分析查询连续三次的原始秒数。</p>
    ${table(['查询',L.catalog[left].title+' · 秒',L.catalog[right].title+' · 秒'],
      sample.queries.map(v=>['Q'+v.id+' '+v.name,series(v[left]),series(v[right])]))}
    <p>整表计数的首轮和后两轮快慢次序不同。原记录均标记 no-cold，不能把三轮当作冷、热缓存对照。该实验没有测并发交易，数据不参与上方模拟。</p>
    <div class="data-links">${sample.paths.map((v,i)=>sourceLink(['MySQL 记录','PostgreSQL 记录','MySQL 查询','PostgreSQL 查询'][i],root+v)).join('')}</div>
    </section>`;
}
function trialOption(type,kind,key,field,value){
  const attrs=`data-tweak="${key}" data-section="${kind}" data-variant="${type}" title="${esc(field.note||field.name)}" aria-label="${esc(L.catalog[type].title+' · '+field.name)}"`;
  if(field.options)return `<select ${attrs}>${chooser(Object.entries(field.options),value)}</select>`;
  return `<input type="number" ${attrs} min="${field.min}" max="${field.max}" step="${field.integer?1:'any'}" required value="${value}">`;
}
function tweakTable(ns,types,heading){
  const fields=ns.map(n=>L.fields(n)),cfg=ns.map(n=>L.tune(n));
  const keys=[...new Set(fields.flatMap(p=>Object.keys(p)))];
  const rows=keys.map(key=>{
    const f=fields[0][key]||fields[1][key];
    const labels=[...new Set(fields.map(p=>p[key]?.name).filter(Boolean))];
    const notes=[...new Set(fields.map(p=>p[key]?.note).filter(Boolean))];
    const label=esc(labels.join(' / '))+(f.unit?' · '+esc(f.unit):'');
    const help=notes.length?`<details class="knob-help"><summary>${label}</summary>${notes.map(v=>'<p>'+esc(v)+'</p>').join('')}</details>`:label;
    return [help,...fields.map((p,i)=>p[key]?trialOption(types[i],'tune',key,p[key],cfg[i][key]):'—')];
  });
  const costs={copies:'静态实例数',lanes:'并发配置',ms:'基础耗时 / ms',writeMs:'写入 / ms',scan:'扫描比例 / %',write:'写入比例 / %',hit:'命中率 / %',consumers:'消费者',partitions:'分区数',readMB:'单实例 MiB/s'};
  Object.assign(costs,{rows:'扫描行数',rowBytes:'每行读取 / B'});
  const basics=Object.entries(costs).filter(([k])=>ns.some(n=>k in n.p)).map(([k,name])=>{
    const [min,max,step=1]=L.ranges[k];
    return [name,...ns.map(n=>{
      if(!(k in n.p))return '—';
      if(k==='rowBytes'&&n.type==='dynamo')return '按项目大小';
      const h=L.effective(design,n);
      if(k==='copies'&&h&&h.kind!=='server')return h.min+'–'+h.max+' 动态';
      if(k==='lanes'&&(n.type==='redis'||h?.kind==='lambda'))return '1 槽';
      return trialOption(n.type,'p',k,{name,min,max,integer:step===1},n.p[k]);
    })];
  });
  return `<div class="tweak-table">${table(heading,[...basics,...rows])}</div>`;
}
const tweakHint=()=>'<div id="trial-issue" role="alert" class="form-error"></div>';
function trialBase(pair){
  if(pair.id)return design;
  const d=L.reference(pair.left);
  if(design.goals)d.goals={...design.goals};
  return d;
}
function markTrialSettings(pair){
  if(!hintsOn)return;
  const slot=pair.id||'nt',base=trialBase(pair);
  const items=[pair.left,pair.right].flatMap(variant=>{
    const d=L.variantFor(base,slot,variant,pair.changes);
    const report=L.diagnose(d,L.analyze(d),null);
    return (report.byNode.get(slot)||[]).map(v=>({...v,variant}));
  });
  markControls($('#tech-results .tweak-table'),items,(v,el)=>{
    const {tweak,section,variant}=el.dataset;
    return variant===v.variant&&matchesField(v,section==='p'?'part':'tune',slot,tweak);
  });
}
function promptActions(types){
  return `<div class="compare-cta"><button data-topic="params" class="plain">${icon('sliders')}调整两列参数</button>
     <button data-reset-pair class="plain">恢复参数</button></div>`;
}
function scenarioAction(types){
  const choice=L.pairedExercise(...types);
  if(!choice)return '';
  return `<div class="tech-scenario"><strong>对照练习</strong><p>${esc(choice.note)}</p>
    <button class="plain" data-exercise>${icon('play')}${choice.label}</button>
    <small>载入两列练习参数并试跑，保留原设计。</small></div>`;
}
function exerciseSummary(rows){
  const [a,b]=rows;
  if(!techPair.exercise||a.error||b.error)return '';
  const label=esc(L.pairedExercise(a.type,b.type).note);
  const sql=a.type==='mysql'||a.type==='postgres';
  const explanation=sql?'注意每次物理读写要同时满足带宽与 IOPS 预算。页更小可以减少字节数，但若每页耗时已由 IOPS 决定，P95 可能相同。':
    'Kafka 消费确认后仍保留日志。RabbitMQ 确认完成会释放对应消息的空间。实际磁盘还受清理与压缩影响。';
  return `<div class="tech-scenario"><strong>本轮对照练习</strong><p>${label}</p><p>${explanation}</p></div>`;
}
const compareTopics={decision:'选型依据',params:'参数差异',measure:'性能试跑',references:'资料来源'};
let techPair=null;
function showTechnology(left,id='',right='',topic='decision',practice=false){
  hidePeek();
  const family=byKind(left);
  if(!family.some(t=>t.type===right&&right!==left))right=family.find(t=>t.type!==left).type;
  const placed=design.nodes.filter(n=>L.familyOf(n)===L.catalog[left].family);
  if(!id&&!modelIssues.length)id=(placed.find(n=>n.type===left&&n.id===selected)||placed.find(n=>n.type===left))?.id||'';
  techPair={left,right,id,topic,changes:{}};
  const exercise=practice&&L.pairedExercise(left,right);
  if(exercise)Object.assign(techPair,{id:'',changes:exercise.changes,topic:'measure',exercise:true});
  openSheet('technology',L.groups[L.catalog[left].family]+' · 技术对比',
    `<div class="compare-head"><div class="tech-header"></div><div class="tech-switch" role="group" aria-label="比较内容"></div></div><div class="tech-body"></div>`,true);
  const redraw=()=>{
    const pair=techPair,types=[pair.left,pair.right];
    $('.tech-header').innerHTML=types.map((type,i)=>{
      const key=i?'right':'left',applied=getNode(pair.id)?.type===type&&!pair.changes[type];
      return `<div class="tech-side">${emblem(type)}
        <select data-compare="${key}" aria-label="${i?'对比技术':'当前技术'}">${chooser(family.map(c=>[c.type,c.title]),type)}</select>
        <button class="plain" data-use="${type}" ${applied?'disabled':''}>${icon(applied?'check':pair.id?'compare':'plus')}${applied?'已选':pair.id?'应用':'添加'}</button>
      </div>`;
    }).join('');
    $('.tech-switch').innerHTML=Object.entries(compareTopics).map(([key,label])=>`<button class="plain" aria-pressed="${pair.topic===key}" data-topic="${key}">${label}</button>`).join('');
    const duo=(fn)=>`<div class="tech-duo">${types.map(type=>'<div>'+fn(type)+'</div>').join('')}</div>`;
    const body=$('.tech-body');
    if(pair.topic==='decision'){
      const lines={purpose:'解决什么问题',choose:'什么时候选它',model:'访问方式',guarantees:'语义与可靠性',scaling:'扩展方式与限制',ops:'运维与故障',resources:'资源与配额'};
      body.innerHTML=Object.entries(lines).map(([key,title])=>`<h3>${title}</h3>${duo(type=>esc(technology[type][key]))}`).join('')+
        `<button class="solid try-pair" data-topic="measure">${icon('play')}用相同流量试跑</button>`;
    }else if(pair.topic==='references'){
      body.innerHTML=duo(sourceList)+`<p>上面是技术文档与参考实现。每种部署的官方约束、模型简化与本机测量见${methodLink()}。</p>`;
    }else{
      const options=placed.map(n=>[n.id,hintName(n)+(n.name===L.catalog[n.type].title?'':' · '+L.catalog[n.type].title)]);
      body.innerHTML=`<div class="test-choice"><label>试跑位置 <select id="trial-slot" aria-label="试跑位置">
        ${chooser([...options,['','独立样例 · 12 秒']],pair.id)}</select></label>
        <span>${pair.id?'沿用当前拓扑、流量和随机种子':'等间隔 · 500 → 1,500 → 500 RPS'}</span></div><div id="tech-results" aria-live="polite"></div>`;
      const host=$('#tech-results');
      const base=trialBase(pair),slot=pair.id||'nt';
      const ns=types.map(type=>L.variantFor(base,slot,type,pair.changes).nodes.find(v=>v.id===slot));
      const intro=`<p class="comparison-note">试跑保留输入与手动修改的共用参数。两列可以分别调整。${pair.id?'点「应用」后才会替换画布节点。':'点「添加」会把该列作为新组件放到画布上，原节点保持不变。'}${ns.some(n=>getNode(pair.id)?.on?.length&&!n.on?.length)?'有方案无法使用原部署，将转至默认环境。':''}${ns.some(n=>n.type==='sqlite')?'SQLite 样本为特定内存表，请按数据量重测。':''}</p>`;
      if(pair.topic==='params'){
        const heading=['参数',...types.map(type=>L.catalog[type].title)];
        const tip=hintsOn?'<p class="trial-tip">两列分别检查配置。点选标记的参数可查看原因，实际运行表现请用相同流量试跑。</p>':'';
        host.innerHTML=intro+scenarioAction(types)+tweakHint()+tip+tweakTable(ns,types,heading)+`<p>点参数名称展开计算口径。横线表示模型没有相应设置。处理耗时为场景输入，不能用于产品排名。部署策略可能进一步限制实际并发或覆盖实例数。</p>`+
          `<div class="compare-cta"><button class="solid" data-topic="measure">${icon('play')}用相同流量试跑</button><button class="plain" data-reset-pair>恢复参数</button></div>`;
        markTrialSettings(pair);
      }else{
        host.innerHTML='<p>正在用相同流量运行两个方案…</p>';
        runJob('technologies',pair,rows=>{
          if(host.isConnected)host.innerHTML=exerciseSummary(rows)+pairScores(rows)+promptActions(types)+
            (pair.exercise?'':scenarioAction(types))+intro+historical(...types);
        },error=>{if(host.isConnected)host.innerHTML=`<p class="bad">${esc(error)}</p>`+historical(...types);});
      }
    }
    $('#sheet-content').scrollTop=0;sheet.scrollTop=0;
  };
  const root=$('#sheet-content');
  root.onchange=e=>{
    if(sheetKind!=='technology')return;
    const key=e.target.dataset.compare,val=e.target.value;
    if(e.target.dataset.tweak){
      const el=e.target,{variant:type,section,tweak}=el.dataset;
      const next=clone(techPair.changes);
      const entry=next[type]??={};
      (entry[section]??={})[tweak]=el.type==='number'?el.valueAsNumber:val;
      const message=$('#trial-issue');
      try{
        if(!el.checkValidity())throw Error(el.getAttribute('aria-label')+' 请输入 '+el.min+' 到 '+el.max+' 的有效值。');
        const d=trialBase(techPair);
        L.variantFor(d,techPair.id||'nt',type,next);
        techPair.changes=next;techPair.exercise=false;
        markTrialSettings(techPair);
        const button=$('.tech-header [data-use="'+type+'"]');
        if(techPair.id){button.disabled=false;button.innerHTML=icon('check')+'应用';}
        message.textContent='';
      }catch(err){message.textContent=err.message;el.value=techPair.changes[type]?.[section]?.[tweak]??el.defaultValue??el.querySelector('option[selected]')?.value??'';
        message.scrollIntoView({block:'center'});}
      return;
    }
    if(key){
      const other=key==='left'?'right':'left';
      if(val===techPair[other])techPair[other]=techPair[key];
      techPair[key]=val;techPair.changes={};techPair.exercise=false;redraw();$('.tech-header [data-compare="'+key+'"]').focus({preventScroll:true});
    }else if(e.target.id==='trial-slot'){techPair.id=val;techPair.changes={};techPair.exercise=false;redraw();}
  };
  root.onclick=e=>{
    if(sheetKind!=='technology')return;
    const btn=e.target.closest('button');if(!btn)return;
    const {topic,use}=btn.dataset;
    if(btn.hasAttribute('data-exercise')){
      const exercise=L.pairedExercise(techPair.left,techPair.right);
      if(!exercise)return;
      techPair.changes=exercise.changes;techPair.exercise=true;techPair.topic='measure';redraw();return;
    }
    if(btn.hasAttribute('data-reset-pair')){techPair.changes={};techPair.exercise=false;redraw();return;}
    if(topic){techPair.topic=topic;redraw();$('.tech-switch [data-topic="'+topic+'"]').focus({preventScroll:true});}
    if(use){
      const old=getNode(techPair.id);
      if(old){
        const next=L.variantFor(design,old.id,use,techPair.changes),n=next.nodes.find(v=>v.id===old.id);
        const moved=old.on?.length&&!n.on?.length;
        if(change(next,{selection:old.id,pane:'node'})){
          closeSheet();openNode(old.id);
          toast('已更换为 '+L.catalog[use].title+(moved?'。原部署不兼容，已改用默认环境。':'，可撤销。'));
        }
      }else{
        // The independent reference can carry shared values that differ
        // from this product's defaults, especially the entrance rate.
        const trial=L.variantFor(L.reference(techPair.left),'nt',use,techPair.changes);
        const chosen=trial.nodes.find(v=>v.id==='nt');
        closeSheet();changeSurface('map');addComponent(use,null,null,null,chosen);
      }
    }
  };
  redraw();
}
function pairScores(rows){
  const calc=fn=>rows.map(row=>row.error?'—':fn(row));
  const headings=['同输入模拟',...rows.map(r=>L.catalog[r.type].title)];
  const results=[
    ['入口成功吞吐 / RPS',...calc(v=>pretty(v.throughput))],
    ['入口 P95',...calc(v=>timeText(v.p95))],
    ['失败或未完成',...calc(v=>percent(v.loss,2))],
    ['按时成功',...calc(v=>v.timely==null?'—':percent(v.timely,2))],
    ['理想上限 / RPS',...calc(v=>pretty(v.cap))],
    ...(hintsOn?[['限制因素',...calc(v=>esc(v.blocking))]]:[]),
    ['此处到达 / 本地失败',...calc(v=>pretty(v.arrived)+' / '+pretty(v.dropped))],
    ['单实例内存峰值（含常驻）',...calc(v=>v.mem?pretty(v.mem,3)+' MiB':'—')]
  ];
  if(rows.some(r=>r.peakBuffer))results.push(['未确认峰值',...calc(v=>pretty(v.peakBuffer))],['后台损失与积压',...calc(v=>percent(v.background,2))]);
  const machine=fn=>calc(v=>v.source||v.hosting==='managed'?'—':fn(v));
  if(rows.some(v=>!v.source&&v.hosting!=='managed')){
    results.push(['在线峰值 / 承载主机',...machine(v=>v.peak+' 实例 / '+(['lambda','run'].includes(v.hosting)?'托管':v.hosts+' 台'))],
      ['组件 CPU 时间',...machine(v=>timeText(v.cpuMs))],
      ['组件等待 CPU',...machine(v=>timeText(v.cpuWait))],
      ['组件磁盘读写提交量',...machine(v=>mib(v.diskMiB))],
      ['所在主机磁盘忙碌峰值',...machine(v=>percent(v.ioPeak*100,2))],
      ['所在主机期末占用空间',...machine(v=>mib(v.volume))]);
  }
  if(rows.some(v=>v.knownCost!=null))results.push(['系统已知成本',...calc(v=>v.knownCost==null?'未定价':'¥'+pretty(v.knownCost,5)+(v.partial?' · 部分':''))]);
  const notices=rows.map(v=>v.error||(hintsOn?v.issues.slice(0,3).join('、'):''));
  const deadline=rows.find(v=>v.deadline)?.deadline;
  return `<p>统计入口到必需分支完成的表现。两列均为教学模拟。${deadline?'按时成功要求在 '+timeText(deadline)+' 内返回成功。':''}</p>`+
    table(headings,results)+(rows.some(v=>v.hosts)?'<p class="tip">组件读写量与 CPU 时间跨实例累计。主机占用包含其他同机组件，空间在观察结束时统计。自动独占会根据配置估算规格，公平比较时可先绑定相同主机。</p>':'')+
    notices.map((notice,i)=>notice?`<p class="tech-alert">${esc(headings[i+1])} · ${esc(notice)}</p>`:'').join('')+
    (rows.every(r=>!r.error)&&rows[0].p95===rows[1].p95&&rows[0].loss===rows[1].loss?
    '<p>本轮入口 P95 和失败及未完成比例相同。再看内存、磁盘读写量和后台积压，两个方案的资源开销仍可能不同。</p>':'');
}

// A replica stack and a separate host stack encode different quantities.
// Show at most three silhouettes. Never create one DOM element per replica.
function stackedPart(n,count) {
  const depth=count<1?0:Math.min(3,count);
  return `<span class="replica-stack depth-${depth}" data-size="${count}" aria-hidden="true">
    ${Array.from({length:Math.max(0,depth-1)},(_,i)=>`<i style="--i:${depth-1-i}" class="${L.catalog[n.type].color}"></i>`).join('')}${emblem(n.type)}</span>`;
}
const shapeKeys=['cores','ram','reserve','storage','diskMB','iops','nic','files'];
const shapeKey=h=>shapeKeys.map(k=>h[k]).join('/');
const hostById=id=>(design.hosts||[]).find(h=>h.id===id);
const hardwareFor=c=>c.hosts.map(id=>analysis.plan.machines.get(id));
function stackMachines(count,shapes=1,kind='server'){
  const n=Math.min(3,Math.max(1,count)),layers=[];
  for(let i=n-1;i>=0;i--){
    const tone=i<shapes?i:0;
    layers.push(`<g transform="translate(${i*4},${8-i*4})" class="tier-${tone}">
      <rect width="24" height="16" x="1" y="1" rx="3.5" fill="var(--control)" stroke="currentColor" stroke-width="1.7"/>
      <path d="M2 9H24M5 5.2h1M5 13h1M11 5.2h9M11 13h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></g>`);
  }
  if(['run','lambda','managed'].includes(kind))return icon(kind==='lambda'?'lambda':'cloud');
  return `<svg class="machine-stack ${count?'':'idle'}" aria-hidden="true" viewBox="0 0 34 27">${layers.join('')}</svg>`;
}
function locationLabel(n,count,live=false,activeHosts) {
  const c=analysis.plan.nodes.get(n.id);
  if(c.source)return esc(nodeDetail(n));
  if(c.managed)return `${stackMachines(1,1,'managed')} 托管 · ${n.p.copies} 分片`;
  count??=c.initial;
  const types=new Set(hardwareFor(c).map(m=>shapeKey(m.spec))).size;
  const units=activeHosts??c.count;
  const stamp=c.dynamic&&!live&&result?'峰':'';
  const hosts=c.type==='lambda'?'函数':c.type==='run'?'容器':units+'台';
  const short=String(count).length+String(units).length+stamp.length>4;
  const label=short?`${hosts}·${stamp}${count}实例`:`${hosts} · ${stamp}${count}实例`;
  return `${stackMachines(units,types,c.type)}<span class="${short?'dense-count':''}">${label}</span>`;
}
const mib=v=>v>=1024?pretty(v/1024,2)+' GiB':pretty(v,2)+' MiB';
const shapeText=h=>pretty(h.cores,2)+' 核 · '+mib(h.ram);
const hostNumbers={
  units:['相同配置主机数','台'],cores:['每台 vCPU','核'],ram:['每台内存','MiB'],reserve:['系统预留','MiB'],
  storage:['磁盘容量','GiB'],diskMB:['磁盘带宽','MiB/s'],iops:['随机 I/O 上限','IOPS'],nic:['网卡单向带宽','Mbit/s'],
  files:['文件描述符上限','个'],restart:['整机 OOM 后重启','秒'],at:['开始时刻','秒'],down:['停机时长','秒'],victim:['第几台停机','0 为全部'],
  min:['常驻实例','个'],max:['扩容上限','个'],target:['目标利用率','%'],period:['控制器采样间隔','秒'],
  cool:['缩容等待','秒'],boot:['实例启动时间','ms'],podCPU:['每实例 vCPU','核'],podRAM:['每实例内存','MiB'],
  concurrency:['每容器并发上限','次'],backlog:['目标未确认量','条 / Pod'],rate:['每台每小时','元'],perCall:['每百万次启动调用','元'],timeout:['请求超时','秒']
};
function formNumber(k,label,unit,value,limits,opts={}){
  const [lo,hi,decimal]=limits;
  return `<label class="entry"><span>${esc(label)}</span><span>
    <input type="number" name="${k}" aria-label="${esc(label)}" min="${lo}" max="${hi}" step="${decimal?'any':1}"
      ${opts.optional?'':'required'} value="${value}" inputmode="${decimal?'decimal':'numeric'}">${unit?'<small>'+esc(unit)+'</small>':''}</span></label>`;
}
const groupInputs=(heading,body,hint='')=>`<fieldset class="host-set"><legend>${heading}</legend>
  <div class="form-grid">${body}</div>${hint?`<p>${hint}</p>`:''}</fieldset>`;
function freshId(){
  let i=1;while(hostById('h'+i)||getNode('h'+i)||getEdge('h'+i))i++;
  return 'h'+i;
}
function platformPicker(node){
  const n=getNode(node);
  openSheet('platforms','新建部署环境',
    `<p>自建主机可以混部。托管策略对每个接入的组件分别扩缩，Kubernetes 工作负载共用节点池。</p>
    <div class="platform-list">${Object.entries(L.platforms).map(([k,[label,symbol,desc]])=>{
      const why=n?L.hostReason(n,{kind:k}):'';
      return `<button data-platform="${k}" data-for="${node||''}" ${why?'disabled':''}>
        <span class="emblem ${k==='server'?'teal':L.pod(k)?'blue':'violet'}">${icon(symbol)}</span>
        <span><b>${label}</b><small>${esc(why||desc)}</small></span>${icon('next')}</button>`;
    }).join('')}</div>
    <p>${methodLink('平台支持范围和简化规则','scaling')}</p>`);
}
function hostForm(kind,id,node){
  const n=getNode(node),old=hostById(id);
  const name=kind==='server'?'服务器':L.platforms[kind][0];
  const same=(design.hosts||[]).filter(h=>h.kind===kind).length;
  let h=old?clone(old):L.host(freshId(),kind,name+' '+(same+1));

  const physical=L.metal(kind),cloud=!physical,lambda=kind==='lambda',run=kind==='run',pod=L.pod(kind);
  const control=k=>{
    let [label,unit]=hostNumbers[k];
    let limits=L.hostLimits[k];
    if(k==='podCPU'&&run)return `<label class="entry"><span>每容器 vCPU</span><select aria-label="每容器 vCPU" name="podCPU">${chooser([1,2,4,6,8].map(v=>[v,v+' 核']),h.podCPU)}</select></label>`;
    if(k==='podRAM'&&lambda)limits=[128,10240];
    if(k==='timeout'&&lambda)limits=[1,1800];
    if(k==='min'&&kind==='hpa')limits=[1,128];
    if(k==='rate'&&cloud)label='每实例在线小时';
    if(k==='min'&&lambda)label='预热执行环境';
    if(k==='max'&&lambda)label='并发额度';
    if(k==='podCPU'&&pod)label='Pod CPU 请求与上限';
    if(k==='podRAM'&&pod)label='Pod 内存请求与上限';
    return formNumber(k,label,unit,h[k],limits);
  };
  const items=s=>s.split(' ').map(control).join('');
  const config=physical?`<div class="shape-options" aria-label="主机参考规格">${Object.entries(L.shapes).map(([k,[label]])=>
    `<button type="button" data-shape="${k}">${label}</button>`).join('')}</div>`+
    groupInputs('主机规格',items('units cores ram reserve'), '快捷规格按 M7i 和 gp3 的基准能力填写。预留、可用文件数和恢复时间请按环境调整。')+
    `<details class="host-detail" open><summary>每台主机的磁盘、网络与连接 ${icon('chevron')}</summary>
      <div class="form-grid">${items('storage diskMB iops nic files'+(pod?'':' restart'))}</div></details>`:'';
  const autoscale=kind==='server'?'':groupInputs(pod?'每个组件的 Pod 策略':'每个组件的托管策略',
    items('min max '+(lambda?'':'podCPU ')+'podRAM boot cool'+(lambda?'':' period')+(kind==='keda'?' backlog':lambda?'':' target')+(run?' concurrency':'')+(cloud?' timeout':'')),
    lambda?'按同步调用估算。每个执行环境一次处理一个请求，1,769 MiB 对应约 1 个 vCPU。':
    run?'参考第二代环境，按并发和 CPU 需求估算。实际并发取应用与容器的较小值。采样、启动和缩容等待都是本轮假设。':
    kind==='keda'?'读取直接上游的未确认量。轮询间隔和启动时间会推迟从零扩容。':
    '按 CPU 与请求量的比值扩容。模拟器令 request 等于 limit，常驻 Pod 优先获得调度。');
  const outage=physical?`<details class="host-detail" ${h.down?'open':''}><summary>主机故障注入 ${icon('chevron')}</summary>
    <div class="form-grid">${items('at down victim')}</div><p>停机时长填 0 表示关闭。停机会同时影响本机所有实例。</p></details>`:'';
  openSheet('host',(old?'编辑':'新建')+' · '+L.platforms[kind][0],
    `<form id="host-form"><div class="env-summary">${icon(L.platforms[kind][1])}<span>${L.platforms[kind][2]} ${n?'保存后移入「'+esc(n.name)+'」。':''}</span></div>
      <label class="env-name">名称 <input type="text" name="name" maxlength="48" required value="${esc(h.name)}" aria-label="部署名称"></label>
      <div class="form-error" role="alert" id="host-errors"></div>
      <div class="form-findings" hidden></div>
      ${config}${autoscale}${outage}
      <details class="host-detail" ${h.rate||h.perCall?'open':''}><summary>成本假设 · 可选 ${icon('chevron')}</summary>
        <div class="form-grid">${items(cloud?'rate perCall':'rate')}</div><p>0 表示未填写。按输入的单价估算，不复刻云厂商账单。</p></details>
      <div class="sheet-buttons">${old?`<button class="plain danger-link" type="button" data-remove-env="${id}">${icon('trash')}删除</button>`:`<button class="plain" type="button" data-create-env="${node||''}">改选环境</button>`}
        <span>${methodLink('参数依据',physical?'hardware':'scaling')}</span><button class="solid" id="submit-env" type="submit">${old?'保存配置':n?'创建并移入':'创建环境'}</button></div>
    </form>`,true);
  const form=$('#host-form');
  function previewHost(submit=false){
    const data=new FormData(form),next=clone(design),draft={...h};
    for(const [key,v] of data)draft[key]=key==='name'?v.trim():Number(v);
    if(old)next.hosts[next.hosts.findIndex(v=>v.id===id)]=draft;
    else (next.hosts??=[]).push(draft);
    if(n)next.nodes.find(v=>v.id===n.id).on=[draft.id];
    if(checkHostForm(form,draft,next,submit))return next;
  }
  form.oninput=()=>{previewHost();keepFormFocusVisible(form);};
  form.onfocusin=()=>keepFormFocusVisible(form);
  previewHost();
  form.onclick=e=>{
    const btn=e.target.closest('[data-shape]');if(!btn)return;
    const [,cores,ram,nic,diskMB]=L.shapes[btn.dataset.shape];
    for(const [key,v] of Object.entries({cores,ram,nic,diskMB,iops:3000}))form.elements.namedItem(key).value=v;
    for(const v of form.querySelectorAll('[data-shape]'))v.setAttribute('aria-pressed',String(v===btn));
    previewHost();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const next=previewHost(true);
    if(!next)return;
    try {
      L.validate(next);
      if(change(next)){
        closeSheet();changeSurface('deploy');revealHost(h.id);
        toast(hostById(h.id).name+' 已保存，可撤销');
      }
    }catch(err){form.querySelector('.form-error').textContent=err.message;}
  };
}
function removeEnv(id){
  const h=hostById(id);
  if(!h)return;
  const affected=design.nodes.filter(n=>n.on?.includes(id));
  openSheet('remove-env','删除部署环境',`<p>删除「${esc(h.name)}」会移除这组机器和策略。${affected.length?'其中 '+affected.length+' 个组件会保留，改用剩余位置或默认部署。':'所有组件保持不变。'}可以撤销。</p>
    <div class="inline-buttons"><button data-edit-env="${id}">取消</button><button class="solid" id="confirm-delete">删除环境</button></div>`);
  $('#confirm-delete').onclick=()=>{
    edit(d=>{
      d.hosts=d.hosts.filter(h=>h.id!==id);
      for(const n of d.nodes)if(n.on)n.on=n.on.filter(k=>k!==id);
    });
    closeSheet();
  };
}
function placementDialog(id){
  const n=getNode(id);if(!n||L.isSource(n))return;
  const c=analysis.plan.nodes.get(id),auto=!n.on?.length;
  if(c.managed){openNode(id,'choices');return;}
  const options=(design.hosts||[]).map(h=>{
    const why=L.hostReason(n,h),on=n.on?.includes(h.id);
    return `<label class="location-option"><input type="checkbox" name="place" value="${h.id}" data-mode-host="${h.kind}" ${on?'checked':''} ${why?'disabled':''}>
      ${stackMachines(h.units,1,h.kind)}<span><b>${esc(h.name)}</b><small>${esc(why||hostDescription(h))}</small></span></label>`;
  }).join('');
  openSheet('place','部署 · '+n.name,
    `<form id="place-form">
    <p>选多个自建主机组，实例会按机器轮流放置。一个弹性策略会接管该组件的副本数。</p>
    <label class="location-option"><input name="place" type="checkbox" value="" ${auto?'checked':''}>
      ${stackMachines(n.p.copies)}<span><b>自动独占</b>
      <small>每个实例一台按工作量估算的独立主机。</small></span></label>
    ${options}
    <button type="button" class="slim" data-create-env="${id}">${icon('plus')} 新建服务器或托管环境</button>
    <div id="place-count">${formNumber('copies','固定实例数','个',n.p.copies,L.ranges.copies)}</div>
    <div class="assignment-preview"></div>
    <div class="form-findings" hidden></div>
    <div class="sheet-buttons"><button class="plain" type="button" data-view="deploy">${icon('server')}部署全图</button>
      <button class="solid" id="place-save">应用部署</button></div></form>`);
  const form=$('#place-form'),all=[...form.querySelectorAll('[name=place]')],count=form.elements.namedItem('copies');
  function next(){
    const d=clone(design),node=d.nodes.find(v=>v.id===id);
    node.on=all.filter(t=>t.checked&&t.value).map(t=>t.value);
    node.p.copies=Number(count.value);
    return d;
  }
  function refresh(e){
    const el=e?.target;
    if(el?.name==='place'&&el.checked){
      for(const t of all)if(t!==el&&(!el.value||!t.value||el.dataset.modeHost!=='server'||t.dataset.modeHost!=='server'))t.checked=false;
    }
    if(!all.some(t=>t.checked))all[0].checked=true;
    const dynamic=all.some(t=>t.checked&&t.value&&t.dataset.modeHost!=='server');
    $('#place-count').hidden=dynamic;count.disabled=dynamic;
    if(dynamic)count.value=n.p.copies;
    const notes=form.querySelector('.form-findings');
    for(const el of form.querySelectorAll('[data-signal]'))delete el.dataset.signal;
    notes.hidden=true;notes.replaceChildren();
    if(!count.validity.valid)return;
    const d=L.validate(next()),a=L.analyze(d),plan=a.plan,c=plan.nodes.get(id);
    $('.assignment-preview').innerHTML=c.dynamic?
      `${icon(L.platforms[c.type][1])} ${esc(c.h.name)} · ${c.initial}–${c.max} 个实例，${L.pod(c.type)?'最多可调度 '+c.fit+' 个 Pod':'底层机器由平台管理'}。`:
      `${stackMachines(c.count,new Set(c.hosts.map(host=>shapeKey(plan.machines.get(host).spec))).size)}
      ${c.initial} 实例 · ${c.count} 台主机
      <small>${[...new Set(c.hosts.map(host=>shapeText(plan.machines.get(host).spec)))].join('　/　')}</small>`;
    if(!hintsOn)return;
    const items=reminders(L.diagnose(d,a,null).byNode.get(id)).filter(v=>
      ['pods','startup','container','shared','isolated','copies','rabbit','graph.keda','period','replication'].includes(v.code)||
      v.code.startsWith('machine.'));
    if(!items.length)return;
    for(const check of all)if(check.checked&&items.some(v=>!v.groups.length||v.groups.includes(check.value)))
      check.closest('label').dataset.signal=priority(items);
    if(items.some(v=>matchesField(v,'part',id,'copies')))count.dataset.signal=priority(items);
    notes.hidden=false;
    notes.innerHTML=items.slice(0,3).map(v=>`<div data-signal="${v.level}">${icon('warning')}<span>${esc(hintMessage(v))}</span></div>`).join('');
  }
  form.oninput=refresh;refresh();
  form.onsubmit=e=>{
    e.preventDefault();if(!change(next(),{selection:id,pane:'node'}))return;
    closeSheet();toast('已调整 '+n.name+' 的部署');
  };
}
function hostDescription(h){
  if(h.kind==='server')return h.units+' 台 · '+shapeText(h)+' / 台';
  return (L.pod(h.kind)?h.units+' 台 · ':'')+L.platforms[h.kind][0]+' · '+h.min+'–'+h.max+' 实例';
}
function placeOn(id,target,additive=false){
  const n=getNode(id),h=hostById(target);
  if(!n||L.isSource(n)||L.managed.has(n.type))return;
  if(target&&!h)return;
  const reason=h&&L.hostReason(n,h);if(reason)return toast(reason,true);
  const together=h&&additive&&h.kind==='server'&&n.on?.every(hid=>hostById(hid).kind==='server');
  if(edit(d=>{
    const node=d.nodes.find(v=>v.id===id);
    node.on=!h?[]:together?[...new Set([...n.on,h.id])]:[h.id];
  },{selection:id,pane:'node'}))toast(n.name+' 已移至'+(h?'「'+h.name+'」':'默认环境')+'，可撤销');
}
function hostStats(ids) {
  if(!result)return [];
  const set=new Set(ids);
  return result.resources.hosts.filter(m=>set.has(m.id));
}
const pctWidth=ratio=>clamp(ratio*100,0,100).toFixed(3)+'%';
function resourceMeters(machines,summary=false) {
  if(!machines.length)return '';
  const pick=(fn)=>Math.max(...machines.map(fn));
  const values=[
    ['CPU',pick(m=>m.peak.cpu),'cpu'],
    ['内存',pick(m=>m.peak.mem/m.limit.ram),'ram'],
    ['磁盘 I/O',pick(m=>m.peak.io),'io'],
    ['网卡',pick(m=>Math.max(m.peak.rx,m.peak.tx)),'nic'],
    ['已用空间',pick(m=>m.peak.volume/m.limit.storage),'disk'],
    ['文件句柄',pick(m=>m.peak.files/m.limit.files),'fd']
  ];
  const nic=machines.some(m=>m.limit.net);
  const issues=reminders([...new Set(machines.flatMap(m=>inspection().byUnit.get(m.id)||[]))]);
  return `<div class="resource-meters">${values.map(([label,v,key],index)=>{
    const flags=issues.filter(i=>i.meter===key);
    if(summary&&index>=4&&!flags.length)return '';
    return `<span class="resource-meter" data-meter="${key}"${summaryMark(flags)}>
      <span>${label}<b>${flags.length?icon('warning'):''}${key==='nic'&&!nic?'未建模':percent(v*100,1)}</b></span>
      <i><i style="width:${pctWidth(v)}"></i></i></span>`;
  }).join('')}</div>`;
}
function workloadCount(n) {
  const c=analysis.plan.nodes.get(n.id),w=result?.resources.workloads[n.id];
  if(c.dynamic)return w?.peakOnline??c.initial;
  return c.initial;
}
function workloadChip(n,extra='',placement=false){
  const c=analysis.plan.nodes.get(n.id),w=result?.resources.workloads[n.id],num=workloadCount(n);
  const text=c.dynamic?c.initial+'–'+c.max+' 实例'+(w?' · 峰值 '+num:''):num+' 实例 · '+c.count+' 台';
  const place=placement?': '+(n.on?.length>1?'多个位置':placementTitle(c)):'';
  const issues=reminders(inspection().byNode.get(n.id));
  return `<button class="work-chip" draggable="true" data-workload="${n.id}" data-place="${n.id}" ${issues.length?summaryMark(issues):'title="拖动或点选部署 · '+esc(n.name+place)+'"'}>
    ${stackedPart(n,num)}<span><b>${esc(n.name)}</b><small>${esc(extra||text)}</small></span><i class="grip"></i></button>`;
}
function deploymentShelf(){
  const placeable=design.nodes.filter(n=>!L.isSource(n)&&!L.managed.has(n.type));
  const other=design.nodes.filter(n=>!placeable.includes(n));
  return `<aside class="deployment-shelf">
    <h2>画布组件 <span class="count">${placeable.length}</span></h2>
    <p>拖到目标环境，或点击选择位置。</p>
    <div class="shelf-list">${placeable.map(n=>workloadChip(n,'',true)).join('')||'<p>画布中暂无可部署组件。</p>'}</div>
    <details id="more-parts"><summary>${icon('plus')} 从组件库新建 ${icon('chevron')}</summary>
      <p>拖到环境上直接部署，或点击放到默认位置。新组件仍需在拓扑连线。</p>
      <div class="shelf-list">${Object.values(L.catalog).filter(c=>c.family!=='source'&&!L.managed.has(c.type)).map(c=>
       `<button class="plain" draggable="true" data-create-part="${c.type}">${emblem(c.type)}${esc(c.title)}</button>`).join('')}</div></details>
    ${other.length?`<div class="shelf-others"><h3>外部与托管</h3>
      ${other.map(n=>`<button class="plain" data-open-node="${n.id}">${emblem(n.type)}${esc(n.name)}${icon('next')}</button>`).join('')}
      <p>流量源和供应商托管服务无需自建主机，可在组件参数中配置。</p></div>`:''}
  </aside>`;
}
function revealHost(id){
  requestAnimationFrame(()=>{
    const el=Array.from(document.querySelectorAll('[data-drop-env]')).find(v=>v.dataset.dropEnv===id);
    el?.scrollIntoView({block:'nearest'});
    el?.querySelector('[data-edit-env]')?.focus({preventScroll:true});
  });
}
function allocationSummary(h) {
  const list=reminders(inspection().byHost.get(h.id)),tags=[];
  const tag=(keys,label)=>{
    const fields=keys.split(' '),issues=list.filter(v=>fields.some(key=>matchesField(v,'host',h.id,key)));
    const key=fields.find(k=>issues.some(v=>matchesField(v,'host',h.id,k)));
    tags.push(issues.length?`<button class="plain spec-target" data-locate="host/${h.id}/${key}"${summaryMark(issues)}>${icon('warning')}${esc(label)}</button>`:'<span>'+esc(label)+'</span>');
  };
  if(L.metal(h.kind)){
    tag('units',h.units+' 台');tag('cores',pretty(h.cores)+' 核 / 台');tag('ram reserve',mib(h.ram)+' / 台');
    tag('diskMB',pretty(h.diskMB)+' MiB/s');tag('iops',pretty(h.iops)+' IOPS');tag('nic',pretty(h.nic)+' Mbit/s');
    for(const key of ['files','storage'])if(list.some(v=>matchesField(v,'host',h.id,key)))tag(key,pretty(h[key],3)+(key==='files'?' 句柄':' GiB 磁盘'));
  }
  if(h.kind!=='server'){
    if(h.kind==='lambda')tag('podRAM',pretty(h.podRAM/1769,2)+' 核 / 实例');
    else tag('podCPU',pretty(h.podCPU,2)+' 核 / 实例');
    tag('podRAM',mib(h.podRAM)+' / 实例');
    tag('max min',h.min+'–'+h.max+' 实例 / 组件');
    if(h.kind!=='lambda')tag('period','每 '+h.period+' s 采样');
    if(h.kind!=='keda'&&h.kind!=='lambda')tag('target',h.target+'% 目标');
    if(!L.metal(h.kind))tag('timeout','超时 '+h.timeout+' s');
  }
  if(h.down&&L.metal(h.kind))tag('down at',h.at+' s 起停机 '+h.down+' s');
  return '<div class="spec-line">'+tags.join('')+'</div>'+reminderStrip(list,'host/'+h.id);
}
function groupCard(h){
  const ns=design.nodes.filter(n=>n.on?.includes(h.id));
  const ms=[...analysis.plan.machines.values()].filter(m=>m.group===h.id),ids=ms.map(m=>m.id);
  const reports=hostStats(ids),physical=L.metal(h.kind);
  const cards=ns.map(n=>{
    const c=analysis.plan.nodes.get(n.id);
    const here=c.slots.filter(v=>v.host&&analysis.plan.machines.get(v.host)?.group===h.id);
    const more=c.dynamic?'':here.length+'/'+c.initial+' 实例 · '+new Set(here.map(v=>v.host)).size+' 台';
    return workloadChip(n,more);
  }).join('');
  const total=ns.reduce((v,n)=>v+workloadCount(n),0);
  return `<article class="host-block" data-drop-env="${h.id}">
    <div class="host-title">
      <span class="host-visual">${stackMachines(h.units,1,h.kind)}</span>
      <div><h3>${esc(h.name)}</h3><small>${L.platforms[h.kind][0]} · ${physical?h.units+' 台':'托管执行环境'}</small></div>
      <button class="plain" data-edit-env="${h.id}" aria-label="编辑 ${esc(h.name)}">${icon('sliders')}配置</button>
    </div>
    ${allocationSummary(h)}
    <div class="drop-tray">${cards||`<p>${icon('plus')}拖入组件，或点这里选择</p>`}
      <button class="add-here plain" data-enroll="${h.id}" aria-label="给 ${esc(h.name)} 添加组件">${icon('plus')}</button></div>
    ${reports.length?resourceMeters(reports,true):''}
    <div class="host-foot">
      <small>${physical?'启动内存最高 '+mib(Math.max(...ms.map(m=>m.ram))):(total?'各服务峰值合计 '+total+' 实例':'暂无工作负载')}</small>
      <button class="plain" data-trial-environment="${h.id}" ${modelIssues.length?'disabled':''}>${icon('bars')}参数对比</button>
      <button class="plain" data-resources="${h.id}" ${!ids.length?'disabled':''}>${icon('pulse')}资源明细 ${icon('next')}</button></div>
  </article>`;
}
function autoRow(n){
  const c=analysis.plan.nodes.get(n.id),ms=hardwareFor(c),first=ms[0],stat=hostStats(c.hosts);
  const status=c.dynamic?hostDescription(c.h):shapeText(first.spec)+' / 台';
  return `<div class="auto-item">
    ${workloadChip(n)}
    <div class="auto-spec">${stackMachines(c.count,1,c.type)}<span>${esc(status)}<small>${c.dynamic?'平台管理底层主机':'每台磁盘 '+mib(first.spec.storage*1024)+' · '+pretty(first.spec.diskMB)+' MiB/s'}</small></span></div>
    <div>${resourceMeters(stat,true)}${reminderStrip(inspection().byNode.get(n.id),'node/'+n.id)}</div>
    <button class="plain" data-resources="${n.id}" aria-label="查看 ${esc(n.name)} 资源">${icon('pulse')} 明细 ${icon('next')}</button>
  </div>`;
}
function renderDeployment(){
  const panel=$('#deployment'),hosts=design.hosts||[];
  const editing=document.activeElement?.dataset.editEnv;
  const auto=design.nodes.filter(n=>!n.on?.length&&!L.isSource(n)&&!L.managed.has(n.type));
  const more=$('#more-parts')?.open,scroll=$('.deployment-shelf')?.scrollTop||0,board=$('.host-board')?.scrollTop||0;
  panel.innerHTML=deploymentShelf()+`<div class="host-board"><div class="board-wrap">
    <div class="view-intro">
      <div><h2>部署与资源</h2>
        <p>${esc(design.name)} · ${design.flow.seconds} 秒${L.modes[design.flow.mode]}流量 · ${result?'显示各机资源峰值':modelIssues.length?'静态检查':'计算中…'}</p></div>
      <div class="view-actions">${historyControls()}
        <button class="outline-btn" data-view="overview">${icon('dashboard')}检查系统</button>
        <button class="solid" data-create-env="" id="new-environment">${icon('plus')}新建环境</button></div>
    </div>
    ${modelAlert()}
    ${hosts.length?`<div class="host-grid">${hosts.map(groupCard).join('')}</div>`:
      `<div class="welcome-hosts">
        <div class="merge-illustration" aria-hidden="true">${emblem('service')}${emblem('rabbit')}${emblem('mysql')}${icon('arrow')}${stackMachines(1)}</div>
        <div><h3>哪些组件应该共用一台机器？</h3>
          <p>新建主机，拖入已有组件，观察它们如何争用 CPU、内存和磁盘。也可以比较按需扩容与常驻实例。</p>
          <div class="view-actions"><button class="solid" data-platform="server">${icon('plus')}创建服务器</button>
            <button data-create-env="">${icon('cloud')}容器与函数</button>
            <button class="plain" data-example="shared">试试混部示例 ${icon('arrow')}</button></div>
        </div>
      </div>`}
    <section class="automatic" data-drop-env="">
      <div class="auto-heading"><div><h3>默认部署</h3>
        <p>每个常规实例使用一台独立主机，按工作量估算初始规格。拖回这里可取消手动部署。</p></div>
        ${methodLink('估算规则','hardware')}</div>
      <div class="auto-list">${auto.map(autoRow).join('')||'<p class="drop-back">拖入组件，恢复默认部署</p>'}</div>
    </section>
    <div class="placement-key">${stackedPart({type:'service'},3)} 实例叠放 ${stackMachines(3)} 同规格主机 ${stackMachines(3,3)} 多规格主机 <span>最多画三层，完整数量看标注。</span></div>
    ${hosts.length?'':`<div class="starter-links">其他实验 ${['elastic','queueScale','functions'].map(k=>`<button data-example="${k}">${L.examples[k][0]}</button>`).join('')}</div>`}
    </div></div>`;
  if(more)$('#more-parts').open=true;
  $('.deployment-shelf').scrollTop=scroll;$('.host-board').scrollTop=board;
  if(editing)panel.querySelector('[data-edit-env="'+editing+'"]')?.focus({preventScroll:true});
}
function enroll(id){
  const h=hostById(id);if(!h)return;
  let rows='';
  for(const n of design.nodes){
    if(L.isSource(n))continue;
    const why=L.hostReason(n,h),current=n.on?.includes(id);
    rows+=`<button data-transfer="${n.id}" data-dest="${id}" ${why||current?'disabled':''}>
      ${emblem(n.type)}<span><b>${esc(n.name)}</b><small>${esc(current?'已在这里':why||placementTitle(analysis.plan.nodes.get(n.id)))}</small></span>${icon(current?'check':'arrow')}</button>`;
  }
  const parts=Object.values(L.catalog).filter(c=>!L.hostReason(c,h));
  openSheet('enroll','添加到 '+h.name,
    `<p>点击将该组件所有实例移到这里，原有连线不变。选多个位置请点组件本身。</p>
    <div class="platform-list">${rows||'<p>暂时没有可移动的组件。</p>'}</div>
    <div class="inline-buttons"><select id="add-from-catalog" aria-label="新建组件类型">${chooser(parts.map(c=>[c.type,c.title]),'service')}</select>
      <button class="solid" data-insert-at="${id}">${icon('plus')}新建并部署</button></div>`);
}
function initPlacement(){
  const root=$('#deployment');
  let active=null;
  function incompatible(target){
    const h=hostById(target.dataset.dropEnv);
    if(!h||!active)return '';
    const n=active.id?getNode(active.id):L.makeNode('test',active.type,0,0);
    const why=L.hostReason(n,h);
    return why?'「'+n.name+'」不能放在「'+h.name+'」。'+why:'';
  }
  function clear(){
    for(const el of root.querySelectorAll('.drop-ready')){
      el.classList.remove('drop-ready');el.removeAttribute('data-rejected');
    }
  }
  root.addEventListener('dragstart',e=>{
    const el=e.target.closest('[data-workload],[data-create-part]');
    if(!el)return;
    active={id:el.dataset.workload,type:el.dataset.createPart};
    e.dataTransfer.effectAllowed=active.id?'move':'copy';
    e.dataTransfer.setData('application/x-lab-placement',JSON.stringify(active));
  });
  root.addEventListener('dragend',()=>{active=null;clear();});
  root.addEventListener('dragover',e=>{
    if(!active)return;
    const el=e.target.closest('[data-drop-env]');
    if(!el){clear();return;}
    e.preventDefault();e.dataTransfer.dropEffect=active.id?'move':'copy';
    if(!el.classList.contains('drop-ready')){
      clear();el.classList.add('drop-ready');
      const why=incompatible(el);
      if(hintsOn&&why)el.dataset.rejected=why;
    }
  });
  root.addEventListener('dragleave',e=>{if(!root.contains(e.relatedTarget))clear();});
  root.addEventListener('drop',e=>{
    const el=e.target.closest('[data-drop-env]');
    if(!active||!el)return;
    e.preventDefault();clear();
    const why=incompatible(el);
    const info=active;active=null;
    if(why){
      root.querySelector('.rejected-note')?.remove();
      const box=document.createElement('div');
      box.className='rejected-note';box.setAttribute('role','alert');
      box.innerHTML=icon('warning')+'<span>'+esc(why)+'</span><button type="button" class="plain" aria-label="关闭部署提示">'+icon('close')+'</button>';
      box.querySelector('button').onclick=()=>box.remove();
      el.querySelector('.drop-tray').before(box);
      box.scrollIntoView({block:'nearest'});return;
    }
    const id=el.dataset.dropEnv;
    if(info.id)placeOn(info.id,id,e.shiftKey);
    else if(info.type)addComponent(info.type,null,null,id);
  });
  root.addEventListener('click',e=>{
    const el=e.target.closest('.drop-tray');
    if(el&&!e.target.closest('button'))enroll(el.closest('[data-drop-env]').dataset.dropEnv);
  });
}

// Convert per-process counter deltas, never an end-to-end percentile.
function calibrationDialog(id){
  const n=getNode(id),app=L.familyOf(n)==='app',original=L.tune(n);
  const item=(key,title,unit,limits=[0,1e12,1])=>formNumber(key,title,unit,'',limits,{optional:key!=='count'});
  const base=L.cost(n,1,original).cpu*(original.shards||1);
  const val=(k,v)=>pretty(v,6)+' '+({cpuPct:'%',rss:'MiB',ioKiB:'KiB',ioOps:'次',ms:'ms'})[k];
  openSheet('calibrate','实测校准 · '+n.name,`<form id="measure-form">
    <p>在低负载下测一个实例，用同一时间窗口内的增量。每次调用指到达此组件的工作，入口请求可能访问它多次。留空的项目保持原值。</p>
    ${app?`<div class="tech-scenario"><p>可以先试一份实测样本。Node.js 处理 929 B 的订单 JSON，仅做解析与汇总。应用后业务会切到自定义逻辑，连线和流量保持原样。</p>
      <button class="plain" id="measure-example" type="button">填入 Node.js 样本</button></div>`:''}
    ${groupInputs('同一批调用',item('count','完成的调用次数','次',[1,1e12])+
      item('cpuSeconds','累计 CPU 时间','秒')+(app?item('localMs','本地平均处理时间','ms',L.ranges.ms):'')+
      item('rss','额外常驻内存','MiB',[0,1048576,1]),
      'CPU 填用户态与内核态时间之和，扣除无关后台进程。本地均值不含排队、网络与下游等待。'+
      '当前可分配给 CPU 的每次工作为 '+pretty(base,6)+' ms。内存只填本实例未单列的常驻部分，避免重复计入缓存与堆。')}
    ${groupInputs('额外磁盘开销',item('extraMiB','读写总量','MiB')+item('extraOps','读写操作总数','次',[0,1e12]),
      '只填未被模型计入的磁盘访问。扫描、临时文件、复制等已有预算，勿直接叠加设备总计。')}
    <div id="measure-preview" aria-live="polite"></div>
    <p class="tip">应用时仅保存换算后的参数。用第二段流量复验延迟和吞吐。${methodLink('校准方法与局限','measurement')}</p>
    <div class="sheet-buttons"><div class="form-error" role="alert"></div>
      <button class="plain" type="button" data-open-node="${id}">取消</button>
      <button class="solid" type="submit" disabled>应用校准</button></div>
  </form>`,true);
  const form=$('#measure-form'),error=form.querySelector('.form-error'),summary=$('#measure-preview');
  const submit=form.querySelector('[type=submit]');
  let next;
  function preview(){
    const sample={};
    for(const [key,v] of new FormData(form))if(v!=='')sample[key]=Number(v);
    next=null;submit.disabled=true;summary.innerHTML='';error.textContent='';
    if(!Object.keys(sample).length)return;
    try{
      const proposal=L.measuredVariant(design,id,sample),node=proposal.nodes.find(v=>v.id===id);
      const changes=[],values=L.tune(node);
      const rows=[['localMs','本地均值','ms'],['cpuSeconds','CPU 占比','cpuPct'],['rss','额外常驻','rss'],
        ['extraMiB','每次额外读写','ioKiB'],['extraOps','每次额外操作','ioOps']];
      for(const [field,title,key] of rows)if(sample[field]!=null){
        changes.push([title,val(key,key==='ms'?n.p.ms:original[key]),val(key,key==='ms'?node.p.ms:values[key])]);
      }
      const ms=values.cpuPct*L.cost(node,1,values).cpu*(values.shards||1)/100;
      summary.innerHTML=table(['校准项','当前','换算后'],changes)+
        `<p class="tip">按本轮业务组合，单次 CPU 用时约 ${pretty(ms,6)} ms。${sample.localMs!=null?'业务类型将改为自定义逻辑。':''}</p>`;
      next=proposal;submit.disabled=false;
    }catch(err){error.textContent=err.message;}
  }
  form.oninput=preview;
  if(app)$('#measure-example').onclick=()=>{
    form.reset();
    const {samples,batch}=serviceSample;
    const total=k=>samples.reduce((a,row)=>a+row[k],0);
    const data={count:batch*samples.length,cpuSeconds:batch*total('cpuUs')/1e6,
      localMs:total('elapsedUs')/samples.length/1000,rss:Math.max(...samples.map(v=>v.rssMiB))};
    for(const [k,v] of Object.entries(data))form.elements.namedItem(k).value=+v.toFixed(9);
    preview();
  };
  form.onsubmit=e=>{
    e.preventDefault();preview();
    if(next&&change(next,{selection:id,pane:'node'})){
      closeSheet();openNode(id,'usage');toast('已应用实测参数，可撤销。');
    }
  };
}

// Every lens uses the same run. Totals are never reconstructed by adding
// independently sampled node counters or by averaging per-second percentiles.
let lens='architect';
const labels={architect:['架构','layout'],user:['用户','people'],business:['业务','wallet']};
const eventNames={grow:'申请扩容',shrink:'请求缩容',ready:'实例就绪',recover:'恢复',stop:'停机',blocked:'无法启动',evict:'内存超限重启',checkpoint:'快照未写入'};
function roleMetric(name,value,hint,tone='',key=''){
  const inner=`<span>${esc(name)}</span><strong>${esc(value)}</strong><small>${esc(hint)}</small>`;
  const alerts=reminders(inspection().byMetric.get(key));
  return alerts.length?`<button class="role-metric flagged" data-locate="goal//${key}"${summaryMark(alerts)}>${icon('warning')}${inner}</button>`:
    `<div class="role-metric ${tone}">${inner}</div>`;
}
const sectionBox=(title,content,action='')=>`<section class="report-box"><div class="box-title"><h3>${title}</h3>${action}</div>${content}</section>`;
function trend(series,unit='',minMax=0){
  const count=series[0][2].length;
  if(!count)return '<p>暂无逐秒记录。</p>';
  const high=Math.max(minMax,...series.flatMap(([, ,values])=>values.filter(Number.isFinite)),.01);
  const w=540,h=144,x=i=>46+477*i/count,y=v=>113-96*v/high;
  let out=`<div class="trend"><div class="trend-key">${series.map(([title,color])=>`<span style="--key:var(--curve-${color})">${esc(title)}</span>`).join('')}</div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="按秒显示${esc(series.map(v=>v[0]).join('和'))}">`;
  for(const v of [0,high/2,high]){
    const label=v>=1000?short(v):pretty(v,high<1?3:1);
    out+=`<text x="39" y="${y(v)+4}" text-anchor="end">${label}${unit}</text><path class="gridline" d="M46 ${y(v)}H523"/>`;
  }
  const step=Math.ceil(count/4);
  for(let i=0;i<count;i+=step)if(i===0||i<count-step*.6)out+=`<text x="${x(i)}" y="133" text-anchor="middle">${i}s</text>`;
  out+=`<text x="523" y="133" text-anchor="end">${count}s</text>`;
  for(const [,color,values] of series){
    let path='',start=true;
    values.forEach((v,i)=>{
      if(v==null){start=true;return;}
      path+=(start?'M'+x(i)+' ':'V')+y(v)+'H'+x(i+1);start=false;
    });
    out+=`<path vector-effect="non-scaling-stroke" d="${path}" fill="none" stroke="var(--curve-${color})" stroke-linejoin="round" stroke-width="1.8"/>`;
  }
  return out+'</svg></div>';
}
function modelAlert(){
  const notice=$('#notice');
  const message=modelIssues[0]||(!result&&!notice.hidden&&$('#run-state').textContent==='待调整'?notice.textContent:'');
  return message?`<div class="model-alert">${icon('warning')}<span>${esc(message)}</span>
    <button data-view="map">回到拓扑</button></div>`:'';
}
function goalsDialog(){
  const g=design.goals||L.goalDefaults;
  const keys={p95:['响应时间目标','ms'],success:['最低成功率','%'],slo:['最低按时成功率','%'],
    value:['每笔未成功价值','元'],hourly:['主机默认时价','元 / 台'],budget:['本轮成本上限','元']};
  const row=k=>formNumber(k,...keys[k],g[k],L.goalLimits[k]);
  const checks={durable:'已确认写入要能抵御单点故障',strong:'读请求需要看到最新提交',ordered:'消息按业务键有序',isolate:'关键组件需要分散到不同主机'};
  openSheet('goals','设置系统目标',
    `<form id="goal-form">
      <div class="form-findings" hidden></div>
      ${groupInputs('用户体验',row('p95')+row('success')+row('slo'),'P95 只统计成功请求。按时成功率用目标时限内成功的入口请求数除以全部发出量。')}
      <fieldset class="host-set"><legend>技术约束</legend>
        ${Object.entries(checks).map(([k,v])=>`<label class="goal-check"><input type="checkbox" name="${k}" ${g[k]?'checked':''}>${v}</label>`).join('')}
        <p>只提示可由当前配置确定的冲突和验证事项。副本、隔离和顺序保证还需检查应用与真实集群。</p></fieldset>
      ${groupInputs('成本与业务假设',row('value')+row('hourly')+row('budget'),'0 表示未提供。每个入口请求视为一笔独立业务。主机单价可在环境内覆盖，托管执行环境单独定价。')}
      <div class="sheet-buttons"><button type="button" id="default-goals" class="plain">恢复初始值</button>
        <button type="submit" class="solid">应用目标</button></div></form>`,true);
  const form=$('#goal-form');
  const refresh=()=>{
    const changed=Object.keys(g).some(key=>{
      const el=form.elements.namedItem(key);
      return (el.type==='checkbox'?Number(el.checked):el.valueAsNumber)!==g[key];
    });
    hintForm(form,changed?[]:inspection().issues,'goal','');
  };
  form.oninput=refresh;refresh();
  $('#default-goals').onclick=()=>{
    for(const key of Object.keys(L.goalDefaults)){
      const el=form.elements.namedItem(key);
      if(el.type==='checkbox')el.checked=!!L.goalDefaults[key];else el.value=L.goalDefaults[key];
    }
    refresh();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form),goals={};
    for(const key of Object.keys(L.goalDefaults))goals[key]=key in checks?Number(data.has(key)):Number(data.get(key));
    if(edit(d=>d.goals=goals))closeSheet();
  };
}
function machineKey(m){
  const n=getNode(m.members[0]?.id);
  return hostById(m.group)?.id||n?.id;
}
function machineTrend(m){
  if(!m.timeline.length)return '<p>超过 512 个机器或执行环境时只保存峰值。</p>';
  return trend([['CPU','green',m.timeline.map(t=>100*t.cpu)],['内存','blue',m.timeline.map(t=>100*t.mem/m.limit.ram)],
    ['磁盘 I/O','orange',m.timeline.map(t=>100*t.io)],['收发较高方向','violet',m.timeline.map(t=>100*Math.max(t.tx,t.rx))]],'%',100);
}
function runtimeEvents(events){
  if(!events.length)return '<p>这段时间内未触发扩缩或停机事件。</p>';
  return `<div class="runtime-events">${events.map(v=>{
    const machine=analysis.plan.machines.get(v.host),node=getNode(v.node);
    const reason=L.reasons[v.reason]||'';
    const detail=v.detail!=null?['grow','shrink','ready'].includes(v.type)?pretty(v.detail)+' 实例':mib(v.detail):'';
    return `<div><time>${pretty(v.t/1000,3)} s</time><span>${esc(node?.name||machine?.label||'主机')}</span><strong>${eventNames[v.type]} ${esc(reason||detail)}${reason&&detail?' · '+detail:''}</strong></div>`;
  }).join('')}</div>`;
}
function workloadTrend(n){
  const s=result.nodes[n.id],w=result.resources.workloads[n.id],c=analysis.plan.nodes.get(n.id);
  return sectionBox(esc(n.name)+' · 扩缩过程',
    trend([['期望实例','orange',s.timeline.map(t=>t.desired)],['在线实例','green',s.timeline.map(t=>t.up)]],'',1)+
    `<p>${L.platforms[c.type][0]} · 期望峰值 ${w.desiredPeak}，在线峰值 ${w.peakOnline}，启动 ${w.coldStarts} 次。${hintsOn&&c.fit<c.max?'节点池最多可放 '+c.fit+' 个。':''} 逐秒图显示秒末状态。</p>`,
    `<button class="plain" data-place="${n.id}">调整部署 ${icon('next')}</button>`);
}
function resourceDialog(key,unit){
  const group=hostById(key),node=group?null:getNode(key);
  const list=[...analysis.plan.machines.values()].filter(m=>group?m.group===key:m.members.some(v=>v.id===key));
  if(!list.length)return;
  const first=list.find(m=>m.id===unit)||list[0];
  const names=[...new Set(list.flatMap(m=>m.members.map(v=>v.id)))].map(getNode);
  const title=group?.name||node.name;
  openSheet('resources','资源明细 · '+title,
    `<div class="unit-pick"><select aria-label="选择主机或执行环境" id="machine-unit">${chooser(list.map(m=>[m.id,m.label+' · '+shapeText(m.spec)]),first.id)}</select>
    ${group?`<button data-edit-env="${group.id}">${icon('sliders')}编辑环境</button>`:`<button data-place="${key}">${icon('server')}部署位置</button>`}</div>
    <div id="machine-report"></div>
    ${result?names.filter(n=>analysis.plan.nodes.get(n.id).dynamic).map(workloadTrend).join(''):''}`,true);
  function display(){
    const m=analysis.plan.machines.get($('#machine-unit').value),h=m.spec;
    const r=result?.resources.hosts.find(v=>v.id===m.id);
    const rows=m.members.map(v=>{
      const n=getNode(v.id),c=analysis.plan.nodes.get(v.id),slot=c.slots[v.index];
      return [`<button class="plain pick" data-open-node="${n.id}">${esc(n.name)} #${v.index+1}</button>`,slot.initial?'初始分配':'扩容候选',
        mib(slot.ram),mib(slot.vol),pretty(slot.fd),c.lanes];
    });
    const data=rows.length?table(['实例','放置','常驻预算','已有文件','常驻连接','并行槽'],rows):'<p>此主机尚无组件。</p>';
    const perGroup=result?names.map(n=>{
      const v=result.resources.workloads[n.id];
      return [esc(n.name),timeText(v.cpuMs),timeText(v.cpuWait),timeText(v.ioWait),pretty(v.throttled),mib(v.diskMiB),mib(v.bytesWritten/1048576)];
    }):[];
    const events=result?.resources.events.filter(v=>v.host===m.id||!v.host&&names.some(n=>n.id===v.node))||[];
    const info=r?`<h3>资源峰值</h3>${resourceMeters([r])}
      <p>实际内存峰值 ${mib(r.peak.mem)}，最高分配请求 ${mib(Math.max(r.maxDemand,r.peak.mem))}，本机内存上限 ${mib(h.ram)}。${r.blocked?'初始资源不足，无法启动。':''}
      OOM ${r.oom} 次。磁盘占用最高 ${mib(r.peak.volume)}，文件描述符峰值 ${pretty(r.peak.files)}。</p>
      ${machineTrend(r)}
      ${r.timeline.length?`<label class="second-inspect">查看某一秒<input id="resource-second" type="range" min="0" max="${r.timeline.length-1}" value="0"><span id="resource-time"></span></label>
      <div id="resource-sample"></div>`:''}
      ${events.length?'<h3>相关事件</h3>'+runtimeEvents(events):''}`:'<p>运行后可检查资源峰值和逐秒变化。</p>';
    $('#machine-report').innerHTML=`<p>${shapeText(h)} · 系统预留 ${mib(h.reserve)} · 磁盘 ${mib(h.storage*1024)} · ${pretty(h.diskMB,2)} MiB/s · ${pretty(h.iops)} IOPS · ${h.nic?pretty(h.nic)+' Mbit/s':'网卡未建模'} · ${pretty(h.files)} 句柄</p>
      ${reminderStrip(inspection().byUnit.get(m.id),'unit/'+m.id)}${info}<h3>本机分配</h3>
      <p>启动预算 ${mib(m.ram)}，包括预留。缓存、堆、进程和数据量只计已设置的项目。${m.reservedCPU?'含扩容候选，最多预留 '+pretty(m.reservedCPU,2)+' 核与 '+mib(m.reservedRAM)+'。':''}</p>${data}
      ${perGroup.length?'<h3>组件开销 · 跨全部实例累计</h3>'+table(['组件','CPU 时间','等 CPU','额外 I/O 等待','CPU 受限次数','磁盘读写提交量','新增持久数据'],perGroup)+
        '<p>各任务时间相加可能超过观察时长。提交量包含已发给磁盘的读、写和临时文件，含已中断任务的已提交部分。新增量统计成功写入的消息或对象，含冗余，不扣已确认或过期的数据。</p>':''}
      <p>${methodLink('查看资源统计口径','hardware')}</p>`;
    if(r?.timeline.length){
      const slider=$('#resource-second');
      slider.oninput=()=>{
        const i=+slider.value,v=r.timeline[i];
        $('#resource-time').textContent=i+'–'+(i+1)+' s';
        $('#resource-sample').textContent=(v.up?'主机可用':'停机')+' · CPU '+percent(v.cpu*100)+' · 内存 '+mib(v.mem)+
          ' · 磁盘忙 '+percent(v.io*100)+' · 占用 '+mib(v.volume)+' · 句柄 '+pretty(v.files)+(h.nic?' · 收 '+percent(v.rx*100)+' · 发 '+percent(v.tx*100):'');
      };
      slider.oninput();
    }
  }
  $('#machine-unit').onchange=display;display();
}
function architectureReport(i){
  const r=result;
  const bottleneck=analysis.bottleneck;
  const critical=i.issues.filter(v=>v.level==='bad').length;
  const cards=roleMetric('自管主机',pretty(i.physical)+' 台','含默认独占与节点池')+
    roleMetric('常规实例',pretty(i.fixed)+' 个',i.services+' 个弹性工作负载 · '+i.external+' 个托管产品')+
    roleMetric('预计峰值输入',pretty(analysis.peak)+' RPS',L.modes[design.flow.mode]+'流量')+
    roleMetric('理想稳态上限',bottleneck?pretty(bottleneck.cap)+' RPS':'—',bottleneck?hintsOn?bottleneck.name+' · '+bottleneck.kind:'理想稳态估算':'尚无数据路径');
  const groups=new Map();
  for(const m of r?.resources.hosts||[]){
    if(!m.members.length)continue;
    const name=machineKey(m);if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(m);
  }
  const pressures=[...groups.entries()].map(([key,ms])=>{
    const h=hostById(key),n=h?null:getNode(key);
    const worst=[...ms].sort((a,b)=>Math.max(b.peak.cpu,b.peak.io,b.peak.mem/b.limit.ram)-Math.max(a.peak.cpu,a.peak.io,a.peak.mem/a.limit.ram))[0];
    return `<button class="plain host-observation" data-resources="${key}" data-unit="${worst.id}">
      <span>${stackMachines(ms.length,1,ms[0].kind)}<strong>${esc(h?.name||n?.name)}</strong>${icon('next')}</span>
      ${resourceMeters(ms,true)}</button>`;
  }).join('');
  const dynamic=design.nodes.filter(n=>analysis.plan.nodes.get(n.id).dynamic);
  const events=r?.resources.events||[];
  const findings=hintsOn?sectionBox('配置与运行诊断',diagnosticList(i.issues),
    `<span class="flag-count">${critical} 项异常 · ${i.issues.filter(v=>v.level==='risk').length} 项提醒</span>`):'';
  const timeline=events.length?sectionBox('调度与故障记录',runtimeEvents(events)+'<p>按发生顺序保留前 300 个事件。</p>'):'';
  return `<div class="role-grid">${cards}</div><div class="report-grid"><div>${findings}${r?dynamic.map(workloadTrend).join(''):''}${timeline}</div>
    <div>${pressures?sectionBox('环境资源峰值',pressures+'<p>每项取组内单机最高值。CPU、磁盘和网卡逐秒取峰，内存按分配瞬间取峰。</p>',
      '<button class="plain" data-view="deploy">管理部署 '+icon('next')+'</button>'):''}
      ${sectionBox('检查范围','<p>根据当前输入、部署和已设置的约束检查。性能来自教学模型。缓存、常驻进程、额外读写等未校准项会影响资源估算，线上容量仍需压测。</p>'+methodLink('模型、默认值与测量方法'))}</div></div>`;
}
function latencyReport(i){
  const r=result,g=i.g;
  if(!r)return '';
  const ratio=(v,total)=>total?percent(v*100/total,2):'—';
  const score=(v,idx)=>roleMetric(v.name,v.value==null?'—':v.unit==='%'?percent(v.value,2):timeText(v.value),
    '目标 '+(v.dir==='le'?'≤ ':'≥ ')+pretty(v.target,3)+' '+v.unit+(v.value==null?' · 无样本':hintsOn?v.pass?' · 达到':' · 未达到':''),
    !hintsOn||v.value==null?'':v.pass?'good':'bad',['p95','success','slo'][idx]);
  const stats=i.scores.map(score).join('')+roleMetric('P99 延迟',timeText(r.p99),'P50 为 '+timeText(r.p50));
  const outcomes=[['按时成功',r.timely,'green'],['成功但超时限',r.ok-r.timely,'orange'],['显式失败',r.failed,'pink'],['未完成',r.open,'grey']];
  const bar=`<div class="outcome-strip">${outcomes.map(([key,v,color])=>`<span style="flex:${v};background:var(--curve-${color})" title="${key} ${v}"></span>`).join('')}</div>
    <div class="outcomes">${outcomes.map(([k,v,color])=>`<div><span style="--key:var(--curve-${color})">${k}</span><b>${pretty(v)}</b><small>${ratio(v,r.sent)}</small></div>`).join('')}</div>
    <p>共发出 ${pretty(r.sent)} 次。时限为 ${timeText(g.p95)}，成功但晚到仍计入成功。${r.background.enabled?'已入队就返回的调用只计到发布成功，交付结果见业务视角。':''}</p>`;
  const flow=trend([['发出','blue',r.timeline.map(v=>v.sent)],['完成','green',r.timeline.map(v=>v.ok)],['失败','pink',r.timeline.map(v=>v.failed)]]);
  const latency=trend([['每秒成功 P95 · ms','violet',r.timeline.map(v=>v.p95)],['时限','orange',r.timeline.map(()=>g.p95)]]);
  const worst=r.timeline.reduce((idx,v,index)=>(v.p95??-1)>(r.timeline[idx]?.p95??-1)?index:idx,0);
  const status=r.timeline[worst];
  return `<div class="role-grid">${stats}</div><div class="report-grid"><div>
    ${sectionBox('每次请求的结局',bar,'<button class="plain" data-action="trace" '+(r.sent?'':'disabled')+'>追踪请求 '+icon('next')+'</button>')}
    ${sectionBox('成功延迟',latency+'<p>按完成秒统计，空缺表示该秒没有成功响应。'+(status?.p95!=null?'最慢一秒在 '+worst+'–'+(worst+1)+' s，P95 为 '+timeText(status.p95)+'。':'')+'</p>')}</div>
    <div>${sectionBox('流量与完成',flow+'<p>输入结束后最多等待 '+design.flow.drain+' 秒。最高同时未结算 '+pretty(r.openPeak)+' 次。</p>')}
    ${hintsOn?sectionBox('影响响应的因素',diagnosticList(i.issues.filter(v=>v.level!=='info').slice(0,6))):''}</div></div>`;
}
function businessReport(i){
  const r=result;if(!r)return '';
  const b=r.background,g=i.g,cost=i.amounts,price=x=>'¥'+pretty(x,5);
  const budget=!hintsOn?(g.budget?'预算 '+price(g.budget):'已定价项目'):g.budget&&cost.priced?cost.amount>g.budget?'已知费用超出预算':cost.missing?'仍有项目未定价':'在本轮预算内':'填写单价与预算后核算';
  const stats=roleMetric('按时完成',pretty(r.timely)+' 笔','共 '+pretty(r.sent)+' 笔入口请求')+
    roleMetric('待核实',pretty(r.failed+r.open)+' 笔','失败或截止未得到结果',hintsOn&&(r.failed+r.open)?'bad':'')+
    roleMetric('涉及业务价值',g.value?price(cost.exposure):'未设单价','待核实笔数 × 每笔价值')+
    roleMetric('本轮已知成本',cost.priced?price(cost.amount):'未设单价',budget,hintsOn&&cost.priced&&g.budget&&cost.amount>g.budget?'bad':'','budget');
  const follow=b.enabled?`<div class="outcomes">${[['入队成功',b.published],['已确认',b.acked],['耗尽重试',b.failed],['未确认',b.pending]].map(([k,v])=>
    `<div><span>${k}</span><b>${pretty(v)}</b></div>`).join('')}</div>
    <p>${b.published?'后台未交付比例 '+percent(b.loss,2)+'，最高在途 '+pretty(b.peak)+' 条。'+(b.acked?'最慢确认 '+timeText(b.worstDelay)+'，平均 '+timeText(b.totalDelay/b.acked)+'。':''):''}消息可能来自扇出或重试，不能与前台请求简单相加。确认也不证明业务恰好执行一次。</p>`:
    '<p>当前没有启用入队即返回。主路径会等待必需消费者确认，入口成功数已经考虑这些调用。</p>';
  const pricing=`<p>本轮观察 ${pretty(r.observedMs/1000,3)} 秒。${cost.priced?'已填写 '+cost.priced+' 项单价。':''}${cost.missing?'另有 '+cost.missing+' 项没有单价，不计入合计。':''}</p>
    <div class="cost-rows">${cost.items.map(v=>`<div><span><b>${esc(v.label)}</b><small>${v.units==null?'外部托管产品':pretty(v.hours*3600,2)+' 实例秒 × '+price(v.rate)+'/小时'+(v.calls?' · 调用 '+pretty(v.calls)+' 次 × '+price(v.perCall)+'/百万次':'')}</small></span><b>${v.rate||v.perCall?price(v.cost):'未计价'}</b></div>`).join('')}</div>
    <p>自管主机按配置台数计时，同机只计一次。托管执行环境按实例在线秒及启动处理的调用数折算。未含流量、税费、折扣、平台最小计费粒度等。</p>`;
  const ratio=r.sent?(r.sent-r.timely)*100/r.sent:null;
  const margin=r.sent?Math.floor((100-g.slo)*r.sent/100+1e-8)-(r.sent-r.timely):null;
  const statement=`<p>目标为 ${percent(g.slo,2)} 的请求在 ${timeText(g.p95)} 内成功。${margin==null?'没有请求样本。':
    '本轮未按时成功 '+percent(ratio,2)+'，'+(margin>=0?'仍可容许 '+pretty(margin)+' 笔未达标。':'比目标多出 '+pretty(-margin)+' 笔未达标。')}</p>
    <p>按一笔业务对应一次入口请求估算。超时后仍可能提交成功，金额表示需要核实的业务价值，不推断实际损失。</p>`;
  return `<div class="role-grid">${stats}</div><div class="report-grid"><div>${sectionBox('交付目标',statement)}${sectionBox('后台交付',follow)}</div>
    <div>${sectionBox('成本明细',pricing,'<button class="plain" data-view="deploy">环境单价 '+icon('next')+'</button>')}</div></div>`;
}
function renderOverview(reset=false){
  const panel=$('#overview'),scroll=reset?0:panel.scrollTop;
  const i=inspection();
  const tabs=Object.entries(labels).map(([key,[name,symbol]])=>`<button class="plain" data-lens="${key}" aria-pressed="${key===lens}">${icon(symbol)}${name}</button>`).join('');
  const note=modelAlert();
  panel.innerHTML=`<div class="board-wrap">
    <div class="view-intro"><div><h2>系统总览</h2><p>${esc(design.name)} · ${design.flow.seconds} 秒${L.modes[design.flow.mode]}流量 · ${result?'种子 '+design.flow.seed:note?'待调整':'计算中…'}</p></div>
    <div class="view-actions">${historyControls()}<button data-action="compare" ${result?'':'disabled'}>${icon('compare')}${baseline?'对比基线':'设为基线'}</button>
    <button class="solid" data-goals>${icon('sliders')}设置目标</button></div></div>
    <div class="lens-bar"><div role="group" aria-label="总览视角">${tabs}</div>
    <div class="quick-targets">P95 ≤ ${timeText(i.g.p95)} · 成功 ≥ ${pretty(i.g.success,2)}% · 按时 ≥ ${pretty(i.g.slo,2)}%</div></div>
    ${note}${lens==='architect'?architectureReport(i):!result?'<p>运行完成后可查看此视角的指标。</p>':lens==='user'?latencyReport(i):businessReport(i)}
    </div>`;
  panel.scrollTop=scroll;
}

let surface='map';
const historyControls=()=>`<button class="plain" data-action="undo" ${undo.length?'':'disabled'} title="撤销" aria-label="撤销上次修改">${icon('undo')}</button><button class="plain" data-action="redo" ${redo.length?'':'disabled'} title="重做" aria-label="恢复上次修改">${icon('redo')}</button>`;
function refreshSurface(reset=false){
  paintHints();
  if(surface==='deploy')renderDeployment();
  if(surface==='overview')renderOverview(reset);
}
function changeSurface(view) {
  if(!['map','deploy','overview'].includes(view))return;
  if(sheet.open)closeSheet();
  hidePeek();hidePanels();setMode('select');
  if(studio.classList.contains('wide'))$('#expand').click();
  stopPlay();
  const changed=surface!==view;
  surface=view;studio.dataset.surface=view;
  $('#deployment').hidden=view!=='deploy';$('#overview').hidden=view!=='overview';
  for(const el of all('#lab-nav [data-view]'))el.setAttribute('aria-pressed',String(el.dataset.view===view));
  if(view==='map'){
    if(changed)requestAnimationFrame(()=>{if(autoFit)fitView();renderChart();});
  }else refreshSurface(changed);
}
function openNode(id,fold){
  if(!getNode(id)&&!getEdge(id))return;
  changeSurface('map');choose(id);
  requestAnimationFrame(()=>{
    if(autoFit)fitView();
    ensureVisible(id);
    if(fold){
      const el=fields.querySelector('[data-fold="'+fold+'"]');
      if(el){el.open=true;fields.scrollTop=el.offsetTop-fields.offsetTop;}
    }
  });
}
function initViews(){
  initSelection();initPlacement();
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    const x=btn.dataset;
    if(x.view)changeSurface(x.view);
    if(x.lens){lens=x.lens;renderOverview(true);$('[data-lens="'+lens+'"]').focus({preventScroll:true});}
    if(x.openNode)openNode(x.openNode);
    if(x.tech)showTechnology(x.tech,x.for);
    if(x.place)placementDialog(x.place);
    if(x.createEnv!==undefined)platformPicker(x.createEnv);
    if(x.platform)hostForm(x.platform,null,x.for);
    if(x.editEnv)hostForm(hostById(x.editEnv).kind,x.editEnv);
    if(x.removeEnv)removeEnv(x.removeEnv);
    if(x.enroll)enroll(x.enroll);
    if(x.transfer){closeSheet();placeOn(x.transfer,x.dest);}
    if(x.insertAt){const type=$('#add-from-catalog').value;closeSheet();addComponent(type,null,null,x.insertAt);}
    if(x.createPart)addComponent(x.createPart);
    if(x.trialEnvironment)showTrials(x.trialEnvironment);
    if(x.resources)resourceDialog(x.resources,x.unit);
    if(x.goals!==undefined)goalsDialog();
    if(x.measure)calibrationDialog(x.measure);
  });
  const qs=new URLSearchParams(location.search);
  if(qs.get('view')==='overview'&&L.own(labels,qs.get('lens')))lens=qs.get('lens');
  if(qs.has('view'))changeSurface(qs.get('view'));
  const [left,right]=(qs.get('compare')||'').split(',');
  if(L.own(L.catalog,left))showTechnology(left,'',right,'decision',qs.get('trial')==='matched');
}

// Reminders are a local viewing preference, independent of project history,
// exports, the simulation worker and its random streams.
const hintKey='yunchuan.design.hints.v1';
let hintsOn=true,inspectionCache,activeHintList;
function inspection(){
  if(inspectionCache?.a!==analysis||inspectionCache?.r!==result)
    inspectionCache={a:analysis,r:result,report:L.diagnose(design,analysis,result)};
  return inspectionCache.report;
}
const reminders=items=>hintsOn?(items||[]).filter(v=>v.level!=='info'):[];
const priority=items=>items.some(v=>v.level==='bad')?'bad':items.length?'risk':'';
const hintName=item=>L.diagnosticName(design,item);
const edgeName=edge=>hintName(getNode(edge.from))+' → '+hintName(getNode(edge.to));
function unitName(m){
  if(!m)return '';
  const owner=m.group&&L.metal(m.kind)?hostById(m.group):getNode(m.members[0]?.id);
  return owner&&hintName(owner)!==owner.name?m.label+'（'+owner.id+'）':m.label;
}
function hintMessage(v){
  const n=getNode(v.id),edge=getEdge(v.id);
  const source=edge?edgeName(edge):v.code.startsWith('fault.')?hintName(n):'';
  return [source,v.title,v.evidence||v.detail].filter(Boolean).join(' · ');
}
const address=t=>[t.scope,t.owner,t.key].join('/');
const matchesField=(v,scope,owner,key)=>v.targets.some(t=>t.scope===scope&&t.owner===owner&&t.key===key);
const goalLabels={p95:'响应时间目标',slo:'最低按时成功率',success:'最低成功率',budget:'成本上限',hourly:'主机时价',
  isolate:'跨机隔离',strong:'最新读',ordered:'同键有序',durable:'持久性'};
const settingLabels={
  type:'技术选型',copies:'实例数',ms:'处理耗时',lanes:'并发',rps:'基础请求率',hit:'命中率',kb:'单条大小',scanMs:'实测扫描均值',
  factor:'峰值倍数',trace:'逐秒请求数',seconds:'输入时长',drain:'停发后等待',mbps:'链路带宽',
  scan:'全表扫描',write:'写入比例',writeMs:'写入耗时',hot:'同键争用',readMB:'单实例带宽',rowBytes:'每行读取',rows:'扫描行数',
  consumers:'消费者数',partitions:'分区数',prefetch:'预取',buffer:'未确认上限',queue:'等待上限',retries:'失败重试',
  fault:'故障类型',at:'开始时刻',down:'持续时长',limit:'每秒放行',error:'处理错误率',policy:'分支方式',weight:'相对权重',
  place:'部署位置',input:'上游连接',output:'连接新下游',source:'打开组件库'
};
function locationText(t){
  const {scope,owner,key}=t;
  if(scope==='host'){
    const h=hostById(owner);
    const label=key==='rate'&&!L.metal(h?.kind)?'每实例在线小时':hostNumbers[key][0];
    return (hintName(h)||'部署')+' · '+label;
  }
  if(scope==='goal')return '目标 · '+goalLabels[key];
  const edge=getEdge(owner),n=getNode(owner);
  const name=edge?edgeName(edge):hintName(n);
  const field=scope==='tune'?L.fields(n)[key].name:key==='ms'&&n&&L.familyOf(n)==='db'?'单次点查':
    scope==='part'&&key==='kb'&&!L.isSource(n)?'输出大小':settingLabels[key]||key;
  return (name?name+' · ':scope==='flow'?'输入 · ':'')+field;
}
function settingValue({scope,owner,key}){
  if(scope==='tune'){
    const n=getNode(owner);
    return numbered(L.fields(n)[key],analysis.plan.nodes.get(owner).t[key]);
  }
  if(scope==='host')return pretty(hostById(owner)[key],5)+' '+hostNumbers[key][1];
  if(scope==='goal')return '';
  const n=getNode(owner);
  if(key==='type')return L.catalog[n.type].title;
  const value=scope==='flow'?design.flow[key]:scope==='edge'?getEdge(owner)[key]:scope==='part'?n.p[key]:null;
  if(key==='kb'&&!value)return '沿用输入';
  if(key==='fault')return L.faults[value];
  if(key==='policy')return L.policies[value];
  if(typeof value!=='number')return '';
  const unit={ms:' ms',scanMs:' ms',writeMs:' ms',hit:'%',write:'%',scan:'%',error:'%',hot:'%',kb:' KiB',factor:'×',
    rows:' 行',rowBytes:' B',seconds:' s',drain:' s',down:' s',at:' s',readMB:' MiB/s',mbps:' Mbit/s'};
  return pretty(value,5)+(unit[key]||'');
}
function jumpMarkup(t){
  const value=settingValue(t);
  return `<button class="plain jump-target" data-locate="${address(t)}"><span>${esc(locationText(t))}${value?' <b>'+esc(value)+'</b>':''}</span>${icon('next')}</button>`;
}
function diagnosticList(items){
  if(!items.length)return '<p>当前检查项没有触发提醒。仍需用实测负载验证业务保证。</p>';
  return '<div class="issue-list">'+items.map(v=>{
    const m=analysis.plan.machines.get(v.host),n=getNode(v.id),edge=getEdge(v.id);
    const name=unitName(m)||hintName(n)||(edge?edgeName(edge):'系统');
    const [first]=v.targets;
    const links=v.targets.slice(0,5).map(jumpMarkup).join('')+
      (v.targets.length>5?`<details><summary>其余 ${v.targets.length-5} 项</summary>${v.targets.slice(5).map(jumpMarkup).join('')}</details>`:'');
    return `<div class="finding" data-check="${v.code}"><button class="plain issue ${v.level}" ${first?'data-locate="'+address(first)+'"':''}>
      ${icon(v.level==='info'?'info':'warning')}<span><b>${esc(name)} · ${esc(v.title)}</b>
      ${v.evidence?'<strong>'+esc(v.evidence)+'</strong>':''}<small>${esc(v.detail)}</small></span>${icon('next')}</button>
      <div class="finding-links">${links}${m?`<button class="plain jump-target" data-resources="${machineKey(m)}" data-unit="${m.id}">${icon('pulse')}单机明细</button>`:''}</div>
    </div>`;
  }).join('')+'</div>';
}
function showHints(filter='all'){
  if(!hintsOn)return;
  const [kind,id]=filter.split('/'),i=inspection();
  const source=kind==='node'?i.byNode.get(id):kind==='edge'?i.byEdge.get(id):
    kind==='host'?i.byHost.get(id):kind==='unit'?i.byUnit.get(id):
    kind==='flow'?i.issues.filter(v=>v.targets.some(t=>t.scope==='flow')):i.issues;
  const list=reminders(source);
  const name=kind==='unit'?unitName(analysis.plan.machines.get(id)):kind==='flow'?'输入流量':
    hintName(hostById(id))||hintName(getNode(id))||(getEdge(id)?edgeName(getEdge(id)):'全部');
  const body=`<div class="hint-key"><span data-signal="bad">异常</span><span data-signal="risk">留意</span>
    <span>点击下方参数可直接定位。标记表示与现象有关，原因需通过对照实验验证。</span></div>
    ${diagnosticList(list)}
    <div class="inline-buttons">${filter!=='all'?'<button data-why="all">查看全部提醒</button>':''}
    <button class="plain" data-practice>关闭提醒，独立练习</button></div>`;
  activeHintList=filter;
  openSheet('hints','诊断提醒 · '+name+'（'+list.length+'）',body,true);
}
function locateSetting(path){
  const [scope,owner,key]=path.split('/');
  let el;
  if(scope==='host'){
    const h=hostById(owner);if(!h)return;
    hostForm(h.kind,owner);el=$('#host-form').elements.namedItem(key);
  }else if(scope==='goal'){
    goalsDialog();el=$('#goal-form').elements.namedItem(key);
  }else if(scope==='place'){
    placementDialog(owner);el=$('#place-form input:checked');
  }else if(scope==='palette'){
    changeSurface('map');showPanel('palette');el=$('#filter');
  }else{
    if(scope==='flow')chooseFlow();
    else openNode(owner);
    if(scope==='input'){
      hidePanels();el=cards.querySelector('[data-node="'+owner+'"] .inlet');
      toast('从上游组件的输出圆点连到「'+hintName(getNode(owner))+'」的输入圆点。');
    }else if(scope==='output')el=fields.querySelector('[data-action=link]');
    else if(scope==='tune')el=fields.querySelector('[data-tune="'+key+'"]');
    else if(scope==='flow'&&key==='trace')el=$('#trace');
    else el=fields.querySelector('[data-owner="'+owner+'"][data-edit="'+key+'"]');
  }
  if(!el)return;
  const fold=el.closest('details');
  if(fold)fold.open=true;
  requestAnimationFrame(()=>{
    if(!el.isConnected)return;
    el.focus({preventScroll:true});
    if(scope!=='input')el.scrollIntoView({block:'center',inline:'nearest'});
  });
}
function reminderStrip(items,filter){
  const list=reminders(items);
  if(!list.length)return '';
  const v=list[0];
  return `<button type="button" class="plain hint-strip" data-why="${filter}" data-signal="${v.level}">
    ${icon('warning')}<span><b>${esc(v.title)}</b>${v.evidence?'<small>'+esc(v.evidence)+'</small>':''}</span>
    <em>${list.length} 项${icon('next')}</em></button>`;
}
function summaryMark(items){
  const list=reminders(items);
  if(!list.length)return '';
  return ` data-signal="${priority(list)}" title="${esc(list.map(hintMessage).join('\n'))}"`;
}
// Match specific observations in the report. A busy component can have
// several independent issues without every value on its row being wrong.
function reportValue(value,label,owner,code){
  if(!hintsOn||!value)return pretty(value);
  const i=inspection(),edge=getEdge(owner);
  const items=reminders((edge?i.byEdge:i.byNode).get(owner))
    .filter(v=>v.id===owner&&(code==='fault'?v.code.startsWith('fault.'):v.code===code));
  if(!items.length)return pretty(value);
  const name=edge?edgeName(edge):hintName(getNode(owner));
  return `<button class="plain report-mark" data-why="${edge?'edge':'node'}/${owner}"${summaryMark(items)}
    aria-label="${esc(name+' · '+label+' '+pretty(value)+'，查看提醒')}">${pretty(value)}${icon('warning')}</button>`;
}
// Decorate existing controls in place. Rebuilding the inspector after a
// worker response would interrupt typing, dragging, selection and tab order.
let hintSerial=0;
function markControls(root,list,match) {
  const items=reminders(list);
  for(const el of root.querySelectorAll('[data-signal]')){
    if(el.matches('.hint-strip'))continue;
    el.removeAttribute('data-signal');
    if(el.dataset.hintTitle){el.removeAttribute('title');delete el.dataset.hintTitle;}
    if(el.getAttribute('aria-describedby')?.startsWith('why-'))el.removeAttribute('aria-describedby');
  }
  for(const note of root.querySelectorAll('.field-evidence'))note.remove();
  if(!items.length)return;
  for(const input of root.querySelectorAll('input,textarea,select,[data-action=link],.node-tools [data-place]')){
    const relevant=items.filter(v=>match(v,input));
    if(!relevant.length)continue;
    const row=input.closest('.field,.entry,.goal-check,.toggle-line,.location-option,.node-tools,.trace')||input;
    const tone=priority(relevant),why=document.createElement('span');
    why.className='field-evidence';why.id='why-'+(++hintSerial);
    const messages=distinctMessages(relevant);
    why.textContent=messages.slice(0,2).map(s=>s.replace(/。$/,'')).join('。')+
      (messages.length>2?'。另有 '+(messages.length-2)+' 项，可在提醒列表查看。':'');
    input.setAttribute('aria-describedby',why.id);
    if(!input.hasAttribute('title')){
      input.title=why.textContent;input.dataset.hintTitle='1';
    }
    row.dataset.signal=input.dataset.signal=tone;
    if(row.matches('.entry'))row.append(why);else row.after(why);
    const fold=input.closest('details');
    if(fold&&fold.querySelector('summary')){
      const summary=fold.querySelector('summary');
      if(summary.dataset.signal!=='bad')summary.dataset.signal=tone;
    }
  }
}
function distinctMessages(list){
  const unique=new Map();
  for(const v of list){
    const key=v.evidence||hintMessage(v);
    if(!unique.has(key))unique.set(key,hintMessage(v));
  }
  return [...unique.values()];
}
function paintInspector(){
  const i=inspection(),flow=tab==='flow',node=getNode(selected),edge=getEdge(selected);
  const list=flow?i.issues.filter(v=>v.targets.some(t=>t.scope==='flow'||t.key==='rps')):
    (node?i.byNode:i.byEdge).get(selected);
  const filter=flow?'flow':(node?'node/':'edge/')+selected;
  const bar=fields.querySelector('.hint-strip');
  if(bar)bar.remove();
  const before=fields.querySelector('.node-tools')||fields.querySelector('.component-head');
  if(flow)fields.insertAdjacentHTML('afterbegin',reminderStrip(list,filter));
  else if(node||edge)before?.insertAdjacentHTML('afterend',reminderStrip(list,filter));
  markControls(fields,list,(v,el)=>{
    const x=el.dataset;
    if(x.tune)return matchesField(v,'tune',x.for,x.tune);
    if(x.place)return matchesField(v,'place',x.place,'place');
    if(x.action==='link')return matchesField(v,'output',selected,'output');
    if(el.id==='trace')return matchesField(v,'flow','flow','trace');
    if(!x.edit)return false;
    return matchesField(v,x.owner==='flow'?'flow':getEdge(x.owner)?'edge':'part',x.owner,x.edit);
  });
}
function updateHintCount(){
  const button=$('#hint-switch'),counter=$('#hint-count');
  button.setAttribute('aria-checked',String(hintsOn));
  button.title=hintsOn?'关闭诊断提醒，独立练习':'开启诊断提醒，核对本轮结果';
  $('#hint-mode').textContent=hintsOn?'提醒':'练习';
  const list=reminders(inspection().issues);
  counter.hidden=!list.length;
  counter.textContent=list.length>99?'99+':String(list.length);
  counter.title='查看 '+list.length+' 项诊断提醒';
  counter.setAttribute('aria-label',counter.title);
  counter.dataset.level=priority(list);
}
function paintGraph(){
  const i=inspection();
  for(const card of cards.children){
    const id=card.dataset.node,items=reminders(i.byNode.get(id));
    const badge=card.querySelector('.node-alert');
    const bound=hintsOn&&analysis.bottleneck?.id===id&&!modelIssues.length;
    if(!badge)continue;
    badge.hidden=!bound&&!items.length;
    badge.innerHTML=(bound?icon('bolt')+'瓶颈':'')+(items.length?(bound?' · ':icon('warning'))+items.length:'');
    badge.title=items.length?distinctMessages(items).join('\n'):'按理想稳态容量估计';
    if(items.length)card.dataset.signal=priority(items);
    else delete card.dataset.signal;
  }
  for(const wire of lines.querySelectorAll('[data-edge]')){
    const items=reminders(i.byEdge.get(wire.dataset.edge));
    if(items.length)wire.dataset.signal=priority(items);
    else delete wire.dataset.signal;
  }
}
function paintHints(){
  updateHintCount();paintGraph();paintInspector();
  if(sheet.open&&sheetKind==='hints'){
    const scroll=sheet.scrollTop,path=document.activeElement?.dataset.locate;
    showHints(activeHintList);
    if(path)sheet.querySelector('[data-locate="'+path+'"]')?.focus({preventScroll:true});
    sheet.scrollTop=scroll;
  }
}
function setHints(value){
  hintsOn=value;
  document.body.dataset.hints=value?'on':'off';
  try{localStorage.setItem(hintKey,value?'on':'off');}catch{/* The switch works without storage. */}
  const url=new URL(location.href);
  if(url.searchParams.has('hints')){
    url.searchParams.set('hints',value?'on':'off');
    try{history.replaceState(null,'',url);}catch{/* file:// */}
  }
  // The existing run, selection, chart cursor and baseline all stay live.
  drawLinks();highlight();updateNodeMetrics();
  if(result){renderMetrics();renderChart();}
  if(surface!=='deploy')$('#deployment').replaceChildren();
  if(surface!=='overview')$('#overview').replaceChildren();
  refreshSurface();
  toast(value?'诊断提醒已开启。点击数字查看涉及的参数。':'已进入独立练习。保留模拟数据与必要的输入校验。');
}
function initHints(){
  let pref=new URLSearchParams(location.search).get('hints');
  if(pref!=='off'&&pref!=='on')try{pref=localStorage.getItem(hintKey);}catch{}
  hintsOn=pref!=='off';
  document.body.dataset.hints=hintsOn?'on':'off';
  $('#hint-switch').onclick=()=>setHints(!hintsOn);
  $('#hint-count').onclick=()=>showHints();
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const x=button.dataset;
    if(x.why)showHints(x.why);
    if(x.locate)locateSetting(x.locate);
    if(x.practice!==undefined){closeSheet();setHints(false);$('#hint-switch').focus();}
  });
}
function hintForm(form,list,scope,id){
  markControls(form,list,(v,el)=>el.name&&matchesField(v,scope,id,el.name));
  const summary=form.querySelector('.form-findings');
  if(!summary)return;
  const shown=reminders(list).filter(v=>v.targets.some(t=>t.scope===scope&&t.owner===id));
  const seen=new Set();
  summary.innerHTML=shown.filter(v=>{
    const key=v.evidence||v.title;
    if(seen.has(key))return false;
    seen.add(key);return true;
  }).slice(0,4).map(v=>`<div data-signal="${v.level}">${icon('warning')}<span>${esc(hintMessage(v))}</span></div>`).join('');
  summary.hidden=!shown.length;
}
// Invalid combinations always block saving. Advisory checks on an unsaved
// layout only use its new static plan, never the last run's measurements.
function checkHostForm(form,h,candidate,submit=false){
  const msg=form.querySelector('.form-error');
  const fields=[...form.elements].filter(el=>el.name);
  for(const el of fields){
    el.removeAttribute('aria-invalid');
    if(el.getAttribute('aria-describedby')===msg.id)el.removeAttribute('aria-describedby');
  }
  msg.textContent='';
  let conflicts=L.hostConflicts(h).filter(v=>v.keys.every(k=>form.elements.namedItem(k)?.validity.valid));
  if(!h.name)conflicts.unshift({keys:['name'],message:'请填写部署名称。'});
  if(conflicts.length){
    hintForm(form,[],'host',h.id);
    for(const v of conflicts)for(const key of v.keys){
      const el=form.elements.namedItem(key);
      el.setAttribute('aria-invalid','true');
      el.setAttribute('aria-describedby',msg.id);
      const fold=el.closest('details');if(fold)fold.open=true;
    }
    msg.textContent=conflicts.map(v=>v.message).join(' ');
    const first=form.elements.namedItem(conflicts[0].keys[0]);
    if(submit){first.focus({preventScroll:true});first.scrollIntoView({block:'center'});}
    return false;
  }
  if(!hintsOn||fields.some(el=>!el.validity.valid)){
    hintForm(form,[],'host',h.id);return true;
  }
  try{
    const next=L.validate(candidate),a=L.analyze(next);
    const unchanged=hostById(h.id)&&JSON.stringify(hostById(h.id))===JSON.stringify(next.hosts.find(x=>x.id===h.id));
    const i=unchanged?inspection():L.diagnose(next,a,null);
    hintForm(form,i.byHost.get(h.id)||[],'host',h.id);
  }catch(err){msg.textContent=err.message;hintForm(form,[],'host',h.id);return false;}
  return true;
}
function keepFormFocusVisible(form){
  requestAnimationFrame(()=>{
    const el=document.activeElement;
    if(!form.isConnected||!form.contains(el)||!el.matches('input,select'))return;
    const y=el.getBoundingClientRect(),bottom=form.querySelector('.sheet-buttons').getBoundingClientRect().top;
    const top=sheet.querySelector('.sheet-head').getBoundingClientRect().bottom;
    if(y.top<top+5||y.bottom>bottom-5)sheet.scrollTop+=(y.top+y.bottom-top-bottom)/2;
  });
}

// The interview workbook is separate from the free canvas and its undo stack.
// A reference is an ephemeral sandbox. Only the learner's own attempts count.
const interviewKey='yunchuan.design.interview.v1.';
const workbook=new Map(),tasks=Object.values(L.interviews);
const storedVersions=new WeakMap();
const levels=['全部','入门','进阶','挑战'];
const taskIcons=['connect','play','search','layers','queue','layout','radio','bucket','wallet','stream'];
let interview=null,suspended=null,drillFilter=0,reviewJob=null;
const task=()=>interview&&L.interviews[interview.id];
const taskNumber=q=>String(q.number).padStart(2,'0');
const isAnchor=id=>!!interview?.anchors.includes(id);
const readString=(s,limit=2000)=>typeof s==='string'?s.slice(0,limit):'';
const blankDrill=id=>({id,asked:[],answers:{},notes:{},self:[],draft:null,attempts:0,passed:false,best:null,checked:false});
function readDrill(id,fresh=false){
  const old=workbook.get(id);
  if(old&&(!fresh||interview?.book===old||old.memory))return old;
  const row=blankDrill(id);
  try{
    const raw=localStorage.getItem(interviewKey+id);
    storedVersions.set(row,raw);
    if(raw){
      const v=JSON.parse(raw);
      if(v.draft){
        row.draft=L.validate(v.draft);
        if(!L.interviewDesign(id).nodes.every(n=>row.draft.nodes.some(m=>m.id===n.id&&L.familyOf(m)===L.familyOf(n))))throw Error();
      }
      if(v.best?.unit>0&&Number.isFinite(v.best.unit))row.best={unit:v.best.unit,design:L.validate(v.best.design)};
      for(const key of ['avg','peak','band','sizing'])row.answers[key]=readString(v.answers?.[key],32);
      for(const key of ['api','decision','measure','follow'])row.notes[key]=readString(v.notes?.[key]);
      row.asked=['scope','traffic','goals'].filter(k=>v.asked?.includes(k));
      row.self=[0,1,2].filter(k=>v.self?.includes(k));
      row.checked=v.checked===true;row.sized=v.sized===true;row.passed=v.passed===true;
      if(Number.isSafeInteger(v.attempts))row.attempts=Math.max(0,v.attempts);
    }
  }catch{Object.assign(row,blankDrill(id),{memory:true});}
  workbook.set(id,row);
  return row;
}
function storageLabel(){
  const b=interview.book;
  if(b.conflict)return '另一标签页已更新。本页保留独立副本，请导出设计和复盘。';
  if(b.memory)return '仅本页保留，请导出设计和复盘';
  return interview.template?'副本不覆盖设计，估算与笔记共用':'自动保存到此浏览器';
}
function storeDrill(){
  const row=interview.book;
  if(!row.memory)try{
    const key=interviewKey+row.id;
    if(localStorage.getItem(key)!==storedVersions.get(row)){
      row.memory=true;row.conflict=true;
      toast(storageLabel(),true);
    }else{
      const raw=JSON.stringify(row);
      localStorage.setItem(key,raw);storedVersions.set(row,raw);
    }
  }catch{row.memory=true;toast(storageLabel(),true);}
  const label=$('#drill-storage');
  if(label)label.textContent=storageLabel();
}
function saveInterview(label,persist){
  if(!interview.template&&persist){
    interview.book.draft=design;
    storeDrill();
  }
  const text=interview.template?'参考副本':interview.book.memory?'仅本页':interview.book.draft?'作答已保存':'练习中';
  label.innerHTML=icon(interview.template?'copy':interview.book.memory?'warning':'check')+text;
  label.title=storageLabel();
}
function allowsInterviewChange(next){
  const q=task();
  if(!q)return true;
  const anchors=L.interviewDesign(q.id).nodes;
  const ok=anchors.every(a=>next.nodes.some(n=>n.id===a.id&&L.familyOf(n)===L.familyOf(a)&&(!L.isSource(a)||n.type===a.type)));
  if(!ok){toast('需保留本题输入和交付端点。请导入这道题导出的设计，或先退出面试。',true);return false;}
  return true;
}
function snapshotBoard(){
  return {design,selected,tab,exercise,preview,baseline,undo:undo.slice(),redo:redo.slice(),
    surface,lens,camera:{...camera},autoFit,filter:$('#filter').value,chartMode,href:location.href,
    small:monitor.classList.contains('minimized'),popped:monitor.classList.contains('popped')};
}
function restoreBoard(v){
  cancelRun();stopPlay();lastEdit=null;
  design=v.design;selected=v.selected;tab=v.tab;exercise=v.exercise;preview=v.preview;baseline=v.baseline;
  undo.splice(0,undo.length,...v.undo);redo.splice(0,redo.length,...v.redo);
  chartMode=v.chartMode;lens=v.lens;
  $('#filter').value=v.filter;drawPalette();
  changeSurface('map');setMode('select');hidePanels();
  if(landscape.matches?!!v.popped!==monitor.classList.contains('popped'):
    (v.small??phone.matches)!==monitor.classList.contains('minimized'))$('#collapse').click();
  $('#fields').scrollTop=0;
  // Opening a task or returning from a copy must not write stale data.
  applyChange(true,false,false,false);
  if(v.autoFit===false){autoFit=false;Object.assign(camera,v.camera);transform();}
  if(v.surface!=='map')changeSurface(v.surface);
  requestAnimationFrame(()=>{if(autoFit&&surface==='map')fitView();});
}
function cleanBoard(d,selection='src'){
  return {design:d,selected:selection,tab:'node',exercise:null,preview:false,baseline:null,
    undo:[],redo:[],filter:'',chartMode:'rate',surface:'map',lens:'architect'};
}
function drillUrl(id){
  const url=new URL(location.href);
  for(const key of ['example','case','compare','trial','view','lens','interview'])url.searchParams.delete(key);
  if(id)url.searchParams.set('interview',id);
  url.hash='';
  return url;
}
function setDrillUrl(url){try{history.replaceState(null,'',url);}catch{/* file previews */}}
function enterInterview(id){
  if(!L.own(L.interviews,id))return;
  if(interview?.id===id){interviewScreen('brief');return;}
  if(!interview){
    suspended=snapshotBoard();
    const previous=new URL(suspended.href);previous.searchParams.delete('interview');suspended.href=previous.href;
  }
  const book=readDrill(id,true),start=L.interviewDesign(id);
  interview={id,book,anchors:start.nodes.map(n=>n.id),template:false,own:null,report:null,last:null,stage:1};
  setDrillUrl(drillUrl(id));
  restoreBoard(cleanBoard(book.draft||start));
  interviewScreen('brief');
}
function leaveInterview(){
  closeSheet();stopInterviewReview();
  const prior=suspended;interview=null;suspended=null;
  if(prior){
    const url=new URL(prior.href);
    if(url.searchParams.has('hints'))url.searchParams.set('hints',hintsOn?'on':'off');
    setDrillUrl(url);restoreBoard(prior);
  }else setDrillUrl(drillUrl(null));
  $('#interview-open').focus();
}
function openTemplate(){
  if(!interview)return;
  if(!interview.template)interview.own={...snapshotBoard(),report:interview.report,last:interview.last,stage:interview.stage};
  interview.template=true;interview.report=null;interview.last=null;
  interview.copyOption=!!interview.option;
  restoreBoard(cleanBoard(referenceDesign(interview.copyOption)));
  toast('参考方案在独立副本中运行。点「返回作答」可恢复你的设计。');
}
function resumeAnswer(){
  if(!interview?.template)return;
  interview.template=false;
  const {report,last,stage}=interview.own;Object.assign(interview,{report,last,stage});
  restoreBoard(interview.own);interview.own=null;
}
function stopInterviewReview(){
  if(!reviewJob)return;
  cancelRun();reviewJob=null;
}
function finishInterviewSheet(){
  stopInterviewReview();
  if(!result&&!modelIssues.length&&!simulation)queueSimulation();
}
function paintInterviewBar(){
  const bar=$('#interview-bar');
  studio.classList.toggle('in-interview',!!interview);
  bar.hidden=!interview;
  $('#interview-open').classList.toggle('learning',!!interview);
  if(!interview){bar.replaceChildren();return;}
  const q=task(),template=interview.template;
  bar.classList.toggle('copy-mode',template);
  bar.innerHTML=`<button class="plain ib-topic" data-drill="brief" title="查看题目与要求">
      <b>${template?'参考副本':'第 '+taskNumber(q)+' 题'}</b><span>${q.title}</span>${icon('chevron')}</button>
    <span class="ib-goal">高峰 ${pretty(q.peak)} RPS · P95 ≤ ${q.ms} ms${q.delivery?' · 交付 ≤ '+q.delivery+' ms':''}</span>
    <div class="ib-actions">
      ${template?'<button data-drill="resume">'+icon('undo')+'返回作答</button>':
        '<button class="plain ib-brief" data-drill="build">要求</button><button class="plain ib-ref" data-drill="reference">参考解</button>'}
      <button class="solid" id="interview-submit" data-drill="grade">${icon('receipt')}${template?'评审副本':'提交评审'}</button>
      <button class="plain ib-exit" data-drill="exit" title="退出面试，恢复自由画布" aria-label="退出面试">${icon('close')}</button>
    </div>`;
}
const resourceLink=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ${icon('external')}</a>`;
function methodSources(){
  return `<details class="drill-method"><summary>${icon('book')} 题目与评审依据</summary>
    <p>题目改编自公开架构案例和常见面试题型。数字、故障、资源点和通过线均为练习设定，不代表公司招聘评分表、生产流量或云报价。</p>
    <p>面试过程参考 ${resourceLink('https://www.atlassian.com/company/careers/resources/interviewing/engineering','Atlassian 工程面试指南')}、${resourceLink('https://careers.microsoft.com/v2/global/en/hiring-tips/technical-interviewing.html','Microsoft 技术面试指南')} 与 ${resourceLink('https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery','Hello Interview 解题流程')}。公开题型见 ${resourceLink('https://github.com/donnemartin/system-design-primer#system-design-interview-questions-with-solutions','System Design Primer')}。</p>
    <p>把服务目标写成可测比例，参考 ${resourceLink('https://sre.google/workbook/implementing-slos/','Google SRE · 服务目标')}。把成本除以合格业务量，参考 ${resourceLink('https://docs.aws.amazon.com/wellarchitected/latest/framework/cost02-bp02.html','AWS · 单位成本')}。每题另附可追溯的工程资料。</p>
  </details>`;
}
function interviewLibrary(focus=false){
  stopInterviewReview();
  const count=tasks.filter(q=>readDrill(q.id,true).passed).length;
  const visible=tasks.filter(q=>!drillFilter||q.level===drillFilter);
  const body=`<div class="drill studio-books">
    <div class="drill-hero">
      <div><small>系统设计 · 面试训练</small><h3>从需求澄清到方案评审</h3>
      <p>先问清业务边界，再估算流量、搭建系统。提交后对照同负载下的参考方案。</p></div>
      <div class="book-progress"><strong>${count}<small> / ${tasks.length}</small></strong><span>通过验收</span>
        <progress value="${count}" max="${tasks.length}" aria-label="通过验收的题目"></progress></div>
    </div>
    <div class="book-levels" role="group" aria-label="筛选难度">${levels.map((v,i)=>`<button class="plain" data-level="${i}" aria-pressed="${i===drillFilter}">${v}</button>`).join('')}
    ${interview?'<button class="plain book-resume" data-drill="brief">当前题目 '+icon('arrow')+'</button>':''}</div>
    <div class="book-list">${visible.map(q=>{
      const row=readDrill(q.id);
      const state=row.passed?'已通过':row.attempts?'待改进':row.draft||row.asked.length||Object.values(row.notes).some(Boolean)||Object.values(row.answers).some(Boolean)?'继续':'';
      const color=['','teal','blue','violet'][q.level];
      return `<button class="book-card plain" data-task="${q.id}">
        <span class="emblem ${color}">${icon(taskIcons[q.number-1])}</span>
        <span class="book-meta"><b>${q.title}</b><small>${levels[q.level]} · ${q.topic}</small></span>
        ${state?'<span class="book-state">'+(row.passed?icon('check'):'')+state+'</span>':'<span class="book-index">'+taskNumber(q)+'</span>'}
        ${icon('next')}</button>`;
    }).join('')}</div>
    <p>每道题独立保存作答。参考副本和自由画布互不覆盖。关闭「提醒」可先自行判断，提交时仍会给出评审结果。</p>
    ${methodSources()}
    ${interview?'<div class="drill-foot"><button data-drill="exit">退出面试，返回自由画布</button></div>':''}
  </div>`;
  drillSheet('系统设计面试题库',body);
  if(focus)sheet.querySelector('[data-level="'+drillFilter+'"]').focus({preventScroll:true});
}

const drillSteps=[['brief','需求'],['estimate','估算'],['build','搭建'],['review','评审'],['debrief','复盘']];
const asks=[['scope','这次要做什么？哪些功能可以先不做？'],['traffic','每天有多少用户？高峰和数据量有多大？'],['goals','延迟、可靠性和资源预算有什么要求？']];
const estimateLabels={avg:'平均请求率',peak:'高峰请求率',band:'高峰数据量'};
const unitFor=k=>k==='band'?'MiB/s':'RPS';
function drillSheet(title,body){
  openSheet('interview',title,body,true);
  const caption=$('#sheet-title');
  caption.tabIndex=-1;caption.focus({preventScroll:true});
}
function nextStep(to,label){
  return `<button class="solid" data-drill="${to}">${label}${icon('arrow')}</button>`;
}
function drillFrame(step,body){
  const q=task();
  const nav=drillSteps.map(([key,name],i)=>`<button class="plain" data-drill="${key}" ${step===key?'aria-current="step"':''}><span>${i+1}</span>${name}</button>`);
  const shelf=`<nav class="drill-tabs" aria-label="面试步骤">
    ${nav.join('')}<button class="plain drill-answer" data-drill="reference" ${step==='reference'?'aria-current="page"':''}>${icon('book')}参考解</button>
  </nav>`;
  const footer=`<div class="drill-bottom">
    <button class="plain" data-drill="library">${icon('layout')}全部题目</button>
    <span id="drill-storage">${storageLabel()}</span>
    <button class="plain" data-drill="canvas">${interview.template?'查看副本':'回到画布'}${icon('next')}</button></div>`;
  drillSheet((interview.template?'参考副本 · ':taskNumber(q)+'  /  ')+q.title,
    `<div class="drill">${shelf}${body}${footer}</div>`);
}
function trafficText(q){
  return `日活 ${pretty(q.users)} 人，每人每天平均 ${q.each} 次，高峰为日均速率的 ${q.factor} 倍。每次按 ${q.kb} KiB 计算。`;
}
function targetText(q){
  return `入口 P95 ≤ ${q.ms} ms，成功率 ≥ ${q.success}%，按时响应和按期完整交付都要达到 ${q.timely}%。${q.delivery?'后台交付 P95 ≤ '+q.delivery+' ms，最终交付率 ≥ '+q.success+'%。':''}每千次按期完整交付最多 ${q.cap} 资源点。${q.change}`;
}
function briefView(q,book,p){
  const replies={scope:p.scope,traffic:trafficText(q),goals:targetText(q)};
  return `<div class="drill-pitch"><span class="emblem teal">${icon('people')}</span><div><small>面试官 · ${levels[q.level]} · ${q.topic}</small>
    <h3>${esc(p.pitch)}</h3></div></div>
    <div class="drill-line"><h3>先向面试官提问</h3><span id="ask-count" aria-live="polite">已确认 ${book.asked.length} / 3</span></div>
    <div class="ask-list">${asks.map(([k,text])=>{
      const done=book.asked.includes(k);
      return `<div class="ask-row"><button class="plain" data-ask="${k}" aria-controls="reply-${k}" aria-expanded="${done}">${text}
        <span>${icon(done?'minus':'plus')}</span></button><p id="reply-${k}" ${done?'':'hidden'}>${esc(replies[k])}</p></div>`;
    }).join('')}</div>
    <div class="drill-foot"><button class="plain" data-drill="build">直接看要求</button>${nextStep('estimate','开始估算')}</div>`;
}
function estimateView(q,book){
  const answers=L.estimateWorkload(q.id,book.answers);
  const bonus=L.sizingExercise(q.id,book.answers.sizing);
  const formulas={avg:pretty(q.users)+' × '+q.each+' ÷ 86,400',peak:pretty(q.avg)+' × '+q.factor,band:pretty(q.peak)+' × '+q.kb+' ÷ 1,024'};
  return `<h3>用业务规模推算容量</h3><p>${trafficText(q)} 仅估算一份有效载荷，不含副本、协议开销和内部扇出。</p>
    <form id="estimate-workload">
      <div class="estimate-fields">${answers.map(({key,value,pass,entered})=>`<label>
        ${estimateLabels[key]}<span><input id="estimate-${key}" type="number" name="${key}" step="any" min="0" inputmode="decimal"
          value="${esc(book.answers[key])}" placeholder="填入估算">${unitFor(key)}</span>
        ${book.checked?`<small class="estimate-mark" data-ok="${pass}">${icon(pass?'check':'info')}${pass?'估算合理':entered===null?'尚未填写':entered>value?'估算偏高':'估算偏低'}</small>`:''}</label>`).join('')}</div>
      <p>允许 ±5% 误差。估算帮助你选择规模，验收一律使用题设流量。</p>
      <div class="drill-foot"><button class="plain" data-drill="build" type="button">跳过估算</button>
        <button class="${book.checked?'':'solid'}" type="submit">${icon('check')}核对估算</button>
        ${book.checked?nextStep('build','查看搭建要求').replace('<button ','<button type="button" '):''}</div>
    </form>
    <details class="drill-method" ${book.checked?'open':''}><summary>${icon('help')}查看推导</summary>
      ${answers.map(({key,value})=>`<p><b>${estimateLabels[key]}</b>　${formulas[key]} ≈ <b>${pretty(value,4)} ${unitFor(key)}</b></p>`).join('')}
      <p>一天有 86,400 秒。1 MiB 等于 1,024 KiB。换算为链路的 Mbps 时，每秒 MiB 数乘以 8.388608。</p></details>
    <details class="drill-method" id="sizing-detail" ${book.sized?'open':''}>
      <summary>${icon('target')}专项估算 · ${bonus.title}（选做）</summary>
      <p id="sizing-prompt">${bonus.prompt} ${bonus.exact?'请填准确的整数。':'允许 ±5% 误差。'}</p>
      <form id="estimate-sizing">
        <label><input name="sizing" id="estimate-sizing-value" aria-label="${bonus.title}" aria-describedby="sizing-prompt" type="number" min="0"
          step="${bonus.exact?'1':'any'}" inputmode="${bonus.exact?'numeric':'decimal'}" placeholder="填入估算" value="${esc(book.answers.sizing)}">${bonus.unit}</label>
        <button type="submit">核对加练</button>
      </form>
      ${book.sized?`<div id="sizing-result" class="drill-callout" data-ok="${bonus.pass}" role="status">
        <h4>${bonus.pass?'估算合理':bonus.entered==null?'参考推导':bonus.entered>bonus.value?'估算偏高':'估算偏低'}</h4>
        <p>${bonus.formula} ≈ <b>${pretty(bonus.value,4)} ${bonus.unit}</b></p><p>${bonus.why}</p></div>`:''}
    </details>`;
}
function drillRules(q){
  return `<details class="drill-method"><summary>${icon('sliders')}验收口径与资源点算法</summary>
    <p>每种场景各测两次，随机种子 42 和 43。每秒固定请求总数，秒内时刻和处理时间随机。三组共六轮，各项都要过线。停流后最多再等待 5 秒，未完成也算入分母。</p>
    <p>入口成功率至少 ${q.success}%，成功请求的 P95 不高于 ${q.ms} ms，按时响应占全部输入至少 ${q.timely}%。整个输入窗口内的平均成功响应速率至少为输入速率的 97%。</p>
    <p>按笔核对指定的输出。允许的缓存命中算作对应查询完成。已报告完成却缺少输出或出现重复交付，均不通过。按时响应且按期完整交付的笔数至少占输入的 ${q.timely}%。${q.delivery?'后台从入口开始计时，交付 P95 不高于 '+q.delivery+' ms，最终交付率至少 '+q.success+'%，截止时不能有未确认任务。重试耗尽计入交付失败，占用 0.5% 的失败预算。':''}</p>
    <p>使用固定输入、故障和目标。按业务预设给本地耗时、波动、写入时间、常驻内存、CPU 需求和载荷设下限，链路延迟最低 0.4 ms。${q.hit!=null?'常态缓存命中上限为 '+q.hit+'%。':''}${q.id==='payment'?'账本刷盘至少 1 ms。':''}保留更大的开销、正常配额和额外错误率。普通「运行模拟」可自设故障，评审只复现题目指定的场景。</p>
    <h4>每千次合格交付的资源点</h4>
    <p>六轮资源点总和 × 1,000 ÷ 六轮按期完整交付总笔数。上限 ${q.cap}。这是透明的教学权重，可比较同一题的方案，不代表云价格。</p>
    <ul><li>每台独占或自建主机每秒计 1 + vCPU + 内存 MiB / 4,096 + 磁盘容量 / 500 + 磁盘带宽 / 250 + IOPS / 6,000 + 网卡 Mbps / 2,000 + 文件句柄上限 / 131,072。共享主机只计一次。</li>
    <li>每实例秒计 0.1 + 有效并发 / 50。每个组件每秒再加（等待队列上限 + 消息缓冲上限）/ 100,000。固定实例按观测时长计，动态实例按存活时长计。</li>
    <li>托管服务每实例秒加 1 + 键分区数 / 2（默认 1 个分区）。Lambda 和 Cloud Run 每实例秒加 1.25 ×（1 + vCPU + 内存 MiB / 4,096）。两者另按每千次到达各加 1。</li>
    <li>每条链路每秒加带宽 Mbps / 10,000，每传 1 GiB 加 1。停流后的实际排空时间也计费。</li></ul>
    <p>验收仅覆盖模型能观测的行为。数据正确性、去重实现、真实故障切换和运维复杂度需要另行验证。复盘中的自评独立记录。</p></details>`;
}
function buildView(q){
  const extra=[];
  if(['short','product','feed'].includes(q.id))extra.push('数据库按键读取时，写入和全表扫描均为 0%。本题的 SQLite 样本是内存表，不能充当持久库。');
  if(['chat','clicks'].includes(q.id))extra.push('持久库逐条写入，写入比例 100%。若用 MySQL 或 PostgreSQL，须同步提交。SQLite 样本为内存表，不作持久库。');
  if(q.hit!=null)extra.push('最多使用一层缓存，常态命中率按 '+q.hit+'% 封顶。');
  const stages=L.interviewStages(q);
  return `<div class="drill-flow"><span>${icon('globe')}${q.input}</span>${icon('arrow')}<b>你的设计</b>${icon('arrow')}<span>${icon('target')}${q.output}</span></div>
    <h3>需要交付什么</h3>
    <ul class="drill-list">${q.need.concat(extra).map(v=>'<li>'+v+'</li>').join('')}</ul>
    <h3>如何验收</h3>
    <div class="drill-stages">${stages.map(s=>`<div><small>${s.label} · ${s.seconds} 秒</small><strong>${pretty(s.rps)} <small>RPS</small></strong></div>`).join('')}</div>
    <p>${targetText(q)} 输入期间成功吞吐至少达到输入速率的 97%。</p>
    ${drillRules(q)}
    <details class="drill-method"><summary>${icon('cursor')}第一次使用画布</summary>
      <ol><li>带标签的组件已经放好。点组件库添加中间环节，拖动卡片调整位置。</li>
      <li>从输出圆点拖向下一张卡片，或选连线工具后依次点两个组件。点组件或连线调整参数，切换到「部署」分配主机。</li>
      <li>「运行模拟」试跑当前流量。「提交评审」按题设重测，从报告返回可疑参数。关闭导航中的提醒可自行排查。</li></ol>
    </details>
    <div class="drill-foot">${interview.template?'<button data-drill="resume">返回作答</button>':'<button class="plain" data-drill="reset">'+icon('undo')+'重置起始图</button>'}
      ${nextStep('canvas',interview.template?'查看副本':'进入画布')}</div>`;
}

const noteQuestions=p=>[
  ['api','接口与数据模型','请求和响应有哪些字段？数据按什么键读写？'],
  ['decision','技术选型与取舍','比较两个可行方案。为什么这样选？什么条件下你会换方案？'],
  ['measure','验证与改进','哪一轮最差？用两个数字说明限制在哪里，下一步只改一个什么参数？'],
  ['follow','面试官追问',p.follow]
];
const answerNames=['选型理由','故障边界','验证方法'];
function debriefView(q,book,p){
  return `<h3>用两分钟讲清楚你的方案</h3><p>先写下自己的回答，再展开面试官的观察要点。这里由你自评，文字内容不会被自动打分。</p>
    <div class="drill-notes">${noteQuestions(p).map(([key,title,hint])=>`<label><b>${title}</b><span>${esc(hint)}</span>
      <textarea rows="3" maxlength="2000" data-note="${key}" placeholder="写下你的思路…">${esc(book.notes[key])}</textarea></label>`).join('')}</div>
    <details class="drill-method"><summary>${icon('people')}对照面试官的观察要点 · <span id="self-count">${book.self.length} / 3</span></summary>
      <p>勾选自己已说明的内容。要试其他故障，可在画布设好参数后点「运行模拟」。正式评审只测试题目列出的扰动。</p>
      ${p.answer.map((v,i)=>`<label class="drill-self"><input type="checkbox" data-self-check="${i}" ${book.self.includes(i)?'checked':''}><span><b>${answerNames[i]}</b>　${esc(v)}</span></label>`).join('')}
      <h4>追问的一种回答</h4><p>${esc(p.reply)}</p>
      <h4>还有哪些选择</h4><p>${esc(p.alternative)}</p><p>追问和扩展方案可超出画布能力或本题限定的业务契约。</p>
    </details>
    <p>延伸阅读　${resourceLink(q.url,q.ref)}</p>
    <div class="drill-foot"><button data-drill="notes">${icon('download')}导出复盘</button>
      ${nextStep('reference','对照参考解')}</div>`;
}
function exportDrillNotes(){
  const q=task(),book=interview.book,p=prompts[q.id];
  const lines=['# '+q.title+' · 面试复盘','',p.pitch,'',p.scope,trafficText(q),targetText(q),'',...q.need,
    '','## 容量估算','',...L.estimateWorkload(q.id,book.answers).map(({key,value,entered})=>
      '- '+estimateLabels[key]+'　'+(entered==null?'未填':pretty(entered,4))+' / 参考 '+pretty(value,4)+' '+unitFor(key))];
  if(book.sized){
    const v=L.sizingExercise(q.id,book.answers.sizing);
    lines.push('','### 专项估算 · '+v.title,v.prompt,(v.entered??'未填')+' / 参考 '+pretty(v.value,4)+' '+v.unit,v.why);
  }
  if(!interview.template&&currentReview()){
    const r=interview.report,s=r.student;
    lines.push('','## 本次评审','',s?.pass?'通过验收':'待改进',...r.checks.filter(c=>!c.pass).map(v=>'- '+v.title+'　'+v.detail));
    if(s){
      lines.push('每千次合格交付 '+pretty(s.unit,3)+' 资源点，参考解 '+pretty(r.standard.unit,3)+'，上限 '+q.cap);
      for(const stage of s.stages)lines.push('','### '+stage.label,...stage.tests.map(t=>
        '- '+t.label+'　'+pretty(t.value,3)+' '+t.unit+'（目标 '+t.dir+' '+pretty(t.target,3)+'）'+(t.pass?'':'　待改进')));
    }
  }
  lines.push('','## 我的回答');
  for(const [key,title,hint] of noteQuestions(p))lines.push('','### '+title,'',hint,'',book.notes[key]||'（未作答）');
  lines.push('','## 自评','',...p.answer.map((v,i)=>'- ['+(book.self.includes(i)?'x':' ')+'] '+answerNames[i]+'　'+v),
    '','追问参考　'+p.reply,'',q.ref+'　'+q.url,'');
  download(lines.join('\n'),'text/markdown;charset=utf-8','-面试复盘.md');
}
function interviewScreen(step){
  if(!interview)return interviewLibrary();
  stopInterviewReview();
  if(step==='review'||step==='reference')return reviewScreen(step);
  const renderer={brief:briefView,estimate:estimateView,build:buildView,debrief:debriefView}[step];
  if(renderer)drillFrame(step,renderer(task(),interview.book,prompts[interview.id]));
}
function drillClick(e){
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const x=b.dataset,key=x.drill;
  if(key==='library')return interviewLibrary();
  if(x.task)return enterInterview(x.task);
  if(x.level!=null&&b.closest('.book-levels')){drillFilter=Number(x.level);return interviewLibrary(true);}
  if(!interview)return;
  const book=interview.book;
  if(x.ask){
    const k=x.ask,shown=b.getAttribute('aria-expanded')!=='true';
    b.setAttribute('aria-expanded',String(shown));
    b.querySelector('span').innerHTML=icon(shown?'minus':'plus');
    $('#reply-'+k).hidden=!shown;
    if(!book.asked.includes(k))book.asked.push(k);
    $('#ask-count').textContent='已确认 '+book.asked.length+' / 3';
    storeDrill();return;
  }
  if(x.round!=null)return changeReviewRound(Number(x.round));
  if(x.solution){
    interview.option=x.solution==='second';
    reviewScreen('reference');
    sheet.querySelector('[data-solution="'+x.solution+'"]').focus({preventScroll:true});
    return;
  }
  if(x.drillJump){
    closeSheet();
    const [scope,owner,field]=x.drillJump.split('/');
    if(scope==='part'&&(!field||field==='type')){
      openNode(owner);
      requestAnimationFrame(()=>{
        const target=fields.querySelector('[data-edit=type]')||fields.querySelector('button:not(:disabled),input');
        target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});
      });
    }
    else locateSetting(x.drillJump);
    return;
  }
  if(!key)return;
  switch(key){
    case 'exit':return leaveInterview();
    case 'canvas':closeSheet();return;
    case 'grade':return startReview(false);
    case 'retry-ref':return startReview(true);
    case 'copy':return openTemplate();
    case 'resume':return resumeAnswer();
    case 'notes':return exportDrillNotes();
    case 'cost':{
      const title=$('.drill-economy h3');
      title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'start'});return;
    }
    case 'apply-cut':return applyDrillCut();
    case 'best':
      if(!interview.template&&book.best){
        if(change(book.best.design,{selection:'src',pane:'node',fit:true})){
          changeSurface('map');toast('已恢复本题资源点最低的通过方案。可撤销。');
        }
      }
      return;
    case 'reset':
      if(interview.template)return;
      if(change(L.interviewDesign(interview.id),{selection:'src',pane:'node',fit:true})){
        changeSurface('map');toast('已恢复输入和交付点，可点撤销返回。估算与笔记已保留。');
      }
      return;
    default:interviewScreen(key);
  }
}
function initInterview(){
  document.addEventListener('click',drillClick);
  sheet.addEventListener('input',e=>{
    if(!interview||sheetKind!=='interview')return;
    const el=e.target,book=interview.book;
    if(el.dataset.note)book.notes[el.dataset.note]=el.value;
    else if(el.form?.id==='estimate-workload'){
      book.answers[el.name]=el.value.slice(0,32);book.checked=false;
      sheet.querySelectorAll('.estimate-mark').forEach(el=>el.remove());
    }else if(el.form?.id==='estimate-sizing'){
      book.answers.sizing=el.value.slice(0,32);book.sized=false;
      $('#sizing-result')?.remove();
    }else if(el.dataset.selfCheck!=null){
      book.self=Array.from(sheet.querySelectorAll('[data-self-check]:checked'),el=>Number(el.dataset.selfCheck));
      $('#self-count').textContent=book.self.length+' / 3';
    }else return;
    storeDrill();
  });
  sheet.addEventListener('submit',e=>{
    if(!interview||!['estimate-workload','estimate-sizing'].includes(e.target.id))return;
    e.preventDefault();
    const bonus=e.target.id==='estimate-sizing';
    interview.book[bonus?'sized':'checked']=true;
    storeDrill();interviewScreen('estimate');
    const submit=$('#'+e.target.id+' button[type=submit]');
    submit.focus({preventScroll:true});submit.scrollIntoView({block:'nearest'});
    if(bonus)$('#sizing-result').scrollIntoView({block:'nearest'});
  });
  const id=new URLSearchParams(location.search).get('interview');
  if(!id||preview||techPair?.exercise)return false;
  if(L.own(L.interviews,id)){enterInterview(id);return true;}
  if(id==='library')interviewLibrary();
  return false;
}

// Both the reference and the learner run through the same worker. The
// numeric checks, saved learning history and oral self-assessment stay distinct.
const currentReview=()=>interview?.report&&interview.last===JSON.stringify(design);
const referenceDesign=other=>other?L.interviewAlternative(interview.id):L.interviewDesign(interview.id,true);
const activeStandard=()=>interview.template&&interview.copyOption?interview.alternative:interview.standard;
function startReview(reference){
  stopInterviewReview();stopPlay();
  const session=interview,job={},step=reference?'reference':'review';
  reviewJob=job;
  const status=reference?'正在验证参考方案':'正在验收当前设计';
  drillFrame(step,`<div class="drill-running" role="status">${icon('gauge')}<h3>${status}</h3>
    <p id="review-status">检查端点、路径和业务要求…</p>
    <progress aria-label="${status}"></progress>
    <button data-drill="canvas">停止并回到画布</button></div>`);
  const waiting=()=>reviewJob===job&&session===interview&&sheet.open&&sheetKind==='interview';
  runJob('interview',{id:session.id,reference},r=>{
    if(!waiting())return;
    reviewJob=null;
    session.standard=r.standard;session.alternative=r.alternative;
    if(!reference){
      session.report=r;session.last=JSON.stringify(design);
      const bad=r.student?.stages.findIndex(s=>!s.pass);
      session.stage=bad>=0?bad:1;
      if(!session.template){
        const b=session.book;
        b.attempts++;
        if(r.student?.pass){
          b.passed=true;
          if(!b.best||b.best.unit>r.student.unit)b.best={unit:r.student.unit,design:clone(design)};
        }
        storeDrill();
      }
    }
    reviewScreen(step);
  },message=>{
    if(!waiting())return;
    reviewJob=null;
    drillFrame(step,`<div class="drill-callout" data-ok="false"><h3>本轮没有得出结果</h3><p>${esc(message)}</p></div>
      <div class="drill-foot"><button data-drill="canvas">回到画布</button>${nextStep(reference?'retry-ref':'grade','重试')}</div>`);
  },info=>{
    if(!waiting())return;
    const part={student:'你的设计',standard:'参考解 A',alternative:'参考解 B',reduce:'复测减配方案'}[info.kind];
    $('#review-status').textContent=part+' · '+info.label+(info.seed?' · 种子 '+info.seed:'');
  });
}
function applyDrillCut(){
  const step=interview.report?.reduction?.step;
  if(!step||!currentReview())return interviewScreen('review');
  const next=L.applyReduction(design,step);
  if(change(next,{selection:step.scope==='host'?selected:step.owner,pane:'node'})){
    changeSurface(step.scope==='host'?'deploy':'map');
    toast('已应用一处修改，可撤销。再次提交可查看完整报告。');
  }
}
function reviewScreen(step){
  const ref=step==='reference';
  if(ref&&!interview.standard)return startReview(true);
  const ready=currentReview();
  interview.page=step;
  let body;
  if(ref)body=referenceView(task(),interview.option?interview.alternative:interview.standard);
  else if(ready)body=reportView(task(),interview.report);
  else body=`<div class="drill-pitch"><span class="emblem blue">${icon('receipt')}</span>
      <div><h3>${interview.report?'设计已修改，请重新提交':'准备好接受评审了吗？'}</h3>
      <p>先验证业务要求，再把你的设计和参考方案放在相同的三组场景中，各跑两次。最后检查资源预算，并尝试降低配置。</p></div></div>
      ${progressView(task())}${drillRules(task())}
      <div class="drill-foot"><button data-drill="canvas">继续搭建</button>${nextStep('grade','提交评审')}</div>`;
  drillFrame(step,body);
}
function changeReviewRound(i){
  if(![0,1,2].includes(i))return;
  interview.stage=i;
  const ref=interview.page==='reference';
  const d=ref?referenceDesign(interview.option):design;
  const r=ref?(interview.option?interview.alternative:interview.standard):interview.report.student;
  $('#review-round').innerHTML=roundBody(d,r.stages[i],ref?null:activeStandard().stages[i]);
  sheet.querySelectorAll('[data-round]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.round)===i)));
}
const reviewMark=(ok,label)=>`<span class="drill-status" data-ok="${ok}">${icon(ok?'check':'warning')}${label|| (ok?'通过':'待改进')}</span>`;
function drillJump(owner,label,key='',scope='part'){
  return owner?`<button class="plain drill-jump" data-drill-jump="${esc([scope,owner,key].join('/'))}">${esc(label)}${icon('next')}</button>`:'';
}
function reviewReasons(rows){
  return rows.map(c=>`<div class="review-reason" data-ok="${c.pass}">
    <div>${reviewMark(c.pass,(c.pass?'':'未满足 · ')+esc(c.title))}${!c.pass?drillJump(c.owner,'定位',c.field,c.scope):''}</div>
    ${c.pass?'':'<p>'+esc(c.detail)+'</p>'}</div>`).join('');
}
function progressView(q){
  if(interview.template)return '<p>正在试用参考副本。这次评审不会写入你的通过记录。</p>';
  const b=interview.book,correct=b.checked?L.estimateWorkload(q.id,b.answers).filter(v=>v.pass).length:0;
  const missing=asks.filter(([key])=>!b.asked.includes(key));
  const todo=missing.length?'再问清'+({scope:'业务范围',traffic:'流量规模',goals:'验收目标'}[missing[0][0]]):
    correct<3?'复查容量估算':b.self.length<3?'补充选型理由和验证方法':'查看复盘';
  return `<div class="drill-progress">
    <span>已提问 ${b.asked.length}/3　核对估算 ${correct}/3　口述自评 ${b.self.length}/3</span>
    <button class="plain drill-jump" data-drill="${missing.length?'brief':correct<3?'estimate':'debrief'}">${todo}${icon('next')}</button></div>`;
}
function reportView(q,r){
  const s=r.student,book=interview.book,missing=r.checks.filter(v=>!v.pass);
  const title=s?.pass?'通过验收':!s?missing.length?'先补齐业务路径':'本次测试未完成':!s.performance?'运行指标未达标':'性能通过，资源超出预算';
  const wins=s?.stages.flatMap(stage=>stage.runs).filter(v=>v.pass).length||0;
  const top=`<section id="review-result" class="drill-verdict" data-ok="${!!s?.pass}">
    <div>${icon(s?.pass?'check':'target')}<h3>${title}</h3><small>${interview.template?'参考副本':'第 '+book.attempts+' 次提交'}</small></div>
    <div class="drill-verdict-grid">
      <div><small>已检查的业务条件</small><strong>${r.checks.length-missing.length} / ${r.checks.length}</strong></div>
      <div><small>模拟通过</small><strong>${s?wins+' / 6':'未判定'}</strong></div>
      <div><small>资源点 / 千次 · 上限 ${q.cap}</small><strong>${s?pretty(s.unit,2):'未判定'}</strong></div>
    </div>
    ${s?.performance?`<button class="plain drill-jump" data-drill="cost">${r.reduction?.step?'有一处减配已通过六轮复测':'比较资源开销与两种参考解'}${icon('next')}</button>`:''}</section>`;
  const checks=`${reviewReasons(missing)}
    ${r.error?'<p class="drill-callout" data-ok="false">'+esc(r.error)+'</p>':''}
    <details class="drill-method"><summary>已满足的业务条件 · ${r.checks.length-missing.length}</summary>${reviewReasons(r.checks.filter(v=>v.pass))}</details>`;
  const content=s?`${roundsView(design,s,activeStandard())}
    ${costView(q,s,activeStandard(),r.reduction)}
    ${compareSolutions(q,s)}
    ${s.normalized.length?`<details class="drill-method"><summary>本轮有 ${s.normalized.length} 项按题设校正</summary>
      <p>${esc(s.normalized.join('、'))}</p></details>`:''}`:'<p>先修复以上问题，再提交到三组场景。当前结果不计作性能分数。</p>';
  const saved=book.best&&!interview.template?`<div class="drill-progress"><span>历史通过方案最低 ${pretty(book.best.unit,2)} 点 / 千次</span>
    <button class="plain drill-jump" data-drill="best">恢复方案${icon('undo')}</button></div>`:'';
  return `${top}${checks}${content}${saved}${drillRules(q)}
    <h3>面试过程 · 单独练习</h3>${progressView(q)}
    <div class="drill-foot"><button class="plain" data-drill="reference">${icon('book')}参考解</button>
      <button data-drill="debrief">做复盘</button>${nextStep('canvas',s?.pass?'继续优化':'回去修改')}</div>`;
}

function roundsView(d,summary,other){
  return `<section class="drill-rounds"><div class="drill-line"><h3>场景对照</h3><small>每项取两轮中较差的值</small></div>
    <div role="group" aria-label="验收场景" class="drill-stages">${summary.stages.map((s,i)=>`<button class="plain" data-round="${i}" aria-pressed="${interview.stage===i}">
      <b>${s.label}</b><small>${pretty(s.rps)} RPS · ${s.seconds} 秒</small>${reviewMark(s.pass)}</button>`).join('')}</div>
    <div id="review-round" aria-live="polite">${roundBody(d,summary.stages[interview.stage],other?.stages[interview.stage])}</div>
    </section>`;
}
function metricValue(t){
  if(t.value==null)return '无样本';
  // Preserve an actual threshold miss when rounding to two decimals.
  return pretty(t.value,!t.pass&&Math.abs(t.value-t.target)<.01?6:2);
}
function roundBody(d,stage,other){
  const q=task(),tests=stage.tests;
  const bad=tests.find(t=>!t.pass),row=stage.runs.find(r=>!r.pass);
  const label=id=>d.nodes.find(n=>n.id===id)?.name||'';
  const columns=other?'<th>你的结果</th><th>参考解</th>':'<th>参考解</th>';
  const detail=stage.key==='shock'?q.change:stage.key==='base'?'按日均速率稳定输入，检查日常负载。':'整段持续输入高峰流量，检查排队是否累积。';
  const rows=tests.map((t,i)=>`<tr data-ok="${t.pass}">
    <th scope="row">${t.label}<small> ${t.unit}</small></th>
    <td>${t.dir} ${pretty(t.target,3)}</td><td><b>${icon(t.pass?'check':'warning')}${metricValue(t)}</b></td>
    ${other?'<td>'+metricValue(other.tests[i])+'</td>':''}</tr>`).join('');
  let advice='';
  if(other&&bad&&row){
    const focus=row.cause.focus,cap=row.bound,w=row.wait;
    const act=focus?drillJump(focus.owner,'查看相关设置',focus.key,focus.scope):'';
    const location=cap&&cap.id!==focus?.owner?drillJump(cap.id,'查看容量限制'):'';
    advice=`<div class="drill-callout" data-ok="false"><h4>${esc(row.cause.title)}</h4>
      <p>${esc(row.cause.evidence)} ${esc(row.cause.detail)}</p>
      ${w?.ms>.01?'<p>'+esc(label(w.id))+' 平均等待最长，为 '+pretty(w.ms,2)+' ms。'+(row.failure?esc(label(row.failure.id))+' 丢弃 '+pretty(row.failure.count)+' 次调用。':'')+'</p>':''}
      ${cap?.cap!=null&&Number.isFinite(cap.cap)?'<p>静态估计中，'+esc(cap.label)+' 的'+esc(cap.kind)+'限制了入口速率，约 '+pretty(cap.cap)+' RPS。故障和随机排队会改变实际结果。</p>':''}
      <div class="drill-line"><small>诊断样本 · 种子 ${row.seed}</small>${act}${location}</div></div>`;
  }
  const runs=stage.runs.map(r=>{
    const measures=r.tests.map(t=>[t.label,t.dir+' '+pretty(t.target,3)+' '+t.unit,metricValue(t),reviewMark(t.pass)]);
    const calls=r.visited.map(v=>[esc(label(v.id)),pretty(v.arrived),pretty(v.served),pretty(v.fail),pretty(v.hits),pretty(v.wait,2),pretty(v.buffer),pretty(v.peak)]);
    return `<details class="drill-method raw-round"><summary>第 ${stage.runs.indexOf(r)+1} 轮 · 种子 ${r.seed} · 合格 ${pretty(r.useful)} / ${pretty(r.sent)} 笔</summary>
       <p>输入 ${pretty(r.sent)}，明确失败 ${pretty(r.failed)}，入口未完成 ${pretty(r.open)}，完整交付 ${pretty(r.complete)}，按期完整交付 ${pretty(r.useful)}。观测 ${pretty(r.observed/1000,3)} 秒。</p>
       ${q.delivery?`<p>已入队 ${pretty(r.published)}，已确认 ${pretty(r.acked)}，重试耗尽 ${pretty(r.exhausted)}，未确认 ${pretty(r.pending)}。队列各自峰值之和 ${pretty(r.backlog)}。</p>`:''}
       ${table(['指标','目标','结果','判定'],measures)}
       <h4>调用明细</h4><p>调用次数包含分支与重试。等待为单次平均值，积压和在线实例取峰值。</p>
       ${table(['组件','到达','处理','丢弃','命中','等待 ms','积压','在线'],calls)}
       </details>`;
  }).join('');
  return `<p>${detail}</p>${advice}<div class="drill-metrics"><table>
    <thead><tr><th>指标</th><th>目标</th>${columns}</tr></thead><tbody>${rows}</tbody>
    </table></div>${runs}`;
}
const expenseTypes={machines:'主机',cloud:'弹性托管',managed:'托管组件',slots:'并发与队列',links:'链路'};
function costView(q,s,ref,cut){
  const primary=s.peak,other=ref?.peak;
  const percentDiff=s.unit==null||!ref?null:100*(s.unit/ref.unit-1);
  const delta=percentDiff==null?'':Math.abs(percentDiff)<.05?'与参考解相近':'比参考解'+(percentDiff>0?'多 ':'少 ')+pretty(Math.abs(percentDiff))+'%';
  const compare=ref?(interview.template?'当前副本':'你的设计'):'参考解';
  const expense=Object.entries(expenseTypes).map(([k,label])=>{
    const per=r=>pretty(r.useful?1000*r.totals[k]/r.useful:null,3);
    return '<tr><th scope="row">'+label+'</th><td>'+per(s)+'</td>'+(ref?'<td>'+per(ref)+'</td>':'')+'</tr>';
  });
  let suggestion='';
  if(ref&&cut?.step){
    const t=cut.step;
    suggestion=`<div class="drill-callout" data-ok="true"><h4>实测可节省 ${pretty(100*(1-cut.unit/s.unit))}%</h4>
      <p>把「${esc(t.name)}」的${t.label}从 ${t.before} 调到 ${t.value}。重测六轮，性能仍达标，每千次资源点降为 ${pretty(cut.unit,2)}。${cut.pass?'满足预算。':'仍超预算，需要继续调整。'}</p>
      <p>高峰入口 P95　${pretty(s.stages[1].tests[0].value,2)} → ${pretty(cut.peak,2)} ms。扰动时　${pretty(s.stages[2].tests[0].value,2)} → ${pretty(cut.shock,2)} ms。</p>
      <button data-drill="apply-cut">${icon('sliders')}应用这处修改</button></div>`;
  }else if(ref&&s.performance){
    suggestion=`<p>${cut?.tested?'复测了 '+cut.tested+' 种单项减配，暂未找到还能通过性能要求并节省超过 0.5% 的方案。':'没有可安全复测的单项减配。'}这无法证明全局最优。${s.economical?'可以尝试调整部署方式。':'先比较下表中差距最大的资源项，再检查闲置主机或多余链路。'}</p>`;
  }else if(ref)suggestion='<p>先让所有场景的交付达标。失败会减少合格笔数，单次资源开销也会变高。</p>';
  const largest=primary.top;
  return `<section class="drill-economy"><div class="drill-line"><h3>资源效率</h3>${reviewMark(s.economical,s.economical?'预算内':s.unit==null?'无合格交付':'超出预算')}</div>
    <div class="drill-cost">
      <div><small>${compare} · 资源点 / 千次</small><strong>${pretty(s.unit,2)}</strong></div>
      ${ref?'<div><small>参考解</small><strong>'+pretty(ref.unit,2)+'</strong></div>':''}
      <div><small>题设上限</small><strong>${q.cap}</strong></div>
    </div>
    <p>六轮合计 ${pretty(s.total,2)} 点，按期完整交付 ${pretty(s.useful)} 笔。${delta?delta+'。':''}</p>
    ${suggestion}
    <details class="drill-method" ${!s.economical?'open':''}><summary>按资源拆分 · 每千次合格交付</summary>
      <div class="drill-metrics"><table><thead><tr><th>资源</th><th>${compare}</th>${ref?'<th>参考解</th>':''}</tr></thead><tbody>${expense.join('')}</tbody></table></div>
      <p>高峰首轮的独占和自建主机共 ${primary.hosts} 台，${pretty(primary.cores)} vCPU，${pretty(primary.ram)} MiB。${other?'参考解 '+other.hosts+' 台，'+pretty(other.cores)+' vCPU，'+pretty(other.ram)+' MiB。':''}托管资源单独计量。</p>
      ${largest?`<p>高峰首轮开销最大的主机或托管项为「${esc(largest.name)}」，${pretty(largest.value,2)} 点。
      ${ref&&largest.id?drillJump(largest.id,'查看设置',largest.kind==='host'?'cores':'',largest.kind==='host'?'host':'part'):''}</p>`:''}
    </details>
    <p>只尝试最多三种单项减配。可靠性余量、真实账单和交付质量仍需结合业务判断。</p></section>`;
}

function compareSolutions(q,s){
  const series=[];
  const add=(label,r)=>{
    const tail=i=>q.delivery?r.stages[i].tests.find(v=>v.label==='交付 P95').value:r.stages[i].tests[0].value;
    series.push({label,unit:r.unit,pass:r.pass,peak:tail(1),shock:tail(2)});
  };
  if(s)add(interview.template?'当前副本':'你的设计',s);
  add('A · '+q.primary,interview.standard);add('B · '+q.second,interview.alternative);
  const passed=series.filter(v=>v.pass);
  const least=Math.min(...passed.map(v=>v.unit));
  const cheapest=passed.filter(v=>Math.abs(v.unit-least)<.005);
  const labels=cheapest.map(v=>v.label).join('、');
  const tableRows=series.map(o=>`<tr><th scope="row">${o.label}${!o.pass?'<small> · 未通过</small>':''}</th>
      <td>${pretty(o.peak,2)}</td><td>${pretty(o.shock,2)}</td><td>${cheapest.includes(o)?'<strong>'+pretty(o.unit,2)+'</strong>':pretty(o.unit,2)}</td></tr>`);
  const better=s?.pass&&passed.find(v=>v.unit<s.unit*.995&&v.peak<=series[0].peak&&v.shock<=series[0].shock);
  const note=better?better.label+' 消耗更少，高峰与扰动两项 P95 也都没有变大。可对照组件和部署，再试改一个参数。':
    labels?'在下表通过验收的方案里，'+labels+' 的单位资源开销最低。':'暂无可比的通过方案。';
  return `<div class="drill-line"><h3>同题方案对照</h3><small>${q.delivery?'后台交付':'入口响应'} P95 · 毫秒</small></div>
    <div class="drill-metrics solution-cost"><table><thead><tr><th>方案</th><th>高峰</th><th>扰动</th><th>点 / 千次</th></tr></thead>
    <tbody>${tableRows.join('')}</tbody></table></div>
    <p>${note}</p>${s||!interview.option?'<p>'+q.discussion+'</p>':''}
    ${s?'<button class="plain drill-jump" data-drill="reference">打开两种架构与配置'+icon('next')+'</button>':''}`;
}
function referenceView(q,r){
  const d=referenceDesign(interview.option),{order,out}=L.graph(d);
  const columns=[],depth=new Map([['src',0]]);
  for(const n of order){
    const pos=depth.get(n.id);
    (columns[pos]??=[]).push(n);
    for(const e of out.get(n.id))depth.set(e.to,Math.max(pos+1,depth.get(e.to)||0));
  }
  const diagram=columns.map(col=>`<div class="drill-layer">${col.map(n=>{
    const calls=d.edges.find(e=>e.to===n.id)?.calls||1;
    const policy=n.type==='lb'&&L.tune(n).balance==='least'?'最少在途请求，跳过不可用后端':L.policies[n.p.policy];
    const branch=out.get(n.id).length>1?' · '+policy:'';
    const extra=(n.p.copies>1?' × '+n.p.copies:'')+(calls>1?' · 调用 '+calls+' 次':'')+branch;
    return `<div>${emblem(n.type)}<div><b>${esc(n.name)}</b><small>${esc(L.catalog[n.type].title+extra)}</small></div></div>`;
  }).join('')}</div>`).join(icon('arrow'));
  const plan=L.analyze(d).plan;
  const rows=order.filter(n=>n.id!=='src').map(n=>{
    const c=plan.nodes.get(n.id),p=n.p;
    const note=p.job?L.jobs[p.job][0]:L.familyOf(n)==='cache'?'命中 '+p.hit+'%':L.isBroker(n)?'消费者 '+p.consumers:
      L.familyOf(n)==='db'?p.write?'逐条写入':'按键读':p.keep?'保留 '+p.keep+'%':L.familyOf(n)==='store'?c.t.action==='put'?'写入':'读取':'请求处理';
    return [esc(n.name),esc(note),pretty(c.initial),pretty(c.lanes),c.managed?'托管':'每实例独占'];
  });
  return `<section class="drill-model">
    <div class="drill-line"><div class="drill-choices" role="group" aria-label="参考解">
      <button data-solution="primary" class="plain" aria-pressed="${!interview.option}">A · ${q.primary}</button>
      <button data-solution="second" class="plain" aria-pressed="${!!interview.option}">B · ${q.second}</button>
    </div>${reviewMark(r.pass,r.pass?'六轮通过 · 预算内':'待复核')}</div>
    <div class="drill-map">${diagram}</div>
    <p>${interview.option?q.discussion:q.choice}</p>
    <details class="drill-method"><summary>组件与并发配置</summary>
      ${table(['组件','业务','实例','有效并发 / 实例','部署'],rows)}
      <p>查看或试改全部参数，请打开独立参考副本。切回作答时副本中的修改会丢弃。</p></details>
    <div class="drill-foot"><button class="plain" data-drill="${interview.template?'resume':'canvas'}">返回作答</button>
      <button class="solid" data-drill="copy">${icon('copy')}${interview.template?'重新载入参考副本':'试用参考副本'}</button></div>
    ${compareSolutions(q,null)}
    <div class="drill-callout"><h4>建议做一次对照</h4><p>${q.watch}</p></div>
    <p>这是通过本题约束的一种配置。可以用不同产品或拓扑通过，也可能再降低成本。</p>
    ${roundsView(d,r)}${costView(q,r)}
    <h3>工程背景</h3><p>${resourceLink(q.url,q.ref)}。案例提供设计背景，本练习的参数、限额和测试结果仅适用于模拟器。</p>
    ${methodSources()}${drillRules(q)}
    <div class="drill-foot">${nextStep('debrief','复盘选择与追问')}</div>
    </section>`;
}

function updateExercise() {
  const pane=$('#case-bar');
  pane.hidden=!exercise;
  studio.classList.toggle('has-case',!!exercise);
  if(!exercise)return;
  const focus=getNode(exercise.target)?.p||getEdge(exercise.target);
  const changed=focus&&Object.entries(exercise.overrides).every(([k,v])=>focus[k]===v);
  const code=String(caseId).padStart(2,'0');
  pane.innerHTML=`<a title="回到原文和案例" href="system-design-research.html#case-${code}">实验 ${code}</a>
    <span>${esc(studyCases[caseId-1].question)}</span>
    <button id="case-run" data-action="${changed?'reset-case':'run-case'}" ${!changed&&!result?'disabled':''}>${icon(changed?'undo':'compare')}${changed?'还原示例':exercise.action}</button>`;
}
function compareExercise() {
  if(!exercise||!result)return;
  try {
    const next=L.variant(design,exercise);
    captureBaseline();
    change(next,{selection:exercise.target,pane:'node'});
    toast('已保留修改前的基线，结果区会显示差异。');
  } catch(e) {toast(e.message,true);}
}
function lesson() {
  if(interview){interviewScreen('build');return;}
  changeSurface('map');
  const example=L.example('shop');
  setProject(example);choose('n4',!narrow.matches);
  baseline=null;showNotice('正在保存商品查询基线…');
  runJob('simulate',{},data=>{
    result=data;$('#notice').hidden=true;$('#readout').hidden=false;
    $('#report').disabled=$('#baseline').disabled=false;
    $('#trace-open').disabled=false;
    captureBaseline();showFrame(null);
    toast('基线已固定。将 MySQL 的全表扫描改为 1%，观察差值。');
  },e=>showNotice(e,true));
}
function chooseFlow() {changeSurface('map');tab='flow';renderFields(true);showPanel('inspector');}
function action(key) {
  const n=getNode(selected),edge=getEdge(selected);
  switch(key) {
    case 'palette':case 'inspector':togglePanel(key);break;
    case 'examples':interview?interviewLibrary():showProjects();break;
    case 'run-case':compareExercise();break;
    case 'reset-case':
      if(exercise) {baseline=null;change(exercise.design,{selection:exercise.target,pane:'node',fit:true});}
      break;
    case 'clear-filter':$('#filter').value='';drawPalette();break;
    case 'first':addComponent('http');break;
    case 'help':showHelp();break;
    case 'link':hidePanels();setMode('connect',selected);break;
    case 'cancel-wire':setMode('select');break;
    case 'duplicate':if(n)addComponent(n.type,null,n);break;
    case 'remove':removeSelected();break;
    case 'rename':showRename(false);break;
    case 'rename-project':showRename(true);break;
    case 'report':showReport();break;
    case 'trace':showTrace();break;
    case 'capacity':showCapacity();break;
    case 'trials':showTrials();break;
    case 'replay':replay();break;
    case 'csv':exportMetrics();break;
    case 'export':exportProject();break;
    case 'import':closeSheet();$('#import-file').click();break;
    case 'save-preview':closeSheet();savePreview();break;
    case 'trace-load':$('#trace-file').click();break;
    case 'trace-apply':parseTrace($('#trace').value);break;
    case 'lesson':lesson();break;
    case 'break':edit(d=>Object.assign(d.nodes.find(node=>node.id===selected).p,
      {fault:'all',at:Math.floor(d.flow.seconds/3),down:5}));break;
    case 'repair':setValue(n.id,'fault','off');break;
    case 'earlier':
      if(edge)edit(d=>{
        const ids=outEdges(edge.from).map(e=>e.id),prev=ids[ids.indexOf(edge.id)-1];
        if(!prev)return;
        const i=d.edges.findIndex(e=>e.id===edge.id),j=d.edges.findIndex(e=>e.id===prev);
        [d.edges[i],d.edges[j]]=[d.edges[j],d.edges[i]];
      });
      break;
    case 'compare':if(baseline)showComparison();else{closeSheet();captureBaseline();}break;
    case 'capture':closeSheet();captureBaseline();break;
    case 'restore':setProject(clone(baseline.design),true);break;
    case 'clear-base':baseline=null;closeSheet();renderMetrics();renderChart();refreshSurface();break;
    case 'arrange':closeSheet();autoLayout();break;
    case 'undo':case 'redo':closeSheet();travel(key==='undo');break;
    case 'theme':{
      const buttons=all('.theme-picker button');
      const idx=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      buttons[(idx+1)%buttons.length]?.click();showMore();break;
    }
  }
}
function shortcuts(e) {
  if(e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey) {
    if(k==='z'||k==='y'){e.preventDefault();travel(k==='z'&&!e.shiftKey);}
    if(k==='s'){e.preventDefault();exportProject();}
    if(surface==='map'&&k==='d'&&getNode(selected)){e.preventDefault();action('duplicate');}
    return;
  }
  if(e.altKey||surface!=='map')return;
  if(k==='escape') {
    if(cursor!==null)stopPlay();
    if(studio.classList.contains('wide'))$('#expand').click();
    hidePanels();setMode('select');
  }
  if(k==='?'||k==='？')showHelp();
  if(k==='delete'||k==='backspace'){e.preventDefault();removeSelected();}
  if(k==='f')fitView();
  if(k==='c')setMode('connect');
  if(k==='v')setMode('select');
  if(k==='h')setMode('hand');
  if(k===' '&&!e.target.closest('button,summary,a')){e.preventDefault();spaceHeld=true;}
}
function initApp() {
  syncIcons();initHints();initPalette();initFields();initCanvas();initMonitor();
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    const {action:key,example,tab:pane,pick,flowMode}=button.dataset;
    if(key)action(key);
    if(example)setProject(L.example(example));
    if(pane){tab=pane;renderFields(true);}
    if(pick)openNode(pick);
    if(flowMode)setValue('flow','mode',flowMode);
  });
  document.addEventListener('keydown',shortcuts);
  document.addEventListener('keyup',e=>{if(e.key===' ')spaceHeld=false;});
  addEventListener('blur',()=>spaceHeld=false);
  $('#templates').onclick=()=>interview?interviewLibrary():showProjects();
  $('#more').onclick=showMore;
  $('#help').onclick=$('#canvas-help').onclick=showHelp;
  $('#import').onclick=()=>action('import');
  $('#import-file').onchange=e=>{const file=e.target.files[0];e.target.value='';importProject(file);};
  $('#export').onclick=exportProject;
  $('#capacity').onclick=showCapacity;
  $('#traffic').onclick=chooseFlow;
  $('#undo').onclick=()=>travel(true);$('#redo').onclick=()=>travel(false);
  $('#close-sheet').onclick=closeSheet;sheet.onclose=closeTask;
  sheet.addEventListener('click',e=>{
    const b=sheet.getBoundingClientRect();
    if(e.target===sheet&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closeSheet();
  });
  $('#veil').onclick=hidePanels;
  updateTop();save();drawCanvas();fitView();renderFields();updateHintCount();initViews();
  if(storageError)toast('无法读取本机草稿。请导出 JSON 保留设计。',true);
  else if(preview&&narrow.matches)toast('当前为示例副本。点右上角「···」可保存为草稿。');
  // An explicitly linked trial owns the worker until its sheet closes.
  if(!initInterview()&&!techPair?.exercise)runSimulation();
}
initApp();

})();

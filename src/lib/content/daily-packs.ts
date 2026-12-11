export interface HookAnalysis {
  hookType: string;
  hookLine: string;
  whyItWorks: string;
}

export interface PublishPostItem {
  id: string;
  orderLabel: string;
  isBackup?: boolean;
  category: '趣味科普' | '技术避坑' | '技术科普' | '实操应用' | '个人思考' | '开放讨论';
  title: string;
  coreTopic: string;
  recommendedTime: string;
  tonightTime: string;
  hookAnalysis: HookAnalysis;
  imageUrl?: string;
  imageNote: string;
  imagePrompt?: string;
  fullText: string;
  shortText: string;
  firstComment: string;
  engagementTips: string[];
}

export interface InteractionBucket {
  topic: string;
  targetCount: number;
  howToFind: string;
  replyAngle: string;
}

export interface FourteenDayTopic {
  day: number;
  ratioGroup: 'AI 原理 (40%)' | '工具实操 (30%)' | '个人成长 (20%)' | '项目商业 (10%)';
  theme: string;
  keywords: string;
}

export interface DailyContentPack {
  date: string;
  theme: string;
  authorHandle: string;
  posts: PublishPostItem[];
  interactionBuckets: InteractionBucket[];
  fourteenDayPlan: FourteenDayTopic[];
}

export const TODAY_CONTENT_PACK: DailyContentPack = {
  date: '2026-12-11',
  theme: '《AI 到底是如何理解我们说的话的？》',
  authorHandle: '@kiYuanly',
  posts: [
    {
      id: 'post-01',
      orderLabel: '主帖 01（已发基准）',
      category: '趣味科普',
      title: 'AI 为什么能找到意思相近的内容？',
      coreTopic: 'Embedding 向量嵌入 · 语义相似度',
      recommendedTime: '09:30 – 10:00（早间通勤/开工）',
      tonightTime: '已发布（作为今日 A/B 对照基准）',
      hookAnalysis: {
        hookType: '反常识现象钩子',
        hookLine: '你搜“手机卡顿”，AI 却把“设备运行慢”捞出来了——字面一个字不重合，它怎么猜到的？',
        whyItWorks: '用每个人都见过的搜索现象切入，先制造好奇缺口，再靠配图里的语义空间坐标一秒给答案。'
      },
      imageUrl: '/content/2026-12-11/01-embedding.jpg',
      imageNote: '已生成统一风格配图（含 @kiYuanly 水印），展示文本转向量坐标与二维语义空间',
      imagePrompt:
        '4:3 横版极简扁平 AI 科普信息图，浅米白背景（#F9F9F6），深蓝（#1E3A5F）与深灰（#334155）文字，低饱和蓝绿（#3B8D99）强调色。展示“手机卡顿 / 设备运行慢 / 今天吃火锅”映射为数字坐标及二维语义空间聚合对比，底部对比关键词搜索与向量搜索，右下角 @kiYuanly 水印。',
      fullText: `你搜“手机卡顿”，AI 却把“设备运行慢”捞出来了——字面一个字不重合，它怎么猜到的？

今天重新啃了一遍 Embedding，才把这件事用人话想明白：
它压根不是在逐字比对，而是给每句话算了一组“地图坐标”。

意思越像的话，在这张语义地图里离得越近；“今天吃火锅”这种不搭边的话，直接被甩到十万八千里外。

以前觉得知识库、语义搜索、文档去重很玄乎，拆开看底层其实就这一件事：把“意思”变成可算的距离。

具体坐标怎么聚在一起的，我画在下面这张图里了👇`,
      shortText: `搜“手机卡顿”，结果跳出“设备运行慢”——一个字不重合，AI 怎么知道它俩是一回事？

今天学 Embedding 突然通了：它不是背词典，而是把每句话变成“语义地图”里的坐标。意思越近，距离越近。

这就是知识库、语义搜索、查重能跑起来的底层逻辑。看图 10 秒就能懂👇`,
      firstComment:
        '顺手补一个我学习时的易混点：真实模型里的向量不是图里画的 2 维，而是几百到上千维，二维图只是方便人眼理解“距离”这个概念。',
      engagementTips: [
        '这篇已发，可作为对照基准，拿今晚优化后的第 02 篇对比前 1 小时曝光与互动率。',
        '若有人问多义词（如“苹果”指水果还是手机），自然引出第 03 篇的上下文与 Attention。'
      ]
    },
    {
      id: 'post-02',
      orderLabel: '主帖 02（今晚主力）',
      category: '技术避坑',
      title: '为什么知识库找到了相关资料，AI 还是会答错？',
      coreTopic: '语义相似度 ≠ 答案正确 · RAG 混合检索与重排',
      recommendedTime: '12:15 – 12:45（午休高峰）',
      tonightTime: '今晚 21:00 – 21:30（优先测真人吐槽风）',
      hookAnalysis: {
        hookType: '甩锅反转 + 真实痛点钩子',
        hookLine: '很多人搭完知识库发现 AI 还是瞎答，第一反应是模型太笨。其实大概率根本不是模型的锅。',
        whyItWorks: '先替读者说出最常见误判（怪模型笨），紧接着一句反转制造信息差，再用“手机 256G 去年首发价”这种一眼懂的翻车案例让人秒共鸣，并引导看图里的 4 步优化链路。'
      },
      imageUrl: '/content/2026-12-11/02-rag-pitfall.jpg',
      imageNote: '图文互补：正文只讲翻车痛点，配图完整呈现 4 步 RAG 优化流程（含 @kiYuanly 水印）',
      imagePrompt:
        '4:3 横版极简扁平 AI 科普信息图，浅米白背景（#F9F9F6），深蓝与深灰文字，低饱和蓝绿强调色+克制砖红标注错误案例。上半部分展示“256G 手机现在多少钱→捞回去年首发价 5999”；下半部分展示混合检索→重排序→上下文拼装→答案验证 4 步流程，右下角 @kiYuanly 水印。',
      fullText: `很多人搭完知识库发现 AI 还是瞎答，第一反应是模型太笨。

今天拆 RAG 才反应过来，大概率根本不是模型的锅，而是“意思像”不等于“答案对”。

比如你问“某手机 256G 现在多少钱”，纯向量检索一看，去年那篇“首发价 5999”跟你的问题长得太像了，直接喂给 AI，它就一本正经拿去年的价格骗你。

价格、型号、日期这种硬信息，只靠向量检索基本必翻车。真正能兜底的 4 步检索链路我画在图里了👇

你们用知识库时，遇到过最离谱的“搜对了但答错了”是什么情况？`,
      shortText: `知识库明明传了资料，AI 还是张口瞎答？别急着怪模型笨。

纯向量搜索只看“意思像不像”，不管对不对。你问手机现价，它把去年首发价 5999 捞出来，AI 就照着一本正经胡说。

价格、型号、日期这类硬条件，必须上混合检索 + 重排序。完整避坑流程看图👇`,
      firstComment:
        '我查了一圈资料发现，最容易被忽略的是“切片别把标题和日期切丢了”——不然重排序都救不回来，模型只能靠猜。',
      engagementTips: [
        '发这篇前 15 分钟先去刷 5 条 RAG / 知识库相关的蓝标热评，把主页访问带起来再发。',
        '评论区有人聊 Dify / FastGPT / 自建 RAG 时，追问对方是切块问题还是重排模型问题。'
      ]
    },
    {
      id: 'post-03',
      orderLabel: '主帖 03',
      category: '技术科普',
      title: 'AI 是如何判断一句话中哪些内容更重要的？',
      coreTopic: 'Attention 注意力机制 · 位置编码',
      recommendedTime: '15:30 – 16:00（下午茶时段）',
      tonightTime: '明日 09:30（早间第一波）',
      hookAnalysis: {
        hookType: '自曝纠错 + 破除误区钩子',
        hookLine: '以前我一直以为 Attention（注意力机制）就是帮 AI“删掉废话、只留重点”。今天查资料才发现，我理解歪了。',
        whyItWorks: '真人自曝“以前理解错了”比居高临下科普真实 10 倍，而且这个误区 90% 的初学者都踩过，极易引发点开看图和同行留言纠正/共鸣。'
      },
      imageUrl: '/content/2026-12-11/03-attention.jpg',
      imageNote: '图文互补：文字破除误区，配图直观呈现词序位置编码与权重弧线（含 @kiYuanly 水印）',
      imagePrompt:
        '4:3 横版极简扁平 AI 科普信息图，浅米白背景（#F9F9F6），深蓝与深灰文字，低饱和蓝绿强调色。展示 1~6 编号词块“这台/电脑/太卡/我/想换/它”的位置编码与从“它”指向前文的粗细权重弧线（0.62/0.21/0.05），总结“不是删掉其他词，而是按权重加权融合上下文信息”，右下角 @kiYuanly 水印。',
      fullText: `以前我一直以为 Attention（注意力机制）就是帮 AI“删掉废话、只留重点”。

今天重新查资料才发现，我理解歪了。

“狗咬人”和“人咬狗”字一模一样，顺序换了意思全反，所以模型得先靠位置编码记住词序。
而 Attention 根本不是把其他词删掉，是算清楚词与词的关联权重，再把上下文加权融在一起。

就像“这台电脑太卡，我想换它”，算“它”的时候，“电脑”分到的权重最高（具体怎么连线的看图👇）。

当然，遇到没给背景的歧义句它一样会猜错——所以把主语和上下文说清楚，比堆花哨提示词管用多了。`,
      shortText: `以前我以为 Attention 就是帮 AI“删掉无关词”，今天查资料才发现讲错了。

它不是做减法，而是先用位置编码记顺序，再给上下文每个词分配不同权重做加权融合。遇到真歧义它照样会翻车，所以把上下文说清楚最省事。看图秒懂👇`,
      firstComment:
        '很多通俗科普为了好懂，把 Attention 说成“过滤垃圾词”，结果后面一学多头注意力（Multi-Head）全卡住了。你们当初学这里时，最先让你顿悟的比喻是什么？',
      engagementTips: [
        '这篇自带“纠错感”，很容易吸引懂技术的蓝标过来补充细节，记得每条认真回复。',
        '文字不重复图里的 0.62 / 0.21 数字，迫使读者点开大图停留，直接拉高停留时长权重。'
      ]
    },
    {
      id: 'post-04',
      orderLabel: '主帖 04',
      category: '实操应用',
      title: 'AI 为什么有时候会突然忘记之前说过的话？',
      coreTopic: '上下文窗口 · 上下文压缩 · Agent 长期记忆',
      recommendedTime: '18:30 – 19:00（下班晚高峰）',
      tonightTime: '明日 12:30（午休高峰）',
      hookAnalysis: {
        hookType: '高频崩溃场景共鸣钩子',
        hookLine: '跟 AI 聊到第 30 轮，它突然把你第 1 轮定死的规矩全忘了——真不是它突然降智，是你的“桌面”塞爆了。',
        whyItWorks: '每个重度用 AI 的人都被“聊着聊着失忆”气过，开头直接戳中情绪痛点，再用“桌面 vs 文件柜”秒懂原因，并给一个立刻能用的实操解法，极易引发收藏。'
      },
      imageUrl: '/content/2026-12-11/04-memory.jpg',
      imageNote: '图文互补：文字讲崩溃场景与解法，配图拆解窗口/摘要/外部记忆/参数四层结构（含 @kiYuanly 水印）',
      imagePrompt:
        '4:3 横版极简扁平 AI 科普架构图，浅米白背景（#F9F9F6），深蓝与深灰文字，低饱和蓝绿强调色。左侧画“有限的上下文窗口（工作台桌面）”与容量条，右侧画“短期对话摘要 / 外部长期记忆库 / 模型参数知识”三层结构，中间双向箭头标注“按需检索→装入当前上下文”，右下角 @kiYuanly 水印。',
      fullText: `跟 AI 聊到第 30 轮，它突然把你第 1 轮定死的规矩全忘了——真不是它突然降智，是它的“桌面”塞爆了。

今天把上下文窗口、对话历史、外部记忆和模型参数彻底分清了（四层关系画在图里👇）。

哪怕现在窗口越做越大，把废话全塞进去照样有三个毛病：烧钱变慢、旧噪音干扰重点、关键细节埋在中间找不到。

所以我现在改了个土办法但超管用：聊复杂任务一到 15 轮，先让它把“已确认的规矩”压成一段摘要，直接开新窗口接着干。

比一条对话硬聊 50 轮稳太多了。`,
      shortText: `聊到第 30 轮 AI 突然忘了第 1 轮的规矩？不是变笨了，是上下文“桌面”被废话塞满了。

窗口再大，噪音一多也会走神。平时聊复杂任务，隔 15 轮让它压缩一份摘要再开新窗口，比死磕一个窗口稳得多。架构拆解看图👇`,
      firstComment:
        '图里顺手把“模型参数知识”和“外部长期记忆”也分开了——平时聊几句并不会改写模型本身，记住你靠的其实是外部文件柜按需往桌面搬。',
      engagementTips: [
        '这篇是“实用技巧 + 原理图”双加持，收藏率通常会是 5 篇里最高的。',
        '如果有人问“开新窗口会不会忘掉我的写作风格”，自然预告第 05 篇的长期记忆冲突讨论。'
      ]
    },
    {
      id: 'post-05',
      orderLabel: '主帖 05',
      category: '开放讨论',
      title: '如果 AI 的历史记忆与今天的指令冲突怎么办？',
      coreTopic: 'Agent 记忆管理 · 指令优先级（纯文字深度讨论）',
      recommendedTime: '21:30 – 22:00（晚间深度交流时段）',
      tonightTime: '明日 21:00（晚间深度讨论窗）',
      hookAnalysis: {
        hookType: '两难冲突 + 请教一线开发者钩子',
        hookLine: '学 Agent 长期记忆时卡在一个特别拧巴的问题：如果 AI 记住的“老习惯”，和今天临时给的“新指令”打架，它该听谁的？',
        whyItWorks: '不装专家、直接亮出自己思考到一半的“两难问题 + 初步判断”，最容易激发做过 Agent 的技术人下场分享真实工程方案，评论质量最高。'
      },
      imageNote: '按规范以真实开放讨论为主，不强行配图，纯文字最适合引发技术圈评论接龙。',
      fullText: `学 Agent 长期记忆时卡在一个特别拧巴的问题：
如果 AI 记住的“老习惯”，和今天临时给的“新指令”打架，它到底该听谁的？

比如平时记住我“喜欢写 300 字以内短总结”，但今天我明确说“这篇给我写 1500 字深度长文”。

我现在的初步想法很朴素：
只要不碰系统安全红线，今天明确的任务指令应该压过普通历史偏好；
但今天破例一次，也不该把我的长期偏好直接覆盖掉。

不过落到工程上应该没这么简单——真做 Agent 的朋友，你们项目里是怎么区分“临时指令”和“永久改记忆”的？`,
      shortText: `学 Agent 记忆时卡住了：记住的“长期偏好”和今天的“临时指令”打架，AI 该听谁的？

我觉得不违背更高规则时，当前指令该优先；但临时破例一次，不等于要永久改写记忆。

做过 Agent 开发的朋友，你们工程里怎么处理这种冲突？`,
      firstComment:
        '我特别好奇落地细节：你们是靠 System Prompt 写死优先级，还是在数据库里给记忆加了 scope / priority / 过期时间字段？',
      engagementTips: [
        '纯文字开放讨论不催互动、不刷屏，遇到认真回复的开发者逐条追问工程细节。',
        '把评论区里的好思路沉淀进后续《Agent Memory 实战》学习笔记（注明交流启发）。'
      ]
    },
    {
      id: 'backup-01',
      orderLabel: '备用 01',
      isBackup: true,
      category: '实操应用',
      title: '长对话总跑偏？试试“上下文瘦身”3 步实操法',
      coreTopic: '摘要压缩与会话交接实操（无代码门槛）',
      recommendedTime: '按需替补 / 次日加更',
      tonightTime: '备用稿（需要补位时手动选用）',
      hookAnalysis: {
        hookType: '反直觉吐槽 + 零门槛动作钩子',
        hookLine: '很多人吐槽 AI 越聊越蠢，其实真不是模型不行，是我们把一个对话框当成了垃圾桶。',
        whyItWorks: '一句带点吐槽味的大实话瞬间抓住注意力，紧接着给 3 步照抄就能用的交接法，零代码门槛人人能试。'
      },
      imageNote: '纯文字短实操帖，适合碎片时间阅读收藏。',
      fullText: `很多人吐槽 AI 越聊越蠢，其实真不是模型不行，是我们把一个对话框当成了垃圾桶。

前面的废话、推翻掉的方案全堆在上下文里，模型当然越看越迷糊。

我最近用下来最省心的一个土办法：
每聊完一个阶段（大概 10~15 轮），直接让它把“已确认结论 + 限制条件 + 下一步”压成 200 字摘要，然后带着这段话开新窗口。

省 Token，输出还稳得离谱。你平时聊到第几轮会忍不住重开窗口？`,
      shortText: `AI 越聊越跑偏，多半是因为旧对话里的废话把上下文塞满了。

每 10~15 轮让它把“确认结论 + 限制条件 + 下一步”压成 200 字摘要，带去新窗口接着干，体感稳很多。`,
      firstComment:
        '传过很多文档的话，开新窗口也只重新上传当前阶段真正要用的那 1~2 份，历史废稿千万别一起拖过去。',
      engagementTips: ['适合午间或周末发，普通用户容易随手点赞收藏。']
    },
    {
      id: 'backup-02',
      orderLabel: '备用 02',
      isBackup: true,
      category: '个人思考',
      title: '为什么我决定用“以教代学”的方式在 X 上记录 AI 学习？',
      coreTopic: '公开学习（Learn in Public）与真实成长定位',
      recommendedTime: '周末 / 节奏调剂时使用',
      tonightTime: '备用稿（建立真实人设与信任感）',
      hookAnalysis: {
        hookType: '自嘲戳痛点 + 真诚人设钩子',
        hookLine: '收藏了 100 篇 AI 教程，结果别人一问 Embedding 和 Attention 差在哪，我支支吾吾半天讲不出来。',
        whyItWorks: '“收藏=学会”是全网共同的假勤奋痛点，自嘲式开场零距离感，顺势立住“持续学习、欢迎指正”的真实创作者人设。'
      },
      imageNote: '纯文字真诚思考帖，不需要配图。',
      fullText: `收藏了 100 篇 AI 教程，结果别人一问 Embedding 和 Attention 差在哪，我支支吾吾半天讲不出来。

后来发现检验自己真懂假懂的办法特别土：逼自己不用黑话，把今天学的东西写出来、画成图。

一动笔全露馅了——以前随口说的“Attention 就是过滤废话”，查完才发现讲错了；以前觉得知识库搜到就行，画完才发现语义像照样答错价格。

所以我不想装什么全知专家，就老老实实公开记录每天学到、验证、踩坑的过程。

如果我哪篇讲得不够严谨，欢迎直接拍砖——评论区的纠错比点赞值钱多了。`,
      shortText: `收藏了 100 篇 AI 教程，一开口讲却卡壳。现在逼自己每天把刚学的概念写成大白话、画成图，才发现“以教代学”最能照出知识盲区。

不装全知专家，只做持续学习和验证的记录者，欢迎随时在评论区指正拍砖。`,
      firstComment: '公开学习最大的红利，其实是经常能在评论区遇到愿意顺手点拨一句的一线前辈。',
      engagementTips: ['遇到同样在公开学习的创作者，主动去对方主页真诚互动。']
    }
  ],
  interactionBuckets: [
    {
      topic: '1. Embedding / RAG / 知识库踩坑',
      targetCount: 8,
      howToFind: 'X 搜索 RAG / Embedding / vector search / 知识库，按 Latest 筛选活跃蓝标新帖',
      replyAngle: '补充“语义相近不等于答案正确”的实例，探讨混合检索、Rerank 与切片保留元数据（型号/日期）'
    },
    {
      topic: '2. Transformer / Attention / 原理科普',
      targetCount: 6,
      howToFind: 'X 搜索 Attention / Transformer / LLM 原理 / 位置编码',
      replyAngle: '为优质科普补充生活化类比，或温和讨论“Attention 是加权融合而非删除无关词”的常见误区'
    },
    {
      topic: '3. Agent / Memory / 上下文管理',
      targetCount: 8,
      howToFind: 'X 搜索 AI Agent / Agent memory / context window / 上下文',
      replyAngle: '结合今天思考的“当前指令 vs 历史长期偏好冲突”，向一线开发者请教分层与覆写实践'
    },
    {
      topic: '4. 普通人 AI 工具实操与提效',
      targetCount: 5,
      howToFind: 'X 搜索 ChatGPT 技巧 / Claude 工作流 / DeepSeek 实操',
      replyAngle: '分享“阶段摘要压缩 + 开新窗口”的上下文瘦身习惯，结合原帖场景给一条具体建议'
    },
    {
      topic: '5. 独立开发 / Learn in Public / 商业探索',
      targetCount: 3,
      howToFind: '关注 AI 独立开发者、公开学习者的每日进度更新帖',
      replyAngle: '围绕真实痛点、产品验证或学习复盘给真诚反馈，不硬推、不互粉刷量'
    }
  ],
  fourteenDayPlan: [
    { day: 1, ratioGroup: 'AI 原理 (40%)', theme: '《AI 到底是如何理解我们说的话的？》（今日）', keywords: 'Embedding、位置编码、Attention、上下文窗口、Memory' },
    { day: 2, ratioGroup: 'AI 原理 (40%)', theme: '《Transformer 为什么能统治大模型时代？》', keywords: 'Transformer、Tokenization、并行计算、下一个词预测' },
    { day: 3, ratioGroup: '工具实操 (30%)', theme: '《用 RAG 搭建真正好用的个人知识库》', keywords: 'RAG、向量数据库、文档切片、混合检索与 Rerank' },
    { day: 4, ratioGroup: 'AI 原理 (40%)', theme: '《AI 怎么自己调工具干活？》', keywords: 'Tool Calling、Function Calling、结构化输出、失败重试' },
    { day: 5, ratioGroup: '工具实操 (30%)', theme: '《MCP 到底解决了什么痛点？小白也能懂的连接协议》', keywords: 'MCP 协议、工具接入、权限安全边界' },
    { day: 6, ratioGroup: '个人成长 (20%)', theme: '《第 1 周复盘：我踩过的 5 个 AI 概念误区》', keywords: '以教代学复盘、7 天真实数据回顾、方向校准' },
    { day: 7, ratioGroup: 'AI 原理 (40%)', theme: '《大模型是怎么练出来的？预训练、微调与对齐》', keywords: '模型训练三阶段、SFT、RLHF、幻觉来源' },
    { day: 8, ratioGroup: 'AI 原理 (40%)', theme: '《普通电脑也能微调吗？LoRA 与模型量化入门》', keywords: 'LoRA、模型量化（FP16/INT8/INT4）、显存权衡' },
    { day: 9, ratioGroup: '工具实操 (30%)', theme: '《在自己电脑跑本地模型：部署与选型避坑》', keywords: '本地模型、显存估算、隐私场景、本地 vs 云端 API' },
    { day: 10, ratioGroup: 'AI 原理 (40%)', theme: '《为什么 AI 离不开 GPU 和 CUDA？》', keywords: 'GPU 并行架构、显存带宽瓶颈、CUDA 生态' },
    { day: 11, ratioGroup: '工具实操 (30%)', theme: '《把重复工作交给 AI：个人工作流自动化实战》', keywords: '工作流自动化、人机协作边界、人工终审' },
    { day: 12, ratioGroup: '个人成长 (20%)', theme: '《AI 时代，普通人学技术到底该学到什么深度？》', keywords: '认知变化、技术学习路线、从用工具到做系统' },
    { day: 13, ratioGroup: '项目商业 (10%)', theme: '《把每天的运营痛点做成工具：X-Creator-Studio 公开复盘》', keywords: '项目展示、AI 商业应用、技术信任与潜在客户' },
    { day: 14, ratioGroup: '个人成长 (20%)', theme: '《14 天冲刺模式完整复盘：真实数据与下周期策略》', keywords: '14 天真实数据复盘、爆款类型提炼、策略迭代' }
  ]
};

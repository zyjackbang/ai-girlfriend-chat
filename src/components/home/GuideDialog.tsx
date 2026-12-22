import { useEffect, useMemo, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  HelpCircle,
  MapPin,
  MessagesSquare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * 独立的分步使用教程：按四大类分章，一步一步指导操作。
 * 每步固定四块——做什么 / 在哪里操作 / 操作后的结果 / 小贴士，
 * 顶部可跳章节，底部上一步 / 下一步跨章连贯走读。
 */

type GuideStep = {
  /** 这一步做什么（一句话动作） */
  title: string
  /** 在哪里找到入口（按钮 / 菜单路径），显示为定位徽章 */
  where?: string
  /** 具体操作描述 */
  body: string
  /** 做完后会看到什么 / 生效结果 */
  result?: string
  /** 补充提示、费用或注意事项 */
  tip?: string
}

type GuideChapter = {
  id: string
  title: string
  icon: typeof Heart
  /** 章节简介（每章第一步上方显示） */
  intro: string
  steps: GuideStep[]
}

const CHAPTERS: GuideChapter[] = [
  // ── 一、聊天功能 ──────────────────────────────────────────────
  {
    id: "chat",
    title: "聊天功能",
    icon: MessagesSquare,
    intro: "从发第一条消息，到让她拍照、改图、拍视频、引用图片和开口说话，都在这一章。",
    steps: [
      {
        title: "发消息聊天",
        where: "底部输入框",
        body: "在输入框打字后点发送即可；点输入框左侧的图片按钮还可以附带最多 4 张图片一起发。她记得你说过的话，态度会随好感与依赖变化。",
      },
      {
        title: "五个斜杠指令",
        where: "输入框敲 /",
        body: "在输入框敲一个 / 会弹出指令列表：/image 让她拍张自拍发你；/photo 是你拍她（生成一张她的随手生活照）；/edit 按你的要求改图；/video 让她拍小视频；/action 描述一个动作，先出情景旁白再出她的反应。",
        tip: "/video 需要先在通用设置里打开「她能拍视频发你」开关。",
      },
      {
        title: "用候选回复快速接话",
        where: "她回复下方的候选条",
        body: "她每轮回复后会给出 5 个候选：前 3 条是对话、后 2 条是动作，点一下直接发出，不用自己打字。",
        result: "候选前的小箭头表示好感的大致走向：↑ 升、↓ 掉、－ 差不多。",
      },
      {
        title: "查看她对你的状态",
        where: "她的头像",
        body: "电脑左键 / 手机长按她的头像，打开好感度与关系面板（好感、依赖、堕落、服饰、敏感点）；电脑右键头像打开「她的记忆」，查看和管理长期记忆。",
      },
      {
        title: "引用图片 · 找到想引用的照片",
        where: "聊天记录里的任意照片",
        body: "在对话里上下滑动，找到她发给你的、或你之前发过的任意一张图片（视频不能引用）。",
      },
      {
        title: "引用图片 · 呼出引用菜单",
        where: "图片上右键（电脑）/ 长按约半秒（手机）",
        body: "电脑端在图片上点鼠标右键；手机端用手指按住图片约半秒，感觉到一下轻震后松手，按压处会弹出一个小菜单。",
        tip: "轻点图片仍然是看大图，只有右键 / 长按才弹引用菜单，两个操作互不冲突。",
      },
      {
        title: "引用图片 · 选择「引用为参考图」",
        where: "弹出的小菜单",
        body: "菜单里有两项：「引用为参考图」和「点开看大图」。点第一项，图片就被挂起。",
      },
      {
        title: "引用图片 · 确认挂起成功",
        where: "输入框上方",
        body: "输入框上方会出现一条带小缩略图的引用条，表示已经挂好；点缩略图右边的 × 可以取消。",
        result: "一次只能挂一张：再去引用别的图会自动顶替旧图。",
      },
      {
        title: "引用图片 · 用法一：随指令当参考图",
        where: "输入 /image /photo /video /edit 后发送",
        body: "挂着引用图时发送任一图片或视频指令，引用图会自动作为本次生成的参考图；若你还另外上传了附件，它们会一起送入（引用图排在最前）。",
      },
      {
        title: "引用图片 · 用法二：对着图继续聊",
        where: "不打指令，直接发送",
        body: "挂着引用图但不带任何斜杠指令，哪怕一个字都不打直接发送，也等于对着这张图继续聊天——她会看着图里的内容回应你。",
      },
      {
        title: "引用图片 · 查看与自动清空",
        where: "你发出的消息气泡下方",
        body: "发送后，你的消息下方会显示「引用」标记和小缩略图，以后回看一眼就知道当时参考的是哪张图；引用在发送后自动清空，不会带到下一条。",
        tip: "出图方式选「Qwen Image 改图」时，/edit 必须有参考图才工作：引用一张或上传一张都行，没有图时她会先提醒你，不会空跑扣费。",
      },
      {
        title: "设置她的形象参考图",
        where: "三横线菜单 → 返图参考图",
        body: "在女友聊天会话里点三横线菜单 → 返图参考图，可以上传本地图片、从历史图片挑选，或直接用角色卡自带的内置形象图；多个图槽可保存多张、随时切换。",
        result: "设置后，每次 /image 的照片都以当前图槽的形象为底，相貌身材保持一致。",
      },
      {
        title: "选择服饰模式",
        where: "好感状态面板 → 服饰区",
        body: "「默认」锁定为参考图里那套衣服；「自动（按场景换装）」让她按时间和场合自己换装，聊天里一出现服饰描述就即刻锁定，直到下次换装。",
      },
      {
        title: "调整身材与照片画风",
        where: "返图参考图弹窗底部",
        body: "可以设置年龄段、体型和照片画风；返图提示词所用的文字模型也可以在同一弹窗里切换。",
      },
      {
        title: "打开语音朗读",
        where: "三横线菜单 → 语音朗读与音色",
        body: "先打开朗读总开关；想让她每轮回复后自动开口，可再打开「自动朗读」，语速可在 0.5～2 倍之间调节。",
        tip: "付费朗读约 0.19 元 / 条，开启自动朗读时会先弹一次费用提示。",
      },
      {
        title: "单条朗读与两种声音通道",
        where: "消息气泡右下角喇叭 / 语音设置",
        body: "点任意一条她消息右下角的喇叭可单条播放，她会按每轮自带的情绪换腔调；不想花钱就打开「浏览器音色朗读」，用系统中文语音免费播放（无情绪起伏）。",
      },
      {
        title: "克隆专属音色",
        where: "语音设置 → 自定义音色",
        body: "上传一段 10MB 以内的 MP3 / WAV 清晰人声音频，确认费用（约 3.12 元 / 次）后开始克隆，完成后该音色就会出现在可选列表里，也可以绑给指定角色。",
      },
      {
        title: "实验性群聊：三个人一起聊",
        where: "三横线菜单 → 群聊（实验性）",
        body: "可以从角色库再拉一位角色进群：主角照常每轮必回，进群角色看时机自然插话、还会和主角互动；输入框敲 @ 可以点名让谁说话，也能随时换人或移出。",
        tip: "群聊设置随账号云同步；每轮最多多一次模型调用，按所选模型正常计费。",
      },
      {
        title: "集中查看聊天里的图片",
        where: "三横线菜单 → 会话图库",
        body: "会话图库集中展示当前聊天里出现过的全部图片与视频，可以收藏、一键定位到原消息或删除。",
      },
    ],
  },

  // ── 二、生成路线（国内 / 海外）与模型切换 ─────────────────────
  {
    id: "overseas",
    title: "生成路线与模型切换",
    icon: Globe,
    intro: "一个「国内 / 海外」开关决定费用从哪个账号扣：国内扣本站登录账号的额度、一把 Key 都不用配；海外的标准模型可能扣美元余额，AI 应用扣积分。",
    steps: [
      {
        title: "先了解：这个开关管什么",
        where: "三横线菜单 → 通用设置 → 生成路线",
        body: "开关只管一件事——调用和费用走哪一边。国内路线：图片与视频全部走本站平台通道，扣你登录账号在本站的额度。海外路线：走 RunningHub 海外版，标准模型按官网预检币种扣费，AI 应用扣海外积分。",
      },
      {
        title: "海外路线为什么要两把 Key",
        where: "生成路线区块",
        body: "海外版按接口类型分流，两把各管一摊、不能互换：「企业级共享 Key」调标准模型接口，负责万相 3.0、Seedance 全系视频和豆包 Seedream 改图；「消费级会员 Key」调 AI 应用，负责 Qwen 改图和 Krea2 文生图。官方文档写明标准模型接口只接受企业级共享 Key，用错类型会被平台直接拒（错误码 1014），跟积分够不够没关系。",
        tip: "两把 Key 挂在同一个海外账号下，但扣费池不一定相同：标准模型若按美元报价就扣美元余额，积分不能抵扣；Seedream 5 Pro 积分版、万相 2.2 积分版、Qwen 改图和 Krea2 文生图走消费级 Key，直接扣海外积分。",
      },
      {
        title: "第 1 步：注册海外版账号并准备额度",
        where: "浏览器打开 www.runninghub.ai",
        body: "海外版与本站账号相互独立，需要先在海外版官网单独注册登录。要用万相 3.0、Seedance、Seedream 等标准模型，先确认官网预检币种：若为美元就充值美元余额；只用 Qwen 改图、Krea2 文生图等 AI 应用则充积分。",
      },
      {
        title: "第 2 步：建两把 Key 填进来",
        where: "切到海外路线后出现的两个输入框",
        body: "点「去企业级页面建 Key ↗」和「去消费级页面建 Key ↗」分别新建，复制回来粘贴，各点一次「验证 Key」——看到「Key 有效，类型正确」就完成了。企业级一栏会同时显示美元余额和积分，消费级一栏显示积分；填错格子会直接提示验证失败。",
      },
      {
        title: "只用国内路线就一把 Key 都不用配",
        where: "生成路线区块",
        body: "保持默认的国内路线即可：豆包出图、万相 3.0 和全部 Seedance 视频都走本站通道。Key 只保存在你的账号设置中、经本站服务器转发调用；每次生成前仍会弹出费用确认，确认后才真正扣费。",
      },
      {
        title: "图片：四个出图引擎",
        where: "通用设置 → /image、/photo 的出图方式",
        body: "Seedream 5.5 标准版（国内扣本站额度，海外按预检币种收费）、Seedream 5 Pro 积分版（海外消费级 Key 扣积分，支持多图编辑）、Qwen Image 改图（参考图＋提示词，可调画幅、百万像素、参考分辨率和 3 个 LoRA 槽）、Krea2 文生图（只吃提示词）。",
        tip: "没有美元余额但有海外积分时，选「Seedream 5 Pro（积分版）」即可继续用 Seedream；海外专属引擎在国内路线下会自动置灰。",
      },
      {
        title: "视频：六个模型",
        where: "通用设置 → 视频模型",
        body: "万相 3.0（默认首选）、万相 2.2 海外积分版（消费级 Key 扣积分，画幅跟随参考图）、Seedance 2.5 Flash（仅海外路线）、Seedance 2.0 Fast、Seedance 2.0 Standard、Seedance 2.5。当前路线下没有的档位会置灰并写明原因。",
        result: "万相 2.2 积分版只设置时长；其他万相与 Seedance 共用画幅、时长、清晰度设置，切换模型时越界取值会自动夹回支持档位。",
      },
      {
        title: "额度足够却仍提示余额不足",
        where: "聊天窗口",
        body: "先看缺的是哪一种余额：标准模型若按美元报价，即使账号还有很多积分，美元余额不足也会返回 605，且不会扣积分；这时要充值美元余额。只想用现有积分时，图片改选「Seedream 5 Pro（积分版）」，视频改选「万相 2.2（海外积分版）」，不需要美元余额。",
      },
    ],
  },

  // ── 三、创建你的角色卡 ────────────────────────────────────────
  {
    id: "persona",
    title: "创建你的角色卡",
    icon: Heart,
    intro: "和你聊天的是一张张独立角色卡：名字、人设、头像、性别、声音都可以自己定。",
    steps: [
      {
        title: "进入角色管理页",
        where: "顶部「新对话」→ 女友聊天",
        body: "点顶部「新对话」，选择「女友聊天」（带「新」角标），会自动跳到角色管理页；聊天中途也可以从三横线菜单 → 角色卡管理随时进入。",
      },
      {
        title: "直接用内置角色开聊",
        where: "角色管理页卡片",
        body: "内置角色「小柔 seeu」开箱即用，点卡片上的「用她开聊」就会回到首页并创建好会话。",
      },
      {
        title: "新建角色",
        where: "角色管理页 → 新建角色",
        body: "点「新建角色」进入编辑表单（新建需要先解锁管理员模式，详见「管理员模式及其他」一章），填写名字和一句话简介后先存一版。",
      },
      {
        title: "填写人设与对话示例",
        where: "角色编辑表单",
        body: "表单分基础、详细、示例三栏：基础写身份与性格，详细写说话习惯与背景，示例给几条她说话的范例；写得越具体，她演得越像。",
      },
      {
        title: "上传头像与选择性别",
        where: "角色编辑表单",
        body: "头像支持点击或拖拽上传；性别选女生 / 男生——男生角色会自动使用对应的男性聊天措辞、亲密规范与拍照模板，女生角色保持原有模板不变。",
        tip: "头像若加载失败会显示占位提示，重新上传一张即可。",
      },
      {
        title: "绑定语音身份",
        where: "角色编辑表单 → 语音身份",
        body: "给角色选一个朗读音色（内置或你克隆出的音色），再写一句她说话的气质，如「温柔撒娇，尾音软」「傲娇冷淡，嘴上不饶人」；保存后她朗读时自动用这个声音。",
      },
      {
        title: "给她绑定专属形象图",
        where: "管理员面板 → 角色参考图",
        body: "解锁管理员模式后，可以给每张角色卡绑定专属形象参考图；用她开聊后发 /image，返图就以这张图为底（也可以在聊天里的「返图参考图」随时更换）。",
      },
      {
        title: "导入角色卡",
        where: "角色管理页 → 导入",
        body: "支持导入单个角色 JSON、整库 JSON 数组，以及酒馆导出的 PNG 角色卡（卡面图直接当头像，世界书等信息一起带入）；导入时自动识别性别字段，没有则默认女生。",
      },
      {
        title: "导出与日常管理",
        where: "角色卡片（电脑悬停 / 手机长按）",
        body: "卡片操作里可以置顶、编辑、导出单卡、删除；顶部工具栏支持搜索、排序、「全部导出」整库备份。删除内置角色只是隐藏，不会误删你自建的卡。",
        result: "全部角色跟随账号云同步，换设备登录后角色库完整恢复。",
      },
    ],
  },

  // ── 四、管理员模式及其他 ──────────────────────────────────────
  {
    id: "admin",
    title: "管理员模式及其他",
    icon: ShieldCheck,
    intro: "管理员模式是一把全站通用的锁；本章还收纳了云同步、对话技能等其余功能。",
    steps: [
      {
        title: "管理员模式是什么",
        where: "左上角彩虹色「管理员模式」按钮",
        body: "一把全站通用的锁：输对管理员密码就解锁，解锁状态跟随你的登录账号——刷新页面、换设备登录都保持解锁，直到手动退出。旁边的小圆钮可以随时查看说明。",
      },
      {
        title: "解锁后能做什么",
        where: "管理员面板与各设置入口",
        body: "解锁后：① 她的状态面板里好感 / 依赖 / 堕落 / 敏感点数值可自由调整，可「重置这段关系」；② 角色管理页可以新建角色；③ 管理员面板里可给角色绑定专属参考图。",
      },
      {
        title: "重新上锁",
        where: "管理员面板底部",
        body: "在管理员面板底部点「退出管理员模式」，全账号一起锁回；以后想调整数值或新建角色时再输密码解锁即可。",
      },
      {
        title: "登录后云同步",
        where: "右上角账号头像",
        body: "登录后，全部对话、角色卡、参考图和设置都会跟随账号保存；换手机或换浏览器登录即可继续使用。",
      },
      {
        title: "一键上传到账号",
        where: "三横线菜单 → 通用设置 → 一键上传到账号",
        body: "如果这台设备上有更早的本地数据，点「一键上传到账号」即可把全部对话、参考图和设置存进账号，图片会转成永久链接不会过期失效。",
      },
      {
        title: "导入自定义对话技能",
        where: "三横线菜单 → 对话技能",
        body: "可以上传包含规则文件的技能文件夹，或 zip / json / md / txt 压缩包来定制她的对话规则；多个技能可随时切换，也可以一键「恢复内置」。",
      },
      {
        title: "随时回看教程与更新说明",
        where: "右上角感叹号按钮",
        body: "忘了操作就点主题切换按钮左边的感叹号重新打开本教程；教程左下角可切换到版本更新说明，查看每一版更新了什么。",
      },
      {
        title: "昼夜模式与个性化",
        where: "右上角太阳 / 月亮按钮",
        body: "点一下在白天与黑夜主题之间切换；内容偏好、自动拍照、自动推理等开关都在三横线菜单 → 通用设置里，可以按自己的喜好调整。",
      },
    ],
  },

  // ── 五、常见问题 ──────────────────────────────────────────────
  {
    id: "faq",
    title: "常见问题",
    icon: HelpCircle,
    intro: "使用中最常遇到的问题都在这，以问答呈现；每条读懂后可以打勾，进度会自动记住。",
    steps: [
      {
        title: "生成图片 / 视频要花钱吗？",
        body: "默认的豆包出图与本站视频走本站额度，按页面公示价格计费；每次生成前都会先弹出费用确认，你点确认才会真正扣费。海外路线下，标准模型按官网预检币种收美元余额或积分，AI 应用扣海外积分，同样每次先确认。朗读付费约 0.19 元 / 条，克隆音色约 3.12 元 / 次；也可以开启免费的「浏览器音色朗读」。",
      },
      {
        title: "海外版 Key 验证失败 / 调用报错怎么办？",
        body: "按顺序排查：① 先看路线——设置里的「生成路线」切到海外才需要 Key，国内路线扣的是本站积分；② 确认 Key 类型对得上：万相 3.0 / Seedance 视频和豆包改图要「企业级共享 Key」，Qwen 改图和 Krea2 文生图要「消费级会员 Key」，填错会被平台直接拒（错误码 1014），点「验证 Key」会检查类型；③ 看扣费池——标准模型若按美元报价就检查美元余额，积分再多也不能抵；AI 应用则检查海外积分；④ 确认粘贴时没有多余空格、Key 也没有过期。重新生成 Key 后回设置里替换并再次点「验证」。",
      },
      {
        title: "/edit 发出去却不出图？",
        body: "Qwen Image 改图必须有参考图才工作。先在聊天图片上右键 / 长按选「引用为参考图」，或发送时直接上传图片，再发 /edit 和你的修改要求；一张图都没有时她会先提醒你，不会空跑扣费。",
      },
      {
        title: "图片一直生成失败 / 转圈不出图？",
        body: "稍等片刻后点失败图片上的「重试」即可续跑，不会重复扣费；连续失败时先检查网络，海外引擎还要检查 Key 及对应的美元余额或积分。引用的旧图若来自很早以前的临时链接可能已失效，重新让她发一张或上传本地图片再引用即可。",
      },
      {
        title: "聊天里的图片显示空白 / 裂图？",
        body: "旧的外链头像或图片可能因链接过期而打不开：头像在角色编辑里重新上传一张即可；用「一键上传到账号」会把本机图片转成永久链接，换设备也不会失效。",
      },
      {
        title: "换手机 / 换浏览器后记录还在吗？",
        body: "登录账号后，对话、角色卡、参考图和设置都会跟随账号。新设备上登录后若没看到旧数据，在旧设备的通用设置里点一次「一键上传到账号」，新设备登录即可带出。",
      },
      {
        title: "她不怎么主动找我 / 态度冷淡？",
        body: "她主动发消息的频率跟好感、依赖两项数值挂钩：都高时几十秒就会找你，偏低时她会安静等你先开口。正常聊天、认真回应、多拍照互动都会慢慢改变关系状态，可以长按她的头像查看当前数值。",
      },
      {
        title: "不小心删错了对话或角色能找回吗？",
        body: "删除操作不可恢复，删除前可以先用「导出 / 全部导出」备份角色卡 JSON；重要对话建议平时保持登录，让数据跟随账号保存。",
      },
    ],
  },
]

type GuideDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 跳转到版本更新说明弹窗 */
  onOpenReleaseNotes?: () => void
}

/** 学习进度本机记忆：键随教程结构版本号，结构大改时升版本重新记录 */
const GUIDE_PROGRESS_KEY = "rh_guide_progress_v1"

type GuideProgress = {
  /** 上次浏览到的步骤 key（chapterId:stepIdx） */
  last?: string
  /** 已点「我已学会」的步骤 key 列表 */
  learned?: string[]
}

function readProgress(): GuideProgress {
  try {
    const raw = localStorage.getItem(GUIDE_PROGRESS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as GuideProgress
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

export function GuideDialog({ open, onOpenChange, onOpenReleaseNotes }: GuideDialogProps) {
  const [chapterIdx, setChapterIdx] = useState(0)
  const [stepIdx, setStepIdx] = useState(0)
  const [learned, setLearned] = useState<Set<string>>(new Set())
  const [hydrated, setHydrated] = useState(false)

  // 扁平化全部步骤，用于跨章上一步 / 下一步与总进度
  const flat = useMemo(
    () =>
      CHAPTERS.flatMap((chapter, ci) =>
        chapter.steps.map((step, si) => ({ chapter, step, ci, si, key: `${chapter.id}:${si}` })),
      ),
    [],
  )
  const position = useMemo(
    () => flat.findIndex((x) => x.ci === chapterIdx && x.si === stepIdx),
    [flat, chapterIdx, stepIdx],
  )
  const current = flat[Math.max(0, position)]
  const chapter = current.chapter
  const step = current.step
  const ChapterIcon = chapter.icon
  const isLast = position === flat.length - 1
  const isFirst = position === 0
  const progress = ((position + 1) / flat.length) * 100
  const stepKey = current.key
  const isLearned = learned.has(stepKey)
  const allLearned = learned.size >= flat.length

  // 每次打开时恢复学习进度：回到上次浏览的步骤；已全部学会则停在第一步
  useEffect(() => {
    if (!open) return
    const saved = readProgress()
    const validLearned = (saved.learned ?? []).filter(
      (k) => typeof k === "string" && flat.some((x) => x.key === k),
    )
    setLearned(new Set(validLearned))
    const lastItem = saved.last
      ? flat.find((x) => x.key === saved.last)
      : undefined
    if (validLearned.length >= flat.length || !lastItem) {
      setChapterIdx(0)
      setStepIdx(0)
    } else {
      setChapterIdx(lastItem.ci)
      setStepIdx(lastItem.si)
    }
    setHydrated(true)
  }, [open, flat])

  // 浏览位置与学会状态变化后即时落盘（hydrated 前不写，避免覆盖已存进度）
  useEffect(() => {
    if (!open || !hydrated) return
    try {
      const payload: GuideProgress = {
        last: stepKey,
        learned: [...learned],
      }
      localStorage.setItem(GUIDE_PROGRESS_KEY, JSON.stringify(payload))
    } catch {
      /* 存储不可用（隐私模式等）就只保留本次打开期间的进度 */
    }
  }, [open, hydrated, stepKey, learned])

  const goChapter = (ci: number) => {
    setChapterIdx(ci)
    setStepIdx(0)
  }
  const goPrev = () => {
    const prevPos = position - 1
    if (prevPos < 0) return
    setChapterIdx(flat[prevPos].ci)
    setStepIdx(flat[prevPos].si)
  }
  const goNext = () => {
    if (isLast) {
      onOpenChange(false)
      return
    }
    const nextPos = position + 1
    setChapterIdx(flat[nextPos].ci)
    setStepIdx(flat[nextPos].si)
  }
  const toggleLearned = () => {
    setLearned((prev) => {
      const next = new Set(prev)
      if (next.has(stepKey)) {
        next.delete(stepKey)
      } else {
        next.add(stepKey)
        // 刚学会且不是最后一步：停顿片刻后自动进入下一步，连贯学习
        if (!isLast) window.setTimeout(() => goNext(), 260)
      }
      return next
    })
  }
  const resetProgress = () => {
    setLearned(new Set())
    setChapterIdx(0)
    setStepIdx(0)
    try {
      localStorage.removeItem(GUIDE_PROGRESS_KEY)
    } catch {
      /* ignore */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-hidden border-border bg-card text-card-foreground sm:max-w-lg sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display title-ink-solid !inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            使用教程
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            第 {position + 1} / {flat.length} 步 · {chapter.title} · 已学会{" "}
            {learned.size}/{flat.length}
            {allLearned ? " · 全部学完啦 🎉" : ""}
          </DialogDescription>
        </DialogHeader>

        {/* 总进度条 */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* 章节快速跳转 */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {CHAPTERS.map((c, i) => {
            const CIcon = c.icon
            const active = i === chapterIdx
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => goChapter(i)}
                title={
                  c.steps.every((_, si) => learned.has(`${c.id}:${si}`))
                    ? `${c.title}（已学完）`
                    : c.title
                }
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-secondary/60 text-muted-foreground hover:border-primary/40 hover:text-primary",
                )}
              >
                <CIcon className="h-3 w-3" />
                {c.title}
                {c.steps.every((_, si) => learned.has(`${c.id}:${si}`)) ? (
                  <Check className="h-3 w-3 shrink-0" />
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="min-h-[18rem] overflow-y-auto pr-1">
          {/* 章头：进入每章第一步时显示简介 */}
          {stepIdx === 0 ? (
            <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-primary/25 bg-primary/10 px-3 py-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <ChapterIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-primary">{chapter.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-card-foreground">
                  {chapter.intro}
                </p>
              </div>
            </div>
          ) : null}

          {/* 当前步骤卡片 */}
          <section
            className={cn(
              "rounded-2xl border bg-secondary/30 p-3.5 shadow-sm transition-colors",
              isLearned ? "border-primary/50" : "border-border/70",
            )}
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {stepIdx + 1}
              </span>
              <h3 className="flex-1 text-sm font-semibold text-card-foreground">
                {step.title}
              </h3>
              <button
                type="button"
                onClick={toggleLearned}
                aria-pressed={isLearned}
                title={isLearned ? "取消「已学会」标记" : "我已学会这一步"}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition",
                  isLearned
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary",
                )}
              >
                <Check className="h-3 w-3" />
                {isLearned ? "已学会" : "我已学会"}
              </button>
            </div>

            {step.where ? (
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                <MapPin className="h-3 w-3 shrink-0" />
                {step.where}
              </p>
            ) : null}

            <p className="mt-2.5 text-sm leading-relaxed text-card-foreground">
              {step.body}
            </p>

            {step.result ? (
              <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-card/70 px-2.5 py-2 text-xs leading-relaxed text-card-foreground">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                {step.result}
              </p>
            ) : null}

            {step.tip ? (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                {step.tip}
              </p>
            ) : null}
          </section>

          {/* 章内步骤点：已学会的步骤用主色实心 */}
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {chapter.steps.map((_, i) => {
              const dotLearned = learned.has(`${chapter.id}:${i}`)
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`跳到第 ${i + 1} 步${dotLearned ? "（已学会）" : ""}`}
                  onClick={() => setStepIdx(i)}
                  className={cn(
                    "rounded-full transition-all",
                    i === stepIdx
                      ? "h-2 w-5 bg-primary"
                      : dotLearned
                        ? "h-2 w-2 bg-primary/60 hover:bg-primary/80"
                        : "h-1.5 w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50",
                  )}
                />
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {onOpenReleaseNotes ? (
              <button
                type="button"
                onClick={onOpenReleaseNotes}
                className="text-[11px] text-muted-foreground underline-offset-2 transition hover:text-primary hover:underline"
              >
                版本更新说明
              </button>
            ) : null}
            {learned.size > 0 ? (
              <button
                type="button"
                onClick={resetProgress}
                title="清空全部「已学会」标记并回到第一步"
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-2 transition hover:text-primary hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                重置进度
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={goPrev} disabled={isFirst}>
              <ChevronLeft className="h-3.5 w-3.5" />
              上一步
            </Button>
            <Button size="sm" onClick={goNext}>
              {isLast ? (
                "完成"
              ) : (
                <>
                  下一步
                  <ChevronRight className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

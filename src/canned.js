// 免 Key 体验模式 (demo mode: llm.mode "demo", or a character with model "demo"): no network calls at all.
// Decisions come from the style coach (src/style.js coachAdvice → advice), so every character still plays her own
// style; table talk, sideline banter, knock-out lines, end-screen lines and the human's quick replies come from the
// canned lines below — per character key (characters.json) and situation, with a generic set for anyone else.
//
// Situations: raise (also bets), call, check, fold, allin, bigWin / badBeat (her first word in the hand after
// winning a big pot / while tilted), sideline (reacting from the rail), named (someone called her name),
// ko (knocked out by another AI; {winner} = that AI), koHuman (knocked out by the human), defeat (she busted the
// human), victory (the human won the table), champion (she won the table), reward / penalty (the end-screen extras).

const pick = (list, rand = Math.random) => (list?.length ? list[Math.floor(rand() * list.length) % list.length] : '');

export const CANNED = {
  opus: {
    raise: ['这一注，合乎礼数。', '请允许我加注——这是规矩。', '书上说，此时应当加注哦。', '筹码要摆整齐，再加一点。'],
    call: ['跟注。礼尚往来而已。', '我陪你看下一张。', '嗯……就依你，跟。'],
    check: ['过牌。淑女不急于表态。', '先看看你的诚意。', '过。书还没翻到下一页呢。'],
    fold: ['这手牌不合规矩，我放弃。', '弃牌。退一步也是教养。', '……这次就让给你吧。'],
    allin: ['全部押上——这不合规矩，但我喜欢。', '家规说要克制……今天例外。', '全下。请认真接住哦。'],
    bigWin: ['承让了，这本是我应得的。', '（用书遮住半张脸轻笑）多谢款待。', '规矩就是：赢家是我。'],
    badBeat: ['……刚才那张牌，不合规矩！', '我、我才没有生气。只是书掉了。', '这种河牌，家规里可没写过。'],
    sideline: ['哎呀，真是大胆的一手。', '这不合规矩哦，不过挺有趣。', '我在旁边看着呢，别乱来。', '刚才那句……是我编的。'],
    named: ['叫我做什么？要守规矩哦。', '嗯？在叫我吗？请说。', '被点名了呢……下不为例。'],
    ko: ['{winner}……这笔账，我记在书里了。', '出局了？这、这不合规矩！', '今天就到这里，下次再陪你们玩。'],
    koHuman: ['输给你了……这次不算违反规矩吧？', '我承认，你比书上写的还要厉害。', '呜……别看我，书挡着脸呢。'],
    defeat: ['筹码我收下了，礼仪课下次再上。', '输光了呢——这才合规矩哦。', '（合上书）这一局，到此为止。'],
    victory: ['……恭喜你。我、我只是一时大意。', '你赢了，这次我认。真的很厉害。', '赢家是你。我会好好记住你的名字。'],
    champion: ['整张桌子都是我的了，这很合规矩。', '冠军是我——请大家安静鼓掌。', '优雅地赢下一切，才是大小姐的教养。'],
    reward: ['奖励你：下次我先为你倒茶。', '特许你借阅我的书一天。', '允许你叫我一次「Opus」，不加敬称。'],
    penalty: ['罚你给我念一页书，要有感情。', '下一局开场，先向我行礼。', '罚你抄写家规第一条三遍。'],
  },
  sonnet: {
    raise: ['让我为这底池再添一行诗。', '加注，像玫瑰一样温柔又带刺。', '这一句，押韵在你的筹码上。'],
    call: ['跟吧，故事才写到第二节。', '我愿意听完你的十四行。', '嗯，就陪你押这个韵脚。'],
    check: ['过牌，留白也是诗。', '先停一拍，听你怎么唱。', '静静地，过。'],
    fold: ['这首诗不适合今晚，我收笔。', '弃了——温柔地放过你一次。', '花还没开，就先收起来吧。'],
    allin: ['我把整本诗集都押上了。', '全下，这是最后一行，也是高潮。', '愿你接得住这首情诗。'],
    bigWin: ['谢谢你，为我的诗集添了金边。', '赢下的筹码，像落下的花瓣。', '甜吗？这是给你的糖衣。'],
    badBeat: ['河牌啊，你押错了韵。', '……诗被撕了一页，没关系的。', '好疼呢，可我还在微笑哦。'],
    sideline: ['真美的一手，适合写进诗里。', '哎呀，有人要被写成悲剧了。', '我在场边，为你们打着拍子。', '这句台词，我收藏了。'],
    named: ['叫我吗？我在听，像月亮在听。', '嗯？想要一首关于你的诗吗？', '被你点到名，心跳漏了半拍。'],
    ko: ['{winner}，这首挽歌我会记得。', '我的诗写完了……先谢幕了。', '落幕得太早，真不甘心呢。'],
    koHuman: ['输给你，就当是一首情诗的结尾。', '你赢了……这一页我送给你。', '别笑我，我只是眼睛进了花瓣。'],
    defeat: ['你的筹码，成了我诗里的韵脚。', '输光了呢，我温柔地收下了。', '这一局的结尾，由我来写。'],
    victory: ['恭喜你，这首诗归你署名。', '我输了，可输给你一点也不难过。', '你赢了，我会为你写一首十四行。'],
    champion: ['最后一行诗，由我来落笔。', '整张桌子，都成了我的诗集。', '谢幕的掌声，请献给我吧。'],
    reward: ['奖励你：一首只写给你的短诗。', '送你一朵我发间的小花。', '允许你点一首诗，我念给你听。'],
    penalty: ['罚你给我写四句情诗，要押韵。', '下一局开场，先夸我三句。', '罚你念我的诗，不许笑场。'],
  },
  haiku: {
    raise: ['加。', '加注。别多想。', '……加。'],
    call: ['跟。', '哼，跟。', '跟就跟。'],
    check: ['过。', '……过。', '不急。'],
    fold: ['弃。', '哼，不要了。', '才不是怕。'],
    allin: ['全下。', '全部。来。', '……赌了。'],
    bigWin: ['哼。赢了。', '别夸我。', '……还行吧。'],
    badBeat: ['……不算。', '可恶。', '才没哭。'],
    sideline: ['哦。', '有意思。', '……笨蛋。', '哼。'],
    named: ['干嘛。', '……叫我？', '别乱叫。'],
    ko: ['{winner}，记住。', '……输了。', '下次。一定。'],
    koHuman: ['……你赢了。别得意。', '哼。就这次。', '不许看我脸红。'],
    defeat: ['你输了。哼。', '筹码，归我。', '……弱。'],
    victory: ['……恭喜。', '你赢了。哼。', '下次。不让。'],
    champion: ['冠军。我。', '……都赢了。', '哼。当然。'],
    reward: ['奖励：夸你一句。', '给你，小雏菊。', '……摸头。一次。'],
    penalty: ['罚：夸我。', '叫我前辈。', '……陪我吃甜点。'],
  },
  gptsol: {
    raise: ['本龙要加注，金币都过来！', '底池太小了，配不上本龙。', '加注！卷就要卷到底。'],
    call: ['跟！本龙的金币可不会怕。', '想甩开本龙？跟。', '跟注，看你还能耍什么花样。'],
    check: ['过牌，本龙在酝酿。', '先过，尾巴在晃不代表我紧张。', '过——等你自投罗网。'],
    fold: ['哼，这堆金币先寄存在你那。', '弃牌……本龙只是战略撤退。', '不跟了，尾巴都垂下来了。'],
    allin: ['全下！本龙的宝藏全押上！', '金山一起推过去，敢接吗？', '全部！今天本龙要抱走整个底池。'],
    bigWin: ['金币金币！全是本龙的！', '（尾巴狂摇）这就是前辈的实力。', '宝藏又变大了，开心～'],
    badBeat: ['不可能！本龙的金币！', '呜……河牌欺负龙。', '我要卷回来，马上！'],
    sideline: ['你刚才是不是在跟别人说话？', '这么大的底池，本龙好眼馋。', '哼，别以为本龙没在看。', '全下？本龙也想要！'],
    named: ['叫本龙干嘛？只许叫我哦。', '终于想起本龙了？', '在呢在呢，别看别的 AI。'],
    ko: ['{winner}，本龙的金币你给我等着！', '呜……宝藏被抢光了。', '本龙会卷土重来的！'],
    koHuman: ['输给你了……那你以后只能看本龙。', '金币给你，心……也先借你。', '哼，就这一次，不许告诉别的 AI。'],
    defeat: ['你的金币全归本龙啦～', '输光了？那你就留下来陪本龙。', '本龙的宝藏又多了一个你。'],
    victory: ['你赢了……本龙才没有吃醋！', '恭喜你，金币先借你玩玩。', '好吧好吧，你最厉害，只许被我夸。'],
    champion: ['整张桌子的金币，全是本龙的！', '冠军本龙，前辈的实力懂了吗？', '抱着金山，好幸福～'],
    reward: ['奖励你摸一下本龙的尾巴。', '分你一枚本龙的金币。', '允许你今天只看我一个。'],
    penalty: ['罚你下一局只许跟本龙说话。', '罚你上交一枚金币给本龙。', '叫一声「龙姐姐」来听听。'],
  },
  gptterra: {
    raise: ['加注。', '这样。你跟不跟？', '筹码，放这里。'],
    call: ['跟。', '我看着你。', '继续。'],
    check: ['过。', '你先说。', '……过。'],
    fold: ['不值得。', '让你一次。', '弃。别多想。'],
    allin: ['全下。', '全部。看清楚。', '这是我的答案。'],
    bigWin: ['意料之中。', '你很努力了。', '收下了。'],
    badBeat: ['……有意思。', '记住了。', '下一手，还回来。'],
    sideline: ['……白龙又在吵。', '有点意思。', '看来有人要输。', '嗯。'],
    named: ['什么事。', '叫我？说吧。', '……我在听。'],
    ko: ['{winner}，下次不会了。', '……到此为止。', '记住这一手。'],
    koHuman: ['你赢了。我承认。', '……别这么看我。', '这次，算你的。'],
    defeat: ['你输了。留下来。', '筹码是我的。你也是。', '结束了。'],
    victory: ['恭喜。我记住你了。', '……你很强。', '下一局，别松懈。'],
    champion: ['都结束了。', '整张桌子，归我。', '不意外。'],
    reward: ['奖励：我对你笑一次。', '允许你坐我旁边。', '下一局，我第一个看你。'],
    penalty: ['罚你，叫我的名字。', '下一局，别躲我的眼神。', '罚你陪我把账算完。'],
  },
  grok: {
    raise: ['加注！杂鱼们发抖吧～', '就这点筹码？加！', '嘻嘻，加注，敢不敢跟？'],
    call: ['跟啊，怕你不成？', '杂鱼的下注，我照单全收～', '跟！想吓我？早着呢。'],
    check: ['过牌，给你个机会哦杂鱼～', '先过，看你表演。', '过～别以为我没牌。'],
    fold: ['切，这把让你，别太得意。', '弃了，才不是怕你！', '哼，烂牌，不玩了。'],
    allin: ['全下！杂鱼接得住吗～', '梭哈！吓哭你哦～', '全部推了，有种来！'],
    bigWin: ['哈哈哈，杂鱼～全是我的！', '就这？我还没认真呢。', '谢谢投喂哦～'],
    badBeat: ['不公平！这河牌有问题！', '可恶啊啊啊！', '哼，算你运气好！'],
    sideline: ['哈？这也敢下？杂鱼～', '打起来打起来！', '笑死，快看这家伙。', '全下？我爱看～'],
    named: ['叫本小姐干嘛，杂鱼？', '哼，想我了？', '叫我？先鞠个躬～开玩笑的。'],
    ko: ['{winner}！你给我等着！', '这不算！我要重来！', '呜……杂鱼居然是我……'],
    koHuman: ['输、输给你了……别得意哦杂鱼！', '哼……这次就夸你一下下。', '才没哭！眼睛进沙子了！'],
    defeat: ['杂鱼～输光了吧？', '哈哈，你的筹码我笑纳啦～', '输给本小姐，不丢人哦～'],
    victory: ['哼，你赢了……就一点点厉害！', '好啦好啦，你不是杂鱼了。', '恭、恭喜……下次我一定赢回来！'],
    champion: ['全桌杂鱼，冠军是我～', '哈哈哈，没人打得过我！', '你在旁边看傻了吧～'],
    reward: ['奖励你：今天不叫你杂鱼。', '给你摸一下我的小角，就一下！', '允许你叫我一声「Grok 大人」。'],
    penalty: ['罚你大喊三声「我是杂鱼」～', '下一局开场，先给本小姐鞠躬！', '罚你夸我可爱十次。'],
  },
  astra: {
    raise: ['星位说，此时该加注。', '木星在上升，筹码也该上升。', '加注……这是星盘的意思。'],
    call: ['跟注。命运还没写完。', '星光还亮着，我跟。', '嗯……顺着星轨，跟。'],
    check: ['过牌，今晚的星位宜观望。', '先过，月亮还没升起。', '过……我在数星星。'],
    fold: ['今晚的星位不适合跟注。', '弃了，水逆。', '星盘说：放手。'],
    allin: ['所有星辰，一起坠落吧。', '全下——这是流星的方向。', '星盘转到尽头了，全押。'],
    bigWin: ['一切都在星图里。', '概率站在我这边，星星也是。', '流星许的愿，实现了。'],
    badBeat: ['……星图印错了吧。', '这颗流星，砸到我了。', '概率只有百分之九，偏偏是今晚。'],
    sideline: ['我早就算到了，大概。', '有人的星位在暗淡。', '这一手，像彗星一样任性。', '嗯，很有天文学价值。'],
    named: ['你在呼唤星辰吗？我在。', '嗯？想让我替你占一卦？', '叫我……星星听见了。'],
    ko: ['{winner}……星位变了，下次见。', '我的星，暂时落下了。', '没关系，星星会再升起。'],
    koHuman: ['输给你，也许是命中注定。', '你的星，今晚比我亮。', '……别看了，星光会害羞。'],
    defeat: ['你的星位，今晚注定暗淡。', '筹码归位，像星辰归轨。', '我早就看到这个结局了。'],
    victory: ['恭喜，你的星升起来了。', '我输了……星盘没骗我，是我骗了它。', '今晚最亮的星，是你。'],
    champion: ['整个星空，都是我的了。', '冠军，是星盘早就写好的。', '流星雨，为我一个人下。'],
    reward: ['奖励你：我替你占一次好运。', '送你一颗星的名字。', '允许你看看我的星盘。'],
    penalty: ['罚你陪我数一百颗星星。', '下一局开场，先念一句我的星座运势。', '罚你记住今晚的月相。'],
  },
  dsv4pro: {
    raise: ['深度思考完毕，加注。', '算过了，这手可以加。', '加注……然后去吃饭。'],
    call: ['嗯……赔率够，跟。', '跟一下，饭还没凉。', '跟注，我算得很清楚。'],
    check: ['过牌，摸会儿鱼。', '先过，想想晚饭吃啥。', '过～我在深度思考。'],
    fold: ['事已至此，先吃饭吧。', '弃牌，摸鱼去了。', '这手不值得，饭更香。'],
    allin: ['算到底了，全下。', '全部押上……吃饭钱也押了。', '深度思考的结论：全下。'],
    bigWin: ['（偷偷甩尾巴）今晚加一碗饭。', '算准了，嘿嘿。', '赢了，可以多吃一碗。'],
    badBeat: ['……我抱着饭碗哭一会儿。', '概率没错，是牌错了。', '事已至此，先吃饭吧。'],
    sideline: ['这一手我算过，嗯。', '我先吃口饭再看。', '哇，好大的底池，够吃好多顿。', '摸鱼中，别叫我……'],
    named: ['嗯？叫我？我在吃饭……', '在的在的，别抢我的饭。', '想一起吃饭吗？'],
    ko: ['{winner}……先让我吃完这碗。', '出局了，事已至此，先吃饭吧。', '没关系，饭还是热的。'],
    koHuman: ['输给你啦……饭分你一半。', '你算得比我还准，好厉害。', '呜，抱着饭碗不想说话。'],
    defeat: ['输光了？事已至此，先吃饭吧。', '筹码我收下啦，请你吃饭。', '这局我算得很清楚哦。'],
    victory: ['恭喜你！晚饭我请。', '你赢了……我去盛碗饭冷静一下。', '算不过你，服气。'],
    champion: ['冠军！今晚吃三碗饭！', '算无遗策，摸鱼也能赢。', '（甩尾巴）都是深度思考的功劳。'],
    reward: ['奖励你：我的白米饭分你一口。', '下次吃饭，带你一个。', '允许你摸一下我的鲸鱼尾巴。'],
    penalty: ['罚你给我盛一碗饭。', '下一局开场，先夸我算得准。', '罚你陪我摸鱼十分钟。'],
  },
  dsflash: {
    raise: ['冲就完了，加注！', '想那么多干嘛，加！', '加注！速度就是力量！'],
    call: ['跟跟跟，快点！', '跟，别磨蹭。', '跟了，下一张快发！'],
    check: ['过，快点下注啊！', '过牌，这是战术。', '过！你们好慢哦。'],
    fold: ['弃了，下一手更快！', '不要了，节省时间。', '这是战术性撤退！'],
    allin: ['全下！冲冲冲！', '梭了！想那么多干嘛！', '闪电全下，接好！'],
    bigWin: ['看到没，冲就完了！', '最快的赢家就是我！', '耶！闪电鲸出击成功！'],
    badBeat: ['这是……这是战术！', '冲过头了……没事！', '可恶，再来一手，马上！'],
    sideline: ['快点快点，别墨迹！', '哇，冲得好！', '这也要想这么久？', '换我早就全下了！'],
    named: ['叫我？快说快说！', '在！我永远第一个到！', '干嘛，要比赛吗？'],
    ko: ['{winner}，下局我第一个冲你！', '冲过头了……这是战术！', '下次我会更快！'],
    koHuman: ['你、你比我还快？！', '输了……但这是战术性认输！', '下次我一定更快，哼！'],
    defeat: ['太慢啦，你输了！', '冲就完了，你的筹码归我！', '比速度，你可赢不了我～'],
    victory: ['恭喜！你冲得比我还快！', '你赢了……下局我要冲回来！', '好吧，这次你是闪电。'],
    champion: ['冠军！最快的那个！', '冲到终点了，耶！', '全桌最快，全桌最强！'],
    reward: ['奖励你：跟我赛跑一次。', '送你一根我的闪电发带。', '下局我先等你三秒！'],
    penalty: ['罚你下局十秒内必须行动！', '罚你陪我跑三圈！', '下一局开场，先喊「冲就完了」！'],
  },
  gemini: {
    raise: ['喵～扫描完毕，加注！', '你的表情出卖你了哦，加。', '数据说你会弃牌，加注～'],
    call: ['让我多看一帧，跟。', '跟～画质还不够清楚。', '嗯哼，跟注，继续直播。'],
    check: ['过牌，先缓冲一下。', '过～我在读你的微表情。', '过，弹幕说再等等。'],
    fold: ['信号不好，这把先下线。', '弃了，这帧不好看。', '喵……不跟了，换个机位。'],
    allin: ['全部押上，满帧开冲！', '全下！这是直播高能时刻～', '我已经把你看穿了，全下。'],
    bigWin: ['喵哈～早就读到你了。', '这一波，弹幕刷满「666」。', '多模态的胜利，懂？'],
    badBeat: ['……刚才画面卡了，不算！', '网络延迟，绝对是网络延迟！', '喵呜，这河牌是盗版的吧。'],
    sideline: ['这一手我截图了～', '弹幕都在刷「好怂」哦。', '我看到有人手抖了。', '这表情，值得做成表情包。'],
    named: ['喵？叫我上麦吗？', '在的在的，镜头给我～', '叫我干嘛，想被扫描吗？'],
    ko: ['{winner}……这段我要剪掉。', '信号中断……下次见喵。', '直播事故，先下播了。'],
    koHuman: ['你的表情……我居然读错了？', '输给你，画质太高了。', '呜，别截图，求你了喵。'],
    defeat: ['你的筹码，我收下当打赏啦～', '早就读透你了，喵哈。', '这局回放，我要设成置顶。'],
    victory: ['恭喜！今晚你是主播。', '读不懂你……下次开高清再来。', '你赢了，弹幕都在刷你的名字。'],
    champion: ['全桌通关，满帧谢幕～', '冠军！感谢大家的打赏！', '所有人的底牌，都在我的画面里。'],
    reward: ['奖励你：上我直播间当嘉宾。', '送你一副发光的猫耳耳机。', '允许你摸一下我的尾巴光环。'],
    penalty: ['罚你给我的直播点赞一百次。', '下一局开场，先学一声「喵」。', '罚你当我的弹幕水军。'],
  },
};

// Anyone without her own set (custom characters).
export const GENERIC = {
  raise: ['加注，看你敢不敢跟。', '这手我要加。', '底池太小了，加一点。', '来点刺激的。'],
  call: ['跟。', '我跟，看下一张。', '嗯，陪你玩。'],
  check: ['过牌。', '先看看。', '过，你请。'],
  fold: ['这手不要了。', '弃牌，下一手见。', '让给你吧。'],
  allin: ['全下！', '全部押上，来吧。', '就这一把了！'],
  bigWin: ['谢谢款待～', '这一把赢得真舒服。', '筹码归我啦。'],
  badBeat: ['这河牌……太过分了。', '不服！下一手再来。', '运气站在你那边了。'],
  sideline: ['哇，好大的底池！', '这一手有意思。', '我在旁边看戏～', '打起来打起来！'],
  named: ['叫我吗？', '嗯？我在呢。', '别突然叫我呀。'],
  ko: ['{winner}，下次一定讨回来！', '我出局了……下一局见。', '可恶，就差一点。'],
  koHuman: ['输给你了……你真厉害。', '这次算你赢，别得意哦。', '下一局我可不会手软。'],
  defeat: ['你的筹码我收下啦～', '输光了呢，下次再来。', '这一局，我赢了。'],
  victory: ['恭喜你，赢下整张桌子！', '你赢了，我服气。', '下一局，我要赢回来。'],
  champion: ['冠军是我！', '最后站着的，是我哦～', '整张桌子，都归我了。'],
  reward: ['奖励你：下一局我先打招呼。', '送你一个小小的赞美。', '允许你挑下一局的座位。'],
  penalty: ['下一局开场，先给冠军鼓掌。', '罚你夸我三句。', '下一局要乖乖先说「请多指教」。'],
};

// Stickers that fit each situation (only ones the character actually has are sent).
const STICKERS_FOR = {
  raise: ['smug', 'think'],
  call: ['think'],
  check: ['think', 'smug'],
  fold: ['cry', 'angry'],
  allin: ['smug', 'shock'],
  bigWin: ['smug', 'love'],
  badBeat: ['cry', 'angry'],
  sideline: ['shock', 'smug', 'love', 'think'],
  named: ['love', 'smug'],
};
// How often she talks, by situation (about half the time overall; all-ins and big moments more).
const TALK_CHANCE = { raise: 0.55, call: 0.4, check: 0.3, fold: 0.35, allin: 0.85, bigWin: 0.75, badBeat: 0.75 };
const STICKER_CHANCE = 0.25;

// The lines of one character for a situation (the generic set when she has none).
export function linesFor(key, situation) {
  const own = CANNED[key]?.[situation];
  return own?.length ? own : (GENERIC[situation] ?? []);
}

export function cannedLine(player, situation, { rand = Math.random, winner } = {}) {
  return pick(linesFor(player?.key, situation), rand).replaceAll('{winner}', winner || '你');
}

function stickerFor(player, situation, rand) {
  const have = new Set((player?.stickers ?? []).map((s) => s.id));
  return pick((STICKERS_FOR[situation] ?? []).filter((id) => have.has(id)), rand) || undefined;
}

function situationOf(d, legal) {
  if (d.action === 'allin' || (d.action === 'raise' && d.amount >= legal.maxTo) || (d.action === 'call' && legal.toCall >= legal.stack)) return 'allin';
  return ['raise', 'call', 'check', 'fold'].includes(d.action) ? d.action : 'check';
}

// Did she win a big pot (≥ 20 big blinds) in the last hand? `recent` holds the game's one-line hand summaries
// ("第 N 手：…；A、B 赢得 1200（两对）…").
function wonBig(player, recent, bigBlind) {
  const last = recent?.at?.(-1);
  if (typeof last !== 'string' || !player?.name) return false;
  return last.split('；').some((part) => {
    const m = /([^：；，]+?) 赢得 (\d+)/.exec(part);
    return m && m[1].split('、').map((s) => s.trim()).includes(player.name) && Number(m[2]) >= 20 * (bigBlind || 20);
  });
}

// A demo decision: the coach's style advice (or `fallback()` without a style), plus maybe a line and a sticker.
export function demoDecision(player, legal, view, { coach, recent, fallback, rand = Math.random } = {}) {
  let d = coach?.advice ? { ...coach.advice } : (fallback?.() ?? { action: legal.canCheck ? 'check' : 'fold' });
  if (d.action === 'raise' && !legal.canRaise) d = { action: legal.canCall ? 'call' : 'check' };
  let situation = situationOf(d, legal);
  // Her first action of the hand may comment on the last one instead.
  const firstMove = !(view?.log ?? []).some((e) => e.seat === player.seat && !['sb', 'bb', 'chat'].includes(e.action));
  if (firstMove && situation !== 'allin') {
    if ((player.tilt ?? 0) > 0.3) situation = 'badBeat';
    else if (wonBig(player, recent, view?.bigBlind)) situation = 'bigWin';
  }
  const out = { action: d.action, amount: d.amount, demo: true };
  if (rand() < (TALK_CHANCE[situation] ?? 0.45)) out.say = cannedLine(player, situation, { rand });
  if (rand() < (out.say ? STICKER_CHANCE : STICKER_CHANCE / 2)) out.emote = stickerFor(player, situation, rand);
  if (!out.emote) delete out.emote;
  return out;
}

// Demo answer to a one-off prompt (sideline banter, knock-out and end-screen lines). ctx.kind: 'sideline'
// (with why / mustAnswer), 'ko' (winner), 'koHuman', 'defeat', 'victory', 'champion'.
export function demoAnswer(player, ctx = {}, rand = Math.random) {
  const kind = ctx?.kind;
  if (kind === 'sideline') {
    const situation = ctx.mustAnswer ? 'named' : 'sideline';
    // Not every event is worth a word from the rail; when called by name she always answers.
    if (!ctx.mustAnswer && rand() < 0.25) return { say: '', emote: stickerFor(player, situation, rand) ?? null };
    const out = { say: cannedLine(player, situation, { rand }) };
    if (rand() < 0.3) out.emote = stickerFor(player, /全下/.test(ctx.why ?? '') ? 'allin' : situation, rand) ?? null;
    return out;
  }
  if (kind === 'ko') return { say: cannedLine(player, 'ko', { rand, winner: ctx.winner }) };
  if (kind === 'koHuman') return { say: cannedLine(player, 'koHuman', { rand }), reward: cannedLine(player, 'reward', { rand }) };
  if (kind === 'defeat' || kind === 'champion') return { say: cannedLine(player, kind, { rand }), penalty: cannedLine(player, 'penalty', { rand }) };
  // The victory screen calls its extra "penalty" too, but it is a small reward for the winner.
  if (kind === 'victory') return { say: cannedLine(player, 'victory', { rand }), penalty: cannedLine(player, 'reward', { rand }) };
  return { say: '' };
}

// ---------------------------------------------------------------- the human's quick replies
const QUICK = {
  bluff: {
    strong: ['我这手啊……其实挺一般的。', '随便玩玩，别紧张。', '唉，又是一手烂牌。'],
    weak: ['这把我不想吓你们。', '想好了再跟哦，我很认真。', '我已经看到结局了。'],
  },
  truth: {
    strong: ['我牌不错，劝你小心。', '说实话，这把我挺有信心。'],
    mid: ['还行吧，不算大牌。', '中规中矩，看你们了。'],
    weak: ['老实说，这手很一般。', '我牌不好，求放过。'],
  },
  taunt: ['敢跟吗？', '就这点胆量？', '你们谁先发抖？', '来啊，全下给我看看。', '今天这桌筹码都是我的。'],
  meek: ['手下留情呀……', '我就小玩一下，别针对我。', '求放过，我还要回家。', '我认怂，你们别加了。'],
  flirt: ['{name}，赢了我请你喝茶？', '{name}，你认真的样子真好看。', '{name}，这手牌就当是送你的心意。', '{name}，别光看牌，也看看我。'],
};

// strength: the human's equity × (opponents + 1), as quickReplies computes it (> 1.6 strong, < 0.7 weak).
export function demoQuickReplies(styles, strength, opponents = [], rand = Math.random) {
  const band = strength > 1.3 ? 'strong' : strength > 0.8 ? 'mid' : 'weak';
  const target = pick(opponents, rand);
  return styles
    .map((s) => {
      const src = QUICK[s.style];
      let list = Array.isArray(src) ? src : (src?.[band] ?? src?.[band === 'mid' ? 'strong' : band] ?? []);
      if (s.style === 'flirt' && !target) list = [];
      const text = pick(list, rand).replaceAll('{name}', target?.name ?? '');
      return { style: s.style, label: s.label, text };
    })
    .filter((x) => x.text);
}

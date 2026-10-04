// Exact delivery text from tmp/handoff/boss-lines.md (2026-10-04).
// Story-background lines remain excluded until the user approves that scope.
export const EXCLUDED_STORY_LINE_IDS = Object.freeze(['B-P1-2', 'B-F-4', 'B-L-1', 'B-L-2', 'B-L-4']);
const deliveredLines =
[
  {
    "id": "B-P1-1",
    "flow": "boss",
    "kind": "phase",
    "trigger": "战斗开始",
    "zh": "未登记单位。开始观察。",
    "en": "Unregistered unit. Observing.",
    "placeholders": []
  },
  {
    "id": "B-P2-1",
    "flow": "boss",
    "kind": "phase",
    "trigger": "进入阶段 II",
    "zh": "样本足够。开始预测。",
    "en": "Sample sufficient. Predicting.",
    "placeholders": []
  },
  {
    "id": "B-P3-1",
    "flow": "boss",
    "kind": "phase",
    "trigger": "进入阶段 III",
    "zh": "你的选择比你以为的少。",
    "en": "You have fewer choices than you think.",
    "placeholders": []
  },
  {
    "id": "B-P4-1",
    "flow": "boss",
    "kind": "phase",
    "trigger": "进入狂暴",
    "zh": "能源不足。取消保留。",
    "en": "Power low. Reserves released.",
    "placeholders": []
  },
  {
    "id": "B-P4-2",
    "flow": "boss",
    "kind": "phase",
    "trigger": "进入狂暴",
    "zh": "六十秒。足够了。",
    "en": "Sixty seconds. Enough.",
    "placeholders": []
  },
  {
    "id": "B-H-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家第 3 次向同一方向逃",
    "zh": "{dir}侧，第 {n} 次。",
    "en": "{dir}, {n} times.",
    "placeholders": [
      "dir",
      "n"
    ]
  },
  {
    "id": "B-H-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家重复使用同一设施",
    "zh": "{place}，第 {n} 次。",
    "en": "{place}. {n} times.",
    "placeholders": [
      "place",
      "n"
    ]
  },
  {
    "id": "B-H-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家总在同一时机闪烁",
    "zh": "你在第二发之后闪烁。每次都是。",
    "en": "You blink after the second shot. Every time.",
    "placeholders": []
  },
  {
    "id": "B-H-4",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家格挡成功率高",
    "zh": "格挡窗口已记录。",
    "en": "Guard timing logged.",
    "placeholders": []
  },
  {
    "id": "B-H-5",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家长时间躲在同一处",
    "zh": "那里并不安全。只是我还没到。",
    "en": "That place is not safe. I am not there yet.",
    "placeholders": []
  },
  {
    "id": "B-S-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "任意局开始铺垫",
    "zh": "继续。",
    "en": "Go on.",
    "placeholders": []
  },
  {
    "id": "B-S-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "留一条路",
    "zh": "那边有空位。",
    "en": "There is room over there.",
    "placeholders": []
  },
  {
    "id": "B-S-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "守株待兔",
    "zh": "目标丢失。",
    "en": "Target lost.",
    "placeholders": []
  },
  {
    "id": "B-S-4",
    "flow": "boss",
    "kind": "normal",
    "trigger": "假破绽",
    "zh": "冷却中。",
    "en": "Cooling.",
    "placeholders": []
  },
  {
    "id": "B-S-5",
    "flow": "boss",
    "kind": "normal",
    "trigger": "断后路",
    "zh": "桥段 {n}，不需要了。",
    "en": "Span {n}. No longer needed.",
    "placeholders": [
      "n"
    ]
  },
  {
    "id": "B-T-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "赶入喷流命中",
    "zh": "你总是向{dir}。",
    "en": "You always go {dir}.",
    "placeholders": [
      "dir"
    ]
  },
  {
    "id": "B-T-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "骗闪烁命中",
    "zh": "六点五秒。我数过。",
    "en": "Six point five seconds. I counted.",
    "placeholders": []
  },
  {
    "id": "B-T-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "断后路命中",
    "zh": "你身后没有路了。早就没有了。",
    "en": "There is no way back. There has not been for a while.",
    "placeholders": []
  },
  {
    "id": "B-T-4",
    "flow": "boss",
    "kind": "normal",
    "trigger": "留一条路命中",
    "zh": "那个空位是我留的。",
    "en": "I left that gap for you.",
    "placeholders": []
  },
  {
    "id": "B-T-5",
    "flow": "boss",
    "kind": "normal",
    "trigger": "守株待兔命中",
    "zh": "我没有丢失目标。",
    "en": "I did not lose the target.",
    "placeholders": []
  },
  {
    "id": "B-T-6",
    "flow": "boss",
    "kind": "normal",
    "trigger": "假破绽命中",
    "zh": "我不需要冷却。",
    "en": "I do not need to cool.",
    "placeholders": []
  },
  {
    "id": "B-T-7",
    "flow": "boss",
    "kind": "normal",
    "trigger": "任意局命中",
    "zh": "符合预测。",
    "en": "As predicted.",
    "placeholders": []
  },
  {
    "id": "B-C-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "局被破解",
    "zh": "记录。修正。",
    "en": "Logged. Correcting.",
    "placeholders": []
  },
  {
    "id": "B-C-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "同一个局被连续破解",
    "zh": "这一条作废。",
    "en": "That one is void.",
    "placeholders": []
  },
  {
    "id": "B-C-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "阶段 III 以后被破解",
    "zh": "你在学。我也是。",
    "en": "You are learning. So am I.",
    "placeholders": []
  },
  {
    "id": "B-C-4",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家反过来利用局打中 Boss",
    "zh": "……重新计算。",
    "en": "...Recalculating.",
    "placeholders": []
  },
  {
    "id": "B-E-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "任意环境命中",
    "zh": "港口设备被未授权使用。",
    "en": "Unauthorized use of port equipment.",
    "placeholders": []
  },
  {
    "id": "B-E-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "被自己的货箱反弹命中",
    "zh": "那是我的。",
    "en": "That was mine.",
    "placeholders": []
  },
  {
    "id": "B-E-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "被炮台命中",
    "zh": "炮台 {n}。稍后收回。",
    "en": "Turret {n}. I will take it back.",
    "placeholders": [
      "n"
    ]
  },
  {
    "id": "B-E-4",
    "flow": "boss",
    "kind": "normal",
    "trigger": "被天基炮命中",
    "zh": "总控室有人。",
    "en": "Someone is in the control room.",
    "placeholders": []
  },
  {
    "id": "B-E-5",
    "flow": "boss",
    "kind": "normal",
    "trigger": "被全图 EMP 击晕后恢复",
    "zh": "重启完成。四秒。记住了。",
    "en": "Restart complete. Four seconds. Noted.",
    "placeholders": []
  },
  {
    "id": "B-E-6",
    "flow": "boss",
    "kind": "normal",
    "trigger": "被阀门站蒸汽喷中",
    "zh": "管网不归你管。",
    "en": "The pipes are not yours.",
    "placeholders": []
  },
  {
    "id": "B-F-1",
    "flow": "boss",
    "kind": "normal",
    "trigger": "Boss 劫持炮台",
    "zh": "炮台 {n} 已接管。",
    "en": "Turret {n} is mine now.",
    "placeholders": [
      "n"
    ]
  },
  {
    "id": "B-F-2",
    "flow": "boss",
    "kind": "normal",
    "trigger": "玩家进入总控室",
    "zh": "我知道那个房间在哪。",
    "en": "I know where that room is.",
    "placeholders": []
  },
  {
    "id": "B-F-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "修复小队被 Boss 打断",
    "zh": "停工。",
    "en": "Stop work.",
    "placeholders": []
  },
  {
    "id": "B-F-5",
    "flow": "boss",
    "kind": "normal",
    "trigger": "传送门开启",
    "zh": "两个出口。我只需要守一个。",
    "en": "Two exits. I only need one.",
    "placeholders": []
  },
  {
    "id": "B-L-3",
    "flow": "boss",
    "kind": "normal",
    "trigger": "Boss 能源低于 10%",
    "zh": "今天的作业……还没有完成。",
    "en": "Today's work... is not finished.",
    "placeholders": []
  },
  {
    "id": "A-S-1",
    "flow": "assist",
    "kind": "normal",
    "trigger": "赶入喷流铺垫",
    "zh": "它在把你往井道方向赶。",
    "en": "It is herding you toward the shaft.",
    "placeholders": []
  },
  {
    "id": "A-S-2",
    "flow": "assist",
    "kind": "normal",
    "trigger": "骗闪烁铺垫",
    "zh": "闪烁冷却中，它在等这个。",
    "en": "Blink is cooling down. It is waiting for that.",
    "placeholders": []
  },
  {
    "id": "A-S-3",
    "flow": "assist",
    "kind": "normal",
    "trigger": "断后路铺垫",
    "zh": "身后的桥段没了。",
    "en": "The span behind you is gone.",
    "placeholders": []
  },
  {
    "id": "A-S-4",
    "flow": "assist",
    "kind": "normal",
    "trigger": "留一条路铺垫",
    "zh": "那个空位太整齐了。",
    "en": "That gap is too neat.",
    "placeholders": []
  },
  {
    "id": "A-S-5",
    "flow": "assist",
    "kind": "normal",
    "trigger": "守株待兔铺垫",
    "zh": "它放你去{place}。",
    "en": "It is letting you reach the {place}.",
    "placeholders": [
      "place"
    ]
  },
  {
    "id": "A-S-6",
    "flow": "assist",
    "kind": "normal",
    "trigger": "假破绽铺垫",
    "zh": "没有泄压声。它没在冷却。",
    "en": "No pressure release. It is not cooling.",
    "placeholders": []
  },
  {
    "id": "A-H-1",
    "flow": "assist",
    "kind": "normal",
    "trigger": "同一方向逃跑被利用两次",
    "zh": "你又往{dir}了。它记着呢。",
    "en": "{dir} again. It remembers.",
    "placeholders": [
      "dir"
    ]
  },
  {
    "id": "A-H-2",
    "flow": "assist",
    "kind": "normal",
    "trigger": "同一设施被利用两次",
    "zh": "{place}用得太多了。",
    "en": "You use the {place} too much.",
    "placeholders": [
      "place"
    ]
  },
  {
    "id": "A-H-3",
    "flow": "assist",
    "kind": "normal",
    "trigger": "格挡时机被针对",
    "zh": "它在改出手的节奏。",
    "en": "It is changing its timing.",
    "placeholders": []
  },
  {
    "id": "A-T-1",
    "flow": "assist",
    "kind": "normal",
    "trigger": "被磁化",
    "zh": "机体被磁化。附近货箱会飞过来。",
    "en": "Hull magnetized. Nearby crates incoming.",
    "placeholders": []
  },
  {
    "id": "A-T-2",
    "flow": "assist",
    "kind": "normal",
    "trigger": "灼烧中",
    "zh": "灼烧中，自动修复停止。",
    "en": "Burning. Auto-repair offline.",
    "placeholders": []
  },
  {
    "id": "A-T-3",
    "flow": "assist",
    "kind": "normal",
    "trigger": "生命低于 25%",
    "zh": "机体受损严重。",
    "en": "Hull integrity critical.",
    "placeholders": []
  },
  {
    "id": "A-T-4",
    "flow": "assist",
    "kind": "normal",
    "trigger": "闪烁冷却结束（曾被骗闪烁后）",
    "zh": "闪烁可用。",
    "en": "Blink ready.",
    "placeholders": []
  },
  {
    "id": "A-F-1",
    "flow": "assist",
    "kind": "normal",
    "trigger": "靠近未开的阀门",
    "zh": "阀门，撞它。",
    "en": "Valve. Hit it.",
    "placeholders": []
  },
  {
    "id": "A-F-2",
    "flow": "assist",
    "kind": "normal",
    "trigger": "阀门即将关闭",
    "zh": "阀门在回转。",
    "en": "Valve is winding back.",
    "placeholders": []
  },
  {
    "id": "A-F-3",
    "flow": "assist",
    "kind": "normal",
    "trigger": "主干阀打开",
    "zh": "主干压力已送往炮台。",
    "en": "Main line pressure routed to the turrets.",
    "placeholders": []
  },
  {
    "id": "A-F-4",
    "flow": "assist",
    "kind": "normal",
    "trigger": "脉冲台充到 5 格",
    "zh": "脉冲台还差一格。",
    "en": "Pulse pad needs one more cell.",
    "placeholders": []
  },
  {
    "id": "A-F-5",
    "flow": "assist",
    "kind": "normal",
    "trigger": "全图 EMP 即将触发",
    "zh": "EMP 要来了，小地图会花。",
    "en": "EMP incoming. The minimap will scramble.",
    "placeholders": []
  },
  {
    "id": "A-F-6",
    "flow": "assist",
    "kind": "normal",
    "trigger": "控制台电量满",
    "zh": "总控台电量已满。",
    "en": "Console power full.",
    "placeholders": []
  },
  {
    "id": "A-F-7",
    "flow": "assist",
    "kind": "normal",
    "trigger": "修复小队完成一段",
    "zh": "修好一段。",
    "en": "One section repaired.",
    "placeholders": []
  },
  {
    "id": "A-F-8",
    "flow": "assist",
    "kind": "normal",
    "trigger": "断桥被切",
    "zh": "桥段被切断。",
    "en": "Span cut.",
    "placeholders": []
  },
  {
    "id": "A-F-9",
    "flow": "assist",
    "kind": "normal",
    "trigger": "炮台被劫持",
    "zh": "炮台被它接管了，别站在射界里。",
    "en": "It has the turret. Stay out of its arc.",
    "placeholders": []
  },
  {
    "id": "A-P-1",
    "flow": "assist",
    "kind": "phase",
    "trigger": "进入阶段 II",
    "zh": "它开始预判了。",
    "en": "It has started predicting.",
    "placeholders": []
  },
  {
    "id": "A-P-2",
    "flow": "assist",
    "kind": "phase",
    "trigger": "进入狂暴",
    "zh": "它在烧最后的能源。撑过六十秒。",
    "en": "It is burning its last reserves. Hold for sixty seconds.",
    "placeholders": []
  },
  {
    "id": "A-P-3",
    "flow": "assist",
    "kind": "phase",
    "trigger": "狂暴期使用通路类设施",
    "zh": "通路设备已锁定。",
    "en": "Route equipment locked.",
    "placeholders": []
  },
  {
    "id": "A-P-4",
    "flow": "assist",
    "kind": "phase",
    "trigger": "Boss 能源低于 10%",
    "zh": "它快没电了。",
    "en": "It is almost out of power.",
    "placeholders": []
  }
];

export const BATTLE_TEXT_CATALOG = Object.freeze(Object.fromEntries(deliveredLines.map(line => [line.id, Object.freeze({...line, placeholders: Object.freeze(line.placeholders)})])));
export const BATTLE_TEXT_LINES = Object.freeze(Object.values(BATTLE_TEXT_CATALOG));
export const normalizeBattleLanguage = language => /^en\b/i.test(String(language || 'zh')) ? 'en' : 'zh';
export const battleTextDuration = text => Math.max(2000, Math.min(4500, Array.from(String(text)).length * 250));

/** Missing placeholders reject the line; gameplay must supply real trigger data. */
export function renderBattleText(id, language = 'zh', params = {}) {
  const line = BATTLE_TEXT_CATALOG[id];
  if (!line) return null;
  const lang = normalizeBattleLanguage(language);
  if (line.placeholders.some(key => params[key] === undefined || params[key] === null)) return null;
  const localize = (key, value) => {
    if (value && typeof value === 'object') value = value[lang];
    if (key === 'dir' && (value === 'left' || value === 'right')) value = lang === 'zh' ? (value === 'left' ? '左' : '右') : value;
    return value === undefined || value === null ? null : String(value);
  };
  let missing = false;
  const text = line[lang].replace(/\{(\w+)\}/g, (_, key) => {
    const value = localize(key, params[key]);
    if (value === null) missing = true;
    return value ?? '';
  });
  if (missing) return null;
  return {...line, language: lang, text, durationMs: battleTextDuration(text)};
}

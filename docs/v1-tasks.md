# 0.1 实施队列｜给编码工具逐卡执行

直接把下面这段交给实现工具，第一次做 01–03，确认可操作后再继续。**不要把 01–10 合成一次交付。**

> 请读取 README.md、docs/v1.md、docs/v1-tasks.md、data/demo-v1.json 和 assets/manifest.json，先运行 node tools/check-v1.mjs。仅执行交付 A 的 01、02、03，按顺序逐卡实现和测试，每卡独立记录变更与回退点。根目录交付 index.html；使用原生 JS、Canvas 2D，无构建器。交付时告诉我如何启动、修改了哪些文件、哪些自动测试及实际浏览器操作通过、哪些没测。不要提前实现后续功能，不要覆盖资源、改规则或用假按钮占位。

第二次把执行范围换成 **B：04–06**，第三次换成 **C：07–10**。若中途停下，下次从第一张未通过的卡继续。允许在同一次交付中依次完成多卡，不得在前一张测试失败时往后堆功能。

## 统一约束

- 每卡输入 = [规格](v1.md) + 上述配置/清单 + 依赖卡的输出；GDD.md 对照章节见卡片。接口按规格 §3，游戏交互按 §2，规则按 §4。所有路径相对项目根；下文 sim/、view/、platform/ 均在 src/ 下。
- **只改各卡列出的文件**和该卡 tests/NN-*.test.mjs；允许增量更新 docs/v1-results.md 记录验收。禁止修改 GDD、预览页、素材、生成器、配置、预检、测试夹具、其他卡的测试或无关文件；若发现配置问题，附复现与修改建议单独确认。禁止引入脚手架、编译依赖、大体量引擎或远程资源。
- 一卡一个可分离变更。开工前记下原有改动；失败只逆向撤回该卡自己的差异，不覆盖已有工作。如后续卡已依赖，按相反顺序回退。标注「回退」的是应恢复的可观察状态，不是删除整个文件夹。
- 预检始终执行；有测试后执行 node --test tests/*.test.mjs。对外可玩构建用 python3 -m http.server 8000 --bind 127.0.0.1 启动，访问 http://127.0.0.1:8000/ 。测试不使用 sleep 等待真实时间，直接喂固定步输入。没运行的检查必须标「未测」，不能只报语法通过。
- 记录模板：卡号 / 基线和变更文件 / 测试命令与结果 / 浏览器及视口 / 手动步骤和实测 / 未解决问题 / 回退点。**每个交付点至少由人实际试玩一次**。

## A｜可以操控的教会训练场

### 01 · 把现有素材变成可启动场景

**依赖**：无，GDD §9。**允许修改**：index.html、styles.css、src/main.js、platform/assets.js、view/canvas.js、view/hud.js。

- 加载配置和资源，按脚点画教会、地面、单向台、主角和武器，先不放活动敌人。开局按钮和失败重试可点。素材与运行入口分离，预览页不能成为游戏入口。
- **验收**：执行预检；在宽屏和窄窗口各检查一次比例、脚底、手柄连接。浏览器临时阻止一张图应仍有占位；阻止配置请求会解释原因并可重试。**回退**：恢复仅有 preview.html 的素材包。

### 02 · 时间、输入与重开

**依赖**：01，GDD §1.1。**允许修改**：src/main.js、platform/input.js、platform/clock.mjs、sim/world.mjs、view/hud.js、index.html、styles.css。

- 实现唯一 RAF、模拟 tick、按键采样、暂停恢复、R 重置。装配 createWorld 和 step，动作逻辑留在后续卡。调试开关先显示 tick、当前按键。
- **自动**：给 30/60/120Hz 各一秒总输入应各走 60 步；250ms 卡顿只补 5 步；短点按不丢，补 3 步只产生 1 次按下。新世界的集合不能共享。**人工**：按住 D 切出再回来，继续后不黏键；重置 10 次仍只有一个时钟。**回退**：01 静态场景。

### 03 · 跳跃和冲刺手感

**依赖**：02，GDD §1.2。**允许修改**：sim/world.mjs、sim/motion.mjs、sim/actions.mjs、sim/events.mjs、view/canvas.js、view/hud.js。

- 实现跑跳落地、土狼、跳跃缓冲、冲刺与跑步切帧。用调试层画脚点和速度。只在本卡实现移动，战斗层先保持 idle。
- **自动**：离台首个空中步记为 0，步 6 能起跳、7 不能；主动起跳不能二跳。落地前第 6 步按跳一次生效。长跳上升约 200–210px，短跳更低。无遮挡冲刺移动 112px，起步后第 26 步禁止、第 27 步地面允许。
- **人工 A**：从下方跳上两个平台，松开提前落下，空冲不穿墙；暂停、重开后位置正确。**回退**：02 可启动、可重置。

## B｜不靠枪也能赢的战斗

### 04 · 快刀动作和统一命中

**依赖**：03，GDD §1.4、§2.2。**允许修改**：sim/world.mjs、sim/combat.mjs、sim/actions.mjs、sim/events.mjs、view/canvas.js、view/hud.js、src/main.js。

- 添加静止骑士作为本卡靶子，显示双方 HP。实现轻击三段、重击、受击保护、命中事件。敌人 HP 为 0 停止扣血，可 R 重置。
- **自动**：首刀 age=4、5、8、9 分别为前摇、有效、有效、后摇；持续重叠只扣 8。三连命中总计 32；蓄满重击 30；取消蓄力不出刀。背向和站在台上打不到地面靶。
- **人工**：反向挥刀武器不脱手，刀身和有效期一致，无限长按不自动连打。**回退**：A。

### 05 · 会预警的骑士和死亡

**依赖**：04，GDD §7。**允许修改**：sim/knight.mjs、sim/world.mjs、sim/combat.mjs、sim/events.mjs、sim/actions.mjs、view/canvas.js、view/hud.js、src/main.js、index.html、styles.css。

- 骑士由静止切到唤醒、追击、前摇、攻击、后摇，循环出招。接入敌方伤害、死亡/胜利、简版结算和重开。此卡只提示闪避，不显示尚未实现的 Q。
- **自动**：出生不追击；第一击前有完整预警；按重劈、重劈、推撞循环且攻击不追踪转身。受击后第 38 步免伤，39 步可再扣。双方同时归零为 lost，之后 step 不再产出奖励。
- **人工**：贴近后后撤引诱落空，绕背近战反击；站立不动会死亡；无枪可打赢。**回退**：04 静态靶。

### 06 · 可听见也能静音的反馈

**依赖**：05，GDD §9.4、§10。**允许修改**：platform/audio.js、platform/assets.js、src/main.js、view/canvas.js、view/hud.js、index.html、styles.css。

- 音频在首次手势恢复后解码；只消费事件，挥砍弧线、命中火花、受击闪白、两种不同预警、结果音。预先保持一个上下文，重来停止上轮声源。
- **自动**：用假的音频输出接收两步事件，确保每次举剑只播一次，静音不改变 World。**人工 B**：静音打一局，再开音打一局；两次都能分清招式。连续重开不叠音。**回退**：05 无声决斗。

## C｜完整的 0.1 战斗训练

### 07 · 枪反纯判定和射击接线

**依赖**：06，GDD §2.3–2.4。**允许修改**：sim/shot.mjs、sim/actions.mjs、sim/knight.mjs、sim/events.mjs、sim/world.mjs、sim/combat.mjs、view/canvas.js、view/hud.js、platform/audio.js。

- 先复制下方测试为 tests/07-shot.test.mjs，再实现 resolveShot 和 Q。成功当步撤销重劈、冻结、建立 counter，窗口超时正常收招。空弹只提示，无负数。此卡可用 R 重来补给。
- **自动**：14 行夹具全部通过。补测 move=null，以及玩家动作被锁时按 Q 不扣弹、按住不连发、成功当步敌人不得造成伤害。**人工**：观察空心→点亮→斩击，试出过早、成功、过晚、不可反和空弹。**回退**：B。

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveShot } from '../src/sim/shot.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const cfg = read('../data/demo-v1.json');
const table = read('./fixtures/shot-v1.json');
for (const {name,input,expect} of table.cases) {
  test(name, () => {
    const before = Object.freeze({...table.defaults, ...input});
    const r = resolveShot(before, cfg);
    assert.deepEqual([r.kind,r.ammo,r.madness,r.lockTicks],expect);
  });
}
```

### 08 · 手动处决，禁止自动触发

**依赖**：07，GDD §2.5。**允许修改**：sim/actions.mjs、sim/world.mjs、sim/combat.mjs、sim/resources.mjs、sim/events.mjs、view/canvas.js、view/hud.js、platform/audio.js。

- 显示倒计时和处决提示，支持停顿期间单击。占用窗口、播放处决、最后一步结算。优先级高于普通轻击。无输入必须恢复骑士战斗。
- **自动**：若 T=100 成功，4 个冻结步后 tick 仍是 101；在 101、154 分别独立试验都能处决，155 不能。连续点击不重复获益。用初始值完成一次后断言骑士 55 HP、4 弹、11 疯狂；起始 80 HP 可回到 84，满血不溢出。**人工**：故意放弃第一次，第二次成功处决。**回退**：07 只有反制。

### 09 · 近战回弹和训练反馈

**依赖**：08，GDD §2.6、§3.3。**允许修改**：sim/resources.mjs、sim/world.mjs、sim/events.mjs、view/hud.js、styles.css。

- 按确认命中结算，不按动画次数算。始终显示弹匣和补弹进度，明确疯狂为计数预览。空弹教学、奖励数字和结算统计使用真实事件。
- **自动**：0 弹下三次独立第一段命中得 1，完整三连得 2；挥空、重复有效步、枪击不计进度；5 弹完整三连只增加 1；连续按 Q 不出现负数。疯狂不小于零、不超过 100。**人工**：打空短铳，不重开靠近战回弹再枪反。**回退**：08 只靠处决回弹。

### 10 · 调试、回放和发布验收

**依赖**：09，GDD §12。**允许修改**：src/main.js、view/canvas.js、view/hud.js、index.html、styles.css、docs/v1-results.md；不为通过测试修改战斗逻辑，发现错误回原卡修。

- 补只读调试显示、最近 10 次 Q、失败归因与结果面板。测试录入固定步输入，跑同一世界两次比对 HP、位置、动作、弹药、疯狂及事件序列，不要求实现游戏内录像功能。
- **自动**：同一份输入在 30/60/120Hz 的时钟驱动下，按模拟步投递，三次结果相同。正常、受击中、枪反停顿中、处决中、死亡后重开均等价于 createWorld。全量 node --test 通过。
- **人工 C**：普通和窄窗口、静音、失焦暂停、纯近战胜利、空弹恢复、处决击杀、死亡重开逐项验收。调试关掉后不暴露碰撞框。保存实测结果与未测项目。**回退**：09 可玩的训练版。

## 拒收条件

只有截图或预览页、遗漏实际游戏入口、必须使用调试热键才能过关、空弹后卡死、音频不可用就无法启动、一次 Q 结算两次、重复重开叠加事件、刷新率改变判定、在测试里复制规则而非调用生产模块，任一项出现都不交下一阶段。

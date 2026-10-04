# 现有 BGM 与响度报告

日期：2026-10-01。状态：已实现待验收；现有素材完整保留。

## 结论

三首 MP3 都是已混合的双声道成品，没有原始工程或独立声部。现有文件不能直接拆出可信的铺底、打击、旋律三轨；自动源分离最多生成估计声部，可能有串音和相位损伤，且本阶段没有制作这些新音频。它们适合引擎切换示例或备选完整 BGM，尚不能视为同曲同调同速的正式分层。

总纲建议 120 BPM / 4/4，当前歌曲未提供 BPM、小节起点、调性和循环点。自动节奏候选各异，不能证明三首同速；调性未可靠测得，不能证明同调。建议用户决定保留其中一首并获取原生成服务的分轨/工程，或另做同曲分轨。许可均待用户确认，详见 `assets/audio/LICENSES.md`。

## 三首 BGM

| 文件 | 时长 | integrated LUFS | sample peak dBFS | 4× true peak 估计 dBTP | 自动 BPM 候选 | 调性 |
|---|---:|---:|---:|---:|---|---|
| `Iron_Liturgy.mp3` | 173.113s | -12.49 | 0.36 | 0.48 | 100, 75, 150, 115.4 | 未可靠测得 |
| `The_Weight_of_Stone.mp3` | 59.324s | -13.26 | 0.03 | 0.03 | 75, 150, 100, 60 | 未可靠测得 |
| `boss_bgm_protocol_for_nothing.mp3` | 108.994s | -14.05 | -0.39 | -0.38 | 69.8, 176.5, 127.7, 100 | 未可靠测得 |

BPM 候选来自 10ms RMS 正向起音的自相关，相关系数较弱，含半速/倍速歧义，未经人工打拍。不是可以用于正式小节同步的节拍网格；不要把首选候选当作已确认速度。三个文件长度也都不是 120 BPM 下 8 或 16 小节（16s / 32s）的整倍数，没有已验证的无缝循环点。引擎示例的 120 BPM 仅验证调度数学，不证明原音轨节拍已对齐。

## 峰值、响度与爆音风险

`Iron_Liturgy` 解码后有 214 个达到或超过数字满幅的样本，sample peak +0.363dBFS；`The_Weight_of_Stone` 有 1 个，+0.026dBFS。MP3 解码的重建峰值可能高于原编码峰值，因此这不单独证明原始制作已削波，但不能以原音频 unity gain 宣称“没有爆音”。引擎应保留输出余量；需对实机混合录音再次测量，并由用户试听判断异常。

其余 38 文件的解码样本未达到满幅。WAV 音效 integrated LUFS 约 -23.39 至 -7.78，动态差异明显；三首音乐约 -14.05 至 -12.49，三段机体底噪约 -15.07 至 -14.04。音乐叠层、爆炸并发、预警和玩家反馈都可能合成额外峰值，单文件峰值不能替代最终输出验收。

总纲规定优先级与预警时约 -6dB ducking，**没有给绝对 LUFS 区间**。因此本报告不声称满足不存在的响度区间。可先以音乐 -20 至 -16 LUFS、环境 -30 至 -24 LUFS、常规短音效 -24 至 -14 LUFS、预警/重击按可辨识性调整，并预留至少 -1dBTP 输出余量作为待用户试听的工程参考；这些范围不是用户批准标准，短瞬态音效不宜只按 integrated LUFS 均一化。

短样本/循环尾部的非零电平已登记，不能仅靠峰值排除点击声；原素材不修改，播放与停止应平滑淡入淡出，实际接缝需试听。

## 测量方式与限制

用 Microsoft Edge WebAudio 解码、统一到 48kHz；BS.1770 的 K 加权系数、400ms 窗 / 100ms 步长、-70 LUFS 绝对门限及相对 -10 LU 门限。短于 400ms 的样本把缺失窗口视为静音。RMS 按整段双声道均方计算。true peak 为 24-tap Blackman 窗 sinc 的 4× 插值估计，非认证仪表；没有计算 LRA。预装 Playwright ffmpeg 只有视频解码/编码，无音频解码和 ebur128，未安装其他工具。

复测：设置 NODE_PATH 指向现有 Playwright 依赖，运行 `node tools/analyze_audio.cjs`；只读音频并更新 `assets/audio/audio-analysis.json`，不生成或覆盖音频。脚本使用临时本地端口，不占用预览 8010。

## 全文件测量

| 文件 | 时长 s | LUFS-I | RMS dBFS | sample peak dBFS | 估计 dBTP | 满幅样本 |
|---|---:|---:|---:|---:|---:|---:|
| `assets/audio/Iron_Liturgy.mp3` | 173.113 | -12.49 | -14.27 | 0.36 | 0.48 | 214 |
| `assets/audio/The_Weight_of_Stone.mp3` | 59.324 | -13.26 | -14.27 | 0.03 | 0.03 | 1 |
| `assets/audio/boss_bgm_protocol_for_nothing.mp3` | 108.994 | -14.05 | -15.89 | -0.39 | -0.38 | 0 |
| `assets/audio/boss_core_shutdown_clean.wav` | 3.200 | -11.14 | -6.71 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_death_pulse_1_clean.wav` | 1.600 | -15.93 | -10.81 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_death_pulse_2_clean.wav` | 1.600 | -16.67 | -10.87 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_death_pulse_3_clean.wav` | 1.600 | -17.10 | -10.80 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_death_pulse_4_clean.wav` | 1.600 | -18.39 | -10.70 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_intro_reactor_wake_clean.wav` | 3.200 | -10.22 | -5.97 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_landing_impact_clean.wav` | 1.800 | -23.39 | -13.27 | -1.27 | -1.26 | 0 |
| `assets/audio/boss_machine_bed_phase_1_clean.wav` | 8.000 | -15.07 | -9.05 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_machine_bed_phase_2_clean.wav` | 8.000 | -14.52 | -9.06 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_machine_bed_phase_3_clean.wav` | 8.000 | -14.04 | -9.06 | -1.31 | -1.31 | 0 |
| `assets/audio/boss_phase_overload_clean.wav` | 2.000 | -10.52 | -7.97 | -1.31 | -1.31 | 0 |
| `assets/audio/destruction_charge_clean.wav` | 1.900 | -9.24 | -6.38 | -1.31 | -1.31 | 0 |
| `assets/audio/destruction_fire_clean.wav` | 1.500 | -19.73 | -13.89 | -1.21 | -1.18 | 0 |
| `assets/audio/drone_bomb_explosion_clean.wav` | 1.100 | -21.74 | -14.11 | -1.29 | -0.96 | 0 |
| `assets/audio/drone_bomb_fall_clean.wav` | 0.850 | -7.78 | -6.97 | -1.31 | -1.31 | 0 |
| `assets/audio/drone_locking_beep_clean.wav` | 0.945 | -10.27 | -10.69 | -1.31 | -1.31 | 0 |
| `assets/audio/drone_locking_beep_loop_clean.wav` | 0.945 | -10.27 | -10.69 | -1.31 | -1.31 | 0 |
| `assets/audio/gravity_collapse_clean.wav` | 1.000 | -13.20 | -9.05 | -1.17 | -1.17 | 0 |
| `assets/audio/gravity_loop_clean.wav` | 4.000 | -15.18 | -7.74 | -1.31 | -1.31 | 0 |
| `assets/audio/gravity_start_clean.wav` | 1.200 | -9.86 | -6.57 | -1.31 | -1.31 | 0 |
| `assets/audio/laser_charge_clean.wav` | 1.600 | -9.25 | -7.53 | -1.31 | -1.31 | 0 |
| `assets/audio/laser_fire_clean.wav` | 1.200 | -14.91 | -13.30 | -1.23 | -1.04 | 0 |
| `assets/audio/menacing_charge_clean.wav` | 0.900 | -10.06 | -6.50 | -1.31 | -1.31 | 0 |
| `assets/audio/menacing_dash_clean.wav` | 0.750 | -10.26 | -8.30 | -1.31 | -1.31 | 0 |
| `assets/audio/player_blink_clean.wav` | 0.420 | -8.83 | -7.61 | -1.31 | -1.31 | 0 |
| `assets/audio/player_dash_clean.wav` | 0.320 | -9.94 | -7.31 | -1.31 | -1.31 | 0 |
| `assets/audio/player_hurt_clean.wav` | 0.550 | -18.79 | -15.82 | -0.89 | -0.53 | 0 |
| `assets/audio/tree_barrier_break_clean.wav` | 0.800 | -21.46 | -15.80 | -1.36 | -0.80 | 0 |
| `assets/audio/tree_barrier_raise_clean.wav` | 0.900 | -9.67 | -7.68 | -1.31 | -1.31 | 0 |
| `assets/audio/tumie_aftershock_clean.wav` | 1.800 | -21.92 | -12.12 | -1.31 | -1.31 | 0 |
| `assets/audio/tumie_cut_impact_clean.wav` | 1.350 | -17.46 | -12.94 | -1.21 | -1.19 | 0 |
| `assets/audio/tumie_execution_charge_clean.wav` | 1.550 | -8.96 | -5.99 | -1.31 | -1.31 | 0 |
| `assets/audio/tumie_servo_warning_clean.wav` | 1.350 | -10.77 | -7.30 | -1.31 | -1.31 | 0 |
| `assets/audio/turret_deploy_clean.wav` | 0.800 | -19.29 | -15.74 | -1.40 | -1.36 | 0 |
| `assets/audio/turret_destroy_clean.wav` | 0.950 | -22.58 | -15.82 | -1.47 | -0.71 | 0 |
| `assets/audio/turret_shot_clean.wav` | 0.450 | -16.89 | -14.67 | -1.60 | -0.91 | 0 |
| `assets/vfx/anchor-guard-break/metal-break.wav` | 0.800 | -21.83 | -16.17 | -1.73 | -1.17 | 0 |

完整机器数据和 SHA-256：`assets/audio/audio-analysis.json`。试听页：`/tools/audio-audition.html`，可单独听全部现有音效、音乐、机体底噪与破防音；页内独立试听混音不等于实机引擎验收。


## 2026-10-04 CC0 原件与实际输出复测

新增六个Kenney原始CC0文件；未裁切、转码、归一化或合成。仅测量时由WebAudio统一解码至48kHz，方法沿用上文，短文件的400ms窗口补静音；不能据此把不同瞬态的LUFS直接当感知响度。原40文件及其旧测量SHA保持。

| 原文件 | 时长 s（测量解码） | LUFS-I 估计 | sample peak dBFS | 4×峰值估计 dBTP | 满幅样本 |
|---|---:|---:|---:|---:|---:|
| `lowThreeTone.ogg` | 1.017 | -12.71 | -0.543 | -0.543 | 0 |
| `error_007.ogg` | 0.192 | -17.68 | -0.256 | 0.388 | 0 |
| `impactMetal_heavy_000.ogg` | 0.165 | -23.97 | -0.924 | -0.909 | 0 |
| `impactMetal_medium_000.ogg` | 0.269 | -20.04 | -1.197 | -1.157 | 0 |
| `confirmation_001.ogg` | 0.290 | -13.33 | -0.927 | -0.927 | 0 |
| `error_001.ogg` | 0.162 | -17.67 | 0.760 | 0.760 | 2 |

`error_007.ogg`采样峰值低于0，但4×重建估计为+0.388dBTP；`error_001.ogg`的解码浮点样本/估计峰值为+0.760dB。Vorbis重建可能过冲，这不单独证明原编码已削波；也不能宣布这些原件unity gain下无爆音。保留原件与来源证据，由运行时音量和输出余量控制。原40与新增6项中最大测得/估计源峰值为+0.760dB；默认合成增益和上限0.8，在标量增益求和模型下给出约−1.18dBFS的幅值估计边界（20log10(0.8)+0.760）。该推算没有计入StereoPanner的双声道合成、播放率重采样或其他后处理，不能作为最终输出峰值保证；实际输出以上面测量方法和下面两段录音为证。另有单文件音量、空间衰减、预警压低作用。

| 实际输出 | 时长 | sample peak dBFS | RMS dBFS | 实际覆盖 |
|---|---:|---:|---:|---|
| `cc0-1004-natural-audio-core-live.webm` | 33.78s | −8.16 | −26.34 | 点击进入战斗、自然受击、真实F防御、自然短锁定预警、约−6dB压低、M暂停/恢复、R清理 |
| `cc0-1004-parry-audio-core-live.webm` | 6.42s | −10.03 | −27.11 | 重开进入战斗、自然突进前沿实际F，成功格挡计数+1与CC0金属音 |

两段均为1920×1080双声道实机，完整音轨解码检查未达到满幅；截图确有游戏画面，浏览器无错误。文件、逐段元数据、runtime输入记录及`*-check.json`留在工作树 `artifacts/audio/`。这轮未强制技能、未改生命/能源、未传送。长预警循环与UI失败音仅有解码/试听/夹具证明，不能冒充已录到自然实机。新两段没有阶段2/3；阶段转换沿用10月1日137秒录像（其既有加速能源参数已在README明确）。

复测新增原件：`node tools/analyze_audio.cjs --cc0`；原40测量不覆盖。`check_audio_cc0.mjs`、46行试听页检查、自然输入CC0运行时检查和两段整轨解码均通过。总纲仍没有绝对LUFS区间；音色适配、播放接缝、原件高频点击感以及最终响度由用户试听判断，不标为用户已通过。

## 2026-10-04 第二批十二份 CC0 测量

18份CC0（首批6＋本批12）全部按同一48kHz解码测量；旧40及首批6原字节/许可SHA固定不变。下面是原件测量，不是最终游戏混音，也不批准音色。

| key | 解码秒数 | LUFS-I估计 | sample peak dBFS | 4×估计 dBTP | 满幅或以上样本 |
|---|---:|---:|---:|---:|---:|
| `cc0_phantom_release` | 0.467 | -12.866 | -1.245 | -1.242 | 0 |
| `cc0_phantom_pass` | 0.467 | -11.403 | -1.051 | -1.044 | 0 |
| `cc0_rush_stop` | 0.489 | -20.789 | -0.811 | -0.805 | 0 |
| `cc0_structure_metal` | 0.635 | -21.414 | -0.942 | -0.942 | 0 |
| `cc0_energy_launch` | 0.677 | -17.974 | -0.324 | -0.277 | 0 |
| `cc0_missile_explosion` | 0.777 | -16.880 | -0.975 | -0.935 | 0 |
| `cc0_steam_erupt` | 1.846 | -25.372 | -12.475 | -12.475 | 0 |
| `cc0_steam_sustain` | 1.846 | -26.351 | -13.667 | -12.824 | 0 |
| `cc0_rain_far` | 27.000 | -17.607 | -4.644 | -4.641 | 0 |
| `cc0_rain_near` | 61.542 | -20.560 | -0.238 | -0.233 | 0 |
| `cc0_ocean_waves` | 234.995 | -14.550 | 0.000 | 0.257 | 79 |
| `cc0_structure_sheet` | 0.442 | -16.626 | 0.029 | 0.044 | 2 |

海浪原MP3有79个满幅样本，估计真峰值+0.257dBTP；金属片Vorbis解码+0.029dBFS/估计+0.044dBTP。压缩重建过冲与计数不能独自断定可听削波，也不能声称原件unity gain无爆音。运行时环境候选音量分别0.20/0.12/0.16，区域系数与ambience/master再缩放；原件不归一化。steam #1/#2仅约−25.37/−26.35LUFS、1.846秒，未经主观试听的持续压力感仍缺，禁止把低原片音量当重工业素材已到位。

新12件默认Mixer压力夹具的源峰值加权标量估计0.621254；含全部58件的保守同模型幅值上界0.873152，余量1.178dB。仍排除StereoPanner双声道合成、播放率重采样及后处理，不能保证最终输出峰值。总纲没有绝对LUFS合格区间，不能报告符合尚不存在的区间。

实际证据：18解码、首批/新CC0检查与58行试听/18原件实际播放已PASS，见本地 browser-window-2026-10-04T10-42-41-797Z.json/log。该窗口自然实机检查在M恢复后的D步骤失败（overview仍开），完整失败记录保留；输入检查补真实canvas焦点与实际时间推进断言，重录待排队。不能把上述解码/试听或旧录像充当控制台、字幕、新技能所有声音的自然实机覆盖。

## 第二批自然操作完整录音复验

ac4782f窗口next2-1004实际通过，完整新录音6.36秒、1920×1080、双声道；整轨解码sample peak−10.4119678dBFS，RMS−30.2754578dBFS。真实双D/Space/Q/F/M/R及自然预警约−6dB，M运输与声音冻结/恢复、R旧系统销毁且旧voice0，浏览器错误0。记录在artifacts/audio/next2-1004-runtime-check.json和next2-1004-audio-core-live-check.json，原next-1004输入FAIL继续保留。只证明这一实际片段输出未满幅，不推断全长海浪、所有技能/Console/字幕组合或主观无点击。

阶段首轮phase-fixture-1004保留为FAIL，虽然实际记录phase1→2/phase2→3及预警压低，末尾HP0、第三底噪淡入和存活检查未完成。它是明确能源速度fixture，不替代正常12分钟战斗和正式控制台。

## 第二批阶段录像完整整轨测量

| 新实机文件 | 秒数 | 完整解码sample peak dBFS | RMS dBFS | 实际范围 |
|---|---:|---:|---:|---|
| next2-1004-audio-core-live.webm | 6.36 | −10.411968 | −30.275458 | 自然warning、真实双D/Space/Q/F/M/R |
| phase-fixture2-1004-audio-core-live.webm | 46.14 | −6.559819 | −25.638189 | 能源速度fixture、两阶段转换/过场/三机体床/三环境层、真实A/D/Space/F/M、存活 |

两片均完整解码stereo、1920×1080、实际sample peak低于满幅；第二片状态PASS且无浏览器错误。phase2/3实际配置小节误差12.583333/10.193333ms，不等于原MP3未知节拍已匹配；fallback全程false。后者录音中的抽样peak−8.798604dBFS与编码后完整解码−6.559819不同，不能互换口径，以整轨测量填写最终值。原首轮phase-fixture-1004的HP0/defeat FAIL保持，不覆盖、不改变为PASS。

这些结果不覆盖235秒海浪完整周期、所有技能/Console/字幕/世界减速联合输入；源材料79满幅/2超满幅的限制和原40许可未知均保留。没有未经用户确认的绝对LUFS区间，不把RMS当LUFS，也不把采样峰值检查当主观无爆音/无点击通过。

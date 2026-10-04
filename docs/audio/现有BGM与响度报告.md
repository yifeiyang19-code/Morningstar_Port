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

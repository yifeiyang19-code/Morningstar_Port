// Optional review controls, only for ?audioReview=1. Does not change combat rules.
export default class AudioReviewPanel {
  constructor(scene) {
    this.s = scene; this.urls = [];
    this.root = document.createElement('details'); this.root.open = true;
    this.root.innerHTML = '<summary>音频试听与录制</summary><button data-record>开始录音录像</button><button data-still>保存实机截图</button><label style="display:block"><input type="checkbox" data-bgm-crossfade>整曲交叉淡入（待选择）</label><output data-audio style="display:block;white-space:pre-line"></output><a href="tools/audio-audition.html" target="_blank">全部音效与音乐试听</a>';
    scene.panel.append(this.root);
    this.crossfade = this.root.querySelector('[data-bgm-crossfade]');
    this.crossfade.checked = scene.bgm.snapshot().completeSongCrossfade === true;
    this.crossfade.onchange = () => scene.bgm.setCompleteSongCrossfade(this.crossfade.checked);
    this.root.querySelector('[data-record]').onclick = () => this.recorder?.state === 'recording' ? this.stop() : this.start();
    this.root.querySelector('[data-still]').onclick = () => scene.game.events.once('postrender', () => scene.game.canvas.toBlob(blob => this.download(blob, 'audio-core-live.png')));
    this.listener = () => this.update(); scene.events.on('postupdate', this.listener);
    scene.events.once('shutdown', () => this.destroy());
  }
  update() {
    const mixer = this.s.audioSystem.state, bgm = this.s.bgm.snapshot();
    this.crossfade.checked = bgm.completeSongCrossfade === true;
    const text = `音乐：${bgm.state || 'exploration'} · 下一阶段：${bgm.pending?.name || bgm.pending?.state || '—'}\n预警压低：${(20 * Math.log10(mixer.duckGain)).toFixed(1)} dB · 声音数 ${mixer.voices.length} · ${mixer.paused ? '暂停' : '播放'}\n缺环境素材：${this.s.regionAmbience.missing.join(' / ')}`;
    this.root.querySelector('[data-audio]').textContent = text;
  }
  download(blob, name) {
    const link = document.createElement('a'), url = URL.createObjectURL(blob); this.urls.push(url);
    link.href = url; link.download = name; link.textContent = name; this.root.append(link); link.click();
  }
  async start() {
    const s = this.s, context = s.sound.context;
    if (!context || !s.sound.masterVolumeNode) { this.root.querySelector('[data-audio]').textContent = '此浏览器未启用 WebAudio，无法录制声音。'; return; }
    await context.resume();
    this.destination = context.createMediaStreamDestination(); s.sound.masterVolumeNode.connect(this.destination);
    this.analyser = context.createAnalyser(); this.analyser.fftSize = 2048; s.sound.masterVolumeNode.connect(this.analyser);
    this.samples = new Float32Array(this.analyser.fftSize);
    this.canvas = document.createElement('canvas'); this.canvas.width = s.game.canvas.width; this.canvas.height = s.game.canvas.height;
    this.ctx = this.canvas.getContext('2d'); this.ctx.imageSmoothingEnabled = false;
    this.stream = this.canvas.captureStream(30);
    this.destination.stream.getAudioTracks().forEach(track => this.stream.addTrack(track));
    this.chunks = []; this.measurements = []; this.peak = 0; this.recording = true;
    const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    this.recorder = new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 4000000 });
    this.recorder.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    this.recorder.onstop = () => {
      this.recording = false; s.game.events.off('postrender', this.drawListener);
      this.stream.getTracks().forEach(t => t.stop());
      s.sound.masterVolumeNode.disconnect(this.destination); s.sound.masterVolumeNode.disconnect(this.analyser);
      this.download(new Blob(this.chunks, { type: mimeType }), 'audio-core-live.webm');
      this.download(new Blob([JSON.stringify({ date: new Date().toLocaleDateString('en-CA'), scope: 'Real game canvas and actual WebAudio output; player inputs. Query parameters recorded verbatim.', query: location.search, peakDbfs: 20 * Math.log10(this.peak || 1e-12), samplePeakOnly: true, measurements: this.measurements }, null, 2)], { type: 'application/json' }), 'audio-core-live.json');
      this.root.querySelector('[data-record]').textContent = '开始录音录像';
    };
    this.recorder.start(500); this.root.querySelector('[data-record]').textContent = '停止并保存录音录像';
    const draw = () => {
      if (!this.recording) return;
      const audio = s.audioSystem.state, bgm = s.bgm.snapshot(); this.ctx.drawImage(s.game.canvas, 0, 0);
      this.ctx.fillStyle = '#071421ee'; this.ctx.fillRect(16, 140, 900, 72); this.ctx.fillStyle = '#d6e7ec'; this.ctx.font = '24px sans-serif';
      this.ctx.fillText(`AUDIO CORE  |  ${bgm.state}  |  warning duck ${(20 * Math.log10(audio.duckGain)).toFixed(1)} dB  |  ${audio.paused ? 'PAUSED' : 'RUNNING'}`, 32, 180);
      this.analyser.getFloatTimeDomainData(this.samples); let peak = 0, energy = 0;
      for (const sample of this.samples) { peak = Math.max(peak, Math.abs(sample)); energy += sample * sample; }
      this.peak = Math.max(this.peak, peak);
      if (!this.lastMeasurement || performance.now() - this.lastMeasurement >= 100) {
        this.measurements.push({ ms: audio.elapsedMs, phase: bgm.state, pending: bgm.pending, duckDb: 20 * Math.log10(audio.duckGain), peakDbfs: 20 * Math.log10(peak || 1e-12), rmsDbfs: 10 * Math.log10(energy / this.samples.length || 1e-24), paused: audio.paused, voices: audio.voices });
        this.lastMeasurement = performance.now();
      }
    }; this.drawListener = draw; s.game.events.on('postrender', this.drawListener);
  }
  stop() { if (this.recorder?.state === 'recording') this.recorder.stop(); }
  destroy() { this.stop(); this.s.events.off('postupdate', this.listener); for (const url of this.urls) URL.revokeObjectURL(url); this.root.remove(); }
}

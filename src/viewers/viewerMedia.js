export class MakerMediaViewer {
  constructor(container) {
    this.container = container;
    this.audioCtx = null;
    this.animId = null;
    this.mediaEl = null;
  }

  clear() {
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (this.mediaEl) {
      this.mediaEl.pause();
      this.mediaEl.src = '';
      this.mediaEl = null;
    }
    this.container.innerHTML = '';
  }

  loadVideo(filePath, ext) {
    this.clear();
    const wrap = document.createElement('div');
    wrap.className = 'media-video-wrap';

    const video = document.createElement('video');
    video.src = `file://${filePath.replace(/\\/g, '/')}`;
    video.controls = true;
    video.autoplay = true;
    video.className = 'media-video-el';

    const controls = document.createElement('div');
    controls.className = 'media-speed-bar';
    [0.5, 1, 1.5, 2].forEach(spd => {
      const btn = document.createElement('button');
      btn.textContent = `${spd}x`;
      btn.className = spd === 1 ? 'chip active' : 'chip';
      btn.onclick = () => {
        video.playbackRate = spd;
        controls.querySelectorAll('.chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      };
      controls.appendChild(btn);
    });

    wrap.appendChild(video);
    wrap.appendChild(controls);
    this.container.appendChild(wrap);
    this.mediaEl = video;

    return { type: `${ext.slice(1).toUpperCase()} 硬體加速影片` };
  }

  loadAudio(filePath, fileName, ext) {
    this.clear();
    const wrap = document.createElement('div');
    wrap.className = 'media-audio-wrap';

    const title = document.createElement('div');
    title.className = 'audio-title';
    title.textContent = `🎵 ${fileName}`;

    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 280;
    canvas.className = 'audio-spectrum-canvas';

    const audio = document.createElement('audio');
    audio.src = `file://${filePath.replace(/\\/g, '/')}`;
    audio.controls = true;
    audio.autoplay = true;
    audio.loop = true;
    audio.className = 'media-audio-el';

    wrap.appendChild(title);
    wrap.appendChild(canvas);
    wrap.appendChild(audio);
    this.container.appendChild(wrap);
    this.mediaEl = audio;

    // Real-time GPU-smooth Web Audio Spectrum Visualizer
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      const src = this.audioCtx.createMediaElementSource(audio);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyser.connect(this.audioCtx.destination);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const ctx = canvas.getContext('2d');

      const draw = () => {
        this.animId = requestAnimationFrame(draw);
        analyser.getByteFrequencyData(dataArray);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 0.8;
        let x = 10;
        for (let i = 0; i < bufferLength; i++) {
          const val = dataArray[i];
          const barHeight = (val / 255) * (canvas.height - 30);
          const grad = ctx.createLinearGradient(0, canvas.height - barHeight, 0, canvas.height);
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(1, '#6366f1');
          ctx.fillStyle = grad;
          ctx.fillRect(x, canvas.height - barHeight - 10, barWidth, barHeight);
          x += barWidth + 4;
        }
      };
      draw();
    } catch {
      // Fallback if audio context is restricted
    }

    return { type: `${ext.slice(1).toUpperCase()} 遊戲音效 / 音樂` };
  }
}

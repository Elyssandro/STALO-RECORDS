import type { AudioSpectrumFrame, EqBands, PlaybackStatus, Track } from '../types/music';
import { DriveAuthExpiredError, fetchAuthorizedDriveMediaUrl } from '../services/googleDriveService';
import { renderDemoTrackUrl } from './demoSynth';

type AudioEngineListener = (event: {
  status: PlaybackStatus;
  currentTime: number;
  duration: number;
  errorMessage: string | null;
}) => void;

const EQ_FREQUENCIES: Array<{ key: keyof EqBands; freq: number; type: BiquadFilterType }> = [
  { key: 'band60', freq: 60, type: 'lowshelf' },
  { key: 'band230', freq: 230, type: 'peaking' },
  { key: 'band910', freq: 910, type: 'peaking' },
  { key: 'band3600', freq: 3600, type: 'peaking' },
  { key: 'band12000', freq: 12000, type: 'highshelf' },
];

export const SUPPORTED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] as const;

export function checkBrowserAudioFormatSupport(file: File): { supported: boolean; format: string; reason?: string } {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mimeMap: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    flac: 'audio/flac',
  };

  if (!SUPPORTED_AUDIO_EXTENSIONS.includes(ext as (typeof SUPPORTED_AUDIO_EXTENSIONS)[number]) && !file.type.startsWith('audio/')) {
    return {
      supported: false,
      format: ext.toUpperCase() || 'DESCONHECIDO',
      reason: `Formato .${ext || '?'} não suportado. Use MP3, AAC, M4A, WAV, OGG ou FLAC.`,
    };
  }

  const probe = document.createElement('audio');
  const mime = file.type || mimeMap[ext] || '';
  if (mime && probe.canPlayType(mime) === '') {
    return {
      supported: false,
      format: ext.toUpperCase(),
      reason: `Seu navegador atual não possui codec nativo para reproduzir ${ext.toUpperCase()} (${mime}).`,
    };
  }

  return { supported: true, format: ext.toUpperCase() || 'AUDIO' };
}

class StaloAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqNodes: Map<keyof EqBands, BiquadFilterNode> = new Map();
  private pannerNode: StereoPannerNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  // Vinyl crackle generator nodes
  private crackleSource: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private vinylEffectEnabled = false;
  private crossfadeEnabled = false;

  private status: PlaybackStatus = 'idle';
  private errorMessage: string | null = null;
  private currentTrack: Track | null = null;
  private volume = 0.82;
  private stereoBalance = 0;
  private eqState: EqBands = {
    band60: 0,
    band230: 0,
    band910: 0,
    band3600: 0,
    band12000: 0,
  };

  private listeners = new Set<AudioEngineListener>();
  private onEndedCallback: (() => void) | null = null;
  private onMediaAction: ((action: 'next' | 'prev') => void) | null = null;
  private onDriveAuthExpired: (() => void) | null = null;
  private spectrumBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(128);
  private loadNonce = 0;

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.audioEl.crossOrigin = 'anonymous';

    this.audioEl.addEventListener('playing', () => {
      this.status = 'playing';
      this.errorMessage = null;
      this.updateVinylCrackleState();
      this.syncMediaSessionPlaybackState();
      this.emit();
    });

    this.audioEl.addEventListener('pause', () => {
      if (!this.audioEl.ended && this.status !== 'loading' && this.status !== 'idle') {
        this.status = 'paused';
      }
      this.updateVinylCrackleState();
      this.syncMediaSessionPlaybackState();
      this.emit();
    });

    this.audioEl.addEventListener('waiting', () => {
      if (this.currentTrack) {
        this.status = 'loading';
        this.emit();
      }
    });

    this.audioEl.addEventListener('timeupdate', () => {
      this.emit();
    });

    this.audioEl.addEventListener('loadedmetadata', () => {
      this.emit();
    });

    this.audioEl.addEventListener('ended', () => {
      this.status = 'ended';
      this.updateVinylCrackleState();
      this.syncMediaSessionPlaybackState();
      this.emit();
      if (this.onEndedCallback) this.onEndedCallback();
    });

    this.audioEl.addEventListener('error', () => {
      this.status = 'error';
      this.errorMessage = 'Não foi possível decodificar ou reproduzir esta faixa no navegador.';
      this.updateVinylCrackleState();
      this.emit();
    });
  }

  private ensureAudioGraph() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.sourceNode = this.ctx.createMediaElementSource(this.audioEl);

    let chain: AudioNode = this.sourceNode;

    // 5-band Equalizer
    for (const band of EQ_FREQUENCIES) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = band.type;
      filter.frequency.value = band.freq;
      filter.Q.value = 1.2;
      filter.gain.value = this.eqState[band.key];
      chain.connect(filter);
      chain = filter;
      this.eqNodes.set(band.key, filter);
    }

    // Stereo balance
    if (typeof this.ctx.createStereoPanner === 'function') {
      this.pannerNode = this.ctx.createStereoPanner();
      this.pannerNode.pan.value = this.stereoBalance;
      chain.connect(this.pannerNode);
      chain = this.pannerNode;
    }

    // Master gain
    this.gainNode = this.ctx.createGain();
    this.gainNode.gain.value = this.volume;
    chain.connect(this.gainNode);

    // Real-time FFT Analyser
    this.analyserNode = this.ctx.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserNode.smoothingTimeConstant = 0.82;
    this.spectrumBuffer = new Uint8Array(this.analyserNode.frequencyBinCount);

    this.gainNode.connect(this.analyserNode);
    this.analyserNode.connect(this.ctx.destination);

    // Vinyl surface noise node (only audible when vinylEffectEnabled && status === 'playing')
    this.crackleGain = this.ctx.createGain();
    this.crackleGain.gain.value = 0;
    this.crackleGain.connect(this.analyserNode);
    this.startVinylNoiseLoop();
  }

  private startVinylNoiseLoop() {
    if (!this.ctx || !this.crackleGain || this.crackleSource) return;

    const length = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        // Subtle warm analog surface hiss + occasional crisp dust crackle
        let sample = (Math.random() * 2 - 1) * 0.012;
        if (Math.random() > 0.99935) {
          sample += (Math.random() * 2 - 1) * 0.34;
        }
        data[i] = sample;
      }
    }

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2600;
    hp.Q.value = 0.7;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(hp);
    hp.connect(this.crackleGain);
    source.start();
    this.crackleSource = source;
  }

  private updateVinylCrackleState() {
    if (!this.ctx || !this.crackleGain) return;
    const now = this.ctx.currentTime;
    const target = this.vinylEffectEnabled && this.status === 'playing' ? 0.32 * this.volume : 0;
    this.crackleGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public setCallbacks(
    onEnded: () => void,
    onMediaAction: (action: 'next' | 'prev') => void,
    onDriveAuthExpired?: () => void
  ) {
    this.onEndedCallback = onEnded;
    this.onMediaAction = onMediaAction;
    this.onDriveAuthExpired = onDriveAuthExpired ?? null;
    this.registerMediaSessionHandlers();
  }

  private registerMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => void this.play());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.onMediaAction?.('prev'));
      navigator.mediaSession.setActionHandler('nexttrack', () => this.onMediaAction?.('next'));
      navigator.mediaSession.setActionHandler('seekbackward', () => this.seekRelative(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => this.seekRelative(10));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') this.seek(details.seekTime);
      });
    } catch {
      // Safari / browsers with partial Media Session actions
    }
  }

  private syncMediaSessionMetadata(track: Track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.albumTitle,
        artwork: track.coverUrl
          ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
    } catch {
      // Ignore if MediaMetadata unsupported
    }
  }

  private syncMediaSessionPlaybackState() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState =
        this.status === 'playing' ? 'playing' : this.status === 'paused' ? 'paused' : 'none';
    } catch {
      // Ignore
    }
  }

  public subscribe(listener: AudioEngineListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot() {
    return {
      status: this.status,
      currentTime: Number.isFinite(this.audioEl.currentTime) ? this.audioEl.currentTime : 0,
      duration:
        Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
          ? this.audioEl.duration
          : this.currentTrack?.duration || 0,
      errorMessage: this.errorMessage,
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((l) => l(snap));
  }

  public async loadAndPlay(track: Track, autoPlay = true): Promise<void> {
    const nonce = ++this.loadNonce;
    this.currentTrack = track;
    this.status = 'loading';
    this.errorMessage = null;
    this.emit();

    try {
      this.ensureAudioGraph();

      let playableUrl = track.audioUrl;
      if (!playableUrl && track.origin === 'demo-synth' && track.synthRecipe) {
        playableUrl = await renderDemoTrackUrl(track.id, track.synthRecipe);
      } else if (!playableUrl && track.origin === 'google-drive' && track.driveFileId) {
        playableUrl = await fetchAuthorizedDriveMediaUrl(track.driveFileId, track.mimeType);
      }

      if (nonce !== this.loadNonce) return;

      if (!playableUrl) {
        throw new Error('Fonte de áudio indisponível para esta faixa.');
      }

      if (this.crossfadeEnabled && this.ctx && this.gainNode) {
        const now = this.ctx.currentTime;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(0.01, now);
      }

      this.audioEl.src = playableUrl;
      this.audioEl.load();
      this.syncMediaSessionMetadata(track);

      if (autoPlay) {
        await this.audioEl.play();
        if (this.crossfadeEnabled && this.ctx && this.gainNode) {
          const now = this.ctx.currentTime;
          this.gainNode.gain.linearRampToValueAtTime(this.volume, now + 0.9);
        } else if (this.gainNode && this.ctx) {
          this.gainNode.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        }
      } else {
        this.status = 'paused';
        this.emit();
      }
    } catch (err) {
      if (nonce !== this.loadNonce) return;
      if (err instanceof DriveAuthExpiredError) {
        this.onDriveAuthExpired?.();
      }
      this.status = 'error';
      this.errorMessage =
        err instanceof Error
          ? err.message
          : 'Erro ao iniciar a reprodução. Clique em Play para autorizar o áudio.';
      this.emit();
    }
  }

  public async play(): Promise<void> {
    if (!this.currentTrack) return;
    this.ensureAudioGraph();
    if (this.audioEl.ended) {
      this.audioEl.currentTime = 0;
    }
    try {
      await this.audioEl.play();
    } catch {
      this.status = 'paused';
      this.emit();
    }
  }

  public pause(): void {
    this.audioEl.pause();
  }

  public async togglePlay(): Promise<void> {
    if (this.status === 'playing') {
      this.pause();
    } else {
      await this.play();
    }
  }

  public seek(seconds: number): void {
    const dur = this.getSnapshot().duration;
    if (!dur) return;
    const clamped = Math.max(0, Math.min(dur, seconds));
    this.audioEl.currentTime = clamped;
    this.emit();
  }

  public seekRelative(deltaSec: number): void {
    this.seek((this.audioEl.currentTime || 0) + deltaSec);
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    } else {
      this.audioEl.volume = this.volume;
    }
    this.updateVinylCrackleState();
  }

  public setStereoBalance(balance: number): void {
    this.stereoBalance = Math.max(-1, Math.min(1, balance));
    if (this.pannerNode && this.ctx) {
      this.pannerNode.pan.setTargetAtTime(this.stereoBalance, this.ctx.currentTime, 0.02);
    }
  }

  public setEq(eq: EqBands): void {
    this.eqState = { ...eq };
    if (!this.ctx) return;
    for (const band of EQ_FREQUENCIES) {
      const node = this.eqNodes.get(band.key);
      if (node) {
        node.gain.setTargetAtTime(eq[band.key], this.ctx.currentTime, 0.03);
      }
    }
  }

  public setVinylEffect(enabled: boolean): void {
    this.vinylEffectEnabled = enabled;
    this.updateVinylCrackleState();
  }

  public setCrossfade(enabled: boolean): void {
    this.crossfadeEnabled = enabled;
  }

  public setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.92, Math.min(1.08, rate));
    this.audioEl.playbackRate = clamped;
    this.audioEl.preservesPitch = false;
  }

  public getPlaybackRate(): number {
    return this.audioEl.playbackRate || 1;
  }

  public getSpectrumFrame(): AudioSpectrumFrame {
    if (!this.analyserNode || this.status !== 'playing') {
      this.spectrumBuffer.fill(0);
      return { bins: this.spectrumBuffer, bass: 0, mid: 0, treble: 0, rms: 0 };
    }

    this.analyserNode.getByteFrequencyData(this.spectrumBuffer);
    const len = this.spectrumBuffer.length;
    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;

    const bassEnd = Math.floor(len * 0.14);
    const midEnd = Math.floor(len * 0.5);

    for (let i = 0; i < len; i++) {
      const val = this.spectrumBuffer[i] / 255;
      if (i < bassEnd) bassSum += val;
      else if (i < midEnd) midSum += val;
      else trebleSum += val;
    }

    const bass = bassEnd > 0 ? bassSum / bassEnd : 0;
    const mid = midEnd - bassEnd > 0 ? midSum / (midEnd - bassEnd) : 0;
    const treble = len - midEnd > 0 ? trebleSum / (len - midEnd) : 0;
    const rms = bass * 0.45 + mid * 0.35 + treble * 0.2;

    return { bins: this.spectrumBuffer, bass, mid, treble, rms };
  }
}

export const staloAudioEngine = new StaloAudioEngine();

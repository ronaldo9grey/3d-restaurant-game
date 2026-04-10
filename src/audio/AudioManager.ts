// ==========================================
// 音频管理器 - 基于 Babylon.js Sound
// ==========================================

import { Sound } from '@babylonjs/core/Audio/sound.js';
import { SoundTrack } from '@babylonjs/core/Audio/soundTrack.js';
import type { Scene } from '@babylonjs/core/scene.js';

// ==========================================
// 类型定义
// ==========================================

/** 音频类别 */
export type AudioCategory = 'BGM' | 'SFX' | 'UI';

/** 音频类别音量配置 */
interface CategoryVolume {
  BGM: number;
  SFX: number;
  UI: number;
}

/** 音效定义 */
interface SoundDefinition {
  name: string;
  url: string;
  category: AudioCategory;
  loop: boolean;
  volume: number;
  streaming?: boolean;
}

/** 已加载的音效实例 */
interface LoadedSound {
  definition: SoundDefinition;
  instance: Sound | null;
  isLoaded: boolean;
}

// ==========================================
// 音效定义表
// ==========================================

const SOUND_DEFINITIONS: SoundDefinition[] = [
  // ===== 烹饪音效 (SFX) =====
  {
    name: 'chop',
    url: 'audio/sfx/chop.mp3',
    category: 'SFX',
    loop: false,
    volume: 0.8,
  },
  {
    name: 'sizzle',
    url: 'audio/sfx/sizzle.mp3',
    category: 'SFX',
    loop: true,
    volume: 0.6,
  },
  {
    name: 'oven_ding',
    url: 'audio/sfx/oven_ding.mp3',
    category: 'SFX',
    loop: false,
    volume: 0.9,
  },

  // ===== 环境音效 (SFX) =====
  {
    name: 'door_bell',
    url: 'audio/sfx/door_bell.mp3',
    category: 'SFX',
    loop: false,
    volume: 0.7,
  },
  {
    name: 'crowd',
    url: 'audio/sfx/crowd.mp3',
    category: 'SFX',
    loop: true,
    volume: 0.4,
    streaming: true,
  },
  {
    name: 'cash_register',
    url: 'audio/sfx/cash_register.mp3',
    category: 'SFX',
    loop: false,
    volume: 0.8,
  },

  // ===== UI 音效 =====
  {
    name: 'click',
    url: 'audio/ui/click.mp3',
    category: 'UI',
    loop: false,
    volume: 0.5,
  },
  {
    name: 'upgrade',
    url: 'audio/ui/upgrade.mp3',
    category: 'UI',
    loop: false,
    volume: 0.7,
  },
  {
    name: 'coin',
    url: 'audio/ui/coin.mp3',
    category: 'UI',
    loop: false,
    volume: 0.6,
  },
  {
    name: 'error',
    url: 'audio/ui/error.mp3',
    category: 'UI',
    loop: false,
    volume: 0.5,
  },
];

// ==========================================
// 音频管理器类
// ==========================================

export class AudioManager {
  private scene: Scene | null;
  private soundTracks: Map<AudioCategory, SoundTrack> = new Map();
  private loadedSounds: Map<string, LoadedSound> = new Map();
  private categoryVolumes: CategoryVolume = {
    BGM: 0.7,
    SFX: 0.8,
    UI: 0.9,
  };
  private isAudioSupported: boolean;
  private isInitialized = false;
  private currentBGM: string | null = null;

  constructor(scene?: Scene | null) {
    this.scene = scene ?? null;
    this.isAudioSupported = this.checkAudioSupport();
  }

  // ==========================================
  // 初始化
  // ==========================================

  /**
   * 初始化音频系统
   * 创建音轨并预加载音效
   */
  async initialize(scene?: Scene): Promise<void> {
    if (this.isInitialized) return;

    if (!this.isAudioSupported) {
      console.warn('[AudioManager] WebAudio 不受支持，音频系统已禁用');
      return;
    }

    try {
      // 更新场景引用
      if (scene) {
        this.scene = scene;
      }

      if (!this.scene) {
        console.warn('[AudioManager] 未提供 Scene，音频系统已禁用');
        return;
      }

      // 创建音轨（每个类别一个）
      this.createSoundTracks();

      // 预加载所有音效
      await this.preloadSounds();

      this.isInitialized = true;
      console.info('[AudioManager] 音频系统初始化完成');
    } catch (error) {
      console.error('[AudioManager] 初始化失败:', error);
      this.isAudioSupported = false;
    }
  }

  /**
   * 检测 WebAudio 支持
   */
  private checkAudioSupport(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      const AudioContext = window.AudioContext || (window as unknown as Record<string, unknown>).webkitAudioContext;
      if (!AudioContext) return false;

      // 尝试创建 AudioContext 来验证
      const ctx = new (AudioContext as new () => AudioContext)();
      ctx.close();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 创建音轨
   */
  private createSoundTracks(): void {
    if (!this.scene) return;

    try {
      // BGM 音轨
      const bgmTrack = new SoundTrack(this.scene, {
        mainTrack: false,
        volume: this.categoryVolumes.BGM,
      });
      this.soundTracks.set('BGM', bgmTrack);

      // SFX 音轨
      const sfxTrack = new SoundTrack(this.scene, {
        mainTrack: false,
        volume: this.categoryVolumes.SFX,
      });
      this.soundTracks.set('SFX', sfxTrack);

      // UI 音轨
      const uiTrack = new SoundTrack(this.scene, {
        mainTrack: false,
        volume: this.categoryVolumes.UI,
      });
      this.soundTracks.set('UI', uiTrack);
    } catch (error) {
      console.error('[AudioManager] 创建音轨失败:', error);
      throw error;
    }
  }

  /**
   * 预加载所有音效
   */
  private async preloadSounds(): Promise<void> {
    if (!this.scene) return;

    const loadPromises: Array<Promise<void>> = [];

    for (const def of SOUND_DEFINITIONS) {
      const loadPromise = new Promise<void>((resolve) => {
        try {
          const sound = new Sound(
            def.name,
            def.url,
            this.scene,
            () => {
              // 音效加载完成
              const loaded = this.loadedSounds.get(def.name);
              if (loaded) {
                loaded.isLoaded = true;
              }
              resolve();
            },
            {
              autoplay: false,
              loop: def.loop,
              volume: def.volume,
              streaming: def.streaming ?? false,
            },
          );

          // 将音效添加到对应音轨
          const track = this.soundTracks.get(def.category);
          if (track) {
            sound.soundTrackId = track.id;
            track.addSound(sound);
          }

          this.loadedSounds.set(def.name, {
            definition: def,
            instance: sound,
            isLoaded: false,
          });
        } catch (error) {
          console.warn(`[AudioManager] 加载音效 "${def.name}" 失败:`, error);
          // 即使加载失败也记录，以便后续静默处理
          this.loadedSounds.set(def.name, {
            definition: def,
            instance: null,
            isLoaded: false,
          });
          resolve();
        }
      });

      loadPromises.push(loadPromise);
    }

    await Promise.allSettled(loadPromises);
  }

  // ==========================================
  // 播放控制
  // ==========================================

  /**
   * 播放背景音乐
   * @param name BGM 音效名称
   */
  playBGM(name: string): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      // 如果正在播放其他 BGM，先停止
      if (this.currentBGM && this.currentBGM !== name) {
        this.stopBGM();
      }

      const loaded = this.loadedSounds.get(name);
      if (!loaded || !loaded.instance || !loaded.isLoaded) {
        console.warn(`[AudioManager] BGM "${name}" 未加载或不可用`);
        return;
      }

      loaded.instance.play();
      this.currentBGM = name;
    } catch (error) {
      console.error(`[AudioManager] 播放 BGM "${name}" 失败:`, error);
    }
  }

  /**
   * 停止当前背景音乐
   */
  stopBGM(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      if (this.currentBGM) {
        const loaded = this.loadedSounds.get(this.currentBGM);
        if (loaded?.instance) {
          loaded.instance.stop();
        }
        this.currentBGM = null;
      }
    } catch (error) {
      console.error('[AudioManager] 停止 BGM 失败:', error);
    }
  }

  /**
   * 暂停当前背景音乐
   */
  pauseBGM(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      if (this.currentBGM) {
        const loaded = this.loadedSounds.get(this.currentBGM);
        if (loaded?.instance) {
          loaded.instance.pause();
        }
      }
    } catch (error) {
      console.error('[AudioManager] 暂停 BGM 失败:', error);
    }
  }

  /**
   * 恢复当前背景音乐
   */
  resumeBGM(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      if (this.currentBGM) {
        const loaded = this.loadedSounds.get(this.currentBGM);
        if (loaded?.instance) {
          loaded.instance.play();
        }
      }
    } catch (error) {
      console.error('[AudioManager] 恢复 BGM 失败:', error);
    }
  }

  /**
   * 播放音效
   * @param name SFX 音效名称
   */
  playSFX(name: string): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      const loaded = this.loadedSounds.get(name);
      if (!loaded || !loaded.instance || !loaded.isLoaded) {
        console.warn(`[AudioManager] SFX "${name}" 未加载或不可用`);
        return;
      }

      // 对于循环音效，先停止再播放
      if (loaded.definition.loop && loaded.instance.isPlaying) {
        loaded.instance.stop();
      }

      loaded.instance.play();
    } catch (error) {
      console.error(`[AudioManager] 播放 SFX "${name}" 失败:`, error);
    }
  }

  /**
   * 停止指定音效
   * @param name SFX 音效名称
   */
  stopSFX(name: string): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      const loaded = this.loadedSounds.get(name);
      if (loaded?.instance) {
        loaded.instance.stop();
      }
    } catch (error) {
      console.error(`[AudioManager] 停止 SFX "${name}" 失败:`, error);
    }
  }

  /**
   * 播放 UI 音效
   * @param name UI 音效名称
   */
  playUI(name: string): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      const loaded = this.loadedSounds.get(name);
      if (!loaded || !loaded.instance || !loaded.isLoaded) {
        // UI 音效加载失败时静默处理，不输出警告
        return;
      }

      loaded.instance.play();
    } catch (error) {
      // UI 音效播放失败时静默处理
      console.debug(`[AudioManager] 播放 UI 音效 "${name}" 失败:`, error);
    }
  }

  // ==========================================
  // 音量控制
  // ==========================================

  /**
   * 设置指定类别的音量
   * @param category 音频类别
   * @param value 音量值 (0.0 - 1.0)
   */
  setVolume(category: AudioCategory, value: number): void {
    // 限制音量范围
    const clampedValue = Math.max(0, Math.min(1, value));
    this.categoryVolumes[category] = clampedValue;

    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      const track = this.soundTracks.get(category);
      if (track) {
        track.setVolume(clampedValue);
      }
    } catch (error) {
      console.error(`[AudioManager] 设置 ${category} 音量失败:`, error);
    }
  }

  /**
   * 获取指定类别的音量
   * @param category 音频类别
   * @returns 音量值 (0.0 - 1.0)
   */
  getVolume(category: AudioCategory): number {
    return this.categoryVolumes[category];
  }

  /**
   * 设置全局音量（按比例调整所有类别）
   * @param value 全局音量值 (0.0 - 1.0)
   */
  setMasterVolume(value: number): void {
    const clampedValue = Math.max(0, Math.min(1, value));

    for (const category of ['BGM', 'SFX', 'UI'] as AudioCategory[]) {
      this.setVolume(category, clampedValue);
    }
  }

  /**
   * 静音所有音频
   */
  mute(): void {
    for (const category of ['BGM', 'SFX', 'UI'] as AudioCategory[]) {
      this.setVolume(category, 0);
    }
  }

  /**
   * 取消静音，恢复到之前的音量
   * @param previousVolumes 之前的音量配置
   */
  unmute(previousVolumes?: CategoryVolume): void {
    const volumes = previousVolumes ?? { BGM: 0.7, SFX: 0.8, UI: 0.9 };

    for (const category of ['BGM', 'SFX', 'UI'] as AudioCategory[]) {
      this.setVolume(category, volumes[category]);
    }
  }

  // ==========================================
  // 全局控制
  // ==========================================

  /**
   * 停止所有音频
   */
  stopAll(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      // 停止所有音轨上的音效
      for (const [, track] of this.soundTracks) {
        for (const sound of track.soundCollection) {
          try {
            if (sound.isPlaying) {
              sound.stop();
            }
          } catch {
            // 忽略单个音效停止失败
          }
        }
      }

      this.currentBGM = null;
    } catch (error) {
      console.error('[AudioManager] 停止所有音频失败:', error);
    }
  }

  /**
   * 暂停所有音频
   */
  pauseAll(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      for (const [, track] of this.soundTracks) {
        for (const sound of track.soundCollection) {
          try {
            if (sound.isPlaying) {
              sound.pause();
            }
          } catch {
            // 忽略单个音效暂停失败
          }
        }
      }
    } catch (error) {
      console.error('[AudioManager] 暂停所有音频失败:', error);
    }
  }

  /**
   * 恢复所有音频
   */
  resumeAll(): void {
    if (!this.isAudioSupported || !this.isInitialized) return;

    try {
      for (const [, track] of this.soundTracks) {
        for (const sound of track.soundCollection) {
          try {
            if (sound.isPaused) {
              sound.play();
            }
          } catch {
            // 忽略单个音效恢复失败
          }
        }
      }
    } catch (error) {
      console.error('[AudioManager] 恢复所有音频失败:', error);
    }
  }

  // ==========================================
  // 状态查询
  // ==========================================

  /**
   * 检查音频系统是否可用
   */
  get isAvailable(): boolean {
    return this.isAudioSupported && this.isInitialized;
  }

  /**
   * 获取当前正在播放的 BGM 名称
   */
  get getCurrentBGM(): string | null {
    return this.currentBGM;
  }

  /**
   * 检查指定音效是否已加载
   */
  isSoundLoaded(name: string): boolean {
    const loaded = this.loadedSounds.get(name);
    return loaded?.isLoaded ?? false;
  }

  /**
   * 获取所有已注册的音效名称
   */
  getRegisteredSoundNames(): string[] {
    return Array.from(this.loadedSounds.keys());
  }

  // ==========================================
  // 资源释放
  // ==========================================

  /**
   * 释放所有音频资源
   */
  dispose(): void {
    try {
      // 停止所有音频
      this.stopAll();

      // 释放所有音效实例
      for (const [, loaded] of this.loadedSounds) {
        if (loaded.instance) {
          try {
            loaded.instance.dispose();
          } catch {
            // 忽略单个音效释放失败
          }
        }
      }
      this.loadedSounds.clear();

      // 释放所有音轨
      for (const [, track] of this.soundTracks) {
        try {
          track.dispose();
        } catch {
          // 忽略单个音轨释放失败
        }
      }
      this.soundTracks.clear();

      this.isInitialized = false;
      this.currentBGM = null;
    } catch (error) {
      console.error('[AudioManager] 释放资源失败:', error);
    }
  }
}

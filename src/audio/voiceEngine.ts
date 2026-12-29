export type VoiceCue =
  | 'round_start'
  | 'hand_reset'
  | 'survival_round_start'
  | 'phase1_reveal'
  | 'phase2_start'
  | 'showdown_start'
  | 'clash'
  | 'round_winner'
  | 'round_draw'
  | 'survival_winner'
  | 'final_result';

export const VOICE_SCRIPTS: Record<VoiceCue, string> = {
  round_start: '新しいラウンドを開始します。カードを2枚選んで、テーブルに伏せてください。',
  hand_reset: 'セットが終了しました。全員の手札を1から8にリセットします。カードを2枚選んでください。',
  survival_round_start: '勝ち抜け判定ラウンドを開始します。カードを2枚選んで、テーブルに伏せてください。',
  phase1_reveal: '全員の選択が揃いました。2枚のカードをオープンします。',
  phase2_start: '勝負する1枚を選んでください。最少のカードが勝利します。ただし、バッティングした場合は無効です。',
  showdown_start: '全員の選択が完了しました。勝負開始！',
  clash: '数字がバッティングしました。被ったカードは消滅します。',
  round_winner: '勝者が決定しました！',
  round_draw: '全員がバッティングしたため、このラウンドは引き分けです。',
  survival_winner: '勝ち抜けプレイヤーが決定しました。おめでとうございます。',
  final_result: 'すべてのラウンドが終了しました。最終結果を発表します。',
};

/**
 * Plays pre-generated Gemini TTS Japanese audio clips from `./voices/<cue>.mp3`
 * when bundled, seamlessly falling back to Web Speech Synthesis (ja-JP) otherwise.
 */
class VoiceEngine {
  private muted = false;
  private currentAudio: HTMLAudioElement | null = null;
  private missingStaticFiles = new Set<VoiceCue>();

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  public stop(): void {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public play(cue: VoiceCue): void {
    if (this.muted || typeof window === 'undefined') return;
    this.stop();

    if (this.missingStaticFiles.has(cue)) {
      this.speakFallback(cue);
      return;
    }

    const audio = new Audio(`./voices/${cue}.mp3`);
    audio.volume = 0.92;
    this.currentAudio = audio;

    audio.addEventListener(
      'error',
      () => {
        this.missingStaticFiles.add(cue);
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          this.speakFallback(cue);
        }
      },
      { once: true },
    );

    audio.play().catch(() => {
      // If file failed to load or autoplay blocked, try speechSynthesis fallback
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        this.speakFallback(cue);
      }
    });
  }

  private speakFallback(cue: VoiceCue): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      const text = VOICE_SCRIPTS[cue];
      if (!text) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ja-JP';
      utter.rate = 0.98;
      utter.pitch = 0.92;
      utter.volume = 0.9;

      const voices = window.speechSynthesis.getVoices();
      const jpVoice =
        voices.find((v) => v.lang.startsWith('ja') && /google|kyoko|otoya|nanami|keita/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('ja'));
      if (jpVoice) {
        utter.voice = jpVoice;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  }
}

export const voiceEngine = new VoiceEngine();

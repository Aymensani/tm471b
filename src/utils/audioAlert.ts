let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {
      // Browser autoplay policy may suspend until user gesture
    });
  }
  return sharedAudioContext;
}

/**
 * Synthesizes a dual-tone audible security alert (1000 Hz then 1200 Hz)
 * mirroring the Windows Python engine's winsound.Beep(1000, 220) / winsound.Beep(1200, 280).
 */
export function playDualToneAlert(isSpoofing = false): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;

    const scheduleTone = (
      frequency: number,
      startOffset: number,
      durationSec: number,
      volume: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(volume, now + startOffset + 0.015);
      gain.gain.setValueAtTime(volume, now + startOffset + durationSec - 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + startOffset);
      osc.stop(now + startOffset + durationSec + 0.01);
    };

    // Standard FR5 dual-tone: 1000 Hz then 1200 Hz
    scheduleTone(1000, 0, 0.22, 0.16);
    scheduleTone(1200, 0.26, 0.26, 0.18);

    // Extra urgent third pulse for MAC Spoofing anomalies
    if (isSpoofing) {
      scheduleTone(1200, 0.58, 0.22, 0.18);
    }

    return true;
  } catch {
    return false;
  }
}

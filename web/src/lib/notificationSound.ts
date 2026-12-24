type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('Notification sound is only available in a browser.');
  }

  const AudioContextConstructor =
    window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
  if (!AudioContextConstructor) {
    throw new Error('This browser does not support notification sounds.');
  }

  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

export async function enableNotificationSound(): Promise<void> {
  const context = getAudioContext();
  if (context.state !== 'running') await context.resume();
  if (context.state !== 'running') {
    throw new Error('Sound is blocked by the browser. Check the phone volume and browser settings.');
  }
}

export async function playNotificationSound(): Promise<void> {
  const context = getAudioContext();
  if (context.state !== 'running') await context.resume();
  if (context.state !== 'running') {
    throw new Error('Sound is blocked by the browser. Enable sound from the notifications menu.');
  }

  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(880, now);
  oscillator.frequency.setValueAtTime(1174, now + 0.12);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.45, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.42);
}

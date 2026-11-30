let audioCtx: AudioContext | null = null;

export function playOrderChime(type: 'admin' | 'kitchen' | 'ready' = 'admin') {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const notes =
      type === 'kitchen'
        ? [523.25, 659.25, 783.99]
        : type === 'ready'
        ? [659.25, 880]
        : [587.33, 783.99, 987.77];

    notes.forEach((freq, i) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.001, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.3);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.32);
    });
  } catch {
    // Ignore audio blocked errors before user gesture
  }
}

export function formatTableForSpeech(tableNumber: string): string {
  const cleaned = (tableNumber || '').trim().toUpperCase();
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits) {
    return `Table ${Number(digits)}`;
  }
  return `Table ${cleaned}`;
}

export function speakAnnouncement(text: string) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 0.95;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors if blocked before user gesture
  }
}

export function announceTablePayment(params: {
  tableNumber: string;
  amount: number;
  paymentMethod: string;
  paymentStatus: string;
}) {
  playOrderChime('admin');
  const spokenTable = formatTableForSpeech(params.tableNumber);
  const amt = Math.round(params.amount || 0);

  let message: string;
  if (params.paymentStatus === 'paid') {
    message = `Payment received from ${spokenTable}. Rupees ${amt}.`;
  } else if (params.paymentMethod === 'cash') {
    message = `New cash order from ${spokenTable}. Rupees ${amt}.`;
  } else if (params.paymentMethod === 'counter') {
    message = `New pay at counter order from ${spokenTable}. Rupees ${amt}.`;
  } else {
    message = `New order from ${spokenTable}. Rupees ${amt}.`;
  }

  setTimeout(() => {
    speakAnnouncement(message);
  }, 350);
}

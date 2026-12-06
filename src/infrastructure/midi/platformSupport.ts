export type MidiPlatformKind =
  | 'desktop_supported'
  | 'android_usb_otg'
  | 'ios_safari'
  | 'insecure_context'
  | 'unsupported_browser';

export interface MidiPlatformSupport {
  readonly kind: MidiPlatformKind;
  readonly isWebMidiAvailable: boolean;
  readonly isSecureContext: boolean;
  readonly headline: string;
  readonly guidance: string;
}

export interface MidiPlatformEnvironment {
  readonly userAgent: string;
  readonly maxTouchPoints: number;
  readonly hasRequestMidiAccess: boolean;
  readonly isSecureContext: boolean;
}

export function detectMidiPlatformSupport(env: MidiPlatformEnvironment): MidiPlatformSupport {
  const ua = env.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && env.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (!env.isSecureContext) {
    return {
      kind: 'insecure_context',
      isWebMidiAvailable: false,
      isSecureContext: false,
      headline: 'Contexto nao seguro detectado',
      guidance:
        'A Web MIDI API exige HTTPS ou localhost. Acesse por HTTPS para conectar sua bateria eletronica via USB MIDI.',
    };
  }

  if (isIosDevice && !env.hasRequestMidiAccess) {
    return {
      kind: 'ios_safari',
      isWebMidiAvailable: false,
      isSecureContext: true,
      headline: 'iPhone e iPad nao suportam Web MIDI nativamente',
      guidance:
        'O Safari e os navegadores no iOS bloqueiam a Web MIDI API. Use um computador ou celular Android via cabo USB OTG para avaliar MIDI em tempo real, ou pratique aqui usando o simulador e o metro.',
    };
  }

  if (!env.hasRequestMidiAccess) {
    return {
      kind: 'unsupported_browser',
      isWebMidiAvailable: false,
      isSecureContext: true,
      headline: 'Navegador sem suporte a Web MIDI',
      guidance:
        'Use Google Chrome, Microsoft Edge ou Opera atualizados para conectar seu modulo via USB MIDI. Enquanto isso, voce pode usar o simulador de pads.',
    };
  }

  if (isAndroid) {
    return {
      kind: 'android_usb_otg',
      isWebMidiAvailable: true,
      isSecureContext: true,
      headline: 'Android pronto para USB OTG MIDI',
      guidance:
        'Conecte o modulo da bateria usando um adaptador USB OTG (USB-C para USB-B ou cabo de impressora com OTG) e toque em Reconectar caso o dispositivo nao apareca de imediato.',
    };
  }

  return {
    kind: 'desktop_supported',
    isWebMidiAvailable: true,
    isSecureContext: true,
    headline: 'Web MIDI disponivel neste navegador',
    guidance:
      'Conecte sua bateria eletronica por cabo USB e permita o acesso a dispositivos MIDI quando solicitado pelo navegador.',
  };
}

export function detectCurrentBrowserMidiSupport(): MidiPlatformSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectMidiPlatformSupport({
      userAgent: '',
      maxTouchPoints: 0,
      hasRequestMidiAccess: false,
      isSecureContext: true,
    });
  }

  const nav = navigator as Navigator & {
    requestMIDIAccess?: unknown;
  };

  return detectMidiPlatformSupport({
    userAgent: navigator.userAgent ?? '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    hasRequestMidiAccess: typeof nav.requestMIDIAccess === 'function',
    isSecureContext: window.isSecureContext ?? false,
  });
}

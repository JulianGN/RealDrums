import { describe, expect, it } from 'vitest';
import { detectMidiPlatformSupport } from './platformSupport';

describe('detectMidiPlatformSupport', () => {
  it('identifica contexto nao seguro quando isSecureContext e falso', () => {
    const result = detectMidiPlatformSupport({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      maxTouchPoints: 0,
      hasRequestMidiAccess: false,
      isSecureContext: false,
    });

    expect(result.kind).toBe('insecure_context');
    expect(result.isWebMidiAvailable).toBe(false);
    expect(result.isSecureContext).toBe(false);
  });

  it('identifica iPhone/iPad Safari sem Web MIDI', () => {
    const result = detectMidiPlatformSupport({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
      hasRequestMidiAccess: false,
      isSecureContext: true,
    });

    expect(result.kind).toBe('ios_safari');
    expect(result.isWebMidiAvailable).toBe(false);
  });

  it('identifica iPadOS com userAgent Macintosh + touchPoints > 1', () => {
    const result = detectMidiPlatformSupport({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      maxTouchPoints: 5,
      hasRequestMidiAccess: false,
      isSecureContext: true,
    });

    expect(result.kind).toBe('ios_safari');
  });

  it('identifica Android com orientacao USB OTG quando requestMIDIAccess existe', () => {
    const result = detectMidiPlatformSupport({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
      hasRequestMidiAccess: true,
      isSecureContext: true,
    });

    expect(result.kind).toBe('android_usb_otg');
    expect(result.isWebMidiAvailable).toBe(true);
  });

  it('identifica desktop com suporte quando requestMIDIAccess existe em contexto seguro', () => {
    const result = detectMidiPlatformSupport({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      maxTouchPoints: 0,
      hasRequestMidiAccess: true,
      isSecureContext: true,
    });

    expect(result.kind).toBe('desktop_supported');
    expect(result.isWebMidiAvailable).toBe(true);
  });

  it('identifica navegador desktop sem suporte quando requestMIDIAccess nao existe', () => {
    const result = detectMidiPlatformSupport({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
      maxTouchPoints: 0,
      hasRequestMidiAccess: false,
      isSecureContext: true,
    });

    expect(result.kind).toBe('unsupported_browser');
    expect(result.isWebMidiAvailable).toBe(false);
  });
});

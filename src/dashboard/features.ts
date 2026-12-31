/**
 * Voice calls between the visitor and a resident: ringing either way, the microphone, speech
 * recognition and spoken replies. `false` shows “Coming Soon” and keeps all of them unused; the code
 * stays, and `true` brings it back. Residents ringing each other is part of the town, not of this.
 */
export const features = { voiceCalling: false };

export const VOICE_SOON = 'Voice Calling — Coming Soon';

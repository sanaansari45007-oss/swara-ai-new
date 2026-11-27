/**
 * Mixed audio logic for Swara AI Storyteller
 */

/**
 * Converts Base64 PCM (16-bit, 24kHZ) to AudioBuffer
 */
export async function pcmToAudioBuffer(ctx: AudioContext, base64: string): Promise<AudioBuffer> {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // 16-bit PCM (2 bytes per sample)
  const int16Array = new Int16Array(bytes.buffer);
  const float32Array = new Float32Array(int16Array.length);

  for (let i = 0; i < int16Array.length; i++) {
    float32Array[i] = int16Array[i] / 32768;
  }

  const audioBuffer = ctx.createBuffer(1, float32Array.length, 24000);
  audioBuffer.getChannelData(0).set(float32Array);
  return audioBuffer;
}

/**
 * Decodes Base64 Encoded (WAV/MP3) to AudioBuffer
 */
export async function encodedToAudioBuffer(ctx: AudioContext, base64: string): Promise<AudioBuffer> {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return await ctx.decodeAudioData(bytes.buffer);
}

/**
 * Mixes narrator and background music
 */
export async function mixAudio(ctx: AudioContext, voiceBuffer: AudioBuffer, bgBuffer: AudioBuffer): Promise<AudioBuffer> {
  // We want the output buffer to be as long as the voice buffer
  const outputBuffer = ctx.createBuffer(2, voiceBuffer.length, ctx.sampleRate);
  
  // Resample and mix
  const offlineCtx = new OfflineAudioContext(2, voiceBuffer.length, ctx.sampleRate);
  
  // Voice source
  const voiceSource = offlineCtx.createBufferSource();
  voiceSource.buffer = voiceBuffer;
  const voiceGain = offlineCtx.createGain();
  voiceGain.gain.value = 1.0;
  voiceSource.connect(voiceGain).connect(offlineCtx.destination);
  
  // BG source (looped)
  const bgSource = offlineCtx.createBufferSource();
  bgSource.buffer = bgBuffer;
  bgSource.loop = true;
  const bgGain = offlineCtx.createGain();
  bgGain.gain.value = 0.15; // Soft background
  bgSource.connect(bgGain).connect(offlineCtx.destination);
  
  voiceSource.start(0);
  bgSource.start(0);
  
  return await offlineCtx.startRendering();
}

/**
 * Converts AudioBuffer to WAV blob
 */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numOfChan = buffer.numberOfChannels;
  const length = buffer.length * numOfChan * 2 + 44;
  const bufferArray = new ArrayBuffer(length);
  const view = new DataView(bufferArray);
  const channels = [];
  let i, sample, offset = 0, pos = 0;

  // write WAVE header
  setUint32(0x46464952);                         // "RIFF"
  setUint32(length - 8);                         // file length - 8
  setUint32(0x45564157);                         // "WAVE"

  setUint32(0x20746d66);                         // "fmt " chunk
  setUint32(16);                                 // length = 16
  setUint16(1);                                  // PCM (uncompressed)
  setUint16(numOfChan);
  setUint32(buffer.sampleRate);
  setUint32(buffer.sampleRate * 2 * numOfChan);  // avg. bytes/sec
  setUint16(numOfChan * 2);                      // block-align
  setUint16(16);                                 // 16-bit (hardcoded in this helper)

  setUint32(0x61746164);                         // "data" - chunk
  setUint32(length - pos - 4);                   // chunk length

  // write interleaved data
  for(i = 0; i < buffer.numberOfChannels; i++)
    channels.push(buffer.getChannelData(i));

  while(pos < length) {
    for(i = 0; i < numOfChan; i++) {             // interleave channels
      sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
      sample = (sample < 0 ? sample * 0x8000 : sample * 0x7FFF) | 0; // scale to 16-bit signed int
      view.setInt16(pos, sample, true);          // write 16-bit sample
      pos += 2;
    }
    offset++;                                     // next sample y'all
  }

  return new Blob([bufferArray], {type: "audio/wav"});

  function setUint16(data: number) {
    view.setUint16(pos, data, true);
    pos += 2;
  }

  function setUint32(data: number) {
    view.setUint32(pos, data, true);
    pos += 4;
  }
}

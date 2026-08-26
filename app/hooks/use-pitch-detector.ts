'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PitchDetector } from 'pitchy';
import { MIDI_NAMES } from '../lib/concertina';
import type { PitchReading } from '../lib/types';

function readingFrom(frequency: number, clarity: number): PitchReading {
  const exactMidi = 69 + 12 * Math.log2(frequency / 440);
  const midi = Math.round(exactMidi);
  return {
    frequency,
    midi,
    note: `${MIDI_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`,
    cents: Math.round((exactMidi - midi) * 100),
    clarity,
  };
}

export function usePitchDetector() {
  const [reading, setReading] = useState<PitchReading | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resources = useRef<{ context: AudioContext; stream: MediaStream; frame: number } | null>(null);

  const stop = useCallback(() => {
    const active = resources.current;
    if (active) {
      cancelAnimationFrame(active.frame);
      active.stream.getTracks().forEach((track) => track.stop());
      void active.context.close();
    }
    resources.current = null;
    setIsListening(false);
    setReading(null);
  }, []);

  const start = useCallback(async () => {
    if (resources.current) return true;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const context = new AudioContext();
      await context.resume();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      const detector = PitchDetector.forFloat32Array(analyser.fftSize);
      detector.minVolumeDecibels = -42;
      detector.clarityThreshold = 0.86;

      const active = { context, stream, frame: 0 };
      resources.current = active;
      setIsListening(true);
      const sample = () => {
        if (resources.current !== active) return;
        analyser.getFloatTimeDomainData(buffer);
        const [frequency, clarity] = detector.findPitch(buffer, context.sampleRate);
        if (clarity > 0.82 && frequency > 70 && frequency < 1800) setReading(readingFrom(frequency, clarity));
        else setReading(null);
        active.frame = requestAnimationFrame(sample);
      };
      sample();
      return true;
    } catch (reason) {
      const message = reason instanceof DOMException && reason.name === 'NotAllowedError'
        ? 'Microphone access was blocked. Allow it in your browser settings, then try again.'
        : 'I could not start the microphone on this device.';
      setError(message);
      stop();
      return false;
    }
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { reading, isListening, error, start, stop, clearError: () => setError(null) };
}

import ABCJS from 'abcjs';
import { chooseFingerings, midiName } from './concertina';
import type { PracticeNote, Tune } from './types';

export const KESH_ABC = `X:1
T:The Kesh
R:jig
M:6/8
L:1/8
K:Gmaj
|:G3 GAB|A3 ABd|edd gdd|edB dBA|
GAG GAB|ABA ABd|edd gdd|BAF G3:|
|:B2B d2d|ege dBA|B2B dBG|ABA AGA|
BAB d^cd|ege dBd|gfg aga|bgg g3:|`;

export const MORRISONS_ABC = `X:1
T:Morrison's
R:jig
M:6/8
L:1/8
K:Edor
|:E3 B3|EBE AFD|EDE B3|dcB AFD|
E3 B3|EBE AFD|G3 FGA|dAG FED:|
Bee fee|aee fee|Bee fee|a2g fed|
Bee fee|aee fee|gfe d2A|BAG FGA|
Bee fee|aee fee|Bee fee|faf def|
g3 gfe|def g2d|edc d2A|BAG FED|`;

export const DROWSY_MAGGIE_ABC = `X:1
T:Drowsy Maggie
R:reel
M:4/4
L:1/8
K:Edor
|:E2BE dEBE|E2BE AFDF|E2BE dEBE|BABc dAFD:|
d2fd c2ec|defg afge|d2fd c2ec|BABc dAFA|
d2fd c2ec|defg afge|afge fded|BABc dAFD|`;

export const COOLEYS_ABC = `X:1
T:Cooley's
R:reel
M:4/4
L:1/8
K:Edor
|:D2|EBBA B2EB|B2AB dBAG|FDAD BDAD|FDAD dAFD|
EBBA B2EB|B2AB defg|afec dBAF|DEFD E2:|
|:gf|eB B2 efge|eB B2 gedB|A2FA DAFA|A2FA defg|
eB B2 eBgB|eB B2 defg|afec dBAF|DEFD E2:|`;

export const SWALLOWTAIL_ABC = `X:1
T:The Swallowtail
R:jig
M:6/8
L:1/8
K:Ador
|:cBA eAA|cBA edc|BGG dGG|gfe dcB|
cBA eAA|cBA e2f|gfe dcB|cBA A2d:|
efg a2b|a2b age|efg a2b|age g2d|
efg a2b|a2b age|gfe dcB|cBA A2d:|`;

// Melody-only transcription of Josh McGraw's MuseScore arrangement. Chord tones
// in bars 62–63 are reduced to the upper melody note for concertina practice.
export const BECALMED_ABC = `X:1
T:Becalmed
C:Robin Beanland
Z:Melody transcribed from Josh McGraw's arrangement
R:air
M:3/4
L:1/8
Q:1/4=90
K:Amaj
B,2|E4 F2|G4 B2|A4 G F|G4 B2|A2 G3 F|G4 E2|
C6-|C4 E2|B,4 E2|G4 B2|c4 B2|
G4-G B|c4 B2|G4 E2|F6-|F2 z2 F G|A6|
G4-G E|C2 E4-|E6|A6|G4 E2|F6-|F4 B,2|
E4 F2|G4 B2|c4 B2|G4-G E|F2 G2 A2|
G3 A/ G/ F2|E6-|E4 G B|e2 ^d2 B2|G2 B4-|B6-|
B4 G B|A G F2 E2|C2 B,4-|B,6-|B,4-B, B,|
E2 E3 F|G3 A/ G/ F2|E6-|E4 B2|e4 e2|
c2 B3 A|B6-|B4 B2|e4 e2|f g/ f/ e2 ^d2|
e6-|e4 G B|c2 B2 G2|F2 E4-|E4 G B|A G F2 E2|
C2 B,4-|B,4-B, B,|E4 E F|G3 A/ G/ F2|
E6-|B6|G6|e6|z4 z G/ A/|B4-B A/ G/|F2 B,2 E2|
E6-|E4-E G/ A/|B4-B A/ G/|F2 B,2 E2|
E6-|E4-E G/ A/|B4-B A/ G/|F2 B,2 E2|
E6-|E6-|E6-|E6|`;

function metadata(abc: string, field: string, fallback: string): string {
  return abc.match(new RegExp(`^${field}:(.+)$`, 'm'))?.[1].trim() ?? fallback;
}

function timingFor(abc: string): { beatUnit: number; tempo: number } {
  const meter = metadata(abc, 'M', '4/4');
  const [numerator, denominator] = meter.split('/').map(Number);
  const compound = denominator === 8 && numerator >= 6 && numerator % 3 === 0;
  const beatUnit = compound ? 3 / 8 : 1 / 4;
  const tempoMatch = metadata(abc, 'Q', compound ? '3/8=82' : '1/4=92').match(/=(\d+(?:\.\d+)?)$/);
  return { beatUnit, tempo: tempoMatch ? Number(tempoMatch[1]) : compound ? 82 : 92 };
}

function positiveMod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function abcPitchToMidi(
  pitch: number,
  accidental: string | undefined,
  signature: Record<string, number>,
  measureAccidentals: Map<number, number>,
): number {
  const semitones = [0, 2, 4, 5, 7, 9, 11];
  const degree = positiveMod(pitch, 7);
  const octave = Math.floor(pitch / 7);
  const letter = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][degree];
  let alteration = measureAccidentals.get(pitch) ?? signature[letter] ?? 0;
  if (accidental === 'sharp') alteration = 1;
  if (accidental === 'flat') alteration = -1;
  if (accidental === 'natural') alteration = 0;
  if (accidental === 'dblsharp') alteration = 2;
  if (accidental === 'dblflat') alteration = -2;
  if (accidental) measureAccidentals.set(pitch, alteration);
  return 60 + octave * 12 + semitones[degree] + alteration;
}

export function parseAbcTune(abc: string, id = `tune-${Date.now()}`): Tune {
  const normalizedAbc = abc.replace(/\\\|/g, '|');
  const parsed = ABCJS.parseOnly(normalizedAbc)[0];
  if (!parsed) throw new Error('No tune was found in that ABC notation.');
  const key = metadata(normalizedAbc, 'K', 'C');
  const timing = timingFor(normalizedAbc);
  const signature: Record<string, number> = {};
  parsed.getKeySignature().accidentals?.forEach((accidental) => {
    signature[accidental.note.toUpperCase()] = accidental.acc === 'sharp' ? 1 : accidental.acc === 'flat' ? -1 : 0;
  });
  const midis: number[] = [];
  const raw: Array<{ midi: number; duration: number; measure: number; startBeat: number }> = [];
  let measure = 1;
  let timelineBeat = 0;
  const measureAccidentals = new Map<number, number>();

  parsed.lines.forEach((line) => {
    line.staff?.forEach((staff) => {
      const voice = staff.voices?.[0] ?? [];
      voice.forEach((element) => {
        if (element.el_type === 'bar') { measure += 1; measureAccidentals.clear(); return; }
        if (element.el_type !== 'note') return;
        const duration = element.duration / timing.beatUnit;
        if (element.rest) { timelineBeat += duration; return; }
        if (!element.pitches?.[0]) return;
        const pitch = element.pitches[0];
        const midi = abcPitchToMidi(pitch.pitch, pitch.accidental, signature, measureAccidentals);
        if (pitch.endTie && raw.at(-1)?.midi === midi) {
          raw.at(-1)!.duration += duration;
          timelineBeat += duration;
          return;
        }
        midis.push(midi);
        raw.push({ midi, duration, measure, startBeat: timelineBeat });
        timelineBeat += duration;
      });
    });
  });
  if (!raw.length) throw new Error('The ABC parsed, but it did not contain any playable melody notes.');

  const fingerings = chooseFingerings(midis);
  const notes: PracticeNote[] = raw.map((item, index) => {
    const note: PracticeNote = {
      id: `${id}-note-${index}`,
      midi: item.midi,
      name: midiName(item.midi),
      duration: item.duration,
      startBeat: item.startBeat,
      measure: item.measure,
      fingering: fingerings[index],
      result: 'pending',
    };
    return note;
  });

  return {
    id,
    title: metadata(normalizedAbc, 'T', 'Untitled tune'),
    rhythm: metadata(normalizedAbc, 'R', 'Tune'),
    meter: metadata(normalizedAbc, 'M', '4/4'),
    key,
    tempo: timing.tempo,
    abc: normalizedAbc,
    notes,
    updatedAt: Date.now(),
  };
}

export function builtInKesh(): Tune {
  return parseAbcTune(KESH_ABC, 'the-kesh-jig');
}

export function builtInMorrisons(): Tune {
  return parseAbcTune(MORRISONS_ABC, 'morrisons-jig');
}

export function builtInDrowsyMaggie(): Tune {
  return parseAbcTune(DROWSY_MAGGIE_ABC, 'drowsy-maggie');
}

export function builtInCooleys(): Tune {
  return parseAbcTune(COOLEYS_ABC, 'cooleys-reel');
}

export function builtInSwallowtail(): Tune {
  return parseAbcTune(SWALLOWTAIL_ABC, 'the-swallowtail-jig');
}

export function builtInBecalmed(): Tune {
  return parseAbcTune(BECALMED_ABC, 'becalmed');
}

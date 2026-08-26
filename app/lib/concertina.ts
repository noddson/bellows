import type { BellowsDirection, ConcertinaButton, Fingering, PracticeNote } from './types';

export const CONCERTINA_BUTTONS: ConcertinaButton[] = [
  // Standard 30-button Wheatstone/Lachenal C/G layout, left to right.
  { id: 'L-a1', hand: 'L', row: 'accidentals', label: 'a1', push: 52, draw: 53 },
  { id: 'L-a2', hand: 'L', row: 'accidentals', label: 'a2', push: 57, draw: 58 },
  { id: 'L-a3', hand: 'L', row: 'accidentals', label: 'a3', push: 61, draw: 63 },
  { id: 'L-a4', hand: 'L', row: 'accidentals', label: 'a4', push: 69, draw: 67 },
  { id: 'L-a5', hand: 'L', row: 'accidentals', label: 'a5', push: 68, draw: 70 },
  { id: 'R-a1', hand: 'R', row: 'accidentals', label: 'a1', push: 73, draw: 75 },
  { id: 'R-a2', hand: 'R', row: 'accidentals', label: 'a2', push: 81, draw: 79 },
  { id: 'R-a3', hand: 'R', row: 'accidentals', label: 'a3', push: 80, draw: 82 },
  { id: 'R-a4', hand: 'R', row: 'accidentals', label: 'a4', push: 85, draw: 87 },
  { id: 'R-a5', hand: 'R', row: 'accidentals', label: 'a5', push: 93, draw: 89 },

  { id: 'L-1', hand: 'L', row: 'C', label: '1', push: 48, draw: 55 },
  { id: 'L-2', hand: 'L', row: 'C', label: '2', push: 55, draw: 59 },
  { id: 'L-3', hand: 'L', row: 'C', label: '3', push: 60, draw: 62 },
  { id: 'L-4', hand: 'L', row: 'C', label: '4', push: 64, draw: 65 },
  { id: 'L-5', hand: 'L', row: 'C', label: '5', push: 67, draw: 69 },
  { id: 'R-1', hand: 'R', row: 'C', label: '1', push: 72, draw: 71 },
  { id: 'R-2', hand: 'R', row: 'C', label: '2', push: 76, draw: 74 },
  { id: 'R-3', hand: 'R', row: 'C', label: '3', push: 79, draw: 77 },
  { id: 'R-4', hand: 'R', row: 'C', label: '4', push: 84, draw: 81 },
  { id: 'R-5', hand: 'R', row: 'C', label: '5', push: 88, draw: 83 },

  { id: 'L-6', hand: 'L', row: 'G', label: '6', push: 47, draw: 45 },
  { id: 'L-7', hand: 'L', row: 'G', label: '7', push: 50, draw: 54 },
  { id: 'L-8', hand: 'L', row: 'G', label: '8', push: 55, draw: 57 },
  { id: 'L-9', hand: 'L', row: 'G', label: '9', push: 59, draw: 60 },
  { id: 'L-10', hand: 'L', row: 'G', label: '10', push: 62, draw: 64 },
  { id: 'R-6', hand: 'R', row: 'G', label: '6', push: 67, draw: 66 },
  { id: 'R-7', hand: 'R', row: 'G', label: '7', push: 71, draw: 69 },
  { id: 'R-8', hand: 'R', row: 'G', label: '8', push: 74, draw: 72 },
  { id: 'R-9', hand: 'R', row: 'G', label: '9', push: 79, draw: 76 },
  { id: 'R-10', hand: 'R', row: 'G', label: '10', push: 83, draw: 78 },
];

export const MIDI_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function midiName(midi: number): string {
  return `${MIDI_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function candidatesFor(midi: number): Fingering[] {
  return CONCERTINA_BUTTONS.flatMap((button) => {
    const choices: Fingering[] = [];
    (['push', 'draw'] as BellowsDirection[]).forEach((direction) => {
      if (button[direction] === midi) {
        choices.push({ buttonId: button.id, hand: button.hand, row: button.row, button: button.label, direction, midi });
      }
    });
    return choices;
  });
}

function buttonPosition(fingering: Fingering): number {
  const numeric = Number(fingering.button.replace('a', ''));
  return (fingering.row === 'accidentals' ? 0 : fingering.row === 'C' ? 6 : 12) + numeric;
}

function transitionCost(previous: Fingering | undefined, next: Fingering, midi: number): number {
  let cost = 0;
  if (midi >= 67 && next.hand === 'L') cost += 4;
  if (midi < 67 && next.hand === 'R') cost += 3;
  if (next.row === 'accidentals') cost += 2.5;
  if (next.row === 'C') cost += 0.45; // In G major, start with the G row and cross only when useful.
  if (!previous) return cost;
  if (previous.hand !== next.hand) cost += 1.25;
  if (previous.direction !== next.direction) cost += 0.8;
  if (previous.hand === next.hand) cost += Math.abs(buttonPosition(previous) - buttonPosition(next)) * 0.13;
  return cost;
}

export function chooseFingerings(midis: number[]): Fingering[] {
  const layers = midis.map((midi) => candidatesFor(midi));
  const fallback = (midi: number): Fingering => ({ buttonId: 'unavailable', hand: midi < 67 ? 'L' : 'R', row: 'G', button: '?', direction: 'push', midi });
  if (layers.some((layer) => layer.length === 0)) return midis.map((midi) => candidatesFor(midi)[0] ?? fallback(midi));

  const costs: number[][] = [];
  const back: number[][] = [];
  layers.forEach((layer, index) => {
    costs[index] = [];
    back[index] = [];
    layer.forEach((candidate, candidateIndex) => {
      if (index === 0) {
        costs[index][candidateIndex] = transitionCost(undefined, candidate, midis[index]);
        back[index][candidateIndex] = -1;
        return;
      }
      let best = Number.POSITIVE_INFINITY;
      let bestIndex = 0;
      layers[index - 1].forEach((previous, previousIndex) => {
        const value = costs[index - 1][previousIndex] + transitionCost(previous, candidate, midis[index]);
        if (value < best) { best = value; bestIndex = previousIndex; }
      });
      costs[index][candidateIndex] = best;
      back[index][candidateIndex] = bestIndex;
    });
  });

  let cursor = costs.at(-1)!.reduce((best, value, index, values) => value < values[best] ? index : best, 0);
  const chosen = new Array<Fingering>(midis.length);
  for (let index = midis.length - 1; index >= 0; index -= 1) {
    chosen[index] = layers[index][cursor];
    cursor = back[index][cursor];
  }
  return chosen;
}

export function fingeringLabel(note: PracticeNote): string {
  const row = note.fingering.row === 'accidentals' ? 'a' : '';
  return `${note.fingering.hand}${row}${note.fingering.button}`;
}

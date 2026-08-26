export type Hand = 'L' | 'R';
export type BellowsDirection = 'push' | 'draw';
export type ButtonRow = 'accidentals' | 'C' | 'G';
export type NoteResult = 'pending' | 'correct' | 'wrong' | 'missed';

export interface ConcertinaButton {
  id: string;
  hand: Hand;
  row: ButtonRow;
  label: string;
  push: number;
  draw: number;
}

export interface Fingering {
  buttonId: string;
  hand: Hand;
  row: ButtonRow;
  button: string;
  direction: BellowsDirection;
  midi: number;
}

export interface PracticeNote {
  id: string;
  midi: number;
  name: string;
  duration: number;
  startBeat: number;
  measure: number;
  fingering: Fingering;
  result: NoteResult;
  cents?: number;
  timingMs?: number;
}

export interface Tune {
  id: string;
  title: string;
  rhythm: string;
  meter: string;
  key: string;
  tempo: number;
  abc: string;
  notes: PracticeNote[];
  updatedAt: number;
}

export interface PitchReading {
  frequency: number;
  midi: number;
  note: string;
  cents: number;
  clarity: number;
}

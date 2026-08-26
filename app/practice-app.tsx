'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotationPreview } from './components/notation-preview';
import { useCamera } from './hooks/use-camera';
import { usePitchDetector } from './hooks/use-pitch-detector';
import { CONCERTINA_BUTTONS, fingeringLabel, midiName } from './lib/concertina';
import { builtInBecalmed, builtInCooleys, builtInDrowsyMaggie, builtInKesh, builtInMorrisons, builtInSwallowtail, KESH_ABC, parseAbcTune } from './lib/tunes';
import type { ButtonRow, NoteResult, PracticeNote, Tune } from './lib/types';

type Dialog = 'import' | 'library' | 'instrument' | 'history' | null;
const PHRASE_SIZE = 8;
const ROWS: ButtonRow[] = ['accidentals', 'C', 'G'];
const FALL_LOOKAHEAD_BEATS = 2.2;
const WREN_URL = 'https://mcneelamusic.com/concertinas/new-improved-the-wren-anglo-concertina-2/';

function Icon({ children }: { children: React.ReactNode }) {
  return <span className="nav-icon" aria-hidden="true">{children}</span>;
}

function resultClass(result: NoteResult | undefined, isCurrent: boolean): string {
  if (isCurrent) return 'current';
  return result && result !== 'pending' ? result : 'next';
}

function noteOffset(startBeat: number, elapsedBeat: number): number {
  const beatsUntilNote = startBeat - elapsedBeat;
  return 94 - (beatsUntilNote / FALL_LOOKAHEAD_BEATS) * 86;
}

function repeatsPreviousNoteOnButton(sequence: PracticeNote[], note: PracticeNote): boolean {
  const index = sequence.findIndex((candidate) => candidate.id === note.id);
  if (index <= 0) return false;
  const previous = sequence[index - 1];
  return previous.midi === note.midi
    && previous.fingering.buttonId === note.fingering.buttonId
    && previous.fingering.direction === note.fingering.direction;
}

export function PracticeApp() {
  const builtInTunes = useMemo(() => [builtInKesh(), builtInMorrisons(), builtInDrowsyMaggie(), builtInCooleys(), builtInSwallowtail(), builtInBecalmed()], []);
  const defaultTune = builtInTunes[0];
  const [tunes, setTunes] = useState<Tune[]>(builtInTunes);
  const [tune, setTune] = useState(defaultTune);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [tempo, setTempo] = useState(defaultTune.tempo);
  const [playing, setPlaying] = useState(false);
  const [looping, setLooping] = useState(true);
  const [elapsedBeat, setElapsedBeat] = useState(0);
  const [results, setResults] = useState<Record<string, NoteResult>>({});
  const [details, setDetails] = useState<Record<string, { cents: number; timingMs: number }>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [abcDraft, setAbcDraft] = useState(KESH_ABC);
  const [importError, setImportError] = useState<string | null>(null);
  const [runComplete, setRunComplete] = useState(false);
  const [referenceMode, setReferenceMode] = useState<'phrase' | 'tune' | null>(null);
  const [referenceBeat, setReferenceBeat] = useState(0);
  const [buttonLabelMode, setButtonLabelMode] = useState<'notes' | 'numbers'>('notes');
  const startTime = useRef(0);
  const animationFrame = useRef(0);
  const scoredNotes = useRef(new Set<string>());
  const referenceContext = useRef<AudioContext | null>(null);
  const referenceTimer = useRef<number | null>(null);
  const referenceAnimation = useRef(0);
  const referenceGeneration = useRef(0);
  const pitch = usePitchDetector();
  const camera = useCamera();

  const phraseCount = Math.max(1, Math.ceil(tune.notes.length / PHRASE_SIZE));
  const phraseNotes = useMemo(() => {
    const sliced = tune.notes.slice(phraseIndex * PHRASE_SIZE, (phraseIndex + 1) * PHRASE_SIZE);
    const origin = sliced[0]?.startBeat ?? 0;
    return sliced.map((note) => ({ ...note, startBeat: note.startBeat - origin }));
  }, [tune, phraseIndex]);
  const totalBeats = phraseNotes.length ? phraseNotes.at(-1)!.startBeat + phraseNotes.at(-1)!.duration : 0;
  const currentIndex = Math.min(phraseNotes.length - 1, Math.max(0, phraseNotes.findLastIndex((note) => note.startBeat <= elapsedBeat)));
  const currentNote = phraseNotes[currentIndex];
  const partSplit = Math.ceil(phraseCount / 2);
  const part = phraseIndex < partSplit ? 'A' : 'B';
  const partPhrase = phraseIndex < partSplit ? phraseIndex + 1 : phraseIndex - partSplit + 1;
  const correct = Object.values(results).filter((result) => result === 'correct').length;
  const attempted = Object.values(results).filter((result) => result !== 'pending').length;
  const score = attempted ? Math.round((correct / attempted) * 100) : 0;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bellows-tunes');
      if (!saved) return;
      const parsed = JSON.parse(saved) as Tune[];
      if (Array.isArray(parsed) && parsed.length) setTunes([...builtInTunes, ...parsed.filter((item) => !builtInTunes.some((builtIn) => builtIn.id === item.id))]);
    } catch { /* Invalid local data should never block practice. */ }
  }, [builtInTunes, defaultTune]);

  useEffect(() => {
    const saved = localStorage.getItem('bellows-button-labels');
    if (saved === 'notes' || saved === 'numbers') setButtonLabelMode(saved);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const tick = (now: number) => {
      const nextBeat = ((now - startTime.current) / 1000) * (tempo / 60);
      if (nextBeat >= totalBeats) {
        phraseNotes.forEach((note) => {
          if (!scoredNotes.current.has(note.id)) {
            setResults((value) => ({ ...value, [note.id]: 'missed' }));
            scoredNotes.current.add(note.id);
          }
        });
        if (looping) {
          startTime.current = now;
          setElapsedBeat(0);
          setResults({});
          setDetails({});
          scoredNotes.current.clear();
          animationFrame.current = requestAnimationFrame(tick);
        } else {
          setElapsedBeat(totalBeats);
          setPlaying(false);
          setRunComplete(true);
        }
        return;
      }
      setElapsedBeat(nextBeat);
      animationFrame.current = requestAnimationFrame(tick);
    };
    animationFrame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame.current);
  }, [looping, phraseNotes, playing, tempo, totalBeats]);

  useEffect(() => {
    if (!playing || !currentNote) return;
    phraseNotes.forEach((note, index) => {
      if (index < currentIndex && !scoredNotes.current.has(note.id)) {
        setResults((value) => ({ ...value, [note.id]: 'missed' }));
        scoredNotes.current.add(note.id);
      }
    });
  }, [currentIndex, currentNote, phraseNotes, playing]);

  useEffect(() => {
    const reading = pitch.reading;
    if (!playing || !reading || !currentNote || scoredNotes.current.has(currentNote.id)) return;
    if (reading.midi === currentNote.midi) {
      const timingMs = Math.round((elapsedBeat - currentNote.startBeat) * (60 / tempo) * 1000);
      setResults((value) => ({ ...value, [currentNote.id]: 'correct' }));
      setDetails((value) => ({ ...value, [currentNote.id]: { cents: reading.cents, timingMs } }));
      scoredNotes.current.add(currentNote.id);
    } else if (reading.clarity > 0.9) {
      setResults((value) => ({ ...value, [currentNote.id]: 'wrong' }));
    }
  }, [currentNote, elapsedBeat, pitch.reading, playing, tempo]);

  const resetRun = useCallback(() => {
    cancelAnimationFrame(animationFrame.current);
    setPlaying(false);
    setElapsedBeat(0);
    setResults({});
    setDetails({});
    scoredNotes.current.clear();
    setRunComplete(false);
  }, []);

  const changeTempo = (delta: number) => {
    setTempo((value) => {
      const next = Math.max(40, Math.min(160, value + delta));
      if (playing) startTime.current = performance.now() - elapsedBeat * (60 / next) * 1000;
      return next;
    });
  };

  const stopReference = useCallback(() => {
    referenceGeneration.current += 1;
    if (referenceTimer.current !== null) window.clearTimeout(referenceTimer.current);
    cancelAnimationFrame(referenceAnimation.current);
    referenceTimer.current = null;
    const context = referenceContext.current;
    referenceContext.current = null;
    if (context && context.state !== 'closed') void context.close();
    setReferenceBeat(0);
    setReferenceMode(null);
  }, []);

  useEffect(() => stopReference, [stopReference]);
  useEffect(() => { resetRun(); stopReference(); }, [phraseIndex, resetRun, stopReference, tune.id]);

  const togglePractice = async () => {
    if (playing) { setPlaying(false); return; }
    stopReference();
    const ready = pitch.isListening || await pitch.start();
    if (!ready) return;
    const startingBeat = elapsedBeat >= totalBeats ? 0 : elapsedBeat;
    if (elapsedBeat >= totalBeats) resetRun();
    startTime.current = performance.now() - startingBeat * (60 / tempo) * 1000;
    setRunComplete(false);
    setPlaying(true);
  };

  const playReference = (mode: 'phrase' | 'tune') => {
    if (referenceMode === mode) { stopReference(); return; }
    stopReference();
    const generation = referenceGeneration.current;
    const context = new AudioContext();
    referenceContext.current = context;
    const beatSeconds = 60 / tempo;
    const sourceNotes = mode === 'tune' ? tune.notes : phraseNotes;
    const origin = sourceNotes[0]?.startBeat ?? 0;
    sourceNotes.forEach((note) => {
      const firstOscillator = context.createOscillator();
      const secondOscillator = context.createOscillator();
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      const starts = context.currentTime + 0.08 + (note.startBeat - origin) * beatSeconds;
      const length = Math.max(0.07, note.duration * beatSeconds * 0.82);
      const frequency = 440 * 2 ** ((note.midi - 69) / 12);
      firstOscillator.type = 'triangle';
      secondOscillator.type = 'square';
      firstOscillator.frequency.value = frequency;
      secondOscillator.frequency.value = frequency;
      secondOscillator.detune.value = 7;
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.0001, starts);
      gain.gain.exponentialRampToValueAtTime(0.055, starts + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, starts + length);
      firstOscillator.connect(filter);
      secondOscillator.connect(filter);
      filter.connect(gain).connect(context.destination);
      firstOscillator.start(starts);
      secondOscillator.start(starts);
      firstOscillator.stop(starts + length + 0.02);
      secondOscillator.stop(starts + length + 0.02);
    });
    const finalNote = sourceNotes.at(-1);
    const playbackBeats = finalNote ? finalNote.startBeat - origin + finalNote.duration : 0;
    setReferenceMode(mode);
    setReferenceBeat(0);
    const visualStart = performance.now() + 80;
    const animateReference = (now: number) => {
      if (generation !== referenceGeneration.current) return;
      const referenceBeat = Math.max(0, ((now - visualStart) / 1000) / beatSeconds);
      setReferenceBeat(referenceBeat);
      if (referenceBeat < playbackBeats) referenceAnimation.current = requestAnimationFrame(animateReference);
    };
    referenceAnimation.current = requestAnimationFrame(animateReference);
    referenceTimer.current = window.setTimeout(stopReference, (playbackBeats * beatSeconds + 0.6) * 1000);
  };

  const importTune = () => {
    setImportError(null);
    try {
      const imported = parseAbcTune(abcDraft);
      stopReference();
      const next = [...builtInTunes, imported, ...tunes.filter((item) => ![...builtInTunes.map((builtIn) => builtIn.id), imported.id].includes(item.id))];
      setTunes(next);
      setTune(imported);
      setPhraseIndex(0);
      localStorage.setItem('bellows-tunes', JSON.stringify(next.filter((item) => !builtInTunes.some((builtIn) => builtIn.id === item.id))));
      setDialog(null);
    } catch (reason) {
      setImportError(reason instanceof Error ? reason.message : 'That notation could not be imported.');
    }
  };

  const loadAbcFile = async (file: File | undefined) => { if (file) setAbcDraft(await file.text()); };
  const switchTune = (nextTune: Tune) => { stopReference(); setTune(nextTune); setTempo(nextTune.tempo ?? 82); setPhraseIndex(0); setDialog(null); };
  const currentDetail = currentNote ? details[currentNote.id] : undefined;
  const referenceSequence = referenceMode === 'tune' ? tune.notes : phraseNotes;
  const referenceOrigin = referenceMode === 'tune' ? referenceSequence[0]?.startBeat ?? 0 : 0;
  const referenceIndex = Math.max(0, referenceSequence.findLastIndex((note) => note.startBeat - referenceOrigin <= referenceBeat));
  const referenceNote = referenceMode ? referenceSequence[referenceIndex] ?? null : null;
  const displayNote = referenceNote ?? currentNote;
  const activeDirection = displayNote?.fingering.direction ?? 'draw';
  const displaySequence = referenceMode === 'tune' ? tune.notes : phraseNotes;
  const repeatedButton = displayNote ? repeatsPreviousNoteOnButton(displaySequence, displayNote) : false;
  const runwaySequence = referenceMode === 'tune' ? tune.notes : phraseNotes;
  const runwayOrigin = referenceMode === 'tune' ? runwaySequence[0]?.startBeat ?? 0 : 0;
  const runwayElapsedBeat = referenceMode ? referenceBeat : elapsedBeat;
  const runwayIndex = Math.max(0, runwaySequence.findLastIndex((note) => note.startBeat - runwayOrigin <= runwayElapsedBeat));
  const runwayNotes = runwaySequence.slice(runwayIndex, runwayIndex + 8).filter((note) => note.startBeat - runwayOrigin - runwayElapsedBeat <= FALL_LOOKAHEAD_BEATS);
  const chooseButtonLabels = (mode: 'notes' | 'numbers') => {
    setButtonLabelMode(mode);
    localStorage.setItem('bellows-button-labels', mode);
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#practice" aria-label="Bellows home"><span className="brand-mark"><i /><i /><i /></span><span>bellows</span></a>
        <div className="tune-heading"><span className="eyebrow">NOW PRACTISING</span><strong>{tune.title}</strong><span className="tune-meta">{tune.key} · {tune.meter} · Traditional</span></div>
        <div className="top-actions"><button className="icon-button" onClick={() => setDialog('instrument')} aria-label="Open instrument settings">⌘</button><button className="profile-button" aria-label="Local profile">ND</button></div>
      </header>

      <div className="workspace">
        <aside className="sidebar" aria-label="Primary navigation">
          <nav><a className="active" href="#practice"><Icon>▶</Icon><span>Practice</span></a><button onClick={() => setDialog('library')}><Icon>♫</Icon><span>My tunes</span></button><button onClick={() => setDialog('import')}><Icon>＋</Icon><span>Import ABC</span></button></nav>
          <div className="session-streak"><span className="streak-flame">♨</span><div><strong>First session</strong><small>A new tune is taking shape</small></div></div>
          <div className="instrument-card"><span className="eyebrow">INSTRUMENT</span><strong>McNeela Wren</strong><small>30 note buttons + air · C/G Wheatstone/Lachenal</small><button onClick={() => setDialog('instrument')}>View layout</button><a href={WREN_URL} target="_blank" rel="noreferrer">View the Wren at McNeela ↗</a></div>
        </aside>

        <section className="practice-stage" id="practice">
          <div className="stage-toolbar"><div className="phrase-title"><span className="eyebrow">PART {part} · PHRASE {partPhrase}</span><h1>See it. Hear it. Then play it.</h1></div><div className="stage-options"><div className="reference-controls"><button className={`full-tune-button ${referenceMode === 'tune' ? 'playing' : ''}`} onClick={() => playReference('tune')} aria-pressed={referenceMode === 'tune'}><span>{referenceMode === 'tune' ? '■' : '▶'}</span>{referenceMode === 'tune' ? 'Stop tune' : 'Listen to full tune'}</button><button className={`reference-button ${referenceMode === 'phrase' ? 'playing' : ''}`} onClick={() => playReference('phrase')} aria-pressed={referenceMode === 'phrase'}>{referenceMode === 'phrase' ? '■' : '♫'} <span>{referenceMode === 'phrase' ? 'Stop phrase' : 'Hear phrase'}</span></button></div><div className="label-mode-control"><span>BUTTON LABELS</span><div role="group" aria-label="Button label style"><button className={buttonLabelMode === 'notes' ? 'selected' : ''} onClick={() => chooseButtonLabels('notes')} aria-pressed={buttonLabelMode === 'notes'}>Notes</button><button className={buttonLabelMode === 'numbers' ? 'selected' : ''} onClick={() => chooseButtonLabels('numbers')} aria-pressed={buttonLabelMode === 'numbers'}>Numbers</button></div><small>{activeDirection} notes</small></div><div className="tempo-control"><button onClick={() => changeTempo(-2)} aria-label="Decrease tempo">−</button><div><strong>{tempo}</strong><span>BPM</span></div><button onClick={() => changeTempo(2)} aria-label="Increase tempo">＋</button></div></div></div>
          <div className="phrase-nav" aria-label="Tune phrases">{Array.from({ length: phraseCount }, (_, index) => <button key={index} className={index === phraseIndex ? 'active' : ''} onClick={() => { stopReference(); setPhraseIndex(index); }}><span>{index < partSplit ? 'A' : 'B'}</span>{index < partSplit ? index + 1 : index - partSplit + 1}</button>)}</div>
          <div className="notation-strip" aria-label="Current phrase, in Coover-inspired tablature"><div className="tab-direction-labels"><span>DRAW</span><span>PUSH</span></div><div className="tab-notes">{phraseNotes.map((note, index) => { const state = resultClass(results[note.id], index === currentIndex); return <div className={`tab-note ${state}`} key={note.id}><span className="note-name">{note.name.replace(/\d/, '')}</span><span className="staff-note">♪</span><span className={`tab-number ${note.fingering.direction}`}>{fingeringLabel(note)}{note.fingering.direction === 'draw' ? '↑' : '↓'}</span></div>; })}</div><div className="measure-number">BARS {phraseNotes[0]?.measure ?? 1}–{phraseNotes.at(-1)?.measure ?? 1}</div></div>

          <div className={`playfield ${camera.enabled ? 'camera-on' : ''}`}>
            <video className="camera-feed" ref={camera.videoRef} muted playsInline aria-label="Camera view of your hands" />
            <div className="falling-highway" aria-label="Upcoming notes split by hand">{(['L', 'R'] as const).map((hand) => { const arrivingNote = runwaySequence[runwayIndex]; return <div className={`hand-lane ${hand === 'L' ? 'left-lane' : 'right-lane'}`} key={hand}><span className="lane-label">{hand === 'L' ? 'LEFT HAND' : 'RIGHT HAND'}</span>{runwayNotes.filter((note) => note.fingering.hand === hand).map((note) => <span key={note.id} className={`falling-note ${note.duration <= 0.5 ? 'quick-note' : ''} ${note.id === arrivingNote?.id ? 'at-line' : ''} ${note.fingering.direction} ${repeatsPreviousNoteOnButton(runwaySequence, note) ? 'repeat-button' : ''} ${results[note.id] ?? ''}`} style={{ top: `${noteOffset(note.startBeat - runwayOrigin, runwayElapsedBeat)}%` }}><b>{note.name.replace(/\d/, '')}</b><small>{fingeringLabel(note)}</small></span>)}<span className="timing-line" />{arrivingNote?.fingering.hand === hand && <span className={`lane-hit ${repeatsPreviousNoteOnButton(runwaySequence, arrivingNote) ? 'repeat-hit' : ''}`} key={arrivingNote.id} />}</div>; })}</div>
            {displayNote && <div className={`next-instruction ${repeatedButton ? 'repeated' : ''}`} key={displayNote.id}><span className="cue-kicker">{referenceMode ? 'PLAYBACK FINGERING' : 'CURRENT FINGERING'}</span><strong>Play {displayNote.name.replace(/\d/, '')}</strong><span className={`direction ${activeDirection}`}>{activeDirection.toUpperCase()}</span><span className="fingering-code">{fingeringLabel(displayNote)}</span><small>{displayNote.fingering.hand === 'R' ? 'Right' : 'Left'} hand · {displayNote.fingering.row === 'accidentals' ? 'accidental' : displayNote.fingering.row} row · Button {displayNote.fingering.button}</small>{repeatedButton && <span className="repeat-cue">PLAY THE SAME NOTE AGAIN</span>}</div>}
            <div className="concertina" aria-label="Top-down McNeela Wren 30-button C/G concertina diagram">
              {(['L', 'R'] as const).map((hand, handIndex) => <div className={`end ${hand === 'L' ? 'left-end' : 'right-end'}`} key={hand} style={{ gridColumn: handIndex === 0 ? 1 : 3 }}><span className="hand-strap" aria-hidden="true" /><span className="hand-label">{hand === 'L' ? 'LEFT' : 'RIGHT'} HAND</span><div className="button-rows">{ROWS.map((row) => <div className={`button-row row-${row}`} key={row}>{CONCERTINA_BUTTONS.filter((button) => button.hand === hand && button.row === row).map((button) => { const lit = displayNote?.fingering.buttonId === button.id; return <span className={lit ? `lit ${activeDirection} ${repeatedButton ? 'repeat-strike' : ''}` : ''} key={`${button.id}-${lit ? displayNote.id : 'idle'}`} title={`${hand === 'L' ? 'Left' : 'Right'} ${button.label}: push ${midiName(button.push)}, draw ${midiName(button.draw)}`}>{buttonLabelMode === 'notes' ? midiName(button[activeDirection]) : button.label}</span>; })}</div>)}</div>{hand === 'R' && <><span className="wren-wordmark">Wren</span><span className="air-button" title="Air button: move the bellows without sounding a note">AIR</span></>}</div>)}
              <div className={`bellows ${activeDirection}`} role="img" aria-label={`Bellows direction: ${activeDirection}`}>{Array.from({ length: 9 }, (_, index) => <i key={index} />)}<span className="bellows-direction"><b>{activeDirection === 'draw' ? '←  DRAW  →' : '→  PUSH  ←'}</b><small>{activeDirection === 'draw' ? 'Open the bellows' : 'Close the bellows'}</small></span></div>
            </div>
          </div>

          <div className="transport"><button className="secondary-control" onClick={resetRun}>↶<span>Restart phrase</span></button><button className={`play-button ${playing ? 'playing' : ''}`} onClick={togglePractice}><span>{playing ? 'Ⅱ' : '▶'}</span>{playing ? 'Pause' : 'Start listening'}</button><button className={`secondary-control loop-control ${looping ? 'enabled' : ''}`} onClick={() => setLooping((value) => !value)}><span>Loop phrase</span>↻</button></div>
          <p className="privacy-note"><span>●</span> Your microphone and camera stay on this device. Nothing is uploaded.</p>
          {(pitch.error || camera.error) && <div className="inline-error" role="alert">{pitch.error ?? camera.error}<button onClick={() => { pitch.clearError(); camera.clearError(); }}>×</button></div>}
        </section>

        <aside className="coach-panel">
          <div className="coach-heading"><span className={`live-dot ${playing ? 'listening' : ''}`} /><div><span className="eyebrow">LIVE COACH</span><strong>{playing ? 'Listening to you' : 'Ready when you are'}</strong></div></div>
          <div className={`score-ring ${attempted ? 'has-score' : ''}`} style={{ '--score': `${score * 3.6}deg` } as React.CSSProperties}><strong>{attempted ? score : '—'}</strong><span>{attempted ? 'ACCURACY' : 'THIS RUN'}</span></div>
          <div className="feedback-preview"><div className="feedback-row"><span className="feedback-icon pitch">♬</span><div><b>Pitch</b><small>{pitch.reading ? `${pitch.reading.frequency.toFixed(1)} Hz` : 'Play a note to begin'}</small></div><em className={pitch.reading?.midi === currentNote?.midi ? 'good-text' : ''}>{pitch.reading?.note ?? '—'}</em></div><div className="feedback-row"><span className="feedback-icon timing">◷</span><div><b>Timing</b><small>{currentDetail ? (Math.abs(currentDetail.timingMs) < 90 ? 'Right in the pocket' : currentDetail.timingMs < 0 ? 'A little early' : 'A little late') : 'Waiting for the beat'}</small></div><em>{currentDetail ? `${currentDetail.timingMs > 0 ? '+' : ''}${currentDetail.timingMs}ms` : '—'}</em></div><div className="feedback-row"><span className="feedback-icon bellows-icon">↔</span><div><b>Bellows</b><small>Direction for this note</small></div><em className={`${activeDirection}-text`}>{activeDirection.toUpperCase()}</em></div></div>
          <div className="tip-card"><span className="eyebrow">A SMALL THING TO TRY</span><p>{!playing && elapsedBeat === 0 ? 'Use the right-hand air button to put the bellows near the middle before you start.' : activeDirection === 'draw' ? 'Keep your right wrist relaxed as you draw. Let the bellows do the work.' : 'Compress from both hands evenly. Keep the end plates parallel.'}</p></div>
          <button className={`camera-toggle ${camera.enabled ? 'active' : ''}`} onClick={camera.toggle}><span>◎</span>{camera.enabled ? 'Hide hand overlay' : 'Show camera hand overlay'}</button>
          <button className="run-history" onClick={() => setDialog('history')}>View practice history <span>→</span></button>
        </aside>
      </div>

      {dialog && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}><section className={`dialog-card dialog-${dialog}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title"><button className="dialog-close" onClick={() => setDialog(null)} aria-label="Close">×</button>
        {dialog === 'import' && <><span className="eyebrow">ABC → WREN TAB</span><h2 id="dialog-title">Bring in a tune</h2><p className="dialog-intro">Paste ABC notation or choose an <code>.abc</code> file. Bellows translates every melody note into a practical 30-button C/G fingering on this device.</p><div className="import-grid"><div><label className="field-label" htmlFor="abc-input">ABC NOTATION</label><textarea id="abc-input" value={abcDraft} onChange={(event) => setAbcDraft(event.target.value)} spellCheck={false} /><div className="file-row"><label className="file-button">Choose .abc file<input type="file" accept=".abc,.txt,text/plain" onChange={(event) => void loadAbcFile(event.target.files?.[0])} /></label><span>Open-source rendering by abcjs</span></div><div className="tune-resources"><span>Find more tune notation:</span><a href="https://abcnotation.com/" target="_blank" rel="noreferrer">ABCnotation.com ↗</a><a href="https://thesession.org/" target="_blank" rel="noreferrer">The Session ↗</a></div></div><div className="sheet-reference"><span className="field-label">YOUR KESH JIG REFERENCE</span><img src={`${import.meta.env.BASE_URL}kesh-jig-reference.png`} alt="The Kesh Jig sheet music supplied as the lesson reference" /><p>The image is kept as a visual reference. The editable ABC at left drives exact notes, timing, playback, and tablature.</p></div></div><div className="preview-wrap"><span className="field-label">LIVE NOTATION PREVIEW</span><NotationPreview abc={abcDraft} /></div>{importError && <p className="form-error" role="alert">{importError}</p>}<div className="dialog-actions"><button className="text-button" onClick={() => setDialog(null)}>Cancel</button><button className="primary-action" onClick={importTune}>Create practice lesson <span>→</span></button></div></>}
        {dialog === 'library' && <><span className="eyebrow">MY TUNES</span><h2 id="dialog-title">What do you want to play?</h2><div className="tune-list">{tunes.map((item) => <button key={item.id} onClick={() => switchTune(item)} className={item.id === tune.id ? 'selected' : ''}><span className="tune-letter">{item.title.slice(0, 1)}</span><span><strong>{item.title}</strong><small>{item.rhythm} · {item.meter} · {item.key}</small></span><em>{Math.ceil(item.notes.length / PHRASE_SIZE)} phrases</em></button>)}</div><button className="primary-action library-import" onClick={() => setDialog('import')}>＋ Import another tune</button></>}
        {dialog === 'instrument' && <><span className="eyebrow">YOUR INSTRUMENT</span><h2 id="dialog-title">McNeela Wren 30-button C/G</h2><p className="dialog-intro">The Wren uses the Wheatstone/Lachenal layout: 30 sounding buttons across the C, G, and accidental rows, plus the right-hand air button. Every button below shows the note heard when you push and draw. <a className="wren-product-link" href={WREN_URL} target="_blank" rel="noreferrer">See the Wren at McNeela ↗</a></p><div className="layout-legend"><span><i className="push-swatch" />Push</span><span><i className="draw-swatch" />Draw</span><span><i className="current-swatch" />Current button in practice</span></div><div className="instrument-layout">{(['L', 'R'] as const).map((hand) => <section className="instrument-hand-card" key={hand}><h3>{hand === 'L' ? 'Left hand' : 'Right hand'}</h3>{ROWS.map((row) => <div className="instrument-row" key={row}><span className="row-name">{row === 'accidentals' ? 'Accidentals' : `${row} row`}</span><div className="instrument-buttons">{CONCERTINA_BUTTONS.filter((button) => button.hand === hand && button.row === row).map((button) => <div className="layout-button" key={button.id}><b>{button.label}</b><span className="push-note">↓ {midiName(button.push)}</span><span className="draw-note">↑ {midiName(button.draw)}</span></div>)}</div></div>)}{hand === 'R' && <div className="air-layout"><b>AIR</b><span>Right thumb · moves the bellows without sounding a note</span></div>}</section>)}</div><p className="layout-note">↓ Push · ↑ Draw. Octave numbers distinguish low and high versions of the same note.</p></>}
        {dialog === 'history' && <><span className="eyebrow">THIS PHRASE</span><h2 id="dialog-title">See where to practise next</h2><p className="dialog-intro">Each tile is one note. Green notes matched; coral notes need another pass.</p><div className="heatmap">{phraseNotes.map((note) => <div key={note.id} className={results[note.id] ?? 'pending'}><strong>{note.name.replace(/\d/, '')}</strong><span>{fingeringLabel(note)}</span></div>)}</div><div className="history-summary"><div><strong>{score}%</strong><span>accuracy</span></div><div><strong>{correct}</strong><span>notes matched</span></div><div><strong>{phraseNotes.length - correct}</strong><span>to revisit</span></div></div><button className="primary-action" onClick={() => { setDialog(null); resetRun(); }}>Practise this phrase again</button></>}
      </section></div>}
      {runComplete && <div className="run-complete"><span className="eyebrow">PHRASE COMPLETE</span><strong>{score}%</strong><p>{score >= 85 ? 'That is settling into your hands.' : 'Good first pass. The heat map shows exactly where to slow down.'}</p><div><button onClick={() => { setRunComplete(false); setDialog('history'); }}>See note heat map</button><button onClick={resetRun}>Play it again</button></div></div>}
    </main>
  );
}

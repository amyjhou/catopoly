import { TEXT } from '../../config';
import { play as sound } from '../../audio/audio';
import { hogs } from '../../hogs/session';
import { TUTORIAL, type TutorialStep } from '../../hogs/tutorial';
import { Button } from '../common';
import { cardArt } from './HogCard';
import { useEffect } from 'react';

const T = TEXT.hogs.tutorial;

/** Granny Mittens and her speech bubble. */
export function Coach({ step, index }: { step: TutorialStep; index: number }) {
  const words = T.steps[step.id];
  useEffect(() => sound('pop'), [index]);
  // Stay clear of whatever the step points at.
  const low = step.focus.some((f) => f.startsWith('target') || f === 'meter');
  const middle = step.focus.length === 0;
  return (
    <div className={`coach ${low ? 'low' : ''} ${middle ? 'middle' : ''}`} role="dialog" aria-label={words.h} key={index}>
      <img src={cardArt('mittens')} alt={T.teacher} draggable={false} />
      <div>
        <h3>{words.h}</h3>
        <p aria-live="polite">{words.p}</p>
        <div className="coach-row">
          <span className="muted small">{T.progress(index + 1, TUTORIAL.length)}</span>
          <Button kind="ghost" onClick={() => hogs.endTutorial()}>
            {T.skip}
          </Button>
          {!step.want && <Button onClick={() => hogs.nextLesson()}>{index === 0 ? T.begin : T.next}</Button>}
        </div>
      </div>
    </div>
  );
}

export function LessonDone() {
  useEffect(() => sound('win'), []);
  return (
    <div className="hm-over">
      <div className="card hm-result">
        <img src={cardArt('mittens')} alt={T.teacher} width={150} height={150} />
        <h2>{T.doneTitle}</h2>
        <p>{T.done}</p>
        <Button
          onClick={() => {
            hogs.endTutorial();
            hogs.startVsComputer();
          }}
        >
          {T.doneButton}
        </Button>
      </div>
    </div>
  );
}

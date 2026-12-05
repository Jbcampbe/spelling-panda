import { useEffect, useMemo } from 'react';
import { sfx } from '../../audio/sfxEngine';
import type { LessonScore } from '../../game/scoring';
import type { Language, Reward } from '../../types';
import { LESSON_TEXT, type LessonStrings } from '../i18n';
import { ArrowRightIcon, SparkleIcon, StarIcon } from '../icons';
import { PandaFace } from '../icons';

interface Props {
  lang: Language;
  score: LessonScore;
  reward: Reward;
  onContinue: () => void;
}

function message(t: LessonStrings, correct: number, total: number): string {
  if (correct >= total) return t.results.perfect;
  if (correct >= 8) return t.results.great;
  if (correct >= 5) return t.results.nice;
  return t.results.keepGoing;
}

const CONFETTI_COLORS = ['#f5b942', '#ef8fa8', '#6fa8dc', '#6cc4a4', '#a58fd6', '#f08a6c'];

export default function Results({ lang, score, reward, onContinue }: Props) {
  const t = LESSON_TEXT[lang];
  const golden = reward.kind === 'golden';
  const earned = reward.kind !== 'none';

  useEffect(() => {
    if (golden) sfx.play('fanfareGolden');
    else if (earned) sfx.play('fanfare');
    else sfx.play('correct');
  }, [golden, earned]);

  const pieces = useMemo(() => {
    const n = golden ? 44 : earned ? 24 : 0;
    return Array.from({ length: n }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.9,
      dur: 2.4 + Math.random() * 1.8,
      color: golden && i % 2 === 0 ? '#f5c542' : CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rot: Math.random() * 360,
      round: i % 3 === 0,
    }));
  }, [golden, earned]);

  return (
    <div className={`overlay overlay-center results${golden ? ' is-golden' : ''}`} lang={lang}>
      <div className="confetti" aria-hidden="true">
        {pieces.map((p, i) => (
          <i
            key={i}
            className={p.round ? 'round' : undefined}
            style={{
              left: `${p.left}%`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.dur}s`,
              background: p.color,
              transform: `rotate(${p.rot}deg)`,
            }}
          />
        ))}
      </div>
      <div className="card results-card">
        <div className="score" aria-label={t.scoreOf(score.correct, score.total)}>
          <span className="score-num">{score.correct}</span>
          <span className="score-of">/{score.total}</span>
        </div>
        <div className="stars" aria-label={t.stars(score.stars)}>
          {Array.from({ length: score.total }, (_, i) => (
            <span key={i} className={`star${i < score.stars ? ' on' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
              <StarIcon size={26} filled={i < score.stars} />
            </span>
          ))}
        </div>
        <p className="encourage">{message(t, score.correct, score.total)}</p>
        {earned && (
          <div className="reward-badge">
            {golden ? <SparkleIcon size={30} /> : null}
            <span className={`reward-panda${golden ? ' golden' : ''}`}>
              <PandaFace color={golden ? 'golden' : 'classic'} size={72} />
            </span>
            {golden ? <SparkleIcon size={30} /> : null}
          </div>
        )}
        <button type="button" className="btn btn-primary btn-lg" aria-label={t.continue} onClick={onContinue}>
          <ArrowRightIcon size={40} />
        </button>
      </div>
    </div>
  );
}

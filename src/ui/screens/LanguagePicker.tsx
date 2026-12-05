import { sfx } from '../../audio/sfxEngine';
import { AVAILABLE_LANGUAGES } from '../../data/words';
import type { Language } from '../../types';
import { ArrowLeftIcon, FlagIcon } from '../icons';
import { LANGUAGE_NAME } from '../i18n';

interface Props {
  onBack: () => void;
  onPick: (lang: Language) => void;
}

/** Lesson language step (SPEC R-LNG-1): one big flag per language, shown before every lesson. */
export default function LanguagePicker({ onBack, onPick }: Props) {
  return (
    <div className="overlay overlay-center">
      <div className="card level-card">
        <header className="card-top">
          <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
            <ArrowLeftIcon size={26} />
          </button>
        </header>
        <div className="level-row lang-row">
          {AVAILABLE_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              lang={lang}
              className={`level-btn lang-btn lang-${lang}`}
              aria-label={LANGUAGE_NAME[lang]}
              onClick={() => {
                sfx.unlock();
                sfx.play('tap');
                onPick(lang);
              }}
            >
              <FlagIcon lang={lang} width={96} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

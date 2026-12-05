import { useEffect, useState } from 'react';
import type { AppSpeechProvider } from '../../speech';
import { AVAILABLE_LANGUAGES } from '../../data/words';
import { LANGUAGES, type DeviceSettings, type Language, type Profile } from '../../types';
import { browserLanguage, LANGUAGE_NAME, PARENT_TEXT } from '../i18n';
import { ArrowLeftIcon, DownloadIcon, FlagIcon, TrashIcon, WarnIcon } from '../icons';
import { getInstallEvent, onInstallEventChange } from '../util';

interface Props {
  speech: AppSpeechProvider;
  settings: DeviceSettings;
  profile: Profile | null;
  onChange: (patch: Partial<DeviceSettings>) => void;
  onDelete: (id: string) => Promise<void>;
  onBack: () => void;
}

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Spoken by the voice test; the server speaks its own copy of these (api/tts.ts). */
const TEST_TEXT: Record<Language, string> = {
  en: 'Hello! Can you spell panda?',
  pt: 'Olá! Você sabe soletrar panda?',
  fr: 'Bonjour ! Sais-tu écrire panda ?',
  es: '¡Hola! ¿Sabes escribir panda?',
};

/** R-PAR-2 / R-PAR-3: the only place with explanatory text. */
export default function Parent({ speech, settings, profile, onChange, onDelete, onBack }: Props) {
  const [voices, setVoices] = useState(() => speech.getUsVoices());
  const [installEvt, setInstallEvt] = useState(getInstallEvent);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => speech.onVoicesChanged(() => setVoices(speech.getUsVoices())), [speech]);
  useEffect(() => onInstallEventChange(() => setInstallEvt(getInstallEvent())), []);
  useEffect(() => () => speech.cancel(), [speech]);

  const available = speech.isAvailable();
  const ios = isIos();
  const uiLang: Language = settings.uiLang ?? browserLanguage();
  const t = PARENT_TEXT[uiLang];
  const test = (lang: Language) =>
    void speech.speakTest(TEST_TEXT[lang], lang === 'en' ? settings.voiceURI : undefined, lang).catch(() => {});

  return (
    <div className="screen screen-parent" lang={uiLang}>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label={t.back} onClick={onBack}>
          <ArrowLeftIcon size={26} />
        </button>
        <h1 className="parent-title">{t.title}</h1>
      </header>
      <div className="parent-body">
        {!available && (
          <p className="notice" role="alert">
            <WarnIcon size={22} />
            <span>{t.noSpeech}</span>
          </p>
        )}

        <section className="panel">
          <h2>{t.language}</h2>
          <p>{t.languageHelp}</p>
          <div className="field-row">
            <select
              className="select"
              aria-label={t.language}
              value={settings.uiLang ?? ''}
              onChange={(e) => onChange({ uiLang: (e.target.value || undefined) as Language | undefined })}
            >
              <option value="">{t.languageAuto}</option>
              {LANGUAGES.map((l) => (
                <option key={l} value={l} lang={l}>
                  {LANGUAGE_NAME[l]}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="panel">
          <h2>{t.voice}</h2>
          <p>{t.voiceHelp}</p>
          <div className="field-row">
            <select
              className="select"
              aria-label={t.voice}
              value={settings.voiceURI ?? ''}
              onChange={(e) => onChange({ voiceURI: e.target.value || undefined })}
            >
              <option value="">{t.voiceAuto}</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            {AVAILABLE_LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                className="btn btn-soft"
                disabled={!available}
                aria-label={t.testFor(LANGUAGE_NAME[l])}
                onClick={() => test(l)}
              >
                <FlagIcon lang={l} width={30} />
                <span>{t.test}</span>
              </button>
            ))}
          </div>
          {available && voices.length === 0 && (
            <p className="muted">{t.noUsVoices}</p>
          )}
        </section>

        <section className="panel">
          <h2>{t.sound}</h2>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.sfxEnabled}
              onChange={(e) => onChange({ sfxEnabled: e.target.checked })}
            />
            <span className="toggle-track" aria-hidden="true" />
            <span>{t.sfx}</span>
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.ambientEnabled}
              onChange={(e) => onChange({ ambientEnabled: e.target.checked })}
            />
            <span className="toggle-track" aria-hidden="true" />
            <span>{t.ambient}</span>
          </label>
        </section>

        <section className="panel">
          <h2>{t.install}</h2>
          {isStandalone() ? (
            <p>{t.installed}</p>
          ) : (
            <>
              <p>{t.installWhy}</p>
              {ios ? (
                <ol className="steps">
                  {t.iosSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : installEvt ? (
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => {
                    void installEvt.prompt().then(() => installEvt.userChoice);
                  }}
                >
                  <DownloadIcon size={22} />
                  <span>{t.installBtn}</span>
                </button>
              ) : (
                <p className="muted">{t.installMenu}</p>
              )}
            </>
          )}
        </section>

        {profile && (
          <section className="panel panel-danger">
            <h2>{t.deletePlayer}</h2>
            <p>
              {t.deleteWarn(profile.name)[0]}
              <strong>{profile.name}</strong>
              {t.deleteWarn(profile.name)[1]}
            </p>
            {!confirmDelete ? (
              <button type="button" className="btn btn-soft" onClick={() => setConfirmDelete(true)}>
                <TrashIcon size={22} />
                <span>{t.deleteBtn(profile.name)}</span>
              </button>
            ) : (
              <div className="field-row">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={deleting}
                  onClick={() => {
                    setDeleting(true);
                    onDelete(profile.id).catch(() => setDeleting(false));
                  }}
                >
                  <TrashIcon size={22} />
                  <span>{t.deleteYes}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

import { setSiteLanguage, useSiteLanguage } from '../../utils/useSiteLanguage';

export default function LanguageSwitch() {
    const language = useSiteLanguage();
    return <div className="site-language-switch" role="group" aria-label={language === 'ru' ? 'Язык сайта' : 'Site language'}>
        <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setSiteLanguage('en')}>EN</button>
        <button type="button" lang="ru" aria-label="Русский" aria-pressed={language === 'ru'} onClick={() => setSiteLanguage('ru')}>RU</button>
    </div>;
}

import { Printer, ArrowUpRight } from 'lucide-react';
import LanguageSwitch from '../layout/LanguageSwitch';
import { useSiteLanguage } from '../../utils/useSiteLanguage';
import { contacts, engineeringCv } from '../../data/engineeringCv';
import './EngineeringCv.css';

export default function CVPage3D() {
    const language = useSiteLanguage();
    const ru = language === 'ru';
    const cv = engineeringCv(language);
    return <main className="engcv" lang={language}>
        <div className="engcv-wrap">
            <nav aria-label={ru ? 'Портфолио' : 'Portfolio'}>
                <a className="engcv-word" href="/">Muvs</a>
                <a href="/code">{ru ? 'Код' : 'Code'}</a>
                <a href="/music">{ru ? 'Музыка' : 'Music'}</a>
                <LanguageSwitch />
                <button type="button" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />{ru ? 'Печать / PDF' : 'Print / PDF'}</button>
            </nav>
            <header>
                <div>
                    <p className="engcv-role">{cv.role}</p>
                    <h1>{cv.name.split(' ').map(word => <span key={word}>{word}</span>)}</h1>
                    <p className="engcv-location">{cv.location}</p>
                    <p className="engcv-intro">{cv.intro}</p>
                    <div className="engcv-links">
                        {Object.entries(contacts).map(([label, url]) => <a key={label} href={url}>{label} <ArrowUpRight size={18} aria-hidden="true" /></a>)}
                        <a href="/code">{ru ? 'Все проекты' : 'Portfolio'} <ArrowUpRight size={18} aria-hidden="true" /></a>
                    </div>
                </div>
                <figure><img src="/images/menu/about-portrait-v1.webp" alt="" fetchPriority="high" /></figure>
            </header>
            <section className="engcv-cases">
                <h2>{ru ? 'Избранные проекты' : 'Selected projects'}</h2>
                <div>{cv.projects.map(([title, tech, text, href]) =>
                    <article key={title}>
                        <h3>{href ? <a href={href}>{title} <ArrowUpRight size={20} aria-hidden="true" /></a> : title}</h3>
                        <p className="engcv-tech">{tech}</p>
                        <p>{text}</p>
                    </article>)}</div>
            </section>
            <section className="engcv-jobs">
                <h2>{ru ? 'Опыт работы' : 'Experience'}</h2>
                {cv.jobs.map(([name, dates, role, text]) => <article key={name}>
                    <div><h3>{name}</h3><p className="engcv-tech">{dates}</p></div>
                    <div><strong>{role}</strong><p>{text}</p></div>
                </article>)}
            </section>
            <section className="engcv-details">
                <h2>{ru ? 'Навыки и образование' : 'Skills & education'}</h2>
                <dl>{cv.skills.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
            </section>
            <footer>
                <a href="https://muvs.dev/cv">muvs.dev/cv</a>
                <a href={contacts.LinkedIn}>LinkedIn / nikita-antimonov-88989424a</a>
                <a href={contacts.GitHub}>GitHub / undergnarly</a>
            </footer>
        </div>
    </main>;
}

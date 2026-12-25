export const contacts = {
    Telegram: 'https://t.me/muvs_music',
    LinkedIn: 'https://www.linkedin.com/in/nikita-antimonov-88989424a/',
    GitHub: 'https://github.com/undergnarly',
};

export function engineeringCv(language) {
    const local = (en, ru) => language === 'ru' ? ru : en;
    return {
        name: local('Nikita Antimonov', 'Никита Антимонов'),
        role: local('Python & AI Engineer', 'Python-разработчик и AI Engineer'),
        intro: local(
            'I build tools for operations teams and musicians. I’ve spent about a decade in software, including eight years with Python and Django. At Nuanu, I connect AI agents to business systems and build voice interfaces.',
            'Создаю сервисы для бизнеса и инструменты для музыкантов. Около десяти лет в разработке, из них примерно восемь работаю с Python и Django. В Nuanu подключаю ИИ-агентов к бизнес-системам и разрабатываю голосовые интерфейсы.'),
        location: local('Bali, Indonesia · UTC+8 · Remote preferred, open to hybrid work in Bali', 'Бали, Индонезия · UTC+8 · Предпочитаю удалёнку, открыт к гибриду на Бали'),
        projects: [
            ['Aurora AI', 'OpenAI Realtime · WebRTC · WebGL · Next.js',
                local('I build the digital guide visitors talk to at Nuanu in Bali. Aurora listens, answers aloud and shows photos of places around the park. A light ring tells visitors when to speak. I work on the handoff between listening and playback so the avatar can handle interruptions. I also built the operator console and separated test sessions from real conversations for quality reviews.',
                    'Разрабатываю цифрового гида для гостей Nuanu на Бали. Аврора слушает вопрос, отвечает голосом и показывает фотографии мест в парке. Световое кольцо подсказывает, когда можно говорить. Работаю над тем, чтобы аватар вовремя останавливал ответ, если его перебили. Сделал панель оператора и разделил тестовые сессии и диалоги с посетителями для оценки качества.')],
            ['Corpus', local('Company knowledge · Search · MCP', 'База знаний · Поиск · MCP'),
                local('I develop and maintain Corpus, an open-source platform that companies can run on their own infrastructure. It brings documents and connected business data into a searchable workspace. I worked on the path from the first question to a verifiable answer, including onboarding in the user’s language and links back to original sources. I also work on access controls for agents that query Odoo.',
                    'Разрабатываю и поддерживаю Corpus — открытую платформу для работы со знаниями компании. Её можно развернуть на собственной инфраструктуре. Сотрудники ищут информацию в документах и подключённых системах и проверяют ответы по первоисточникам. Я работал над первым запуском на языке пользователя и переходом от ответа к исходному документу. Отдельная часть моей работы — права доступа агентов к Odoo.'),
                'https://github.com/nuanu-ai/Corpus'],
            ['Fleetgram', 'TypeScript · Telegram · AI agents',
                local('I built a Telegram workspace where each topic has its own agent and memory. A follow-up can continue a task directly, while a complex request goes through a planner. I wrote regression tests for routing and for keeping conversations separate.',
                    'Разработал систему ИИ-агентов в Telegram. В каждой теме работает отдельный агент со своей памятью. Короткое уточнение продолжает задачу, а сложный запрос проходит через планировщик. Написал тесты для проверки маршрутизации и изоляции контекста между темами.')],
            ['AdsUp.pro', 'Google Ads · Meta · Messenger · WhatsApp',
                local('I worked on the connections between ad campaigns and customer conversations. A business owner can adjust a campaign, follow up on an enquiry and trace a sale back to the ad that brought the customer in.',
                    'Работал над интеграциями рекламных кабинетов и мессенджеров. Владелец бизнеса может изменить кампанию, продолжить диалог с покупателем и проследить, какое объявление привело к продаже.')],
            ['Stemflow', 'Ableton Live · Python · FastAPI',
                local('After ten years of making music, I still open unfinished tracks and wonder what I changed last time. I’m building a session tracker for Ableton Live with a Python backend and a web interface to help producers pick up a track again.',
                    'Занимаюсь музыкой десять лет и по себе знаю, как трудно вспомнить, на чём остановился в незавершённом треке. Делаю трекер сессий Ableton Live с серверной частью на Python и веб-интерфейсом, чтобы музыканту было легче вернуться к проекту.'),
                contacts.GitHub + '/Stemflow'],
        ],
        jobs: [
            ['Nuanu Creative City', local('Dec 2025 – present', 'Дек 2025 – сейчас'), 'AI Systems Developer',
                local('I develop Aurora AI and Corpus and automate document and finance workflows. I extended an Odoo MCP server and a FastAPI portal to check roles, operations and fields. My integration tests cover permission changes during an active session.', 'Разрабатываю Aurora AI и Corpus, автоматизирую документооборот и финансовые операции. Доработал MCP-сервер Odoo и портал на FastAPI, настроил проверки по ролям, операциям и полям. Покрыл тестами отзыв прав в активной сессии.')],
            [local('Independent projects', 'Независимые проекты'), local('Jan 2025 – present', 'Янв 2025 – сейчас'), local('Python & AI developer', 'Python-разработчик'),
                local('Built Fleetgram and worked on advertising integrations for AdsUp.pro. Integrated a real estate chatbot with a CRM and worked on a Next.js audio guide.', 'Разработал Fleetgram и работал над рекламными интеграциями AdsUp.pro. Подключил чат-бота к CRM агентства недвижимости и работал над аудиогидом на Next.js.')],
            ['Pacha Alpaca', local('Jan 2024 – Jan 2025', 'Янв 2024 – янв 2025'), local('Co-founder', 'Сооснователь'),
                local('Coordinated design, construction and opening of an alpaca park in Bali. Automated parts of marketing and introduced chatbots for visitor enquiries.', 'Координировал проектирование, строительство и открытие парка альпак на Бали. Автоматизировал часть маркетинга и внедрил чат-ботов для общения с посетителями.')],
            ['Action', local('Jul 2020 – Jan 2024', 'Июл 2020 – янв 2024'), local('Web developer', 'Веб-разработчик'),
                local('Built reporting tools for retail field teams, a recruitment platform for merchandisers and APIs for a mobile app with Django, PostgreSQL, Redis and Celery.', 'Создал отчётность для полевых команд, площадку для найма мерчендайзеров и API для мобильного приложения на Django, PostgreSQL, Redis и Celery.')],
            [local('IFK Vremya', 'ИФК Время'), local('Mar 2019 – Apr 2020', 'Мар 2019 – апр 2020'), local('Web developer', 'Веб-разработчик'),
                local('Built indicators, a backtesting system and a trading bot using Python, Django and PostgreSQL.', 'Разработал индикаторы, систему проверки стратегий на исторических данных и торгового бота на Python, Django и PostgreSQL.')],
            [local('Trading systems', 'Торговые системы'), local('May 2018 – Jan 2019', 'Май 2018 – янв 2019'), local('Software developer', 'Разработчик ПО'),
                local('Connected an order execution system to a neural network that generated trading signals.', 'Связал систему исполнения ордеров с нейронной сетью, которая определяла момент сделки.')],
            ['Taiga System', local('Oct 2016 – Mar 2018', 'Окт 2016 – мар 2018'), local('Full-stack web developer', 'Full-stack разработчик'),
                local('Developed APIs for Android, updated the customer portal and refactored services using Django, Celery and RabbitMQ.', 'Разрабатывал API для Android, обновлял личный кабинет и дорабатывал сервисы на Django, Celery и RabbitMQ.')],
        ],
        skills: [
            ['Backend', 'Python, Django, Django REST Framework, FastAPI, PostgreSQL, Redis, Celery, RabbitMQ'],
            [local('AI & web', 'ИИ и веб'), 'MCP, OpenAI Realtime, WebRTC, WebGL, TypeScript, React, Next.js'],
            [local('Delivery', 'Разработка'), local('Docker, GitLab CI, Helm. I use Claude Code, Codex and Cursor for small changes that I review and test before release.', 'Docker, GitLab CI, Helm. С Claude Code, Codex и Cursor вношу небольшие изменения, проверяю код и тестирую результат перед выпуском.')],
            [local('Education', 'Образование'), local('HSE University, Moscow. Master’s degree in Computer Systems and Networks, 2018.', 'НИУ ВШЭ, Москва. Магистратура по направлению «Компьютерные системы и сети», 2018.')],
            [local('Languages', 'Языки'), local('Russian and conversational English', 'Русский и разговорный английский')],
        ],
    };
}

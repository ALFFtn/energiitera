// Content for the public About page (/about).
//
// Every field set to `null` is something only the author can supply
// (role, education, real results). While a field is `null`, the About page
// shows a yellow "To be filled" marker in its place, so nothing invented
// ever goes live. Fill these in, then check the page before deploying.
//
// Fields marked "CONFIRM" were taken from HANDOFF.md / MANUAL_BOOK.md in
// this repo. Check them against the live system before publishing.

export interface AboutHighlight {
    value: string;
    label: string;
}

export interface AboutContent {
    author: {
        name: string;
        /** e.g. "Sole developer" or "Lead developer (backend and frontend)" */
        role: string | null;
        /** e.g. "B.Eng. Electrical Engineering, Institut Teknologi Sumatera (2022 to 2026)" */
        education: string | null;
        /** Personal portfolio site. */
        portfolio: string | null;
        /** One or two sentences, written in the first person by the author. */
        bio: string | null;
        email: string | null;
        linkedin: string | null;
    };
    /** One sentence each: what the author personally designed or built. */
    contributions: string[] | null;
    /** Real figures from the deployed system (anonymised where needed). */
    highlights: AboutHighlight[];
    /** Optional one line on impact, e.g. a problem the system helped find. */
    impact: string | null;
    /** Links shown at the bottom of the page. */
    links: {
        repository: string | null;
    };
}

export const ABOUT: AboutContent = {
    author: {
        // Git history of github.com/ALFFtn/energiitera is authored by Alfin Mahmud.
        name: 'Alfin Mahmud',
        role: 'Sole developer',
        // From alfin-mahmud.web.app (S1 Teknik Elektro, ITERA, Aug 2022 to May 2026).
        education: 'Bachelor of Electrical Engineering (S1), Institut Teknologi Sumatera (ITERA), 2022 to 2026',
        portfolio: 'https://alfin-mahmud.web.app',
        // Wording based on alfin-mahmud.web.app. Alfin should check it reads as his own words.
        bio: 'I am an Electrical Engineering graduate of ITERA working on IoT, automation and control, and renewable energy. I built GridMonitor on my own, from the link to the smart meter up to the web dashboard.',
        // Both listed publicly on alfin-mahmud.web.app.
        email: 'alfinmdd@gmail.com',
        linkedin: 'https://www.linkedin.com/in/alfin-mahmud-5127ab340',
    },
    // From alfin-mahmud.web.app (meter over Modbus RS485, Raspberry Pi gateway,
    // live dashboard) and the features in this repo. Alfin is the sole developer.
    contributions: [
        'Connected the Schneider iEM3255 smart meters to a Raspberry Pi gateway over Modbus RS485.',
        'Designed the MQTT topic structure and the backend worker that stores every reading in MySQL.',
        'Built the web dashboard with live updates, history charts and CSV export.',
        'Built the 3D campus live map with the grid topology from the incoming supply of Perusahaan Listrik Negara (PLN), Indonesia\'s state electricity company, to each building.',
        'Added Telegram alerts for buildings or the data worker going offline.',
        'Deployed and operate the system on the campus server with Docker Compose.',
    ],
    highlights: [
        // CONFIRM: HANDOFF.md, status on 2026-11-03.
        { value: '6', label: 'campus buildings sending live data' },
        // CONFIRM: HANDOFF.md, status on 2026-11-03 (rounded down).
        { value: '780k+', label: 'stored meter readings' },
        // CONFIRM: HANDOFF.md, Labtek 3 data starts in July.
        { value: 'Since July 2026', label: 'continuous operation (Labtek 3)' },
    ],
    // From Steminist (Dec 12): the data was used to size a generator set for procurement.
    impact: 'The measured load data has already been used in a real procurement decision: choosing the capacity of a generator set (genset).',
    links: {
        repository: 'https://github.com/ALFFtn/energiitera',
    },
};

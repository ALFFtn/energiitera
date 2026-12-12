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
        report: string | null;
    };
}

export const ABOUT: AboutContent = {
    author: {
        // Git history of github.com/ALFFtn/energiitera is authored by Alfin Mahmud.
        name: 'Alfin Mahmud',
        role: 'Sole developer',
        education: null,
        bio: null,
        email: null,
        linkedin: null,
    },
    contributions: null,
    highlights: [
        // CONFIRM: HANDOFF.md, status on 2026-11-03.
        { value: '6', label: 'campus buildings sending live data' },
        // CONFIRM: HANDOFF.md, status on 2026-11-03 (rounded down).
        { value: '780k+', label: 'stored meter readings' },
        // CONFIRM: HANDOFF.md, Labtek 3 data starts in July.
        { value: 'Since July 2026', label: 'continuous operation (Labtek 3)' },
    ],
    impact: null,
    links: {
        repository: null,
        report: null,
    },
};

export const ANGLES = [
  { title: "Proof Addiction", point: "You built the hard part of every idea to prove you could, then stopped before anyone could judge it.", why: "Six repos, all finished at the engine, none at the front door." },
  { title: "The 90% Graveyard", point: "Four apps at ninety percent. The last ten percent was never technical.", why: "Your commit history stops in the same place every time." },
  { title: "The False Wait", point: "Two years of calling a decision “timing.”", why: "You said the same sentence in three different years.", written: true },
  { title: "Hiring someone to do what I love", point: "You outsourced the work you actually enjoyed because you thought it was what a founder was supposed to do.", why: "You hired a designer and then micro-managed them." }
];

export const ITEMS = {
  Stories: [
    { title: "The False Wait", meta: "312 words · last touched Friday", status: "Writing", to: "write", hot: true },
    { title: "Mid-Climb", meta: "Saved Jul 12", status: "Ready to write", to: "write" }
  ],
  Thoughts: [
    { title: "Nobody hires a generalist twice", meta: "Saved Jul 18", status: "Ready to write", to: "write" },
    { title: "A strength with an expiry date", meta: "Saved Jul 12", status: "Ready to write", to: "write" }
  ],
  Angles: [
    { title: "Proof Addiction", meta: "From “The 90% Graveyard”", status: "New", to: "write", hot: true },
    { title: "Hiring someone to do what I love", meta: "From “The False Wait”", status: "New", to: "write" }
  ],
  Drafts: [
    { title: "From ones and zeros to people", meta: "Published Aug 1", status: "Live", to: "write" },
    { title: "Why process beats progress", meta: "Published Jul 25", status: "Live", to: "write" },
    { title: "The tool I built to avoid the work", meta: "Published Jul 18", status: "Live", to: "write" },
    { title: "Nobody hires a generalist twice", meta: "Published Jul 4", status: "Live", to: "write" }
  ]
};

export const WEEKS = [
  { label: "Week one", theme: "inside the problem", slots: [
    { day: "Mon 8", title: "Proof Addiction", kind: "Story post" },
    { day: "Wed 10", title: "The 90% Graveyard", kind: "Story post" },
    { day: "Fri 12", title: "A strength with an expiry date", kind: "Short thought" }
  ]},
  { label: "Week two", theme: "what you did about it", slots: [
    { day: "Mon 15", title: "Mid-Climb", kind: "Story post" },
    { day: "Wed 17", title: "Hiring someone to do what I love", kind: "Story post" },
    { day: "Fri 19", title: "Two years of the same sentence", kind: "Series, part one" }
  ]}
];

export const GOALS = ["Be known for one thing", "More engagement", "Attract clients"];

export const THEMES = ["Shipping fear", "Solo building", "Leaving corporate", "Hiring"];

export const BRIEF = [
  { label: "The angle", text: "Two years of calling a decision “timing.”", tint: 'var(--color-accent-700)' },
  { label: "Still open", text: "What the two years actually cost you.", tint: '#a8005a' },
  { label: "Your proof", text: "You said the same sentence in 2022, 2023 and 2024.", tint: 'var(--color-neutral-600)' },
  { label: "How to close", text: "Name the decision you finally made, not the lesson.", tint: 'var(--color-neutral-600)' }
];

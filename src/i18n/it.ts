import type { ClimbStyle } from '../model/types';

/** All UI strings. Italian only for the MVP; add en.ts with the same shape later. */
export const t = {
  appName: 'ChalkNotes',
  tagline: 'Il tuo quaderno del beta',
  library: {
    title: 'Progetti',
    empty: 'Nessun progetto ancora.',
    emptyHint: 'Crea il primo e mappa il crux direttamente in falesia, anche senza rete.',
    newProject: 'Nuovo progetto',
    edit: 'Modifica',
    updated: 'Modificato',
    build: 'Versione',
    broken: (n: number) => `${n} progetto/i non leggibile/i: controlla i backup.`,
  },
  form: {
    newTitle: 'Nuovo progetto',
    editTitle: 'Modifica progetto',
    name: 'Nome via / blocco',
    namePlaceholder: 'es. Bimbaluna',
    grade: 'Grado',
    gradePlaceholder: 'es. 7b+',
    style: 'Stile',
    crag: 'Falesia',
    cragPlaceholder: 'es. Arco',
    sector: 'Settore',
    sectorPlaceholder: 'es. Massone',
    create: 'Crea e apri',
    save: 'Salva',
    cancel: 'Annulla',
    delete: 'Elimina progetto',
    confirmDelete: 'Tocca di nuovo per eliminare',
    nameRequired: 'Il nome è obbligatorio.',
  },
  style: {
    boulder: 'Boulder',
    lead: 'Lead',
    multipitch: 'Multi-pitch',
  } satisfies Record<ClimbStyle, string>,
  editor: {
    back: 'Progetti',
    notFound: 'Progetto non trovato.',
    canvasSoon: 'Qui arriverà la tela (Milestone 2): foto B/N o blueprint, zoom e pan.',
  },
  pwa: {
    offlineReady: 'Pronta per l’uso offline.',
    updateAvailable: 'Nuova versione disponibile.',
    update: 'Aggiorna',
    dismiss: 'Chiudi',
  },
  errors: {
    generic: 'Qualcosa è andato storto.',
  },
} as const;

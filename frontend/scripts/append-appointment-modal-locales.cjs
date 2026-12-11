const fs = require('fs');
const path = require('path');

const enPath = path.join(__dirname, '../src/i18n/locales/en.json');
const dePath = path.join(__dirname, '../src/i18n/locales/de.json');
const nlPath = path.join(__dirname, '../src/i18n/locales/nl.json');

const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const de = JSON.parse(fs.readFileSync(dePath, 'utf8'));
const nl = JSON.parse(fs.readFileSync(nlPath, 'utf8'));

if (!en.phrases) en.phrases = {};
if (!de.phrases) de.phrases = {};
if (!nl.phrases) nl.phrases = {};

const newPhrases = {
  "Configure doctor active working hours, working weekdays, break periods, and appointment slot durations.": {
    en: "Configure doctor active working hours, working weekdays, break periods, and appointment slot durations.",
    de: "Aktive Arbeitszeiten, Arbeitstage, Pausenzeiten und Terminslot-Dauern des Arztes konfigurieren.",
    nl: "Configureer actieve werktijden, werkdagen, pauzeperiodes en afspraaktijdslot-duur van de arts."
  },
  "e.g. Attending Annual Cardiology Conference": {
    en: "e.g. Attending Annual Cardiology Conference",
    de: "z.B. Teilnahme an der jährlichen Kardiologie-Konferenz",
    nl: "bijv. Deelname aan jaarlijkse cardiologieconferentie"
  },
  "Saving...": {
    en: "Saving...",
    de: "Wird gespeichert...",
    nl: "Opslaan..."
  },
  "Type patient name, phone, or ID (e.g. Alice, P10013)...": {
    en: "Type patient name, phone, or ID (e.g. Alice, P10013)...",
    de: "Patientennamen, Telefon oder ID eingeben (z.B. Alice, P10013)...",
    nl: "Typ patiëntnaam, telefoon of ID (bijv. Alice, P10013)..."
  },
  "Fee": {
    en: "Fee",
    de: "Gebühr",
    nl: "Tarief"
  },
  "Day": {
    en: "Day",
    de: "Tag",
    nl: "Dag"
  },
  "This doctor has no scheduled working hours on this date.": {
    en: "This doctor has no scheduled working hours on this date.",
    de: "Dieser Arzt hat an diesem Datum keine geplanten Arbeitszeiten.",
    nl: "Deze arts heeft geen geplande werktijden op deze datum."
  },
  "On approved leave.": {
    en: "On approved leave.",
    de: "Im genehmigten Urlaub.",
    nl: "Met goedgekeurd verlof."
  },
  "e.g. Chest tightness, routine blood pressure checkup, follow-up on lab tests...": {
    en: "e.g. Chest tightness, routine blood pressure checkup, follow-up on lab tests...",
    de: "z.B. Engegefühl in der Brust, routinemäßige Blutdruckkontrolle, Nachkontrolle von Labortests...",
    nl: "bijv. Beklemming op de borst, routinematige bloeddrukcontrole, follow-up van laboratoriumtesten..."
  },
  "e.g. Wheelchair assistance required, translator needed": {
    en: "e.g. Wheelchair assistance required, translator needed",
    de: "z.B. Rollstuhlhilfe erforderlich, Dolmetscher benötigt",
    nl: "bijv. Rolstoelassistentie vereist, tolk nodig"
  },
  "None documented": {
    en: "None documented",
    de: "Keine dokumentiert",
    nl: "Geen gedocumenteerd"
  },
  "Cancelled at": {
    en: "Cancelled at",
    de: "Storniert am",
    nl: "Geannuleerd op"
  },
  "Target": {
    en: "Target",
    de: "Ziel",
    nl: "Doel"
  },
  "with": {
    en: "with",
    de: "mit",
    nl: "met"
  },
  "at": {
    en: "at",
    de: "um",
    nl: "om"
  },
  "With": {
    en: "With",
    de: "Mit",
    nl: "Met"
  },
  "on": {
    en: "on",
    de: "am",
    nl: "op"
  },
  "e.g. Patient requested cancellation due to scheduling conflict, symptoms resolved, etc.": {
    en: "e.g. Patient requested cancellation due to scheduling conflict, symptoms resolved, etc.",
    de: "z.B. Patient bat um Stornierung wegen Terminkonflikts, Symptome abgeklungen usw.",
    nl: "bijv. Patiënt verzocht om annulering wegens planningsconflict, symptomen verdwenen, etc."
  }
};

for (const [key, trans] of Object.entries(newPhrases)) {
  en.phrases[key] = trans.en;
  de.phrases[key] = trans.de;
  nl.phrases[key] = trans.nl;
  en[key] = trans.en;
  de[key] = trans.de;
  nl[key] = trans.nl;
}

fs.writeFileSync(enPath, JSON.stringify(en, null, 2), 'utf8');
fs.writeFileSync(dePath, JSON.stringify(de, null, 2), 'utf8');
fs.writeFileSync(nlPath, JSON.stringify(nl, null, 2), 'utf8');

console.log('Appended additional modal phrases! Total keys count in en.json:', Object.keys(en).length);


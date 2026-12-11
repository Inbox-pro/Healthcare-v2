const fs = require('fs');
const path = require('path');

const enPath = path.resolve(__dirname, '../src/i18n/locales/en.json');
const dePath = path.resolve(__dirname, '../src/i18n/locales/de.json');
const nlPath = path.resolve(__dirname, '../src/i18n/locales/nl.json');

const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const de = JSON.parse(fs.readFileSync(dePath, 'utf8'));
const nl = JSON.parse(fs.readFileSync(nlPath, 'utf8'));

// Statuses to add if not present
const newStatuses = {
  'Under Review': { en: 'Under Review', de: 'In Prüfung', nl: 'In Beoordeling' },
  'Settled': { en: 'Settled', de: 'Abgerechnet', nl: 'Afgehandeld' }
};

for (const [key, trans] of Object.entries(newStatuses)) {
  en.statuses[key] = trans.en;
  de.statuses[key] = trans.de;
  nl.statuses[key] = trans.nl;
}

// Phrases to add if not present
const newPhrases = {
  // Insurance
  "TPA Insurance Claims & Pre-Authorizations": {
    en: "TPA Insurance Claims & Pre-Authorizations",
    de: "TPA-Versicherungsansprüche & Vorabgenehmigungen",
    nl: "TPA-verzekeringsclaims & Voorafgaande Toestemmingen"
  },
  "Cashless hospitalization approvals, claim adjudications, and TPA settlements.": {
    en: "Cashless hospitalization approvals, claim adjudications, and TPA settlements.",
    de: "Bargeldlose Krankenhausgenehmigungen, Anspruchsprüfungen und TPA-Abrechnungen.",
    nl: "Contantloze ziekenhuisgoedkeuringen, claimbeoordelingen en TPA-afrekeningen."
  },
  "Submit New Claim": {
    en: "Submit New Claim",
    de: "Neuen Anspruch einreichen",
    nl: "Nieuwe claim indienen"
  },
  "Total Claims Filed": {
    en: "Total Claims Filed",
    de: "Eingereichte Ansprüche insgesamt",
    nl: "Totaal ingediende claims"
  },
  "Claims": {
    en: "Claims",
    de: "Ansprüche",
    nl: "Claims"
  },
  "Claims Approved": {
    en: "Claims Approved",
    de: "Ansprüche genehmigt",
    nl: "Claims goedgekeurd"
  },
  "Pending TPA Review": {
    en: "Pending TPA Review",
    de: "Ausstehende TPA-Prüfung",
    nl: "In afwachting van TPA-beoordeling"
  },
  "Awaiting adjudication": {
    en: "Awaiting adjudication",
    de: "Wartet auf Entscheidung",
    nl: "Wacht op beoordeling"
  },
  "Settlement Rate": {
    en: "Settlement Rate",
    de: "Vergleichsrate",
    nl: "Afhandelingspercentage"
  },
  "Hospital acceptance ratio": {
    en: "Hospital acceptance ratio",
    de: "Krankenhaus-Annahmequote",
    nl: "Ziekenhuisacceptatieratio"
  },
  "All Claims": {
    en: "All Claims",
    de: "Alle Ansprüche",
    nl: "Alle claims"
  },
  "Search claim #, patient, insurer...": {
    en: "Search claim #, patient, insurer...",
    de: "Anspruchs-Nr., Patient, Versicherer suchen...",
    nl: "Zoek claimnr., patiënt, verzekeraar..."
  },
  "Claim #": {
    en: "Claim #",
    de: "Anspruchs-Nr.",
    nl: "Claimnr."
  },
  "Patient & Policy": {
    en: "Patient & Policy",
    de: "Patient & Police",
    nl: "Patiënt & Polis"
  },
  "TPA / Insurer": {
    en: "TPA / Insurer",
    de: "TPA / Versicherer",
    nl: "TPA / Verzekeraar"
  },
  "Treatment": {
    en: "Treatment",
    de: "Behandlung",
    nl: "Behandeling"
  },
  "Claimed / Approved": {
    en: "Claimed / Approved",
    de: "Beansprucht / Genehmigt",
    nl: "Geclaimd / Goedgekeurd"
  },
  "No insurance claims match the criteria.": {
    en: "No insurance claims match the criteria.",
    de: "Keine Versicherungsansprüche entsprechen den Kriterien.",
    nl: "Geen verzekeringsclaims voldoen aan de criteria."
  },
  "Pol:": {
    en: "Pol:",
    de: "Pol.:",
    nl: "Polis:"
  },
  "Approved:": {
    en: "Approved:",
    de: "Genehmigt:",
    nl: "Goedgekeurd:"
  },
  "Review / Adjudicate": {
    en: "Review / Adjudicate",
    de: "Prüfen / Entscheiden",
    nl: "Beoordelen / Beslissen"
  },
  "Submit Insurance Pre-Authorization": {
    en: "Submit Insurance Pre-Authorization",
    de: "Versicherungs-Vorabgenehmigung einreichen",
    nl: "Verzekeringsmachtiging indienen"
  },
  "File a reimbursement or cashless authorization claim with TPA.": {
    en: "File a reimbursement or cashless authorization claim with TPA.",
    de: "Einen Erstattungs- oder bargeldlosen Genehmigungsanspruch beim TPA einreichen.",
    nl: "Dien een vergoedings- of contantloze autorisatieclaim in bij TPA."
  },
  "Insurance Company / TPA": {
    en: "Insurance Company / TPA",
    de: "Versicherungsgesellschaft / TPA",
    nl: "Verzekeringsmaatschappij / TPA"
  },
  "Policy / Card Number": {
    en: "Policy / Card Number",
    de: "Policen- / Kartennummer",
    nl: "Polis- / Pasnummer"
  },
  "Treatment Category": {
    en: "Treatment Category",
    de: "Behandlungskategorie",
    nl: "Behandelcategorie"
  },
  "IPD Surgeries": {
    en: "IPD Surgeries",
    de: "Stationäre Operationen",
    nl: "Klinische operaties"
  },
  "OPD Consultation & Diagnostics": {
    en: "OPD Consultation & Diagnostics",
    de: "Ambulante Konsultation & Diagnostik",
    nl: "Poliklinisch consult & diagnostiek"
  },
  "Emergency Resuscitation": {
    en: "Emergency Resuscitation",
    de: "Notfall-Reanimation",
    nl: "Spoedreanimatie"
  },
  "Maternity & Neonatal": {
    en: "Maternity & Neonatal",
    de: "Entbindung & Neugeborene",
    nl: "Moederschap & Neonatologie"
  },
  "Estimated Claim ($)": {
    en: "Estimated Claim ($)",
    de: "Geschätzter Anspruch ($)",
    nl: "Geschatte claim ($)"
  },
  "Diagnosis & Medical Necessity Notes": {
    en: "Diagnosis & Medical Necessity Notes",
    de: "Diagnose & Notizen zur medizinischen Notwendigkeit",
    nl: "Diagnose & toelichting medische noodzaak"
  },
  "Submit Pre-Authorization": {
    en: "Submit Pre-Authorization",
    de: "Vorabgenehmigung einreichen",
    nl: "Machtiging indienen"
  },
  "Adjudicate Insurance Claim": {
    en: "Adjudicate Insurance Claim",
    de: "Versicherungsanspruch entscheiden",
    nl: "Verzekeringsclaim beoordelen"
  },
  "Update Status": {
    en: "Update Status",
    de: "Status aktualisieren",
    nl: "Status bijwerken"
  },
  "Settled (Funds Disbursed)": {
    en: "Settled (Funds Disbursed)",
    de: "Abgerechnet (Mittel ausgezahlt)",
    nl: "Afgehandeld (Fondsen uitgekeerd)"
  },
  "Approved Amount ($)": {
    en: "Approved Amount ($)",
    de: "Genehmigter Betrag ($)",
    nl: "Goedgekeurd bedrag ($)"
  },
  "TPA Reviewer Remarks": {
    en: "TPA Reviewer Remarks",
    de: "Bemerkungen des TPA-Prüfers",
    nl: "Opmerkingen TPA-beoordelaar"
  },
  "Save Adjudication": {
    en: "Save Adjudication",
    de: "Entscheidung speichern",
    nl: "Beoordeling opslaan"
  },
  "Claimed": {
    en: "Claimed",
    de: "Beansprucht",
    nl: "Geclaimd"
  },
  // Nursing Module
  "Recent Clinical Measurements Across All Wards": {
    en: "Recent Clinical Measurements Across All Wards",
    de: "Aktuelle klinische Messungen auf allen Stationen",
    nl: "Recente klinische metingen op alle afdelingen"
  },
  "Time Recorded": {
    en: "Time Recorded",
    de: "Aufzeichnungszeit",
    nl: "Tijd geregistreerd"
  },
  "BP (mmHg)": {
    en: "BP (mmHg)",
    de: "Blutdruck (mmHg)",
    nl: "Bloeddruk (mmHg)"
  },
  "Pulse (bpm)": {
    en: "Pulse (bpm)",
    de: "Puls (S/min)",
    nl: "Pols (bpm)"
  },
  "Temp (°F)": {
    en: "Temp (°F)",
    de: "Temperatur (°F)",
    nl: "Temp (°F)"
  },
  "Blood Glucose": {
    en: "Blood Glucose",
    de: "Blutzucker",
    nl: "Bloedsuiker"
  },
  "Pain (1-10)": {
    en: "Pain (1-10)",
    de: "Schmerz (1-10)",
    nl: "Pijn (1-10)"
  },
  "Nurse Notes": {
    en: "Nurse Notes",
    de: "Pflegenotizen",
    nl: "Verpleegkundige notities"
  },
  "Bedside Nursing Vitals Entry": {
    en: "Bedside Nursing Vitals Entry",
    de: "Pflege-Vitalwerterfassung am Krankenbett",
    nl: "Verpleegkundige vitale functies registratie aan het bed"
  },
  "Select Patient *": {
    en: "Select Patient *",
    de: "Patient auswählen *",
    nl: "Patiënt selecteren *"
  },
  "Systolic BP (mmHg)": {
    en: "Systolic BP (mmHg)",
    de: "Systolischer BD (mmHg)",
    nl: "Systolische BD (mmHg)"
  },
  "Diastolic BP (mmHg)": {
    en: "Diastolic BP (mmHg)",
    de: "Diastolischer BD (mmHg)",
    nl: "Diastolische BD (mmHg)"
  },
  "Heart Rate (bpm)": {
    en: "Heart Rate (bpm)",
    de: "Herzfrequenz (S/min)",
    nl: "Hartslag (bpm)"
  },
  "SpO2 (%)": {
    en: "SpO2 (%)",
    de: "SpO2 (%)",
    nl: "SpO2 (%)"
  },
  "Body Temp (°F)": {
    en: "Body Temp (°F)",
    de: "Körpertemperatur (°F)",
    nl: "Lichaamstemp (°F)"
  },
  "Blood Sugar (mg/dL)": {
    en: "Blood Sugar (mg/dL)",
    de: "Blutzucker (mg/dL)",
    nl: "Bloedsuiker (mg/dL)"
  },
  "Pain Level (0 - 10)": {
    en: "Pain Level (0 - 10)",
    de: "Schmerzskala (0 - 10)",
    nl: "Pijnniveau (0 - 10)"
  },
  "Nursing Assessment & Clinical Remarks": {
    en: "Nursing Assessment & Clinical Remarks",
    de: "Pflegebeurteilung & klinische Bemerkungen",
    nl: "Verpleegkundige beoordeling & klinische opmerkingen"
  },
  "Save to Patient Chart": {
    en: "Save to Patient Chart",
    de: "In Patientenakte speichern",
    nl: "Opslaan in patiëntendossier"
  },
  // Blood Bank
  "Hospital Blood Bank & Transfusion Service": {
    en: "Hospital Blood Bank & Transfusion Service",
    de: "Krankenhaus-Blutbank & Transfusionsdienst",
    nl: "Ziekenhuisbloedbank & Transfusiedienst"
  },
  "Real-time blood component inventory, donor records, and cross-match requisitions.": {
    en: "Real-time blood component inventory, donor records, and cross-match requisitions.",
    de: "Echtzeit-Blutkomponentenbestand, Spenderaufzeichnungen und Kreuzproben-Anforderungen.",
    nl: "Realtime bloedcomponentenvoorraad, donorrecords en kruisproefaanvragen."
  },
  "Record Donor": {
    en: "Record Donor",
    de: "Spender erfassen",
    nl: "Donor registreren"
  },
  "Issue Blood Requisition": {
    en: "Issue Blood Requisition",
    de: "Blutanforderung ausstellen",
    nl: "Bloedaanvraag uitgeven"
  },
  "Total Available Units": {
    en: "Total Available Units",
    de: "Verfügbare Einheiten insgesamt",
    nl: "Totaal beschikbare eenheden"
  },
  "Units": {
    en: "Units",
    de: "Einheiten",
    nl: "Eenheden"
  },
  "Across 8 blood groups": {
    en: "Across 8 blood groups",
    de: "Über 8 Blutgruppen",
    nl: "Over 8 bloedgroepen"
  },
  "Reserved Units": {
    en: "Reserved Units",
    de: "Reservierte Einheiten",
    nl: "Gereserveerde eenheden"
  },
  "Pre-allocated for OT / ICU": {
    en: "Pre-allocated for OT / ICU",
    de: "Vorab zugewiesen für OP / Intensiv",
    nl: "Vooraf toegewezen voor OK / IC"
  },
  "Universal Donor (O-)": {
    en: "Universal Donor (O-)",
    de: "Universalspender (0-)",
    nl: "Universele donor (O-)"
  },
  "Emergency Reserve": {
    en: "Emergency Reserve",
    de: "Notfallreserve",
    nl: "Noodreserve"
  },
  "Universal Recipient (AB+)": {
    en: "Universal Recipient (AB+)",
    de: "Universalempfänger (AB+)",
    nl: "Universele ontvanger (AB+)"
  },
  "Adequate Reserve": {
    en: "Adequate Reserve",
    de: "Ausreichende Reserve",
    nl: "Voldoende reserve"
  },
  "Blood Groups Inventory Status": {
    en: "Blood Groups Inventory Status",
    de: "Bestandsstatus der Blutgruppen",
    nl: "Voorraadstatus bloedgroepen"
  },
  "Low Stock": {
    en: "Low Stock",
    de: "Geringer Bestand",
    nl: "Lage voorraad"
  },
  "Optimal": {
    en: "Optimal",
    de: "Optimal",
    nl: "Optimaal"
  },
  "Available:": {
    en: "Available:",
    de: "Verfügbar:",
    nl: "Beschikbaar:"
  },
  "Reserved:": {
    en: "Reserved:",
    de: "Reserviert:",
    nl: "Gereserveerd:"
  },
  "Active Donors:": {
    en: "Active Donors:",
    de: "Aktive Spender:",
    nl: "Actieve donoren:"
  },
  "Request": {
    en: "Request",
    de: "Anfordern",
    nl: "Aanvragen"
  },
  "+ Add Donor": {
    en: "+ Add Donor",
    de: "+ Spender hinzufügen",
    nl: "+ Donor toevoegen"
  },
  "Clinical Transfusion Compatibility Matrix (RBCs)": {
    en: "Clinical Transfusion Compatibility Matrix (RBCs)",
    de: "Klinische Transfusions-Kompatibilitätsmatrix (EKs)",
    nl: "Klinische transfusiecompatibiliteitsmatrix (erytrocyten)"
  },
  "Red Blood Cell compatibility protocol for emergency transfusions.": {
    en: "Red Blood Cell compatibility protocol for emergency transfusions.",
    de: "Erythrozyten-Kompatibilitätsprotokoll für Notfalltransfusionen.",
    nl: "Compatibiliteitsprotocol voor rode bloedcellen bij spoedtransfusies."
  },
  "Recipient Blood Group": {
    en: "Recipient Blood Group",
    de: "Empfänger-Blutgruppe",
    nl: "Bloedgroep ontvanger"
  },
  "Compatible RBC Donors": {
    en: "Compatible RBC Donors",
    de: "Kompatible EK-Spender",
    nl: "Compatibele erytrocytendonoren"
  },
  "Incompatible Donors": {
    en: "Incompatible Donors",
    de: "Inkompatible Spender",
    nl: "Incompatibele donoren"
  },
  "All other groups": {
    en: "All other groups",
    de: "Alle anderen Gruppen",
    nl: "Alle andere groepen"
  },
  "Universal Recipient (All Groups)": {
    en: "Universal Recipient (All Groups)",
    de: "Universalempfänger (alle Gruppen)",
    nl: "Universele ontvanger (alle groepen)"
  },
  "None": {
    en: "None",
    de: "Keine",
    nl: "Geen"
  },
  "Issue Blood Unit Requisition": {
    en: "Issue Blood Unit Requisition",
    de: "Blutkonserven-Anforderung ausstellen",
    nl: "Bloedeenheidaanvraag uitgeven"
  },
  "Allocate tested blood units for clinical transfusion.": {
    en: "Allocate tested blood units for clinical transfusion.",
    de: "Geprüfte Blutkonserven für klinische Transfusion zuweisen.",
    nl: "Toewijzen van geteste bloedeenheden voor klinische transfusie."
  },
  "Units (Bags)": {
    en: "Units (Bags)",
    de: "Einheiten (Beutel)",
    nl: "Eenheden (zakken)"
  },
  "Urgency": {
    en: "Urgency",
    de: "Dringlichkeit",
    nl: "Urgentie"
  },
  "Operation Theatre (OT)": {
    en: "Operation Theatre (OT)",
    de: "Operationssaal (OP)",
    nl: "Operatiekamer (OK)"
  },
  "Intensive Care Unit (ICU)": {
    en: "Intensive Care Unit (ICU)",
    de: "Intensivstation (ITS)",
    nl: "Intensive Care (IC)"
  },
  "General Inpatient Ward": {
    en: "General Inpatient Ward",
    de: "Allgemeine Bettenstation",
    nl: "Algemene verpleegafdeling"
  },
  "Immediate (STAT)": {
    en: "Immediate (STAT)",
    de: "Sofort (STAT)",
    nl: "Onmiddellijk (STAT)"
  },
  "Urgent (< 2 Hours)": {
    en: "Urgent (< 2 Hours)",
    de: "Dringend (< 2 Stunden)",
    nl: "Urgent (< 2 uur)"
  },
  "Routine / Elective": {
    en: "Routine / Elective",
    de: "Routine / Elektiv",
    nl: "Routine / Electief"
  },
  "Confirm Blood Issue": {
    en: "Confirm Blood Issue",
    de: "Blutausgabe bestätigen",
    nl: "Bloeduitgifte bevestigen"
  },
  "Record Blood Donation": {
    en: "Record Blood Donation",
    de: "Blutspende erfassen",
    nl: "Bloeddonatie registreren"
  },
  "Register new donor and add tested unit to inventory.": {
    en: "Register new donor and add tested unit to inventory.",
    de: "Neuen Spender registrieren und getestete Einheit zum Bestand hinzufügen.",
    nl: "Nieuwe donor registreren en geteste eenheid toevoegen aan inventaris."
  },
  "Donor Full Name": {
    en: "Donor Full Name",
    de: "Vollständiger Name des Spenders",
    nl: "Volledige naam donor"
  },
  "Units Collected": {
    en: "Units Collected",
    de: "Entnommene Einheiten",
    nl: "Verzamelde eenheden"
  },
  "Hemoglobin Level": {
    en: "Hemoglobin Level",
    de: "Hämoglobinwert",
    nl: "Hemoglobinegehalte"
  },
  "Infectious disease screening passed (HIV, Hep B/C, Syphilis, Malaria).": {
    en: "Infectious disease screening passed (HIV, Hep B/C, Syphilis, Malaria).",
    de: "Infektionskrankheiten-Screening bestanden (HIV, Hep B/C, Syphilis, Malaria).",
    nl: "Screening op infectieziekten geslaagd (hiv, hep B/C, syfilis, malaria)."
  },
  "Add to Blood Stock": {
    en: "Add to Blood Stock",
    de: "Zum Blutbestand hinzufügen",
    nl: "Toevoegen aan bloedvoorraad"
  },
  // Consultation
  "Doctor Consultation Workstation": {
    en: "Doctor Consultation Workstation",
    de: "Arzt-Konsultationsarbeitsplatz",
    nl: "Artsen-consultatiewerkstation"
  },
  "Electronic clinical documentation, ICD-10 diagnostic charting, and e-prescriptions.": {
    en: "Electronic clinical documentation, ICD-10 diagnostic charting, and e-prescriptions.",
    de: "Elektronische klinische Dokumentation, ICD-10-Diagnosedokumentation und E-Rezepte.",
    nl: "Elektronische klinische documentatie, ICD-10-diagnosedossiers en e-recepten."
  },
  "Active Encounter:": {
    en: "Active Encounter:",
    de: "Aktive Konsultation:",
    nl: "Actief consult:"
  },
  "Token #": {
    en: "Token #",
    de: "Aufruf-Nr. #",
    nl: "Volgnummer #"
  },
  "Prior Hospital Visits:": {
    en: "Prior Hospital Visits:",
    de: "Bisherige Krankenhausbesuche:",
    nl: "Eerdere ziekenhuisbezoeken:"
  },
  "Allergies Alert": {
    en: "Allergies Alert",
    de: "Allergiewarnung",
    nl: "Allergiewaarschuwing"
  },
  "Chronic History": {
    en: "Chronic History",
    de: "Chronische Anamnese",
    nl: "Chronische voorgeschiedenis"
  },
  "Order Diagnostic Investigations": {
    en: "Order Diagnostic Investigations",
    de: "Diagnostische Untersuchungen anfordern",
    nl: "Diagnostisch onderzoek aanvragen"
  },
  "Order Pathology / Lab Test": {
    en: "Order Pathology / Lab Test",
    de: "Pathologie- / Labortest anfordern",
    nl: "Pathologie- / Laboratoriumtest aanvragen"
  },
  "Order Radiology / Medical Imaging": {
    en: "Order Radiology / Medical Imaging",
    de: "Radiologie / Bildgebung anfordern",
    nl: "Radiologie / Medische beeldvorming aanvragen"
  },
  "Clinical Evaluation & Diagnosis": {
    en: "Clinical Evaluation & Diagnosis",
    de: "Klinische Beurteilung & Diagnose",
    nl: "Klinische evaluatie & diagnose"
  },
  "Chief Complaint & Symptoms": {
    en: "Chief Complaint & Symptoms",
    de: "Hauptbeschwerde & Symptome",
    nl: "Hoofdklacht & symptomen"
  },
  "Primary Clinical Diagnosis (ICD-10)": {
    en: "Primary Clinical Diagnosis (ICD-10)",
    de: "Klinische Hauptdiagnose (ICD-10)",
    nl: "Primaire klinische diagnose (ICD-10)"
  },
  "Physician Examination & Assessment Notes": {
    en: "Physician Examination & Assessment Notes",
    de: "Ärztliche Untersuchungs- & Beurteilungsnotizen",
    nl: "Aantekeningen van lichamelijk onderzoek & beoordeling"
  },
  "Prescribed Medications (Rx)": {
    en: "Prescribed Medications (Rx)",
    de: "Verordnete Medikamente (Rx)",
    nl: "Voorgeschreven medicijnen (Rx)"
  },
  "Add Medicine": {
    en: "Add Medicine",
    de: "Medikament hinzufügen",
    nl: "Medicijn toevoegen"
  },
  "Medicine Name": {
    en: "Medicine Name",
    de: "Medikamentenname",
    nl: "Geneesmiddelnaam"
  },
  "in stock": {
    en: "in stock",
    de: "auf Lager",
    nl: "op voorraad"
  },
  "Frequency": {
    en: "Frequency",
    de: "Häufigkeit",
    nl: "Frequentie"
  },
  "Duration": {
    en: "Duration",
    de: "Dauer",
    nl: "Duur"
  },
  "Instructions": {
    en: "Instructions",
    de: "Anweisungen",
    nl: "Instructies"
  },
  "OD (Once daily)": {
    en: "OD (Once daily)",
    de: "1x täglich (OD)",
    nl: "1x per dag (OD)"
  },
  "BD (Twice daily)": {
    en: "BD (Twice daily)",
    de: "2x täglich (BD)",
    nl: "2x per dag (BD)"
  },
  "TDS (3 times/day)": {
    en: "TDS (3 times/day)",
    de: "3x täglich (TDS)",
    nl: "3x per dag (TDS)"
  },
  "QID (4 times/day)": {
    en: "QID (4 times/day)",
    de: "4x täglich (QID)",
    nl: "4x per dag (QID)"
  },
  "SOS / PRN (As needed)": {
    en: "SOS / PRN (As needed)",
    de: "Bei Bedarf (PRN)",
    nl: "Zo nodig (PRN)"
  },
  "Recommended Follow-up:": {
    en: "Recommended Follow-up:",
    de: "Empfohlene Wiedervorstellung:",
    nl: "Aanbevolen controleafspraak:"
  },
  "Finalize Consultation & Issue Rx": {
    en: "Finalize Consultation & Issue Rx",
    de: "Konsultation abschließen & Rezept ausstellen",
    nl: "Consult afronden & recept uitschrijven"
  },
  // Lab
  "My Laboratory Tests & Pathology Reports": {
    en: "My Laboratory Tests & Pathology Reports",
    de: "Meine Labortests & pathologischen Befunde",
    nl: "Mijn laboratoriumtests & pathologierapporten"
  },
  "Pathology & Clinical Laboratory Management": {
    en: "Pathology & Clinical Laboratory Management",
    de: "Pathologie- & klinische Laborverwaltung",
    nl: "Pathologie- & klinisch laboratoriumbeheer"
  },
  "Observed specimen values, blood work panels, reference intervals, and certified pathology reports.": {
    en: "Observed specimen values, blood work panels, reference intervals, and certified pathology reports.",
    de: "Gemessene Probenwerte, Blutuntersuchungsprofile, Referenzintervalle und zertifizierte pathologische Befunde.",
    nl: "Geobserveerde monsterwaarden, bloedpanelen, referentie-intervallen en gecertificeerde pathologierapporten."
  },
  "Specimen phlebotomy tracking, hematology analyzer results, reference ranges, and verified pathology reports.": {
    en: "Specimen phlebotomy tracking, hematology analyzer results, reference ranges, and verified pathology reports.",
    de: "Blutentnahme-Verfolgung, Hämatologie-Analyseergebnisse, Referenzbereiche und geprüfte Laborbefunde.",
    nl: "Volgen van bloedafnames, resultaten van hematologie-analysers, referentiewaarden en geverifieerde pathologierapporten."
  },
  "Total Requisitions": {
    en: "Total Requisitions",
    de: "Anforderungen insgesamt",
    nl: "Totaal aantal aanvragen"
  },
  "PostgreSQL Recorded": {
    en: "PostgreSQL Recorded",
    de: "In PostgreSQL erfasst",
    nl: "Geregistreerd in PostgreSQL"
  },
  "Pending Specimen": {
    en: "Pending Specimen",
    de: "Ausstehende Probe",
    nl: "Monster in afwachting"
  },
  "Awaiting phlebotomy": {
    en: "Awaiting phlebotomy",
    de: "Wartet auf Blutentnahme",
    nl: "Wacht op bloedafname"
  },
  "In Analysis": {
    en: "In Analysis",
    de: "In der Analyse",
    nl: "In analyse"
  },
  "On analyzer bench": {
    en: "On analyzer bench",
    de: "Im Labor-Analysegerät",
    nl: "Op analysebank"
  },
  "Verified & Ready": {
    en: "Verified & Ready",
    de: "Geprüft & Bereit",
    nl: "Geverifieerd & Gereed"
  },
  "Validated reports": {
    en: "Validated reports",
    de: "Validierte Befunde",
    nl: "Gevalideerde rapporten"
  },
  "Search test name, patient, category, requisition ID...": {
    en: "Search test name, patient, category, requisition ID...",
    de: "Testname, Patient, Kategorie, Anforderungs-ID suchen...",
    nl: "Zoek testnaam, patiënt, categorie, aanvraag-ID..."
  },
  "All Pathology Requisitions": {
    en: "All Pathology Requisitions",
    de: "Alle Pathologie-Anforderungen",
    nl: "Alle pathologieaanvragen"
  },
  "Ordered (Sample Pending)": {
    en: "Ordered (Sample Pending)",
    de: "Angefordert (Probe ausstehend)",
    nl: "Aangevraagd (Monster in afwachting)"
  },
  "Verified by Pathologist": {
    en: "Verified by Pathologist",
    de: "Vom Pathologen geprüft",
    nl: "Geverifieerd door patholoog"
  },
  "Collect Specimen": {
    en: "Collect Specimen",
    de: "Probe entnehmen",
    nl: "Monster afnemen"
  },
  "Send to Analyzer": {
    en: "Send to Analyzer",
    de: "An Analysegerät senden",
    nl: "Naar analyser verzenden"
  },
  "Record Values": {
    en: "Record Values",
    de: "Werte erfassen",
    nl: "Waarden registreren"
  },
  "Print Report": {
    en: "Print Report",
    de: "Befund drucken",
    nl: "Rapport afdrukken"
  },
  "Test Parameter": {
    en: "Test Parameter",
    de: "Testparameter",
    nl: "Testparameter"
  },
  "Observed Result": {
    en: "Observed Result",
    de: "Gemessenes Ergebnis",
    nl: "Geobserveerd resultaat"
  },
  "Unit": {
    en: "Unit",
    de: "Einheit",
    nl: "Eenheid"
  },
  "Reference Range": {
    en: "Reference Range",
    de: "Referenzbereich",
    nl: "Referentiewaarden"
  },
  "Flag": {
    en: "Flag",
    de: "Kennzeichnung",
    nl: "Markering"
  },
  "ABNORMAL (HIGH)": {
    en: "ABNORMAL (HIGH)",
    de: "ABNORMAL (HOCH)",
    nl: "AFWIJKEND (HOOG)"
  },
  "NORMAL": {
    en: "NORMAL",
    de: "NORMAL",
    nl: "NORMAAL"
  },
  "Requisition New Diagnostic Pathology Test": {
    en: "Requisition New Diagnostic Pathology Test",
    de: "Neuen diagnostischen Pathologietest anfordern",
    nl: "Nieuwe diagnostische pathologietest aanvragen"
  },
  "Ordering Physician *": {
    en: "Ordering Physician *",
    de: "Anfordernder Arzt *",
    nl: "Aanvragend arts *"
  },
  "Pathology Test Profile *": {
    en: "Pathology Test Profile *",
    de: "Pathologie-Testprofil *",
    nl: "Pathologie testprofiel *"
  },
  "Department Category": {
    en: "Department Category",
    de: "Abteilungskategorie",
    nl: "Afdelingscategorie"
  },
  "Priority Requisition": {
    en: "Priority Requisition",
    de: "Prioritätsanforderung",
    nl: "Prioriteitsaanvraag"
  },
  "Routine (Turnaround ~4h)": {
    en: "Routine (Turnaround ~4h)",
    de: "Routine (Bearbeitung ~4 Std.)",
    nl: "Routine (doorlooptijd ~4u)"
  },
  "STAT / Urgent (Turnaround <1h)": {
    en: "STAT / Urgent (Turnaround <1h)",
    de: "STAT / Dringend (Bearbeitung <1 Std.)",
    nl: "STAT / Spoed (doorlooptijd <1u)"
  },
  "Issue Lab Requisition": {
    en: "Issue Lab Requisition",
    de: "Laboranforderung ausstellen",
    nl: "Laboratoriumaanvraag uitgeven"
  },
  // Billing
  "My Invoices & Medical Billing": {
    en: "My Invoices & Medical Billing",
    de: "Meine Rechnungen & Abrechnung",
    nl: "Mijn facturen & medische facturatie"
  },
  "Hospital Billing, Revenue & Insurance Claims": {
    en: "Hospital Billing, Revenue & Insurance Claims",
    de: "Krankenhausabrechnung, Einnahmen & Versicherungsansprüche",
    nl: "Ziekenhuisfacturatie, inkomsten & verzekeringsclaims"
  },
  "Itemized clinical statements, insurance coverage, copay balance settlements, and payment receipts.": {
    en: "Itemized clinical statements, insurance coverage, copay balance settlements, and payment receipts.",
    de: "Aufgeschlüsselte Abrechnungen, Versicherungsschutz, Zuzahlungsausgleiche und Zahlungsbelege.",
    nl: "Gespecificeerde klinische overzichten, verzekeringsdekking, eigen bijdrage en betalingsbewijzen."
  },
  "Itemized clinical invoicing, third-party insurance adjudication, copay settlements, and receipt generation.": {
    en: "Itemized clinical invoicing, third-party insurance adjudication, copay settlements, and receipt generation.",
    de: "Aufgeschlüsselte Rechnungsstellung, Abrechnung mit Drittversicherungen, Zuzahlungen und Quittungserstellung.",
    nl: "Gespecificeerde facturatie, verzekeringsafwikkeling, eigen bijdragen en genereren van kwitanties."
  },
  "Generate New Invoice": {
    en: "Generate New Invoice",
    de: "Neue Rechnung erstellen",
    nl: "Nieuwe factuur maken"
  },
  "Total Invoiced": {
    en: "Total Invoiced",
    de: "Rechnungssumme insgesamt",
    nl: "Totaal gefactureerd"
  },
  "Collections Received": {
    en: "Collections Received",
    de: "Eingegangene Zahlungen",
    nl: "Ontvangen betalingen"
  },
  "Outstanding Balances": {
    en: "Outstanding Balances",
    de: "Offene Forderungen",
    nl: "Openstaande saldi"
  },
  "Search invoice #, patient, insurance payer...": {
    en: "Search invoice #, patient, insurance payer...",
    de: "Rechnungs-Nr., Patient, Versicherer suchen...",
    nl: "Zoek factuurnr., patiënt, verzekeraar..."
  },
  "All Invoices": {
    en: "All Invoices",
    de: "Alle Rechnungen",
    nl: "Alle facturen"
  },
  "Fully Paid": {
    en: "Fully Paid",
    de: "Vollständig bezahlt",
    nl: "Volledig betaald"
  },
  "Partially Paid": {
    en: "Partially Paid",
    de: "Teilweise bezahlt",
    nl: "Gedeeltelijk betaald"
  },
  "Pending Insurance": {
    en: "Pending Insurance",
    de: "Versicherung ausstehend",
    nl: "In afwachting van verzekering"
  },
  "Draft": {
    en: "Draft",
    de: "Entwurf",
    nl: "Concept"
  },
  "Invoice #": {
    en: "Invoice #",
    de: "Rechnungs-Nr.",
    nl: "Factuurnr."
  },
  "Date & Due": {
    en: "Date & Due",
    de: "Datum & Fälligkeit",
    nl: "Datum & vervaldatum"
  },
  "Insurance Coverage": {
    en: "Insurance Coverage",
    de: "Versicherungsschutz",
    nl: "Verzekeringsdekking"
  },
  "Total Bill": {
    en: "Total Bill",
    de: "Gesamtbetrag",
    nl: "Totaalbedrag"
  },
  "Paid": {
    en: "Paid",
    de: "Bezahlt",
    nl: "Betaald"
  },
  "Balance Due": {
    en: "Balance Due",
    de: "Fälliger Restbetrag",
    nl: "Openstaand bedrag"
  },
  "Self-Pay / Cash": {
    en: "Self-Pay / Cash",
    de: "Selbstzahler / Bar",
    nl: "Zelfbetaler / Contant"
  },
  "Claim:": {
    en: "Claim:",
    de: "Anspruch:",
    nl: "Claim:"
  },
  "Due:": {
    en: "Due:",
    de: "Fällig:",
    nl: "Vervaldatum:"
  },
  "Pay": {
    en: "Pay",
    de: "Bezahlen",
    nl: "Betalen"
  },
  "Print Invoice": {
    en: "Print Invoice",
    de: "Rechnung drucken",
    nl: "Factuur afdrukken"
  },
  "Record Settlement Payment": {
    en: "Record Settlement Payment",
    de: "Ausgleichszahlung erfassen",
    nl: "Afrekening registreren"
  },
  "Total Outstanding:": {
    en: "Total Outstanding:",
    de: "Gesamt offen:",
    nl: "Totaal openstaand:"
  },
  "Payment Amount (USD) *": {
    en: "Payment Amount (USD) *",
    de: "Zahlungsbetrag (USD) *",
    nl: "Betaalbedrag (USD) *"
  },
  "Payment Mode": {
    en: "Payment Mode",
    de: "Zahlungsart",
    nl: "Betaalmethode"
  },
  "Credit / Debit Card": {
    en: "Credit / Debit Card",
    de: "Kredit- / Debitkarte",
    nl: "Credit- / debetkaart"
  },
  "Cash (Hospital Counter)": {
    en: "Cash (Hospital Counter)",
    de: "Bargeld (Krankenhausschalter)",
    nl: "Contant (Ziekenhuisbalie)"
  },
  "Insurance Claim Payout": {
    en: "Insurance Claim Payout",
    de: "Versicherungsleistung",
    nl: "Uitkering verzekeringsclaim"
  },
  "Bank Wire / ACH": {
    en: "Bank Wire / ACH",
    de: "Banküberweisung / SEPA",
    nl: "Bankoverschrijving / SEPA"
  },
  "Hospital Cheque": {
    en: "Hospital Cheque",
    de: "Krankenhausscheck",
    nl: "Ziekenhuischeque"
  },
  "Confirm Payment": {
    en: "Confirm Payment",
    de: "Zahlung bestätigen",
    nl: "Betaling bevestigen"
  },
  "Create Hospital Invoice & Insurance Adjudication": {
    en: "Create Hospital Invoice & Insurance Adjudication",
    de: "Krankenhausrechnung & Versicherungsabrechnung erstellen",
    nl: "Ziekenhuisfactuur & verzekeringsbeoordeling aanmaken"
  },
  "Itemized Medical Charges": {
    en: "Itemized Medical Charges",
    de: "Aufgeschlüsselte medizinische Leistungen",
    nl: "Gespecificeerde medische kosten"
  },
  "Add Service Line": {
    en: "Add Service Line",
    de: "Leistungszeile hinzufügen",
    nl: "Dienstregel toevoegen"
  },
  "Bed Charges": {
    en: "Bed Charges",
    de: "Bettengebühren",
    nl: "Bedkosten"
  },
  "Surgery / OT": {
    en: "Surgery / OT",
    de: "Chirurgie / OP",
    nl: "Chirurgie / OK"
  },
  "Generate Invoice": {
    en: "Generate Invoice",
    de: "Rechnung erstellen",
    nl: "Factuur aanmaken"
  },
  // IPD
  "My Inpatient (IPD) Admissions & Bed Stays": {
    en: "My Inpatient (IPD) Admissions & Bed Stays",
    de: "Meine stationären (IPD) Aufnahmen & Bettenaufenthalte",
    nl: "Mijn klinische (IPD) opnames & bedverblijven"
  },
  "Inpatient Department (IPD) Admissions": {
    en: "Inpatient Department (IPD) Admissions",
    de: "Stationäre Aufnahmen (IPD)",
    nl: "Klinische afdeling (IPD) opnames"
  },
  "Hospitalization records, attending physician, assigned room/bed, and discharge summaries.": {
    en: "Hospitalization records, attending physician, assigned room/bed, and discharge summaries.",
    de: "Krankenhausaufzeichnungen, behandelnder Arzt, zugewiesenes Zimmer/Bett und Entlassungsberichte.",
    nl: "Ziekenhuisopnames, behandelend arts, toegewezen kamer/bed en ontslagbrieven."
  },
  "Active ward stays, consultant physician rounds, clinical vitals, and formal discharge processing.": {
    en: "Active ward stays, consultant physician rounds, clinical vitals, and formal discharge processing.",
    de: "Aktive Stationsaufenthalte, Chefarztvisiten, Vitalwerte und Entlassungsabwicklung.",
    nl: "Actieve afdelingsverblijven, artsvisites, vitale functies en ontslagverwerking."
  },
  "New Inpatient Admission": {
    en: "New Inpatient Admission",
    de: "Neue stationäre Aufnahme",
    nl: "Nieuwe klinische opname"
  },
  "Search inpatient by name, doctor, bed, diagnosis...": {
    en: "Search inpatient by name, doctor, bed, diagnosis...",
    de: "Stationären Patienten nach Name, Arzt, Bett, Diagnose suchen...",
    nl: "Zoek klinische patiënt op naam, arts, bed, diagnose..."
  },
  "Active Inpatients": {
    en: "Active Inpatients",
    de: "Aktive stationäre Patienten",
    nl: "Actieve klinische patiënten"
  },
  "All Wards": {
    en: "All Wards",
    de: "Alle Stationen",
    nl: "Alle afdelingen"
  },
  "Private Rooms": {
    en: "Private Rooms",
    de: "Privatzimmer",
    nl: "Privékamers"
  },
  "No inpatient admissions found matching current filter criteria.": {
    en: "No inpatient admissions found matching current filter criteria.",
    de: "Keine stationären Aufnahmen für die aktuellen Kriterien gefunden.",
    nl: "Geen klinische opnames gevonden die voldoen aan de huidige criteria."
  },
  "Primary Admission Diagnosis": {
    en: "Primary Admission Diagnosis",
    de: "Hauptaufnahmediagnose",
    nl: "Primaire opnamediagnose"
  },
  "Attending:": {
    en: "Attending:",
    de: "Behandelnder Arzt:",
    nl: "Behandelend arts:"
  },
  "Admission Date": {
    en: "Admission Date",
    de: "Aufnahmedatum",
    nl: "Opnamedatum"
  },
  "Initial Deposit": {
    en: "Initial Deposit",
    de: "Ersteinzahlung",
    nl: "Eerste aanbetaling"
  },
  "Print Admission Summary": {
    en: "Print Admission Summary",
    de: "Aufnahmebericht drucken",
    nl: "Opnamesamenvatting afdrukken"
  },
  "Initiate Discharge": {
    en: "Initiate Discharge",
    de: "Entlassung einleiten",
    nl: "Ontslag in gang zetten"
  },
  "Inpatient Ward Admission Form": {
    en: "Inpatient Ward Admission Form",
    de: "Stationäres Aufnahmeformular",
    nl: "Klinisch opnameformulier"
  },
  "Ward Department": {
    en: "Ward Department",
    de: "Stationsabteilung",
    nl: "Afdeling"
  },
  "Available Bed Assignment *": {
    en: "Available Bed Assignment *",
    de: "Freie Bettzuweisung *",
    nl: "Beschikbare bedtoewijzing *"
  },
  "No Available Beds in this Ward": {
    en: "No Available Beds in this Ward",
    de: "Keine Betten auf dieser Station frei",
    nl: "Geen beschikbare bedden op deze afdeling"
  },
  "Reason for Admission / Clinical Diagnosis *": {
    en: "Reason for Admission / Clinical Diagnosis *",
    de: "Aufnahmegrund / Klinische Diagnose *",
    nl: "Reden van opname / Klinische diagnose *"
  },
  "Guardian / Attendant Name": {
    en: "Guardian / Attendant Name",
    de: "Name der Begleitperson / Angehörigen",
    nl: "Naam voogd / begeleider"
  },
  "Attendant Phone": {
    en: "Attendant Phone",
    de: "Telefonnummer der Begleitperson",
    nl: "Telefoonnummer begeleider"
  },
  "Admission Deposit ($)": {
    en: "Admission Deposit ($)",
    de: "Aufnahme-Kaution ($)",
    nl: "Opnameborg ($)"
  },
  "TPA / Health Insurance Covered": {
    en: "TPA / Health Insurance Covered",
    de: "Durch Krankenversicherung / TPA gedeckt",
    nl: "Gedekt door zorgverzekering / TPA"
  },
  "Confirm Inpatient Admission": {
    en: "Confirm Inpatient Admission",
    de: "Stationäre Aufnahme bestätigen",
    nl: "Klinische opname bevestigen"
  },
  "Clinical Discharge Processing": {
    en: "Clinical Discharge Processing",
    de: "Klinische Entlassungsabwicklung",
    nl: "Klinische ontslagafhandeling"
  },
  "Discharge Date *": {
    en: "Discharge Date *",
    de: "Entlassungsdatum *",
    nl: "Ontslagdatum *"
  },
  "Condition at Discharge *": {
    en: "Condition at Discharge *",
    de: "Zustand bei Entlassung *",
    nl: "Toestand bij ontslag *"
  },
  "Recovered / Normal": {
    en: "Recovered / Normal",
    de: "Genesen / Normal",
    nl: "Hersteld / Normaal"
  },
  "Referred to Higher Center": {
    en: "Referred to Higher Center",
    de: "An Fachklinik überwiesen",
    nl: "Doorverwezen naar gespecialiseerd centrum"
  },
  "Against Medical Advice (LAMA)": {
    en: "Against Medical Advice (LAMA)",
    de: "Gegen ärztlichen Rat (LAMA)",
    nl: "Tegen medisch advies (LAMA)"
  },
  "Deceased": {
    en: "Deceased",
    de: "Verstorben",
    nl: "Overleden"
  },
  "Clinical Course & Discharge Summary Notes *": {
    en: "Clinical Course & Discharge Summary Notes *",
    de: "Klinischer Verlauf & Entlassungsnotizen *",
    nl: "Klinisch beloop & ontslagnotities *"
  },
  "Summary of inpatient stay, treatments administered, clinical improvement...": {
    en: "Summary of inpatient stay, treatments administered, clinical improvement...",
    de: "Zusammenfassung des Aufenthalts, Behandlungen, Besserung...",
    nl: "Samenvatting van verblijf, behandelingen, verbetering..."
  },
  "Take-Home Medications & Dosage": {
    en: "Take-Home Medications & Dosage",
    de: "Entlassmedikation & Dosierung",
    nl: "Medicatie mee naar huis & dosering"
  },
  "e.g. Paracetamol 650mg TDS, Amoxicillin 500mg BD x 5 days": {
    en: "e.g. Paracetamol 650mg TDS, Amoxicillin 500mg BD x 5 days",
    de: "z.B. Paracetamol 650mg TDS, Amoxicillin 500mg BD x 5 Tage",
    nl: "bijv. Paracetamol 650mg TDS, Amoxicilline 500mg BD x 5 dagen"
  },
  "OPD Follow-Up Date": {
    en: "OPD Follow-Up Date",
    de: "Datum der ambulanten Nachkontrolle",
    nl: "Datum poliklinische controle"
  },
  "Authorizing Doctor": {
    en: "Authorizing Doctor",
    de: "Genehmigender Arzt",
    nl: "Goedkeurend arts"
  },
  "Process Discharge & Free Bed": {
    en: "Process Discharge & Free Bed",
    de: "Entlassung ausführen & Bett freigeben",
    nl: "Ontslag verwerken & bed vrijmaken"
  },
  "Confirm Inpatient Discharge": {
    en: "Confirm Inpatient Discharge",
    de: "Stationäre Entlassung bestätigen",
    nl: "Klinisch ontslag bevestigen"
  },
  "Finalize Discharge": {
    en: "Finalize Discharge",
    de: "Entlassung abschließen",
    nl: "Ontslag afronden"
  },
  "Review Form": {
    en: "Review Form",
    de: "Formular prüfen",
    nl: "Formulier nakijken"
  },
  // Patient Portal
  "Health Overview": {
    en: "Health Overview",
    de: "Gesundheitsübersicht",
    nl: "Gezondheidsoverzicht"
  },
  "Health Card": {
    en: "Health Card",
    de: "Gesundheitskarte",
    nl: "Gezondheidspas"
  },
  "Drug Allergies": {
    en: "Drug Allergies",
    de: "Medikamentenallergien",
    nl: "Medicijnallergieën"
  },
  "No known drug allergies (NKDA)": {
    en: "No known drug allergies (NKDA)",
    de: "Keine bekannten Arzneimittelallergien (NKDA)",
    nl: "Geen bekende geneesmiddelenallergieën (NKDA)"
  },
  "None recorded": {
    en: "None recorded",
    de: "Keine erfasst",
    nl: "Geen geregistreerd"
  },
  "Scheduled Visits": {
    en: "Scheduled Visits",
    de: "Geplante Termine",
    nl: "Geplande bezoeken"
  },
  "Upcoming": {
    en: "Upcoming",
    de: "Bevorstehend",
    nl: "Aankomend"
  },
  "Active Medications": {
    en: "Active Medications",
    de: "Aktive Medikamente",
    nl: "Actieve medicatie"
  },
  "Upcoming Visits": {
    en: "Upcoming Visits",
    de: "Bevorstehende Besuche",
    nl: "Aankomende bezoeken"
  },
  "No upcoming appointments scheduled.": {
    en: "No upcoming appointments scheduled.",
    de: "Keine bevorstehenden Termine geplant.",
    nl: "Geen aankomende afspraken gepland."
  },
  "Recent Prescriptions": {
    en: "Recent Prescriptions",
    de: "Aktuelle Rezepte",
    nl: "Recente recepten"
  },
  "No prescriptions on record.": {
    en: "No prescriptions on record.",
    de: "Keine Rezepte vorhanden.",
    nl: "Geen recepten geregistreerd."
  },
  "Recent Diagnostic & Imaging Orders": {
    en: "Recent Diagnostic & Imaging Orders",
    de: "Aktuelle Diagnostik- & Bildgebungsaufträge",
    nl: "Recente diagnostische & beeldvormingsaanvragen"
  },
  "No lab or radiology tests found.": {
    en: "No lab or radiology tests found.",
    de: "Keine Labor- oder Radiologietests gefunden.",
    nl: "Geen laboratorium- of radiologietests gevonden."
  },
  "Recent Billing & Payment Statements": {
    en: "Recent Billing & Payment Statements",
    de: "Aktuelle Rechnungen & Zahlungsübersichten",
    nl: "Recente facturen & betalingsoverzichten"
  },
  "No bills found.": {
    en: "No bills found.",
    de: "Keine Rechnungen gefunden.",
    nl: "Geen facturen gevonden."
  },
  "Admissions & Emergency Stays": {
    en: "Admissions & Emergency Stays",
    de: "Aufnahmen & Notfallaufenthalte",
    nl: "Opnames & spoedverblijven"
  },
  "No inpatient or emergency stays recorded.": {
    en: "No inpatient or emergency stays recorded.",
    de: "Keine stationären oder Notfallaufenthalte erfasst.",
    nl: "Geen klinische of spoedverblijven geregistreerd."
  },
  "Pay Now": {
    en: "Pay Now",
    de: "Jetzt bezahlen",
    nl: "Nu betalen"
  },
  // Pharmacy
  "Pharmacy Inventory & Drug Formulary": {
    en: "Pharmacy Inventory & Drug Formulary",
    de: "Apothekenbestand & Arzneimittelverzeichnis",
    nl: "Apotheekvoorraad & geneesmiddelenformularium"
  },
  "Real-time medicine stocks, unit dispensing, batch expiry tracking, and restock logs.": {
    en: "Real-time medicine stocks, unit dispensing, batch expiry tracking, and restock logs.",
    de: "Echtzeit-Medikamentenbestände, Abgabe, Chargen-Verfallsdaten und Nachbestellprotokolle.",
    nl: "Realtime medicijnvoorraden, uitgifte, houdbaarheidsdata en bijvulregistratie."
  },
  "Add New Medicine": {
    en: "Add New Medicine",
    de: "Neues Medikament hinzufügen",
    nl: "Nieuw medicijn toevoegen"
  },
  "Total Formulary SKU": {
    en: "Total Formulary SKU",
    de: "Gesamte Arzneimittel-SKUs",
    nl: "Totaal aantal formularium-SKU's"
  },
  "Critical Low Stock": {
    en: "Critical Low Stock",
    de: "Kritischer Niedrigbestand",
    nl: "Kritieke lage voorraad"
  },
  "Total Inventory Value": {
    en: "Total Inventory Value",
    de: "Gesamter Bestandswert",
    nl: "Totale voorraadwaarde"
  },
  "Archived Medications": {
    en: "Archived Medications",
    de: "Archivierte Medikamente",
    nl: "Gearchiveerde medicijnen"
  },
  "Search medicine name, generic, manufacturer, batch...": {
    en: "Search medicine name, generic, manufacturer, batch...",
    de: "Medikamentenname, Generikum, Hersteller, Charge suchen...",
    nl: "Zoek medicijnnaam, generiek, fabrikant, charge..."
  },
  "All Therapeutic Classes": {
    en: "All Therapeutic Classes",
    de: "Alle Therapieklassen",
    nl: "Alle therapeutische klassen"
  },
  "Low Stock Alerts Only": {
    en: "Low Stock Alerts Only",
    de: "Nur Warnungen bei Niedrigbestand",
    nl: "Alleen waarschuwingen bij lage voorraad"
  },
  "Show Archived": {
    en: "Show Archived",
    de: "Archivierte anzeigen",
    nl: "Gearchiveerde tonen"
  },
  "Medicine & Formulation": {
    en: "Medicine & Formulation",
    de: "Medikament & Darreichungsform",
    nl: "Medicijn & toedieningsvorm"
  },
  "Stock & Units": {
    en: "Stock & Units",
    de: "Bestand & Einheiten",
    nl: "Voorraad & eenheden"
  },
  "Batch & Expiry": {
    en: "Batch & Expiry",
    de: "Charge & Verfall",
    nl: "Charge & vervaldatum"
  },
  "Pricing": {
    en: "Pricing",
    de: "Preise",
    nl: "Prijzen"
  },
  "Restock / Adjust": {
    en: "Restock / Adjust",
    de: "Auffüllen / Anpassen",
    nl: "Bijvullen / Aanpassen"
  },
  "Restock Inventory": {
    en: "Restock Inventory",
    de: "Bestand auffüllen",
    nl: "Voorraad bijvullen"
  },
  "Adjust Stock for": {
    en: "Adjust Stock for",
    de: "Bestand anpassen für",
    nl: "Voorraad aanpassen voor"
  },
  "Current Stock:": {
    en: "Current Stock:",
    de: "Aktueller Bestand:",
    nl: "Huidige voorraad:"
  },
  "Quantity to Add / Adjust:": {
    en: "Quantity to Add / Adjust:",
    de: "Hinzuzufügende / anzupassende Menge:",
    nl: "Toe te voegen / aan te passen aantal:"
  },
  "Confirm Stock Adjustment": {
    en: "Confirm Stock Adjustment",
    de: "Bestandsanpassung bestätigen",
    nl: "Voorraadaanpassing bevestigen"
  },
  "Edit Medicine": {
    en: "Edit Medicine",
    de: "Medikament bearbeiten",
    nl: "Medicijn bewerken"
  },
  "Medicine Brand Name *": {
    en: "Medicine Brand Name *",
    de: "Handelsname des Medikaments *",
    nl: "Merknaam medicijn *"
  },
  "Generic Chemical Name *": {
    en: "Generic Chemical Name *",
    de: "Generischer Wirkstoffname *",
    nl: "Generieke werkzame stof *"
  },
  "Therapeutic Category *": {
    en: "Therapeutic Category *",
    de: "Therapeutische Kategorie *",
    nl: "Therapeutische categorie *"
  },
  "Manufacturer / Brand *": {
    en: "Manufacturer / Brand *",
    de: "Hersteller / Marke *",
    nl: "Fabrikant / Merk *"
  },
  "Batch / Lot Number *": {
    en: "Batch / Lot Number *",
    de: "Chargen- / Lotnummer *",
    nl: "Charge- / lotnummer *"
  },
  "Expiry Date *": {
    en: "Expiry Date *",
    de: "Verfallsdatum *",
    nl: "Vervaldatum *"
  },
  "Purchase Price ($) *": {
    en: "Purchase Price ($) *",
    de: "Einkaufspreis ($) *",
    nl: "Inkoopprijs ($) *"
  },
  "Selling MRP ($) *": {
    en: "Selling MRP ($) *",
    de: "Verkaufspreis ($) *",
    nl: "Verkoopprijs ($) *"
  },
  "Current Stock (Units) *": {
    en: "Current Stock (Units) *",
    de: "Aktueller Bestand (Einheiten) *",
    nl: "Huidige voorraad (eenheden) *"
  },
  "Minimum Alert Threshold *": {
    en: "Minimum Alert Threshold *",
    de: "Mindestbestand für Warnung *",
    nl: "Minimale waarschuwingsdrempel *"
  },
  "Dispensing Unit *": {
    en: "Dispensing Unit *",
    de: "Abgabeeinheit *",
    nl: "Afgifte-eenheid *"
  },
  "Save Medicine to Formulary": {
    en: "Save Medicine to Formulary",
    de: "Medikament im Verzeichnis speichern",
    nl: "Medicijn opslaan in formularium"
  },
  "Archive Medicine": {
    en: "Archive Medicine",
    de: "Medikament archivieren",
    nl: "Medicijn archiveren"
  },
  "Unarchive Medicine": {
    en: "Unarchive Medicine",
    de: "Medikament wiederherstellen",
    nl: "Medicijn de-archiveren"
  },
  "Upcoming Appointments": {
    en: "Upcoming Appointments",
    de: "Bevorstehende Termine",
    nl: "Aankomende Afspraken"
  },
  "Book Visit": {
    en: "Book Visit",
    de: "Termin buchen",
    nl: "Bezoek boeken"
  },
  "No appointments scheduled.": {
    en: "No appointments scheduled.",
    de: "Keine Termine geplant.",
    nl: "Geen afspraken gepland."
  },
  "Hospital Specialty Departments": {
    en: "Hospital Specialty Departments",
    de: "Krankenhaus-Fachabteilungen",
    nl: "Specialistische Ziekenhuisafdelingen"
  },
  "Appointment Schedule": {
    en: "Appointment Schedule",
    de: "Terminplan",
    nl: "Afsprakenschema"
  },
  "Past consultations and scheduled future visits.": {
    en: "Past consultations and scheduled future visits.",
    de: "Vergangene Konsultationen und geplante zukünftige Besuche.",
    nl: "Eerdere consulten en geplande toekomstige bezoeken."
  },
  "Schedule Visit": {
    en: "Schedule Visit",
    de: "Besuch planen",
    nl: "Bezoek inplannen"
  },
  "Doctor & Dept": {
    en: "Doctor & Dept",
    de: "Arzt & Abteilung",
    nl: "Arts & Afdeling"
  },
  "No appointment records found.": {
    en: "No appointment records found.",
    de: "Keine Termineinträge gefunden.",
    nl: "Geen afspraakgegevens gevonden."
  },
  "Print Appointment Slip": {
    en: "Print Appointment Slip",
    de: "Terminschein drucken",
    nl: "Afspraakbon afdrukken"
  },
  "Prescribed Medications": {
    en: "Prescribed Medications",
    de: "Verschriebene Medikamente",
    nl: "Voorgeschreven Medicijnen"
  },
  "Pathology Laboratory Tests": {
    en: "Pathology Laboratory Tests",
    de: "Pathologische Labortests",
    nl: "Pathologische Laboratoriumtests"
  },
  "Radiology & Imaging Scans": {
    en: "Radiology & Imaging Scans",
    de: "Radiologie & Bildgebungsscans",
    nl: "Radiologie- & Beeldvormingsscans"
  },
  "Total Hospital Balance": {
    en: "Total Hospital Balance",
    de: "Gesamter Krankenhaussaldo",
    nl: "Totaal Ziekenhuissaldo"
  },
  "Invoices include consultation fees, laboratory investigations, pharmacy medication charges, and room rent.": {
    en: "Invoices include consultation fees, laboratory investigations, pharmacy medication charges, and room rent.",
    de: "Die Rechnungen umfassen Konsultationsgebühren, Laboruntersuchungen, Medikamentenkosten und Zimmermiete.",
    nl: "Facturen omvatten consultatiekosten, laboratoriumonderzoeken, medicatiekosten en kamerhuur."
  },
  "Pay Now": {
    en: "Pay Now",
    de: "Jetzt bezahlen",
    nl: "Nu betalen"
  },
  "Print Invoice": {
    en: "Print Invoice",
    de: "Rechnung drucken",
    nl: "Factuur afdrukken"
  },
  "Inpatient Admissions (IPD)": {
    en: "Inpatient Admissions (IPD)",
    de: "Stationäre Aufnahmen (IPD)",
    nl: "Klinische Opnames (IPD)"
  },
  "No inpatient admissions on record.": {
    en: "No inpatient admissions on record.",
    de: "Keine stationären Aufnahmen verzeichnet.",
    nl: "Geen klinische opnames geregistreerd."
  },
  "Admitted on": {
    en: "Admitted on",
    de: "Aufgenommen am",
    nl: "Opgenomen op"
  },
  "Book New Appointment": {
    en: "Book New Appointment",
    de: "Neuen Termin buchen",
    nl: "Nieuwe afspraak boeken"
  },
  "Select a specialist and appointment slot.": {
    en: "Select a specialist and appointment slot.",
    de: "Wählen Sie einen Spezialisten und einen Termin aus.",
    nl: "Selecteer een specialist en een afspraakslot."
  },
  "Select Doctor": {
    en: "Select Doctor",
    de: "Arzt auswählen",
    nl: "Arts selecteren"
  },
  "Preferred Date": {
    en: "Preferred Date",
    de: "Bevorzugtes Datum",
    nl: "Voorkeursdatum"
  },
  "Time Slot": {
    en: "Time Slot",
    de: "Zeitfenster",
    nl: "Tijdslot"
  },
  "Visit Reason / Symptoms": {
    en: "Visit Reason / Symptoms",
    de: "Grund des Besuchs / Symptome",
    nl: "Reden van bezoek / Symptomen"
  },
  "Describe your health concern or symptoms...": {
    en: "Describe your health concern or symptoms...",
    de: "Beschreiben Sie Ihr gesundheitliches Anliegen oder Ihre Symptome...",
    nl: "Beschrijf uw gezondheidsprobleem of symptomen..."
  },
  "Confirm Booking": {
    en: "Confirm Booking",
    de: "Buchung bestätigen",
    nl: "Boeking bevestigen"
  },
  "Make Bill Payment": {
    en: "Make Bill Payment",
    de: "Rechnungszahlung vornehmen",
    nl: "Factuurbetaling uitvoeren"
  },
  "Payment Amount": {
    en: "Payment Amount",
    de: "Zahlungsbetrag",
    nl: "Betalingsbedrag"
  },
  "Payment Method": {
    en: "Payment Method",
    de: "Zahlungsmethode",
    nl: "Betaalmethode"
  },
  "Credit / Debit Card": {
    en: "Credit / Debit Card",
    de: "Kredit- / Debitkarte",
    nl: "Credit- / Debetkaart"
  },
  "UPI / Digital Wallet": {
    en: "UPI / Digital Wallet",
    de: "UPI / Digitale Geldbörse",
    nl: "UPI / Digitale portemonnee"
  },
  "Insurance Co-Pay": {
    en: "Insurance Co-Pay",
    de: "Versicherungszuzahlung",
    nl: "Eigen bijdrage verzekering"
  },
  "Cash at Reception": {
    en: "Cash at Reception",
    de: "Barzahlung am Empfang",
    nl: "Contant bij receptie"
  },
  "Confirm Payment": {
    en: "Confirm Payment",
    de: "Zahlung bestätigen",
    nl: "Betaling bevestigen"
  },
  "No known drug allergies (NKDA)": {
    en: "No known drug allergies (NKDA)",
    de: "Keine bekannten Arzneimittelallergien (NKDA)",
    nl: "Geen bekende geneesmiddelenallergieën (NKDA)"
  },
  "Next of kin": {
    en: "Next of kin",
    de: "Nächster Angehöriger",
    nl: "Naaste verwant"
  },
  "yrs": {
    en: "yrs",
    de: "Jahre",
    nl: "jr"
  },
  "Blood": {
    en: "Blood",
    de: "Blut",
    nl: "Bloed"
  },
  "Reg": {
    en: "Reg",
    de: "Reg.",
    nl: "Reg."
  },
  "Appointment Scheduled": {
    en: "Appointment Scheduled",
    de: "Termin vereinbart",
    nl: "Afspraak gepland"
  },
  "Booking Failed": {
    en: "Booking Failed",
    de: "Buchung fehlgeschlagen",
    nl: "Boeking mislukt"
  },
  "Exceeded Balance": {
    en: "Exceeded Balance",
    de: "Saldo überschritten",
    nl: "Saldo overschreden"
  },
  "Payment Success": {
    en: "Payment Success",
    de: "Zahlung erfolgreich",
    nl: "Betaling geslaagd"
  },
  "Please select a doctor": {
    en: "Please select a doctor",
    de: "Bitte wählen Sie einen Arzt aus",
    nl: "Selecteer een arts"
  },
  "Please enter a valid payment amount": {
    en: "Please enter a valid payment amount",
    de: "Bitte geben Sie einen gültigen Zahlungsbetrag ein",
    nl: "Voer een geldig betalingsbedrag in"
  },
  "Appointment scheduled with": {
    en: "Appointment scheduled with",
    de: "Termin vereinbart mit",
    nl: "Afspraak gepland met"
  },
  "Records": {
    en: "Records",
    de: "Datensätze",
    nl: "Gegevens"
  },
  "Dispensed": {
    en: "Dispensed",
    de: "Ausgegeben",
    nl: "Uitgegeven"
  },
  "Order ID": {
    en: "Order ID",
    de: "Auftrags-ID",
    nl: "Bestellings-ID"
  },
  "Test Name": {
    en: "Test Name",
    de: "Testname",
    nl: "Testnaam"
  },
  "Report": {
    en: "Report",
    de: "Bericht",
    nl: "Rapport"
  },
  "View Result": {
    en: "View Result",
    de: "Ergebnis anzeigen",
    nl: "Resultaat bekijken"
  },
  "Ordered by": {
    en: "Ordered by",
    de: "Angefordert von",
    nl: "Aangevraagd door"
  },
  "Dept": {
    en: "Dept",
    de: "Abt.",
    nl: "Afd."
  },
  "Fee": {
    en: "Fee",
    de: "Gebühr",
    nl: "Kosten"
  },
  "Select": {
    en: "Select",
    de: "Auswählen",
    nl: "Selecteren"
  },
  "Pharmacy & Formulary Inventory Management": {
    en: "Pharmacy & Formulary Inventory Management",
    de: "Apotheken- & Arzneimittelbestandsverwaltung",
    nl: "Apotheek- & Formulariumvoorraadbeheer"
  },
  "Prescription dispensary, drug catalog CRUD, batch expiry tracking, and stock monitoring.": {
    en: "Prescription dispensary, drug catalog CRUD, batch expiry tracking, and stock monitoring.",
    de: "Rezeptausgabe, Medikamentenkatalog-CRUD, Chargenverfallsverfolgung und Bestandsüberwachung.",
    nl: "Receptuitgifte, medicijnencatalogus CRUD, tracking van partijvervaldata en voorraadbewaking."
  },
  "Total Asset Valuation": {
    en: "Total Asset Valuation",
    de: "Gesamtvermögensbewertung",
    nl: "Totale Activawaardering"
  },
  "+ New Medicine": {
    en: "+ New Medicine",
    de: "+ Neues Medikament",
    nl: "+ Nieuw Medicijn"
  },
  "Active Formulary Items": {
    en: "Active Formulary Items",
    de: "Aktive Formularartikel",
    nl: "Actieve Formulariumitems"
  },
  "Critical Low Stock Alerts": {
    en: "Critical Low Stock Alerts",
    de: "Kritische Niedrigbestandswarnungen",
    nl: "Kritieke Meldingen Laag Voorraadpeil"
  },
  "Therapeutic Categories": {
    en: "Therapeutic Categories",
    de: "Therapeutische Kategorien",
    nl: "Therapeutische Categorieën"
  },
  "Search by brand name, generic name, batch, supplier...": {
    en: "Search by brand name, generic name, batch, supplier...",
    de: "Suche nach Markennamen, Generikum, Charge, Lieferant...",
    nl: "Zoek op merknaam, generieke naam, partij, leverancier..."
  },
  "All Categories": {
    en: "All Categories",
    de: "Alle Kategorien",
    nl: "Alle Categorieën"
  },
  "Low Stock Only": {
    en: "Low Stock Only",
    de: "Nur geringer Bestand",
    nl: "Alleen lage voorraad"
  },
  "Show Archived": {
    en: "Show Archived",
    de: "Archivierte anzeigen",
    nl: "Gearchiveerde tonen"
  },
  "Hide Archived": {
    en: "Hide Archived",
    de: "Archivierte ausblenden",
    nl: "Gearchiveerde verbergen"
  },
  "Medicine Brand & ID": {
    en: "Medicine Brand & ID",
    de: "Medikamentenmarke & ID",
    nl: "Medicijnmerk & ID"
  },
  "Generic Formulation": {
    en: "Generic Formulation",
    de: "Generische Formulierung",
    nl: "Generieke Formulering"
  },
  "No medicine records found matching criteria.": {
    en: "No medicine records found matching criteria.",
    de: "Keine Medikamenteneinträge gefunden, die den Kriterien entsprechen.",
    nl: "Geen medicijngegevens gevonden die voldoen aan de criteria."
  },
  "Reorder": {
    en: "Reorder",
    de: "Nachbestellen",
    nl: "Nabestellen"
  },
  "Restock": {
    en: "Restock",
    de: "Auffüllen",
    nl: "Aanvullen"
  },
  "Register New Medicine to Formulary": {
    en: "Register New Medicine to Formulary",
    de: "Neues Medikament im Formular registrieren",
    nl: "Nieuw medicijn registreren in het formularium"
  },
  "Edit Medicine Details": {
    en: "Edit Medicine Details",
    de: "Medikamentendetails bearbeiten",
    nl: "Medicijndetails bewerken"
  },
  "Medicine Brand Name *": {
    en: "Medicine Brand Name *",
    de: "Markenname des Medikaments *",
    nl: "Merknaam medicijn *"
  },
  "Generic / Chemical Formulation *": {
    en: "Generic / Chemical Formulation *",
    de: "Generische / Chemische Formulierung *",
    nl: "Generieke / Chemische formulering *"
  },
  "Therapeutic Category *": {
    en: "Therapeutic Category *",
    de: "Therapeutische Kategorie *",
    nl: "Therapeutische categorie *"
  },
  "Dosage Unit Form": {
    en: "Dosage Unit Form",
    de: "Darreichungsform",
    nl: "Doseringsvorm"
  },
  "Manufacturer / Supplier *": {
    en: "Manufacturer / Supplier *",
    de: "Hersteller / Lieferant *",
    nl: "Fabrikant / Leverancier *"
  },
  "Batch Lot Number *": {
    en: "Batch Lot Number *",
    de: "Chargen-/Lotnummer *",
    nl: "Partij-/Lotnummer *"
  },
  "Expiration Date *": {
    en: "Expiration Date *",
    de: "Verfallsdatum *",
    nl: "Vervaldatum *"
  },
  "Purchase Cost ($)": {
    en: "Purchase Cost ($)",
    de: "Einkaufspreis ($)",
    nl: "Inkoopprijs ($)"
  },
  "Selling Price ($) *": {
    en: "Selling Price ($) *",
    de: "Verkaufspreis ($) *",
    nl: "Verkoopprijs ($) *"
  },
  "Stock Quantity *": {
    en: "Stock Quantity *",
    de: "Bestandsmenge *",
    nl: "Voorraadhoeveelheid *"
  },
  "Reorder Alert Level": {
    en: "Reorder Alert Level",
    de: "Warnstufe für Nachbestellung",
    nl: "Waarschuwingsniveau nabestelling"
  },
  "Update Medicine": {
    en: "Update Medicine",
    de: "Medikament aktualisieren",
    nl: "Medicijn bijwerken"
  },
  "Save New Medicine": {
    en: "Save New Medicine",
    de: "Neues Medikament speichern",
    nl: "Nieuw medicijn opslaan"
  },
  "Current Quantity in Dispensary:": {
    en: "Current Quantity in Dispensary:",
    de: "Aktuelle Menge in der Ausgabe:",
    nl: "Huidige hoeveelheid in apotheek:"
  },
  "Quantity Adjustment (positive to add, negative to deduct)": {
    en: "Quantity Adjustment (positive to add, negative to deduct)",
    de: "Mengenanpassung (positiv zum Hinzufügen, negativ zum Abziehen)",
    nl: "Hoeveelheidsaanpassing (positief om toe te voegen, negatief om af te trekken)"
  },
  "Update Stock": {
    en: "Update Stock",
    de: "Bestand aktualisieren",
    nl: "Voorraad bijwerken"
  },
  "Archive Medicine Record": {
    en: "Archive Medicine Record",
    de: "Medikamentendatensatz archivieren",
    nl: "Medicijngegeven archiveren"
  },
  "Medicine Added": {
    en: "Medicine Added",
    de: "Medikament hinzugefügt",
    nl: "Medicijn toegevoegd"
  },
  "Medicine Updated": {
    en: "Medicine Updated",
    de: "Medikament aktualisiert",
    nl: "Medicijn bijgewerkt"
  },
  "Medicine Archived": {
    en: "Medicine Archived",
    de: "Medikament archiviert",
    nl: "Medicijn gearchiveerd"
  },
  "Inventory Restocked": {
    en: "Inventory Restocked",
    de: "Bestand aufgefüllt",
    nl: "Voorraad aangevuld"
  },
  "Ward, Room & Bed Occupancy Management": {
    en: "Ward, Room & Bed Occupancy Management",
    de: "Stations-, Zimmer- & Bettenbelegungsverwaltung",
    nl: "Afdelings-, Kamer- & Bedbezetting Beheer"
  },
  "Interactive bed matrix, room allocations, telemetry, oxygen ports, and CRUD maintenance.": {
    en: "Interactive bed matrix, room allocations, telemetry, oxygen ports, and CRUD maintenance.",
    de: "Interaktive Bettenmatrix, Zimmerzuweisungen, Telemetrie, Sauerstoffanschlüsse und CRUD-Pflege.",
    nl: "Interactieve beddenmatrix, kamertoewijzingen, telemetrie, zuurstofaansluitingen en CRUD-onderhoud."
  },
  "Hospital Census": {
    en: "Hospital Census",
    de: "Krankenhausbelegung",
    nl: "Ziekenhuisbezetting"
  },
  "+ New Bed": {
    en: "+ New Bed",
    de: "+ Neues Bett",
    nl: "+ Nieuw Bed"
  },
  "+ New Room": {
    en: "+ New Room",
    de: "+ Neues Zimmer",
    nl: "+ Nieuwe Kamer"
  },
  "Beds Grid": {
    en: "Beds Grid",
    de: "Bettenübersicht",
    nl: "Beddenraster"
  },
  "Rooms & Wards Directory": {
    en: "Rooms & Wards Directory",
    de: "Zimmer- & Stationsverzeichnis",
    nl: "Kamers & Afdelingen Overzicht"
  },
  "Available Beds": {
    en: "Available Beds",
    de: "Verfügbare Betten",
    nl: "Beschikbare Bedden"
  },
  "Under Cleaning": {
    en: "Under Cleaning",
    de: "Wird gereinigt",
    nl: "Wordt schoongemaakt"
  },
  "Filter Beds:": {
    en: "Filter Beds:",
    de: "Betten filtern:",
    nl: "Bedden filteren:"
  },
  "All Statuses": {
    en: "All Statuses",
    de: "Alle Status",
    nl: "Alle Statussen"
  },
  "Floor": {
    en: "Floor",
    de: "Etage",
    nl: "Verdieping"
  },
  "Room Number & ID": {
    en: "Room Number & ID",
    de: "Zimmernummer & ID",
    nl: "Kamernummer & ID"
  },
  "Ward Classification": {
    en: "Ward Classification",
    de: "Stationsklassifizierung",
    nl: "Afdelingsclassificatie"
  },
  "Bed Capacity": {
    en: "Bed Capacity",
    de: "Bettenkapazität",
    nl: "Bedcapaciteit"
  },
  "Assigned Beds": {
    en: "Assigned Beds",
    de: "Zugewiesene Betten",
    nl: "Toegewezen Bedden"
  },
  "occupied": {
    en: "occupied",
    de: "belegt",
    nl: "bezet"
  },
  "Daily Ward Charge:": {
    en: "Daily Ward Charge:",
    de: "Tägliche Stationsgebühr:",
    nl: "Dagelijkse afdelingskosten:"
  },
  "Oxygen Port Available:": {
    en: "Oxygen Port Available:",
    de: "Sauerstoffanschluss verfügbar:",
    nl: "Zuurstofaansluiting beschikbaar:"
  },
  "Ventilator / Life Support:": {
    en: "Ventilator / Life Support:",
    de: "Beatmungsgerät / Lebenserhaltung:",
    nl: "Beademingsapparaat / Levensondersteuning:"
  },
  "Current Inpatient": {
    en: "Current Inpatient",
    de: "Aktueller stationärer Patient",
    nl: "Huidige klinische patiënt"
  },
  "Patient ID:": {
    en: "Patient ID:",
    de: "Patienten-ID:",
    nl: "Patiënt-ID:"
  },
  "Doctor:": {
    en: "Doctor:",
    de: "Arzt:",
    nl: "Arts:"
  },
  "Update Bed Availability Status:": {
    en: "Update Bed Availability Status:",
    de: "Bettenverfügbarkeitsstatus aktualisieren:",
    nl: "Status bedbeschikbaarheid bijwerken:"
  },
  "Mark Available": {
    en: "Mark Available",
    de: "Als verfügbar markieren",
    nl: "Als beschikbaar markeren"
  },
  "Mark Occupied": {
    en: "Mark Occupied",
    de: "Als belegt markieren",
    nl: "Als bezet markieren"
  },
  "Mark Cleaning": {
    en: "Mark Cleaning",
    de: "Als in Reinigung markieren",
    nl: "Als schoonmaak markeren"
  },
  "Edit Bed Configuration": {
    en: "Edit Bed Configuration",
    de: "Bettenkonfiguration bearbeiten",
    nl: "Bedconfiguratie bewerken"
  },
  "Add New Hospital Bed": {
    en: "Add New Hospital Bed",
    de: "Neues Krankenhausbett hinzufügen",
    nl: "Nieuw ziekenhuisbed toevoegen"
  },
  "Bed Identification / Number *": {
    en: "Bed Identification / Number *",
    de: "Bettenkennung / -nummer *",
    nl: "Bedidentificatie / -nummer *"
  },
  "Room Assignment": {
    en: "Room Assignment",
    de: "Zimmerzuweisung",
    nl: "Kamertoewijzing"
  },
  "Daily Rate ($)": {
    en: "Daily Rate ($)",
    de: "Tagessatz ($)",
    nl: "Dagtarief ($)"
  },
  "Oxygen Port Installed": {
    en: "Oxygen Port Installed",
    de: "Sauerstoffanschluss installiert",
    nl: "Zuurstofaansluiting geïnstalleerd"
  },
  "Direct wall supply available": {
    en: "Direct wall supply available",
    de: "Direkte Wandversorgung verfügbar",
    nl: "Directe wandtoevoer beschikbaar"
  },
  "Ventilator Port": {
    en: "Ventilator Port",
    de: "Beatmungsanschluss",
    nl: "Beademingsaansluiting"
  },
  "Advanced telemetry ready": {
    en: "Advanced telemetry ready",
    de: "Erweiterte Telemetrie bereit",
    nl: "Geavanceerde telemetrie gereed"
  },
  "Update Bed": {
    en: "Update Bed",
    de: "Bett aktualisieren",
    nl: "Bed bijwerken"
  },
  "Create Bed": {
    en: "Create Bed",
    de: "Bett erstellen",
    nl: "Bed aanmaken"
  },
  "Edit Room Specification": {
    en: "Edit Room Specification",
    de: "Zimmerspezifikation bearbeiten",
    nl: "Kamerspecificatie bewerken"
  },
  "Add New Hospital Room": {
    en: "Add New Hospital Room",
    de: "Neues Krankenhauszimmer hinzufügen",
    nl: "Nieuwe ziekenhuiskamer toevoegen"
  },
  "Room Label / Designation *": {
    en: "Room Label / Designation *",
    de: "Zimmerbezeichnung *",
    nl: "Kamerlabel / -aanduiding *"
  },
  "Ward Type": {
    en: "Ward Type",
    de: "Stationstyp",
    nl: "Afdelingstype"
  },
  "Floor Level": {
    en: "Floor Level",
    de: "Etagenebene",
    nl: "Verdiepingsniveau"
  },
  "Max Bed Capacity": {
    en: "Max Bed Capacity",
    de: "Max. Bettenkapazität",
    nl: "Max. bedcapaciteit"
  },
  "Operational Status": {
    en: "Operational Status",
    de: "Betriebsstatus",
    nl: "Operationele status"
  },
  "Update Room": {
    en: "Update Room",
    de: "Zimmer aktualisieren",
    nl: "Kamer bijwerken"
  },
  "Create Room": {
    en: "Create Room",
    de: "Zimmer erstellen",
    nl: "Kamer aanmaken"
  },
  "Delete Hospital Bed": {
    en: "Delete Hospital Bed",
    de: "Krankenhausbett löschen",
    nl: "Ziekenhuisbed verwijderen"
  },
  "Delete Bed": {
    en: "Delete Bed",
    de: "Bett löschen",
    nl: "Bed verwijderen"
  },
  "Delete Hospital Room": {
    en: "Delete Hospital Room",
    de: "Krankenhauszimmer löschen",
    nl: "Ziekenhuiskamer verwijderen"
  },
  "Delete Room": {
    en: "Delete Room",
    de: "Zimmer löschen",
    nl: "Kamer verwijderen"
  },
  "Bed Status Updated": {
    en: "Bed Status Updated",
    de: "Bettenstatus aktualisiert",
    nl: "Bedstatus bijgewerkt"
  },
  "Bed Updated": {
    en: "Bed Updated",
    de: "Bett aktualisiert",
    nl: "Bed bijgewerkt"
  },
  "Bed Added": {
    en: "Bed Added",
    de: "Bett hinzugefügt",
    nl: "Bed toegevoegd"
  },
  "Bed Deleted": {
    en: "Bed Deleted",
    de: "Bett gelöscht",
    nl: "Bed verwijderd"
  },
  "Room Updated": {
    en: "Room Updated",
    de: "Zimmer aktualisiert",
    nl: "Kamer bijgewerkt"
  },
  "Room Added": {
    en: "Room Added",
    de: "Zimmer hinzugefügt",
    nl: "Kamer toegevoegd"
  },
  "Room Deleted": {
    en: "Room Deleted",
    de: "Zimmer gelöscht",
    nl: "Kamer verwijderd"
  },
  "Cannot Delete Bed": {
    en: "Cannot Delete Bed",
    de: "Bett kann nicht gelöscht werden",
    nl: "Kan bed niet verwijderen"
  },
  "Cannot Delete Room": {
    en: "Cannot Delete Room",
    de: "Zimmer kann nicht gelöscht werden",
    nl: "Kan kamer niet verwijderen"
  },
  "Bed number is required.": {
    en: "Bed number is required.",
    de: "Bettennummer ist erforderlich.",
    nl: "Bednummer is verplicht."
  },
  "Room number is required.": {
    en: "Room number is required.",
    de: "Zimmernummer ist erforderlich.",
    nl: "Kamernummer is verplicht."
  },
  "Edit bed": {
    en: "Edit bed",
    de: "Bett bearbeiten",
    nl: "Bed bewerken"
  },
  "Delete bed": {
    en: "Delete bed",
    de: "Bett löschen",
    nl: "Bed verwijderen"
  },
  "Edit room": {
    en: "Edit room",
    de: "Zimmer bearbeiten",
    nl: "Kamer bewerken"
  },
  "Delete room": {
    en: "Delete room",
    de: "Zimmer löschen",
    nl: "Kamer verwijderen"
  },
  "Oxygen Supply": {
    en: "Oxygen Supply",
    de: "Sauerstoffversorgung",
    nl: "Zuurstoftoevoer"
  },
  "Ventilator / Telemetry": {
    en: "Ventilator / Telemetry",
    de: "Beatmungsgerät / Telemetrie",
    nl: "Beademingsapparaat / Telemetrie"
  },
  "Bed": {
    en: "Bed",
    de: "Bett",
    nl: "Bed"
  },
  "day": {
    en: "day",
    de: "Tag",
    nl: "dag"
  },
  "Yes": {
    en: "Yes",
    de: "Ja",
    nl: "Ja"
  },
  "No": {
    en: "No",
    de: "Nein",
    nl: "Nee"
  },
  "Are you sure you want to permanently delete bed": {
    en: "Are you sure you want to permanently delete bed",
    de: "Sind Sie sicher, dass Sie das Bett dauerhaft löschen möchten:",
    nl: "Weet u zeker dat u het bed permanent wilt verwijderen:"
  },
  "Are you sure you want to remove": {
    en: "Are you sure you want to remove",
    de: "Sind Sie sicher, dass Sie entfernen möchten:",
    nl: "Weet u zeker dat u wilt verwijderen:"
  },
  // Emergency Module
  "Emergency & Trauma Resuscitation Center": {
    en: "Emergency & Trauma Resuscitation Center",
    de: "Notfall- & Trauma-Reanimationszentrum",
    nl: "Spoedeisende Hulp & Traumareanimatiecentrum"
  },
  "My Emergency Room (ER) Records & Triage": {
    en: "My Emergency Room (ER) Records & Triage",
    de: "Meine Notaufnahme-Akten (ER) & Triage",
    nl: "Mijn Spoedeisende Hulp (SEH)-dossiers & Triage"
  },
  "Emergency Triage Console": {
    en: "Emergency Triage Console",
    de: "Notfall-Triage-Konsole",
    nl: "Spoedeisende Triage-console"
  },
  "Emergency department admission history, acute presentation logs, and emergency triage vitals.": {
    en: "Emergency department admission history, acute presentation logs, and emergency triage vitals.",
    de: "Aufnahmehistorie der Notaufnahme, Akutvorstellungsprotokolle und Notfall-Triage-Vitalwerte.",
    nl: "Opnamegeschiedenis spoedeisende hulp, acute presentatielogboeken en vitale functies bij spoedtriage."
  },
  "Rapid patient intake, continuous hemodynamics monitoring, priority classification, and trauma intervention.": {
    en: "Rapid patient intake, continuous hemodynamics monitoring, priority classification, and trauma intervention.",
    de: "Schnelle Patientenaufnahme, kontinuierliche Hämodynamiküberwachung, Prioritätsklassifizierung und Traumaintervention.",
    nl: "Snelle patiëntinname, continue hemodynamische monitoring, prioriteitsclassificatie en traumainterventie."
  },
  "Intake Emergency Patient": {
    en: "Intake Emergency Patient",
    de: "Notfallpatient aufnehmen",
    nl: "Spoedpatiënt opnemen"
  },
  "All ER Cases": {
    en: "All ER Cases",
    de: "Alle Notfallfälle",
    nl: "Alle SEH-gevallen"
  },
  "Crash cart & defibrillator:": {
    en: "Crash cart & defibrillator:",
    de: "Notfallwagen & Defibrillator:",
    nl: "Reanimatiewagen & defibrillator:"
  },
  "READY": {
    en: "READY",
    de: "BEREIT",
    nl: "GEREED"
  },
  "Arrived:": {
    en: "Arrived:",
    de: "Eingetroffen:",
    nl: "Aangekomen:"
  },
  "Chief Complaint:": {
    en: "Chief Complaint:",
    de: "Hauptbeschwerde:",
    nl: "Hoofdklacht:"
  },
  "Resp Rate": {
    en: "Resp Rate",
    de: "Atemfrequenz",
    nl: "Ademhalingsfrequentie"
  },
  "Attending:": {
    en: "Attending:",
    de: "Behandelnder Arzt:",
    nl: "Behandelend arts:"
  },
  "Case:": {
    en: "Case:",
    de: "Fall:",
    nl: "Geval:"
  },
  "Triage:": {
    en: "Triage:",
    de: "Triage:",
    nl: "Triage:"
  },
  "Admitted to IPD": {
    en: "Admitted to IPD",
    de: "Auf Station aufgenommen (IPD)",
    nl: "Opgenomen op verpleegafdeling"
  },
  "Admitted to ICU": {
    en: "Admitted to ICU",
    de: "Auf Intensivstation verlegt (ICU)",
    nl: "Opgenomen op Intensive Care (IC)"
  },
  "Transfer to IPD": {
    en: "Transfer to IPD",
    de: "Auf Station verlegen (IPD)",
    nl: "Overplaatsen naar verpleegafdeling"
  },
  "Transfer to ICU": {
    en: "Transfer to ICU",
    de: "Auf Intensivstation verlegen (ICU)",
    nl: "Overplaatsen naar Intensive Care (IC)"
  },
  "Transfer to ICU — Confirmation & Critical Admission": {
    en: "Transfer to ICU — Confirmation & Critical Admission",
    de: "Verlegung auf Intensivstation — Bestätigung & kritische Aufnahme",
    nl: "Overplaatsing naar IC — Bevestiging & kritieke opname"
  },
  "Transfer to IPD — Confirmation & Ward Admission": {
    en: "Transfer to IPD — Confirmation & Ward Admission",
    de: "Verlegung auf Station — Bestätigung & Stationsaufnahme",
    nl: "Overplaatsing naar verpleegafdeling — Bevestiging & opname"
  },
  "Admit acute trauma patient to the Intensive Care Unit.": {
    en: "Admit acute trauma patient to the Intensive Care Unit.",
    de: "Akuten Traumapatienten auf die Intensivstation aufnehmen.",
    nl: "Acute traumapatiënt opnemen op de Intensive Care."
  },
  "Admit stabilized emergency patient to Inpatient Department ward.": {
    en: "Admit stabilized emergency patient to Inpatient Department ward.",
    de: "Stabilisierten Notfallpatienten auf die stationäre Abteilung aufnehmen.",
    nl: "Gestabiliseerde spoedpatiënt opnemen op de klinische afdeling."
  },
  "Transfer Error:": {
    en: "Transfer Error:",
    de: "Verlegungsfehler:",
    nl: "Overplaatsingsfout:"
  },
  "Modal remains open so you can review details, adjust bed selection, and retry.": {
    en: "Modal remains open so you can review details, adjust bed selection, and retry.",
    de: "Das Fenster bleibt geöffnet, damit Sie Details überprüfen, die Bettenauswahl anpassen und es erneut versuchen können.",
    nl: "Venster blijft open zodat u details kunt bekijken, bedselectie kunt aanpassen en opnieuw kunt proberen."
  },
  "Patient Record": {
    en: "Patient Record",
    de: "Patientenakte",
    nl: "Patiëntendossier"
  },
  "Master ID": {
    en: "Master ID",
    de: "Haupt-ID",
    nl: "Hoofd-ID"
  },
  "Auto-assigning ID": {
    en: "Auto-assigning ID",
    de: "ID wird automatisch zugewiesen",
    nl: "ID wordt automatisch toegewezen"
  },
  "Age / Gender": {
    en: "Age / Gender",
    de: "Alter / Geschlecht",
    nl: "Leeftijd / Geslacht"
  },
  "Triage Priority": {
    en: "Triage Priority",
    de: "Triage-Priorität",
    nl: "Triage-prioriteit"
  },
  "Current ER Bay": {
    en: "Current ER Bay",
    de: "Aktuelle Notaufnahme-Bucht",
    nl: "Huidige SEH-box"
  },
  "Arrival Vitals": {
    en: "Arrival Vitals",
    de: "Vitalwerte bei Ankunft",
    nl: "Vitale functies bij aankomst"
  },
  "Destination Department & Service:": {
    en: "Destination Department & Service:",
    de: "Zielabteilung & Dienst:",
    nl: "Bestemmingsafdeling & dienst:"
  },
  "Intensive Care Unit (ICU)": {
    en: "Intensive Care Unit (ICU)",
    de: "Intensivstation (ICU)",
    nl: "Intensive Care (IC)"
  },
  "Inpatient Department (IPD) — General Ward": {
    en: "Inpatient Department (IPD) — General Ward",
    de: "Stationäre Abteilung (IPD) — Allgemeinstation",
    nl: "Klinische afdeling (IPD) — Algemene verpleegafdeling"
  },
  "Attending Physician:": {
    en: "Attending Physician:",
    de: "Behandelnder Arzt:",
    nl: "Behandelend arts:"
  },
  "Assign Target Bed *": {
    en: "Assign Target Bed *",
    de: "Zielbett zuweisen *",
    nl: "Doelbed toewijzen *"
  },
  "available in": {
    en: "available in",
    de: "verfügbar in",
    nl: "beschikbaar in"
  },
  "-- Auto-assign first available bed in": {
    en: "-- Auto-assign first available bed in",
    de: "-- Erstes verfügbares Bett automatisch zuweisen in",
    nl: "-- Eerste beschikbare bed automatisch toewijzen in"
  },
  "Other Hospital Beds": {
    en: "Other Hospital Beds",
    de: "Andere Krankenhausbetten",
    nl: "Andere ziekenhuisbedden"
  },
  "Admission Diagnosis & Clinical Reason *": {
    en: "Admission Diagnosis & Clinical Reason *",
    de: "Aufnahmediagnose & klinische Begründung *",
    nl: "Opnamediagnose & klinische indicatie *"
  },
  "Enter clinical indication for transfer...": {
    en: "Enter clinical indication for transfer...",
    de: "Klinische Indikation für die Verlegung eingeben...",
    nl: "Voer klinische indicatie voor overplaatsing in..."
  },
  "Simulate transfer failure (for verifying error handling and retry functionality)": {
    en: "Simulate transfer failure (for verifying error handling and retry functionality)",
    de: "Verlegungsfehler simulieren (zur Überprüfung der Fehlerbehandlung und Wiederholung)",
    nl: "Overplaatsingsfout simuleren (om foutafhandeling en opnieuw proberen te controleren)"
  },
  "Processing...": {
    en: "Processing...",
    de: "Wird verarbeitet...",
    nl: "Verwerken..."
  },
  "Confirm ICU Transfer": {
    en: "Confirm ICU Transfer",
    de: "Intensivverlegung bestätigen",
    nl: "IC-overplaatsing bevestigen"
  },
  "Confirm Admission": {
    en: "Confirm Admission",
    de: "Aufnahme bestätigen",
    nl: "Opname bevestigen"
  },
  "Immediate Emergency Intake Registration": {
    en: "Immediate Emergency Intake Registration",
    de: "Sofortige Notaufnahme-Registrierung",
    nl: "Onmiddellijke spoedopname-registratie"
  },
  "Existing Hospital Patient": {
    en: "Existing Hospital Patient",
    de: "Bestehender Krankenhauspatient",
    nl: "Bestaande ziekenhuispatiënt"
  },
  "New Trauma / Unknown Walk-in": {
    en: "New Trauma / Unknown Walk-in",
    de: "Neues Trauma / Unbekannter Notfall",
    nl: "Nieuw trauma / Onbekende inloop"
  },
  "Search & Select Existing Patient Record:": {
    en: "Search & Select Existing Patient Record:",
    de: "Bestehende Patientenakte suchen & auswählen:",
    nl: "Bestaand patiëntendossier zoeken & selecteren:"
  },
  "Filter by name, ID, or phone...": {
    en: "Filter by name, ID, or phone...",
    de: "Nach Name, ID oder Telefon filtern...",
    nl: "Filter op naam, ID of telefoon..."
  },
  "-- Choose Patient from Hospital Directory --": {
    en: "-- Choose Patient from Hospital Directory --",
    de: "-- Patient aus Krankenhausverzeichnis auswählen --",
    nl: "-- Kies patiënt uit ziekenhuisregister --"
  },
  "Linked to master record:": {
    en: "Linked to master record:",
    de: "Verknüpft mit Hauptakte:",
    nl: "Gekoppeld aan hoofddossier:"
  },
  "Patient Full Name *": {
    en: "Patient Full Name *",
    de: "Vollständiger Name des Patienten *",
    nl: "Volledige naam van de patiënt *"
  },
  "Triage Priority *": {
    en: "Triage Priority *",
    de: "Triage-Priorität *",
    nl: "Triage-prioriteit *"
  },
  "Chief Complaint / Trauma Mechanism *": {
    en: "Chief Complaint / Trauma Mechanism *",
    de: "Hauptbeschwerde / Traumamechanismus *",
    nl: "Hoofdklacht / Traumamechanisme *"
  },
  "On-Arrival Hemodynamic Vitals:": {
    en: "On-Arrival Hemodynamic Vitals:",
    de: "Hämodynamische Vitalwerte bei Ankunft:",
    nl: "Hemodynamische vitale functies bij aankomst:"
  },
  "Bay / Bed": {
    en: "Bay / Bed",
    de: "Bucht / Bett",
    nl: "Box / Bed"
  },
  "Registering...": {
    en: "Registering...",
    de: "Wird registriert...",
    nl: "Bezig met registreren..."
  },
  "Confirm Emergency Triage": {
    en: "Confirm Emergency Triage",
    de: "Notfall-Triage bestätigen",
    nl: "Spoedtriage bevestigen"
  },
  "Please provide both patient name and chief complaint.": {
    en: "Please provide both patient name and chief complaint.",
    de: "Bitte geben Sie sowohl den Patientennamen als auch die Hauptbeschwerde an.",
    nl: "Geef zowel de naam van de patiënt als de hoofdklacht op."
  },
  "Missing details": {
    en: "Missing details",
    de: "Fehlende Angaben",
    nl: "Ontbrekende gegevens"
  },
  "Enter patient name & chief complaint.": {
    en: "Enter patient name & chief complaint.",
    de: "Patientennamen & Hauptbeschwerde eingeben.",
    nl: "Voer patiëntnaam & hoofdklacht in."
  },
  "ER Case Created": {
    en: "ER Case Created",
    de: "Notfallfall erstellt",
    nl: "SEH-dossier aangemaakt"
  },
  "Registration Failed": {
    en: "Registration Failed",
    de: "Registrierung fehlgeschlagen",
    nl: "Registratie mislukt"
  },
  "Triage Changed": {
    en: "Triage Changed",
    de: "Triage geändert",
    nl: "Triage gewijzigd"
  },
  "Transferred to ICU": {
    en: "Transferred to ICU",
    de: "Auf Intensivstation verlegt",
    nl: "Overgeplaatst naar IC"
  },
  "Transfer Failed": {
    en: "Transfer Failed",
    de: "Verlegung fehlgeschlagen",
    nl: "Overplaatsing mislukt"
  },
  "High": {
    en: "High",
    de: "Hoch",
    nl: "Hoog"
  },
  "Medium": {
    en: "Medium",
    de: "Mittel",
    nl: "Gemiddeld"
  },
  "Low": {
    en: "Low",
    de: "Niedrig",
    nl: "Laag"
  },
  "Critical patient": {
    en: "Critical patient",
    de: "Kritischer Patient",
    nl: "Kritieke patiënt"
  },
  "transferred to ICU successfully.": {
    en: "transferred to ICU successfully.",
    de: "erfolgreich auf die Intensivstation verlegt.",
    nl: "succesvol overgeplaatst naar IC."
  },
  "transferred and admitted to Inpatient Department (IPD) successfully.": {
    en: "transferred and admitted to Inpatient Department (IPD) successfully.",
    de: "erfolgreich auf die stationäre Abteilung (IPD) verlegt und aufgenommen.",
    nl: "succesvol overgeplaatst en opgenomen op de verpleegafdeling (IPD)."
  },
  "Simulated transfer failure: Target ward unit is temporarily unavailable. Please retry or choose an alternate bed.": {
    en: "Simulated transfer failure: Target ward unit is temporarily unavailable. Please retry or choose an alternate bed.",
    de: "Simulierter Verlegungsfehler: Zielstationseinheit ist vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut oder wählen Sie ein anderes Bett.",
    nl: "Gesimuleerde overplaatsingsfout: Doelafdelingseenheid is tijdelijk niet beschikbaar. Probeer opnieuw of kies een ander bed."
  },
  "Unable to complete transfer to": {
    en: "Unable to complete transfer to",
    de: "Verlegung konnte nicht abgeschlossen werden nach",
    nl: "Kan overplaatsing niet voltooien naar"
  },
  "Please ensure emergency record and bed availability are valid.": {
    en: "Please ensure emergency record and bed availability are valid.",
    de: "Bitte stellen Sie sicher, dass Notfallakte und Bettenverfügbarkeit gültig sind.",
    nl: "Zorg ervoor dat het spoeddossier en de bedbeschikbaarheid geldig zijn."
  },
  "Emergency trauma admission registered for": {
    en: "Emergency trauma admission registered for",
    de: "Notfall-Traumaaufnahme registriert für",
    nl: "Spoedtraumaopname geregistreerd voor"
  },
  "priority).": {
    en: "priority).",
    de: "Priorität).",
    nl: "prioriteit)."
  },
  "updated to": {
    en: "updated to",
    de: "aktualisiert auf",
    nl: "bijgewerkt naar"
  },
  "priority.": {
    en: "priority.",
    de: "Priorität.",
    nl: "prioriteit."
  },
  "Failed to create ER record.": {
    en: "Failed to create ER record.",
    de: "Notfallakte konnte nicht erstellt werden.",
    nl: "SEH-dossier kon niet worden aangemaakt."
  },
  "Transfer operation failed. Please check inputs and retry.": {
    en: "Transfer operation failed. Please check inputs and retry.",
    de: "Verlegungsvorgang fehlgeschlagen. Bitte Eingaben prüfen und wiederholen.",
    nl: "Overplaatsing mislukt. Controleer invoer en probeer opnieuw."
  },
  "Unable to complete transfer. Please retry.": {
    en: "Unable to complete transfer. Please retry.",
    de: "Verlegung konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
    nl: "Kan overplaatsing niet voltooien. Probeer opnieuw."
  },
  // Staff HR Module
  "Hospital Staff & Human Resources": {
    en: "Hospital Staff & Human Resources",
    de: "Krankenhauspersonal & Personalwesen",
    nl: "Ziekenhuispersoneel & Personeelszaken"
  },
  "Real PostgreSQL authoritative staff accounts, clinical faculty, nursing officers, and operational personnel.": {
    en: "Real PostgreSQL authoritative staff accounts, clinical faculty, nursing officers, and operational personnel.",
    de: "Echte verbindliche PostgreSQL-Mitarbeiterkonten, klinisches Lehrpersonal, Pflegeleitung und Betriebspersonal.",
    nl: "Echte gezaghebbende PostgreSQL-personeelsaccounts, klinische staf, verpleegkundigen en operationeel personeel."
  },
  "Refresh Staff Records": {
    en: "Refresh Staff Records",
    de: "Personalakten aktualisieren",
    nl: "Personeelsdossiers vernieuwen"
  },
  "Register Staff Member": {
    en: "Register Staff Member",
    de: "Mitarbeiter registrieren",
    nl: "Personeelslid registreren"
  },
  "Authoritative Workforce": {
    en: "Authoritative Workforce",
    de: "Verbindliche Belegschaft",
    nl: "Gezaghebbend personeelsbestand"
  },
  "Personnel": {
    en: "Personnel",
    de: "Personal",
    nl: "Personeel"
  },
  "PostgreSQL active records": {
    en: "PostgreSQL active records",
    de: "Aktive Datensätze in PostgreSQL",
    nl: "Actieve records in PostgreSQL"
  },
  "Active Accounts": {
    en: "Active Accounts",
    de: "Aktive Konten",
    nl: "Actieve accounts"
  },
  "Authorized to login": {
    en: "Authorized to login",
    de: "Zur Anmeldung berechtigt",
    nl: "Geautoriseerd om in te loggen"
  },
  "Inactive / Suspended": {
    en: "Inactive / Suspended",
    de: "Inaktiv / Gesperrt",
    nl: "Inactief / Geschorst"
  },
  "Access suspended in DB": {
    en: "Access suspended in DB",
    de: "Zugriff in Datenbank ausgesetzt",
    nl: "Toegang opgeschort in DB"
  },
  "Clinical Departments": {
    en: "Clinical Departments",
    de: "Klinische Abteilungen",
    nl: "Klinische afdelingen"
  },
  "Wards & Clinics": {
    en: "Wards & Clinics",
    de: "Stationen & Kliniken",
    nl: "Afdelingen & Klinieken"
  },
  "Assigned service units": {
    en: "Assigned service units",
    de: "Zugewiesene Serviceeinheiten",
    nl: "Toegewezen diensteenheden"
  },
  "Retry": {
    en: "Retry",
    de: "Wiederholen",
    nl: "Opnieuw proberen"
  },
  "Search by name, email, department...": {
    en: "Search by name, email, department...",
    de: "Nach Name, E-Mail, Abteilung suchen...",
    nl: "Zoek op naam, e-mail, afdeling..."
  },
  "All Roles": {
    en: "All Roles",
    de: "Alle Rollen",
    nl: "Alle rollen"
  },
  "All Departments": {
    en: "All Departments",
    de: "Alle Abteilungen",
    nl: "Alle afdelingen"
  },
  "Staff Member": {
    en: "Staff Member",
    de: "Mitarbeiter",
    nl: "Personeelslid"
  },
  "Role & Department": {
    en: "Role & Department",
    de: "Rolle & Abteilung",
    nl: "Rol & Afdeling"
  },
  "Contact Details": {
    en: "Contact Details",
    de: "Kontaktdaten",
    nl: "Contactgegevens"
  },
  "Registration": {
    en: "Registration",
    de: "Registrierung",
    nl: "Registratie"
  },
  "Loading real staff records from PostgreSQL...": {
    en: "Loading real staff records from PostgreSQL...",
    de: "Lade echte Personalakten aus PostgreSQL...",
    nl: "Echte personeelsdossiers laden uit PostgreSQL..."
  },
  "No staff members found": {
    en: "No staff members found",
    de: "Keine Mitarbeiter gefunden",
    nl: "Geen personeelsleden gevonden"
  },
  "Try adjusting your search criteria or filters.": {
    en: "Try adjusting your search criteria or filters.",
    de: "Versuchen Sie, Ihre Suchkriterien oder Filter anzupassen.",
    nl: "Pas uw zoekcriteria of filters aan."
  },
  "No staff accounts exist in this facility scope.": {
    en: "No staff accounts exist in this facility scope.",
    de: "In diesem Einrichtungsbereich existieren keine Mitarbeiterkonten.",
    nl: "Er bestaan geen personeelsaccounts binnen deze faciliteit."
  },
  "Clinical / Administrative": {
    en: "Clinical / Administrative",
    de: "Klinisch / Administrativ",
    nl: "Klinisch / Administratief"
  },
  "View Staff Details": {
    en: "View Staff Details",
    de: "Mitarbeiterdetails anzeigen",
    nl: "Personeelsdetails bekijken"
  },
  "Edit Staff Member": {
    en: "Edit Staff Member",
    de: "Mitarbeiter bearbeiten",
    nl: "Personeelslid bewerken"
  },
  "Deactivate Staff Account": {
    en: "Deactivate Staff Account",
    de: "Mitarbeiterkonto deaktivieren",
    nl: "Personeelsaccount deactiveren"
  },
  "Activate Staff Account": {
    en: "Activate Staff Account",
    de: "Mitarbeiterkonto aktivieren",
    nl: "Personeelsaccount activeren"
  },
  "Deactivate": {
    en: "Deactivate",
    de: "Deaktivieren",
    nl: "Deactiveren"
  },
  "Activate": {
    en: "Activate",
    de: "Aktivieren",
    nl: "Activeren"
  },
  "Cannot modify own active status": {
    en: "Cannot modify own active status",
    de: "Eigenen aktiven Status kann nicht geändert werden",
    nl: "Kan eigen actieve status niet wijzigen"
  },
  "PostgreSQL authoritative staff account provisioning.": {
    en: "PostgreSQL authoritative staff account provisioning.",
    de: "Bereitstellung autoritativer PostgreSQL-Mitarbeiterkonten.",
    nl: "Gezaghebbende PostgreSQL-personeelsaccountinrichting."
  },
  "Full Name *": {
    en: "Full Name *",
    de: "Vollständiger Name *",
    nl: "Volledige naam *"
  },
  "System Staff Role *": {
    en: "System Staff Role *",
    de: "System-Mitarbeiterrolle *",
    nl: "Systeempersoneelsrol *"
  },
  "Assign Hospital Facility *": {
    en: "Assign Hospital Facility *",
    de: "Krankenhauseinrichtung zuweisen *",
    nl: "Ziekenhuisfaciliteit toewijzen *"
  },
  "Institutional Email *": {
    en: "Institutional Email *",
    de: "Institutionelle E-Mail *",
    nl: "Institutionele e-mail *"
  },
  "Contact Phone": {
    en: "Contact Phone",
    de: "Kontakttelefon",
    nl: "Contacttelefoon"
  },
  "Account Password * (Minimum 8 Characters)": {
    en: "Account Password * (Minimum 8 Characters)",
    de: "Kontopasswort * (Mindestens 8 Zeichen)",
    nl: "Accountwachtwoord * (Minimaal 8 tekens)"
  },
  "Set institutional account password": {
    en: "Set institutional account password",
    de: "Institutionelles Kontopasswort festlegen",
    nl: "Institutioneel accountwachtwoord instellen"
  },
  "Stored securely in PostgreSQL using bcrypt (10 rounds). Plaintext passwords are never saved.": {
    en: "Stored securely in PostgreSQL using bcrypt (10 rounds). Plaintext passwords are never saved.",
    de: "Sicher in PostgreSQL mit bcrypt (10 Runden) gespeichert. Klartext-Passwörter werden niemals gespeichert.",
    nl: "Veilig opgeslagen in PostgreSQL met bcrypt (10 rondes). Wachtwoorden in platte tekst worden nooit opgeslagen."
  },
  "Save & Provision": {
    en: "Save & Provision",
    de: "Speichern & Bereitstellen",
    nl: "Opslaan & Inrichten"
  },
  "Edit Staff Account": {
    en: "Edit Staff Account",
    de: "Mitarbeiterkonto bearbeiten",
    nl: "Personeelsaccount bewerken"
  },
  "Staff Name *": {
    en: "Staff Name *",
    de: "Mitarbeitername *",
    nl: "Naam personeelslid *"
  },
  "Account Status": {
    en: "Account Status",
    de: "Kontostatus",
    nl: "Accountstatus"
  },
  "Reset Password / Temporary Password (Optional)": {
    en: "Reset Password / Temporary Password (Optional)",
    de: "Passwort zurücksetzen / Temporäres Passwort (Optional)",
    nl: "Wachtwoord resetten / Tijdelijk wachtwoord (Optioneel)"
  },
  "Leave blank to preserve current password": {
    en: "Leave blank to preserve current password",
    de: "Leer lassen, um das aktuelle Passwort beizubehalten",
    nl: "Leeg laten om huidig wachtwoord te behouden"
  },
  "If set, bcrypt re-hashes the new password and immediately updates PostgreSQL.": {
    en: "If set, bcrypt re-hashes the new password and immediately updates PostgreSQL.",
    de: "Wenn festgelegt, hasht bcrypt das neue Passwort neu und aktualisiert PostgreSQL sofort.",
    nl: "Indien ingesteld, hasht bcrypt het nieuwe wachtwoord opnieuw en werkt PostgreSQL direct bij."
  },
  "Save Changes": {
    en: "Save Changes",
    de: "Änderungen speichern",
    nl: "Wijzigingen opslaan"
  },
  "Institutional Email": {
    en: "Institutional Email",
    de: "Institutionelle E-Mail",
    nl: "Institutionele e-mail"
  },
  "Facility / Hospital ID": {
    en: "Facility / Hospital ID",
    de: "Einrichtungs- / Krankenhaus-ID",
    nl: "Faciliteit / Ziekenhuis-ID"
  },
  "Default Facility": {
    en: "Default Facility",
    de: "Standardeinrichtung",
    nl: "Standaardfaciliteit"
  },
  "Custom Staff Code": {
    en: "Custom Staff Code",
    de: "Benutzerdefinierter Mitarbeitercode",
    nl: "Aangepaste personeelscode"
  },
  "Account Provisioned": {
    en: "Account Provisioned",
    de: "Konto bereitgestellt",
    nl: "Account ingericht"
  },
  "Last Profile Update": {
    en: "Last Profile Update",
    de: "Letzte Profilaktualisierung",
    nl: "Laatste profielupdate"
  },
  "PostgreSQL Security Guardrails:": {
    en: "PostgreSQL Security Guardrails:",
    de: "PostgreSQL-Sicherheitsleitplanken:",
    nl: "PostgreSQL-beveiligingsrichtlijnen:"
  },
  "Password hashes are hashed using 10 rounds of bcrypt. Passwords and hashes are strictly zero-exposure and never transmitted to the client.": {
    en: "Password hashes are hashed using 10 rounds of bcrypt. Passwords and hashes are strictly zero-exposure and never transmitted to the client.",
    de: "Passwort-Hashes werden mit 10 Runden bcrypt berechnet. Passwörter und Hashes sind strikt geschützt und werden niemals an den Client übertragen.",
    nl: "Wachtwoordhashes worden gehasht met 10 rondes van bcrypt. Wachtwoorden en hashes zijn strikt vertrouwelijk en worden nooit naar de client verzonden."
  },
  "Failed to Load Staff": {
    en: "Failed to Load Staff",
    de: "Laden der Mitarbeiter fehlgeschlagen",
    nl: "Laden van personeel mislukt"
  },
  "Full name, email address, and account password are required.": {
    en: "Full name, email address, and account password are required.",
    de: "Vollständiger Name, E-Mail-Adresse und Kontopasswort sind erforderlich.",
    nl: "Volledige naam, e-mailadres en accountwachtwoord zijn verplicht."
  },
  "Account password must be at least 8 characters long.": {
    en: "Account password must be at least 8 characters long.",
    de: "Das Kontopasswort muss mindestens 8 Zeichen lang sein.",
    nl: "Accountwachtwoord moet minimaal 8 tekens lang zijn."
  },
  "Staff Account Created": {
    en: "Staff Account Created",
    de: "Mitarbeiterkonto erstellt",
    nl: "Personeelsaccount aangemaakt"
  },
  "Creation Failed": {
    en: "Creation Failed",
    de: "Erstellung fehlgeschlagen",
    nl: "Aanmaken mislukt"
  },
  "Staff name cannot be empty.": {
    en: "Staff name cannot be empty.",
    de: "Der Mitarbeitername darf nicht leer sein.",
    nl: "Naam personeelslid mag niet leeg zijn."
  },
  "New password must be at least 8 characters long.": {
    en: "New password must be at least 8 characters long.",
    de: "Das neue Passwort muss mindestens 8 Zeichen lang sein.",
    nl: "Nieuw wachtwoord moet minimaal 8 tekens lang zijn."
  },
  "Staff Profile Updated": {
    en: "Staff Profile Updated",
    de: "Mitarbeiterprofil aktualisiert",
    nl: "Personeelsprofiel bijgewerkt"
  },
  "Update Failed": {
    en: "Update Failed",
    de: "Aktualisierung fehlgeschlagen",
    nl: "Bijwerken mislukt"
  },
  "Action Restricted": {
    en: "Action Restricted",
    de: "Aktion eingeschränkt",
    nl: "Actie beperkt"
  },
  "Administrators cannot deactivate their own active account.": {
    en: "Administrators cannot deactivate their own active account.",
    de: "Administratoren können ihr eigenes aktives Konto nicht deaktivieren.",
    nl: "Beheerders kunnen hun eigen actieve account niet deactiveren."
  },
  "Account Status Updated": {
    en: "Account Status Updated",
    de: "Kontostatus aktualisiert",
    nl: "Accountstatus bijgewerkt"
  },
  "Status Update Failed": {
    en: "Status Update Failed",
    de: "Statusaktualisierung fehlgeschlagen",
    nl: "Statusupdate mislukt"
  },
  "is now": {
    en: "is now",
    de: "ist jetzt",
    nl: "is nu"
  },
  "Registered": {
    en: "Registered",
    de: "Registriert",
    nl: "Geregistreerd"
  },
  "Updated profile for": {
    en: "Updated profile for",
    de: "Profil aktualisiert für",
    nl: "Profiel bijgewerkt voor"
  }
};

for (const [key, trans] of Object.entries(newPhrases)) {
  en.phrases[key] = trans.en;
  de.phrases[key] = trans.de;
  nl.phrases[key] = trans.nl;
  // Also add as direct top level key for lightning fast lookup
  en[key] = trans.en;
  de[key] = trans.de;
  nl[key] = trans.nl;
}

const moreDoctorPhrases = {
  "Unauthorized Action": {
    "en": "Unauthorized Action",
    "de": "Nicht autorisierte Aktion",
    "nl": "Onbevoegde actie"
  },
  "Only Administrators can update institutional system permissions.": {
    "en": "Only Administrators can update institutional system permissions.",
    "de": "Nur Administratoren können institutionelle Systemberechtigungen aktualisieren.",
    "nl": "Alleen beheerders kunnen institutionele systeemmachtigingen bijwerken."
  },
  "Permissions Saved": {
    "en": "Permissions Saved",
    "de": "Berechtigungen gespeichert",
    "nl": "Machtigingen opgeslagen"
  },
  "Permissions for": {
    "en": "Permissions for",
    "de": "Berechtigungen für",
    "nl": "Machtigingen voor"
  },
  "updated successfully.": {
    "en": "updated successfully.",
    "de": "erfolgreich aktualisiert.",
    "nl": "succesvol bijgewerkt."
  },
  "Permissions Reset": {
    "en": "Permissions Reset",
    "de": "Berechtigungen zurückgesetzt",
    "nl": "Machtigingen gereset"
  },
  "Restored": {
    "en": "Restored",
    "de": "Wiederhergestellt",
    "nl": "Hersteld"
  },
  "permissions to standard defaults.": {
    "en": "permissions to standard defaults.",
    "de": "Berechtigungen auf Standardwerte zurückgesetzt.",
    "nl": "machtigingen naar standaardwaarden hersteld."
  },
  "Edit User / Edit Role & Permission Configuration": {
    "en": "Edit User / Edit Role & Permission Configuration",
    "de": "Benutzer bearbeiten / Rollen- & Berechtigungskonfiguration bearbeiten",
    "nl": "Gebruiker bewerken / Rol- & machtigingsconfiguratie bewerken"
  },
  "Configure authorized hospital modules, granular CRUD actions (View, Create, Edit, Delete, Archive, Approve, Export), and system RBAC controls.": {
    "en": "Configure authorized hospital modules, granular CRUD actions (View, Create, Edit, Delete, Archive, Approve, Export), and system RBAC controls.",
    "de": "Autorisierte Krankenhausmodule, granulare CRUD-Aktionen (Anzeigen, Erstellen, Bearbeiten, Löschen, Archivieren, Genehmigen, Exportieren) und System-RBAC-Steuerungen konfigurieren.",
    "nl": "Configureer geautoriseerde ziekenhuismodules, granulaire CRUD-acties (Bekijken, Aanmaken, Bewerken, Verwijderen, Archiveren, Goedkeuren, Exporteren) en RBAC-systeembediening."
  },
  "Super Admin (Full Access)": {
    "en": "Super Admin (Full Access)",
    "de": "Super-Admin (Vollzugriff)",
    "nl": "Superbeheerder (Volledige toegang)"
  },
  "Hospital Admin (Full Access)": {
    "en": "Hospital Admin (Full Access)",
    "de": "Krankenhaus-Admin (Vollzugriff)",
    "nl": "Ziekenhuisbeheerder (Volledige toegang)"
  },
  "Reset Defaults": {
    "en": "Reset Defaults",
    "de": "Standardwerte wiederherstellen",
    "nl": "Standaardwaarden herstellen"
  },
  "Save Permissions": {
    "en": "Save Permissions",
    "de": "Berechtigungen speichern",
    "nl": "Machtigingen opslaan"
  },
  "Configuring Role:": {
    "en": "Configuring Role:",
    "de": "Rolle wird konfiguriert:",
    "nl": "Rol configureren:"
  },
  "Super Admin: Universal Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.": {
    "en": "Super Admin: Universal Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.",
    "de": "Super-Admin: Universeller Vollzugriff für alle 21 KIS-Module mit vollständigen CRUD-/Aktionsberechtigungen aktiviert.",
    "nl": "Superbeheerder: Universele volledige toegang ingeschakeld voor alle 21 ZIS-modules met volledige CRUD-/actiemachtigingen."
  },
  "Hospital Admin: Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.": {
    "en": "Hospital Admin: Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.",
    "de": "Krankenhaus-Admin: Vollzugriff für alle 21 KIS-Module mit vollständigen CRUD-/Aktionsberechtigungen aktiviert.",
    "nl": "Ziekenhuisbeheerder: Volledige toegang ingeschakeld voor alle 21 ZIS-modules met volledige CRUD-/actiemachtigingen."
  },
  "Doctor Role: Clinical care workstation permissions (unchanged institutional doctor policy).": {
    "en": "Doctor Role: Clinical care workstation permissions (unchanged institutional doctor policy).",
    "de": "Arzt-Rolle: Arbeitsplatzberechtigungen für die klinische Versorgung (unveränderte institutionelle Arztrichtlinie).",
    "nl": "Artsrol: Werkplekmachtigingen voor klinische zorg (ongewijzigd institutioneel artsbeleid)."
  },
  "Account:": {
    "en": "Account:",
    "de": "Konto:",
    "nl": "Account:"
  },
  "Module Permission Checklist View (☑)": {
    "en": "Module Permission Checklist View (☑)",
    "de": "Modulberechtigungs-Checklistenansicht (☑)",
    "nl": "Checklistweergave modulemachtigingen (☑)"
  },
  "Detailed CRUD Privileges Table": {
    "en": "Detailed CRUD Privileges Table",
    "de": "Detaillierte CRUD-Berechtigungstabelle",
    "nl": "Gedetailleerde tabel met CRUD-rechten"
  },
  "Permission Matrix (Allowed vs Restricted)": {
    "en": "Permission Matrix (Allowed vs Restricted)",
    "de": "Berechtigungsmatrix (Erlaubt vs. Eingeschränkt)",
    "nl": "Machtigingsmatrix (Toegestaan versus Beperkt)"
  },
  "Doctor Clinical Profile & Availability": {
    "en": "Doctor Clinical Profile & Availability",
    "de": "Klinisches Profil & Verfügbarkeit des Arztes",
    "nl": "Klinisch profiel & beschikbaarheid van arts"
  },
  "Granular Permissions Table": {
    "en": "Granular Permissions Table",
    "de": "Granulare Berechtigungstabelle",
    "nl": "Granulaire machtigingstabel"
  },
  "Hospital Modules": {
    "en": "Hospital Modules",
    "de": "Krankenhausmodule",
    "nl": "Ziekenhuismodules"
  },
  "Explicit View, Create, Edit, Delete, Archive, Approve, and Export permission controls.": {
    "en": "Explicit View, Create, Edit, Delete, Archive, Approve, and Export permission controls.",
    "de": "Explizite Berechtigungssteuerungen für Anzeigen, Erstellen, Bearbeiten, Löschen, Archivieren, Genehmigen und Exportieren.",
    "nl": "Expliciete machtigingsbedieningen voor Bekijken, Aanmaken, Bewerken, Verwijderen, Archiveren, Goedkeuren en Exporteren."
  },
  "Full Access: All Permissions Active": {
    "en": "Full Access: All Permissions Active",
    "de": "Vollzugriff: Alle Berechtigungen aktiv",
    "nl": "Volledige toegang: Alle machtigingen actief"
  },
  "Doctor Role Policy": {
    "en": "Doctor Role Policy",
    "de": "Arzt-Rollenrichtlinie",
    "nl": "Beleid artsrol"
  },
  "Module": {
    "en": "Module",
    "de": "Modul",
    "nl": "Module"
  },
  "Access Level": {
    "en": "Access Level",
    "de": "Zugriffsstufe",
    "nl": "Toegangsniveau"
  },
  "View": {
    "en": "View",
    "de": "Anzeigen",
    "nl": "Bekijken"
  },
  "Create": {
    "en": "Create",
    "de": "Erstellen",
    "nl": "Aanmaken"
  },
  "Edit": {
    "en": "Edit",
    "de": "Bearbeiten",
    "nl": "Bewerken"
  },
  "Delete": {
    "en": "Delete",
    "de": "Löschen",
    "nl": "Verwijderen"
  },
  "Archive": {
    "en": "Archive",
    "de": "Archivieren",
    "nl": "Archiveren"
  },
  "Approve": {
    "en": "Approve",
    "de": "Genehmigen",
    "nl": "Goedkeuren"
  },
  "Export": {
    "en": "Export",
    "de": "Exportieren",
    "nl": "Exporteren"
  },
  "Full Access": {
    "en": "Full Access",
    "de": "Vollzugriff",
    "nl": "Volledige toegang"
  },
  "No Access": {
    "en": "No Access",
    "de": "Kein Zugriff",
    "nl": "Geen toegang"
  },
  "View Only": {
    "en": "View Only",
    "de": "Nur anzeigen",
    "nl": "Alleen bekijken"
  },
  "Module Permission Action Checklist": {
    "en": "Module Permission Action Checklist",
    "de": "Aktions-Checkliste für Modulberechtigungen",
    "nl": "Actiechecklist voor modulemachtigingen"
  },
  "Action-level controls: View, Create, Edit, Delete, Archive, Approve, Export.": {
    "en": "Action-level controls: View, Create, Edit, Delete, Archive, Approve, Export.",
    "de": "Steuerungen auf Aktionsebene: Anzeigen, Erstellen, Bearbeiten, Löschen, Archivieren, Genehmigen, Exportieren.",
    "nl": "Bediening op actieniveau: Bekijken, Aanmaken, Bewerken, Verwijderen, Archiveren, Goedkeuren, Exporteren."
  },
  "Role:": {
    "en": "Role:",
    "de": "Rolle:",
    "nl": "Rol:"
  },
  "Allowed Modules": {
    "en": "Allowed Modules",
    "de": "Erlaubte Module",
    "nl": "Toegestane modules"
  },
  "Unrestricted Full Access across all healthcare modules": {
    "en": "Unrestricted Full Access across all healthcare modules",
    "de": "Uneingeschränkter Vollzugriff auf alle Gesundheitsmodule",
    "nl": "Onbeperkte volledige toegang tot alle zorgmodules"
  },
  "Doctor has authorized workstation access": {
    "en": "Doctor has authorized workstation access",
    "de": "Arzt hat autorisierten Arbeitsplatz-Zugriff",
    "nl": "Arts heeft geautoriseerde werkplektoegang"
  },
  "Restricted Modules": {
    "en": "Restricted Modules",
    "de": "Eingeschränkte Module",
    "nl": "Beperkte modules"
  },
  "None (0 restricted modules for Administrator)": {
    "en": "None (0 restricted modules for Administrator)",
    "de": "Keine (0 eingeschränkte Module für Administrator)",
    "nl": "Geen (0 beperkte modules voor beheerder)"
  },
  "Doctor is strictly blocked • Access Denied": {
    "en": "Doctor is strictly blocked • Access Denied",
    "de": "Arzt ist strikt blockiert • Zugriff verweigert",
    "nl": "Arts is strikt geblokkeerd • Toegang geweigerd"
  },
  "None": {
    "en": "None",
    "de": "Keine",
    "nl": "Geen"
  },
  "Blocked": {
    "en": "Blocked",
    "de": "Blockiert",
    "nl": "Geblokkeerd"
  },
  "Universal Full Access Granted": {
    "en": "Universal Full Access Granted",
    "de": "Universeller Vollzugriff gewährt",
    "nl": "Universele volledige toegang verleend"
  },
  "This role has zero restricted modules. Complete access to all 21 hospital operational and clinical subsystems.": {
    "en": "This role has zero restricted modules. Complete access to all 21 hospital operational and clinical subsystems.",
    "de": "Diese Rolle hat null eingeschränkte Module. Vollständiger Zugriff auf alle 21 betrieblichen und klinischen Teilsysteme des Krankenhauses.",
    "nl": "Deze rol heeft nul beperkte modules. Volledige toegang tot alle 21 operationele en klinische subsystemen van het ziekenhuis."
  },
  "Enforcement Policy": {
    "en": "Enforcement Policy",
    "de": "Durchsetzungsrichtlinie",
    "nl": "Handhavingsbeleid"
  },
  "Hidden from Doctor sidebar. Direct URL triggers Access Denied.": {
    "en": "Hidden from Doctor sidebar. Direct URL triggers Access Denied.",
    "de": "In der Seitenleiste des Arztes ausgeblendet. Direkte URL löst Zugriff verweigert aus.",
    "nl": "Verborgen in de zijbalk van arts. Directe URL activeert Toegang geweigerd."
  },
  "Doctor Profile & Hospital Credentials": {
    "en": "Doctor Profile & Hospital Credentials",
    "de": "Arztprofil & Krankenhaus-Zugangsdaten",
    "nl": "Artsprofiel & ziekenhuisreferenties"
  },
  "Doctor Full Name": {
    "en": "Doctor Full Name",
    "de": "Vollständiger Name des Arztes",
    "nl": "Volledige naam van arts"
  },
  "Specialization": {
    "en": "Specialization",
    "de": "Spezialisierung",
    "nl": "Specialisatie"
  },
  "Consultation Fee ($)": {
    "en": "Consultation Fee ($)",
    "de": "Beratungsgebühr ($)",
    "nl": "Consultatietarief ($)"
  },
  "Clinic Cabin / Room": {
    "en": "Clinic Cabin / Room",
    "de": "Praxiskabine / Zimmer",
    "nl": "Spreekkamer / Kamer"
  },
  "Duty Availability": {
    "en": "Duty Availability",
    "de": "Dienstverfügbarkeit",
    "nl": "Dienstbeschikbaarheid"
  },
  "Available (On-Duty)": {
    "en": "Available (On-Duty)",
    "de": "Verfügbar (im Dienst)",
    "nl": "Beschikbaar (in dienst)"
  },
  "Off-Duty / Unavailable": {
    "en": "Off-Duty / Unavailable",
    "de": "Außer Dienst / Nicht verfügbar",
    "nl": "Buiten dienst / Niet beschikbaar"
  },
  "Title / Designation": {
    "en": "Title / Designation",
    "de": "Titel / Bezeichnung",
    "nl": "Titel / Aanduiding"
  },
  "Qualifications": {
    "en": "Qualifications",
    "de": "Qualifikationen",
    "nl": "Kwalificaties"
  },
  "Email Address": {
    "en": "Email Address",
    "de": "E-Mail-Adresse",
    "nl": "E-mailadres"
  },
  "Phone Number": {
    "en": "Phone Number",
    "de": "Telefonnummer",
    "nl": "Telefoonnummer"
  },
  "Working Hours": {
    "en": "Working Hours",
    "de": "Arbeitszeiten",
    "nl": "Werktijden"
  },
  "Schedule Days": {
    "en": "Schedule Days",
    "de": "Diensttage",
    "nl": "Roosterdagen"
  },
  "OPD Timings": {
    "en": "OPD Timings",
    "de": "Ambulanzzeiten",
    "nl": "Polikliniek tijden"
  },
  "OPD Days": {
    "en": "OPD Days",
    "de": "Ambulanztage",
    "nl": "Polikliniek dagen"
  },
  "Booking Blocked Flag": {
    "en": "Booking Blocked Flag",
    "de": "Buchungsblockierungs-Flag",
    "nl": "Boekingsblokkering-markering"
  },
  "No (Active for Appointments)": {
    "en": "No (Active for Appointments)",
    "de": "Nein (Aktiv für Termine)",
    "nl": "Nee (Actief voor afspraken)"
  },
  "Yes (Blocked from Bookings)": {
    "en": "Yes (Blocked from Bookings)",
    "de": "Ja (Für Buchungen blockiert)",
    "nl": "Ja (Geblokkeerd voor boekingen)"
  },
  "Block Reason / Notes": {
    "en": "Block Reason / Notes",
    "de": "Sperrgrund / Notizen",
    "nl": "Blokkeerreden / Notities"
  },
  "Doctors & Medical Faculty Roster": {
    "en": "Doctors & Medical Faculty Roster",
    "de": "Ärzte- & Dozentenverzeichnis",
    "nl": "Artsen- & medische faculteitslijst"
  },
  "Manage senior consultants, OPD clinic schedules, room allocations, live availability, and full 21 clinical attributes.": {
    "en": "Manage senior consultants, OPD clinic schedules, room allocations, live availability, and full 21 clinical attributes.",
    "de": "Leitende Berater, Ambulanzpläne, Raumzuweisungen, Live-Verfügbarkeit und alle 21 klinischen Attribute verwalten.",
    "nl": "Beheer medisch specialisten, polikliniekroosters, kamertoewijzingen, live beschikbaarheid en alle 21 klinische attributen."
  },
  "Doctors On Duty": {
    "en": "Doctors On Duty",
    "de": "Ärzte im Dienst",
    "nl": "Artsen in dienst"
  },
  "Add Doctor": {
    "en": "Add Doctor",
    "de": "Arzt hinzufügen",
    "nl": "Arts toevoegen"
  },
  "Search doctors by name, specialty, ID, or department...": {
    "en": "Search doctors by name, specialty, ID, or department...",
    "de": "Ärzte nach Name, Fachgebiet, ID oder Abteilung suchen...",
    "nl": "Zoek artsen op naam, specialisme, ID of afdeling..."
  },
  "Grid Cards View": {
    "en": "Grid Cards View",
    "de": "Kartenansicht",
    "nl": "Rasterweergave"
  },
  "Table Roster View": {
    "en": "Table Roster View",
    "de": "Tabellenansicht",
    "nl": "Tabelweergave"
  },
  "doctors found": {
    "en": "doctors found",
    "de": "Ärzte gefunden",
    "nl": "artsen gevonden"
  },
  "Doctor ID": {
    "en": "Doctor ID",
    "de": "Arzt-ID",
    "nl": "Arts-ID"
  },
  "Unique clinical staff system identifier": {
    "en": "Unique clinical staff system identifier",
    "de": "Eindeutige Kennung des klinischen Personals",
    "nl": "Unieke identificatie van medisch personeel"
  },
  "Full legal and clinical practitioner name": {
    "en": "Full legal and clinical practitioner name",
    "de": "Vollständiger rechtlicher und klinischer Name des Arztes",
    "nl": "Volledige wettelijke en klinische naam van behandelaar"
  },
  "Professional appointment or chief status": {
    "en": "Professional appointment or chief status",
    "de": "Berufliche Ernennung oder Chefarztstatus",
    "nl": "Professionele aanstelling of hoofdstatus"
  },
  "Primary medical / surgical specialty": {
    "en": "Primary medical / surgical specialty",
    "de": "Medizinisches / chirurgisches Hauptfachgebiet",
    "nl": "Primair medisch / chirurgisch specialisme"
  },
  "Medical degrees, fellowships, and licenses": {
    "en": "Medical degrees, fellowships, and licenses",
    "de": "Medizinische Abschlüsse, Stipendien und Lizenzen",
    "nl": "Medische graden, beurzen en licenties"
  },
  "Assigned clinical hospital department": {
    "en": "Assigned clinical hospital department",
    "de": "Zugewiesene klinische Krankenhausabteilung",
    "nl": "Toegewezen klinische ziekenhuisafdeling"
  },
  "Experience (Years)": {
    "en": "Experience (Years)",
    "de": "Erfahrung (Jahre)",
    "nl": "Ervaring (jaren)"
  },
  "Post-qualification clinical experience": {
    "en": "Post-qualification clinical experience",
    "de": "Klinische Erfahrung nach der Qualifikation",
    "nl": "Klinische ervaring na kwalificatie"
  },
  "Standard outpatient consultation tariff": {
    "en": "Standard outpatient consultation tariff",
    "de": "Standardtarif für ambulante Konsultationen",
    "nl": "Standaardtarief voor poliklinisch consult"
  },
  "Hospital institutional email address": {
    "en": "Hospital institutional email address",
    "de": "Institutionelle E-Mail-Adresse des Krankenhauses",
    "nl": "Institutioneel e-mailadres van ziekenhuis"
  },
  "Direct cabin or on-call telephone number": {
    "en": "Direct cabin or on-call telephone number",
    "de": "Direkt- oder Bereitschaftstelefonnummer",
    "nl": "Direct telefoonnummer van spreekkamer of bereikbaarheidsdienst"
  },
  "Room / Clinic Cabin": {
    "en": "Room / Clinic Cabin",
    "de": "Zimmer / Praxiskabine",
    "nl": "Kamer / Spreekkamer"
  },
  "Assigned outpatient examination room": {
    "en": "Assigned outpatient examination room",
    "de": "Zugewiesener ambulanter Untersuchungsraum",
    "nl": "Toegewezen poliklinische onderzoekskamer"
  },
  "Duty Availability Status": {
    "en": "Duty Availability Status",
    "de": "Status der Dienstverfügbarkeit",
    "nl": "Status dienstbeschikbaarheid"
  },
  "Live roster availability for consultations": {
    "en": "Live roster availability for consultations",
    "de": "Live-Dienstplanverfügbarkeit für Konsultationen",
    "nl": "Live roosterbeschikbaarheid voor consulten"
  },
  "Regular hospital duty and shift timings": {
    "en": "Regular hospital duty and shift timings",
    "de": "Reguläre Dienst- und Schichtzeiten im Krankenhaus",
    "nl": "Reguliere dienst- en ploegtijden van het ziekenhuis"
  },
  "Schedule / Working Days": {
    "en": "Schedule / Working Days",
    "de": "Dienst- / Arbeitstage",
    "nl": "Rooster- / Werkdagen"
  },
  "Scheduled clinical consultation days": {
    "en": "Scheduled clinical consultation days",
    "de": "Geplante klinische Konsultationstage",
    "nl": "Geplande klinische consultatiedagen"
  },
  "Outpatient clinic designated hours": {
    "en": "Outpatient clinic designated hours",
    "de": "Festgelegte Sprechzeiten der Ambulanz",
    "nl": "Aangewezen uren voor polikliniek"
  },
  "Specific days dedicated to OPD clinics": {
    "en": "Specific days dedicated to OPD clinics",
    "de": "Spezifische Tage für die Ambulanz",
    "nl": "Specifieke dagen voor polikliniek"
  },
  "Avatar / Profile Photo": {
    "en": "Avatar / Profile Photo",
    "de": "Avatar / Profilfoto",
    "nl": "Avatar / Profielfoto"
  },
  "Practitioner photo avatar URL or asset": {
    "en": "Practitioner photo avatar URL or asset",
    "de": "Foto-URL oder Asset des Arztes",
    "nl": "Foto-URL of asset van behandelaar"
  },
  "Doctor Rating": {
    "en": "Doctor Rating",
    "de": "Arztbewertung",
    "nl": "Artsbeoordeling"
  },
  "Average patient feedback score (out of 5.0)": {
    "en": "Average patient feedback score (out of 5.0)",
    "de": "Durchschnittliche Patientenbewertung (von 5,0)",
    "nl": "Gemiddelde patiëntfeedbackscore (van 5,0)"
  },
  "Total Consultations": {
    "en": "Total Consultations",
    "de": "Konsultationen insgesamt",
    "nl": "Totaal consulten"
  },
  "Cumulative hospital patient visits conducted": {
    "en": "Cumulative hospital patient visits conducted",
    "de": "Kumulative Patientenbesuche im Krankenhaus",
    "nl": "Cumulatieve ziekenhuisbezoeken van patiënten"
  },
  "Booking / Account Blocked": {
    "en": "Booking / Account Blocked",
    "de": "Buchung / Konto blockiert",
    "nl": "Boeking / Account geblokkeerd"
  },
  "Administrative flag pausing appointment bookings": {
    "en": "Administrative flag pausing appointment bookings",
    "de": "Administratives Flag zum Pausieren von Terminbuchungen",
    "nl": "Administratieve markering voor pauzeren van afspraken"
  },
  "Administrative notes explaining block or leave status": {
    "en": "Administrative notes explaining block or leave status",
    "de": "Administrative Notizen zur Erklärung des Sperr- oder Urlaubsstatus",
    "nl": "Administratieve toelichting over blokkade of verlof"
  },
  "Doctor Registered": {
    "en": "Doctor Registered",
    "de": "Arzt registriert",
    "nl": "Arts geregistreerd"
  },
  "has been added successfully to the database!": {
    "en": "has been added successfully to the database!",
    "de": "wurde erfolgreich zur Datenbank hinzugefügt!",
    "nl": "is succesvol toegevoegd aan de database!"
  },
  "Registration Failed": {
    "en": "Registration Failed",
    "de": "Registrierung fehlgeschlagen",
    "nl": "Registratie mislukt"
  },
  "Failed to add doctor to the database": {
    "en": "Failed to add doctor to the database",
    "de": "Fehler beim Hinzufügen des Arztes zur Datenbank",
    "nl": "Toevoegen van arts aan database mislukt"
  },
  "Doctor Updated": {
    "en": "Doctor Updated",
    "de": "Arzt aktualisiert",
    "nl": "Arts bijgewerkt"
  },
  "records saved successfully to the database!": {
    "en": "records saved successfully to the database!",
    "de": "Datensätze erfolgreich in der Datenbank gespeichert!",
    "nl": "gegevens succesvol opgeslagen in database!"
  },
  "Failed to update doctor record": {
    "en": "Failed to update doctor record",
    "de": "Fehler beim Aktualisieren des Arztdatensatzes",
    "nl": "Bijwerken van artsgegevens mislukt"
  },
  "Doctor Removed": {
    "en": "Doctor Removed",
    "de": "Arzt entfernt",
    "nl": "Arts verwijderd"
  },
  "has been removed from the database.": {
    "en": "has been removed from the database.",
    "de": "wurde aus der Datenbank entfernt.",
    "nl": "is verwijderd uit de database."
  },
  "Delete Failed": {
    "en": "Delete Failed",
    "de": "Löschen fehlgeschlagen",
    "nl": "Verwijderen mislukt"
  },
  "Failed to remove doctor record": {
    "en": "Failed to remove doctor record",
    "de": "Fehler beim Entfernen des Arztdatensatzes",
    "nl": "Verwijderen van artsgegevens mislukt"
  },
  "Doctor full name is required.": {
    "en": "Doctor full name is required.",
    "de": "Der vollständige Name des Arztes ist erforderlich.",
    "nl": "Volledige naam van arts is verplicht."
  },
  "Doctor clinical specialization is required.": {
    "en": "Doctor clinical specialization is required.",
    "de": "Klinische Spezialisierung des Arztes ist erforderlich.",
    "nl": "Klinisch specialisme van arts is verplicht."
  },
  "Doctor full name cannot be empty.": {
    "en": "Doctor full name cannot be empty.",
    "de": "Der vollständige Name des Arztes darf nicht leer sein.",
    "nl": "Volledige naam van arts mag niet leeg zijn."
  },
  "Book Appointment": {
    "en": "Book Appointment",
    "de": "Termin buchen",
    "nl": "Afspraak maken"
  },
  "View Full Profile": {
    "en": "View Full Profile",
    "de": "Vollständiges Profil anzeigen",
    "nl": "Volledig profiel bekijken"
  },
  "Edit Doctor Details": {
    "en": "Edit Doctor Details",
    "de": "Arztdetails bearbeiten",
    "nl": "Artsgegevens bewerken"
  },
  "Remove Doctor": {
    "en": "Remove Doctor",
    "de": "Arzt entfernen",
    "nl": "Arts verwijderen"
  },
  "No doctors found": {
    "en": "No doctors found",
    "de": "Keine Ärzte gefunden",
    "nl": "Geen artsen gevonden"
  },
  "Try adjusting your search query or department filter.": {
    "en": "Try adjusting your search query or department filter.",
    "de": "Versuchen Sie, Ihre Suchanfrage oder den Abteilungsfilter anzupassen.",
    "nl": "Probeer uw zoekopdracht of afdelingsfilter aan te passen."
  },
  "Register New Doctor": {
    "en": "Register New Doctor",
    "de": "Neuen Arzt registrieren",
    "nl": "Nieuwe arts registreren"
  },
  "Add a new clinical practitioner or specialist to the hospital directory.": {
    "en": "Add a new clinical practitioner or specialist to the hospital directory.",
    "de": "Fügen Sie dem Krankenhausverzeichnis einen neuen Arzt oder Spezialisten hinzu.",
    "nl": "Voeg een nieuwe arts of specialist toe aan het ziekenhuisoverzicht."
  },
  "Edit Doctor Record": {
    "en": "Edit Doctor Record",
    "de": "Arztdatensatz bearbeiten",
    "nl": "Artsrecord bewerken"
  },
  "Update clinical faculty attributes, scheduling, tariffs, and duty statuses.": {
    "en": "Update clinical faculty attributes, scheduling, tariffs, and duty statuses.",
    "de": "Attribute der Dozenten, Terminplanung, Tarife und Dienststatus aktualisieren.",
    "nl": "Werk attributen van artsen, planning, tarieven en diensten bij."
  },
  "Doctor Clinical File & Credentials": {
    "en": "Doctor Clinical File & Credentials",
    "de": "Klinische Akte & Zugangsdaten des Arztes",
    "nl": "Klinisch dossier & referenties van arts"
  },
  "Complete 21-attribute clinical faculty profile inspection.": {
    "en": "Complete 21-attribute clinical faculty profile inspection.",
    "de": "Vollständige Prüfung des Dozentenprofils mit 21 Attributen.",
    "nl": "Volledige inspectie van artsprofiel met 21 attributen."
  },
  "Live Availability Status": {
    "en": "Live Availability Status",
    "de": "Live-Verfügbarkeitsstatus",
    "nl": "Live beschikbaarheidsstatus"
  },
  "Available for Consultations": {
    "en": "Available for Consultations",
    "de": "Für Konsultationen verfügbar",
    "nl": "Beschikbaar voor consulten"
  },
  "Unavailable / Off-Duty": {
    "en": "Unavailable / Off-Duty",
    "de": "Nicht verfügbar / Außer Dienst",
    "nl": "Niet beschikbaar / Buiten dienst"
  },
  "Toggle Duty Status": {
    "en": "Toggle Duty Status",
    "de": "Dienststatus umschalten",
    "nl": "Dienststatus wisselen"
  },
  "Clinical Qualifications": {
    "en": "Clinical Qualifications",
    "de": "Klinische Qualifikationen",
    "nl": "Klinische kwalificaties"
  },
  "Assigned Department": {
    "en": "Assigned Department",
    "de": "Zugewiesene Abteilung",
    "nl": "Toegewezen afdeling"
  },
  "Experience": {
    "en": "Experience",
    "de": "Erfahrung",
    "nl": "Ervaring"
  },
  "Years": {
    "en": "Years",
    "de": "Jahre",
    "nl": "Jaar"
  },
  "Consultation Tariff": {
    "en": "Consultation Tariff",
    "de": "Konsultationstarif",
    "nl": "Consultatietarief"
  },
  "Room / Cabin": {
    "en": "Room / Cabin",
    "de": "Zimmer / Kabine",
    "nl": "Kamer / Spreekkamer"
  },
  "OPD Clinic Schedule": {
    "en": "OPD Clinic Schedule",
    "de": "Sprechstundenplan der Ambulanz",
    "nl": "Polikliniekrooster"
  },
  "Cumulative Consultations": {
    "en": "Cumulative Consultations",
    "de": "Kumulative Konsultationen",
    "nl": "Cumulatieve consulten"
  },
  "Average Rating": {
    "en": "Average Rating",
    "de": "Durchschnittliche Bewertung",
    "nl": "Gemiddelde beoordeling"
  },
  "Account Booking Status": {
    "en": "Account Booking Status",
    "de": "Buchungsstatus des Kontos",
    "nl": "Boekingsstatus van account"
  },
  "Active for Booking": {
    "en": "Active for Booking",
    "de": "Aktiv für Buchungen",
    "nl": "Actief voor boeking"
  },
  "Blocked from Booking": {
    "en": "Blocked from Booking",
    "de": "Für Buchungen blockiert",
    "nl": "Geblokkeerd voor boeking"
  },
  "Consultant Specialist": {
    "en": "Consultant Specialist",
    "de": "Facharzt",
    "nl": "Medisch specialist"
  },
  "Senior Consultant": {
    "en": "Senior Consultant",
    "de": "Leitender Facharzt",
    "nl": "Senior specialist"
  }
};
for (const [key, trans] of Object.entries(moreDoctorPhrases)) {
  en.phrases[key] = trans.en;
  de.phrases[key] = trans.de;
  nl.phrases[key] = trans.nl;
  en[key] = trans.en;
  de[key] = trans.de;
  nl[key] = trans.nl;
}

const extraDoctorFields = {
  "Full Doctor Details": {
    "en": "Full Doctor Details",
    "de": "Vollständige Arztdetails",
    "nl": "Volledige artsdetails"
  },
  "Comprehensive clinical credentials, schedule, room allocation, and verified institutional record.": {
    "en": "Comprehensive clinical credentials, schedule, room allocation, and verified institutional record.",
    "de": "Umfassende klinische Nachweise, Zeitplan, Raumzuweisung und verifizierter Datensatz.",
    "nl": "Uitgebreide klinische referenties, rooster, kamertoewijzing en geverifieerd dossier."
  },
  "Duty Status:": {
    "en": "Duty Status:",
    "de": "Dienststatus:",
    "nl": "Dienststatus:"
  },
  "Duty Status": {
    "en": "Duty Status",
    "de": "Dienststatus",
    "nl": "Dienststatus"
  },
  "Appointments:": {
    "en": "Appointments:",
    "de": "Termine:",
    "nl": "Afspraken:"
  },
  "Appointments: Blocked": {
    "en": "Appointments: Blocked",
    "de": "Termine: Blockiert",
    "nl": "Afspraken: Geblokkeerd"
  },
  "Appointments: Active & Booking": {
    "en": "Appointments: Active & Booking",
    "de": "Termine: Aktiv & Buchung möglich",
    "nl": "Afspraken: Actief & Boeken mogelijk"
  },
  "Rating": {
    "en": "Rating",
    "de": "Bewertung",
    "nl": "Beoordeling"
  },
  "Total Consults:": {
    "en": "Total Consults:",
    "de": "Konsultationen gesamt:",
    "nl": "Totaal consulten:"
  },
  "All 21 Clinical Attributes & Faculty Properties": {
    "en": "All 21 Clinical Attributes & Faculty Properties",
    "de": "Alle 21 klinischen Attribute & Dozenteneigenschaften",
    "nl": "Alle 21 klinische attributen & faculteitseigenschappen"
  },
  "21 / 21 Fields Loaded": {
    "en": "21 / 21 Fields Loaded",
    "de": "21 / 21 Felder geladen",
    "nl": "21 / 21 velden geladen"
  },
  "1. Doctor ID": {
    "en": "1. Doctor ID",
    "de": "1. Arzt-ID",
    "nl": "1. Arts-ID"
  },
  "2. Full Name": {
    "en": "2. Full Name",
    "de": "2. Vollständiger Name",
    "nl": "2. Volledige naam"
  },
  "3. Title / Designation": {
    "en": "3. Title / Designation",
    "de": "3. Titel / Bezeichnung",
    "nl": "3. Titel / Aanduiding"
  },
  "4. Specialization": {
    "en": "4. Specialization",
    "de": "4. Spezialisierung",
    "nl": "4. Specialisatie"
  },
  "5. Qualifications": {
    "en": "5. Qualifications",
    "de": "5. Qualifikationen",
    "nl": "5. Kwalificaties"
  },
  "6. Department": {
    "en": "6. Department",
    "de": "6. Abteilung",
    "nl": "6. Afdeling"
  },
  "7. Experience (Years)": {
    "en": "7. Experience (Years)",
    "de": "7. Erfahrung (Jahre)",
    "nl": "7. Ervaring (jaren)"
  },
  "8. Consultation Fee ($)": {
    "en": "8. Consultation Fee ($)",
    "de": "8. Beratungsgebühr ($)",
    "nl": "8. Consultatietarief ($)"
  },
  "9. Email Address": {
    "en": "9. Email Address",
    "de": "9. E-Mail-Adresse",
    "nl": "9. E-mailadres"
  },
  "10. Phone Number": {
    "en": "10. Phone Number",
    "de": "10. Telefonnummer",
    "nl": "10. Telefoonnummer"
  },
  "11. Clinic Room / Cabin": {
    "en": "11. Clinic Room / Cabin",
    "de": "11. Praxiskabine / Zimmer",
    "nl": "11. Spreekkamer / Kamer"
  },
  "12. Duty Availability": {
    "en": "12. Duty Availability",
    "de": "12. Dienstverfügbarkeit",
    "nl": "12. Dienstbeschikbaarheid"
  },
  "13. Working Hours": {
    "en": "13. Working Hours",
    "de": "13. Arbeitszeiten",
    "nl": "13. Werktijden"
  },
  "14. Schedule / Working Days": {
    "en": "14. Schedule / Working Days",
    "de": "14. Dienst- / Arbeitstage",
    "nl": "14. Rooster- / Werkdagen"
  },
  "15. OPD Timings": {
    "en": "15. OPD Timings",
    "de": "15. Ambulanzzeiten",
    "nl": "15. Polikliniek tijden"
  },
  "16. OPD Days": {
    "en": "16. OPD Days",
    "de": "16. Ambulanztage",
    "nl": "16. Polikliniek dagen"
  },
  "17. Avatar URL": {
    "en": "17. Avatar URL",
    "de": "17. Avatar-URL",
    "nl": "17. Avatar-URL"
  },
  "18. Doctor Rating": {
    "en": "18. Doctor Rating",
    "de": "18. Arztbewertung",
    "nl": "18. Artsbeoordeling"
  },
  "19. Total Consultations": {
    "en": "19. Total Consultations",
    "de": "19. Konsultationen insgesamt",
    "nl": "19. Totaal consulten"
  },
  "20. Booking Blocked Flag": {
    "en": "20. Booking Blocked Flag",
    "de": "20. Buchungsblockierungs-Flag",
    "nl": "20. Boekingsblokkering-markering"
  },
  "21. Block Reason / Notes": {
    "en": "21. Block Reason / Notes",
    "de": "21. Sperrgrund / Notizen",
    "nl": "21. Blokkeerreden / Notities"
  },
  "Yes (Blocked)": {
    "en": "Yes (Blocked)",
    "de": "Ja (Blockiert)",
    "nl": "Ja (Geblokkeerd)"
  },
  "No (Active / Unblocked)": {
    "en": "No (Active / Unblocked)",
    "de": "Nein (Aktiv / Freigegeben)",
    "nl": "Nee (Actief / Niet geblokkeerd)"
  },
  "None / Active Good Standing": {
    "en": "None / Active Good Standing",
    "de": "Keine / Aktiv im guten Status",
    "nl": "Geen / Actief in goede staat"
  },
  "Complete Doctor Data Record Dictionary": {
    "en": "Complete Doctor Data Record Dictionary",
    "de": "Vollständiges Datensatzwörterbuch des Arztes",
    "nl": "Volledig datawoordenboek van arts"
  },
  "Properties": {
    "en": "Properties",
    "de": "Eigenschaften",
    "nl": "Eigenschappen"
  },
  "All saved attributes in persistent state": {
    "en": "All saved attributes in persistent state",
    "de": "Alle gespeicherten Attribute im dauerhaften Zustand",
    "nl": "Alle opgeslagen attributen in persistente staat"
  },
  "Property Key": {
    "en": "Property Key",
    "de": "Eigenschaftsschlüssel",
    "nl": "Eigenschapssleutel"
  },
  "Raw Value in Doctor Object": {
    "en": "Raw Value in Doctor Object",
    "de": "Rohwert im Arztobjekt",
    "nl": "Ruwe waarde in artsobject"
  },
  "Edit All Details": {
    "en": "Edit All Details",
    "de": "Alle Details bearbeiten",
    "nl": "Alle details bewerken"
  },
  "Add New Doctor to Medical Faculty": {
    "en": "Add New Doctor to Medical Faculty",
    "de": "Neuen Arzt zum Dozentenkollegium hinzufügen",
    "nl": "Nieuwe arts toevoegen aan medische faculteit"
  },
  "Fill in clinical credentials, schedule days, OPD hours, and fees (all 21 fields supported).": {
    "en": "Fill in clinical credentials, schedule days, OPD hours, and fees (all 21 fields supported).",
    "de": "Klinische Qualifikationen, Diensttage, Ambulanzzeiten und Gebühren eingeben (alle 21 Felder unterstützt).",
    "nl": "Vul klinische referenties, roosterdagen, polikliniekuren en tarieven in (alle 21 velden ondersteund)."
  },
  "13. Schedule / Working Days (comma-separated)": {
    "en": "13. Schedule / Working Days (comma-separated)",
    "de": "13. Dienst- / Arbeitstage (kommagetrennt)",
    "nl": "13. Rooster- / Werkdagen (door komma's gescheiden)"
  },
  "15. OPD Days (comma-separated)": {
    "en": "15. OPD Days (comma-separated)",
    "de": "15. Ambulanztage (kommagetrennt)",
    "nl": "15. Polikliniek dagen (door komma's gescheiden)"
  },
  "16. Avatar / Profile Photo URL": {
    "en": "16. Avatar / Profile Photo URL",
    "de": "16. Avatar- / Profilfoto-URL",
    "nl": "16. Avatar- / Profielfoto-URL"
  },
  "17. Doctor Rating (0.0 - 5.0)": {
    "en": "17. Doctor Rating (0.0 - 5.0)",
    "de": "17. Arztbewertung (0.0 - 5.0)",
    "nl": "17. Artsbeoordeling (0.0 - 5.0)"
  },
  "18. Total Consultations Count": {
    "en": "18. Total Consultations Count",
    "de": "18. Anzahl der Konsultationen insgesamt",
    "nl": "18. Totaal aantal consulten"
  },
  "20. Block Reason / Administrative Notes": {
    "en": "20. Block Reason / Administrative Notes",
    "de": "20. Sperrgrund / Administrative Notizen",
    "nl": "20. Blokkeerreden / Administratieve notities"
  },
  "21. Doctor ID (Leave empty to auto-generate)": {
    "en": "21. Doctor ID (Leave empty to auto-generate)",
    "de": "21. Arzt-ID (leer lassen für automatische Generierung)",
    "nl": "21. Arts-ID (leeg laten voor automatisch genereren)"
  },
  "Save Doctor": {
    "en": "Save Doctor",
    "de": "Arzt speichern",
    "nl": "Arts opslaan"
  },
  "Modify any of the 21 clinical attributes. Changes sync to persistent storage immediately.": {
    "en": "Modify any of the 21 clinical attributes. Changes sync to persistent storage immediately.",
    "de": "Beliebige der 21 klinischen Attribute ändern. Änderungen werden sofort gespeichert.",
    "nl": "Wijzig een van de 21 klinische attributen. Wijzigingen worden direct gesynchroniseerd."
  },
  "21. Doctor ID (System Key)": {
    "en": "21. Doctor ID (System Key)",
    "de": "21. Arzt-ID (Systemschlüssel)",
    "nl": "21. Arts-ID (Systeemsleutel)"
  },
  "Full Details": {
    "en": "Full Details",
    "de": "Vollständige Details",
    "nl": "Volledige details"
  },
  "Book": {
    "en": "Book",
    "de": "Buchen",
    "nl": "Boeken"
  },
  "Department:": {
    "en": "Department:",
    "de": "Abteilung:",
    "nl": "Afdeling:"
  },
  "OPD Hours:": {
    "en": "OPD Hours:",
    "de": "Ambulanzzeiten:",
    "nl": "Polikliniekuren:"
  },
  "Room / Clinic:": {
    "en": "Room / Clinic:",
    "de": "Zimmer / Klinik:",
    "nl": "Kamer / Kliniek:"
  },
  "Fee:": {
    "en": "Fee:",
    "de": "Gebühr:",
    "nl": "Tarief:"
  },
  "Doctor & ID": {
    "en": "Doctor & ID",
    "de": "Arzt & ID",
    "nl": "Arts & ID"
  },
  "Department & Specialization": {
    "en": "Department & Specialization",
    "de": "Abteilung & Spezialisierung",
    "nl": "Afdeling & Specialisme"
  },
  "Cabin / Room": {
    "en": "Cabin / Room",
    "de": "Kabine / Zimmer",
    "nl": "Spreekkamer / Kamer"
  },
  "Fee ($)": {
    "en": "Fee ($)",
    "de": "Gebühr ($)",
    "nl": "Tarief ($)"
  },
  "OPD Hours & Days": {
    "en": "OPD Hours & Days",
    "de": "Ambulanzzeiten & -tage",
    "nl": "Polikliniekuren & -dagen"
  },
  "Consults": {
    "en": "Consults",
    "de": "Konsultationen",
    "nl": "Consulten"
  },
  "View Full Doctor Details (All 21 Fields)": {
    "en": "View Full Doctor Details (All 21 Fields)",
    "de": "Vollständige Arztdetails anzeigen (Alle 21 Felder)",
    "nl": "Bekijk volledige artsdetails (Alle 21 velden)"
  }
};
for (const [key, trans] of Object.entries(extraDoctorFields)) {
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

console.log('Successfully enriched dictionaries! New top level keys count:', Object.keys(en).length);

/**
 * build-i18n-dictionaries.cjs
 * Compiles comprehensive, authentic medical and operational translations
 * for English (ENG), German (GER), and Dutch (DUT).
 */

const fs = require('fs');
const path = require('path');

// Read existing locale dictionaries to preserve everything already configured
const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src')) ? path.resolve(__dirname, '../frontend') : fs.existsSync(path.resolve(__dirname, 'frontend/src')) ? path.resolve(__dirname, 'frontend') : __dirname;
const localesDir = path.resolve(frontendRoot, 'src/i18n/locales');
const enPath = path.join(localesDir, 'en.json');
const dePath = path.join(localesDir, 'de.json');
const nlPath = path.join(localesDir, 'nl.json');

const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const de = JSON.parse(fs.readFileSync(dePath, 'utf8'));
const nl = JSON.parse(fs.readFileSync(nlPath, 'utf8'));

// Comprehensive phrases dictionary across all modules, headers, buttons, cards, forms, tables
const commonPhrases = [
  // Actions & Buttons
  ["New Patient", "Neuer Patient", "Nieuwe patiënt"],
  ["Book Visit", "Termin buchen", "Bezoek inplannen"],
  ["Book Appointment", "Termin vereinbaren", "Afspraak inplannen"],
  ["New Invoice", "Neue Rechnung", "Nieuwe factuur"],
  ["Create Invoice", "Rechnung erstellen", "Factuur aanmaken"],
  ["Save Changes", "Änderungen speichern", "Wijzigingen opslaan"],
  ["Save", "Speichern", "Opslaan"],
  ["Cancel", "Abbrechen", "Annuleren"],
  ["Delete", "Löschen", "Verwijderen"],
  ["Edit", "Bearbeiten", "Bewerken"],
  ["Update", "Aktualisieren", "Bijwerken"],
  ["Close", "Schließen", "Sluiten"],
  ["Submit", "Einreichen", "Indienen"],
  ["Print", "Drucken", "Afdrukken"],
  ["Print / Save PDF", "Drucken / PDF speichern", "Afdrukken / PDF opslaan"],
  ["Export CSV", "CSV exportieren", "CSV exporteren"],
  ["Export PDF", "PDF exportieren", "PDF exporteren"],
  ["Export", "Exportieren", "Exporteren"],
  ["Download", "Herunterladen", "Downloaden"],
  ["Filter", "Filtern", "Filteren"],
  ["Filter by Department", "Nach Abteilung filtern", "Filteren op afdeling"],
  ["Search", "Suchen", "Zoeken"],
  ["Search...", "Suchen...", "Zoeken..."],
  ["Refresh", "Aktualisieren", "Vernieuwen"],
  ["Actions", "Aktionen", "Acties"],
  ["Confirm", "Bestätigen", "Bevestigen"],
  ["Reset", "Zurücksetzen", "Herstellen"],
  ["Reset Defaults", "Auf Standard zurücksetzen", "Standaardwaarden herstellen"],
  ["Clear", "Löschen", "Wissen"],
  ["Back", "Zurück", "Terug"],
  ["Next", "Weiter", "Volgende"],
  ["View", "Anzeigen", "Bekijken"],
  ["View Details", "Details anzeigen", "Details bekijken"],
  ["View EMR", "EMR anzeigen", "EPD bekijken"],
  ["Start Rx", "Rezept starten", "Recept starten"],
  ["Begin Consultation", "Konsultation beginnen", "Consult starten"],
  ["Check In Patient", "Patient einchecken", "Patiënt inchecken"],
  ["Cancel Appointment", "Termin absagen", "Afspraak annuleren"],
  ["Reschedule", "Termin verschieben", "Opnieuw inplannen"],
  ["Admit to Ward (IPD)", "Auf Station aufnehmen (IPD)", "Opnemen op afdeling (IPD)"],
  ["Admit to IPD", "Stationär aufnehmen", "Klinisch opnemen"],
  ["Order Diagnostics", "Diagnostik anfordern", "Diagnostiek aanvragen"],
  ["Issue Prescription", "Rezept ausstellen", "Recept uitschrijven"],
  ["Dispense", "Ausgeben", "Uitgeven"],
  ["Dispense Medications", "Medikamente ausgeben", "Medicijnen uitgeven"],
  ["Add Medicine", "Medikament hinzufügen", "Medicijn toevoegen"],
  ["Order Lab Test", "Labortest anfordern", "Labtest aanvragen"],
  ["Request Imaging Scan", "Bildgebung anfordern", "Beeldvorming aanvragen"],
  ["Register Emergency Patient", "Notfallpatient registrieren", "Spoedpatiënt registreren"],
  ["Transfer to Ward", "Auf Station verlegen", "Overplaatsen naar zaal"],
  ["Process Discharge", "Entlassung bearbeiten", "Ontslag verwerken"],
  ["Clinical Discharge Summary", "Klinischer Entlassungsbericht", "Klinische ontslagsamenvatting"],
  ["Record Bedside Vitals", "Vitalwerte am Bett erfassen", "Vitale functies registreren"],
  ["Allocate Bed", "Bett zuweisen", "Bed toewijzen"],
  ["Issue Blood Unit", "Blutkonserve ausgeben", "Bloedeenheid uitgeven"],
  ["Dispatch Emergency Unit", "Rettungswagen entsenden", "Ambulance uitsturen"],
  ["Schedule Surgery", "Operation planen", "Operatie inplannen"],
  ["Submit Insurance Claim", "Versicherungsanspruch einreichen", "Verzekeringsclaim indienen"],
  ["Verify Policy Coverage", "Versicherungsschutz prüfen", "Dekking controleren"],
  ["Generate Report", "Bericht erstellen", "Rapport genereren"],
  ["Add Staff Member", "Mitarbeiter hinzufügen", "Medewerker toevoegen"],
  ["Change My Password", "Mein Passwort ändern", "Mijn wachtwoord wijzigen"],
  ["Lock Workstation", "Arbeitsplatz sperren", "Werkplek vergrendelen"],
  ["Sign Out", "Abmelden", "Uitloggen"],

  // Dashboard & KPI Cards
  ["Hospital Operations Control Center", "Krankenhaus-Betriebsleitzentrale", "Controlecentrum Ziekenhuisoperaties"],
  ["Real-time clinical census, OPD appointments, ICU beds, emergency triage, and billing.", "Klinische Echtzeit-Belegung, ambulante Termine, Intensivbetten, Notfalltriage und Abrechnung.", "Realtime klinische bezetting, poliklinische afspraken, IC-bedden, spoedtriage en facturatie."],
  ["Clinical Dashboard • View Only", "Klinisches Dashboard • Nur Lesezugriff", "Klinisch dashboard • Alleen-lezen"],
  ["Total Patients", "Gesamtpatienten", "Totaal aantal patiënten"],
  ["Today's Visits", "Heutige Besuche", "Bezoeken vandaag"],
  ["On-Duty Doctors", "Diensthabende Ärzte", "Dienstdoende artsen"],
  ["Doctors On Duty", "Diensthabende Ärzte", "Dienstdoende artsen"],
  ["Doctor Availability", "Arztverfügbarkeit", "Beschikbaarheid artsen"],
  ["Bed Occupancy", "Bettenbelegung", "Bedbezetting"],
  ["Emergency ER", "Notaufnahme", "Spoedeisende Hulp"],
  ["Critical ER Cases", "Kritische Notfälle", "Kritieke SEH-gevallen"],
  ["High Triage", "Hohe Triage", "Hoge triage"],
  ["Pending Lab Tests", "Ausstehende Labortests", "Openstaande labtests"],
  ["Pharmacy Low Stock", "Geringer Apothekenbestand", "Lage apotheekvoorraad"],
  ["Monthly Revenue", "Monatlicher Umsatz", "Maandelijkse omzet"],
  ["Total Revenue", "Gesamtumsatz", "Totale omzet"],
  ["Total Outstanding", "Gesamtausstände", "Totaal openstaand"],
  ["Weekly Registration & Appointments Trend", "Wöchentlicher Registrierungs- & Termintrend", "Wekelijkse registratie- & afsprakentrend"],
  ["Weekly Registrations & Appointments", "Wöchentliche Registrierungen & Termine", "Wekelijkse registraties & afspraken"],
  ["Monthly Financial Collection", "Monatliche Einnahmen", "Maandelijkse financiële inning"],
  ["Department Patient Share", "Patientenanteil nach Abteilung", "Patiëntenaandeel per afdeling"],
  ["Ward Bed Occupancy", "Stations-Bettenbelegung", "Bedbezetting per zaal"],
  ["Recent OPD Appointments", "Aktuelle ambulante Termine", "Recente poliklinische afspraken"],
  ["Active Inpatient Admissions", "Aktive stationäre Aufnahmen", "Actieve klinische opnames"],
  ["Scheduled", "Geplant", "Gepland"],
  ["Processing", "In Bearbeitung", "In behandeling"],
  ["Available", "Verfügbar", "Beschikbaar"],
  ["Occupied", "Belegt", "Bezet"],
  ["Cleaning", "Reinigung", "Schoonmaak"],
  ["Maintenance", "Wartung", "Onderhoud"],
  ["Reserved", "Reserviert", "Gereserveerd"],
  ["Routine", "Routine", "Routine"],
  ["Urgent", "Dringend", "Urgent"],
  ["Critical", "Kritisch", "Kritiek"],
  ["Emergency", "Notfall", "Spoedgeval"],
  ["Stat", "Sofort (STAT)", "Onmiddellijk (STAT)"],
  ["Active electronic health records", "Aktive elektronische Patientenakten", "Actieve elektronische patiëntendossiers"],
  ["consultations completed", "Konsultationen abgeschlossen", "consulten afgerond"],
  ["total active ER cases", "aktive Notfälle insgesamt", "totale actieve spoedgevallen"],
  ["total orders registered", "Aufträge insgesamt erfasst", "totale orders geregistreerd"],
  ["medicines require reorder", "Medikamente müssen nachbestellt werden", "medicijnen vereisen herbestelling"],
  ["gross billed this month", "dieser Monat brutto abgerechnet", "bruto gefactureerd deze maand"],
  ["unsettled patient balances", "offene Patientensaldi", "openstaande patiëntsaldi"],
  ["Across 17 clinical departments", "In 17 klinischen Abteilungen", "In 17 klinische afdelingen"],

  // Tables & Field Headers
  ["Patient", "Patient", "Patiënt"],
  ["Patient Name", "Patientenname", "Naam patiënt"],
  ["Doctor", "Arzt", "Arts"],
  ["Doctor Name", "Arztname", "Naam arts"],
  ["Department", "Abteilung", "Afdeling"],
  ["Time", "Uhrzeit", "Tijd"],
  ["Date", "Datum", "Datum"],
  ["Status", "Status", "Status"],
  ["Priority", "Priorität", "Prioriteit"],
  ["Action", "Aktion", "Actie"],
  ["Room / Bed", "Zimmer / Bett", "Kamer / Bed"],
  ["Admitted Date", "Aufnahmedatum", "Opnamedatum"],
  ["Attending Physician", "Behandelnder Arzt", "Behandelend arts"],
  ["Diagnosis", "Diagnose", "Diagnose"],
  ["Diagnosis on Admission", "Aufnahmediagnose", "Opnamediagnose"],
  ["Admission Type", "Aufnahmeart", "Opnametype"],
  ["Ward / Room", "Station / Zimmer", "Afdeling / Kamer"],
  ["Bed Number", "Bettnummer", "Bednummer"],
  ["Phone", "Telefon", "Telefoon"],
  ["Email", "E-Mail", "E-mail"],
  ["Gender", "Geschlecht", "Geslacht"],
  ["Age", "Alter", "Leeftijd"],
  ["Age / Gender", "Alter / Geschlecht", "Leeftijd / Geslacht"],
  ["Blood Group", "Blutgruppe", "Bloedgroep"],
  ["Emergency Contact", "Notfallkontakt", "Noodcontact"],
  ["Known Allergies", "Bekannte Allergien", "Bekende allergieën"],
  ["Chronic Conditions", "Chronische Erkrankungen", "Chronische aandoeningen"],
  ["UHID Code", "UHID-Code", "UHID-code"],
  ["Patient ID", "Patienten-ID", "Patiënt-ID"],
  ["Doctor ID", "Arzt-ID", "Arts-ID"],
  ["Specialization", "Fachgebiet", "Specialisatie"],
  ["Consultation Fee", "Konsultationsgebühr", "Consulthonorarium"],
  ["Room Number", "Zimmernummer", "Kamernummer"],
  ["Duty Availability", "Dienstbereitschaft", "Dienstbeschikbaarheid"],
  ["Working Hours", "Arbeitszeiten", "Werktijden"],
  ["OPD Days", "Sprechtage", "Spreekuurdagen"],
  ["Total Consultations", "Konsultationen insgesamt", "Totaal aantal consulten"],
  ["Medicine Name", "Arzneimittelname", "Geneesmiddelnaam"],
  ["Generic Name", "Freiname (Generikum)", "Generieke naam"],
  ["Category", "Kategorie", "Categorie"],
  ["Batch No.", "Chargen-Nr.", "Batchnr."],
  ["Batch Number", "Chargennummer", "Batchnummer"],
  ["Expiry Date", "Verfallsdatum", "Vervaldatum"],
  ["Stock Level", "Lagerbestand", "Voorraadniveau"],
  ["Current Stock", "Aktueller Bestand", "Huidige voorraad"],
  ["Min Stock", "Mindestbestand", "Minimumvoorraad"],
  ["Unit Price", "Einzelpreis", "Eenheidsprijs"],
  ["Dosage", "Dosierung", "Dosering"],
  ["Frequency", "Häufigkeit", "Frequentie"],
  ["Duration", "Dauer", "Duur"],
  ["Instructions", "Anweisungen", "Instructies"],
  ["Test Name", "Testname", "Testnaam"],
  ["Specimen", "Probe", "Monster"],
  ["Normal Range", "Referenzbereich", "Normaalwaarde"],
  ["Result", "Ergebnis", "Resultaat"],
  ["Invoice #", "Rechnungs-Nr.", "Factuurnr."],
  ["Invoice Number", "Rechnungsnummer", "Factuurnummer"],
  ["Amount", "Betrag", "Bedrag"],
  ["Gross Amount", "Bruttobetrag", "Brutobedrag"],
  ["Paid Amount", "Gezahlter Betrag", "Betaald bedrag"],
  ["Balance Amount", "Restbetrag", "Restbedrag"],
  ["Payment Status", "Zahlungsstatus", "Betalingsstatus"],
  ["Payment Method", "Zahlungsart", "Betaalmethode"],
  ["Paid", "Bezahlt", "Betaald"],
  ["Unpaid", "Unbezahlt", "Onbetaald"],
  ["Partial", "Teilweise", "Gedeeltelijk"],
  ["Vehicle Number", "Fahrzeugnummer", "Voertuignummer"],
  ["Ambulance Type", "Rettungswagentyp", "Ambulancetype"],
  ["Driver / Paramedic", "Fahrer / Notfallsanitäter", "Chauffeur / Paramedicus"],
  ["Lead Surgeon", "Leitender Chirurg", "Hoofdchirurg"],
  ["Anesthetist", "Anästhesist", "Anesthesist"],
  ["Operating Room", "Operationssaal", "Operatiekamer"],
  ["Policy Number", "Policennummer", "Polisnummer"],
  ["Insurance Provider", "Versicherungsgesellschaft", "Verzekeraar"],
  ["Claim Amount", "Forderungsbetrag", "Claimbedrag"],
  ["Approved Amount", "Genehmigter Betrag", "Goedgekeurd bedrag"],
  ["Claim Status", "Claim-Status", "Claimstatus"],

  // Clinical & Vitals
  ["Blood Pressure", "Blutdruck", "Bloeddruk"],
  ["Heart Rate", "Herzfrequenz", "Hartslag"],
  ["Pulse Rate", "Pulsfrequenz", "Pols"],
  ["Temperature", "Temperatur", "Temperatuur"],
  ["Respiratory Rate", "Atemfrequenz", "Ademhalingsfrequentie"],
  ["Oxygen Saturation", "Sauerstoffsättigung", "Zuurstofsaturatie"],
  ["Height", "Größe", "Lengte"],
  ["Weight", "Gewicht", "Gewicht"],
  ["BMI", "BMI", "BMI"],
  ["Chief Complaint", "Hauptbeschwerde", "Hoofdklacht"],
  ["Clinical Notes", "Klinische Notizen", "Klinische notities"],
  ["Examination", "Untersuchung", "Onderzoek"],
  ["Treatment Plan", "Behandlungsplan", "Behandelplan"],
  ["Before Food", "Vor dem Essen", "Vóór het eten"],
  ["After Food", "Nach dem Essen", "Na het eten"],
  ["With Food", "Zu den Mahlzeiten", "Tijdens het eten"],

  // Modals, Forms & Dialogs
  ["Register New Patient", "Neuen Patienten registrieren", "Nieuwe patiënt registreren"],
  ["Personal & Demographic Information", "Persönliche & Demografische Daten", "Persoonlijke & demografische gegevens"],
  ["Medical History & Vital Baseline", "Krankengeschichte & Vitalbasis", "Medische geschiedenis & vitale basislijn"],
  ["Schedule New Appointment", "Neuen Termin vereinbaren", "Nieuwe afspraak inplannen"],
  ["Select Patient", "Patient auswählen", "Patiënt selecteren"],
  ["Select Doctor", "Arzt auswählen", "Arts selecteren"],
  ["Appointment Date", "Termindatum", "Afspraakdatum"],
  ["Appointment Time", "Terminuhrzeit", "Afspraaktijd"],
  ["Reason for Visit", "Grund des Besuchs", "Reden voor bezoek"],
  ["Create Hospital Record", "Krankenhausakte erstellen", "Ziekenhuisdossier aanmaken"],
  ["Issue Prescription (Rx)", "Rezept ausstellen (Rx)", "Recept uitschrijven (Rx)"],
  ["Order Laboratory Test", "Laboruntersuchung beauftragen", "Laboratoriumtest aanvragen"],
  ["Admit Inpatient (IPD)", "Stationär aufnehmen (IPD)", "Patiënt opnemen (IPD)"],
  ["Are you sure you want to delete this record?", "Sind Sie sicher, dass Sie diesen Datensatz löschen möchten?", "Weet u zeker dat u dit record wilt verwijderen?"],
  ["This action cannot be undone.", "Diese Aktion kann nicht rückgängig gemacht werden.", "Deze actie kan niet ongedaan worden gemaakt."],
  ["Settings Saved", "Einstellungen gespeichert", "Instellingen opgeslagen"],
  ["Hospital organization profile updated.", "Krankenhausorganisationsprofil aktualisiert.", "Ziekenhuisorganisatieprofiel bijgewerkt."],
  ["Appointment Booked", "Termin gebucht", "Afspraak ingepland"],
  ["Patient Registered", "Patient registriert", "Patiënt geregistreerd"],
  ["Prescription Issued", "Rezept ausgestellt", "Recept uitgeschreven"],
  ["Invoice Generated", "Rechnung erstellt", "Factuur aangemaakt"],
  ["Lab Order Created", "Laborauftrag erstellt", "Laboratoriumaanvraag aangemaakt"],
  ["Admitted to IPD", "Stationär aufgenommen", "Opgenomen op afdeling"],
  ["Discharge Completed", "Entlassung abgeschlossen", "Ontslag afgerond"],
  ["Workstation Locked", "Arbeitsplatz gesperrt", "Werkplek vergrendeld"],
  ["Workstation Unlocked", "Arbeitsplatz entsperrt", "Werkplek ontgrendeld"],
  ["Initializing Clinical Workstation Session...", "Klinische Arbeitsplatzsitzung wird initialisiert...", "Klinische werkpleksessie wordt geïnitialiseerd..."]
];

// Initialize phrases dictionary if not existing
if (!en.phrases) en.phrases = {};
if (!de.phrases) de.phrases = {};
if (!nl.phrases) nl.phrases = {};

commonPhrases.forEach(([english, german, dutch]) => {
  en.phrases[english] = english;
  de.phrases[english] = german;
  nl.phrases[english] = dutch;

  // Also set direct top-level keys for instant flat lookup in i18next
  en[english] = english;
  de[english] = german;
  nl[english] = dutch;
});

// Also ensure all 26 module display titles exist in top-level for direct translation
const moduleDisplayTitles = [
  ["Dashboard", "Dashboard", "Dashboard"],
  ["Patients", "Patienten", "Patiënten"],
  ["Doctors", "Ärzte", "Artsen"],
  ["Appointments", "Termine", "Afspraken"],
  ["Consultation", "Konsultation", "Consult"],
  ["OPD", "Ambulanz (OPD)", "Polikliniek (OPD)"],
  ["IPD", "Stationäre Aufnahme (IPD)", "Klinische opname (IPD)"],
  ["Emergency", "Notaufnahme", "Spoedeisende Hulp"],
  ["Emergency / Trauma", "Notfall & Trauma", "Spoed & Trauma"],
  ["Nursing", "Pflegestation", "Verpleging"],
  ["Nursing Station", "Pflegestation", "Verpleegpost"],
  ["Beds", "Betten & Stationen", "Bedden & Afdelingen"],
  ["Beds & Wards", "Betten & Stationen", "Bedden & Zalen"],
  ["Pharmacy", "Apotheke", "Apotheek"],
  ["Prescriptions", "Rezepte", "Recepten"],
  ["Laboratory", "Laboratorium", "Laboratorium"],
  ["Radiology", "Radiologie", "Radiologie"],
  ["Blood Bank", "Blutbank", "Bloedbank"],
  ["Ambulance", "Rettungsdienst", "Ambulance"],
  ["Operation Theatre", "Operationssaal (OP)", "Operatiekamer (OK)"],
  ["Billing", "Abrechnung & Kasse", "Facturatie & Kassa"],
  ["Billing & Invoices", "Abrechnung & Rechnungen", "Facturatie & Facturen"],
  ["Insurance", "Versicherungsansprüche", "Verzekeringsclaims"],
  ["Insurance Claims", "Versicherungsansprüche", "Verzekeringsclaims"],
  ["Reports", "Berichte & Analysen", "Rapporten & Analyses"],
  ["Reports & Analytics", "Berichte & Analysen", "Rapporten & Analyses"],
  ["Audit Logs", "Überwachungsprotokolle", "Auditlogboeken"],
  ["Staff", "Personal & HR", "Personeel & HR"],
  ["Staff & HR", "Personal & HR", "Personeel & HR"],
  ["Settings", "Einstellungen & Konfiguration", "Instellingen & Configuratie"],
  ["Settings & Config", "Einstellungen & Konfiguration", "Instellingen & Configuratie"],
  ["Patient Portal", "Patientenportal", "Patiëntenportaal"]
];

moduleDisplayTitles.forEach(([english, german, dutch]) => {
  en[english] = english;
  de[english] = german;
  nl[english] = dutch;
  en.phrases[english] = english;
  de.phrases[english] = german;
  nl.phrases[english] = dutch;
});

// Write updated JSON files with identical structure
fs.writeFileSync(enPath, JSON.stringify(en, null, 2), 'utf8');
fs.writeFileSync(dePath, JSON.stringify(de, null, 2), 'utf8');
fs.writeFileSync(nlPath, JSON.stringify(nl, null, 2), 'utf8');

console.log(`Successfully compiled dictionaries!`);
console.log(`en.json keys: ${Object.keys(en).length} top-level keys, ${Object.keys(en.phrases).length} phrases`);
console.log(`de.json keys: ${Object.keys(de).length} top-level keys, ${Object.keys(de.phrases).length} phrases`);
console.log(`nl.json keys: ${Object.keys(nl).length} top-level keys, ${Object.keys(nl.phrases).length} phrases`);


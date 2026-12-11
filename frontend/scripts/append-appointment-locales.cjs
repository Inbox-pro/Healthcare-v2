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

const appointmentPhrases = {
  "Doctor Required": {
    en: "Doctor Required",
    de: "Arzt erforderlich",
    nl: "Arts vereist"
  },
  "Please select a consulting doctor.": {
    en: "Please select a consulting doctor.",
    de: "Bitte wählen Sie einen beratenden Arzt aus.",
    nl: "Selecteer een behandelend arts."
  },
  "Date Required": {
    en: "Date Required",
    de: "Datum erforderlich",
    nl: "Datum vereist"
  },
  "Please select an appointment date.": {
    en: "Please select an appointment date.",
    de: "Bitte wählen Sie ein Termindatum aus.",
    nl: "Selecteer een afspraakdatum."
  },
  "Slot Required": {
    en: "Slot Required",
    de: "Zeitfenster erforderlich",
    nl: "Tijdslot vereist"
  },
  "Please select an available appointment time slot.": {
    en: "Please select an available appointment time slot.",
    de: "Bitte wählen Sie ein verfügbares Terminzeitfenster aus.",
    nl: "Selecteer een beschikbaar afspraaktijdslot."
  },
  "Authentication Error": {
    en: "Authentication Error",
    de: "Authentifizierungsfehler",
    nl: "Authenticatiefout"
  },
  "Unable to verify patient identity. Please re-login to book an appointment.": {
    en: "Unable to verify patient identity. Please re-login to book an appointment.",
    de: "Patientenidentität konnte nicht überprüft werden. Bitte melden Sie sich erneut an, um einen Termin zu buchen.",
    nl: "Kan patiëntidentiteit niet verifiëren. Log opnieuw in om een afspraak te maken."
  },
  "Patient Required": {
    en: "Patient Required",
    de: "Patient erforderlich",
    nl: "Patiënt vereist"
  },
  "Please search and select a registered patient.": {
    en: "Please search and select a registered patient.",
    de: "Bitte suchen und wählen Sie einen registrierten Patienten aus.",
    nl: "Zoek en selecteer een geregistreerde patiënt."
  },
  "Appointment Confirmed": {
    en: "Appointment Confirmed",
    de: "Termin bestätigt",
    nl: "Afspraak bevestigd"
  },
  "Please choose a new available appointment slot.": {
    en: "Please choose a new available appointment slot.",
    de: "Bitte wählen Sie ein neues verfügbares Zeitfenster aus.",
    nl: "Kies een nieuw beschikbaar afspraaktijdslot."
  },
  "Appointment Rescheduled": {
    en: "Appointment Rescheduled",
    de: "Termin verschoben",
    nl: "Afspraak verplaatst"
  },
  "Appointment Cancelled": {
    en: "Appointment Cancelled",
    de: "Termin abgesagt",
    nl: "Afspraak geannuleerd"
  },
  "Cancellation Failed": {
    en: "Cancellation Failed",
    de: "Stornierung fehlgeschlagen",
    nl: "Annulering mislukt"
  },
  "Status Updated": {
    en: "Status Updated",
    de: "Status aktualisiert",
    nl: "Status bijgewerkt"
  },
  "Status Transition Error": {
    en: "Status Transition Error",
    de: "Statusübergangsfehler",
    nl: "Statusovergangsfout"
  },
  "Schedule Updated": {
    en: "Schedule Updated",
    de: "Zeitplan aktualisiert",
    nl: "Rooster bijgewerkt"
  },
  "Doctor availability configured successfully.": {
    en: "Doctor availability configured successfully.",
    de: "Arztverfügbarkeit erfolgreich konfiguriert.",
    nl: "Artsbeschikbaarheid succesvol geconfigureerd."
  },
  "Schedule Update Failed": {
    en: "Schedule Update Failed",
    de: "Zeitplanaktualisierung fehlgeschlagen",
    nl: "Bijwerken van rooster mislukt"
  },
  "All Doctors": {
    en: "All Doctors",
    de: "Alle Ärzte",
    nl: "Alle artsen"
  },
  "Loading appointments...": {
    en: "Loading appointments...",
    de: "Termine werden geladen...",
    nl: "Afspraken laden..."
  },
  "No appointments found.": {
    en: "No appointments found.",
    de: "Keine Termine gefunden.",
    nl: "Geen afspraken gevonden."
  },
  "Book First Appointment": {
    en: "Book First Appointment",
    de: "Ersten Termin buchen",
    nl: "Eerste afspraak boeken"
  },
  "Token": {
    en: "Token",
    de: "Token",
    nl: "Token"
  },
  "Doctor & Dept": {
    en: "Doctor & Dept",
    de: "Arzt & Abt.",
    nl: "Arts & Afd."
  },
  "Date & Time": {
    en: "Date & Time",
    de: "Datum & Uhrzeit",
    nl: "Datum & tijd"
  },
  "Type & Reason": {
    en: "Type & Reason",
    de: "Typ & Grund",
    nl: "Type & reden"
  },
  "Consult": {
    en: "Consult",
    de: "Konsultieren",
    nl: "Consulteren"
  },
  "Done": {
    en: "Done",
    de: "Fertig",
    nl: "Klaar"
  },
  "Doctor Availability & Weekly Schedule Settings": {
    en: "Doctor Availability & Weekly Schedule Settings",
    de: "Arztverfügbarkeit & Wöchentliche Zeitplaneinstellungen",
    nl: "Artsbeschikbaarheid & wekelijkse roosterinstellingen"
  },
  "Select Doctor:": {
    en: "Select Doctor:",
    de: "Arzt auswählen:",
    nl: "Selecteer arts:"
  },
  "Loading doctor schedule...": {
    en: "Loading doctor schedule...",
    de: "Arztzeitplan wird geladen...",
    nl: "Artsrooster laden..."
  },
  "15 Minutes": {
    en: "15 Minutes",
    de: "15 Minuten",
    nl: "15 minuten"
  },
  "20 Minutes": {
    en: "20 Minutes",
    de: "20 Minuten",
    nl: "20 minuten"
  },
  "30 Minutes": {
    en: "30 Minutes",
    de: "30 Minuten",
    nl: "30 minuten"
  },
  "45 Minutes": {
    en: "45 Minutes",
    de: "45 Minuten",
    nl: "45 minuten"
  },
  "60 Minutes": {
    en: "60 Minutes",
    de: "60 Minuten",
    nl: "60 minuten"
  },
  "Active & Accepting Bookings": {
    en: "Active & Accepting Bookings",
    de: "Aktiv & Buchungen annehmend",
    nl: "Actief & boekingen accepterend"
  },
  "Temporarily Blocked / Unavailable": {
    en: "Temporarily Blocked / Unavailable",
    de: "Vorübergehend gesperrt / Nicht verfügbar",
    nl: "Tijdelijk geblokkeerd / Niet beschikbaar"
  },
  "Available Time Slots *": {
    en: "Available Time Slots *",
    de: "Verfügbare Zeitfenster *",
    nl: "Beschikbare tijdsloten *"
  },
  "Checking doctor availability...": {
    en: "Checking doctor availability...",
    de: "Arztverfügbarkeit wird geprüft...",
    nl: "Artsbeschikbaarheid controleren..."
  },
  "No availability configured": {
    en: "No availability configured",
    de: "Keine Verfügbarkeit konfiguriert",
    nl: "Geen beschikbaarheid geconfigureerd"
  },
  "No availability configured.": {
    en: "No availability configured.",
    de: "Keine Verfügbarkeit konfiguriert.",
    nl: "Geen beschikbaarheid geconfigureerd."
  },
  "Doctor is currently on leave.": {
    en: "Doctor is currently on leave.",
    de: "Arzt ist derzeit im Urlaub / beurlaubt.",
    nl: "Arts is momenteel met verlof."
  },
  "Confirm Appointment": {
    en: "Confirm Appointment",
    de: "Termin bestätigen",
    nl: "Afspraak bevestigen"
  },
  "Doctor & Department": {
    en: "Doctor & Department",
    de: "Arzt & Abteilung",
    nl: "Arts & afdeling"
  },
  "Visit Type": {
    en: "Visit Type",
    de: "Besuchstyp",
    nl: "Type bezoek"
  },
  "Chief Complaint / Reason": {
    en: "Chief Complaint / Reason",
    de: "Hauptbeschwerde / Grund",
    nl: "Hoofdklacht / reden"
  },
  "Cancellation Reason:": {
    en: "Cancellation Reason:",
    de: "Stornierungsgrund:",
    nl: "Annuleringsreden:"
  },
  "Current Slot:": {
    en: "Current Slot:",
    de: "Aktuelles Zeitfenster:",
    nl: "Huidig tijdslot:"
  },
  "Retrieving slots...": {
    en: "Retrieving slots...",
    de: "Zeitfenster werden abgerufen...",
    nl: "Tijdsloten ophalen..."
  },
  "Save Reschedule": {
    en: "Save Reschedule",
    de: "Verschiebung speichern",
    nl: "Verplaatsing opslaan"
  },
  "Confirm Cancellation": {
    en: "Confirm Cancellation",
    de: "Stornierung bestätigen",
    nl: "Annulering bevestigen"
  },
  "Search patient name, doctor, reason, token, ID...": {
    en: "Search patient name, doctor, reason, token, ID...",
    de: "Patientenname, Arzt, Grund, Token, ID suchen...",
    nl: "Zoek patiëntnaam, arts, reden, token, ID..."
  },
  "Filter by specific date": {
    en: "Filter by specific date",
    de: "Nach bestimmtem Datum filtern",
    nl: "Filteren op specifieke datum"
  },
  "View Appointment Details": {
    en: "View Appointment Details",
    de: "Termindetails anzeigen",
    nl: "Afspraakdetails bekijken"
  },
  "Patient Arrival Check-in": {
    en: "Patient Arrival Check-in",
    de: "Check-in bei Patientenankunft",
    nl: "Check-in bij aankomst van patiënt"
  },
  "Start Doctor Consultation": {
    en: "Start Doctor Consultation",
    de: "Arztkonsultation starten",
    nl: "Artsconsult starten"
  },
  "Mark Consultation Completed": {
    en: "Mark Consultation Completed",
    de: "Konsultation als abgeschlossen markieren",
    nl: "Consult als voltooid markeren"
  },
  "Reschedule Appointment": {
    en: "Reschedule Appointment",
    de: "Termin verschieben",
    nl: "Afspraak verplaatsen"
  },
  "Outpatient Appointments & Scheduling": {
    en: "Outpatient Appointments & Scheduling",
    de: "Ambulante Termine & Terminplanung",
    nl: "Poliklinische afspraken & planning"
  },
  "Appointment management, real-time doctor availability slots, and OPD token tracking.": {
    en: "Appointment management, real-time doctor availability slots, and OPD token tracking.",
    de: "Terminverwaltung, Echtzeit-Arztverfügbarkeitsfenster und ambulante Token-Verfolgung.",
    nl: "Afsprakenbeheer, realtime artsbeschikbaarheidssloten en poliklinische tokentracking."
  },
  "Appointments List": {
    en: "Appointments List",
    de: "Terminliste",
    nl: "Afsprakenlijst"
  },
  "Doctor Availability": {
    en: "Doctor Availability",
    de: "Arztverfügbarkeit",
    nl: "Artsbeschikbaarheid"
  },
  "All Dates": {
    en: "All Dates",
    de: "Alle Daten",
    nl: "Alle datums"
  },
  "All Statuses": {
    en: "All Statuses",
    de: "Alle Status",
    nl: "Alle statussen"
  },
  "Appointment Details": {
    en: "Appointment Details",
    de: "Termindetails",
    nl: "Afspraakdetails"
  },
  "Token Queue Number": {
    en: "Token Queue Number",
    de: "Token-Warteschlangennummer",
    nl: "Token wachtrijnummer"
  },
  "Current Status": {
    en: "Current Status",
    de: "Aktueller Status",
    nl: "Huidige status"
  },
  "Time Slot": {
    en: "Time Slot",
    de: "Zeitfenster",
    nl: "Tijdslot"
  },
  "Clinical Notes": {
    en: "Clinical Notes",
    de: "Klinische Notizen",
    nl: "Klinische notities"
  },
  "Book Outpatient Consultation": {
    en: "Book Outpatient Consultation",
    de: "Ambulante Konsultation buchen",
    nl: "Poliklinisch consult boeken"
  },
  "Slots validated against doctor availability schedules.": {
    en: "Slots validated against doctor availability schedules.",
    de: "Zeitfenster anhand von Arztverfügbarkeitszeitplänen validiert.",
    nl: "Sloten gevalideerd tegen artsbeschikbaarheidsroosters."
  },
  "Patient Identity *": {
    en: "Patient Identity *",
    de: "Patientenidentität *",
    nl: "Patiëntidentiteit *"
  },
  "Authenticated Self": {
    en: "Authenticated Self",
    de: "Authentifiziertes Selbst",
    nl: "Geauthenticeerde zelf"
  },
  "Consulting Doctor *": {
    en: "Consulting Doctor *",
    de: "Beratender Arzt *",
    nl: "Behandelend arts *"
  },
  "Appointment Date *": {
    en: "Appointment Date *",
    de: "Termindatum *",
    nl: "Afspraakdatum *"
  },
  "Visit Type *": {
    en: "Visit Type *",
    de: "Besuchstyp *",
    nl: "Type bezoek *"
  },
  "Reason for Visit / Symptoms": {
    en: "Reason for Visit / Symptoms",
    de: "Grund für den Besuch / Symptome",
    nl: "Reden van bezoek / symptomen"
  },
  "Clinical Notes / Special Requests (Optional)": {
    en: "Clinical Notes / Special Requests (Optional)",
    de: "Klinische Notizen / Sonderwünsche (optional)",
    nl: "Klinische notities / speciale verzoeken (optioneel)"
  },
  "New Appointment Date *": {
    en: "New Appointment Date *",
    de: "Neues Termindatum *",
    nl: "Nieuwe afspraakdatum *"
  },
  "Select New Available Slot *": {
    en: "Select New Available Slot *",
    de: "Neues verfügbares Zeitfenster auswählen *",
    nl: "Selecteer nieuw beschikbaar tijdslot *"
  },
  "Cancel Appointment": {
    en: "Cancel Appointment",
    de: "Termin absagen",
    nl: "Afspraak annuleren"
  },
  "This will release the doctor slot back to the available pool.": {
    en: "This will release the doctor slot back to the available pool.",
    de: "Dadurch wird das Arztzeitfenster wieder freigegeben.",
    nl: "Hiermee wordt het tijdslot weer vrijgegeven."
  },
  "Cancellation Reason *": {
    en: "Cancellation Reason *",
    de: "Stornierungsgrund *",
    nl: "Annuleringsreden *"
  },
  "Keep Appointment": {
    en: "Keep Appointment",
    de: "Termin behalten",
    nl: "Afspraak behouden"
  },
  "Scheduled Working Days": {
    en: "Scheduled Working Days",
    de: "Geplante Arbeitstage",
    nl: "Geplande werkdagen"
  },
  "Shift Start Time *": {
    en: "Shift Start Time *",
    de: "Schichtbeginn *",
    nl: "Starttijd dienst *"
  },
  "Shift End Time *": {
    en: "Shift End Time *",
    de: "Schichtende *",
    nl: "Eindtijd dienst *"
  },
  "Break Start Time": {
    en: "Break Start Time",
    de: "Pausenbeginn",
    nl: "Starttijd pauze"
  },
  "Break End Time": {
    en: "Break End Time",
    de: "Pausenende",
    nl: "Eindtijd pauze"
  },
  "Slot Duration (Minutes) *": {
    en: "Slot Duration (Minutes) *",
    de: "Dauer des Zeitfensters (Minuten) *",
    nl: "Duur van tijdslot (minuten) *"
  },
  "Max Appointments Per Day": {
    en: "Max Appointments Per Day",
    de: "Max. Termine pro Tag",
    nl: "Max. afspraken per dag"
  },
  "Availability Status": {
    en: "Availability Status",
    de: "Verfügbarkeitsstatus",
    nl: "Beschikbaarheidsstatus"
  },
  "Block Reason (Displayed to Patients)": {
    en: "Block Reason (Displayed to Patients)",
    de: "Sperrgrund (für Patienten angezeigt)",
    nl: "Blokkeerreden (weergegeven aan patiënten)"
  },
  "Save Availability Schedule": {
    en: "Save Availability Schedule",
    de: "Verfügbarkeitsplan speichern",
    nl: "Beschikbaarheidsrooster opslaan"
  },
  "Check In": {
    en: "Check In",
    de: "Einchecken",
    nl: "Inchecken"
  },
  "Monday": { en: "Monday", de: "Montag", nl: "Maandag" },
  "Tuesday": { en: "Tuesday", de: "Dienstag", nl: "Dinsdag" },
  "Wednesday": { en: "Wednesday", de: "Mittwoch", nl: "Woensdag" },
  "Thursday": { en: "Thursday", de: "Donnerstag", nl: "Donderdag" },
  "Friday": { en: "Friday", de: "Freitag", nl: "Vrijdag" },
  "Saturday": { en: "Saturday", de: "Samstag", nl: "Zaterdag" },
  "Sunday": { en: "Sunday", de: "Sonntag", nl: "Zondag" },
  "Scheduled": { en: "Scheduled", de: "Geplant", nl: "Gepland" },
  "Confirmed": { en: "Confirmed", de: "Bestätigt", nl: "Bevestigd" },
  "Checked-in": { en: "Checked-in", de: "Eingecheckt", nl: "Ingecheckt" },
  "In Consultation": { en: "In Consultation", de: "In Konsultation", nl: "In consult" },
  "Completed": { en: "Completed", de: "Abgeschlossen", nl: "Voltooid" },
  "Cancelled": { en: "Cancelled", de: "Abgesagt", nl: "Geannuleerd" },
  "No-show": { en: "No-show", de: "Nicht erschienen", nl: "Niet verschenen" },
  "General": { en: "General", de: "Allgemein", nl: "Algemeen" },
  "Follow-up": { en: "Follow-up", de: "Nachsorge", nl: "Follow-up" },
  "Emergency": { en: "Emergency", de: "Notfall", nl: "Spoedgeval" },
  "Routine Checkup": { en: "Routine Checkup", de: "Routineuntersuchung", nl: "Routinecontrole" },
  "Telehealth": { en: "Telehealth", de: "Telemedizin", nl: "Telezorg" },
  "No availability configured for this doctor on": {
    en: "No availability configured for this doctor on",
    de: "Keine Verfügbarkeit für diesen Arzt konfiguriert am",
    nl: "Geen beschikbaarheid geconfigureerd voor deze arts op"
  },
  "No availability configured on this date.": {
    en: "No availability configured on this date.",
    de: "An diesem Datum ist keine Verfügbarkeit konfiguriert.",
    nl: "Geen beschikbaarheid geconfigureerd op deze datum."
  },
  "No availability profile found.": {
    en: "No availability profile found.",
    de: "Kein Verfügbarkeitsprofil gefunden.",
    nl: "Geen beschikbaarheidsprofiel gevonden."
  },
  "This appointment slot is no longer available. Please select another slot.": {
    en: "This appointment slot is no longer available. Please select another slot.",
    de: "Dieses Terminzeitfenster ist nicht mehr verfügbar. Bitte wählen Sie ein anderes Zeitfenster.",
    nl: "Dit afspraaktijdslot is niet langer beschikbaar. Selecteer een ander tijdslot."
  },
  "Slot Conflict": {
    en: "Slot Conflict",
    de: "Zeitfenster-Konflikt",
    nl: "Tijdslotconflict"
  },
  "Booking Failed": {
    en: "Booking Failed",
    de: "Buchung fehlgeschlagen",
    nl: "Boeking mislukt"
  },
  "Slot Unavailable": {
    en: "Slot Unavailable",
    de: "Zeitfenster nicht verfügbar",
    nl: "Tijdslot niet beschikbaar"
  },
  "Reschedule Failed": {
    en: "Reschedule Failed",
    de: "Verschieben fehlgeschlagen",
    nl: "Verplaatsen mislukt"
  },
  "The chosen slot is already booked. Please pick an alternative slot.": {
    en: "The chosen slot is already booked. Please pick an alternative slot.",
    de: "Das gewählte Zeitfenster ist bereits gebucht. Bitte wählen Sie eine Alternative.",
    nl: "Het gekozen slot is al geboekt. Kies een alternatief slot."
  }
};

for (const [key, trans] of Object.entries(appointmentPhrases)) {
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

console.log('Appended appointment phrases! Keys count in en.json:', Object.keys(en).length);


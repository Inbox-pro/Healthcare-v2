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

const patientViewPhrases = {
  "Please provide a valid contact phone number.": {
    en: "Please provide a valid contact phone number.",
    de: "Bitte geben Sie eine gültige Telefonnummer an.",
    nl: "Geef een geldig telefoonnummer op."
  },
  "Profile Updated": {
    en: "Profile Updated",
    de: "Profil aktualisiert",
    nl: "Profiel bijgewerkt"
  },
  "Your personal contact details and emergency contact have been updated.": {
    en: "Your personal contact details and emergency contact have been updated.",
    de: "Ihre persönlichen Kontaktdaten und der Notfallkontakt wurden aktualisiert.",
    nl: "Uw persoonlijke contactgegevens en noodcontact zijn bijgewerkt."
  },
  "Time Slot Required": {
    en: "Time Slot Required",
    de: "Zeitfenster erforderlich",
    nl: "Tijdslot vereist"
  },
  "Please select an available appointment slot.": {
    en: "Please select an available appointment slot.",
    de: "Bitte wählen Sie ein verfügbares Terminfenster aus.",
    nl: "Selecteer een beschikbaar afspraakslot."
  },
  "Appointment Booked": {
    en: "Appointment Booked",
    de: "Termin gebucht",
    nl: "Afspraak geboekt"
  },
  "Booking Error": {
    en: "Booking Error",
    de: "Buchungsfehler",
    nl: "Boekingsfout"
  },
  "Failed to book appointment with server.": {
    en: "Failed to book appointment with server.",
    de: "Terminbuchung auf dem Server fehlgeschlagen.",
    nl: "Afspraak boeken op de server mislukt."
  },
  "Payment Processed": {
    en: "Payment Processed",
    de: "Zahlung verarbeitet",
    nl: "Betaling verwerkt"
  },
  "recorded via": {
    en: "recorded via",
    de: "erfasst über",
    nl: "geregistreerd via"
  },
  "Thank you!": {
    en: "Thank you!",
    de: "Vielen Dank!",
    nl: "Dank u!"
  },
  "Title Required": {
    en: "Title Required",
    de: "Titel erforderlich",
    nl: "Titel vereist"
  },
  "Please enter a document title.": {
    en: "Please enter a document title.",
    de: "Bitte geben Sie einen Dokumenttitel ein.",
    nl: "Voer een documenttitel in."
  },
  "Document Saved": {
    en: "Document Saved",
    de: "Dokument gespeichert",
    nl: "Document opgeslagen"
  },
  "uploaded to your personal medical file.": {
    en: "uploaded to your personal medical file.",
    de: "in Ihre persönliche Krankenakte hochgeladen.",
    nl: "geüpload naar uw persoonlijke medische dossier."
  },
  "Patient ID:": {
    en: "Patient ID:",
    de: "Patienten-ID:",
    nl: "Patiënt-ID:"
  },
  "Blood Group:": {
    en: "Blood Group:",
    de: "Blutgruppe:",
    nl: "Bloedgroep:"
  },
  "years old": {
    en: "years old",
    de: "Jahre alt",
    nl: "jaar oud"
  },
  "Phone:": {
    en: "Phone:",
    de: "Telefon:",
    nl: "Telefoon:"
  },
  "Email:": {
    en: "Email:",
    de: "E-Mail:",
    nl: "E-mail:"
  },
  "Edit Personal Details": {
    en: "Edit Personal Details",
    de: "Persönliche Daten bearbeiten",
    nl: "Persoonlijke gegevens bewerken"
  },
  "Print Records": {
    en: "Print Records",
    de: "Unterlagen drucken",
    nl: "Dossiers afdrukken"
  },
  "My Profile": {
    en: "My Profile",
    de: "Mein Profil",
    nl: "Mijn profiel"
  },
  "My Appointments": {
    en: "My Appointments",
    de: "Meine Termine",
    nl: "Mijn afspraken"
  },
  "My Consultations": {
    en: "My Consultations",
    de: "Meine Konsultationen",
    nl: "Mijn consulten"
  },
  "My Prescriptions": {
    en: "My Prescriptions",
    de: "Meine Rezepte",
    nl: "Mijn recepten"
  },
  "My Laboratory Reports": {
    en: "My Laboratory Reports",
    de: "Meine Laborberichte",
    nl: "Mijn laboratoriumrapporten"
  },
  "My Radiology Reports": {
    en: "My Radiology Reports",
    de: "Meine Radiologieberichte",
    nl: "Mijn radiologierapporten"
  },
  "My IPD Information": {
    en: "My IPD Information",
    de: "Meine stationären Informationen",
    nl: "Mijn opnamegegevens"
  },
  "My Emergency Information": {
    en: "My Emergency Information",
    de: "Meine Notfallinformationen",
    nl: "Mijn spoedinformatie"
  },
  "My Bed Information": {
    en: "My Bed Information",
    de: "Meine Betteninformationen",
    nl: "Mijn bedinformatie"
  },
  "My Billing": {
    en: "My Billing",
    de: "Meine Abrechnung",
    nl: "Mijn facturatie"
  },
  "My Insurance": {
    en: "My Insurance",
    de: "Meine Versicherung",
    nl: "Mijn verzekering"
  },
  "My Documents": {
    en: "My Documents",
    de: "Meine Dokumente",
    nl: "Mijn documenten"
  },
  "My Reports": {
    en: "My Reports",
    de: "Meine Berichte",
    nl: "Mijn rapporten"
  },
  "Personal Demographics": {
    en: "Personal Demographics",
    de: "Persönliche Demografie",
    nl: "Persoonlijke demografie"
  },
  "Read-Only Demographics": {
    en: "Read-Only Demographics",
    de: "Schreibgeschützte Demografie",
    nl: "Alleen-lezen demografie"
  },
  "Patient Identifier:": {
    en: "Patient Identifier:",
    de: "Patientenkennung:",
    nl: "Patiëntidentificatie:"
  },
  "Full Name:": {
    en: "Full Name:",
    de: "Vollständiger Name:",
    nl: "Volledige naam:"
  },
  "Date of Birth:": {
    en: "Date of Birth:",
    de: "Geburtsdatum:",
    nl: "Geboortedatum:"
  },
  "yrs": {
    en: "yrs",
    de: "Jahre",
    nl: "jr"
  },
  "Gender / Blood:": {
    en: "Gender / Blood:",
    de: "Geschlecht / Blut:",
    nl: "Geslacht / Bloed:"
  },
  "Registered Date:": {
    en: "Registered Date:",
    de: "Registrierungsdatum:",
    nl: "Registratiedatum:"
  },
  "Contact Information": {
    en: "Contact Information",
    de: "Kontaktinformationen",
    nl: "Contactgegevens"
  },
  "Designated Contact:": {
    en: "Designated Contact:",
    de: "Benannter Kontakt:",
    nl: "Aangewezen contactpersoon:"
  },
  "Not provided": {
    en: "Not provided",
    de: "Nicht angegeben",
    nl: "Niet verstrekt"
  },
  "Relationship:": {
    en: "Relationship:",
    de: "Beziehung:",
    nl: "Relatie:"
  },
  "Emergency Phone:": {
    en: "Emergency Phone:",
    de: "Notfalltelefon:",
    nl: "Noodtelefoon:"
  },
  "Known Allergies (Documented)": {
    en: "Known Allergies (Documented)",
    de: "Bekannte Allergien (dokumentiert)",
    nl: "Bekende allergieën (gedocumenteerd)"
  },
  "No known allergies documented.": {
    en: "No known allergies documented.",
    de: "Keine bekannten Allergien dokumentiert.",
    nl: "Geen bekende allergieën gedocumenteerd."
  },
  "Chronic Medical Conditions": {
    en: "Chronic Medical Conditions",
    de: "Chronische Erkrankungen",
    nl: "Chronische aandoeningen"
  },
  "No chronic medical conditions listed.": {
    en: "No chronic medical conditions listed.",
    de: "Keine chronischen Erkrankungen aufgeführt.",
    nl: "Geen chronische aandoeningen vermeld."
  },
  "Scheduled & Past Clinical Appointments": {
    en: "Scheduled & Past Clinical Appointments",
    de: "Geplante und vergangene klinische Termine",
    nl: "Geplande en eerdere klinische afspraken"
  },
  "Book New Appointment": {
    en: "Book New Appointment",
    de: "Neuen Termin buchen",
    nl: "Nieuwe afspraak boeken"
  },
  "No appointments scheduled": {
    en: "No appointments scheduled",
    de: "Keine Termine geplant",
    nl: "Geen afspraken gepland"
  },
  "Click \"Book New Appointment\" to schedule a visit with our specialist doctors.": {
    en: "Click \"Book New Appointment\" to schedule a visit with our specialist doctors.",
    de: "Klicken Sie auf \"Neuen Termin buchen\", um einen Besuch bei unseren Fachärzten zu vereinbaren.",
    nl: "Klik op \"Nieuwe afspraak boeken\" om een bezoek bij onze specialisten te plannen."
  },
  "General Health Consultation": {
    en: "General Health Consultation",
    de: "Allgemeine Gesundheitsberatung",
    nl: "Algemeen gezondheidsconsult"
  },
  "Doctor Clinical Consultations & Visit Notes": {
    en: "Doctor Clinical Consultations & Visit Notes",
    de: "Klinische Arztkonsultationen & Besuchsnotizen",
    nl: "Klinische artsconsulten & bezoeknotities"
  },
  "No consultation records on file": {
    en: "No consultation records on file",
    de: "Keine Konsultationsunterlagen vorhanden",
    nl: "Geen consultdossiers aanwezig"
  },
  "Clinical notes are created and signed by attending physicians during visits.": {
    en: "Clinical notes are created and signed by attending physicians during visits.",
    de: "Klinische Notizen werden während der Besuche von den behandelnden Ärzten erstellt und unterzeichnet.",
    nl: "Klinische notities worden tijdens bezoeken opgesteld en ondertekend door behandelend artsen."
  },
  "Consultation with": {
    en: "Consultation with",
    de: "Konsultation bei",
    nl: "Consult bij"
  },
  "Print Consultation Note": {
    en: "Print Consultation Note",
    de: "Konsultationsnotiz drucken",
    nl: "Consultnotitie afdrukken"
  },
  "Chief Complaint:": {
    en: "Chief Complaint:",
    de: "Hauptbeschwerde:",
    nl: "Hoofdklacht:"
  },
  "Routine follow-up": {
    en: "Routine follow-up",
    de: "Routinemäßige Nachsorge",
    nl: "Routinematige follow-up"
  },
  "Clinical Summary & Recommendations:": {
    en: "Clinical Summary & Recommendations:",
    de: "Klinische Zusammenfassung & Empfehlungen:",
    nl: "Klinische samenvatting & aanbevelingen:"
  },
  "Patient evaluated and advised on chronic care management. Normal hemodynamics maintained. Continue prescribed therapy.": {
    en: "Patient evaluated and advised on chronic care management. Normal hemodynamics maintained. Continue prescribed therapy.",
    de: "Patient untersucht und bezüglich chronischer Pflege beraten. Normale Hämodynamik beibehalten. Verordnete Therapie fortsetzen.",
    nl: "Patiënt onderzocht en geadviseerd over chronische zorg. Normale hemodynamiek behouden. Voorgeschreven therapie voortzetten."
  },
  "Electronic Prescriptions (Rx)": {
    en: "Electronic Prescriptions (Rx)",
    de: "Elektronische Rezepte (Rx)",
    nl: "Elektronische recepten (Rx)"
  },
  "No active prescriptions": {
    en: "No active prescriptions",
    de: "Keine aktiven Rezepte",
    nl: "Geen actieve recepten"
  },
  "Your doctor's prescribed medications and dosage directions will appear here.": {
    en: "Your doctor's prescribed medications and dosage directions will appear here.",
    de: "Die von Ihrem Arzt verordneten Medikamente und Dosierungsanweisungen werden hier angezeigt.",
    nl: "De door uw arts voorgeschreven medicijnen en doseringsinstructies verschijnen hier."
  },
  "Dispensed": {
    en: "Dispensed",
    de: "Ausgegeben",
    nl: "Uitgegeven"
  },
  "Active / Awaiting Dispense": {
    en: "Active / Awaiting Dispense",
    de: "Aktiv / Wartet auf Ausgabe",
    nl: "Actief / Wacht op uitgifte"
  },
  "Prescribed by": {
    en: "Prescribed by",
    de: "Verschrieben von",
    nl: "Voorgeschreven door"
  },
  "Diagnosis:": {
    en: "Diagnosis:",
    de: "Diagnose:",
    nl: "Diagnose:"
  },
  "Print Rx Slip": {
    en: "Print Rx Slip",
    de: "Rezeptschein drucken",
    nl: "Receptstrook afdrukken"
  },
  "Prescribed Medications": {
    en: "Prescribed Medications",
    de: "Verschriebene Medikamente",
    nl: "Voorgeschreven medicijnen"
  },
  "Laboratory & Pathology Diagnostic Reports": {
    en: "Laboratory & Pathology Diagnostic Reports",
    de: "Labor- & Pathologie-Diagnoseberichte",
    nl: "Laboratorium- & pathologierapporten"
  },
  "No laboratory test orders found": {
    en: "No laboratory test orders found",
    de: "Keine Laboruntersuchungsaufträge gefunden",
    nl: "Geen laboratoriumopdrachten gevonden"
  },
  "Pathology orders and verified test result panels will be listed here.": {
    en: "Pathology orders and verified test result panels will be listed here.",
    de: "Pathologieaufträge und überprüfte Testergebnisfelder werden hier aufgeführt.",
    nl: "Pathologieopdrachten en geverifieerde testresultaten worden hier weergegeven."
  },
  "Print Lab Report": {
    en: "Print Lab Report",
    de: "Laborbericht drucken",
    nl: "Laboratoriumrapport afdrukken"
  },
  "Test Parameter": {
    en: "Test Parameter",
    de: "Testparameter",
    nl: "Testparameter"
  },
  "Result Value": {
    en: "Result Value",
    de: "Ergebniswert",
    nl: "Resultaatwaarde"
  },
  "Reference Range": {
    en: "Reference Range",
    de: "Referenzbereich",
    nl: "Referentiewaarden"
  },
  "Abnormal": {
    en: "Abnormal",
    de: "Auffällig",
    nl: "Afwijkend"
  },
  "Normal": {
    en: "Normal",
    de: "Normal",
    nl: "Normaal"
  },
  "Sample currently in processing in diagnostic laboratory.": {
    en: "Sample currently in processing in diagnostic laboratory.",
    de: "Probe befindet sich derzeit in Bearbeitung im Diagnostiklabor.",
    nl: "Monster is momenteel in behandeling in het laboratorium."
  },
  "Radiology & PACS Imaging Reports": {
    en: "Radiology & PACS Imaging Reports",
    de: "Radiologie- & PACS-Bildgebungsberichte",
    nl: "Radiologie- & PACS-beeldvormingsrapporten"
  },
  "No radiology scan orders found": {
    en: "No radiology scan orders found",
    de: "Keine radiologischen Scanaufträge gefunden",
    nl: "Geen radiologiescanopdrachten gevonden"
  },
  "Digital X-Ray, CT, and MRI scan impressions will be displayed here.": {
    en: "Digital X-Ray, CT, and MRI scan impressions will be displayed here.",
    de: "Digitale Röntgen-, CT- und MRT-Scaneindrücke werden hier angezeigt.",
    nl: "Digitale röntgen-, CT- en MRI-scanimpressies worden hier weergegeven."
  },
  "Performed on": {
    en: "Performed on",
    de: "Durchgeführt am",
    nl: "Uitgevoerd op"
  },
  "Print Scan Report": {
    en: "Print Scan Report",
    de: "Scanbericht drucken",
    nl: "Scanrapport afdrukken"
  },
  "Radiologist Impression:": {
    en: "Radiologist Impression:",
    de: "Radiologische Beurteilung:",
    nl: "Radiologische beoordeling:"
  },
  "Detailed Diagnostic Findings:": {
    en: "Detailed Diagnostic Findings:",
    de: "Detaillierte diagnostische Befunde:",
    nl: "Gedetailleerde diagnostische bevindingen:"
  },
  "Inpatient Admissions & Hospital Stay History": {
    en: "Inpatient Admissions & Hospital Stay History",
    de: "Stationäre Aufnahmen & Krankenhausaufenthaltsverlauf",
    nl: "Klinische opnames & verblijfsgeschiedenis"
  },
  "No inpatient admission records": {
    en: "No inpatient admission records",
    de: "Keine stationären Aufnahmeakten",
    nl: "Geen klinische opnamedossiers"
  },
  "Ward stays, room allocations, and discharge summaries are recorded here.": {
    en: "Ward stays, room allocations, and discharge summaries are recorded here.",
    de: "Stationsaufenthalte, Zimmerzuweisungen und Entlassungsberichte werden hier erfasst.",
    nl: "Afdelingsverblijven, kamertoewijzingen en ontslagbrieven worden hier geregistreerd."
  },
  "Attending Doctor:": {
    en: "Attending Doctor:",
    de: "Behandelnder Arzt:",
    nl: "Behandelend arts:"
  },
  "Admitted:": {
    en: "Admitted:",
    de: "Aufgenommen:",
    nl: "Opgenomen:"
  },
  "Admission Reason": {
    en: "Admission Reason",
    de: "Aufnahmegrund",
    nl: "Opnamereden"
  },
  "Attendant & TPA Coverage": {
    en: "Attendant & TPA Coverage",
    de: "Begleitperson & TPA-Deckung",
    nl: "Begeleider & TPA-dekking"
  },
  "Insurance Pre-authorized": {
    en: "Insurance Pre-authorized",
    de: "Versicherung vorab autorisiert",
    nl: "Verzekering vooraf geautoriseerd"
  },
  "Self-Paying": {
    en: "Self-Paying",
    de: "Selbstzahler",
    nl: "Zelfbetalend"
  },
  "Discharge Summary Finalized": {
    en: "Discharge Summary Finalized",
    de: "Entlassungsbericht fertiggestellt",
    nl: "Ontslagbrief afgerond"
  },
  "Print Discharge Summary →": {
    en: "Print Discharge Summary →",
    de: "Entlassungsbericht drucken →",
    nl: "Ontslagbrief afdrukken →"
  },
  "Emergency Trauma & Acute Care Records": {
    en: "Emergency Trauma & Acute Care Records",
    de: "Notfalltrauma- & Akutversorgungsakten",
    nl: "Spoedtrauma- & acute zorgdossiers"
  },
  "No emergency triage events recorded": {
    en: "No emergency triage events recorded",
    de: "Keine Notfall-Triage-Ereignisse erfasst",
    nl: "Geen spoedtriage-gebeurtenissen geregistreerd"
  },
  "Emergency department admissions, vitals, and acute care events will appear here.": {
    en: "Emergency department admissions, vitals, and acute care events will appear here.",
    de: "Notaufnahme-Aufnahmen, Vitalwerte und Akutversorgungsereignisse werden hier angezeigt.",
    nl: "Spoedeisende hulp-opnames, vitale functies en acute zorggebeurtenissen verschijnen hier."
  },
  "Priority:": {
    en: "Priority:",
    de: "Priorität:",
    nl: "Prioriteit:"
  },
  "Arrival:": {
    en: "Arrival:",
    de: "Ankunft:",
    nl: "Aankomst:"
  },
  "Attending:": {
    en: "Attending:",
    de: "Behandelnd:",
    nl: "Behandelend:"
  },
  "Bay:": {
    en: "Bay:",
    de: "Liegeplatz:",
    nl: "Plek:"
  },
  "Status:": {
    en: "Status:",
    de: "Status:",
    nl: "Status:"
  },
  "Blood Pressure": {
    en: "Blood Pressure",
    de: "Blutdruck",
    nl: "Bloeddruk"
  },
  "Heart Pulse": {
    en: "Heart Pulse",
    de: "Herzpuls",
    nl: "Hartslag"
  },
  "Oxygen SpO2": {
    en: "Oxygen SpO2",
    de: "Sauerstoff SpO2",
    nl: "Zuurstof SpO2"
  },
  "Temperature": {
    en: "Temperature",
    de: "Temperatur",
    nl: "Temperatuur"
  },
  "Inpatient Bed Allocation & Room Details": {
    en: "Inpatient Bed Allocation & Room Details",
    de: "Stationäre Bettenzuweisung & Zimmerdetails",
    nl: "Klinische bedtoewijzing & kamerdetails"
  },
  "Active Inpatient Bed": {
    en: "Active Inpatient Bed",
    de: "Aktives stationäres Bett",
    nl: "Actief klinisch bed"
  },
  "Rate:": {
    en: "Rate:",
    de: "Tarif:",
    nl: "Tarief:"
  },
  "/ day": {
    en: "/ day",
    de: "/ Tag",
    nl: "/ dag"
  },
  "Admission Date": {
    en: "Admission Date",
    de: "Aufnahmedatum",
    nl: "Opnamedatum"
  },
  "Current Inpatient": {
    en: "Current Inpatient",
    de: "Derzeit stationär",
    nl: "Huidige klinische opname"
  },
  "Attending Team": {
    en: "Attending Team",
    de: "Behandlungsteam",
    nl: "Behandelteam"
  },
  "Duty Specialist & Senior Nurse": {
    en: "Duty Specialist & Senior Nurse",
    de: "Diensthabender Facharzt & Oberschwester",
    nl: "Dienstdoend specialist & hoofdvpk."
  },
  "Bed Amenities": {
    en: "Bed Amenities",
    de: "Bettausstattung",
    nl: "Bedvoorzieningen"
  },
  "Oxygen Supported • Nurse Call": {
    en: "Oxygen Supported • Nurse Call",
    de: "Sauerstoffversorgt • Schwesternruf",
    nl: "Zuurstofvoorziening • Verpleegoproep"
  },
  "No active inpatient bed currently allocated": {
    en: "No active inpatient bed currently allocated",
    de: "Derzeit kein aktives stationäres Bett zugewiesen",
    nl: "Momenteel geen actief klinisch bed toegewezen"
  },
  "You are currently registered as an outpatient. Inpatient beds are allocated upon admission to the ward or ICU by clinical triage staff.": {
    en: "You are currently registered as an outpatient. Inpatient beds are allocated upon admission to the ward or ICU by clinical triage staff.",
    de: "Sie sind derzeit als ambulanter Patient registriert. Stationäre Betten werden bei Aufnahme auf die Station oder Intensivstation durch das Triagepersonal zugewiesen.",
    nl: "U staat momenteel geregistreerd als poliklinische patiënt. Klinische bedden worden bij opname op de afdeling of IC toegewezen door het triagepersoneel."
  },
  "Personal Hospital Billing Invoices & Payments": {
    en: "Personal Hospital Billing Invoices & Payments",
    de: "Persönliche Krankenhausrechnungen & Zahlungen",
    nl: "Persoonlijke ziekenhuisfacturen & betalingen"
  },
  "Total Invoiced": {
    en: "Total Invoiced",
    de: "Gesamt in Rechnung gestellt",
    nl: "Totaal gefactureerd"
  },
  "Total Settled": {
    en: "Total Settled",
    de: "Gesamt beglichen",
    nl: "Totaal voldaan"
  },
  "Outstanding Balance": {
    en: "Outstanding Balance",
    de: "Ausstehender Saldo",
    nl: "Openstaand saldo"
  },
  "No invoices generated": {
    en: "No invoices generated",
    de: "Keine Rechnungen erstellt",
    nl: "Geen facturen aangemaakt"
  },
  "Your hospital invoices, prescription bills, and payment receipts will appear here.": {
    en: "Your hospital invoices, prescription bills, and payment receipts will appear here.",
    de: "Ihre Krankenhausrechnungen, Rezeptgebühren und Zahlungsbelege werden hier angezeigt.",
    nl: "Uw ziekenhuisfacturen, receptrekeningen en betalingsbewijzen verschijnen hier."
  },
  "Payment Method:": {
    en: "Payment Method:",
    de: "Zahlungsmethode:",
    nl: "Betaalmethode:"
  },
  "Balance:": {
    en: "Balance:",
    de: "Saldo:",
    nl: "Saldo:"
  },
  "Online": {
    en: "Online",
    de: "Online",
    nl: "Online"
  },
  "Print Receipt": {
    en: "Print Receipt",
    de: "Quittung drucken",
    nl: "Kassabon afdrukken"
  },
  "Primary Health Insurance Policy": {
    en: "Primary Health Insurance Policy",
    de: "Hauptkrankenversicherungspolice",
    nl: "Primaire zorgverzekeringspolis"
  },
  "Active Policy": {
    en: "Active Policy",
    de: "Aktive Police",
    nl: "Actieve polis"
  },
  "Insurance Provider": {
    en: "Insurance Provider",
    de: "Versicherungsanbieter",
    nl: "Verzekeraar"
  },
  "Policy / Member ID": {
    en: "Policy / Member ID",
    de: "Police / Mitgliedsnummer",
    nl: "Polis- / lidnummer"
  },
  "Coverage Validity": {
    en: "Coverage Validity",
    de: "Deckungsgültigkeit",
    nl: "Dekking geldig tot"
  },
  "Valid thru Dec 2027": {
    en: "Valid thru Dec 2027",
    de: "Gültig bis Dez. 2027",
    nl: "Geldig t/m dec 2027"
  },
  "Cashless Hospitalization": {
    en: "Cashless Hospitalization",
    de: "Bargeldlose Hospitalisierung",
    nl: "Contantloze ziekenhuisopname"
  },
  "Pre-Authorized": {
    en: "Pre-Authorized",
    de: "Vorab autorisiert",
    nl: "Vooraf geautoriseerd"
  },
  "Filed Insurance Claims": {
    en: "Filed Insurance Claims",
    de: "Eingereichte Versicherungsansprüche",
    nl: "Ingediende verzekeringsclaims"
  },
  "No active insurance claims filed for your account.": {
    en: "No active insurance claims filed for your account.",
    de: "Keine aktiven Versicherungsansprüche für Ihr Konto eingereicht.",
    nl: "Geen actieve verzekeringsclaims ingediend voor uw account."
  },
  "Submitted on": {
    en: "Submitted on",
    de: "Eingereicht am",
    nl: "Ingediend op"
  },
  "Remarks:": {
    en: "Remarks:",
    de: "Bemerkungen:",
    nl: "Opmerkingen:"
  },
  "Claimed:": {
    en: "Claimed:",
    de: "Beansprucht:",
    nl: "Geclaimd:"
  },
  "Approved:": {
    en: "Approved:",
    de: "Genehmigt:",
    nl: "Goedgekeurd:"
  },
  "Electronic Health Documents & Uploads": {
    en: "Electronic Health Documents & Uploads",
    de: "Elektronische Gesundheitsdokumente & Uploads",
    nl: "Elektronische gezondheidsdocumenten & uploads"
  },
  "Upload Document": {
    en: "Upload Document",
    de: "Dokument hochladen",
    nl: "Document uploaden"
  },
  "No documents found": {
    en: "No documents found",
    de: "Keine Dokumente gefunden",
    nl: "Geen documenten gevonden"
  },
  "Upload your ID cards, insurance policies, and previous hospital records.": {
    en: "Upload your ID cards, insurance policies, and previous hospital records.",
    de: "Laden Sie Ihre Ausweise, Versicherungspolicen und frühere Krankenhausakten hoch.",
    nl: "Upload uw identiteitsbewijzen, verzekeringspolissen en eerdere ziekenhuisdossiers."
  },
  "Uploaded:": {
    en: "Uploaded:",
    de: "Hochgeladen:",
    nl: "Geüpload:"
  },
  "Verified": {
    en: "Verified",
    de: "Verifiziert",
    nl: "Geverifieerd"
  },
  "Personal Health Analytics & Clinical History Summary": {
    en: "Personal Health Analytics & Clinical History Summary",
    de: "Persönliche Gesundheitsanalysen & Zusammenfassung der Krankengeschichte",
    nl: "Persoonlijke gezondheidsanalyses & samenvatting van de medische voorgeschiedenis"
  },
  "Consolidated health history across consultations, admissions, diagnostic tests, and medication fulfillment.": {
    en: "Consolidated health history across consultations, admissions, diagnostic tests, and medication fulfillment.",
    de: "Konsolidierte Gesundheitshistorie über Konsultationen, Aufnahmen, diagnostische Tests und Medikamentenausgaben hinweg.",
    nl: "Geconsolideerde gezondheidsgeschiedenis van consulten, opnames, diagnostische testen en medicatieverstrekkingen."
  },
  "Export Health Summary": {
    en: "Export Health Summary",
    de: "Gesundheitszusammenfassung exportieren",
    nl: "Gezondheidssamenvatting exporteren"
  },
  "Clinical Visits": {
    en: "Clinical Visits",
    de: "Klinische Besuche",
    nl: "Klinische bezoeken"
  },
  "100% Attended": {
    en: "100% Attended",
    de: "100% Wahrgenommen",
    nl: "100% Bijgewoond"
  },
  "Active Rx Therapy": {
    en: "Active Rx Therapy",
    de: "Aktive Rx-Therapie",
    nl: "Actieve Rx-therapie"
  },
  "Diagnostic Tests": {
    en: "Diagnostic Tests",
    de: "Diagnostische Tests",
    nl: "Diagnostische testen"
  },
  "Lab & PACS Scans": {
    en: "Lab & PACS Scans",
    de: "Labor- & PACS-Scans",
    nl: "Lab- & PACS-scans"
  },
  "Inpatient Stays": {
    en: "Inpatient Stays",
    de: "Stationäre Aufenthalte",
    nl: "Klinische opnames"
  },
  "Ward Admissions": {
    en: "Ward Admissions",
    de: "Stationsaufnahmen",
    nl: "Afdelingsopnames"
  },
  "Update Personal Information": {
    en: "Update Personal Information",
    de: "Persönliche Daten aktualisieren",
    nl: "Persoonlijke gegevens bijwerken"
  },
  "Patient ID is immutable:": {
    en: "Patient ID is immutable:",
    de: "Patienten-ID ist unveränderlich:",
    nl: "Patiënt-ID is onveranderlijk:"
  },
  "Phone Number *": {
    en: "Phone Number *",
    de: "Telefonnummer *",
    nl: "Telefoonnummer *"
  },
  "Email Address *": {
    en: "Email Address *",
    de: "E-Mail-Adresse *",
    nl: "E-mailadres *"
  },
  "Residential Address": {
    en: "Residential Address",
    de: "Wohnadresse",
    nl: "Woonadres"
  },
  "Emergency Contact Details": {
    en: "Emergency Contact Details",
    de: "Notfallkontaktdaten",
    nl: "Gegevens noodcontact"
  },
  "Contact Name": {
    en: "Contact Name",
    de: "Kontaktname",
    nl: "Naam contactpersoon"
  },
  "Relationship": {
    en: "Relationship",
    de: "Beziehung",
    nl: "Relatie"
  },
  "Book Specialist Appointment": {
    en: "Book Specialist Appointment",
    de: "Facharzttermin buchen",
    nl: "Specialistenafspraak boeken"
  },
  "Select Specialist Doctor *": {
    en: "Select Specialist Doctor *",
    de: "Facharzt auswählen *",
    nl: "Selecteer specialist *"
  },
  "Preferred Time Slot *": {
    en: "Preferred Time Slot *",
    de: "Bevorzugtes Zeitfenster *",
    nl: "Voorkeurstijdslot *"
  },
  "Confirm Booking": {
    en: "Confirm Booking",
    de: "Buchung bestätigen",
    nl: "Boeking bevestigen"
  },
  "Online Payment Gateway": {
    en: "Online Payment Gateway",
    de: "Online-Zahlungs-Gateway",
    nl: "Online betaalgateway"
  },
  "Invoice:": {
    en: "Invoice:",
    de: "Rechnung:",
    nl: "Factuur:"
  },
  "Balance Due:": {
    en: "Balance Due:",
    de: "Fälliger Saldo:",
    nl: "Verschuldigd saldo:"
  },
  "Credit / Debit Card": {
    en: "Credit / Debit Card",
    de: "Kredit- / Debitkarte",
    nl: "Credit- / debetkaart"
  },
  "UPI / Instant Bank": {
    en: "UPI / Instant Bank",
    de: "UPI / Sofortüberweisung",
    nl: "UPI / Directe bankoverschrijving"
  },
  "Insurance Pre-Auth": {
    en: "Insurance Pre-Auth",
    de: "Versicherungs-Vorabautorisierung",
    nl: "Verzekering voorafgaande autorisatie"
  },
  "Cash at Hospital Cashier": {
    en: "Cash at Hospital Cashier",
    de: "Bargeld an der Krankenhauskasse",
    nl: "Contant bij ziekenhuiskassa"
  },
  "Pay Now": {
    en: "Pay Now",
    de: "Jetzt bezahlen",
    nl: "Nu betalen"
  },
  "Upload Personal Medical Document": {
    en: "Upload Personal Medical Document",
    de: "Persönliches medizinisches Dokument hochladen",
    nl: "Persoonlijk medisch document uploaden"
  },
  "Document Title *": {
    en: "Document Title *",
    de: "Dokumenttitel *",
    nl: "Documenttitel *"
  },
  "e.g. Previous Blood Test Report / ID Card": {
    en: "e.g. Previous Blood Test Report / ID Card",
    de: "z.B. Früherer Bluttestbericht / Ausweis",
    nl: "bijv. Eerder bloedtestrapport / ID-bewijs"
  },
  "Document Category": {
    en: "Document Category",
    de: "Dokumentenkategorie",
    nl: "Documentcategorie"
  },
  "Medical Report": {
    en: "Medical Report",
    de: "Medizinischer Bericht",
    nl: "Medisch rapport"
  },
  "ID Proof": {
    en: "ID Proof",
    de: "Identitätsnachweis",
    nl: "Identiteitsbewijs"
  },
  "Upload File": {
    en: "Upload File",
    de: "Datei hochladen",
    nl: "Bestand uploaden"
  }
};

for (const [key, trans] of Object.entries(patientViewPhrases)) {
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

console.log('Appended PersonalizedPatientView phrases! Total keys in en.json:', Object.keys(en).length);


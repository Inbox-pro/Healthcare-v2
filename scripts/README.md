# Reusable Project Scripts

This directory contains repository maintenance, development, and validation utility scripts.

## Directory Contents

| Script | Purpose | Usage |
|---|---|---|
| `build-i18n-dictionaries.cjs` | Rebuilds and syncs internationalization dictionaries across English, German, and Dutch. | `node scripts/build-i18n-dictionaries.cjs` |
| `extract-phrases.cjs` | Scans frontend UI modules and extracts static text strings into `extracted_phrases.json`. | `node scripts/extract-phrases.cjs` |
| `generate-test-env.cjs` | Generates secure cryptographic tokens and passwords for isolated staging/test environments. | `node scripts/generate-test-env.cjs` |
| `test-change-password-validation.cjs` | Validates password complexity, confirmation, and error handling rules. | `node scripts/test-change-password-validation.cjs` |
| `test-header-layout-and-scroll.cjs` | Audits the topbar/header layout, sticky positioning, elevation animations, and sidebar toggle sync. | `node scripts/test-header-layout-and-scroll.cjs` |
| `test-i18n-workflow.cjs` | End-to-end verification of the 3-language system (ENG, GER, DUT), dictionary parity, and language switching. | `node scripts/test-i18n-workflow.cjs` |
| `test-modal-centering-and-controls.cjs` | Checks modal view centering, z-index hierarchy, overlay opacity, and keyboard dismissal. | `node scripts/test-modal-centering-and-controls.cjs` |
| `test-patient-portal-redesign.cjs` | Validates patient portal component structure, styling consistency, and responsive layouts. | `node scripts/test-patient-portal-redesign.cjs` |
| `extracted_phrases.json` | JSON output artifact of extracted UI phrases for localization audits. | Data artifact |


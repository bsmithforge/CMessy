// All the words in the interface. Nothing is written directly in a screen.

import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    // Makes a misspelled name an error while writing the code.
    resources: { translation: typeof en }
  }
}

export async function loadText() {
  // Adding ?lang=test shows ⟦ţéšţ⟧ text, so anything that isn't translated stands out.
  const testing = new URLSearchParams(location.search).get('lang') === 'test'
  const language = testing ? 'en-XA' : 'en'
  const translation = testing ? (await import('./pretend.ts')).pretend(en) : en
  await i18next.use(initReactI18next).init({
    lng: language,
    resources: { [language]: { translation } },
    interpolation: { escapeValue: false },
  })
  document.documentElement.lang = language
}

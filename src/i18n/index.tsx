import React, { createContext, useContext } from 'react';
import type { Locale } from '@/types';
import { en } from './en';
import { fr, type Translations } from './fr';

interface I18nContextValue {
  locale: Locale;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'fr',
  t: fr,
});

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const t = locale === 'en' ? en : fr;
  return <I18nContext.Provider value={{ locale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

export function formatRelativeTime(unixSeconds: number | null, locale: Locale): string {
  if (!unixSeconds) {
    return locale === 'en' ? en.home.noCommitsYet : fr.home.noCommitsYet;
  }
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (diff < 10) {
    return locale === 'en' ? 'just now' : 'à l’instant';
  }
  if (diff < 60) {
    return locale === 'en' ? `${diff} seconds ago` : `il y a ${diff} s`;
  }
  const mins = Math.floor(diff / 60);
  if (mins < 60) {
    return locale === 'en' ? `${mins} min ago` : `il y a ${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return locale === 'en'
      ? `${hours} hour${hours > 1 ? 's' : ''} ago`
      : `il y a ${hours} h`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return locale === 'en' ? 'yesterday' : 'hier';
  }
  if (days < 30) {
    return locale === 'en' ? `${days} days ago` : `il y a ${days} j`;
  }
  const d = new Date(unixSeconds * 1000);
  return d.toLocaleDateString(locale === 'en' ? 'en-US' : 'fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

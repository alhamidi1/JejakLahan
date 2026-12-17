'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DICTIONARY, type DictKeys, type Lang } from '@/lib/i18n/dictionary';

interface LanguageContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (key: DictKeys) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key) => DICTIONARY.en[key],
});

export function LanguageProvider({
  initialLang = 'en',
  children,
}: {
  initialLang?: Lang;
  children: ReactNode;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('jl_lang');
      if (saved === 'en' || saved === 'id') {
        setLangState(saved);
        document.cookie = `jl_lang=${saved}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      // Ignore storage access issues
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem('jl_lang', next);
      document.cookie = `jl_lang=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // Ignore storage/cookie failures
    }
    router.refresh();
  };

  const t = (key: DictKeys): string => DICTIONARY[lang][key] ?? DICTIONARY.en[key];

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

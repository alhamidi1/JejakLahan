import { cookies } from 'next/headers';
import type { Lang } from './dictionary';

export async function getServerLang(): Promise<Lang> {
  try {
    const store = await cookies();
    return store.get('jl_lang')?.value === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

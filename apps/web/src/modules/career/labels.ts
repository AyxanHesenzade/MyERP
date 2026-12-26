import type { ContractType, InterviewResult, InterviewType, Language } from './types';

const options = <T extends string>(map: Record<T, string>) => (Object.keys(map) as T[]).map((value) => ({ value, label: map[value] }));

export const CONTRACT: Record<ContractType, string> = { unknown: 'Bilinmir', employment: 'Ştat', contractor: 'VÖEN ilə' };
export const INTERVIEW: Record<InterviewType, string> = { phone: 'Telefonla', online: 'Onlayn', onsite: 'Ofisdə' };
export const RESULT: Record<InterviewResult, string> = { passed: 'keçdin', failed: 'keçmədin', cancelled: 'ləğv olundu' };
export const LANGUAGE: Record<Language, string> = { az: 'Azərbaycan', en: 'İngilis', ru: 'Rus', tr: 'Türk', de: 'Alman' };
export const contractOptions = options(CONTRACT);
export const interviewOptions = options(INTERVIEW);
export const languageOptions = options(LANGUAGE);

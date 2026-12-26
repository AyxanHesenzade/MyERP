const KEY = 'company';
/** Girişdən əvvəl şirkətin adı serverdən soruşulmur, son girişdən qalır. */
export const rememberedCompany = () => localStorage.getItem(KEY) ?? 'Ayxan MMC';
export function rememberCompany(name: string) {
  localStorage.setItem(KEY, name);
  document.title = name;
}

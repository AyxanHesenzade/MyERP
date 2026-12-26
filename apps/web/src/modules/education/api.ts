import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';
import { plusDays, today } from '../../core/ui/dates';

export type Level = 'bachelor' | 'master' | 'phd' | 'course';
export interface Slot { weekday: number; startsAt: string; endsAt: string }
export interface Work {
  id: string; kind: 'exam' | 'assignment'; title: string; dueOn: string | null; startsAt: string | null; at: string | null;
  weight: string | null; score: string | null; done: boolean;
}
export interface Course {
  id: string; programId: string; name: string; teacher: string | null; term: string | null; link: string | null; note: string | null;
  startsOn: string | null; endsOn: string | null; grade: string | null; status: 'active' | 'finished'; average: string | null; slots: Slot[]; works: Work[];
}
export interface Program {
  id: string; level: Level; name: string; school: string; period: string | null; timezone: string; gpa: string | null;
  status: 'active' | 'finished' | 'dropped'; courses: Course[];
}
/** `day` universitetin günüdür, `startsAt` isə dəqiq andır və Bakı vaxtı ilə göstərilir. */
export interface Lesson {
  courseId: string; course: string; teacher: string | null; link: string | null; day: string; startsAt: string; endsAt: string;
  extra: boolean; cancelled: boolean; changeId: string | null;
}
export type ProgramInput = Omit<Program, 'id' | 'courses'>;
export type CourseInput = Omit<Course, 'id' | 'programId' | 'average' | 'works'>;
export type WorkInput = Omit<Work, 'id' | 'at'>;
export type ChangeInput = { kind: 'cancelled'; onDay: string } | { kind: 'extra'; onDay: string; startsAt: string; endsAt: string };

export const educationApi = {
  createProgram: (b: Partial<ProgramInput>) => http.post<{ id: string }>('/education/programs', b),
  updateProgram: ({ id, ...b }: { id: string } & Partial<ProgramInput>) => http.patch(`/education/programs/${id}`, b),
  deleteProgram: (id: string) => http.delete(`/education/programs/${id}`),
  createCourse: (b: Partial<CourseInput> & { programId: string }) => http.post<{ id: string }>('/education/courses', b),
  updateCourse: ({ id, ...b }: { id: string } & Partial<CourseInput>) => http.patch(`/education/courses/${id}`, b),
  deleteCourse: (id: string) => http.delete(`/education/courses/${id}`),
  addChange: ({ courseId, ...b }: { courseId: string } & ChangeInput) => http.post<{ id: string }>(`/education/courses/${courseId}/changes`, b),
  deleteChange: (id: string) => http.delete(`/education/changes/${id}`),
  createWork: ({ courseId, ...b }: { courseId: string } & Partial<WorkInput>) => http.post<{ id: string }>(`/education/courses/${courseId}/works`, b),
  updateWork: ({ id, ...b }: { id: string } & Partial<WorkInput>) => http.patch(`/education/works/${id}`, b),
  deleteWork: (id: string) => http.delete(`/education/works/${id}`),
};

export const usePrograms = () => useQuery({ queryKey: ['education', 'list'], queryFn: () => http.get<Program[]>('/education') });
/** Bu gündən başlayaraq `days` gün. */
export function useSchedule(days: number) {
  const from = today();
  const to = plusDays(from, days - 1);
  return useQuery({ queryKey: ['education', 'schedule', from, to], queryFn: () => http.get<Lesson[]>('/education/schedule', { from, to }) });
}

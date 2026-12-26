import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';
import type {
  Application, ApplicationDetail, ApplicationInput, ApplicationState, Interview, InterviewInput, Stage, Template, Upcoming,
} from './types';

export const careerApi = {
  create: (b: Partial<{ [K in keyof ApplicationInput]: NonNullable<ApplicationInput[K]> }>) => http.post<{ id: string }>('/career/applications', b),
  update: ({ id, ...b }: { id: string } & Partial<ApplicationInput>) => http.patch(`/career/applications/${id}`, b),
  addNote: ({ id, text }: { id: string; text: string }) => http.post(`/career/applications/${id}/notes`, { text }),
  addInterview: ({ id, ...b }: { id: string } & InterviewInput) => http.post(`/career/applications/${id}/interviews`, b),
  updateInterview: ({ id, ...b }: { id: string } & Partial<InterviewInput & Pick<Interview, 'result'>>) => http.patch(`/career/interviews/${id}`, b),
  createTemplate: (b: Omit<Template, 'id'>) => http.post<{ id: string }>('/career/templates', b),
  updateTemplate: ({ id, ...b }: Template) => http.patch(`/career/templates/${id}`, b),
  deleteTemplate: (id: string) => http.delete(`/career/templates/${id}`),
  render: ({ id, applicationId }: { id: string; applicationId: string }) => http.post<{ text: string }>(`/career/templates/${id}/render`, { applicationId }),
};

export const useStages = () => useQuery({
  queryKey: ['career', 'stages'], queryFn: () => http.get<Stage[]>('/career/stages'),
  select: (list) => [...list].sort((a, b) => a.sortOrder - b.sortOrder),
});
export const useApplications = (state: ApplicationState) => useQuery({
  queryKey: ['career', 'applications', state], queryFn: () => http.get<Application[]>('/career/applications', { state }),
});
export const useApplication = (id: string) => useQuery({
  queryKey: ['career', 'application', id], queryFn: () => http.get<ApplicationDetail>(`/career/applications/${encodeURIComponent(id)}`),
});
export const useUpcoming = () => useQuery({
  queryKey: ['career', 'upcoming'], queryFn: () => http.get<Upcoming[]>('/career/interviews/upcoming'),
});
export const useTemplates = () => useQuery({ queryKey: ['career', 'templates'], queryFn: () => http.get<Template[]>('/career/templates') });

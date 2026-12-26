import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';

export interface Track {
  id: string; name: string; status: 'active' | 'paused'; total: number; lastTopic: string | null; lastDay: string | null; doneToday: boolean; streak: number;
}
export interface Overview { today: string; streak: number; calendar: { day: string; count: number }[]; tracks: Track[] }
export interface Entry { id: string; trackId: string; onDay: string; topic: string; note: string | null; reviewOn: string | null }
export interface Review { id: string; track: string; topic: string; note: string | null; onDay: string; reviewOn: string }
export interface EntryInput { trackId: string; topic: string; note?: string | null; onDay?: string }

export const learningApi = {
  createTrack: (b: { name: string }) => http.post<{ id: string }>('/learning/tracks', b),
  updateTrack: ({ id, ...b }: { id: string; name?: string; status?: Track['status'] }) => http.patch(`/learning/tracks/${id}`, b),
  deleteTrack: (id: string) => http.delete(`/learning/tracks/${id}`),
  createEntry: (b: Partial<EntryInput>) => http.post<{ id: string }>('/learning/entries', b),
  updateEntry: ({ id, ...b }: { id: string } & Partial<Omit<EntryInput, 'trackId'>>) => http.patch(`/learning/entries/${id}`, b),
  deleteEntry: (id: string) => http.delete(`/learning/entries/${id}`),
  review: ({ id, remembered }: { id: string; remembered: boolean }) => http.post(`/learning/entries/${id}/review`, { remembered }),
};
export const useLearning = () => useQuery({ queryKey: ['learning', 'overview'], queryFn: () => http.get<Overview>('/learning') });
export const useReviews = () => useQuery({ queryKey: ['learning', 'reviews'], queryFn: () => http.get<Review[]>('/learning/reviews') });
export const useEntries = (trackId: string) => useQuery({ queryKey: ['learning', 'entries', trackId], queryFn: () => http.get<Entry[]>(`/learning/tracks/${trackId}/entries`) });

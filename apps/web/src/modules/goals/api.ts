import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';

export type Metric = 'balance' | 'account' | 'monthly_income' | 'manual';
export type GoalStatus = 'active' | 'done' | 'dropped';
export interface Goal {
  id: string; name: string; metric: Metric; accountId: string | null; target: string; current: string | null; percent: number | null;
  currency: string | null; dueOn: string | null; status: GoalStatus; visibility: 'shared' | 'private'; note: string | null;
}
export interface GoalInput {
  name: string; metric: Metric; accountId?: string | null; target: string; current?: string | null; dueOn?: string | null; visibility?: 'shared' | 'private';
  note?: string | null; status?: GoalStatus;
}
export interface Task { id: string; goalId: string | null; goal: string | null; title: string; dueOn: string | null; doneAt: string | null }
export interface TaskInput { title: string; goalId?: string | null; dueOn?: string | null; done?: boolean }

export const goalsApi = {
  create: (b: Partial<GoalInput>) => http.post<{ id: string }>('/goals', b),
  update: ({ id, ...b }: { id: string } & Partial<GoalInput>) => http.patch(`/goals/${id}`, b),
  createTask: (b: Partial<TaskInput>) => http.post<{ id: string }>('/goals/tasks', b),
  updateTask: ({ id, ...b }: { id: string } & Partial<TaskInput>) => http.patch(`/goals/tasks/${id}`, b),
  deleteTask: (id: string) => http.delete(`/goals/tasks/${id}`),
};
export const useGoals = (status: GoalStatus | 'all') => useQuery({ queryKey: ['goals', 'list', status], queryFn: () => http.get<Goal[]>('/goals', { status }) });
export const useTasks = (state: 'open' | 'done' | 'all') => useQuery({ queryKey: ['goals', 'tasks', state], queryFn: () => http.get<Task[]>('/goals/tasks', { state }) });

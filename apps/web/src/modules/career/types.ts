export interface Stage { id: string; name: string; category: 'active' | 'won' | 'lost'; sortOrder: number }
export type ContractType = 'employment' | 'contractor' | 'unknown';
export type InterviewType = 'phone' | 'online' | 'onsite';
export type InterviewResult = 'passed' | 'failed' | 'cancelled';
export type Language = 'az' | 'en' | 'ru' | 'tr' | 'de';
export interface Contact { name: string; phone: string | null; email: string | null }

export interface Application {
  id: string; title: string; employerName: string; url: string | null; stage: Pick<Stage, 'id' | 'name' | 'category'>; contractType: ContractType;
  offeredSalary: string | null; currency: string | null; appliedOn: string | null; nextActionOn: string | null;
  contact: Contact | null; note: string | null; nextInterviewAt: string | null; updatedAt: string;
}
export interface Interview {
  id: string; scheduledAt: string; type: InterviewType; place: string | null; note: string | null; result: InterviewResult | null;
}
export interface CareerEvent { id: string; type: 'created' | 'stage' | 'note' | 'interview'; text: string | null; at: string }
export interface ApplicationDetail extends Application { events: CareerEvent[]; interviews: Interview[] }
export interface ApplicationInput {
  title: string; employerName: string; url: string | null; stageId?: string; contractType: ContractType; offeredSalary: string | null;
  currency?: string; appliedOn: string | null; nextActionOn: string | null; note: string | null;
  contact: Contact | null;
}
export interface InterviewInput { scheduledAt: string; type: InterviewType; place?: string | null; note?: string | null }
export interface Upcoming { id: string; applicationId: string; title: string; employerName: string; scheduledAt: string; type: InterviewType; place: string | null }
export interface Template { id: string; name: string; language: Language; content: string }
export type ApplicationState = 'active' | 'closed' | 'all';

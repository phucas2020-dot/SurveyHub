export type SurveyType = 'poll' | 'survey';
export type QuestionType = 'choice' | 'text';
export type Status = 'draft' | 'published' | 'closed';
export interface User { id: string; email: string }
export interface Session { token: string; expiresAt: string; user: User }
export interface OptionInput { id?: string; text: string }
export interface QuestionInput { id?: string; text: string; type: QuestionType; required: boolean; options: OptionInput[] }
export interface SurveyInput { type: SurveyType; title: string; description: string; questions: QuestionInput[] }
export interface Option extends OptionInput { id: string }
export interface Question extends QuestionInput { id: string; options: Option[] }
export interface PublicSurvey extends SurveyInput { id: string; questions: Question[] }
export interface Survey extends PublicSurvey { ownerId: string; status: Status; shareCode: string | null; createdAt: string; updatedAt: string }
export interface Answer { questionId: string; optionId?: string; answerText?: string }
export interface SubmitResult { id: string; surveyId: string; submittedAt: string }
export interface OptionResult { optionId: string; text: string; count: number; percentage: number }
export interface QuestionResult { questionId: string; text: string; type: QuestionType; answeredCount: number; options: OptionResult[]; textAnswers: string[] }
export interface Results { surveyId: string; totalResponses: number; questions: QuestionResult[] }

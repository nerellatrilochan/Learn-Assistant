import type {
  StudySession,
  Message,
  Resource,
  ComprehensionQuestion,
  Flashcard,
} from "@workspace/db";

function iso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

export function serializeFlashcard(card: Flashcard) {
  return {
    id: card.id,
    sessionId: card.sessionId,
    topic: card.topic,
    subject: card.subject,
    front: card.front,
    back: card.back,
    easinessFactor: card.easinessFactor,
    repetitions: card.repetitions,
    interval: card.interval,
    dueAt: card.dueAt.toISOString(),
    lastReviewedAt: iso(card.lastReviewedAt),
  };
}

export function serializeSession(
  session: StudySession,
  resources: Resource[],
  questions: ComprehensionQuestion[],
) {
  return {
    id: session.id,
    title: session.title,
    topic: session.topic,
    studentClass: session.studentClass,
    board: session.board,
    subject: session.subject,
    phase: session.phase,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    lastActivityAt: session.lastActivityAt.toISOString(),
    endedAt: iso(session.endedAt),
    durationSeconds: session.durationSeconds,
    durationCapped: session.durationCapped,
    resourceCount: resources.length,
    completedResourceCount: resources.filter((r) => r.done).length,
    answeredQuestionCount: questions.filter((q) => q.userAnswer !== null).length,
  };
}

export function serializeMessage(message: Message) {
  return {
    id: message.id,
    sessionId: message.sessionId,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  };
}

export function serializeResource(resource: Resource) {
  return {
    id: resource.id,
    sessionId: resource.sessionId,
    title: resource.title,
    description: resource.description,
    url: resource.url,
    position: resource.position,
    done: resource.done,
    completedAt: iso(resource.completedAt),
  };
}

export function serializeQuestion(question: ComprehensionQuestion) {
  return {
    id: question.id,
    sessionId: question.sessionId,
    question: question.question,
    position: question.position,
    userAnswer: question.userAnswer,
    correct: question.correct,
    feedback: question.feedback,
    answeredAt: iso(question.answeredAt),
  };
}

export function serializeDetail(
  session: StudySession,
  messages: Message[],
  resources: Resource[],
  questions: ComprehensionQuestion[],
) {
  return {
    session: serializeSession(session, resources, questions),
    messages: messages.map(serializeMessage),
    resources: resources.map(serializeResource),
    questions: questions.map(serializeQuestion),
  };
}

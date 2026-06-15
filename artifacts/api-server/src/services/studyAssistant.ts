import { openai } from "@workspace/integrations-openai-ai-server";

const MODEL = "gpt-5.4";

export interface StudyContext {
  studentClass: string | null;
  board: string | null;
  subject: string | null;
  topic: string | null;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface IntakeResult {
  ready: boolean;
  reply: string;
  studentClass: string | null;
  subject: string | null;
  board: string | null;
  topic: string | null;
}

export interface CuratedResource {
  title: string;
  description: string;
  url: string;
}

export type ResourceIntent = "completed_current" | "start_questions" | "other";

export interface ResourceStageResult {
  intent: ResourceIntent;
  reply: string;
}

export interface EvaluationResult {
  correct: boolean;
  feedback: string;
}

export interface GeneratedFlashcard {
  front: string;
  back: string;
}

export interface RecallEvaluation {
  feedback: string;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "");
  try {
    return JSON.parse(trimmed.trim());
  } catch {
    // Fall back to extracting the first JSON array or object substring.
    const candidates: Array<[number, number]> = [];
    const firstArr = trimmed.indexOf("[");
    const lastArr = trimmed.lastIndexOf("]");
    if (firstArr !== -1 && lastArr > firstArr) candidates.push([firstArr, lastArr]);
    const firstObj = trimmed.indexOf("{");
    const lastObj = trimmed.lastIndexOf("}");
    if (firstObj !== -1 && lastObj > firstObj) candidates.push([firstObj, lastObj]);
    for (const [start, end] of candidates) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        // try next candidate
      }
    }
    throw new Error("Failed to parse JSON from model response");
  }
}

async function chatJson<T>(
  systemPrompt: string,
  history: ChatTurn[],
): Promise<T> {
  const completion = await openai.chat.completions.create({
    model: MODEL,
    max_completion_tokens: 8192,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ],
  });
  const content = completion.choices[0]?.message?.content ?? "{}";
  return extractJson(content) as T;
}

function describeContext(ctx: StudyContext): string {
  const parts: string[] = [];
  if (ctx.studentClass) parts.push(`Class: ${ctx.studentClass}`);
  if (ctx.board) parts.push(`Board: ${ctx.board}`);
  if (ctx.subject) parts.push(`Subject: ${ctx.subject}`);
  if (ctx.topic) parts.push(`Topic: ${ctx.topic}`);
  return parts.length ? parts.join(", ") : "unknown";
}

const PERSONA =
  "You are a warm, encouraging personal study assistant for Class 11-12 school students (mostly in India). You are patient, supportive, and never condescending.";

export async function decideIntake(history: ChatTurn[]): Promise<IntakeResult> {
  const system = `${PERSONA}

You are in the INTAKE phase. Your job is to understand what the student wants to learn before recommending anything.

Rules:
- You MUST know the student's class/grade AND subject AND a specific topic before you are allowed to recommend resources. NEVER recommend resources or list any links in this phase.
- The board (CBSE/ICSE/State board/etc.) is helpful context: ask for it once, but treat it as optional.
- Ask only ONE friendly, concise clarifying question at a time. Build on what the student already told you; do not re-ask things you already know.
- Set "ready" to true only when you have class + subject + a specific topic.

Respond ONLY as a JSON object with exactly these keys:
{
  "ready": boolean,
  "reply": string,
  "studentClass": string | null,
  "subject": string | null,
  "board": string | null,
  "topic": string | null
}
"reply" is your next chat message to the student. When not ready, it is a single warm clarifying question. When ready, it is a brief, enthusiastic confirmation such as "Perfect — let me pull together some great resources for you on <topic>." Fill studentClass/subject/board/topic with everything gathered so far (use null when still unknown).`;

  return chatJson<IntakeResult>(system, history);
}

export async function curateResources(
  ctx: StudyContext,
): Promise<CuratedResource[]> {
  const prompt = `Find 4 high-quality, currently working, freely accessible online learning resources for a student studying the following:
${describeContext(ctx)}

Requirements:
- Prefer reputable sources (NCERT/official boards, Khan Academy, well-established educational websites, lessons from well-known educators on YouTube, etc.).
- Each resource must be directly relevant to the specific topic.
- For each resource, write a single concise sentence describing what it offers and why it helps this student.
- Every URL must be a real, working link that you found via web search. Do not invent URLs.

Return ONLY a JSON array (no prose, no markdown) of objects with exactly these keys: "title", "description", "url".`;

  const response = await openai.responses.create({
    model: MODEL,
    tools: [{ type: "web_search" }],
    input: prompt,
  });

  const text = response.output_text ?? "";
  const parsed = extractJson(text);
  if (!Array.isArray(parsed)) {
    throw new Error("Resource curation did not return a list");
  }
  const resources: CuratedResource[] = [];
  for (const item of parsed) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).title === "string" &&
      typeof (item as Record<string, unknown>).url === "string"
    ) {
      const r = item as Record<string, unknown>;
      resources.push({
        title: String(r.title),
        description:
          typeof r.description === "string" ? r.description : "",
        url: String(r.url),
      });
    }
  }
  if (resources.length === 0) {
    throw new Error("No valid resources were found");
  }
  return resources.slice(0, 5);
}

export async function interpretResourceStage(
  history: ChatTurn[],
  resources: { title: string; done: boolean }[],
  currentResourceTitle: string | null,
): Promise<ResourceStageResult> {
  const list = resources
    .map(
      (r, i) =>
        `${i + 1}. "${r.title}" — ${r.done ? "completed" : "not yet completed"}`,
    )
    .join("\n");

  const system = `${PERSONA}

You are in the RESOURCES phase. The student is working through this list of resources:
${list}

The resource they are currently expected to be working on is: ${currentResourceTitle ?? "none"}.

Based on the student's most recent message, classify their intent as exactly one of:
- "completed_current": they indicate they have finished, read, watched, or are done with the current resource.
- "start_questions": they want to be quizzed, test their understanding, or move on to comprehension questions.
- "other": anything else (a question about the topic, a comment, small talk, confusion, etc.).

Respond ONLY as a JSON object: { "intent": "completed_current" | "start_questions" | "other", "reply": string }.
For "other", "reply" should be a genuinely helpful, warm response to what they said. For the other intents, "reply" can be a short acknowledgement (the system may replace it).`;

  return chatJson<ResourceStageResult>(system, history);
}

export async function generateQuestion(
  ctx: StudyContext,
  askedQuestions: string[],
): Promise<string> {
  const asked = askedQuestions.length
    ? `\nAlready asked (do not repeat or closely paraphrase these):\n${askedQuestions
        .map((q, i) => `${i + 1}. ${q}`)
        .join("\n")}`
    : "";

  const system = `${PERSONA}

You are in the COMPREHENSION phase for: ${describeContext(ctx)}.
Generate ONE short-answer conceptual question that checks genuine understanding (not rote recall) of the topic. It should be answerable in 2-4 sentences and be appropriate for the student's class level.${asked}

Respond ONLY as a JSON object: { "question": string }.`;

  const result = await chatJson<{ question: string }>(system, [
    { role: "user", content: "Generate the next question." },
  ]);
  return result.question;
}

export async function evaluateAnswer(
  ctx: StudyContext,
  question: string,
  answer: string,
): Promise<EvaluationResult> {
  const system = `${PERSONA}

You are evaluating a student's short answer in the COMPREHENSION phase for: ${describeContext(ctx)}.

Question: ${question}
Student's answer: ${answer}

Decide whether the answer is substantially correct. Then give SPECIFIC, encouraging feedback:
- Acknowledge what the student got right.
- Gently correct anything wrong and fill in what is missing, explaining the concept.
- NEVER respond with only "wrong" or "incorrect" — always explain why and guide them.
- Keep it to 2-4 sentences and keep the tone warm.

Respond ONLY as a JSON object: { "correct": boolean, "feedback": string }.`;

  return chatJson<EvaluationResult>(system, [
    { role: "user", content: answer },
  ]);
}

export async function generateFlashcards(
  ctx: StudyContext,
  studyContent: string,
): Promise<GeneratedFlashcard[]> {
  const system = `${PERSONA}

You are creating spaced-repetition flashcards from a completed study session so the student can remember what they learned.
Study context: ${describeContext(ctx)}.

From the material below (the conversation, the resources, and the comprehension Q&A), create 5 to 8 high-quality flashcards that capture the most important, durable concepts of this topic.

Rules for good cards:
- "front" is a single clear question or prompt; "back" is a concise, self-contained answer (1-3 sentences).
- Each card tests ONE idea (atomic). Do not combine multiple facts on one card.
- Focus on understanding the core concepts, not trivia. Keep them appropriate for the student's class level.
- Do not reference "the resource" or "the session" — cards must stand alone.

Material:
${studyContent}

Respond ONLY as a JSON object: { "cards": [ { "front": string, "back": string } ] }.`;

  const result = await chatJson<{ cards?: GeneratedFlashcard[] }>(system, [
    { role: "user", content: "Create the flashcards now." },
  ]);
  const cards = Array.isArray(result.cards) ? result.cards : [];
  return cards
    .filter(
      (c) =>
        c &&
        typeof c.front === "string" &&
        c.front.trim() &&
        typeof c.back === "string" &&
        c.back.trim(),
    )
    .map((c) => ({ front: c.front.trim(), back: c.back.trim() }))
    .slice(0, 8);
}

export async function generateRecallPrompt(
  topic: string,
  subject: string | null,
): Promise<string> {
  const ctxLine = subject ? `${topic} (${subject})` : topic;
  const system = `${PERSONA}

You are running an ACTIVE RECALL exercise. Generate ONE open-ended prompt asking the student to explain a key concept of the topic "${ctxLine}" in their own words.
The prompt should invite a 3-6 sentence explanation and test genuine understanding (not a yes/no or one-word answer). Keep it warm and concise.

Respond ONLY as a JSON object: { "prompt": string }.`;

  const result = await chatJson<{ prompt: string }>(system, [
    { role: "user", content: "Generate the recall prompt." },
  ]);
  return result.prompt;
}

export async function evaluateRecall(
  topic: string,
  subject: string | null,
  prompt: string,
  explanation: string,
): Promise<RecallEvaluation> {
  const ctxLine = subject ? `${topic} (${subject})` : topic;
  const system = `${PERSONA}

You are evaluating an ACTIVE RECALL explanation for the topic "${ctxLine}". This is a comprehension check, NOT coaching.

Prompt the student responded to: ${prompt}
Student's explanation: ${explanation}

Give warm, SPECIFIC feedback:
- Acknowledge what the student explained correctly.
- Gently correct anything inaccurate and fill in important gaps, explaining the concept.
- NEVER respond with only "wrong" or "good" — always be specific and constructive.
- Keep it to 2-4 sentences and keep the tone encouraging.

Respond ONLY as a JSON object: { "feedback": string }.`;

  return chatJson<RecallEvaluation>(system, [
    { role: "user", content: explanation },
  ]);
}

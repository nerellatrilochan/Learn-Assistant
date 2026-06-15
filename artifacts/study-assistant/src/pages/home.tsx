import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Show, UserButton } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateSession,
  useSendMessage,
  useGetDashboardSummary,
  getGetSessionQueryKey,
  getListSessionsQueryKey,
  getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  BookOpen,
  Brain,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  LayoutDashboard,
  Send,
  Flame,
  Layers,
} from "lucide-react";

function ChatHome() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createSession = useCreateSession();
  const sendMessage = useSendMessage();
  const { data: summary } = useGetDashboardSummary({
    query: { queryKey: getGetDashboardSummaryQueryKey(), refetchOnWindowFocus: false },
  });
  const [goal, setGoal] = useState("");

  const dueCount = summary?.dueCount ?? 0;
  const streak = summary?.revisionStreak.current ?? 0;
  const hasCards = (summary?.totalCards ?? 0) > 0;

  const isStarting = createSession.isPending || sendMessage.isPending;

  const start = () => {
    const text = goal.trim();
    if (!text || isStarting) return;
    createSession.mutate(undefined, {
      onSuccess: (detail) => {
        const sid = detail.session.id;
        sendMessage.mutate(
          { id: sid, data: { content: text } },
          {
            onSuccess: () => {
              queryClient.invalidateQueries({ queryKey: getGetSessionQueryKey(sid) });
              queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
              queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
              setLocation(`/session/${sid}`);
            },
            // Even if the first message hiccups, the session exists — take them
            // there so they can simply send it again.
            onError: () => setLocation(`/session/${sid}`),
          },
        );
      },
      onError: () => {
        toast({
          title: "Couldn't start a session",
          description: "Something went wrong on our end. Please try again in a moment.",
          variant: "destructive",
        });
      },
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    start();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      start();
    }
  };

  const prompts = [
    "Help me understand limits in calculus",
    "I'm stuck on chemical bonding",
    "Explain Newton's laws of motion",
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b">
        <div className="px-4 py-4 max-w-3xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <BookOpen className="h-6 w-6" />
            <span className="font-semibold text-lg tracking-tight text-foreground">
              Study Assistant
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="rounded-full gap-2">
                <LayoutDashboard className="h-4 w-4" />
                <span className="hidden sm:inline">Dashboard</span>
              </Button>
            </Link>
            <UserButton />
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100/50 text-orange-700 text-sm font-medium mb-6 border border-orange-200/50">
            <Sparkles className="h-4 w-4" />
            <span>Let's learn something together</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-8">
            What do you want to learn today?
          </h1>

          <form onSubmit={handleSubmit} className="w-full">
            <div className="bg-card border rounded-2xl shadow-sm p-2 focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all text-left">
              <Textarea
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tell me what you're trying to learn, in your own words..."
                className="min-h-20 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 text-base"
                disabled={isStarting}
                autoFocus
                data-testid="input-learning-goal"
              />
              <div className="flex justify-end px-1 pb-1">
                <Button
                  type="submit"
                  disabled={!goal.trim() || isStarting}
                  className="rounded-full gap-2 shadow-sm"
                  data-testid="button-start-learning"
                >
                  {isStarting ? "Starting..." : "Start learning"}
                  {!isStarting && <Send className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </form>

          <div className="mt-6 flex flex-wrap gap-2 justify-center">
            {prompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setGoal(p)}
                disabled={isStarting}
                className="text-sm px-3 py-1.5 rounded-full border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors disabled:opacity-50"
              >
                {p}
              </button>
            ))}
          </div>

          {hasCards && (
            <div className="mt-12 grid sm:grid-cols-2 gap-4 text-left">
              <Link href="/revision">
                <Card className="group cursor-pointer border-border/60 hover:border-primary/40 hover:shadow-md transition-all h-full" data-testid="card-revision-widget">
                  <CardContent className="p-5 flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center flex-none">
                      <Layers className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-foreground">Daily Revision</h3>
                        {dueCount > 0 && (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary text-primary-foreground" data-testid="badge-due-count">
                            {dueCount} due
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {dueCount > 0 ? "Cards ready to review now" : "You're all caught up"}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform flex-none" />
                  </CardContent>
                </Card>
              </Link>

              <Link href="/recall">
                <Card className="group cursor-pointer border-border/60 hover:border-primary/40 hover:shadow-md transition-all h-full" data-testid="card-recall-widget">
                  <CardContent className="p-5 flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center flex-none">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-foreground">Active Recall</h3>
                      <p className="text-sm text-muted-foreground">Explain a topic from memory</p>
                    </div>
                    {streak > 0 && (
                      <span className="flex items-center gap-1 text-sm font-semibold text-orange-600 flex-none" data-testid="text-streak">
                        <Flame className="h-4 w-4" />
                        {streak}
                      </span>
                    )}
                  </CardContent>
                </Card>
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <ChatHome />
      </Show>
      <Show when="signed-out">
        <div className="min-h-[100dvh] flex flex-col bg-background selection:bg-primary/20">
          <header className="px-6 py-6 max-w-5xl mx-auto w-full flex items-center justify-between">
            <div className="flex items-center gap-2 text-primary">
              <BookOpen className="h-6 w-6" />
              <span className="font-semibold text-lg tracking-tight text-foreground">Study Assistant</span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                Sign in
              </Link>
              <Link href="/sign-up">
                <Button className="rounded-full px-6 shadow-sm">Get Started</Button>
              </Link>
            </div>
          </header>

          <main className="flex-1 flex flex-col items-center">
            {/* Hero Section */}
            <section className="w-full px-6 py-16 md:py-24 max-w-4xl mx-auto text-center flex flex-col items-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100/50 text-orange-700 text-sm font-medium mb-8 border border-orange-200/50">
                <Sparkles className="h-4 w-4" />
                <span>For Class 11-12 Students</span>
              </div>
              <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground mb-6 leading-tight max-w-3xl">
                Your patient, personal tutor for the hardest subjects.
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-10 leading-relaxed">
                Feeling overwhelmed by where to begin? We'll listen to your goals, ask the right questions, and hand you a short, trustworthy reading list to get you unstuck.
              </p>
              <Link href="/sign-up">
                <Button size="lg" className="rounded-full text-base px-8 h-14 shadow-md group">
                  Start Learning Now
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Link>
            </section>

            {/* How it Works Section */}
            <section className="w-full px-6 py-16 md:py-24 bg-card border-t border-b">
              <div className="max-w-5xl mx-auto">
                <div className="text-center mb-16">
                  <h2 className="text-3xl font-bold mb-4">How we help you learn</h2>
                  <p className="text-muted-foreground max-w-xl mx-auto text-lg">A simple, effective process designed to build confidence and mastery without the overwhelm.</p>
                </div>

                <div className="grid md:grid-cols-3 gap-8">
                  <Card className="bg-background border-none shadow-sm relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                      <Brain className="h-24 w-24" />
                    </div>
                    <CardContent className="pt-8 px-8 pb-8 relative z-10">
                      <div className="h-12 w-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-6">
                        <span className="text-xl font-bold">1</span>
                      </div>
                      <h3 className="text-xl font-semibold mb-3">State Your Goal</h3>
                      <p className="text-muted-foreground leading-relaxed">
                        Tell us what you're trying to learn. We'll ask a few clarifying questions to understand exactly where you're starting from.
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-background border-none shadow-sm relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                      <BookOpen className="h-24 w-24" />
                    </div>
                    <CardContent className="pt-8 px-8 pb-8 relative z-10">
                      <div className="h-12 w-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-6">
                        <span className="text-xl font-bold">2</span>
                      </div>
                      <h3 className="text-xl font-semibold mb-3">Curated Resources</h3>
                      <p className="text-muted-foreground leading-relaxed">
                        Receive a short, highly-targeted list of trustworthy readings and videos. No endless scrolling, just what you need right now.
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-background border-none shadow-sm relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                      <CheckCircle2 className="h-24 w-24" />
                    </div>
                    <CardContent className="pt-8 px-8 pb-8 relative z-10">
                      <div className="h-12 w-12 rounded-2xl bg-green-100 text-green-600 flex items-center justify-center mb-6">
                        <span className="text-xl font-bold">3</span>
                      </div>
                      <h3 className="text-xl font-semibold mb-3">Gentle Checks</h3>
                      <p className="text-muted-foreground leading-relaxed">
                        Once you're done studying, we'll ask a few simple questions to ensure you truly grasped the core concepts.
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </section>
          </main>

          <footer className="py-8 text-center text-sm text-muted-foreground">
            <p>Your calm space for focused learning.</p>
          </footer>
        </div>
      </Show>
    </>
  );
}

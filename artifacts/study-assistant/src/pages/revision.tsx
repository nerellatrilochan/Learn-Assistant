import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Show, RedirectToSignIn } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetRevisionQueue,
  useReviewCard,
  getGetRevisionQueueQueryKey,
  getGetDashboardSummaryQueryKey,
  type Flashcard,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Eye,
  Flame,
  Sparkles,
} from "lucide-react";

const GRADES = [
  { grade: 1, label: "Forgot", className: "bg-red-100 text-red-700 hover:bg-red-200" },
  { grade: 3, label: "Hard", className: "bg-orange-100 text-orange-700 hover:bg-orange-200" },
  { grade: 4, label: "Good", className: "bg-blue-100 text-blue-700 hover:bg-blue-200" },
  { grade: 5, label: "Easy", className: "bg-green-100 text-green-700 hover:bg-green-200" },
];

function RevisionFlow() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: queue, isLoading } = useGetRevisionQueue({
    query: { queryKey: getGetRevisionQueueQueryKey(), refetchOnWindowFocus: false },
  });
  const reviewCard = useReviewCard();

  // Local immutable queue: seeded once from the fetched due list, then drained
  // as cards are reviewed. We never re-seed mid-session, and we always review
  // the head of the queue — so a background refetch can't make us skip a card.
  const [localCards, setLocalCards] = useState<Flashcard[] | null>(null);
  const [initialTotal, setInitialTotal] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  useEffect(() => {
    if (localCards === null && queue) {
      setLocalCards(queue.cards);
      setInitialTotal(queue.cards.length);
    }
  }, [queue, localCards]);

  const cards = localCards ?? [];
  const current = cards[0];

  const grade = (value: number) => {
    if (!current || reviewCard.isPending) return;
    reviewCard.mutate(
      { id: current.id, data: { grade: value } },
      {
        onSuccess: () => {
          setReviewedCount((c) => c + 1);
          setRevealed(false);
          setLocalCards((prev) => (prev ? prev.slice(1) : prev));
          // Refresh the dashboard summary (due count + streak). We intentionally
          // do NOT invalidate the revision queue here — the local queue is the
          // source of truth for this session.
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => {
          toast({
            title: "Couldn't save your review",
            description: "Please try again in a moment.",
            variant: "destructive",
          });
        },
      },
    );
  };

  // Ensure a fresh queue is fetched next time the page is opened.
  useEffect(() => {
    return () => {
      queryClient.invalidateQueries({ queryKey: getGetRevisionQueueQueryKey() });
    };
  }, [queryClient]);

  const done = !isLoading && localCards !== null && cards.length === 0;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b">
        <div className="px-4 py-4 max-w-2xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="flex items-center gap-2 text-primary">
              <Brain className="h-5 w-5" />
              <span className="font-semibold tracking-tight text-foreground">Daily Revision</span>
            </div>
          </div>
          {!done && initialTotal > 0 && (
            <span className="text-sm font-medium text-muted-foreground" data-testid="text-revision-progress">
              {Math.min(reviewedCount + 1, initialTotal)} / {initialTotal}
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl mx-auto">
          {isLoading ? (
            <Skeleton className="h-72 w-full rounded-2xl" />
          ) : done ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                {reviewedCount > 0 ? <Flame className="h-8 w-8" /> : <CheckCircle2 className="h-8 w-8" />}
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                {reviewedCount > 0 ? "Revision complete!" : "Nothing due right now"}
              </h2>
              <p className="text-muted-foreground max-w-sm mx-auto mb-6">
                {reviewedCount > 0
                  ? `You revised ${reviewedCount} card${reviewedCount === 1 ? "" : "s"} today. Come back tomorrow to keep your streak alive.`
                  : "You're all caught up. Finish more study sessions to build your deck, or try an active recall session."}
              </p>
              <div className="flex flex-wrap gap-3 justify-center">
                <Link href="/recall">
                  <Button variant="outline" className="rounded-full gap-2">
                    <Sparkles className="h-4 w-4" />
                    Active Recall
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button className="rounded-full">Go to Dashboard</Button>
                </Link>
              </div>
            </div>
          ) : current ? (
            <div className="space-y-6">
              <Card className="shadow-md border-border/60 min-h-[16rem] flex">
                <CardContent className="p-8 flex flex-col items-center justify-center text-center w-full">
                  {current.topic && (
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-4">
                      {current.topic}
                    </span>
                  )}
                  <p className="text-xl font-semibold text-foreground leading-relaxed" data-testid="text-card-front">
                    {current.front}
                  </p>
                  {revealed && (
                    <>
                      <div className="my-6 w-16 h-px bg-border" />
                      <p className="text-base text-muted-foreground leading-relaxed" data-testid="text-card-back">
                        {current.back}
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>

              {!revealed ? (
                <div className="flex justify-center">
                  <Button
                    size="lg"
                    onClick={() => setRevealed(true)}
                    className="rounded-full gap-2 px-8"
                    data-testid="button-reveal-answer"
                  >
                    <Eye className="h-4 w-4" />
                    Show answer
                  </Button>
                </div>
              ) : (
                <div>
                  <p className="text-center text-sm text-muted-foreground mb-3">How well did you recall this?</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {GRADES.map((g) => (
                      <Button
                        key={g.grade}
                        variant="ghost"
                        disabled={reviewCard.isPending}
                        onClick={() => grade(g.grade)}
                        className={`rounded-xl h-12 font-medium border-0 ${g.className}`}
                        data-testid={`button-grade-${g.grade}`}
                      >
                        {g.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default function RevisionPage() {
  return (
    <>
      <Show when="signed-out">
        <RedirectToSignIn />
      </Show>
      <Show when="signed-in">
        <RevisionFlow />
      </Show>
    </>
  );
}

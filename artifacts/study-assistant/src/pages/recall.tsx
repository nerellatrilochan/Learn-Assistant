import { useState } from "react";
import { Link } from "wouter";
import { Show, RedirectToSignIn } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetRecallPrompt,
  useSubmitRecall,
  getGetRecallPromptQueryKey,
  getGetDashboardSummaryQueryKey,
  type RecallFeedback,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Sparkles,
  Send,
  BookOpen,
  Lightbulb,
  RefreshCw,
} from "lucide-react";

function RecallFlow() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const {
    data: prompt,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useGetRecallPrompt({
    query: { queryKey: getGetRecallPromptQueryKey(), refetchOnWindowFocus: false, retry: false },
  });
  const submitRecall = useSubmitRecall();

  const [explanation, setExplanation] = useState("");
  const [result, setResult] = useState<RecallFeedback | null>(null);

  const noTopics =
    isError && (error as { status?: number } | undefined)?.status === 404;

  const submit = () => {
    const text = explanation.trim();
    if (!text || !prompt || submitRecall.isPending) return;
    submitRecall.mutate(
      {
        data: {
          topic: prompt.topic,
          subject: prompt.subject ?? null,
          prompt: prompt.prompt,
          explanation: text,
        },
      },
      {
        onSuccess: (data) => {
          setResult(data);
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => {
          toast({
            title: "Couldn't evaluate your explanation",
            description: "Please try again in a moment.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const next = () => {
    setExplanation("");
    setResult(null);
    queryClient.invalidateQueries({ queryKey: getGetRecallPromptQueryKey() });
    refetch();
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b">
        <div className="px-4 py-4 max-w-2xl mx-auto w-full flex items-center gap-3">
          <Link href="/">
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="h-5 w-5" />
            <span className="font-semibold tracking-tight text-foreground">Active Recall</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col px-4 py-10">
        <div className="w-full max-w-2xl mx-auto space-y-6">
          {isLoading ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : noTopics ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                <BookOpen className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">No topics yet</h2>
              <p className="text-muted-foreground max-w-sm mx-auto mb-6">
                Finish a study session first — then you can practice explaining what you learned in your own words.
              </p>
              <Link href="/">
                <Button className="rounded-full">Start a session</Button>
              </Link>
            </div>
          ) : isError ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground mb-4">Couldn't load a recall prompt right now.</p>
              <Button onClick={() => refetch()} className="rounded-full gap-2">
                <RefreshCw className="h-4 w-4" /> Try again
              </Button>
            </div>
          ) : prompt ? (
            <>
              <Card className="bg-primary/5 border-primary/20 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-primary mb-3">
                    <Lightbulb className="h-4 w-4" />
                    {prompt.topic}
                  </div>
                  <p className="text-lg font-semibold text-foreground leading-relaxed" data-testid="text-recall-prompt">
                    {prompt.prompt}
                  </p>
                </CardContent>
              </Card>

              <div className="bg-card border rounded-2xl shadow-sm p-2 focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all">
                <Textarea
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Explain it in your own words, as if teaching a friend..."
                  className="min-h-32 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 text-base"
                  disabled={submitRecall.isPending || !!result}
                  data-testid="input-recall-explanation"
                />
                {!result && (
                  <div className="flex justify-end px-1 pb-1">
                    <Button
                      onClick={submit}
                      disabled={!explanation.trim() || submitRecall.isPending}
                      className="rounded-full gap-2 shadow-sm"
                      data-testid="button-submit-recall"
                    >
                      {submitRecall.isPending ? "Checking..." : "Submit"}
                      {!submitRecall.isPending && <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                )}
              </div>

              {result && (
                <>
                  <Card className="bg-blue-50 border-blue-100 shadow-sm">
                    <CardContent className="p-5 flex gap-3 items-start">
                      <Sparkles className="h-5 w-5 text-blue-600 mt-0.5 flex-none" />
                      <p className="text-blue-900 leading-relaxed" data-testid="text-recall-feedback">
                        {result.feedback}
                      </p>
                    </CardContent>
                  </Card>
                  <div className="flex justify-center">
                    <Button
                      onClick={next}
                      disabled={isFetching}
                      className="rounded-full gap-2"
                      data-testid="button-next-recall"
                    >
                      <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                      Another prompt
                    </Button>
                  </div>
                </>
              )}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default function RecallPage() {
  return (
    <>
      <Show when="signed-out">
        <RedirectToSignIn />
      </Show>
      <Show when="signed-in">
        <RecallFlow />
      </Show>
    </>
  );
}

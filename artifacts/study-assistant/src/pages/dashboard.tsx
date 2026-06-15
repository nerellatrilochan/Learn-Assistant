import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Show, RedirectToSignIn, UserButton } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetDashboardSummary, 
  useListSessions, 
  useCreateSession, 
  useDeleteSession,
  getGetDashboardSummaryQueryKey,
  getListSessionsQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { BookOpen, Brain, CheckCircle2, Clock, Plus, Trash2, ChevronRight, Activity, Zap, Flame, Layers, Sparkles, ArrowRight } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  
  const { data: summary, isLoading: isLoadingSummary } = useGetDashboardSummary();
  const { data: sessions, isLoading: isLoadingSessions } = useListSessions();
  
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();

  const handleCreateSession = () => {
    createSession.mutate(undefined, {
      onSuccess: (detail) => {
        queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        setLocation(`/session/${detail.session.id}`);
      }
    });
  };

  const handleDeleteSession = (id: number) => {
    deleteSession.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      }
    });
  };

  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

  return (
    <>
      <Show when="signed-out">
        <RedirectToSignIn />
      </Show>
      <Show when="signed-in">
        <div className="min-h-[100dvh] flex flex-col bg-background pb-20">
          <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b">
            <div className="px-4 py-4 max-w-5xl mx-auto w-full flex items-center justify-between">
              <div className="flex items-center gap-2 text-primary">
                <BookOpen className="h-6 w-6" />
                <span className="font-semibold text-lg tracking-tight text-foreground hidden sm:inline-block">Study Assistant</span>
              </div>
              <div className="flex items-center gap-4">
                <Button 
                  onClick={handleCreateSession} 
                  disabled={createSession.isPending}
                  size="sm"
                  className="rounded-full shadow-sm"
                  data-testid="button-create-session"
                >
                  {createSession.isPending ? (
                    <Activity className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4 mr-2" />
                  )}
                  New Session
                </Button>
                <UserButton />
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 py-8 max-w-5xl mx-auto w-full space-y-10">
            {/* Summary Stats */}
            <section>
              <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-4 px-1">Your Progress</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card className="bg-card shadow-sm border-orange-100/50">
                  <CardContent className="p-4 sm:p-6 flex flex-col">
                    <div className="mb-2 p-2 w-10 h-10 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center">
                      <Brain className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-2xl font-bold text-foreground">
                        {isLoadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.activeTopics ?? 0}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium">Active Topics</p>
                    </div>
                  </CardContent>
                </Card>
                
                <Card className="bg-card shadow-sm border-green-100/50">
                  <CardContent className="p-4 sm:p-6 flex flex-col">
                    <div className="mb-2 p-2 w-10 h-10 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-2xl font-bold text-foreground">
                        {isLoadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.completedTopics ?? 0}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium">Completed</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card shadow-sm border-blue-100/50">
                  <CardContent className="p-4 sm:p-6 flex flex-col">
                    <div className="mb-2 p-2 w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-2xl font-bold text-foreground">
                        {isLoadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.totalResourcesCompleted ?? 0}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium">Resources Read</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card shadow-sm border-purple-100/50">
                  <CardContent className="p-4 sm:p-6 flex flex-col">
                    <div className="mb-2 p-2 w-10 h-10 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center">
                      <Zap className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-2xl font-bold text-foreground">
                        {isLoadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.totalQuestionsAnswered ?? 0}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium">Questions Answered</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* Daily Revision */}
            <section>
              <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-4 px-1">Remember What You Study</h2>
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="bg-gradient-to-br from-orange-500 to-orange-600 text-white border-none shadow-md md:col-span-2">
                  <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Layers className="h-5 w-5" />
                        <h3 className="font-semibold text-lg">Daily Revision</h3>
                      </div>
                      <p className="text-white/90 text-sm">
                        {isLoadingSummary ? (
                          "Loading your queue..."
                        ) : (summary?.dueCount ?? 0) > 0 ? (
                          <>You have <span className="font-semibold">{summary?.dueCount}</span> card{summary?.dueCount === 1 ? "" : "s"} due for review.</>
                        ) : (summary?.totalCards ?? 0) > 0 ? (
                          "You're all caught up — nothing due right now."
                        ) : (
                          "Complete a study session to start building flashcards."
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2 flex-none">
                      <Link href="/recall">
                        <Button variant="secondary" className="rounded-full gap-2 bg-white/20 text-white hover:bg-white/30 border-none" data-testid="button-recall">
                          <Sparkles className="h-4 w-4" /> Recall
                        </Button>
                      </Link>
                      <Link href="/revision">
                        <Button variant="secondary" className="rounded-full gap-2" data-testid="button-revision">
                          Review <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card shadow-sm border-orange-100/50">
                  <CardContent className="p-6 flex items-center gap-4 h-full">
                    <div className="p-3 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center flex-none">
                      <Flame className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-foreground" data-testid="text-revision-streak">
                        {isLoadingSummary ? <Skeleton className="h-8 w-12" /> : `${summary?.revisionStreak.current ?? 0} day${(summary?.revisionStreak.current ?? 0) === 1 ? "" : "s"}`}
                      </p>
                      <p className="text-xs text-muted-foreground font-medium">
                        Revision streak{summary && summary.revisionStreak.longest > 0 ? ` • best ${summary.revisionStreak.longest}` : ""}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {summary && summary.topicRetention.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {summary.topicRetention.map((t) => (
                    <Card key={t.sessionId} className="shadow-sm border-border/50" data-testid={`card-retention-${t.sessionId}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between mb-2 gap-2">
                          <p className="font-medium text-sm text-foreground line-clamp-1">{t.topic || "Untitled topic"}</p>
                          <span className="text-sm font-semibold text-foreground flex-none">{t.retentionScore}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${t.retentionScore >= 70 ? "bg-green-500" : t.retentionScore >= 40 ? "bg-orange-500" : "bg-red-500"}`}
                            style={{ width: `${Math.max(t.retentionScore, 2)}%` }}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          {t.reviewedCardCount}/{t.cardCount} card{t.cardCount === 1 ? "" : "s"} reviewed
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            {/* Sessions List */}
            <section>
              <div className="flex items-center justify-between mb-4 px-1">
                <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Study Sessions</h2>
              </div>
              
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {isLoadingSessions ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <Card key={i} className="shadow-sm">
                      <CardHeader className="p-5 pb-0">
                        <Skeleton className="h-6 w-3/4 mb-2" />
                        <Skeleton className="h-4 w-1/2" />
                      </CardHeader>
                      <CardContent className="p-5">
                        <Skeleton className="h-10 w-full" />
                      </CardContent>
                    </Card>
                  ))
                ) : sessions && sessions.length > 0 ? (
                  sessions.map((session) => (
                    <Card key={session.id} className="flex flex-col shadow-sm hover:shadow-md transition-shadow group relative border border-border/50 bg-card overflow-hidden">
                      <Link href={`/session/${session.id}`} className="absolute inset-0 z-0" data-testid={`link-session-${session.id}`} />
                      
                      <div className="absolute top-4 right-4 z-10">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Session</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete this study session? All messages and progress will be lost.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction 
                                onClick={() => handleDeleteSession(session.id)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>

                      <CardHeader className="p-5 pb-3">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            session.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                          }`}>
                            {session.status === 'completed' ? 'Completed' : 'Active'}
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNow(new Date(session.lastActivityAt), { addSuffix: true })}
                          </span>
                        </div>
                        <CardTitle className="text-lg line-clamp-1 group-hover:text-primary transition-colors">
                          {session.topic || session.title || "New Session"}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground line-clamp-1">
                          {session.subject ? `${session.subject} ${session.studentClass ? `• Class ${session.studentClass}` : ''}` : "Setting up..."}
                        </p>
                      </CardHeader>
                      
                      <CardContent className="p-5 pt-0 mt-auto">
                        <div className="flex items-center justify-between text-sm mt-4 pt-4 border-t border-border/40">
                          <div className="flex gap-4 text-muted-foreground">
                            <span className="flex flex-col items-center" title="Resources">
                              <BookOpen className="h-4 w-4 mb-1" />
                              <span className="text-xs font-medium">{session.completedResourceCount}/{session.resourceCount}</span>
                            </span>
                            <span className="flex flex-col items-center" title="Questions">
                              <Brain className="h-4 w-4 mb-1" />
                              <span className="text-xs font-medium">{session.answeredQuestionCount}</span>
                            </span>
                          </div>
                          <div className="text-primary opacity-0 group-hover:opacity-100 transition-opacity flex items-center text-sm font-medium">
                            Continue <ChevronRight className="h-4 w-4 ml-1" />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <div className="col-span-full py-16 text-center border-2 border-dashed border-border rounded-xl bg-muted/20">
                    <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                      <BookOpen className="h-8 w-8" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">No study sessions yet</h3>
                    <p className="text-muted-foreground max-w-sm mx-auto mb-6">
                      Start your first session to set a goal and get a personalized reading list and quizzes.
                    </p>
                    <Button 
                      onClick={handleCreateSession} 
                      disabled={createSession.isPending}
                      className="rounded-full shadow-sm px-6"
                    >
                      {createSession.isPending ? "Starting..." : "Start your first session"}
                    </Button>
                  </div>
                )}
              </div>
            </section>
          </main>
        </div>
      </Show>
    </>
  );
}

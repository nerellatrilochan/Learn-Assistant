import { useState, useRef, useEffect } from "react";
import { Link, useParams } from "wouter";
import { Show, RedirectToSignIn } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetSession, 
  useSendMessage,
  getGetSessionQueryKey,
  getListSessionsQueryKey,
  getGetDashboardSummaryQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowLeft, 
  Send, 
  Bot, 
  User, 
  ExternalLink, 
  CheckCircle2, 
  Circle,
  HelpCircle,
  AlertCircle,
  Clock,
  Sparkles,
  BookOpen
} from "lucide-react";

export default function SessionWorkspace() {
  const params = useParams();
  const id = Number(params.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: detail, isLoading, isError } = useGetSession(id, { 
    query: { 
      enabled: Number.isFinite(id), 
      queryKey: getGetSessionQueryKey(id),
      refetchInterval: (query) => {
        // Stop polling if completed or error
        if (query.state.data?.session?.status === 'completed') return false;
        return 5000; // Poll every 5s while active to catch any async updates
      }
    } 
  });
  
  const sendMessage = useSendMessage();
  const [content, setContent] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change or while sending
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [detail?.messages, sendMessage.isPending]);

  const sendContent = (messageContent: string, opts?: { onError?: () => void }) => {
    if (!messageContent.trim() || sendMessage.isPending) return;
    sendMessage.mutate(
      { id, data: { content: messageContent } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionQueryKey(id) });
          queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => {
          opts?.onError?.();
          toast({
            title: "Message failed to send",
            description: "Please try again in a moment.",
            variant: "destructive"
          });
        }
      }
    );
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || sendMessage.isPending) return;
    const messageContent = content;
    setContent("");
    sendContent(messageContent, { onError: () => setContent(messageContent) });
  };

  const markResourceDone = (title: string) => {
    if (sendMessage.isPending) return;
    sendContent(`I've finished "${title}".`);
  };

  const getPhaseDisplay = (phase: string) => {
    const phases = [
      { id: "intake", label: "Goal Setting", icon: Sparkles },
      { id: "resources", label: "Learning", icon: BookOpen },
      { id: "comprehension", label: "Checking", icon: HelpCircle },
      { id: "complete", label: "Complete", icon: CheckCircle2 }
    ];
    
    const currentIndex = phases.findIndex(p => p.id === phase);
    
    return (
      <div className="flex items-center gap-1 text-xs sm:text-sm">
        {phases.map((p, i) => {
          const isPast = i < currentIndex;
          const isCurrent = i === currentIndex;
          const Icon = p.icon;
          
          return (
            <div key={p.id} className="flex items-center">
              {i > 0 && <div className={`w-2 sm:w-4 h-px mx-1 ${isPast || isCurrent ? 'bg-primary/50' : 'bg-border'}`} />}
              <span className={`flex items-center gap-1 font-medium ${
                isCurrent ? 'text-primary' : isPast ? 'text-muted-foreground' : 'text-muted-foreground/40'
              }`}>
                {isCurrent && <Icon className="h-3 w-3" />}
                <span className={isCurrent ? '' : 'hidden sm:inline'}>{p.label}</span>
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  if (!Number.isFinite(id)) {
    return <div className="p-8 text-center text-muted-foreground">Invalid session ID</div>;
  }

  return (
    <>
      <Show when="signed-out">
        <RedirectToSignIn />
      </Show>
      <Show when="signed-in">
        <div className="flex flex-col h-[100dvh] bg-background">
          {/* Header */}
          <header className="flex-none border-b bg-card z-10 px-4 py-3 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-3">
              <Link href="/dashboard">
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <div className="flex flex-col">
                <h1 className="font-semibold text-sm sm:text-base leading-tight">
                  {isLoading ? <Skeleton className="h-5 w-32" /> : detail?.session?.topic || detail?.session?.title || "Study Session"}
                </h1>
                {detail?.session?.phase && getPhaseDisplay(detail.session.phase)}
              </div>
            </div>
          </header>

          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Main Content Area: Resources & Questions (Desktop: Left Pane, Mobile: Top of flow) */}
            <div className="flex-1 flex flex-col min-w-0 md:border-r relative bg-muted/10">
              {isLoading ? (
                <div className="p-6 space-y-4">
                  <Skeleton className="h-32 w-full rounded-xl" />
                  <Skeleton className="h-32 w-full rounded-xl" />
                </div>
              ) : isError ? (
                <div className="p-8 text-center">
                  <AlertCircle className="h-10 w-10 text-destructive mx-auto mb-4" />
                  <h2 className="text-lg font-semibold mb-2">Session Not Found</h2>
                  <p className="text-muted-foreground mb-4">This session may have been deleted or you don't have access.</p>
                  <Link href="/dashboard">
                    <Button>Return to Dashboard</Button>
                  </Link>
                </div>
              ) : (
                <ScrollArea className="flex-1 px-4 py-6 md:px-8">
                  <div className="max-w-2xl mx-auto space-y-8 pb-8">
                    
                    {/* Wrap-up State */}
                    {(detail?.session.status === 'completed' || detail?.session.phase === 'complete') && (
                      <Card className="bg-primary/5 border-primary/20 shadow-sm">
                        <CardContent className="p-6 text-center">
                          <div className="w-12 h-12 bg-primary/20 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle2 className="h-6 w-6" />
                          </div>
                          <h2 className="text-xl font-semibold mb-2">Session Complete</h2>
                          <p className="text-muted-foreground mb-4">
                            Great job! You've successfully finished this study session.
                          </p>
                          {detail?.session.durationCapped && (
                            <p className="text-sm text-amber-600 bg-orange-100 p-3 rounded-lg flex items-center justify-center gap-2 max-w-sm mx-auto">
                              <Clock className="h-4 w-4" />
                              Time limit reached for this session.
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    )}

                    {/* Resources List */}
                    {detail?.resources && detail.resources.length > 0 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <h3 className="font-semibold text-lg flex items-center gap-2">
                          <BookOpen className="h-5 w-5 text-primary" />
                          Reading List
                        </h3>
                        <div className="grid gap-3">
                          {detail.resources.map((resource, i) => {
                            const sessionDone =
                              detail?.session.status === 'completed' ||
                              detail?.session.phase === 'complete';
                            return (
                            <Card
                              key={resource.id}
                              className={`group transition-all duration-200 border-l-4 ${
                                resource.done
                                  ? 'border-l-green-500 bg-green-50/30'
                                  : 'border-l-primary'
                              }`}
                              style={{ animationDelay: `${i * 100}ms` }}
                            >
                              <CardContent className="p-4 flex items-start gap-4">
                                <div className="mt-0.5 flex-none">
                                  {resource.done ? (
                                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                                  ) : (
                                    <Circle className="h-5 w-5 text-muted-foreground" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <a
                                    href={resource.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 mb-1 group/link"
                                  >
                                    <h4 className={`font-medium line-clamp-1 ${resource.done ? 'line-through text-muted-foreground' : 'group-hover/link:text-primary transition-colors'}`}>
                                      {resource.title}
                                    </h4>
                                    <ExternalLink className="h-3 w-3 text-muted-foreground flex-none" />
                                  </a>
                                  <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{resource.description}</p>
                                  <div className="flex items-center gap-2">
                                    <a
                                      href={resource.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <Button variant="outline" size="sm" className="h-8 rounded-full gap-1.5">
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        Open
                                      </Button>
                                    </a>
                                    {resource.done ? (
                                      <span className="text-xs font-medium text-green-600 inline-flex items-center gap-1">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Done
                                      </span>
                                    ) : (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 rounded-full gap-1.5 text-muted-foreground hover:text-foreground"
                                        disabled={sendMessage.isPending || sessionDone}
                                        onClick={() => markResourceDone(resource.title)}
                                        data-testid={`button-mark-done-${resource.id}`}
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Mark done
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Comprehension Questions */}
                    {detail?.questions && detail.questions.length > 0 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-200">
                        <h3 className="font-semibold text-lg flex items-center gap-2">
                          <HelpCircle className="h-5 w-5 text-primary" />
                          Concept Checks
                        </h3>
                        <div className="space-y-4">
                          {detail.questions.map((q) => (
                            <div key={q.id} className="bg-card rounded-xl p-5 border shadow-sm space-y-4">
                              <p className="font-medium text-foreground">{q.question}</p>
                              
                              {q.userAnswer && (
                                <div className="pl-4 border-l-2 border-muted space-y-2">
                                  <p className="text-sm italic text-muted-foreground">"{q.userAnswer}"</p>
                                </div>
                              )}
                              
                              {q.feedback && (
                                <div className={`p-3 rounded-lg text-sm flex gap-3 items-start ${
                                  q.correct === true ? 'bg-green-100 text-green-800' : 
                                  q.correct === false ? 'bg-orange-100 text-orange-800' : 
                                  'bg-blue-100 text-blue-800'
                                }`}>
                                  <div className="mt-0.5">
                                    {q.correct === true ? <CheckCircle2 className="h-4 w-4" /> : 
                                     q.correct === false ? <AlertCircle className="h-4 w-4" /> : 
                                     <Sparkles className="h-4 w-4" />}
                                  </div>
                                  <p className="leading-relaxed">{q.feedback}</p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              )}
            </div>

            {/* Chat Pane */}
            <div className="flex-none h-[40dvh] md:h-auto md:flex-1 flex flex-col md:max-w-md lg:max-w-lg border-t md:border-t-0 bg-background relative shadow-[0_-10px_30px_rgba(0,0,0,0.05)] md:shadow-none z-20">
              <div 
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-6"
              >
                {detail?.messages.map((msg) => (
                  <div 
                    key={msg.id} 
                    className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                  >
                    <div className={`flex-none w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-orange-100 text-orange-600'
                    }`}>
                      {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                    </div>
                    <div className={`px-4 py-3 rounded-2xl text-sm md:text-base leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-primary text-primary-foreground rounded-tr-sm' 
                        : 'bg-muted rounded-tl-sm text-foreground'
                    }`}>
                      {msg.content}
                    </div>
                  </div>
                ))}
                
                {/* Pending Bubble */}
                {sendMessage.isPending && (
                  <>
                    {sendMessage.variables?.data?.content && (
                      <div className="flex gap-3 max-w-[85%] ml-auto flex-row-reverse opacity-50">
                        <div className="flex-none w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="px-4 py-3 rounded-2xl text-sm md:text-base leading-relaxed bg-primary text-primary-foreground rounded-tr-sm">
                          {sendMessage.variables.data.content}
                        </div>
                      </div>
                    )}
                    <div className="flex gap-3 max-w-[85%] mr-auto items-center text-muted-foreground animate-pulse">
                      <div className="flex-none w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="text-sm font-medium flex items-center gap-1 bg-muted px-4 py-3 rounded-2xl rounded-tl-sm">
                        Thinking <span className="flex space-x-1"><span className="animate-bounce">.</span><span className="animate-bounce" style={{animationDelay: '0.2s'}}>.</span><span className="animate-bounce" style={{animationDelay: '0.4s'}}>.</span></span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Composer */}
              <div className="p-3 border-t bg-card">
                <form 
                  onSubmit={handleSend}
                  className="flex items-end gap-2 bg-muted/50 p-1.5 rounded-[1.25rem] border focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all"
                >
                  <Input
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Type your message..."
                    className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 px-3 py-2 min-h-10 text-base"
                    disabled={sendMessage.isPending || detail?.session?.status === 'completed'}
                    autoComplete="off"
                  />
                  <Button 
                    type="submit" 
                    size="icon" 
                    disabled={!content.trim() || sendMessage.isPending || detail?.session?.status === 'completed'}
                    className="rounded-full h-10 w-10 shrink-0 shadow-sm"
                  >
                    <Send className="h-4 w-4 ml-0.5" />
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </Show>
    </>
  );
}

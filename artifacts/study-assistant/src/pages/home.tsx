import { Link, Redirect } from "wouter";
import { Show } from "@clerk/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, Brain, Sparkles, ArrowRight, CheckCircle2 } from "lucide-react";

export default function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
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

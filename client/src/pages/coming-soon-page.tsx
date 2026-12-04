import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function ComingSoonPage({
  title,
  stepLabel,
  description,
}: {
  title: string;
  stepLabel: string;
  description: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">{description}</p>
      </div>
      <Card>
        <CardContent className="p-10 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-accent/20 text-foreground flex items-center justify-center">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="font-heading text-lg font-semibold text-foreground">
            Scheduled in {stepLabel}
          </div>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            This module is next in the NexGym build sequence. Meanwhile, you can
            manage Members, Plans &amp; GST Receipts.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link to="/dashboard">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
            <Link to="/members">
              <Button variant="accent">Go to Members</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

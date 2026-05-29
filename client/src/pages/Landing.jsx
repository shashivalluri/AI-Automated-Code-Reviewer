import { motion } from "framer-motion";
import { ArrowRight, Bug, Gauge, Lock, Sparkles, Wand2 } from "lucide-react";
import { Link } from "react-router-dom";
import { SetupStatus } from "../components/SetupStatus";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";

const features = [
  { title: "Quality scoring", text: "Understand maintainability at a glance.", icon: Gauge },
  { title: "Bug detection", text: "Surface correctness issues before review.", icon: Bug },
  { title: "Security checks", text: "Spot risky patterns and safer alternatives.", icon: Lock },
  { title: "Improved code", text: "Get a clean rewritten version to compare.", icon: Wand2 }
];

export default function Landing() {
  return (
    <div>
      <section className="flex min-h-[82vh] items-center border-b px-4 py-14 sm:px-8">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <div className="mb-5 inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              AI-powered review for everyday engineering
            </div>
            <h1 className="max-w-3xl text-4xl font-semibold tracking-normal sm:text-5xl lg:text-6xl">
              AI Automated Code Reviewer
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              Paste code, upload a file, and receive structured feedback for quality, bugs, performance, security, and
              clean-code improvements.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild>
                <Link to="/dashboard">
                  Try Now <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/history">View History</Link>
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.12, duration: 0.35 }}
            className="rounded-lg border bg-card p-4 shadow-soft"
          >
            <div className="mb-3 flex items-center gap-2 border-b pb-3 text-xs text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
              <span className="ml-2">review-output.json</span>
            </div>
            <pre className="overflow-hidden rounded-md bg-muted p-4 text-xs leading-6 text-muted-foreground sm:text-sm">
{`{
  "codeQualityScore": 8.4,
  "bugsAndIssues": [
    "Missing input validation"
  ],
  "securityRisks": [
    "Avoid logging secrets"
  ],
  "improvedCode": "..."
}`}
            </pre>
          </motion.div>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[1.2fr_1fr]">
          <SetupStatus />
          <div className="grid gap-4 sm:grid-cols-2">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.05 }}
            >
              <Card className="h-full p-5">
                <feature.icon className="mb-4 h-5 w-5 text-primary" />
                <h2 className="text-sm font-semibold">{feature.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
              </Card>
            </motion.div>
          ))}
          </div>
        </div>
      </section>
    </div>
  );
}

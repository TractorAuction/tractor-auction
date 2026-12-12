import { FlaskConical } from "lucide-react"

import { setActiveSubjectTest } from "@/app/admin/actions"
import { Button } from "@/components/ui/button"
import type { SubjectTestArmResult, SubjectTestResult } from "@/lib/admin/queries"
import { findCampaignTemplate } from "@/lib/outreach/campaign-templates"
import { MIN_SENDS_PER_ARM, SUBJECT_TESTS } from "@/lib/outreach/subject-tests"

function rate(count: number, arm: SubjectTestArmResult) {
  return arm.sent === 0 ? "—" : `${Math.round((count / arm.sent) * 100)}%`
}

/**
 * Subject line tests from the client's brief: pick the one running now, and
 * see reply rates per arm. Replies come from status, so they are only as
 * current as the CRM rows.
 */
export function SubjectTestPanel({
  activeTestId,
  results,
}: {
  activeTestId: string | null
  results: SubjectTestResult[]
}) {
  const active = SUBJECT_TESTS.find((test) => test.id === activeTestId)

  return (
    <details className="group rounded-lg border border-border bg-background" open={Boolean(active)}>
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm">
        <FlaskConical className="size-4 text-muted-foreground" />
        <span className="font-medium text-foreground">Subject line test</span>
        <span className="text-muted-foreground">
          {active ? `${active.label} running` : "none running"}
        </span>
      </summary>

      <div className="flex flex-col gap-4 border-t border-border px-3 py-3">
        <form action={setActiveSubjectTest} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Test running now
            <select
              name="test"
              defaultValue={activeTestId ?? ""}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
            >
              <option value="">None</option>
              {SUBJECT_TESTS.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.label}: &ldquo;{test.subject}&rdquo;
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" size="sm" variant="outline" className="h-9">
            Save
          </Button>
        </form>
        <p className="-mt-2 text-xs text-muted-foreground">
          Day 1 emails are split in half: one half get the original subject, the other half the test
          subject. Run one test at a time, and switch only once both halves have at least{" "}
          {MIN_SENDS_PER_ARM} sends. The emails point to the signup page, so judge by signups: a
          company counts as signed up when a partner application shares its email domain or
          website.
        </p>

        {results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">Test</th>
                  <th className="py-1 pr-3 font-medium">Subject</th>
                  <th className="py-1 pr-3 text-right font-medium">Sent</th>
                  <th className="py-1 pr-3 text-right font-medium">Replied</th>
                  <th className="py-1 pr-3 text-right font-medium">Signed up</th>
                  <th className="py-1 text-right font-medium">Signup rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {results.map((result) => {
                  const test = SUBJECT_TESTS.find((entry) => entry.id === result.testId)
                  const original = test ? findCampaignTemplate(test.templateId)?.subject : undefined
                  const tooEarly =
                    result.control.sent < MIN_SENDS_PER_ARM || result.variant.sent < MIN_SENDS_PER_ARM
                  return [
                    { key: "control", label: original ?? "Original", arm: result.control },
                    { key: "variant", label: test?.subject ?? result.testId, arm: result.variant },
                  ].map((row, index) => (
                    <tr key={`${result.testId}-${row.key}`}>
                      <td className="py-1.5 pr-3 align-top text-muted-foreground">
                        {index === 0 && (
                          <>
                            {test?.label ?? result.testId}
                            {tooEarly && <div className="text-xs">too early to call</div>}
                            {result.custom > 0 && (
                              <div className="text-xs">{result.custom} edited, not counted</div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 text-foreground">{row.label}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{row.arm.sent}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{row.arm.replied}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{row.arm.signedUp}</td>
                      <td className="py-1.5 text-right font-medium tabular-nums">
                        {rate(row.arm.signedUp, row.arm)}
                      </td>
                    </tr>
                  ))
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  )
}

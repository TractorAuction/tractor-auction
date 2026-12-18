import { Download, Mail } from "lucide-react"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Press & Media — TractorAuction.com",
  description:
    "Facts, a ready-to-use description, logos and a media contact for writing about TractorAuction.com, the search engine for tractor and farm equipment auctions.",
  alternates: { canonical: "/press" },
}

const PRESS_EMAIL = "partnerships@tractorauction.com"

const boilerplate =
  "TractorAuction.com is an AI-powered search engine for tractor and farm equipment auctions. It brings listings from multiple auction companies into one search, with filters for make, model, year, hours, horsepower and location, and sends buyers directly to the auction company's own website to register and bid. TractorAuction.com never takes bids or commissions. Searching is free for buyers, and listing is free for auction companies."

const facts: { label: string; value: string }[] = [
  { label: "Website", value: "www.tractorauction.com" },
  { label: "Founder", value: "Troy Dunn" },
  { label: "What it is", value: "A search engine for tractor and farm equipment auctions" },
  {
    label: "How it works",
    value: "Buyers search one place, then bid on the auction company's own website",
  },
  { label: "Cost", value: "Free for buyers and free for auction companies" },
  {
    label: "Business model",
    value: "Sponsored placements, always labelled and kept separate from organic results",
  },
  {
    label: "Founding Auction Partners",
    value:
      "The first 25 auction partners get free leads forever, free listings, three months of free Featured Listings and zero commissions",
  },
]

const logos: { file: string; label: string; background: string }[] = [
  { file: "/logo.png", label: "Full color", background: "bg-white" },
  { file: "/logo-no-bg.png", label: "Transparent background", background: "bg-[#2c3033]" },
  { file: "/logo-white.png", label: "White, for dark backgrounds", background: "bg-[#1C2718]" },
]

export default function PressPage() {
  return (
    <div className="flex flex-1 flex-col">
      <section className="bg-[#1E4725] px-6 py-16 text-white">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <p className="text-sm font-semibold uppercase tracking-wide text-white/70">
            Press &amp; media
          </p>
          <h1 className="text-3xl font-bold leading-tight break-words sm:text-4xl">
            Writing about TractorAuction.com?
          </h1>
          <p className="text-white/80">
            Everything you need is on this page: a ready-to-use description, the key facts and
            our logos. For interviews or anything else, email us and we&apos;ll get back to you
            quickly.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="lg"
              variant="secondary"
              nativeButton={false}
              render={<a href={`mailto:${PRESS_EMAIL}?subject=Press%20inquiry`} />}
            >
              <Mail className="size-4" /> Media contact
            </Button>
          </div>
        </div>
      </section>

      <section className="px-6 py-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <h2 className="text-2xl font-semibold text-foreground">About TractorAuction.com</h2>
          <p className="text-sm text-muted-foreground">Free to use as written.</p>
          <blockquote className="rounded-lg border border-border bg-muted/40 p-5 text-foreground">
            {boilerplate}
          </blockquote>
        </div>
      </section>

      <section className="border-y border-border bg-muted/40 px-6 py-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <h2 className="text-2xl font-semibold text-foreground">Key facts</h2>
          <dl className="divide-y divide-border rounded-lg border border-border bg-background">
            {facts.map((fact) => (
              <div key={fact.label} className="grid gap-1 px-5 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                <dt className="font-medium text-foreground">{fact.label}</dt>
                <dd className="text-muted-foreground">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="px-6 py-12">
        <div className="mx-auto flex max-w-4xl flex-col gap-4">
          <h2 className="text-2xl font-semibold text-foreground">Logos</h2>
          <p className="text-sm text-muted-foreground">
            PNG files. Please don&apos;t stretch, recolor or crop them.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {logos.map((logo) => (
              <div key={logo.file} className="flex flex-col overflow-hidden rounded-lg border border-border">
                <div className={cn("flex h-32 items-center justify-center p-4", logo.background)}>
                  <Image
                    src={logo.file}
                    alt={`TractorAuction.com logo, ${logo.label.toLowerCase()}`}
                    width={471}
                    height={236}
                    className="h-20 w-auto"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
                  <span className="text-sm text-foreground">{logo.label}</span>
                  <a
                    href={logo.file}
                    download
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    <Download className="size-4" /> Download
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-muted/40 px-6 py-14">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <h2 className="text-2xl font-semibold text-foreground">Media contact</h2>
          <p className="text-muted-foreground">
            Interviews, screenshots, background or a quote:{" "}
            <a href={`mailto:${PRESS_EMAIL}?subject=Press%20inquiry`} className="font-medium text-primary hover:underline">
              {PRESS_EMAIL}
            </a>
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="lg" variant="outline" nativeButton={false} render={<Link href="/search" />}>
              Try the search
            </Button>
            <Button size="lg" variant="outline" nativeButton={false} render={<Link href="/about" />}>
              How we work
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}

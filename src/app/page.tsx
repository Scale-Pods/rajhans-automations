import Image from "next/image";
import Link from "next/link";
import { Shot } from "@/components/landing/shot";
import { ROLES } from "@/lib/auth/roles";

const SECTIONS = [
  ["#morning", "Morning view"],
  ["#modules", "Modules"],
  ["#assistant", "Assistant"],
  ["#access", "Access"],
];

const QUESTIONS = [
  ["Which customer orders need attention today?", "Overdue and at-risk deliveries, each with the reason it is stuck."],
  ["What production must happen to meet upcoming commitments?", "Delivery dates matched against stock, shortfalls and line capacity."],
  ["Which orders can be dispatched in the next 2–3 days?", "Ready quantity and quality release for every scheduled delivery."],
  ["Which payments need to be collected or made this week?", "Customer invoices and supplier bills, ordered by due date."],
];

const CHAIN = ["Order", "Schedule", "Materials", "Procure", "Produce", "Dispatch"];

const MODULES = [
  {
    name: "orders", title: "Orders and delivery schedules",
    text: "One order often ships in several lots across a month. Each lot is tracked on its own, so a late second delivery is visible while the first has already left.",
    points: ["Multiple delivery dates per order", "Production, quality and dispatch status per lot", "Material position for the alloy on the same screen"],
    alt: "Order RM-1024 with its four scheduled deliveries and material position",
  },
  {
    name: "production", title: "Production planning",
    text: "What is due in the coming week, set against the raw material on hand, with a short list of what to do first.",
    points: ["Shortfalls worked out per alloy", "Recommendations from orders, stock and open purchase orders", "Job cards are approved by your team before they run"],
    alt: "Production planning with material analysis and recommendations",
  },
  {
    name: "materials", title: "Raw material and procurement",
    text: "Available, allocated, required and short, for every grade. Purchase orders go from request to approval to receipt in the same place.",
    points: ["Critical shortfalls flagged against the order that needs them", "Purchase orders need Management approval", "Supplier lead time and on-time record"],
    alt: "Stock position by alloy with shortfall cards",
  },
  {
    name: "dispatch", title: "Dispatch readiness",
    text: "Everything that can move today, tomorrow and in two to three days, and what is holding back the rest.",
    points: ["A lot is ready only when produced and quality passed", "Vehicle and docket number recorded at dispatch", "Dispatch history with date filters"],
    alt: "Dispatch readiness counts and the list of deliveries to send",
  },
  {
    name: "inbox", title: "Sales inquiries and follow-up",
    text: "Each inquiry is filed with customer, alloy, product, quantity and urgency, with a reply drafted for a person to check.",
    points: ["Replies containing a price wait for approval", "Follow-up days up to day 21, stopped when the customer answers", "Inquiries convert to leads in one step"],
    alt: "A customer inquiry with its categorisation and drafted reply",
  },
  {
    name: "collections", title: "Collections and supplier payments",
    text: "Money coming in and going out, with 13 and 14 day terms worked out from the invoice date.",
    points: ["Due today, due this week and overdue", "Ageing of every open balance", "Reminder and payment history on each invoice"],
    alt: "Customer collections with outstanding totals, ageing and invoices",
  },
  {
    name: "analytics", title: "Analytics",
    text: "Order intake, dispatch, on-time delivery, scrap and cash, over any period you choose.",
    points: ["Preset and custom date ranges", "Output by casting and extrusion line", "Each department sees the figures that belong to it"],
    alt: "Analytics showing order intake, dispatch and on-time delivery",
  },
  {
    name: "people", title: "People and HR",
    text: "Headcount, attendance, shifts and leave across the plant.",
    points: ["Attendance by department", "Leave requests approved or declined with a record", "Employee profiles and history"],
    alt: "People and HR with attendance and employee records",
  },
];

const FACTS = [
  ["1987", "Established in Jamnagar"],
  ["60+", "Copper alloys"],
  ["2,400+", "Custom shapes"],
  ["4,500+", "Sizes"],
  ["24×7", "Manufacturing"],
  ["ISO 9001", "Certified"],
];

const WRAP = "mx-auto w-full max-w-6xl px-5";
const H2 = "text-[24px] font-extrabold leading-tight sm:text-[30px]";

export default function Landing() {
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className={`${WRAP} flex h-16 items-center gap-4`}>
          <Image src="/brand/rajhans.png" alt="Rajhans" width={389} height={39} loading="eager" className="h-auto w-[140px] sm:w-[170px]" />
          <nav aria-label="On this page" className="ml-auto hidden gap-6 text-[13px] font-semibold md:flex">
            {SECTIONS.map(([href, label]) => <a key={href} href={href} className="hover:text-brand-strong">{label}</a>)}
          </nav>
          <Link href="/login" className="btn btn-primary ml-auto !px-6 md:ml-4">Sign in</Link>
        </div>
      </header>

      <main>
        <section className="border-b border-line bg-canvas">
          <div className={`${WRAP} pt-10 sm:pt-16`}>
            <h1 className="max-w-3xl text-[32px] font-extrabold leading-[1.1] sm:text-[48px]">
              Manufacturing &amp; Operations Control Tower
            </h1>
            <p className="mt-4 max-w-2xl text-[16px] sm:text-[17px]">
              Orders, production, raw material, dispatch, sales follow-up and finance for Rajhans Metals, in one working view.
              What needs doing today is on the first screen.
            </p>
            <div className="mt-8 pb-10 sm:mt-10 sm:pb-14">
              <div className="hidden sm:block">
                <Shot name="dashboard" alt="Control tower with open orders, deliveries needing attention and payments" priority />
              </div>
              <div className="mx-auto max-w-[270px] sm:hidden">
                <Shot name="phone-dashboard" kind="phone" alt="Control tower on a phone" priority />
              </div>
            </div>
          </div>
        </section>

        <section id="morning" className={`${WRAP} scroll-mt-20 py-12 sm:py-16`}>
          <h2 className={H2}>Four questions, answered every morning</h2>
          <ol className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {QUESTIONS.map(([question, answer], i) => (
              <li key={question} className="border-t-2 border-ink pt-3">
                <span className="text-[13px] font-extrabold text-brand-strong">{i + 1}</span>
                <h3 className="mt-1 text-[16px] font-bold leading-snug">{question}</h3>
                <p className="mt-2 text-[13.5px] text-muted">{answer}</p>
              </li>
            ))}
          </ol>
          <ol aria-label="From order to dispatch" className="mt-10 flex flex-wrap items-center gap-y-2 text-[13px] font-bold text-ink">
            {CHAIN.map((step, i) => (
              <li key={step} className="flex items-center">
                <span className="rounded border border-line-strong px-3 py-1.5">{step}</span>
                {i < CHAIN.length - 1 && <span aria-hidden className="h-px w-3 bg-copper sm:w-8" />}
              </li>
            ))}
          </ol>
        </section>

        <div id="modules" className="scroll-mt-16 border-t border-line">
          {MODULES.map((m, i) => (
            <section key={m.name} className={i % 2 === 0 ? "bg-canvas" : "bg-white"}>
              <div className={`${WRAP} grid items-center gap-7 py-12 sm:py-16 lg:grid-cols-12 lg:gap-10`}>
                <div className={`lg:col-span-4 ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                  <h2 className="text-[22px] font-extrabold leading-tight">{m.title}</h2>
                  <p className="mt-3 text-[14.5px]">{m.text}</p>
                  <ul className="mt-4 divide-y divide-line border-y border-line text-[13.5px] font-semibold text-ink">
                    {m.points.map((p) => <li key={p} className="py-2">{p}</li>)}
                  </ul>
                </div>
                <div className="min-w-0 lg:col-span-8">
                  <Shot name={m.name} alt={m.alt} />
                </div>
              </div>
            </section>
          ))}
        </div>

        <section id="assistant" className="scroll-mt-16 border-t border-line bg-ink text-white">
          <div className={`${WRAP} grid items-center gap-8 py-12 sm:py-16 lg:grid-cols-12 lg:gap-10`}>
            <div className="lg:col-span-4">
              <h2 className={`${H2} !text-white`}>Ask the business a question</h2>
              <p className="mt-3 text-[14.5px] text-white/80">
                An assistant powered by Claude is in every login. It answers from your operational records, only reads them, and sees no more than the person asking is allowed to see.
              </p>
              <ul className="mt-5 space-y-2 text-[14px] font-semibold">
                {["What quantities are ready for dispatch today?", "Which raw materials are required for upcoming production?", "What payments need to be collected today?", "Which customer inquiries are awaiting responses?"].map((q) => (
                  <li key={q} className="border-l-2 border-brand pl-3">{q}</li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 lg:col-span-8">
              <Shot name="assistant" alt="The AI assistant with suggested questions" />
            </div>
          </div>
        </section>

        <section className="border-b border-line bg-canvas">
          <div className={`${WRAP} py-12 sm:py-16`}>
            <h2 className={H2}>On the shop floor and on the road</h2>
            <p className="mt-3 max-w-xl text-[14.5px]">The same tool on a phone: check what can be dispatched or which payment is due without going back to a desk.</p>
            <div className="mx-auto mt-8 grid max-w-3xl grid-cols-1 justify-items-center gap-6 sm:grid-cols-3">
              {[["phone-dashboard", "Control tower on a phone"], ["phone-dispatch", "Dispatch readiness on a phone"], ["phone-collections", "Collections on a phone"]].map(([name, alt]) => (
                <div key={name} className="w-full max-w-[240px]"><Shot name={name} kind="phone" alt={alt} /></div>
              ))}
            </div>
          </div>
        </section>

        <section id="access" className={`${WRAP} scroll-mt-20 py-12 sm:py-16`}>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className={H2}>A login for each role</h2>
              <p className="mt-3 text-[14.5px]">Each department opens its own view. Changes are recorded with who made them and when.</p>
              <p className="mt-3 text-[14.5px]">Your existing ERP stays the system of record. The control tower is designed to sit on top of it, not to replace it.</p>
            </div>
            <dl className="border-t border-line lg:col-span-8">
              {Object.entries(ROLES).map(([id, role]) => (
                <div key={id} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[13rem_1fr]">
                  <dt className="font-bold text-ink">{role.label}</dt>
                  <dd className="text-[13.5px]">{role.summary}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-canvas">
        <dl className={`${WRAP} grid grid-cols-2 gap-y-4 py-7 sm:grid-cols-3 lg:grid-cols-6`}>
          {FACTS.map(([value, label]) => (
            <div key={label}>
              <dt className="sr-only">{label}</dt>
              <dd>
                <span className="block text-[20px] font-extrabold text-ink">{value}</span>
                <span className="text-[12px] text-muted" aria-hidden>{label}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-line">
          <div className={`${WRAP} flex flex-wrap items-center justify-between gap-3 py-4 text-[12px] text-muted`}>
            <span>Rajhans Metals · Jamnagar, Gujarat</span>
            <span className="flex items-center gap-2">
              Powered by <Image src="/brand/scalepods-dark.png" alt="ScalePods" width={458} height={76} className="h-auto w-[92px]" />
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
